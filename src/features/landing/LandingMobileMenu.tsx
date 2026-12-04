'use client';

/**
 * Phone and tablet menu for the landing page: a full-screen glass sheet with
 * big tap targets. Escape or the close button closes it, focus goes to the
 * close button on open and back to the menu button on close, and the page
 * behind does not scroll while it is open.
 */
import { Menu, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { ICON_STROKE } from '@/components/ui';
import { EASE_OUT, useMotionSafe } from '@/lib/motion';

interface Props {
  links: ReadonlyArray<{ href: string; label: string }>;
  labels: { menu: string; open: string; close: string; nav: string };
  languageSwitch: ReactNode;
  staffLogin: ReactNode;
}

export function LandingMobileMenu({ links, labels, languageSwitch, staffLogin }: Props) {
  const [open, setOpen] = useState(false);
  const openButton = useRef<HTMLButtonElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const { reduced } = useMotionSafe();

  useEffect(() => {
    if (!open) return;
    const opener = openButton.current;
    closeButton.current?.focus();
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = previous;
      window.removeEventListener('keydown', onKey);
      opener?.focus();
    };
  }, [open]);

  return (
    <div className="xl:hidden">
      <button
        ref={openButton}
        type="button"
        onClick={() => setOpen(true)}
        aria-expanded={open}
        aria-controls="landing-menu"
        aria-label={labels.open}
        className="inline-flex min-h-11 items-center gap-2 rounded-full bg-forest px-4 font-semibold text-white transition-transform active:scale-[0.97]"
      >
        <Menu aria-hidden="true" strokeWidth={ICON_STROKE} className="h-5 w-5" />
        <span className="hidden min-[400px]:inline">{labels.menu}</span>
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            id="landing-menu"
            role="dialog"
            aria-modal="true"
            aria-label={labels.nav}
            initial={reduced ? false : { opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={reduced ? undefined : { opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="fixed inset-0 z-50 flex flex-col bg-sand/80 p-3 backdrop-blur-xl"
          >
            <motion.div
              initial={reduced ? false : { y: -16, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              transition={{ duration: 0.3, ease: EASE_OUT }}
              className="glass flex max-h-full flex-col gap-6 overflow-y-auto rounded-[2rem] p-5"
            >
              <div className="flex items-center justify-between">
                <span className="font-display text-2xl font-extrabold text-forest">Muna</span>
                <button
                  ref={closeButton}
                  type="button"
                  onClick={() => setOpen(false)}
                  aria-label={labels.close}
                  className="inline-flex h-12 w-12 items-center justify-center rounded-full bg-forest text-white active:scale-[0.97]"
                >
                  <X aria-hidden="true" strokeWidth={ICON_STROKE} className="h-6 w-6" />
                </button>
              </div>
              <nav aria-label={labels.nav}>
                <ul className="flex flex-col">
                  {links.map((link, index) => (
                    <motion.li
                      key={link.href}
                      initial={reduced ? false : { x: -12, opacity: 0 }}
                      animate={{ x: 0, opacity: 1 }}
                      transition={{ delay: 0.04 * index, duration: 0.25, ease: EASE_OUT }}
                      className="border-b border-line last:border-b-0"
                    >
                      <a
                        href={link.href}
                        onClick={() => setOpen(false)}
                        className="flex min-h-14 items-center justify-between font-display text-2xl font-bold text-forest"
                      >
                        {link.label}
                        <span aria-hidden="true" className="text-xl text-ink-muted">→</span>
                      </a>
                    </motion.li>
                  ))}
                </ul>
              </nav>
              <div className="flex flex-col items-stretch gap-4">
                <div className="flex justify-center">{languageSwitch}</div>
                {staffLogin}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
