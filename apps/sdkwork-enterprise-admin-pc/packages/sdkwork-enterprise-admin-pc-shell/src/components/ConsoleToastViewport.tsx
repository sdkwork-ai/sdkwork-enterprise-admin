import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { subscribeConsoleToasts, type ConsoleToastDetail, type ConsoleToastKind } from '@sdkwork/enterprise-admin-pc-core';

const MAX_VISIBLE_TOASTS = 3;

const AUTO_DISMISS_MS: Readonly<Record<ConsoleToastKind, number>> = {
  success: 4000,
  info: 4000,
  warning: 6000,
  error: 6000,
};

/**
 * Single toast viewport for the whole console. Operation outcomes (success
 * and failure) are presented here as transient toasts so they never push
 * page content down or cover the working area with an inline banner;
 * form validation and load-failure states with a retry affordance stay in
 * place next to the content they describe.
 */
const VIEWPORT_OWNER_KEY = '__sdkworkEnterpriseAdminToastViewportMounted';

export function ConsoleToastViewport({ closeLabel }: { readonly closeLabel: string }) {
  const [toasts, setToasts] = useState<readonly ConsoleToastDetail[]>([]);
  const timers = useRef(new Map<string, number>());

  useEffect(() => {
    // Single-viewport invariant: if another instance already owns the
    // subscription (embedded shells, test harnesses), this instance stays
    // inert instead of rendering every toast twice.
    const owner = window as unknown as Record<string, unknown>;
    if (owner[VIEWPORT_OWNER_KEY] === true) return undefined;
    owner[VIEWPORT_OWNER_KEY] = true;
    const clearTimer = (id: string): void => {
      const timer = timers.current.get(id);
      if (timer !== undefined) {
        window.clearTimeout(timer);
        timers.current.delete(id);
      }
    };
    const dismiss = (id: string): void => {
      clearTimer(id);
      setToasts((current) => current.filter((toast) => toast.id !== id));
    };
    const schedule = (toast: ConsoleToastDetail): void => {
      clearTimer(toast.id);
      if (toast.durationMs === 0) return;
      const timer = window.setTimeout(() => dismiss(toast.id), toast.durationMs ?? AUTO_DISMISS_MS[toast.kind]);
      timers.current.set(toast.id, timer);
    };
    const unsubscribe = subscribeConsoleToasts((toast) => {
      schedule(toast);
      setToasts((current) => [...current.filter((entry) => entry.id !== toast.id), toast].slice(-MAX_VISIBLE_TOASTS));
    });
    return () => {
      owner[VIEWPORT_OWNER_KEY] = false;
      unsubscribe();
      for (const timer of timers.current.values()) window.clearTimeout(timer);
      timers.current.clear();
    };
    // Dismiss helpers are re-created per mount; the subscription lives for
    // the viewport's lifetime and closures always target the latest state.
  }, []);

  if (toasts.length === 0) return null;

  const pause = (toast: ConsoleToastDetail): void => {
    const timer = timers.current.get(toast.id);
    if (timer !== undefined) {
      window.clearTimeout(timer);
      timers.current.delete(toast.id);
    }
  };
  const resume = (toast: ConsoleToastDetail): void => {
    if (toast.durationMs === 0) return;
    const timer = window.setTimeout(() => {
      timers.current.delete(toast.id);
      setToasts((current) => current.filter((entry) => entry.id !== toast.id));
    }, toast.durationMs ?? AUTO_DISMISS_MS[toast.kind]);
    timers.current.set(toast.id, timer);
  };
  const dismiss = (id: string): void => {
    const timer = timers.current.get(id);
    if (timer !== undefined) window.clearTimeout(timer);
    timers.current.delete(id);
    setToasts((current) => current.filter((toast) => toast.id !== id));
  };

  return createPortal(
    <div className="ea-toast-viewport">
      {toasts.map((toast) => (
        <div
          key={toast.id}
          className={`ea-toast is-${toast.kind}`}
          role={toast.kind === 'error' ? 'alert' : 'status'}
          aria-label={toast.title}
          onMouseEnter={() => pause(toast)}
          onMouseLeave={() => resume(toast)}
          onFocus={() => pause(toast)}
          onBlur={() => resume(toast)}
        >
          <div className="ea-toast-body">
            <strong>{toast.title}</strong>
            {toast.description === undefined ? null : <p>{toast.description}</p>}
            {toast.actionLabel === undefined || toast.onAction === undefined ? null : (
              <button
                className="ea-text-button"
                type="button"
                onClick={() => {
                  toast.onAction?.();
                  dismiss(toast.id);
                }}
              >
                {toast.actionLabel}
              </button>
            )}
          </div>
          <button
            className="ea-toast-close"
            type="button"
            aria-label={closeLabel}
            onClick={() => dismiss(toast.id)}
          >
            ×
          </button>
        </div>
      ))}
    </div>,
    document.body,
  );
}
