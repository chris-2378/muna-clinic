import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { ChevronRight } from "lucide-react";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { Receptionist } from "@/components/illustrations";
import { Badge, ButtonLink, EmptyState, ICON_STROKE, Table } from "@/components/ui";
import type { TableColumn } from "@/components/ui";
import { requireAccess } from "@/features/auth/session";
import { searchPatients } from "@/features/patients/data";
import { QrScanButton } from "@/features/patients/QrScanButton";
import { SearchForm } from "@/features/patients/SearchForm";
import type { PatientSummary } from "@/features/patients/types";
import { formatAge, formatDate, formatPhone } from "@/lib/format";
import { canRegisterPatient } from "@/lib/nav";

export const metadata: Metadata = { title: "Patients · Muna" };

/** /patients: search by name (accent-insensitive), phone or Muna ID (FR-1.4, W4). */
export default function PatientsPage({ searchParams }: PageProps<"/patients">) {
  return (
    <Suspense fallback={null}>
      <PatientSearch searchParams={searchParams} />
    </Suspense>
  );
}

async function PatientSearch({ searchParams }: { searchParams: PageProps<"/patients">["searchParams"] }) {
  const user = await requireAccess("/patients");
  const t = await getTranslations();
  const params = await searchParams;
  const query = typeof params.q === "string" ? params.q.trim().slice(0, 100) : "";
  const canRegister = canRegisterPatient(user.role);

  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-4xl text-forest">{t("patients.search.title")}</h1>
        {canRegister && (
          <ButtonLink href="/patients/new" variant="accent">
            {t("patients.search.registerNew")}
          </ButtonLink>
        )}
      </div>

      <SearchForm initialQuery={query} />
      <QrScanButton />

      {query.length >= 2 && (
        <Suspense
          key={query}
          fallback={
            <p role="status" className="text-ink-muted">
              {t("common.searching")}
            </p>
          }
        >
          <SearchResults query={query} canRegister={canRegister} />
        </Suspense>
      )}
    </div>
  );
}

async function SearchResults({ query, canRegister }: { query: string; canRegister: boolean }) {
  // Ages are computed from "today": render at request time (Cache Components).
  await connection();
  const t = await getTranslations();
  const tFormat = await getTranslations("format");
  const results = await searchPatients(query);

  if (results.length === 0) {
    return (
      <div role="status">
        <EmptyState
          illustration={<Receptionist pose="search" size={170} />}
          title={t("patients.search.noResultsTitle")}
          action={
            canRegister ? (
              <ButtonLink href="/patients/new" variant="accent">
                {t("patients.search.registerNew")}
              </ButtonLink>
            ) : undefined
          }
        >
          <p>{t("patients.search.noResults", { query })}</p>
          <p className="mt-1">{t("patients.search.noResultsHelp")}</p>
        </EmptyState>
      </div>
    );
  }

  const columns: TableColumn<PatientSummary>[] = [
    {
      id: "name",
      header: t("patients.fields.fullName"),
      isRowHeader: true,
      cell: (p) => (
        <Link href={`/patients/${p.id}`} className="text-forest underline underline-offset-4 hover:no-underline">
          {p.full_name}
        </Link>
      ),
    },
    { id: "munaId", header: t("patients.fields.munaId"), mono: true, className: "whitespace-nowrap", cell: (p) => p.muna_id },
    {
      id: "dob",
      header: t("patients.fields.dateOfBirth"),
      cell: (p) => (
        <span className="flex flex-wrap items-center gap-2">
          <span className="font-mono">{formatDate(p.date_of_birth)}</span>
          {p.dob_is_estimated && <Badge variant="info">{t("patients.record.estimated")}</Badge>}
        </span>
      ),
    },
    {
      id: "age",
      header: t("patients.fields.age"),
      className: "whitespace-nowrap",
      cell: (p) => formatAge(p.date_of_birth, p.dob_is_estimated, tFormat),
    },
    { id: "sex", header: t("patients.fields.sex"), cell: (p) => t(`patients.fields.${p.sex}`) },
    {
      id: "phone",
      header: t("patients.fields.phone"),
      mono: true,
      className: "whitespace-nowrap",
      cell: (p) => formatPhone(p.phone),
    },
    {
      id: "open",
      header: <span className="sr-only">{t("patients.search.open")}</span>,
      cell: (p) => (
        <ButtonLink
          href={`/patients/${p.id}`}
          variant="secondary"
          aria-label={t("patients.search.openPatient", { name: p.full_name })}
        >
          {t("patients.search.open")}
        </ButtonLink>
      ),
    },
  ];

  return (
    <section className="flex flex-col gap-3">
      <p role="status" className="font-semibold text-ink">
        {t("patients.search.results", { count: results.length })}
      </p>
      {/* Phones: one tappable card per patient (no sideways scrolling) */}
      <ul aria-label={t("patients.search.resultsCaption")} className="flex flex-col gap-3 md:hidden">
        {results.map((p) => (
          <li key={p.id}>
            <Link
              href={`/patients/${p.id}`}
              className="flex flex-col gap-3 rounded-2xl border border-line bg-white p-4 transition-colors active:bg-mint"
            >
              <span className="flex items-start justify-between gap-3">
                <span className="min-w-0">
                  <span className="block text-lg font-bold text-forest underline underline-offset-4">{p.full_name}</span>
                  <span className="block font-mono text-ink">{p.muna_id}</span>
                </span>
                <ChevronRight aria-hidden="true" strokeWidth={ICON_STROKE} className="mt-1 h-6 w-6 shrink-0 text-forest" />
              </span>
              <span className="grid grid-cols-2 gap-x-4 gap-y-2 text-[15px]">
                <span>
                  <span className="block text-sm text-ink-muted">{t("patients.fields.dateOfBirth")}</span>
                  <span className="flex flex-wrap items-center gap-1.5">
                    <span className="font-mono">{formatDate(p.date_of_birth)}</span>
                    {p.dob_is_estimated && <Badge variant="info">{t("patients.record.estimated")}</Badge>}
                  </span>
                </span>
                <span>
                  <span className="block text-sm text-ink-muted">{t("patients.fields.age")}</span>
                  {formatAge(p.date_of_birth, p.dob_is_estimated, tFormat)} · {t(`patients.fields.${p.sex}`)}
                </span>
                <span className="col-span-2">
                  <span className="block text-sm text-ink-muted">{t("patients.fields.phone")}</span>
                  <span className="font-mono">{formatPhone(p.phone)}</span>
                </span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
      <Table
        caption={t("patients.search.resultsCaption")}
        columns={columns}
        rows={results}
        getRowKey={(p) => p.id}
        className="hidden md:block"
      />
    </section>
  );
}
