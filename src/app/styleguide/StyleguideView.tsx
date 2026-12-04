'use client';

import { FlaskConical, ListOrdered, UserPlus, Users } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useRef, useState, useSyncExternalStore } from 'react';
import {
  AlertBanner,
  Badge,
  Button,
  Card,
  FormField,
  Input,
  Modal,
  Select,
  SHORTCUT_TONES,
  ShortcutCard,
  Table,
} from '@/components/ui';
import type { TableColumn } from '@/components/ui';
import { Receptionist } from '@/components/illustrations';
import type { Patient } from '@/features/patients/types';
import { formatAge, formatDate, formatPhone } from '@/lib/format';
import type { AgeTranslator } from '@/lib/format';
import { LanguageSwitch } from '@/components/shell/LanguageSwitch';
import { Section, Specimen } from './Section';
import { StyleguideArt } from './StyleguideArt';

const COLOURS = [
  { name: 'forest', use: 'Primary: buttons, headings, sidebar, links' },
  { name: 'forest-dark', use: 'Hover / pressed' },
  { name: 'mint', use: 'Soft highlight, secondary button, selected row, success bg' },
  { name: 'lime', use: 'Accent CTA, positive highlight (forest text only)' },
  { name: 'sand', use: 'Page background, hero' },
  { name: 'mist', use: 'Neutral cards, table header' },
  { name: 'white', use: 'Surfaces, inputs' },
  { name: 'ink', use: 'Body text, outlines' },
  { name: 'ink-muted', use: 'Secondary text, hints' },
  { name: 'line', use: 'Dividers, card borders' },
  { name: 'line-strong', use: 'Form-field borders (3:1)' },
  { name: 'danger', use: 'Danger ONLY: expired, out of stock, critical, errors' },
  { name: 'danger-soft', use: 'Danger background tint' },
  { name: 'warning', use: 'Low stock, expiring soon (never as text on sand)' },
  { name: 'warning-soft', use: 'Warning background tint' },
  { name: 'info', use: 'Information' },
  { name: 'info-soft', use: 'Info background tint' },
] as const;

const NAV_LINKS = [
  ['colours', 'Colours'],
  ['type', 'Type'],
  ['buttons', 'Buttons'],
  ['forms', 'Forms'],
  ['status', 'Badges & banners'],
  ['table', 'Table'],
  ['cards', 'Cards'],
  ['modal', 'Modal'],
  ['characters', 'Characters'],
  ['empty', 'Empty states'],
  ['motion', 'Motion'],
  ['hero', 'Login hero'],
] as const;

// Read the live token values, so this page can never drift from globals.css.
// A JSON string is a stable snapshot for useSyncExternalStore; "{}" on the server.
const subscribeToNothing = () => () => {};
function readTokenValues(): string {
  const styles = getComputedStyle(document.documentElement);
  return JSON.stringify(
    Object.fromEntries(COLOURS.map(({ name }) => [name, styles.getPropertyValue(`--color-${name}`).trim()])),
  );
}

function Swatches() {
  const snapshot = useSyncExternalStore(subscribeToNothing, readTokenValues, () => '{}');
  const values = JSON.parse(snapshot) as Record<string, string>;

  return (
    <div className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-4">
      {COLOURS.map(({ name, use }) => (
        <div key={name} className="overflow-hidden rounded-2xl border border-line bg-white">
          <div className="h-20 border-b border-line" style={{ background: `var(--color-${name})` }} />
          <div className="p-3">
            <p className="font-semibold">{name}</p>
            <p className="font-mono text-sm text-ink-muted">{values[name] ?? '…'}</p>
            <p className="mt-1 text-sm text-ink-muted">{use}</p>
          </div>
        </div>
      ))}
    </div>
  );
}


/**
 * Two placeholder rows to preview the table style only (this page 404s in
 * production). Not patient data: the app itself reads only the database.
 */
