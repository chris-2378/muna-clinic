import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requireRouteRole } from "@/lib/auth/session";
import { getPatient } from "@/lib/actions/patients";
import { createTranslator, getMessages } from "@/lib/i18n/messages";
import { PatientForm } from "../../patient-form";

export const metadata: Metadata = { title: "Edit patient · Muna" };

/** FR-1.6: Receptionist and Admin edit details; every change is logged (trigger). */
export default async function EditPatientPage(props: PageProps<"/patients/[id]/edit">) {
  const { id } = await props.params;
  const user = await requireRouteRole("/patients/[id]/edit");
  const t = createTranslator(getMessages(user.language));

  const r = await getPatient(id);
  if (!r.ok) notFound();
  const p = r.data;

  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-2xl font-semibold">{t("patients.editTitle", { munaId: p.munaId })}</h1>
      <PatientForm
        mode="edit"
        patientId={p.id}
        initial={{
          fullName: p.fullName,
          sex: p.sex,
          dateOfBirth: p.dateOfBirth,
          phone: p.phone,
          address: p.address,
          nextOfKinName: p.nextOfKinName ?? "",
          nextOfKinPhone: p.nextOfKinPhone ?? "",
        }}
      />
    </div>
  );
}
