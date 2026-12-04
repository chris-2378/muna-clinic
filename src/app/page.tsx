import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { LandingHeader } from "@/features/landing/LandingHeader";
import { LandingHero } from "@/features/landing/LandingHero";
import { ServicesStrip, TrustSection } from "@/features/landing/compact";
import { FinalCtaSection, LandingFooter, TeamSection, VisitSection } from "@/features/landing/sections";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("landing.meta");
  return { title: t("title"), description: t("description") };
}

/**
 * "/": the public website of Santé Plus Polyclinic (SRS v1.1 scope addition):
 * kept short and visual (v1.2): what we do, how a visit works, why Muna
 * (card, urgent first, bilingual, private, works on paper) and the care team. Staff reach /login from "Staff login".
 * Every other page stays protected (src/lib/auth/routes.ts allows "/" by exact match only).
 */
export default async function LandingPage() {
  const tCommon = await getTranslations("common");
  return (
    <>
      <LandingHeader />
      <main id="main" tabIndex={-1} className="flex flex-col">
        <LandingHero clinic={tCommon("clinicName")} />
        <ServicesStrip />
        <VisitSection />
        <TrustSection />
        <TeamSection />
        <FinalCtaSection />
      </main>
      <LandingFooter />
    </>
  );
}
