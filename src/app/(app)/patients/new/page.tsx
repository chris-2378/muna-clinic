import type { Metadata } from "next";
import { requireRouteRole } from "@/lib/auth/session";
import { createTranslator, getMessages } from "@/lib/i18n/messages";
import { PatientForm } from "../patient-form";

export const metadata: Metadata = { title: "Register patient · Muna" };

/** /patients/new (SRS §10): Reception, Admin. FR-1.1, FR-1.2, FR-1.5. */
export default async function NewPatientPage() {
  const user = await requireRouteRole("/patients/new");
  const t = createTranslator(getMessages(user.language));
  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-2xl font-semibold">{t("patients.register")}</h1>
      <PatientForm mode="create" />
    </div>
  );
}
