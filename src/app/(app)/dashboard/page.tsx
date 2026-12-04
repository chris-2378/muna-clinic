import {
  ArrowRight,
  Bell,
  BellRing,
  CalendarDays,
  Clock,
  Eye,
  FlaskConical,
  HeartPulse,
  ListOrdered,
  Lock,
  NotebookPen,
  Pill,
  ShieldCheck,
  Stethoscope,
  UserPlus,
  Users,
} from "lucide-react";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { RoleCharacter } from "@/components/illustrations";
import { Stagger, StaggerItem } from "@/components/motion/Motion";
import { getIdleTimes } from "@/components/shell/idle-config";
import { ICON_STROKE } from "@/components/ui";
import { requireAccess } from "@/features/auth/session";
import { getRoleTasks } from "@/features/dashboard/role-work";
import { getPatientStats, listRecentPatients } from "@/features/patients/data";
import { Avatar } from "@/features/profile/Avatar";
import { getMyProfile } from "@/features/profile/data";
import { hasRegistrationNumber } from "@/features/profile/validation";
import { cn } from "@/lib/cn";
import { clinicDateTimeParts } from "@/lib/dates";
import { formatDate, formatDateTime } from "@/lib/format";
import { ActionButton } from "@/components/forms/ActionForm";
import { markNotificationReadAction } from "@/features/clinic/actions";
import { getDashboardCounts, listMyNotifications } from "@/features/clinic/data";
import type { DashboardCounts } from "@/features/clinic/data";
import type { Role } from "@/lib/roles";

export const metadata: Metadata = { title: "Dashboard · Muna" };

/** Quick-action tile colours (text on each meets 4.5:1). */
const QUICK_TONES = [
  { card: "bg-forest text-white", bubble: "bg-lime text-forest" },
  { card: "bg-lime text-forest", bubble: "bg-forest text-lime" },
  { card: "bg-white border border-line text-forest", bubble: "bg-mint text-forest" },
  { card: "bg-mint text-forest", bubble: "bg-forest text-white" },
] as const;

/**
 * /dashboard: the role's home (SRS 10: "role-specific home: today's queue
 * count, alerts, shortcuts"). Greeting with the role's character, the role's
 * live shortcuts, patient counts and the newest registrations where the role
 * may see patients, ALL the role's work from SRS 5.2 (built screens as links,
 * the rest marked "Coming soon"), and the two privacy rules every user lives by.
 */
export default function DashboardPage() {
  return (
    <Suspense fallback={null}>
      <Dashboard />
    </Suspense>
  );
}

function greetingKey(hour: number): "morning" | "afternoon" | "evening" {
  if (hour < 12) return "morning";
  if (hour < 18) return "afternoon";
  return "evening";
}

