import type { Metadata } from "next";
import { requireRouteRole } from "@/lib/auth/session";
import { listAuditLogs } from "@/lib/actions/audit";
import { createTranslator, getMessages } from "@/lib/i18n/messages";
import { formatClinicDateTime } from "@/lib/time";

export const metadata: Metadata = { title: "Access log · Muna" };

/** The day after a YYYY-MM-DD date, so the "to" filter includes that whole day. */
function dayAfter(date: string): string | undefined {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return undefined;
  const d = new Date(`${date}T00:00:00+01:00`); // Africa/Douala, no DST
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString();
}

/**
 * FR-9.5: Admin-only access log, filtered by user, patient and date.
 * Filters come from the query string (?user=&patient=&from=&to=), dates in
 * clinic time.
 */
export default async function AuditLogPage(props: PageProps<"/admin/audit">) {
  const user = await requireRouteRole("/admin/audit", "profile");
  const t = createTranslator(getMessages(user.language));
  const sp = await props.searchParams;
  const one = (v: string | string[] | undefined) => (typeof v === "string" && v ? v : undefined);
  const from = one(sp.from);
  const to = one(sp.to);

  const r = await listAuditLogs({
    userId: one(sp.user),
    patientId: one(sp.patient),
    from: from && /^\d{4}-\d{2}-\d{2}$/.test(from) ? new Date(`${from}T00:00:00+01:00`).toISOString() : undefined,
    to: to ? dayAfter(to) : undefined,
  });

  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-2xl font-semibold">{t("audit.title")}</h1>
      <form className="flex flex-wrap items-end gap-2">
        <label className="flex flex-col text-sm">
          {t("audit.userId")}
          <input name="user" defaultValue={one(sp.user)} className="rounded border px-2 py-1" />
        </label>
        <label className="flex flex-col text-sm">
          {t("audit.patientId")}
          <input name="patient" defaultValue={one(sp.patient)} className="rounded border px-2 py-1" />
        </label>
        <label className="flex flex-col text-sm">
          {t("audit.from")}
          <input name="from" type="date" defaultValue={from} className="rounded border px-2 py-1" />
        </label>
        <label className="flex flex-col text-sm">
          {t("audit.to")}
          <input name="to" type="date" defaultValue={to} className="rounded border px-2 py-1" />
        </label>
        <button type="submit" className="rounded bg-zinc-900 px-3 py-1 text-white">{t("audit.filter")}</button>
      </form>
      {!r.ok ? (
        <p role="alert" className="text-red-700">{t(`errors.${r.error.code}`)}</p>
      ) : r.data.length === 0 ? (
        <p>{t("audit.empty")}</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[48rem] text-left text-sm">
            <thead>
              <tr>
                <th>{t("audit.when")}</th>
                <th>{t("audit.who")}</th>
                <th>{t("audit.action")}</th>
                <th>{t("audit.entity")}</th>
                <th>{t("audit.patient")}</th>
                <th>{t("audit.details")}</th>
              </tr>
            </thead>
            <tbody>
              {r.data.map((e) => (
                <tr key={e.id} className="border-t border-zinc-200">
                  <td>{formatClinicDateTime(e.at)}</td>
                  <td>{e.userFullName ?? (e.details.bootstrap ? t("audit.bootstrap") : "—")}</td>
                  <td>{e.action}</td>
                  <td>{e.entity}</td>
                  <td className="font-mono">{e.patientId ?? "—"}</td>
                  <td className="font-mono">{JSON.stringify(e.details)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
