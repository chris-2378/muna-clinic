import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { requireAccess } from "@/features/auth/session";
import { PatientForm } from "@/features/patients/PatientForm";

export const metadata: Metadata = { title: "Register patient · Muna" };

/** /patients/new: Receptionist and Admin only (SRS 10, FR-1.1). */
export default function NewPatientPage() {
  return (
    <Suspense fallback={null}>
      <NewPatient />
    </Suspense>
  );
}

async function NewPatient() {
  await requireAccess("/patients/new");
  const t = await getTranslations("patients.form");
  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-6">
      <h1 className="no-print text-4xl text-forest">{t("titleNew")}</h1>
      <PatientForm mode="create" />
    </div>
  );
}
