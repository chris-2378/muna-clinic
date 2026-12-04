import { getTranslations } from 'next-intl/server';
import { LanguageSwitch } from '@/components/shell/LanguageSwitch';
import { StaffLoginLink } from './StaffLoginLink';

export const SECTION_LINKS = [
  { id: 'problem', key: 'problem' },
  { id: 'how-it-works', key: 'howItWorks' },
  { id: 'features', key: 'features' },
  { id: 'bamenda', key: 'bamenda' },
  { id: 'security', key: 'security' },
  { id: 'roadmap', key: 'roadmap' },
] as const;

/**
 * Sticky header: text wordmark, section links, language switch, "Staff login".
 * From 1024px the links sit in the bar; below that they scroll sideways in a
 * second row, so nothing is hidden behind a menu.
 */
export async function LandingHeader() {
  const t = await getTranslations('landing.nav');

  const links = (className: string) =>
    SECTION_LINKS.map((link) => (
      <li key={link.id}>
        <a
          href={`#${link.id}`}
          className={`inline-flex min-h-11 items-center whitespace-nowrap rounded-full px-3 font-semibold text-forest hover:bg-mint ${className}`}
        >
          {t(link.key)}
        </a>
      </li>
    ));

  return (
    <header className="sticky top-0 z-40 border-b border-line bg-sand/95 backdrop-blur">
      <a
        href="#main"
        className="sr-only z-50 rounded-full bg-lime px-4 py-2 font-semibold text-forest focus:not-sr-only focus:absolute focus:left-4 focus:top-3"
      >
        {t('skip')}
      </a>
      <div className="mx-auto flex max-w-7xl items-center gap-3 px-5 py-2 md:px-10">
        <a href="#top" aria-label={t('home')} className="font-display text-3xl font-extrabold text-forest">
          Muna
        </a>
        <nav aria-label={t('label')} className="hidden flex-1 justify-center xl:flex">
          <ul className="flex items-center gap-1">{links('text-base')}</ul>
        </nav>
        <div className="ml-auto flex items-center gap-3 xl:ml-0">
          <LanguageSwitch className="hidden sm:flex" />
          <StaffLoginLink />
        </div>
      </div>
      {/* Below 1280px: section links in a sideways-scrolling row (and the language switch on phones) */}
      <div className="flex items-center gap-2 border-t border-line px-3 py-1 xl:hidden">
        <LanguageSwitch className="sm:hidden" />
        <nav aria-label={t('label')} className="min-w-0 flex-1 overflow-x-auto">
          <ul className="flex items-center gap-1">{links('text-sm')}</ul>
        </nav>
      </div>
    </header>
  );
}
