import { useEffect, useLayoutEffect, useRef, type ReactNode, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import { useDialogFocus } from '../hooks/useDialogFocus.ts';

interface AccessibleDialogProps {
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

/**
 * Shared modal shell for the subscription package: portal, focus trap, Escape
 * close, background inertness and focus restoration, matching the other console
 * feature packages.
 */
export function AccessibleDialog({
  children,
  labelledBy,
  describedBy,
  role = 'dialog',
  className = 'ea-confirm-dialog',
  overlayClassName = '',
  busy = false,
  initialFocusRef,
  onClose,
}: AccessibleDialogProps) {
  const overlayRef = useRef<HTMLDivElement | null>(null);
  const restoreFocusRef = useRef<HTMLElement | null>(null);

  useLayoutEffect(() => {
    restoreFocusRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  }, []);

  useEffect(() => {
    const overlay = overlayRef.current;
    if (overlay === null) return;
    const background = [...document.body.children].filter(
      (element): element is HTMLElement => element instanceof HTMLElement && element !== overlay && !element.inert,
    );
    for (const element of background) element.inert = true;
    return () => {
      for (const element of background) element.inert = false;
    };
  }, []);

  const dialogRef = useDialogFocus(true, () => { if (!busy) onClose(); }, initialFocusRef, restoreFocusRef);

  return createPortal(
    <div
      ref={overlayRef}
      className={`ea-overlay${overlayClassName ? ` ${overlayClassName}` : ''}`}
      role="presentation"
      onMouseDown={(event) => { if (event.target === event.currentTarget && !busy) onClose(); }}
    >
      <section
        ref={dialogRef}
        className={className}
        role={role}
        aria-modal="true"
        aria-labelledby={labelledBy}
        aria-describedby={describedBy}
        aria-busy={busy}
        tabIndex={-1}
      >
        {children}
      </section>
    </div>,
    document.body,
  );
}
