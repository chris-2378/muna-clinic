import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { requireSessionUser } from "@/lib/auth/session";
import { ROUTE_ROLES, LOGIN_PATH } from "@/lib/auth/routes";
import { getPatient, listPatientVisits } from "@/lib/actions/patients";
import { createTranslator, getMessages } from "@/lib/i18n/messages";
import { formatDateOnly } from "@/lib/time";
import { PrintCardButton } from "./print-card";

export const metadata: Metadata = { title: "Patient record · Muna" };

/**
 * /patients/[id] (SRS §10, "By role"): every active role may read
 * demographics (§9.3). Opening the record writes one 'view' audit row
 * (get_patient). Visit history is not audited (Q24). Clinical sections
 * (vitals, consultations, labs) arrive with F3-F5 under their own rules.
 */
export default async function PatientRecordPage(props: PageProps<"/patients/[id]">) {
  const { id } = await props.params;
  const user = await requireSessionUser();
  const t = createTranslator(getMessages(user.language));

  const patient = await getPatient(id);
  if (!patient.ok) {
    if (patient.error.code === "UNAUTHENTICATED") redirect(LOGIN_PATH);
    notFound();
  }
  const p = patient.data;
  const visits = await listPatientVisits(id);
  const canEdit = ROUTE_ROLES["/patients/[id]/edit"].includes(user.role);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">{p.fullName}</h1>
          <p className="font-mono">{p.munaId}</p>
        </div>
        {canEdit && (
          <div className="flex flex-wrap gap-2">
            <Link href={`/patients/${p.id}/edit`} className="rounded border border-zinc-400 px-3 py-2">
              {t("patients.edit")}
            </Link>
            <PrintCardButton patientId={p.id} />
          </div>
        )}
      </div>

      <dl className="grid max-w-xl grid-cols-1 gap-x-4 gap-y-2 sm:grid-cols-2">
        <dt className="font-medium">{t("patients.sex")}</dt>
        <dd>{p.sex}</dd>
        <dt className="font-medium">{t("patients.dateOfBirth")}</dt>
        <dd>{formatDateOnly(p.dateOfBirth)}</dd>
        <dt className="font-medium">{t("patients.phone")}</dt>
        <dd>{p.phone}</dd>
        <dt className="font-medium">{t("patients.address")}</dt>
        <dd>{p.address}</dd>
        <dt className="font-medium">{t("patients.nextOfKin")}</dt>
        <dd>{[p.nextOfKinName, p.nextOfKinPhone].filter(Boolean).join(" · ") || "—"}</dd>
      </dl>

      <section>
        <h2 className="text-xl font-semibold">{t("patients.visitHistory")}</h2>
        {!visits.ok || visits.data.length === 0 ? (
          <p>{t("patients.noVisits")}</p>
        ) : (
          <ul className="list-disc pl-5">
            {visits.data.map((v) => (
              <li key={v.id}>
                {formatDateOnly(v.visitDate)} · {v.source === "paper" ? t("patients.sourcePaper") : t("patients.sourceLive")}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