const STYLE_SAMPLE_ROWS: readonly Patient[] = [
  {
    id: '00000000-0000-4000-8000-000000000001',
    created_at: '2026-01-05T08:12:00Z',
    muna_id: 'SP-2026-00001',
    full_name: 'Example Patient A',
    sex: 'female',
    date_of_birth: '1994-03-12',
    dob_is_estimated: false,
    phone: '+237600000000',
    address: 'Example quarter',
    next_of_kin_name: null,
    next_of_kin_phone: null,
    created_by: '00000000-0000-4000-8000-0000000000aa',
  },
  {
    id: '00000000-0000-4000-8000-000000000002',
    created_at: '2026-01-05T09:40:00Z',
    muna_id: 'SP-2026-00002',
    full_name: 'Example Patient B',
    sex: 'male',
    date_of_birth: '1980-01-01',
    dob_is_estimated: true,
    phone: '+237600000001',
    address: 'Example quarter',
    next_of_kin_name: null,
    next_of_kin_phone: null,
    created_by: '00000000-0000-4000-8000-0000000000aa',
  },
];
export function StyleguideView() {
  const t = useTranslations();
  const tFormat = useTranslations('format');
  const ageT: AgeTranslator = (key, values) => tFormat(key, values);
  const [modal, setModal] = useState<'none' | 'idle' | 'duplicate'>('none');
  const [bannerVisible, setBannerVisible] = useState(true);
  const stayButtonRef = useRef<HTMLButtonElement>(null);

  const columns: TableColumn<Patient>[] = [
    { id: 'id', header: t('patients.fields.munaId'), cell: (p) => p.muna_id, mono: true },
    { id: 'name', header: t('patients.fields.fullName'), cell: (p) => p.full_name, isRowHeader: true },
    { id: 'dob', header: t('patients.fields.dateOfBirth'), cell: (p) => formatDate(p.date_of_birth), mono: true },
    { id: 'age', header: t('patients.fields.age'), cell: (p) => formatAge(p.date_of_birth, p.dob_is_estimated, ageT) },
    { id: 'phone', header: t('patients.fields.phone'), cell: (p) => formatPhone(p.phone), mono: true },
    {
      id: 'status',
      header: 'Status (demo)',
      cell: (p) =>
        p.dob_is_estimated ? (
          <Badge variant="warning">{t('patients.record.estimated')}</Badge>
        ) : (
          <Badge variant="success">OK</Badge>
        ),
    },
  ];

  return (
    <div className="min-h-screen bg-sand">
      <header className="border-b border-line bg-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-6 py-5">
          <div>
            <h1 className="text-4xl text-forest">Muna design system</h1>
            <p className="text-ink-muted">Development only · not in the menu · returns 404 in production</p>
          </div>
          <LanguageSwitch />
        </div>
        <nav aria-label="Styleguide sections" className="mx-auto max-w-6xl overflow-x-auto px-6 pb-4">
          <ul className="flex gap-2">
            {NAV_LINKS.map(([id, label]) => (
              <li key={id}>
                <a href={`#${id}`} className="inline-flex min-h-11 items-center whitespace-nowrap rounded-full bg-mist px-4 font-semibold text-forest hover:bg-mint">
                  {label}
                </a>
              </li>
            ))}
          </ul>
        </nav>
      </header>

      <main className="mx-auto flex max-w-6xl flex-col gap-12 px-6 py-10">
        <Section id="colours" title="Colours" note="Values are read live from globals.css. Every text pair used is ≥ 4.5:1.">
          <Swatches />
        </Section>

        <Section id="type" title="Typography" note="Display for big headings only · Sans for everything else · Mono for exact data.">
          <div className="flex flex-col gap-8">
            <Specimen label="font-display · Bricolage Grotesque 800 · page title 32–40px, hero 56–72px">
              <p className="font-display text-5xl font-extrabold leading-none text-forest md:text-7xl">
                {t('login.hero.headline')}
              </p>
              <p className="font-display text-4xl font-extrabold text-forest">{t('dashboard.welcome', { name: 'Nemia' })}</p>
            </Specimen>
            <Specimen label="font-sans · Plus Jakarta Sans 400/500/600/700 · body 16px">
              <p className="max-w-2xl text-base">
                Régulièrement, l’équipe de Santé Plus à Bamenda vérifie les dossiers : é è à ç ô œ ê î ï ù.
              </p>
              <p className="text-base font-medium">Medium 500 · Semibold below</p>
              <p className="text-base font-semibold">{t('patients.hints.phone')}</p>
              <p className="text-base font-bold">{t('patients.form.requiredNote')}</p>
            </Specimen>
            <Specimen label="font-mono · IBM Plex Mono 500 · IDs, queue numbers, phones, quantities, dates">
              <p className="font-mono text-lg">SP-2026-00001 · A-014 · {formatPhone('+237677000111')} · 21 capsules · 12/03/2026 14:05</p>
            </Specimen>
          </div>
        </Section>

        <Section id="buttons" title="Buttons" note="Pills, min 44px, scale to 0.97 on press. One accent (lime) button per screen.">
          <div className="flex flex-col gap-6">
            <div className="flex flex-wrap gap-3">
              <Button variant="primary">{t('common.save')}</Button>
              <Button variant="accent">{t('patients.search.registerNew')}</Button>
              <Button variant="secondary">{t('common.edit')}</Button>
              <Button variant="danger">{t('idle.logoutNow')}</Button>
              <Button variant="ghost">{t('common.cancel')}</Button>
            </div>
            <div className="flex flex-wrap gap-3">
              <Button loading>{t('common.saving')}</Button>
              <Button variant="accent" loading>
                {t('common.saving')}
              </Button>
              <Button disabled>{t('common.save')}</Button>
              <Button variant="secondary" disabled>
                {t('common.edit')}
              </Button>
              <Button size="lg">{t('login.submit')}</Button>
            </div>
            <Card tone="forest" className="flex flex-wrap gap-3">
              <Button variant="accent">{t('patients.search.registerNew')}</Button>
              <Button variant="secondary">{t('common.edit')}</Button>
            </Card>
          </div>
        </Section>

        <Section id="forms" title="Form fields" note="White, 12px radius, label above, forest focus ring. Errors: thicker red border + icon + text.">
          <Card className="grid gap-6 md:grid-cols-2">
            <FormField label={t('patients.fields.fullName')} hint={t('patients.hints.fullName')} required>
              {(field) => <Input {...field} defaultValue="Ngwà Mirabel" />}
            </FormField>
            <FormField label={t('patients.fields.phone')} hint={t('patients.hints.phone')} required>
              {(field) => <Input {...field} mono inputMode="tel" defaultValue="677 000 111" />}
            </FormField>
            <FormField label={t('patients.fields.fullName')} error={t('patients.validation.fullNameInvalid')} required>
              {(field) => <Input {...field} defaultValue="Ngwa2" />}
            </FormField>
            <FormField label={t('patients.fields.nextOfKinName')} optionalText={t('common.optional')}>
              {(field) => <Input {...field} placeholder="Ngwà Peter" />}
            </FormField>
            <FormField label={t('patients.fields.sex')} required>
              {(field) => (
                <Select
                  {...field}
                  placeholder={t('patients.form.selectSex')}
                  options={[
                    { value: 'male', label: t('patients.fields.male') },
                    { value: 'female', label: t('patients.fields.female') },
                  ]}
                />
              )}
            </FormField>
            <FormField label={t('patients.fields.sex')} error={t('patients.validation.sexRequired')} required>
              {(field) => (
                <Select
                  {...field}
                  placeholder={t('patients.form.selectSex')}
                  options={[
                    { value: 'male', label: t('patients.fields.male') },
                    { value: 'female', label: t('patients.fields.female') },
                  ]}
                />
              )}
            </FormField>
            <FormField label={t('patients.fields.address')} hint="disabled">
              {(field) => <Input {...field} disabled defaultValue="Nkwen" />}
            </FormField>
          </Card>
        </Section>

        <Section id="status" title="Badges & banners" note="Always icon + text. Red only for danger. Success = forest on mint.">
          <div className="flex flex-col gap-6">
            <div className="flex flex-wrap gap-3">
              <Badge variant="success">Dispensed</Badge>
              <Badge variant="warning">Low stock</Badge>
              <Badge variant="danger">Expired</Badge>
              <Badge variant="info">Sample taken</Badge>
              <Badge variant="neutral">{t('patients.record.estimated')}</Badge>
            </div>
            <div className="grid gap-4 md:grid-cols-2">
              <AlertBanner variant="success" title={t('patients.form.createdTitle')}>
                {t('patients.form.created', { munaId: 'SP-2026-00012' })}
              </AlertBanner>
              <AlertBanner variant="info">{t('patients.record.noVisits')}</AlertBanner>
              <AlertBanner variant="warning" title={t('patients.duplicates.title')}>
                {t('patients.duplicates.check')}
              </AlertBanner>
              {bannerVisible ? (
                <AlertBanner
                  variant="danger"
                  title={t('common.errorNetwork')}
                  onDismiss={() => setBannerVisible(false)}
                  dismissLabel={t('common.close')}
                  action={<Button variant="secondary">{t('common.retry')}</Button>}
                />
              ) : (
                <Button variant="ghost" onClick={() => setBannerVisible(true)}>
                  Show the dismissible banner again
                </Button>
              )}
            </div>
          </div>
        </Section>

        <Section id="table" title="Table" note="Mist header, white rows, mint hover/selection, 15px text, mono for IDs/dates/phones.">
          <div className="flex flex-col gap-6">
            <Table
              caption={t('patients.search.resultsCaption')}
              columns={columns}
              rows={STYLE_SAMPLE_ROWS}
              getRowKey={(p) => p.id}
              isRowSelected={(p) => p.muna_id === 'SP-2026-00002'}
            />
            <Table
              caption="Empty table"
              captionVisible
              columns={columns}
              rows={[]}
              getRowKey={(p) => p.id}
              emptyState={t('patients.search.noResultsTitle')}
            />
          </div>
        </Section>

        <Section id="cards" title="Cards" note="16px radius, flat colours. Dashboard shortcuts alternate mist, forest, mint, lime.">
          <div className="flex flex-col gap-6">
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {[
                { href: '/patients', title: t('nav.patients'), icon: Users },
                { href: '/patients/new', title: t('nav.registerPatient'), icon: UserPlus },
                { href: '/queue', title: t('nav.queue'), icon: ListOrdered },
                { href: '/lab', title: t('nav.lab'), icon: FlaskConical },
              ].map((item, index) => (
                <ShortcutCard key={item.href} {...item} tone={SHORTCUT_TONES[index % SHORTCUT_TONES.length]} />
              ))}
            </div>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
              {(['white', 'mist', 'mint', 'lime', 'forest'] as const).map((tone) => (
                <Card key={tone} tone={tone}>
                  <p className="font-semibold">Card · {tone}</p>
                  <p className="text-base">{t('patients.hints.address')}</p>
                </Card>
              ))}
            </div>
          </div>
        </Section>

        <Section id="modal" title="Modal" note="Native <dialog>: focus trapped, Escape closes (if dismissible), focus returns. Opens instantly.">
          <div className="flex flex-wrap gap-3">
            <Button variant="secondary" onClick={() => setModal('idle')}>
              Open: session timeout warning
            </Button>
            <Button variant="secondary" onClick={() => setModal('duplicate')}>
              Open: duplicate check (not dismissible)
            </Button>
          </div>
          <Modal
            open={modal === 'idle'}
            onClose={() => setModal('none')}
            role="alertdialog"
            size="sm"
            closeLabel={t('common.close')}
            initialFocusRef={stayButtonRef}
            illustration={<Receptionist pose="clock" size={150} />}
            title={t('idle.title')}
            description={t('idle.message', { minutes: 5 })}
            footer={
              <>
                <Button variant="ghost" onClick={() => setModal('none')}>
                  {t('idle.logoutNow')}
                </Button>
                <Button ref={stayButtonRef} onClick={() => setModal('none')}>
                  {t('idle.stayLoggedIn')}
                </Button>
              </>
            }
          />
          <Modal
            open={modal === 'duplicate'}
            onClose={() => setModal('none')}
            dismissible={false}
            role="alertdialog"
            size="lg"
            title={t('patients.duplicates.title')}
            description={t('patients.duplicates.message', { count: 1 })}
            footer={
              <>
                <Button variant="ghost" onClick={() => setModal('none')}>
                  {t('patients.duplicates.goBack')}
                </Button>
                <Button variant="secondary" onClick={() => setModal('none')}>
                  {t('patients.duplicates.openExisting')}
                </Button>
                <Button onClick={() => setModal('none')}>{t('patients.duplicates.confirmNew')}</Button>
              </>
            }
          >
            <Table
              caption={t('patients.duplicates.tableCaption')}
              columns={columns.slice(0, 5)}
              rows={STYLE_SAMPLE_ROWS.slice(0, 1)}
              getRowKey={(p) => p.id}
            />
            <p className="mt-3 text-ink-muted">{t('patients.duplicates.confirmNewHelp')}</p>
          </Modal>
        </Section>

        <StyleguideArt />
      </main>
    </div>
  );
}
