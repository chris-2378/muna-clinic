'use client';

/**
 * FR-1.4: find a patient by scanning the QR on their card with the tablet camera.
 * Uses the browser's built-in BarcodeDetector (Chrome on Android tablets): no
 * extra library, and no image leaves the device. Only a value shaped like a
 * Muna ID (SP-YYYY-NNNNN) is accepted; it then runs the normal search
 * (/patients?q=...), so the same role checks apply. Where the browser has no
 * detector, staff type the ID instead.
 */
import { QrCode, X } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { AlertBanner, Button, ICON_STROKE } from '@/components/ui';

type Detected = { rawValue: string };
type BarcodeDetectorLike = { detect(source: CanvasImageSource): Promise<Detected[]> };
type BarcodeDetectorCtor = new (options: { formats: string[] }) => BarcodeDetectorLike;

const MUNA_ID = /^SP-\d{4}-\d{5}$/;

function getDetector(): BarcodeDetectorCtor | null {
  const Ctor = (globalThis as { BarcodeDetector?: BarcodeDetectorCtor }).BarcodeDetector;
  const canCapture = typeof navigator !== 'undefined' && typeof navigator.mediaDevices?.getUserMedia === 'function';
  return Ctor && canCapture ? Ctor : null;
}

export function QrScanButton() {
  const t = useTranslations('patients.scan');
  const router = useRouter();
  const videoRef = useRef<HTMLVideoElement>(null);
  const [active, setActive] = useState(false);
  const [problem, setProblem] = useState<'unsupported' | 'denied' | null>(null);

  useEffect(() => {
    if (!active) return;
    const Ctor = getDetector();
    if (!Ctor) return;

    let stream: MediaStream | null = null;
    let timer: ReturnType<typeof setInterval> | null = null;
    let stopped = false;
    const detector = new Ctor({ formats: ['qr_code'] });

    navigator.mediaDevices
      .getUserMedia({ video: { facingMode: 'environment' }, audio: false })
      .then(async (s) => {
        if (stopped) {
          s.getTracks().forEach((track) => track.stop());
          return;
        }
        stream = s;
        const video = videoRef.current;
        if (!video) return;
        video.srcObject = s;
        await video.play();
        timer = setInterval(async () => {
          try {
            const codes = await detector.detect(video);
            const hit = codes.map((c) => c.rawValue.trim().toUpperCase()).find((v) => MUNA_ID.test(v));
            if (hit) {
              setActive(false);
              router.push(`/patients?q=${encodeURIComponent(hit)}`);
            }
          } catch {
            // Frame not ready yet.
          }
        }, 300);
      })
      .catch(() => {
        setProblem('denied');
        setActive(false);
      });

    return () => {
      stopped = true;
      if (timer) clearInterval(timer);
      stream?.getTracks().forEach((track) => track.stop());
    };
  }, [active, router]);

  const toggle = () => {
    if (!active && !getDetector()) {
      setProblem('unsupported');
      return;
    }
    setProblem(null);
    setActive((on) => !on);
  };

  return (
    <div className="flex flex-col gap-3">
      <Button type="button" variant="secondary" onClick={toggle} className="self-start">
        {active ? (
          <X aria-hidden="true" strokeWidth={ICON_STROKE} className="h-5 w-5" />
        ) : (
          <QrCode aria-hidden="true" strokeWidth={ICON_STROKE} className="h-5 w-5" />
        )}
        {active ? t('stop') : t('start')}
      </Button>
      {active && (
        <div className="flex flex-col gap-2">
          <video ref={videoRef} muted playsInline className="w-full max-w-sm rounded-2xl border border-line" />
          <p className="text-ink-muted" role="status">
            {t('hint')}
          </p>
        </div>
      )}
      {problem && <AlertBanner variant="info">{t(problem)}</AlertBanner>}
    </div>
  );
}
