import { getTranslations } from 'next-intl/server';
import { LanguageSwitch } from '@/components/shell/LanguageSwitch';
import { LandingMobileMenu } from './LandingMobileMenu';
import { StaffLoginLink } from './StaffLoginLink';

export const SECTION_LINKS = [
  { id: 'services', key: 'services' },
  { id: 'visit', key: 'visit' },
  { id: 'card', key: 'card' },
  { id: 'care', key: 'care' },
  { id: 'team', key: 'team' },
  { id: 'faq', key: 'faq' },
] as const;

/**
 * Floating glass header. From 1280px: wordmark, section links, language switch
 * and "Staff login" in one bar. Below that: wordmark, a compact EN/FR switch
 * and a menu button that opens a full-screen sheet with the links and the
 * staff login (phones first: everything reachable with one thumb).
 */
export async function LandingHeader() {
  const t = await getTranslations('landing.nav');
  const links = SECTION_LINKS.map((link) => ({ href: `#${link.id}`, label: t(link.key) }));

  return (
    <header className="sticky top-0 z-40 px-3 pt-3 md:px-6">
      <a
        href="#main"
        className="sr-only z-50 rounded-full bg-lime px-4 py-2 font-semibold text-forest focus:not-sr-only focus:absolute focus:left-4 focus:top-3"
      >
        {t('skip')}
      </a>
      <div className="glass mx-auto flex max-w-7xl items-center gap-2 rounded-full py-1.5 pl-3 pr-1.5 sm:pl-5">
        <a href="#top" aria-label={t('home')} className="flex min-h-11 items-center gap-2">
          <span aria-hidden="true" className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-forest font-display text-lg font-extrabold text-lime">
            M
          </span>
          <span className="font-display text-2xl font-extrabold text-forest">Muna</span>
        </a>
        <nav aria-label={t('label')} className="hidden flex-1 justify-center xl:flex">
          <ul className="flex items-center gap-1">
            {links.map((link) => (
              <li key={link.href}>
                <a href={link.href} className="inline-flex min-h-11 items-center rounded-full px-3.5 font-semibold text-forest transition-colors hover:bg-white/80">
                  {link.label}
                </a>
              </li>
            ))}
          </ul>
        </nav>
        <div className="ml-auto flex items-center gap-2 xl:ml-0">
          <LanguageSwitch compact className="hidden sm:flex" />
          <StaffLoginLink className="max-[359px]:hidden" />
          <LandingMobileMenu
            links={links}
            labels={{ menu: t('menu'), open: t('openMenu'), close: t('closeMenu'), nav: t('label') }}
            languageSwitch={<LanguageSwitch />}
            staffLogin={<StaffLoginLink size="lg" fullWidth />}
          />
        </div>
      </div>
    </header>
  );
}
