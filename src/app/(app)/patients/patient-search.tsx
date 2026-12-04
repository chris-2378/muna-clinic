"use client";

import { useCallback, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { searchPatients, type PatientSummary } from "@/lib/actions/patients";
import { useI18n } from "@/lib/i18n/client";
import { QrScanner } from "@/components/qr-scanner";
import { formatDateOnly } from "@/lib/time";

/**
 * FR-1.4 search by name (partial, accent-insensitive), phone or Muna ID, or
 * by scanning the QR card. Results show date of birth and phone. A scan that
 * finds exactly one patient opens the record directly.
 */
export function PatientSearch() {
  const { t } = useI18n();
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<PatientSummary[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [pending, startTransition] = useTransition();

  const run = useCallback(
    (q: string, openSingle = false) =>
      startTransition(async () => {
        const r = await searchPatients(q);
        setFailed(!r.ok);
        setResults(r.ok ? r.data : null);
        if (openSingle && r.ok && r.data.length === 1) router.push(`/patients/${r.data[0].id}`);
      }),
    [router],
  );

  const onScan = useCallback(
    (munaId: string) => {
      setQuery(munaId);
      run(munaId, true);
    },
    [run],
  );

  return (
    <div className="flex flex-col gap-4">
      <form
        className="flex flex-col gap-2 sm:flex-row"
        onSubmit={(e) => {
          e.preventDefault();
          run(query);
        }}
      >
        <input
          name="query"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={t("patients.searchPlaceholder")}
          aria-label={t("patients.searchPlaceholder")}
          minLength={2}
          maxLength={100}
          required
          className="flex-1 rounded border border-zinc-400 px-3 py-2"
        />
        <button type="submit" disabled={pending} className="rounded bg-zinc-900 px-3 py-2 text-white">
          {pending ? t("patients.searching") : t("patients.search")}
        </button>
      </form>
      <QrScanner onResult={onScan} />

      {failed && <p role="alert" className="text-red-700">{t("patients.searchHint")}</p>}
      {results && results.length === 0 && <p>{t("patients.noResults")}</p>}
      {results && results.length > 0 && (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[32rem] text-left">
            <thead>
              <tr>
                <th>{t("patients.munaId")}</th>
                <th>{t("patients.fullName")}</th>
                <th>{t("patients.dateOfBirth")}</th>
                <th>{t("patients.phone")}</th>
              </tr>
            </thead>
            <tbody>
              {results.map((p) => (
                <tr key={p.id} className="border-t border-zinc-200">
                  <td className="font-mono">{p.munaId}</td>
                  <td>
                    <Link href={`/patients/${p.id}`} className="underline">
                      {p.fullName}
                    </Link>
                  </td>
                  <td>{formatDateOnly(p.dateOfBirth)}</td>
                  <td>{p.phone}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
