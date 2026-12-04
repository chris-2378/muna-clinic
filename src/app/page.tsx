import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { LandingHeader } from "@/features/landing/LandingHeader";
import { LandingHero } from "@/features/landing/LandingHero";
import {
  BamendaSection,
  FeaturesSection,
  FinalCtaSection,
  JourneySection,
  LandingFooter,
  ProblemSection,
  RolesSection,
  RoadmapSection,
  SecuritySection,
  TeamSection,
} from "@/features/landing/sections";
import { StaffLoginLink } from "@/features/landing/StaffLoginLink";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("landing.meta");
  return { title: t("title"), description: t("description") };
}

/**
 * "/": the public landing page (SRS v1.1 scope addition). No login needed;
 * staff reach /login from the "Staff login" buttons. Every other page stays
 * protected (src/lib/auth/routes.ts allows "/" by exact match only).
 */
export default function LandingPage() {
  return (
    <>
      <LandingHeader />
      <main id="main" tabIndex={-1} className="flex flex-col">
        <LandingHero loginButton={<StaffLoginLink variant="accent" size="lg" />} />
        <ProblemSection />
        <JourneySection />
        <FeaturesSection />
        <BamendaSection />
        <RolesSection />
        <SecuritySection />
        <RoadmapSection />
        <TeamSection />
        <FinalCtaSection />
      </main>
      <LandingFooter />
    </>
  );
}
