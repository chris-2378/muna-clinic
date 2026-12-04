"use client";

import { useEffect, useRef, useState } from "react";
import { useI18n } from "@/lib/i18n/client";

/**
 * FR-1.4: find a patient by scanning the QR card with the tablet camera.
 * Uses the browser's built-in BarcodeDetector (Chrome on Android tablets), so
 * no extra library and no image leaves the device. Only a value shaped like a
 * Muna ID (SP-YYYY-NNNNN) is accepted; it is handed to onResult, which runs
 * the normal searchPatients action. Where BarcodeDetector is missing, the
 * user types the ID instead. Styling: Nemia.
 */

type Detected = { rawValue: string };
type BarcodeDetectorLike = { detect(source: CanvasImageSource): Promise<Detected[]> };
type BarcodeDetectorCtor = new (opts: { formats: string[] }) => BarcodeDetectorLike;

const MUNA_ID_RE = /^SP-\d{4}-\d{5}$/;

function getDetector(): BarcodeDetectorCtor | null {
  const Ctor = (globalThis as { BarcodeDetector?: BarcodeDetectorCtor }).BarcodeDetector;
  const canCapture = typeof navigator !== "undefined" && typeof navigator.mediaDevices?.getUserMedia === "function";
  return Ctor && canCapture ? Ctor : null;
}

export function QrScanner({ onResult }: { onResult: (munaId: string) => void }) {
  const { t } = useI18n();
  const videoRef = useRef<HTMLVideoElement>(null);
  const [active, setActive] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!active) return;
    const Ctor = getDetector();
    if (!Ctor) return;

    let stream: MediaStream | null = null;
    let timer: ReturnType<typeof setInterval> | null = null;
    let stopped = false;
    const detector = new Ctor({ formats: ["qr_code"] });

    navigator.mediaDevices
      .getUserMedia({ video: { facingMode: "environment" }, audio: false })
      .then(async (s) => {
        if (stopped) return s.getTracks().forEach((tr) => tr.stop());
        stream = s;
        const video = videoRef.current;
        if (!video) return;
        video.srcObject = s;
        await video.play();
        timer = setInterval(async () => {
          try {
            const codes = await detector.detect(video);
            const hit = codes.map((c) => c.rawValue.trim().toUpperCase()).find((v) => MUNA_ID_RE.test(v));
            if (hit) {
              setActive(false);
              onResult(hit);
            }
          } catch {
            /* frame not ready */
          }
        }, 300);
      })
      .catch(() => {
        setMessage(t("patients.scanDenied"));
        setActive(false);
      });

    return () => {
      stopped = true;
      if (timer) clearInterval(timer);
      stream?.getTracks().forEach((tr) => tr.stop());
    };
  }, [active, onResult, t]);

  return (
    <div className="flex flex-col gap-2">
      <button
        type="button"
        onClick={() => {
          if (!active && !getDetector()) {
            setMessage(t("patients.scanUnsupported"));
            return;
          }
          setMessage(null);
          setActive((a) => !a);
        }}
        className="self-start rounded border border-zinc-400 px-3 py-2"
      >
        {active ? t("patients.scanStop") : t("patients.scanQr")}
      </button>
      {active && <video ref={videoRef} muted playsInline className="w-full max-w-sm rounded border" />}
      {message && <p role="status" className="text-sm">{message}</p>}
    </div>
  );
}