async function Dashboard() {
  const user = await requireAccess("/dashboard");
  await connection(); // greeting and "today" depend on the request time
  const t = await getTranslations();
  const [profile, stats, recent, counts, notifications] = await Promise.all([
    getMyProfile(),
    getPatientStats(),
    listRecentPatients(5),
    getDashboardCounts(),
    listMyNotifications(),
  ]);
  const unread = notifications.filter((n) => n.read_at === null);
  const tiles = countTiles(user.role, counts);

  const now = new Date();
  const firstName = user.fullName.split(" ").at(-1) ?? user.fullName;
  const tasks = getRoleTasks(user.role);
  const ready = tasks.filter((task) => task.ready && task.key !== "myProfile");
  const idleMinutes = Math.round(getIdleTimes().logoutAfterMs / 60000);

  const checklist = [
    profile.photo !== null,
    profile.phone !== null,
    profile.title !== null,
    profile.emergencyContactName !== null,
    ...(hasRegistrationNumber(user.role) ? [profile.registrationNumber !== null] : []),
  ];
  const done = checklist.filter(Boolean).length;
  const percent = Math.round((done / checklist.length) * 100);

  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-8">
      {/* Greeting */}
      <section aria-labelledby="greeting" className="relative overflow-hidden rounded-3xl bg-mint">
        <span aria-hidden="true" className="absolute -right-10 -top-16 h-56 w-56 rounded-full bg-lime/60 md:h-72 md:w-72" />
        <span aria-hidden="true" className="absolute -bottom-20 left-1/3 h-40 w-40 rounded-full bg-white/50" />
        <div className="relative flex items-end gap-3 p-5 pb-0 md:gap-6 md:p-8 md:pb-0">
          <div className="flex min-w-0 flex-1 flex-col gap-3 pb-5 md:pb-8">
            <p className="inline-flex w-fit items-center gap-2 rounded-full bg-white/80 px-3 py-1 text-sm font-semibold text-forest">
              <CalendarDays aria-hidden="true" strokeWidth={ICON_STROKE} className="h-4 w-4" />
              <span className="font-mono">{formatDate(now)}</span>
            </p>
            <div className="flex items-center gap-3">
              <Avatar name={user.fullName} photo={profile.photo} size={52} className="hidden sm:inline-flex" />
              <h1 id="greeting" className="text-[clamp(1.9rem,6vw,3rem)] leading-tight text-forest">
                {t(`dashboard.greeting.${greetingKey(clinicDateTimeParts(now).hour)}`, { name: firstName })}
              </h1>
            </div>
            <p className="max-w-xl text-lg text-ink">{t(`dashboard.intro.${user.role}`)}</p>
            <Link
              href="/profile"
              className="mt-1 flex max-w-sm flex-col gap-2 rounded-2xl bg-white/80 p-3 transition-colors hover:bg-white"
            >
              <span className="flex items-center justify-between gap-3 text-sm font-semibold text-forest">
                {percent === 100 ? t("dashboard.profileComplete") : t("dashboard.completeProfile")}
                <span className="font-mono">{t("dashboard.profileProgress", { done, total: checklist.length })}</span>
              </span>
              <span
                role="progressbar"
                aria-label={t("dashboard.profileProgressLabel")}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={percent}
                className="block h-2.5 overflow-hidden rounded-full bg-mint"
              >
                <span className="block h-full rounded-full bg-forest" style={{ width: `${percent}%` }} />
              </span>
            </Link>
          </div>
          <RoleCharacter role={user.role} size={190} className="h-32 w-auto shrink-0 min-[400px]:h-40 md:h-52" />
        </div>
      </section>

      {/* Today at a glance (SRS 10: queue count, alerts) */}
      {tiles.length > 0 && (
        <section aria-labelledby="today-title" className="flex flex-col gap-4">
          <h2 id="today-title" className="text-2xl font-bold text-forest">
            {t("dashboard.today.title")}
          </h2>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {tiles.map((tile) => (
              <Link key={tile.key} href={tile.href} className="rounded-2xl transition-transform hover:-translate-y-0.5">
                <StatTile icon={tile.icon} label={t(`dashboard.today.${tile.key}`)} value={tile.value} tone={tile.tone} />
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* FR-4.5: lab results for the doctor */}
      {unread.length > 0 && (
        <section aria-labelledby="notif-title" className="flex flex-col gap-4">
          <h2 id="notif-title" className="flex items-center gap-2 text-2xl font-bold text-forest">
            <Bell aria-hidden="true" strokeWidth={ICON_STROKE} className="h-6 w-6" />
            {t("dashboard.notifications.title", { count: unread.length })}
          </h2>
          <ul className="flex flex-col divide-y divide-line overflow-hidden rounded-2xl border border-line bg-white">
            {unread.slice(0, 10).map((n) => (
              <li key={n.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                <span className={cn("inline-flex h-3 w-3 shrink-0 rounded-full", n.kind === "lab_abnormal" ? "bg-danger" : "bg-forest")} aria-hidden="true" />
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold">{t(`dashboard.notifications.${n.kind}`, { test: (user.language === "fr" ? n.test_name_fr : n.test_name_en) ?? "" })}</span>
                  <span className="block text-sm text-ink-muted">
                    {n.full_name} · <span className="font-mono">{n.muna_id}</span> · <span className="font-mono">{formatDateTime(n.created_at)}</span>
                  </span>
                </span>
                {n.visit_id && (
                  <Link href={`/visits/${n.visit_id}/consultation`} className="font-semibold text-forest underline underline-offset-4 hover:no-underline">
                    {t("dashboard.notifications.open")}
                  </Link>
                )}
                <ActionButton action={markNotificationReadAction} fields={{ id: n.id }} label={t("dashboard.notifications.markRead")} variant="ghost" />
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* Quick actions: the role's built screens */}
      <section aria-labelledby="quick-title" className="flex flex-col gap-4">
        <h2 id="quick-title" className="text-2xl font-bold text-forest">
          {t("dashboard.quick.title")}
        </h2>
        <Stagger className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {ready.map((task, index) => {
            const Icon = task.icon;
            const tone = QUICK_TONES[index % QUICK_TONES.length] ?? QUICK_TONES[0];
            return (
              <StaggerItem key={task.key} className="h-full">
                <Link
                  href={task.href}
                  className={cn(
                    "flex h-full min-h-32 flex-col justify-between gap-4 rounded-2xl p-4 transition-transform duration-100 ease-out hover:-translate-y-0.5 active:scale-[0.98] md:min-h-40 md:p-5",
                    tone.card,
                  )}
                >
                  <span className={cn("inline-flex h-11 w-11 items-center justify-center rounded-full", tone.bubble)}>
                    <Icon aria-hidden="true" strokeWidth={ICON_STROKE} className="h-5 w-5" />
                  </span>
                  <span>
                    <span className="block text-lg font-bold leading-snug md:text-xl">{t(`dashboard.tasks.${task.key}.title`)}</span>
                    <span className="mt-1 hidden text-base sm:block">{t(`dashboard.tasks.${task.key}.text`)}</span>
                  </span>
                </Link>
              </StaggerItem>
            );
          })}
        </Stagger>
      </section>

      {/* Patients at a glance: only roles that may see patients */}
      {stats && (
        <section aria-labelledby="stats-title" className="flex flex-col gap-4">
          <h2 id="stats-title" className="text-2xl font-bold text-forest">
            {t("dashboard.stats.title")}
          </h2>
          <div className="grid grid-cols-2 gap-3">
            <StatTile icon={Users} label={t("dashboard.stats.total")} value={stats.total} tone="bg-white border border-line" />
            <StatTile icon={UserPlus} label={t("dashboard.stats.today")} value={stats.registeredToday} tone="bg-lime" />
          </div>
        </section>
      )}

      {recent.length > 0 && (
        <section aria-labelledby="recent-title" className="flex flex-col gap-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 id="recent-title" className="text-2xl font-bold text-forest">
              {t("dashboard.recent.title")}
            </h2>
            <Link href="/patients" className="inline-flex min-h-11 items-center gap-1 font-semibold text-forest underline underline-offset-4 hover:no-underline">
              {t("dashboard.recent.viewAll")}
              <ArrowRight aria-hidden="true" strokeWidth={ICON_STROKE} className="h-4 w-4" />
            </Link>
          </div>
          <ul className="flex flex-col divide-y divide-line overflow-hidden rounded-2xl border border-line bg-white">
            {recent.map((patient) => (
              <li key={patient.id}>
                <Link href={`/patients/${patient.id}`} className="flex min-h-16 items-center gap-3 px-4 py-3 transition-colors hover:bg-mint">
                  <Avatar name={patient.full_name} photo={null} size={40} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold text-ink">{patient.full_name}</span>
                    <span className="block font-mono text-sm text-ink-muted">{patient.muna_id}</span>
                  </span>
                  <ArrowRight aria-hidden="true" strokeWidth={ICON_STROKE} className="h-5 w-5 shrink-0 text-forest" />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* All of the role's work (SRS 5.2) */}
      <section aria-labelledby="work-title" className="flex flex-col gap-4">
        <div>
          <h2 id="work-title" className="text-2xl font-bold text-forest">
            {t("dashboard.work.title", { role: t(`roles.${user.role}`) })}
          </h2>
          <p className="mt-1 text-ink-muted">{t("dashboard.work.intro")}</p>
        </div>
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {tasks.map((task) => {
            const Icon = task.icon;
            const body = (
              <>
                <span
                  className={cn(
                    "inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl",
                    task.ready ? "bg-forest text-lime" : "bg-mist text-ink-muted",
                  )}
                >
                  <Icon aria-hidden="true" strokeWidth={ICON_STROKE} className="h-5 w-5" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex flex-wrap items-center gap-2">
                    <span className="font-bold text-ink">{t(`dashboard.tasks.${task.key}.title`)}</span>
                    <span
                      className={cn(
                        "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-sm font-semibold",
                        task.ready ? "bg-mint text-forest" : "bg-mist text-ink-muted",
                      )}
                    >
                      {!task.ready && <Lock aria-hidden="true" strokeWidth={ICON_STROKE} className="h-3.5 w-3.5" />}
                      {task.ready ? t("dashboard.work.ready") : t("dashboard.work.soon")}
                    </span>
                  </span>
                  <span className="mt-0.5 block text-ink-muted">{t(`dashboard.tasks.${task.key}.text`)}</span>
                </span>
              </>
            );
            return (
              <li key={task.key}>
                {task.ready ? (
                  <Link href={task.href} className="flex h-full gap-3 rounded-2xl border border-line bg-white p-4 transition-colors hover:border-forest hover:bg-mint">
                    {body}
                  </Link>
                ) : (
                  <div className="flex h-full gap-3 rounded-2xl border border-dashed border-line-strong bg-white/60 p-4">{body}</div>
                )}
              </li>
            );
          })}
        </ul>
      </section>

      {/* Privacy rules (FR-9.4, FR-9.6) */}
      <section aria-labelledby="practice-title" data-surface="forest" className="rounded-3xl bg-forest p-5 text-white md:p-8">
        <h2 id="practice-title" className="flex items-center gap-2 text-2xl font-bold text-white">
          <ShieldCheck aria-hidden="true" strokeWidth={ICON_STROKE} className="h-6 w-6 text-lime" />
          {t("dashboard.practice.title")}
        </h2>
        <ul className="mt-4 grid gap-3 md:grid-cols-2">
          <li className="flex gap-3 rounded-2xl bg-white/10 p-4">
            <Eye aria-hidden="true" strokeWidth={ICON_STROKE} className="mt-0.5 h-5 w-5 shrink-0 text-lime" />
            <span>{t("dashboard.practice.logged")}</span>
          </li>
          <li className="flex gap-3 rounded-2xl bg-white/10 p-4">
            <Clock aria-hidden="true" strokeWidth={ICON_STROKE} className="mt-0.5 h-5 w-5 shrink-0 text-lime" />
            <span>{t("dashboard.practice.idle", { minutes: idleMinutes })}</span>
          </li>
        </ul>
      </section>
    </div>
  );
}

function StatTile({ icon: Icon, label, value, tone }: { icon: typeof Users; label: string; value: number; tone: string }) {
  return (
    <div className={cn("flex flex-col gap-3 rounded-2xl p-4 md:p-5", tone)}>
      <Icon aria-hidden="true" strokeWidth={ICON_STROKE} className="h-6 w-6 text-forest" />
      <p className="flex flex-col">
        <span className="font-mono text-4xl font-semibold text-forest">{value}</span>
        <span className="text-ink">{label}</span>
      </p>
    </div>
  );
}

type TileKey = "queueWaiting" | "queueReady" | "queueTotal" | "labOpen" | "labUrgent" | "rxPending" | "alertsOpen" | "alertsCritical" | "backlog";

/** The counts each role cares about (SRS 10: "today's queue count, alerts"). */
interface CountTile {
  key: TileKey;
  value: number;
  href: string;
  icon: typeof Users;
  tone: string;
}

function countTiles(role: Role, c: DashboardCounts): CountTile[] {
  const tile = (key: TileKey, value: number | undefined, href: string, icon: typeof Users, tone: string): CountTile | null =>
    value === undefined ? null : { key, value, href, icon, tone };
  const white = "bg-white border border-line";
  const list = {
    receptionist: [
      tile("queueTotal", c.queue_total, "/queue", ListOrdered, white),
      tile("queueWaiting", c.queue_waiting, "/queue", Users, "bg-lime"),
      tile("backlog", c.downtime_backlog, "/downtime", NotebookPen, white),
    ],
    nurse: [
      tile("queueWaiting", c.queue_waiting, "/queue", HeartPulse, "bg-lime"),
      tile("queueReady", c.queue_ready, "/queue", Stethoscope, white),
    ],
    doctor: [
      tile("queueReady", c.queue_ready, "/queue", Stethoscope, "bg-lime"),
      tile("queueTotal", c.queue_total, "/queue", ListOrdered, white),
    ],
    lab_tech: [
      tile("labOpen", c.lab_open, "/lab", FlaskConical, white),
      tile("labUrgent", c.lab_urgent, "/lab", FlaskConical, "bg-lime"),
    ],
    pharmacist: [
      tile("rxPending", c.rx_pending, "/pharmacy", Pill, "bg-lime"),
      tile("alertsOpen", c.alerts_open, "/pharmacy/alerts", BellRing, white),
      tile("alertsCritical", c.alerts_critical, "/pharmacy/alerts", BellRing, white),
    ],
    admin: [
      tile("alertsOpen", c.alerts_open, "/pharmacy/alerts", BellRing, white),
      tile("alertsCritical", c.alerts_critical, "/pharmacy/alerts", BellRing, white),
      tile("backlog", c.downtime_backlog, "/downtime", NotebookPen, white),
    ],
    cashier: [],
  } satisfies Record<Role, (CountTile | null)[]>;
  const forRole: (CountTile | null)[] = list[role];
  return forRole.filter((x): x is CountTile => x !== null);
}
