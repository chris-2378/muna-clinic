import type { Metadata } from "next";
import { requireSessionUser } from "@/lib/auth/session";
import { createTranslator, getMessages } from "@/lib/i18n/messages";

export const metadata: Metadata = { title: "Access denied · Muna" };

/** W2: shown after a denied page; the attempt has already been logged (Q5). */
export default async function AccessDeniedPage() {
  const user = await requireSessionUser();
  const t = createTranslator(getMessages(user.language));
  return (
    <div>
      <h1 className="text-2xl font-semibold">{t("access.deniedTitle")}</h1>
      <p className="mt-2">{t("access.deniedBody")}</p>
    </div>
  );
}
