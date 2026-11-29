import { useEffect, useRef, type ReactNode, type RefObject } from 'react';

function useDialogFocus(
  onClose: () => void,
  busy: boolean,
  dialogRef: RefObject<HTMLElement | null>,
  initialFocusRef: RefObject<HTMLElement | null> | undefined,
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
    (initialFocusRef?.current ?? dialog)?.focus();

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
  }, [dialogRef, initialFocusRef]);
}

export interface EnterpriseAdminModalProps {
  readonly children: ReactNode;
  readonly labelledBy: string;
  readonly describedBy?: string;
  readonly role?: 'dialog' | 'alertdialog';
  readonly className?: string;
  readonly overlayClassName?: string;
  readonly busy?: boolean;
  readonly initialFocusRef?: RefObject<HTMLElement | null>;
  readonly onClose: () => void;
}

export function EnterpriseAdminModal({
  children,
  labelledBy,
  describedBy,
  role = 'dialog',
  className = 'ea-confirm-dialog',
  overlayClassName = '',
  busy = false,
  initialFocusRef,
  onClose,
}: EnterpriseAdminModalProps) {
  const dialogRef = useRef<HTMLElement | null>(null);
  useDialogFocus(onClose, busy, dialogRef, initialFocusRef);

  return (
    <div
      className={`ea-overlay${overlayClassName.length > 0 ? ` ${overlayClassName}` : ''}`}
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
        {...(describedBy === undefined ? {} : { 'aria-describedby': describedBy })}
        aria-busy={busy}
        tabIndex={-1}
      >
        {children}
      </section>
    </div>
  );
}
