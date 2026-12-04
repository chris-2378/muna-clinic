import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { requireAccess } from "@/features/auth/session";
import { getPatient } from "@/features/patients/data";
import { PatientForm } from "@/features/patients/PatientForm";
import { toPatientFormValues } from "@/features/patients/validation";

export const metadata: Metadata = { title: "Edit patient · Muna" };

/** /patients/[id]/edit: Receptionist and Admin only (FR-1.6). Reuses the registration form. */
export default function EditPatientPage({ params }: PageProps<"/patients/[id]/edit">) {
  return (
    <Suspense fallback={null}>
      <EditPatient params={params} />
    </Suspense>
  );
}

async function EditPatient({ params }: { params: PageProps<"/patients/[id]/edit">["params"] }) {
  const { id } = await params;
  await requireAccess(`/patients/${id}/edit`);
  // The estimated age is computed from "today": render at request time (Cache Components).
  await connection();
  const patient = await getPatient(id);
  if (!patient) notFound();
  const t = await getTranslations("patients.form");

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-6">
      <div>
        <h1 className="text-4xl text-forest">{t("titleEdit")}</h1>
        <p className="mt-2 text-lg text-ink">
          {patient.full_name} · <span className="font-mono">{patient.muna_id}</span>
        </p>
      </div>
      <PatientForm mode="edit" patientId={patient.id} initialValues={toPatientFormValues(patient)} />
    </div>
  );
}
