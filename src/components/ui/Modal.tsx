'use client';

import { X } from 'lucide-react';
import { useEffect, useId, useRef } from 'react';
import type { MouseEvent, ReactNode, RefObject, SyntheticEvent } from 'react';
import { cn } from '@/lib/cn';
import { ICON_STROKE } from './icons';

type DismissProps =
  | {
      /** Escape, the X button and a backdrop click call onClose (default). */
      dismissible?: true;
      /** Translated label for the X button. */
      closeLabel: string;
    }
  | {
      /** The user must pick one of the footer actions (e.g. the duplicate check). */
      dismissible: false;
      closeLabel?: string;
    };

export type ModalProps = DismissProps & {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  description?: ReactNode;
  children?: ReactNode;
  /** Action buttons, primary action last (it ends up on the right). */
  footer?: ReactNode;
  /** Optional illustration shown above the title (timeout warning, success). */
  illustration?: ReactNode;
  size?: 'sm' | 'md' | 'lg';
  /** Element to focus when the modal opens. Defaults to the dialog itself. */
  initialFocusRef?: RefObject<HTMLElement | null>;
  /** "alertdialog" for warnings that need a decision (idle logout, duplicates). */
  role?: 'dialog' | 'alertdialog';
};

const SIZE_CLASSES = { sm: 'max-w-sm', md: 'max-w-lg', lg: 'max-w-3xl' } as const;

/**
 * Accessible modal built on the native <dialog>: focus stays inside, the page
 * behind is inert, Escape is handled, and focus returns to the element that
 * opened it. No decorative animation: it opens at once.
 */
export function Modal({
  open,
  onClose,
  title,
  description,
  children,
  footer,
  illustration,
  size = 'md',
  initialFocusRef,
  role = 'dialog',
  dismissible = true,
  closeLabel,
}: ModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const descriptionId = useId();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog || !open) return;

    const previouslyFocused = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const previousOverflow = document.body.style.overflow;

    if (!dialog.open) dialog.showModal();
    document.body.style.overflow = 'hidden';
    (initialFocusRef?.current ?? dialog).focus();

    return () => {
      if (dialog.open) dialog.close();
      document.body.style.overflow = previousOverflow;
      previouslyFocused?.focus();
    };
  }, [open, initialFocusRef]);

  // Escape key: the browser fires "cancel". We decide whether to close.
  const handleCancel = (event: SyntheticEvent<HTMLDialogElement>) => {
    event.preventDefault();
    if (dismissible) onClose();
  };

  // A click on the <dialog> element itself (not its content) is a backdrop click.
  const handleClick = (event: MouseEvent<HTMLDialogElement>) => {
    if (dismissible && event.target === dialogRef.current) onClose();
  };

  return (
    <dialog
      ref={dialogRef}
      role={role}
      aria-labelledby={titleId}
      aria-describedby={description ? descriptionId : undefined}
      tabIndex={-1}
      onCancel={handleCancel}
      onClick={handleClick}
      className={cn(
        'm-auto w-[calc(100%-2rem)] rounded-2xl bg-white p-0 text-ink shadow-soft',
        'backdrop:bg-ink/50',
        SIZE_CLASSES[size],
      )}
    >
      {open && (
        <div className="flex max-h-[calc(100dvh-2rem)] flex-col">
          <header className="flex items-start gap-3 px-6 pb-2 pt-6">
            <div className="min-w-0 flex-1">
              {illustration && <div className="mb-3 flex justify-center">{illustration}</div>}
              <h2 id={titleId} className="font-display text-2xl font-extrabold leading-tight text-forest">
                {title}
              </h2>
              {description && (
                <p id={descriptionId} className="mt-2 text-base text-ink-muted">
                  {description}
                </p>
              )}
            </div>
            {dismissible && (
              <button
                type="button"
                onClick={onClose}
                aria-label={closeLabel}
                className="-m-2 inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-ink hover:bg-mist"
              >
                <X aria-hidden="true" strokeWidth={ICON_STROKE} className="h-5 w-5" />
              </button>
            )}
          </header>

          {children && <div className="overflow-y-auto px-6 py-4">{children}</div>}

          {footer && (
            <footer className="flex flex-col-reverse gap-3 border-t border-line px-6 py-4 sm:flex-row sm:justify-end">
              {footer}
            </footer>
          )}
        </div>
      )}
    </dialog>
  );
}
