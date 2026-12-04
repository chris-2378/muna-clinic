import type { Metadata } from "next";
import Link from "next/link";
import { requireRouteRole } from "@/lib/auth/session";
import { ROUTE_ROLES } from "@/lib/auth/routes";
import { createTranslator, getMessages } from "@/lib/i18n/messages";
import { PatientSearch } from "./patient-search";

export const metadata: Metadata = { title: "Patients · Muna" };

/** /patients (SRS §10): Reception, Nurse, Doctor, Admin. */
export default async function PatientsPage() {
  const user = await requireRouteRole("/patients");
  const t = createTranslator(getMessages(user.language));
  const canRegister = ROUTE_ROLES["/patients/new"].includes(user.role);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl font-semibold">{t("patients.title")}</h1>
        {canRegister && (
          <Link href="/patients/new" className="rounded bg-zinc-900 px-3 py-2 text-white">
            {t("patients.register")}
          </Link>
        )}
      </div>
      <PatientSearch />
    </div>
  );
}
