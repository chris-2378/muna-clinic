'use client';

/**
 * Signed-in app shell, phones first (most staff use a phone or tablet):
 *   - phones and tablets (< 1024px): a slim glass header (menu, Muna, EN/FR,
 *     my avatar), a glass bottom tab bar with the role's main pages within
 *     thumb reach, and a drawer ("More") with the full menu, language and logout;
 *   - from 1024px: the forest sidebar with the lime active pill, and a header
 *     with my name, role, language switch, avatar and logout.
 * Plus the FR-9.6 idle timer. Hiding menu items is not security: pages and
 * RLS check access (FR-9.3).
 */
import { Menu, X } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { ICON_STROKE } from '@/components/ui';
import { Avatar } from '@/features/profile/Avatar';
import { cn } from '@/lib/cn';
import type { NavKey } from '@/lib/nav';
import type { Role } from '@/lib/roles';
import type { IdleTimes } from './idle-config';
import { IdleTimer } from './IdleTimer';
import { LanguageSwitch } from './LanguageSwitch';
import { LogoutButton } from './LogoutButton';
import { NAV_ICONS } from './nav-icons';

export interface ShellMenuItem {
  key: NavKey;
  href: string;
}

export interface AppShellProps {
  user: { fullName: string; role: Role; photo: string | null };
  menu: readonly ShellMenuItem[];
  idle: IdleTimes;
  children: ReactNode;
}

/** Pages that get a tab in the phone tab bar, in this order (the rest live under "More"). */
const TAB_KEYS = ['dashboard', 'patients', 'registerPatient', 'queue', 'lab', 'pharmacy', 'billing'] as const satisfies readonly NavKey[];
type TabKey = (typeof TAB_KEYS)[number];
const MAX_PAGE_TABS = 3; // + "My profile" + "More" = 5 tabs, each at least 64px wide on a 320px phone

/** The menu item for the current page: the longest href that matches. */
function activeHref(pathname: string, menu: readonly ShellMenuItem[]): string | null {
  const matches = menu
    .filter((item) => pathname === item.href || pathname.startsWith(`${item.href}/`))
    .sort((a, b) => b.href.length - a.href.length);
  return matches[0]?.href ?? null;
}

