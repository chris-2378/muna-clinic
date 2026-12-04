"use client";

import { useState, useTransition } from "react";
import QRCode from "qrcode";
import { printPatientCard } from "@/lib/actions/patients";
import type { PrintCard as Card } from "@/lib/audit/server-events";
import { useI18n } from "@/lib/i18n/client";

/**
 * FR-1.3: QR code with the Muna ID and a Print card button (card: clinic
 * name, patient name, ID, QR). Each print writes one 'print' audit row
 * (FR-9.4) on the server before the print dialog opens. Receptionist and
 * Admin only (Q18); the server checks again.
 */
export function PrintCardButton({ patientId }: { patientId: string }) {
  const { t } = useI18n();
  const [card, setCard] = useState<(Card & { qr: string }) | null>(null);
  const [failed, setFailed] = useState(false);
  const [pending, startTransition] = useTransition();

  function print() {
    setFailed(false);
    startTransition(async () => {
      const r = await printPatientCard(patientId);
      if (!r.ok) return setFailed(true);
      const qr = await QRCode.toDataURL(r.data.munaId, { margin: 1, width: 160 });
      setCard({ ...r.data, qr });
      // Let the card render, then open the print dialog.
      requestAnimationFrame(() => window.print());
    });
  }

  return (
    <div>
      <button type="button" onClick={print} disabled={pending} className="rounded border border-zinc-400 px-3 py-2">
        {pending ? t("patients.preparing") : t("patients.printCard")}
      </button>
      {failed && <p role="alert" className="text-red-700">{t("patients.printFailed")}</p>}
      {card && (
        <div data-print-card className="mt-4 inline-flex items-center gap-4 rounded border border-zinc-400 p-4">
          {/* eslint-disable-next-line @next/next/no-img-element -- data URL generated on the client */}
          <img src={card.qr} alt={`QR ${card.munaId}`} width={120} height={120} />
          <div>
            <p className="text-sm">{t("patients.clinicName")}</p>
            <p className="text-lg font-semibold">{card.fullName}</p>
            <p className="font-mono">{card.munaId}</p>
          </div>
        </div>
      )}
    </div>
  );
}
