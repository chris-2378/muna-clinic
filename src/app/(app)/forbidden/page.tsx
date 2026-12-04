import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { Doctor } from "@/components/illustrations";
import { ButtonLink } from "@/components/ui";
import { requireUser } from "@/features/auth/session";
import { HOME_PATH } from "@/lib/auth/routes";

export const metadata: Metadata = { title: "Access denied · Muna" };

/**
 * /forbidden (W2): where a signed-in user lands when their role may not open a
 * page. requireAccess() (and, later, Chris's proxy) redirect here and log the attempt.
 */
export default function ForbiddenPage() {
  return (
    <Suspense fallback={null}>
      <Forbidden />
    </Suspense>
  );
}

async function Forbidden() {
  await requireUser();
  const t = await getTranslations("forbidden");
  return (
    <div className="mx-auto flex max-w-xl flex-col items-center gap-4 py-8 text-center">
      <Doctor pose="stop" size={200} />
      <h1 className="text-4xl text-forest">{t("title")}</h1>
      <p className="text-lg text-ink">{t("message")}</p>
      <ButtonLink href={HOME_PATH} size="lg" className="mt-2">
        {t("backToDashboard")}
      </ButtonLink>
    </div>
  );
}