function NavList({ menu, onNavigate }: { menu: readonly ShellMenuItem[]; onNavigate?: () => void }) {
  const t = useTranslations('nav');
  const pathname = usePathname();
  const current = activeHref(pathname, menu);

  return (
    <ul className="flex flex-col gap-1">
      {menu.map((item) => {
        const Icon = NAV_ICONS[item.key];
        const active = item.href === current;
        return (
          <li key={item.key}>
            <Link
              href={item.href}
              onClick={onNavigate}
              aria-current={active ? 'page' : undefined}
              className={cn(
                'flex min-h-12 items-center gap-3 rounded-full px-4 text-base font-semibold transition-colors duration-100',
                active ? 'bg-lime text-forest' : 'text-white hover:bg-forest-dark',
              )}
            >
              <Icon aria-hidden="true" strokeWidth={ICON_STROKE} className="h-5 w-5 shrink-0" />
              {t(item.key)}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

function SidebarBrand() {
  const t = useTranslations('common');
  return (
    <div className="px-4 pb-6 pt-2">
      <p className="font-display text-3xl font-extrabold text-lime">{t('appName')}</p>
      <p className="text-sm text-white">{t('clinicName')}</p>
    </div>
  );
}

function Tab({
  href,
  label,
  icon: Icon,
  active,
  onClick,
  children,
}: {
  href?: string;
  label: string;
  icon?: LucideIcon;
  active?: boolean;
  onClick?: () => void;
  children?: ReactNode;
}) {
  const inner = (
    <>
      <span
        className={cn(
          'inline-flex h-8 w-14 items-center justify-center rounded-full transition-colors duration-150',
          active ? 'bg-forest text-lime' : 'text-forest',
        )}
      >
        {children ?? (Icon && <Icon aria-hidden="true" strokeWidth={ICON_STROKE} className="h-5 w-5" />)}
      </span>
      <span className={cn('max-w-full truncate text-sm leading-tight', active ? 'font-bold text-forest' : 'font-semibold text-ink')}>
        {label}
      </span>
    </>
  );
  const classes = 'flex min-h-14 min-w-0 flex-1 flex-col items-center justify-center gap-0.5 rounded-2xl px-1 active:scale-[0.97] transition-transform';
  return href ? (
    <Link href={href} aria-current={active ? 'page' : undefined} className={classes}>
      {inner}
    </Link>
  ) : (
    <button type="button" onClick={onClick} className={classes}>
      {inner}
    </button>
  );
}

export function AppShell({ user, menu, idle, children }: AppShellProps) {
  const t = useTranslations();
  const pathname = usePathname();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const closeButton = useRef<HTMLButtonElement>(null);
  const menuButton = useRef<HTMLButtonElement>(null);
  const current = activeHref(pathname, menu);

  const pageTabs = TAB_KEYS.map((key: NavKey) => menu.find((item) => item.key === key))
    .filter((item): item is ShellMenuItem => item !== undefined)
    .slice(0, MAX_PAGE_TABS);
  const profileHref = menu.find((item) => item.key === 'profile')?.href ?? '/profile';

  // Drawer: focus the close button on open, Escape closes, focus returns, the page behind does not scroll.
  useEffect(() => {
    if (!drawerOpen) return;
    // Return focus to whichever control opened it (header menu button or the "More" tab).
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : menuButton.current;
    closeButton.current?.focus();
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setDrawerOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = previous;
      window.removeEventListener('keydown', onKey);
      opener?.focus();
    };
  }, [drawerOpen]);

  return (
    <div className="flex min-h-screen flex-1">
      <a
        href="#main-content"
        className="sr-only z-50 rounded-full bg-lime px-4 py-2 font-semibold text-forest focus:not-sr-only focus:fixed focus:left-4 focus:top-4"
      >
        {t('shell.skipToContent')}
      </a>

      {/* Sidebar: from 1024px */}
      <nav
        aria-label={t('nav.mainMenu')}
        data-surface="forest"
        className="no-print sticky top-0 hidden h-screen w-64 shrink-0 flex-col overflow-y-auto bg-forest p-4 lg:flex"
      >
        <SidebarBrand />
        <NavList menu={menu} />
      </nav>

      {/* Drawer ("More"): phones and tablets */}
      {drawerOpen && (
        <div className="no-print fixed inset-0 z-50 lg:hidden">
          <div aria-hidden="true" className="absolute inset-0 bg-ink/50" onClick={() => setDrawerOpen(false)} />
          <div
            id="mobile-menu"
            role="dialog"
            aria-modal="true"
            aria-label={t('nav.mainMenu')}
            data-surface="forest"
            className="absolute inset-y-0 left-0 flex w-80 max-w-[88vw] flex-col gap-4 overflow-y-auto bg-forest p-4 pb-[calc(1rem+env(safe-area-inset-bottom))]"
          >
            <div className="flex items-start justify-between">
              <SidebarBrand />
              <button
                ref={closeButton}
                type="button"
                onClick={() => setDrawerOpen(false)}
                aria-label={t('nav.closeMenu')}
                className="inline-flex h-12 w-12 items-center justify-center rounded-full text-white hover:bg-forest-dark"
              >
                <X aria-hidden="true" strokeWidth={ICON_STROKE} className="h-6 w-6" />
              </button>
            </div>
            <Link
              href={profileHref}
              onClick={() => setDrawerOpen(false)}
              className="flex items-center gap-3 rounded-2xl bg-white/10 p-3 text-white hover:bg-white/15"
            >
              <Avatar name={user.fullName} photo={user.photo} size={48} />
              <span className="min-w-0">
                <span className="block truncate font-bold">{user.fullName}</span>
                <span className="block truncate text-sm text-mint">{t(`roles.${user.role}`)}</span>
              </span>
            </Link>
            <nav aria-label={t('nav.mainMenu')}>
              <NavList menu={menu} onNavigate={() => setDrawerOpen(false)} />
            </nav>
            <div className="mt-auto flex flex-col gap-3 rounded-2xl bg-white p-3">
              <LanguageSwitch className="items-stretch" />
              <LogoutButton />
            </div>
          </div>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="no-print sticky top-0 z-30 border-b border-line bg-white/90 px-3 py-2 backdrop-blur-md md:px-6">
          <div className="flex items-center gap-2 md:gap-3">
            <button
              ref={menuButton}
              type="button"
              onClick={() => setDrawerOpen(true)}
              aria-label={t('nav.openMenu')}
              aria-expanded={drawerOpen}
              aria-controls="mobile-menu"
              className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-forest hover:bg-mint lg:hidden"
            >
              <Menu aria-hidden="true" strokeWidth={ICON_STROKE} className="h-6 w-6" />
            </button>
            <Link href="/dashboard" className="inline-flex min-h-11 items-center font-display text-2xl font-extrabold text-forest lg:hidden">
              {t('common.appName')}
            </Link>

            <span className="sr-only">{t('shell.loggedInAs', { name: user.fullName })}</span>
            <div className="ml-auto flex items-center gap-2 md:gap-3">
              <LanguageSwitch compact className="lg:hidden" />
              <LanguageSwitch className="hidden lg:flex" />
              <Link
                href={profileHref}
                aria-label={t('shell.openProfile')}
                className="flex min-h-11 items-center gap-3 rounded-full p-0.5 hover:bg-mint lg:pr-4"
              >
                <Avatar name={user.fullName} photo={user.photo} size={40} className="ring-mint" />
                <span aria-hidden="true" className="hidden min-w-0 leading-tight lg:block">
                  <span className="block max-w-48 truncate font-semibold text-ink">{user.fullName}</span>
                  <span className="block max-w-48 truncate text-sm text-ink-muted">{t(`roles.${user.role}`)}</span>
                </span>
              </Link>
              <div className="hidden lg:block">
                <LogoutButton />
              </div>
            </div>
          </div>
        </header>

        <main id="main-content" tabIndex={-1} className="pb-tabbar flex-1 px-4 pt-5 md:px-8 md:pt-8 lg:pb-10">
          {children}
        </main>
      </div>

      {/* Bottom tab bar: phones and tablets */}
      <nav
        aria-label={t('nav.tabBar')}
        className="no-print glass fixed inset-x-2 bottom-2 z-40 rounded-[1.75rem] px-1 pb-[env(safe-area-inset-bottom)] lg:hidden"
      >
        <ul className="flex items-stretch">
          {pageTabs.map((item) => (
            <li key={item.key} className="flex min-w-0 flex-1">
              <Tab
                href={item.href}
                label={t(`nav.tabs.${item.key as TabKey}`)}
                icon={NAV_ICONS[item.key]}
                active={current === item.href}
              />
            </li>
          ))}
          <li className="flex min-w-0 flex-1">
            <Tab href={profileHref} label={t('nav.tabs.profile')} active={current === profileHref}>
              <Avatar name={user.fullName} photo={user.photo} size={26} className="ring-0" />
            </Tab>
          </li>
          <li className="flex min-w-0 flex-1">
            <Tab label={t('nav.more')} icon={Menu} onClick={() => setDrawerOpen(true)} active={drawerOpen} />
          </li>
        </ul>
      </nav>

      <IdleTimer {...idle} />
    </div>
  );
}
