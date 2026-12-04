import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { LandingHeader } from "@/features/landing/LandingHeader";
import { LandingHero } from "@/features/landing/LandingHero";
import {
  CardSection,
  CareSection,
  FaqSection,
  FinalCtaSection,
  LandingFooter,
  PrivacySection,
  ServicesSection,
  TeamSection,
  VisitSection,
} from "@/features/landing/sections";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("landing.meta");
  return { title: t("title"), description: t("description") };
}

/**
 * "/": the public website of Santé Plus Polyclinic (SRS v1.1 scope addition):
 * services, how a visit works, the Muna card, safe care, the care team,
 * privacy and patient questions. Staff reach /login from "Staff login".
 * Every other page stays protected (src/lib/auth/routes.ts allows "/" by exact match only).
 */
export default async function LandingPage() {
  const tCommon = await getTranslations("common");
  return (
    <>
      <LandingHeader />
      <main id="main" tabIndex={-1} className="flex flex-col">
        <LandingHero clinic={tCommon("clinicName")} />
        <ServicesSection />
        <VisitSection />
        <CardSection />
        <CareSection />
        <TeamSection />
        <PrivacySection />
        <FaqSection />
        <FinalCtaSection />
      </main>
      <LandingFooter />
    </>
  );
}
