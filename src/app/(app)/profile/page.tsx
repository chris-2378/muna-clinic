import { BadgeCheck, Clock, KeyRound, Languages, Lock, Mail, ShieldCheck } from "lucide-react";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { LanguageSwitch } from "@/components/shell/LanguageSwitch";
import { LogoutButton } from "@/components/shell/LogoutButton";
import { getIdleTimes } from "@/components/shell/idle-config";
import { ICON_STROKE } from "@/components/ui";
import { requireAccess } from "@/features/auth/session";
import { getMyProfile } from "@/features/profile/data";
import { changePasswordAction } from "@/features/auth/actions";
import { ActionForm } from "@/components/forms/ActionForm";
import { TextField } from "@/components/forms/Fields";
import { PhotoPicker } from "@/features/profile/PhotoPicker";
import { ProfileForm } from "@/features/profile/ProfileForm";
import { hasRegistrationNumber, toProfileFormValues } from "@/features/profile/validation";
import { formatDateTime } from "@/lib/format";

export const metadata: Metadata = { title: "My profile · Muna" };

/**
 * /profile: every staff member sees and edits their OWN profile (SRS v1.1
 * addition). Name, email, role and status are managed by the Admin (FR-9.1/9.2)
 * and shown read-only; photo, contact, professional details, emergency contact
 * and language are the user's own.
 */
export default function ProfilePage() {
  return (
    <Suspense fallback={null}>
      <Profile />
    </Suspense>
  );
}

async function Profile() {
  await requireAccess("/profile");
  const profile = await getMyProfile();
  const t = await getTranslations();
  const idleMinutes = Math.round(getIdleTimes().logoutAfterMs / 60000);

  const account = [
    { icon: Mail, label: t("profile.account.email"), value: <span className="font-mono">{profile.email}</span> },
    { icon: BadgeCheck, label: t("profile.account.role"), value: t(`roles.${profile.role}`) },
    { icon: ShieldCheck, label: t("profile.account.status"), value: t("profile.account.active") },
    { icon: Clock, label: t("profile.account.session"), value: t("profile.account.sessionValue", { minutes: idleMinutes }) },
  ];

  return (
    <div className="mx-auto flex max-w-5xl flex-col gap-6">
      {/* Identity card */}
      <section
        aria-labelledby="profile-heading"
        data-surface="forest"
        className="relative overflow-hidden rounded-3xl bg-forest p-5 text-white md:p-8"
      >
        <span aria-hidden="true" className="absolute -right-16 -top-20 h-56 w-56 rounded-full bg-forest-dark" />
        <span aria-hidden="true" className="absolute -bottom-24 right-24 h-48 w-48 rounded-full bg-lime/15" />
        <div className="relative flex flex-col gap-2">
          <p className="text-sm font-semibold uppercase tracking-[0.14em] text-lime">{t("profile.eyebrow")}</p>
          <h1 id="profile-heading" className="text-4xl text-white md:text-5xl">
            {profile.fullName}
          </h1>
          <p className="flex flex-wrap items-center gap-2 text-white">
            <span className="rounded-full bg-lime px-3 py-1 text-sm font-bold text-forest">{t(`roles.${profile.role}`)}</span>
            {profile.title && <span>{profile.title}</span>}
          </p>
          {profile.updatedAt && (
            <p className="text-sm text-white">{t("profile.updatedAt", { date: formatDateTime(profile.updatedAt) })}</p>
          )}
        </div>
      </section>

      <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
        <div className="flex flex-col gap-6">
          <section aria-labelledby="photo-title" className="rounded-2xl border border-line bg-white p-5 md:p-6">
            <h2 id="photo-title" className="mb-4 text-xl font-bold text-forest">
              {t("profile.photo.title")}
            </h2>
            <PhotoPicker name={profile.fullName} initialPhoto={profile.photo} />
          </section>
          <section aria-labelledby="details-title" className="flex flex-col gap-4">
            <h2 id="details-title" className="text-2xl font-bold text-forest">
              {t("profile.form.title")}
            </h2>
            <ProfileForm initialValues={toProfileFormValues(profile)} showRegistration={hasRegistrationNumber(profile.role)} />
          </section>
        </div>

        <div className="flex flex-col gap-6">
          <section aria-labelledby="account-title" className="rounded-2xl bg-mist p-5 md:p-6">
            <h2 id="account-title" className="flex items-center gap-2 text-xl font-bold text-forest">
              <Lock aria-hidden="true" strokeWidth={ICON_STROKE} className="h-5 w-5" />
              {t("profile.account.title")}
            </h2>
            <dl className="mt-4 flex flex-col divide-y divide-line">
              {account.map(({ icon: Icon, label, value }) => (
                <div key={label} className="flex items-start gap-3 py-3">
                  <Icon aria-hidden="true" strokeWidth={ICON_STROKE} className="mt-0.5 h-5 w-5 shrink-0 text-forest" />
                  <div className="min-w-0">
                    <dt className="text-sm text-ink-muted">{label}</dt>
                    <dd className="break-words font-semibold text-ink">{value}</dd>
                  </div>
                </div>
              ))}
            </dl>
            <p className="mt-3 text-sm text-ink-muted">{t("profile.account.managedByAdmin")}</p>
          </section>

          <section aria-labelledby="language-title" className="rounded-2xl border border-line bg-white p-5 md:p-6">
            <h2 id="language-title" className="flex items-center gap-2 text-xl font-bold text-forest">
              <Languages aria-hidden="true" strokeWidth={ICON_STROKE} className="h-5 w-5" />
              {t("profile.language.title")}
            </h2>
            <p className="mb-4 mt-1 text-ink-muted">{t("profile.language.text")}</p>
            <LanguageSwitch className="items-start" />
          </section>

          <section aria-labelledby="password-title" className="rounded-2xl border border-line bg-white p-5 md:p-6">
            <h2 id="password-title" className="flex items-center gap-2 text-xl font-bold text-forest">
              <KeyRound aria-hidden="true" strokeWidth={ICON_STROKE} className="h-5 w-5" />
              {t("profile.password.title")}
            </h2>
            <p className="mb-4 mt-1 text-ink-muted">{t("profile.password.text")}</p>
            <ActionForm action={changePasswordAction} submitLabel={t("profile.password.submit")} resetOnSuccess>
              <TextField label={t("profile.password.current")} name="current_password" type="password" autoComplete="current-password" required />
              <TextField label={t("profile.password.new")} hint={t("profile.password.hint")} name="new_password" type="password" autoComplete="new-password" minLength={10} required />
              <TextField label={t("profile.password.confirm")} name="confirm_password" type="password" autoComplete="new-password" minLength={10} required />
            </ActionForm>
          </section>

          <section aria-labelledby="signout-title" className="rounded-2xl border border-line bg-white p-5 md:p-6">
            <h2 id="signout-title" className="text-xl font-bold text-forest">
              {t("profile.signOut.title")}
            </h2>
            <p className="mb-4 mt-1 text-ink-muted">{t("profile.signOut.text")}</p>
            <LogoutButton />
          </section>
        </div>
      </div>
    </div>
  );
}
