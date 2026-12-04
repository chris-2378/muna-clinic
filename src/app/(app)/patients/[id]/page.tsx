import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Pencil } from "lucide-react";
import { connection } from "next/server";
import { Suspense } from "react";
import { Receptionist } from "@/components/illustrations";
import { AlertBanner, Badge, ButtonLink, Card, EmptyState, ICON_STROKE } from "@/components/ui";
import { requireAccess } from "@/features/auth/session";
import { getPatient } from "@/features/patients/data";
import { PatientCard } from "@/features/patients/PatientCard";
import { formatAge, formatDate, formatDateTime, formatPhone } from "@/lib/format";
import { canAccessPath, canEditPatient } from "@/lib/nav";
import type { Role } from "@/lib/roles";
import { ActionForm } from "@/components/forms/ActionForm";
import { SelectField } from "@/components/forms/Fields";
import { addToQueueAction } from "@/features/clinic/actions";
import { listPatientVisits, PRIORITIES } from "@/features/clinic/data";
import { StatusBadge } from "@/features/clinic/labels";

export const metadata: Metadata = { title: "Patient record · Muna" };

/**
 * /patients/[id] (FR-1.6, FR-9.4). Every role may open it; getPatient writes the
 * "view" audit entry. Receptionist and Admin get Edit and the QR card; Lab,
 * Pharmacy and Cashier see demographics read-only (decision 9).
 */
export default function PatientRecordPage({ params, searchParams }: PageProps<"/patients/[id]">) {
  return (
    <Suspense fallback={null}>
      <PatientRecord params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function PatientRecord({
  params,
  searchParams,
}: {
  params: PageProps<"/patients/[id]">["params"];
  searchParams: PageProps<"/patients/[id]">["searchParams"];
}) {
  const { id } = await params;
  const user = await requireAccess(`/patients/${id}`);
  // Ages are computed from "today": render at request time (Cache Components).
  await connection();
  const t = await getTranslations();
  const tFormat = await getTranslations("format");
  const patient = await getPatient(id);
  const canSearch = canAccessPath(user.role, "/patients");

  if (!patient) {
    return (
      <EmptyState
        illustration={<Receptionist pose="search" size={170} />}
        title={t("patients.record.notFoundTitle")}
        action={
          canSearch ? (
            <ButtonLink href="/patients" variant="secondary">
              {t("patients.record.backToSearch")}
            </ButtonLink>
          ) : undefined
        }
      >
        {t("patients.record.notFound")}
      </EmptyState>
    );
  }

  const updated = (await searchParams).updated === "1";
  const canEdit = canEditPatient(user.role);
  const age = formatAge(patient.date_of_birth, patient.dob_is_estimated, tFormat);
  const notRecorded = <span className="text-ink-muted">{t("common.notRecorded")}</span>;

  const details: Array<{ label: string; value: React.ReactNode; mono?: boolean }> = [
    { label: t("patients.fields.munaId"), value: patient.muna_id, mono: true },
    { label: t("patients.fields.sex"), value: t(`patients.fields.${patient.sex}`) },
    {
      label: t("patients.fields.dateOfBirth"),
      value: (
        <span className="flex flex-wrap items-center gap-2">
          <span className="font-mono">{formatDate(patient.date_of_birth)}</span>
          {patient.dob_is_estimated && <Badge variant="info">{t("patients.record.estimated")}</Badge>}
        </span>
      ),
    },
    { label: t("patients.fields.age"), value: age },
    { label: t("patients.fields.phone"), value: formatPhone(patient.phone), mono: true },
    { label: t("patients.fields.address"), value: patient.address },
    { label: t("patients.fields.nextOfKinName"), value: patient.next_of_kin_name ?? notRecorded },
    {
      label: t("patients.fields.nextOfKinPhone"),
      value: patient.next_of_kin_phone ? formatPhone(patient.next_of_kin_phone) : notRecorded,
      mono: patient.next_of_kin_phone !== null,
    },
    { label: t("patients.fields.registeredOn"), value: formatDateTime(patient.created_at), mono: true },
  ];

  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-6">
      <div className="no-print flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-ink-muted">{t("patients.record.title")}</p>
          <h1 className="text-4xl text-forest">{patient.full_name}</h1>
          <p className="mt-1 font-mono text-xl text-ink">{patient.muna_id}</p>
        </div>
        <div className="flex flex-wrap gap-3">
          {canSearch && (
            <ButtonLink href="/patients" variant="ghost">
              {t("patients.record.backToSearch")}
            </ButtonLink>
          )}
          {canEdit && (
            <ButtonLink href={`/patients/${patient.id}/edit`}>
              <Pencil aria-hidden="true" strokeWidth={ICON_STROKE} className="h-5 w-5" />
              {t("patients.record.editDetails")}
            </ButtonLink>
          )}
        </div>
      </div>

      {updated && <AlertBanner variant="success">{t("patients.form.updated")}</AlertBanner>}
      {!canEdit && <AlertBanner variant="info">{t("patients.record.readOnly")}</AlertBanner>}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_auto]">
        <Card className="no-print">
          <h2 className="text-xl font-bold text-forest">{t("patients.record.details")}</h2>
          <dl className="mt-4 grid gap-x-6 gap-y-4 sm:grid-cols-2">
            {details.map((item) => (
              <div key={item.label} className="flex flex-col gap-0.5">
                <dt className="text-sm font-semibold text-ink-muted">{item.label}</dt>
                <dd className={item.mono ? "font-mono text-ink" : "text-ink"}>{item.value}</dd>
              </div>
            ))}
          </dl>
        </Card>

        {canEdit && (
          <section aria-labelledby="card-title" className="flex flex-col gap-3">
            <h2 id="card-title" className="no-print text-xl font-bold text-forest">
              {t("patients.card.title")}
            </h2>
            <PatientCard patient={patient} reprint />
          </section>
        )}
      </div>

      <VisitHistory patientId={patient.id} role={user.role} />
    </div>
  );
}

