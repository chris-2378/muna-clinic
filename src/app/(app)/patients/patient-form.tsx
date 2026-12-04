"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  createPatient,
  updatePatient,
  type DuplicateMatch,
  type PatientInput,
} from "@/lib/actions/patients";
import type { ActionError } from "@/lib/actions/result";
import { useI18n } from "@/lib/i18n/client";
import type { MessageKey } from "@/lib/i18n/messages";
import { formatDateOnly } from "@/lib/time";

/**
 * Register (FR-1.1, FR-1.5) and edit (FR-1.6) form, wired to the Server
 * Actions. Nemia restyles it; keep the flow: save -> duplicates? -> show
 * matches -> "Confirm new patient" resubmits with exactly the returned ids.
 */
type Props =
  | { mode: "create"; initial?: undefined; patientId?: undefined }
  | { mode: "edit"; initial: PatientInput; patientId: string };

const EMPTY: PatientInput = {
  fullName: "",
  sex: "",
  dateOfBirth: "",
  phone: "",
  address: "",
  nextOfKinName: "",
  nextOfKinPhone: "",
};

const FIELDS: { key: keyof PatientInput; label: MessageKey; type?: string; required: boolean; autoComplete?: string }[] = [
  { key: "fullName", label: "patients.fullName", required: true, autoComplete: "off" },
  // Q4 (allowed values) is open: free text until Eugene decides.
  { key: "sex", label: "patients.sex", required: true, autoComplete: "off" },
  { key: "dateOfBirth", label: "patients.dateOfBirth", type: "date", required: true },
  { key: "phone", label: "patients.phone", type: "tel", required: true, autoComplete: "off" },
  { key: "address", label: "patients.address", required: true, autoComplete: "off" },
  { key: "nextOfKinName", label: "patients.nextOfKinName", required: false, autoComplete: "off" },
  { key: "nextOfKinPhone", label: "patients.nextOfKinPhone", type: "tel", required: false, autoComplete: "off" },
];

export function PatientForm(props: Props) {
  const { t } = useI18n();
  const router = useRouter();
  const [values, setValues] = useState<PatientInput>(props.initial ?? EMPTY);
  const [error, setError] = useState<ActionError | null>(null);
  const [matches, setMatches] = useState<DuplicateMatch[] | null>(null);
  const [pending, startTransition] = useTransition();

  function submit(confirmIds?: string[]) {
    setError(null);
    startTransition(async () => {
      if (props.mode === "edit") {
        const r = await updatePatient(props.patientId, values);
        if (!r.ok) return setError(r.error);
        router.push(`/patients/${props.patientId}`);
        router.refresh();
        return;
      }
      const r = await createPatient(values, confirmIds);
      if (!r.ok) return setError(r.error);
      if (r.data.status === "duplicates") return setMatches(r.data.matches);
      router.push(`/patients/${r.data.id}`);
    });
  }

  return (
    <form
      className="flex w-full max-w-lg flex-col gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        setMatches(null);
        submit();
      }}
    >
      {FIELDS.map((f) => (
        <label key={f.key} className="flex flex-col gap-1">
          <span>
            {t(f.label)}
            {f.required ? " *" : ""}
          </span>
          <input
            name={f.key}
            type={f.type ?? "text"}
            required={f.required}
            autoComplete={f.autoComplete}
            value={values[f.key] ?? ""}
            onChange={(e) => setValues((v) => ({ ...v, [f.key]: e.target.value }))}
            aria-invalid={Boolean(error?.fieldErrors?.[f.key])}
            className="rounded border border-zinc-400 px-3 py-2"
          />
          {error?.fieldErrors?.[f.key] && <span className="text-sm text-red-700">{t("errors.field")}</span>}
        </label>
      ))}

      {error && (
        <p role="alert" className="text-red-700">
          {t(`errors.${error.code}`)}
        </p>
      )}

      {matches && (
        <div role="dialog" aria-modal="false" aria-labelledby="dup-title" className="rounded border border-amber-500 p-3">
          <p id="dup-title" className="font-semibold">{t("patients.duplicatesTitle")}</p>
          <ul className="mt-2 list-disc pl-5">
            {matches.map((m) => (
              <li key={m.id}>
                <Link href={`/patients/${m.id}`} className="underline">
                  {m.munaId} · {m.fullName}
                </Link>{" "}
                · {formatDateOnly(m.dateOfBirth)} · {m.phone}
              </li>
            ))}
          </ul>
          <div className="mt-3 flex flex-wrap gap-2">
            <button type="button" disabled={pending} onClick={() => submit(matches.map((m) => m.id))}
                    className="rounded bg-zinc-900 px-3 py-2 text-white">
              {t("patients.confirmNew")}
            </button>
            <button type="button" onClick={() => setMatches(null)} className="rounded border px-3 py-2">
              {t("common.cancel")}
            </button>
          </div>
        </div>
      )}

      <button type="submit" disabled={pending} className="rounded bg-zinc-900 px-3 py-2 text-white disabled:opacity-50">
        {pending ? t("patients.saving") : props.mode === "edit" ? t("patients.saveChanges") : t("patients.registerSubmit")}
      </button>
    </form>
  );
}
