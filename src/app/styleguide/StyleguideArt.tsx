'use client';

import { motion } from 'motion/react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import type { ReactNode } from 'react';
import {
  Admin,
  Cashier,
  ConfettiBurst,
  Doctor,
  LabTechnician,
  MotherWithBaby,
  Nurse,
  Pharmacist,
  Receptionist,
  RoleCharacter,
  Sticker,
  Swirl,
} from '@/components/illustrations';
import { Stagger, StaggerItem } from '@/components/motion/Motion';
import { Button, Card, EmptyState } from '@/components/ui';
import { LoginHero } from '@/features/auth/LoginHero';
import { LoginPanel } from '@/features/auth/LoginPanel';
import { ROLES } from '@/lib/roles';
import { useMotionSafe } from '@/lib/motion';
import { Section, Specimen } from './Section';

function CastCard({ label, children }: { label: string; children: ReactNode }) {
  return (
    <Card tone="white" className="flex flex-col items-center gap-2 p-4">
      {children}
      <span className="font-mono text-sm text-ink-muted">{label}</span>
    </Card>
  );
}

/** Characters, empty states, motion and the login hero. */
export function StyleguideArt() {
  const t = useTranslations();
  const { reduced } = useMotionSafe();
  const [animated, setAnimated] = useState(true);
  const [replay, setReplay] = useState(0);
  const size = 230;

  return (
    <>
      <Section
        id="characters"
        title="Characters"
        note="Original cast, flat SVG, 3px ink outlines. Idle wobble + blink (off with reduced motion). Only on hero, greeting, empty states, success, forbidden and timeout."
      >
        <div className="mb-4 flex flex-wrap items-center gap-3">
          <Button variant="secondary" onClick={() => setAnimated((on) => !on)} aria-pressed={animated}>
            Idle animation: {animated ? 'on' : 'off'}
          </Button>
          {reduced && <span className="text-ink-muted">Your system asks for reduced motion, so all loops are off.</span>}
        </div>
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
          <CastCard label="Receptionist · wave">
            <Receptionist pose="wave" size={size} animated={animated} />
          </CastCard>
          <CastCard label="Receptionist · search">
            <Receptionist pose="search" size={size} animated={animated} />
          </CastCard>
          <CastCard label="Receptionist · clock">
            <Receptionist pose="clock" size={size} animated={animated} />
          </CastCard>
          <CastCard label="Nurse · stethoscope">
            <Nurse pose="stethoscope" size={size} animated={animated} />
          </CastCard>
          <CastCard label="Nurse · coffee">
            <Nurse pose="coffee" size={size} animated={animated} />
          </CastCard>
          <CastCard label="Doctor · thumbsUp">
            <Doctor pose="thumbsUp" size={size} animated={animated} />
          </CastCard>
          <CastCard label="Doctor · point">
            <Doctor pose="point" size={size} animated={animated} />
          </CastCard>
          <CastCard label="Doctor · stop">
            <Doctor pose="stop" size={size} animated={animated} />
          </CastCard>
          <CastCard label="LabTechnician">
            <LabTechnician size={size} animated={animated} />
          </CastCard>
          <CastCard label="Pharmacist · bottle">
            <Pharmacist pose="bottle" size={size} animated={animated} />
          </CastCard>
          <CastCard label="Pharmacist · thumbsUp">
            <Pharmacist pose="thumbsUp" size={size} animated={animated} />
          </CastCard>
          <CastCard label="MotherWithBaby">
            <MotherWithBaby size={size} animated={animated} />
          </CastCard>
          <CastCard label="Admin">
            <Admin size={size} animated={animated} />
          </CastCard>
          <CastCard label="Cashier">
            <Cashier size={size} animated={animated} />
          </CastCard>
        </div>

        <h3 className="mt-10 text-xl font-bold text-forest">Dashboard greeting, one per role</h3>
        <div className="mt-4 grid gap-4 md:grid-cols-2">
          {ROLES.map((role) => (
            <Card key={role} tone="mist" className="flex items-center gap-4 p-4">
              <RoleCharacter role={role} size={110} animated={animated} />
              <div>
                <p className="font-display text-3xl font-extrabold text-forest">{t('dashboard.welcome', { name: 'Nemia' })}</p>
                <p className="text-ink-muted">{t('dashboard.role', { role: t(`roles.${role}`) })}</p>
              </div>
            </Card>
          ))}
        </div>
      </Section>

      <Section id="empty" title="Empty states & special screens">
        <div className="grid gap-4 lg:grid-cols-2">
          <Card>
            <EmptyState
              illustration={<Receptionist pose="search" size={160} />}
              title={t('patients.search.noResultsTitle')}
              action={<Button variant="accent">{t('patients.search.registerNew')}</Button>}
            >
              {t('patients.search.noResultsHelp')}
            </EmptyState>
          </Card>
          <Card>
            <EmptyState illustration={<Nurse pose="coffee" size={160} />} title={t('queue.emptyTitle')}>
              {t('queue.emptyText')}
            </EmptyState>
          </Card>
          <Card>
            <EmptyState illustration={<Pharmacist pose="thumbsUp" size={160} />} title={t('pharmacy.alertsEmptyTitle')}>
              {t('pharmacy.alertsEmptyText')}
            </EmptyState>
          </Card>
          <Card>
            <EmptyState
              illustration={<Doctor pose="stop" size={160} />}
              title={t('forbidden.title')}
              action={<Button>{t('forbidden.backToDashboard')}</Button>}
            >
              {t('forbidden.message')}
            </EmptyState>
          </Card>
        </div>
      </Section>

      <Section
        id="motion"
        title="Motion"
        note="Decorative motion only here, never on work screens. Turn on 'reduce motion' in your OS to check that everything stops."
      >
        <div className="grid gap-6 lg:grid-cols-2">
          <Specimen label="Success moment · doctor thumbs up + lime confetti (patient registered only)">
            <Card className="relative flex flex-col items-center gap-2 overflow-hidden">
              <div className="relative flex items-center justify-center">
                <ConfettiBurst key={`confetti-${replay}`} className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2" />
                <Doctor pose="thumbsUp" size={170} />
              </div>
              <p className="font-display text-3xl font-extrabold text-forest">{t('patients.form.createdTitle')}</p>
              <p className="font-mono text-lg">SP-2026-00012</p>
            </Card>
          </Specimen>

          <Specimen label="Stickers pop in (overshoot) then float · swirl draws in (1.2 s)">
            <Card tone="mist" className="relative min-h-72 overflow-hidden">
              <div key={`stickers-${replay}`} className="flex flex-col items-start gap-6">
                <Sticker rotate={-6} delay={0.1}>
                  {t('login.hero.stickerBilingual')}
                </Sticker>
                <Sticker rotate={4} delay={0.25} className="ml-16">
                  {t('login.hero.stickerPowerCuts')}
                </Sticker>
                <Sticker rotate={-3} delay={0.4} className="ml-6">
                  {t('login.hero.stickerMadeFor')}
                </Sticker>
              </div>
              <Swirl key={`swirl-${replay}`} className="pointer-events-none absolute -right-10 -top-4 h-72 w-44" strokeWidth={12} />
            </Card>
          </Specimen>

          <Specimen label="Stagger · cards 40 ms apart, first load only">
            <Stagger key={`stagger-${replay}`} className="grid grid-cols-2 gap-3">
              {(['mist', 'forest', 'mint', 'lime'] as const).map((tone) => (
                <StaggerItem key={tone}>
                  <Card tone={tone} className="p-4 font-semibold">
                    {tone}
                  </Card>
                </StaggerItem>
              ))}
            </Stagger>
          </Specimen>

          <Specimen label="Button press · scale 0.97 in under 100 ms (CSS)">
            <div className="flex flex-wrap gap-3">
              <Button>{t('login.submit')}</Button>
              <motion.div whileTap={{ scale: 0.97 }} className="inline-flex">
                <Card tone="lime" className="cursor-pointer select-none p-4 font-semibold">
                  motion whileTap
                </Card>
              </motion.div>
            </div>
          </Specimen>
        </div>
        <Button variant="accent" className="mt-6" onClick={() => setReplay((n) => n + 1)}>
          Replay animations
        </Button>
      </Section>

      <Section id="hero" title="Login hero" note="The real /login page: hero 55% + form 45% (stacked on tablet portrait). Open /login to try the form.">
        <div key={`hero-${replay}`} className="grid overflow-hidden rounded-2xl border border-line lg:grid-cols-[55fr_45fr]">
          <LoginHero className="min-h-[720px]" />
          <LoginPanel redirectTo="/dashboard" notice={null} mockAuth={false} />
        </div>
      </Section>
    </>
  );
}