const OPEN_STATUSES = new Set(["waiting", "vitals_done", "in_consultation", "waiting_for_lab"]);

/** FR-1.6 visit history (live and paper), and "Add to queue" for Receptionist (FR-2.1). */
async function VisitHistory({ patientId, role }: { patientId: string; role: Role }) {
  const t = await getTranslations();
  const visits = await listPatientVisits(patientId);
  const inQueue = visits.some((v) => v.source === "live" && OPEN_STATUSES.has(v.status));
  const canQueue = role === "receptionist";
  const priorityOptions = PRIORITIES.map((p) => ({ value: p, label: t(`priority.${p}`) }));

  return (
    <Card tone="mist" className="no-print flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-xl font-bold text-forest">{t("patients.record.visitHistory")}</h2>
        {inQueue && <Badge variant="info">{t("queue.inQueueNow")}</Badge>}
      </div>
      {canQueue && !inQueue && (
        <ActionForm action={addToQueueAction} submitLabel={t("queue.add")} inline>
          <input type="hidden" name="patient_id" value={patientId} />
          <SelectField label={t("queue.columns.priority")} name="priority" defaultValue="none" options={priorityOptions} />
        </ActionForm>
      )}
      {visits.length === 0 ? (
        <p className="text-ink-muted">{t("patients.record.noVisits")}</p>
      ) : (
        <ul className="flex flex-col divide-y divide-line rounded-2xl bg-white">
          {visits.map((v) => (
            <li key={v.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
              <span className="font-mono font-semibold">{formatDateTime(v.occurred_at)}</span>
              {v.queue_label && <span className="font-mono text-ink-muted">{v.queue_label}</span>}
              <StatusBadge status={v.status} />
              {v.source === "paper" && (
                <Badge variant="info" showIcon={false}>
                  {t("consultation.paper")}
                </Badge>
              )}
              {role === "doctor" && (v.source === "paper" || ["in_consultation", "waiting_for_lab", "done"].includes(v.status)) && (
                <ButtonLink href={`/visits/${v.id}/consultation`} variant="ghost" className="ml-auto">
                  {t("patients.record.openVisit")}
                </ButtonLink>
              )}
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
