'use client';

/**
 * Signed-in app shell: forest sidebar with the role's menu (lime active pill),
 * header with name, role, language switch and logout, and the FR-9.6 idle timer.
 * Sidebar is always visible from 1024px (tablet landscape, desktop); below that
 * (tablet portrait) it opens as a drawer from the menu button.
 * Hiding menu items is not security: pages and RLS check access (FR-9.3).
 */
import { Menu, X } from 'lucide-react';
import { useTranslations } from 'next-intl';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { ICON_STROKE } from '@/components/ui';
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
  user: { fullName: string; role: Role };
  menu: readonly ShellMenuItem[];
  idle: IdleTimes;
  children: ReactNode;
}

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

export function AppShell({ user, menu, idle, children }: AppShellProps) {
  const t = useTranslations();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const closeButton = useRef<HTMLButtonElement>(null);
  const menuButton = useRef<HTMLButtonElement>(null);

  // Drawer: focus the close button on open, Escape closes, focus returns to the menu button.
  useEffect(() => {
    if (!drawerOpen) return;
    const opener = menuButton.current;
    closeButton.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setDrawerOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => {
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

      {/* Sidebar: tablet landscape and desktop */}
      <nav
        aria-label={t('nav.mainMenu')}
        data-surface="forest"
        className="no-print sticky top-0 hidden h-screen w-64 shrink-0 flex-col overflow-y-auto bg-forest p-4 lg:flex"
      >
        <SidebarBrand />
        <NavList menu={menu} />
      </nav>

      {/* Drawer: tablet portrait and phones */}
      {drawerOpen && (
        <div className="no-print fixed inset-0 z-40 lg:hidden">
          <div aria-hidden="true" className="absolute inset-0 bg-ink/50" onClick={() => setDrawerOpen(false)} />
          <nav
            id="mobile-menu"
            aria-label={t('nav.mainMenu')}
            data-surface="forest"
            className="absolute inset-y-0 left-0 flex w-72 max-w-[85vw] flex-col overflow-y-auto bg-forest p-4"
          >
            <div className="flex items-start justify-between">
              <SidebarBrand />
              <button
                ref={closeButton}
                type="button"
                onClick={() => setDrawerOpen(false)}
                aria-label={t('nav.closeMenu')}
                className="inline-flex h-11 w-11 items-center justify-center rounded-full text-white hover:bg-forest-dark"
              >
                <X aria-hidden="true" strokeWidth={ICON_STROKE} className="h-6 w-6" />
              </button>
            </div>
            <NavList menu={menu} onNavigate={() => setDrawerOpen(false)} />
          </nav>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="no-print sticky top-0 z-30 flex flex-wrap items-center gap-3 border-b border-line bg-white px-4 py-2 md:px-6">
          <button
            ref={menuButton}
            type="button"
            onClick={() => setDrawerOpen(true)}
            aria-label={t('nav.openMenu')}
            aria-expanded={drawerOpen}
            aria-controls="mobile-menu"
            className="inline-flex h-11 w-11 items-center justify-center rounded-full text-forest hover:bg-mint lg:hidden"
          >
            <Menu aria-hidden="true" strokeWidth={ICON_STROKE} className="h-6 w-6" />
          </button>

          <p className="min-w-0 flex-1 leading-tight">
            <span className="sr-only">{t('shell.loggedInAs', { name: user.fullName })}</span>
            <span aria-hidden="true" className="block truncate font-semibold text-ink">
              {user.fullName}
            </span>
            <span className="block truncate text-sm text-ink-muted">{t(`roles.${user.role}`)}</span>
          </p>

          <LanguageSwitch />
          <LogoutButton />
        </header>

        <main id="main-content" tabIndex={-1} className="flex-1 px-4 py-6 md:px-8 md:py-8">
          {children}
        </main>
      </div>

      <IdleTimer {...idle} />
    </div>
  );
}
