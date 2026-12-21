import { useEffect, useLayoutEffect, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

const FOCUSABLE_SELECTOR = [
  'a[href]',
  'button:not(:disabled)',
  'input:not(:disabled):not([type="hidden"])',
  'select:not(:disabled)',
  'textarea:not(:disabled)',
  '[tabindex]:not([tabindex="-1"])',
].join(',');

function focusableElements(dialog: HTMLElement): HTMLElement[] {
  return [...dialog.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)]
    .filter((element) => element.getClientRects().length > 0)
    .sort((left, right) => {
      if (left === right) return 0;
      return (left.compareDocumentPosition(right) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0 ? -1 : 1;
    });
}

export interface CommerceDialogProps {
  readonly titleId: string;
  readonly title: string;
  readonly subtitle?: string;
  readonly closeLabel: string;
  readonly className: string;
  readonly onClose: () => void;
  readonly children: ReactNode;
}

/** Portalled commerce modal with a labelled role, focus trap, inert page, and Escape close. */
export function CommerceDialog({
  titleId,
  title,
  subtitle,
  closeLabel,
  className,
  onClose,
  children,
}: CommerceDialogProps) {
  const overlayRef = useRef<HTMLDivElement | null>(null);
  const dialogRef = useRef<HTMLElement | null>(null);
  const restoreFocusRef = useRef<HTMLElement | null>(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  useLayoutEffect(() => {
    restoreFocusRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  }, []);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (dialog === null) return;
    const overlay = overlayRef.current;
    const background = overlay === null ? [] : [...document.body.children].filter(
      (element): element is HTMLElement => element instanceof HTMLElement && element !== overlay && !element.inert,
    );
    for (const element of background) element.inert = true;
    const previousFocus = restoreFocusRef.current
      ?? (document.activeElement instanceof HTMLElement ? document.activeElement : null);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    (focusableElements(dialog)[0] ?? dialog).focus();

    const handleKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        closeRef.current();
        return;
      }
      if (event.key !== 'Tab') return;
      const focusable = focusableElements(dialog);
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (first === undefined || last === undefined) {
        event.preventDefault();
        dialog.focus();
      } else if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    const handleFocusIn = (event: FocusEvent): void => {
      if (event.target instanceof Node && !dialog.contains(event.target)) {
        (focusableElements(dialog)[0] ?? dialog).focus();
      }
    };
    document.addEventListener('keydown', handleKeyDown, true);
    document.addEventListener('focusin', handleFocusIn);
    return () => {
      document.removeEventListener('keydown', handleKeyDown, true);
      document.removeEventListener('focusin', handleFocusIn);
      document.body.style.overflow = previousOverflow;
      for (const element of background) element.inert = false;
      if (previousFocus?.isConnected) previousFocus.focus();
    };
  }, []);

  return createPortal(
    <div
      ref={overlayRef}
      className="ea-overlay"
      role="presentation"
      onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}
    >
      <section
        ref={dialogRef}
        className={className}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
      >
        <div className="ea-modal-header">
          <div>
            <h2 id={titleId}>{title}</h2>
            {subtitle === undefined ? null : <p>{subtitle}</p>}
          </div>
          <button className="ea-icon-button" type="button" aria-label={closeLabel} onClick={onClose}>×</button>
        </div>
        <div className="ea-modal-body">{children}</div>
      </section>
    </div>,
    document.body,
  );
}

export interface OrderDetailDialogProps {
  readonly titleId: string;
  readonly title: string;
  readonly orderSn: string;
  readonly closeLabel: string;
  readonly onClose: () => void;
  readonly children: ReactNode;
}

/** Portalled order-detail modal built on the shared commerce dialog shell. */
export function OrderDetailDialog({
  titleId,
  title,
  orderSn,
  closeLabel,
  onClose,
  children,
}: OrderDetailDialogProps) {
  return (
    <CommerceDialog
      titleId={titleId}
      title={title}
      subtitle={orderSn}
      closeLabel={closeLabel}
      className="ea-modal is-wide ea-commerce-order-dialog"
      onClose={onClose}
    >
      {children}
    </CommerceDialog>
  );
}
