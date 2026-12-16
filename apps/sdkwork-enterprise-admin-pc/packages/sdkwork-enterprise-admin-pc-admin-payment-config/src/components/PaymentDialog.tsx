import { useEffect, useRef, type ReactNode, type RefObject } from 'react';

function useDialogFocus(
  onClose: () => void,
  busy: boolean,
  dialogRef: RefObject<HTMLElement | null>,
): void {
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  const busyRef = useRef(busy);
  busyRef.current = busy;

  useEffect(() => {
    const dialog = dialogRef.current;
    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    dialog?.focus();

    const focusableSelector = [
      'button:not(:disabled)',
      'input:not(:disabled):not([tabindex="-1"])',
      'select:not(:disabled)',
      'textarea:not(:disabled)',
      '[tabindex]:not([tabindex="-1"])',
    ].join(', ');

    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') {
        event.preventDefault();
        if (!busyRef.current) closeRef.current();
        return;
      }
      if (event.key !== 'Tab' || dialog === null) return;
      const focusable = [...dialog.querySelectorAll<HTMLElement>(focusableSelector)];
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (first === undefined || last === undefined) return;
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = previousOverflow;
      if (previousFocus?.isConnected) previousFocus.focus();
    };
  }, [dialogRef]);
}

export interface PaymentDialogProps {
  readonly labelledBy: string;
  readonly role?: 'dialog' | 'alertdialog';
  readonly busy?: boolean;
  readonly className?: string;
  readonly children: ReactNode;
  readonly onClose: () => void;
}

/**
 * Focus-managed dialog primitive shared by the payment configuration page.
 *
 * It keeps the enterprise shell's overlay/modal classes (so every dialog keeps
 * the same geometry and reduced-motion behavior) and owns only the focus trap,
 * Escape handling and scroll lock.
 */
export function PaymentDialog({
  labelledBy,
  role = 'dialog',
  busy = false,
  className = 'ea-modal',
  children,
  onClose,
}: PaymentDialogProps) {
  const dialogRef = useRef<HTMLElement | null>(null);
  useDialogFocus(onClose, busy, dialogRef);
  return (
    <div
      className="ea-overlay"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !busy) onClose();
      }}
    >
      <section
        ref={dialogRef}
        className={className}
        role={role}
        aria-modal="true"
        aria-labelledby={labelledBy}
        aria-busy={busy}
        tabIndex={-1}
      >
        {children}
      </section>
    </div>
  );
}
