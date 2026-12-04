import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { AlertBanner, Button, Table } from "@/components/ui";
import type { TableColumn } from "@/components/ui";
import { requireAccess } from "@/features/auth/session";
import { listAuditLogs, type AuditLogEntry } from "@/lib/actions/audit";
import { formatDateTime } from "@/lib/format";

export const metadata: Metadata = { title: "Access log · Muna" };

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/** Start of a clinic day (Africa/Douala, UTC+1, no DST) as an ISO instant. */
function dayStart(date: string): string {
  return new Date(`${date}T00:00:00+01:00`).toISOString();
}

/** The day after a YYYY-MM-DD date, so the "to" filter includes that whole day. */
function dayAfter(date: string): string {
  const d = new Date(`${date}T00:00:00+01:00`);
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString();
}

/**
 * /admin/audit (FR-9.5): Admin-only access log, filtered by user, patient and
 * date (?user=&patient=&from=&to=, dates in clinic time). Read through the
 * admin-only database function; the log itself is append-only.
 */
export default function AuditLogPage({ searchParams }: PageProps<"/admin/audit">) {
  return (
    <Suspense fallback={null}>
      <AuditLog searchParams={searchParams} />
    </Suspense>
  );
}

async function AuditLog({ searchParams }: { searchParams: PageProps<"/admin/audit">["searchParams"] }) {
  await requireAccess("/admin/audit");
  const t = await getTranslations("audit");
  const sp = await searchParams;
  const one = (v: string | string[] | undefined) => (typeof v === "string" && v ? v : undefined);
  const from = one(sp.from);
  const to = one(sp.to);

  const result = await listAuditLogs({
    userId: one(sp.user),
    patientId: one(sp.patient),
    from: from && DATE_RE.test(from) ? dayStart(from) : undefined,
    to: to && DATE_RE.test(to) ? dayAfter(to) : undefined,
  });

  const columns: TableColumn<AuditLogEntry>[] = [
    { id: "at", header: t("when"), cell: (e) => formatDateTime(e.at), mono: true },
    { id: "who", header: t("who"), cell: (e) => e.userFullName ?? (e.details.bootstrap ? t("bootstrap") : "—"), isRowHeader: true },
    { id: "action", header: t("action"), cell: (e) => t(`actions.${e.action}`) },
    { id: "entity", header: t("entity"), cell: (e) => e.entity },
    { id: "patient", header: t("patient"), cell: (e) => e.patientId ?? "—", mono: true },
    { id: "details", header: t("details"), cell: (e) => JSON.stringify(e.details), mono: true },
  ];

  const input = "h-12 rounded-xl border border-line bg-white px-3 text-ink";
  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-6">
      <h1 className="text-4xl text-forest">{t("title")}</h1>
      <form className="flex flex-wrap items-end gap-3">
        <label className="flex flex-col gap-1 text-ink">
          {t("userId")}
          <input name="user" defaultValue={one(sp.user)} className={input} />
        </label>
        <label className="flex flex-col gap-1 text-ink">
          {t("patientId")}
          <input name="patient" defaultValue={one(sp.patient)} className={input} />
        </label>
        <label className="flex flex-col gap-1 text-ink">
          {t("from")}
          <input name="from" type="date" defaultValue={from} className={input} />
        </label>
        <label className="flex flex-col gap-1 text-ink">
          {t("to")}
          <input name="to" type="date" defaultValue={to} className={input} />
        </label>
        <Button type="submit">{t("filter")}</Button>
      </form>
      {result.ok ? (
        <Table
          caption={t("title")}
          columns={columns}
          rows={result.data}
          getRowKey={(e) => e.id}
          emptyState={<p className="p-4 text-ink-muted">{t("empty")}</p>}
        />
      ) : (
        <AlertBanner variant="danger">{t("error")}</AlertBanner>
      )}
    </div>
  );
}
