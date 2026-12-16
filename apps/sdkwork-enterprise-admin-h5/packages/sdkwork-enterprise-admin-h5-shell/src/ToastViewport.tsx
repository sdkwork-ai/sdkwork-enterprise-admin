import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { h5Message } from '@sdkwork/enterprise-admin-h5-commons';
import { subscribeConsoleToasts, type ConsoleToastDetail, type ConsoleToastKind } from '@sdkwork/enterprise-admin-h5-core';

const MAX_VISIBLE_TOASTS = 3;

const AUTO_DISMISS_MS: Readonly<Record<ConsoleToastKind, number>> = {
  success: 4000,
  info: 4000,
  warning: 6000,
  error: 6000,
};

/**
 * Single toast viewport for the H5 surface. Operation outcomes are presented
 * as transient toasts above the page (and clear of the bottom tab bar)
 * instead of inline success copies that push card content down.
 */
export function ToastViewport() {
  const [toasts, setToasts] = useState<readonly ConsoleToastDetail[]>([]);
  const timers = useRef(new Map<string, number>());

  useEffect(() => {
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
    const unsubscribe = subscribeConsoleToasts((toast) => {
      clearTimer(toast.id);
      if (toast.durationMs !== 0) {
        const timer = window.setTimeout(() => dismiss(toast.id), toast.durationMs ?? AUTO_DISMISS_MS[toast.kind]);
        timers.current.set(toast.id, timer);
      }
      setToasts((current) => [...current.filter((entry) => entry.id !== toast.id), toast].slice(-MAX_VISIBLE_TOASTS));
    });
    return () => {
      unsubscribe();
      for (const timer of timers.current.values()) window.clearTimeout(timer);
      timers.current.clear();
    };
  }, []);

  if (toasts.length === 0) return null;

  const dismiss = (id: string): void => {
    const timer = timers.current.get(id);
    if (timer !== undefined) window.clearTimeout(timer);
    timers.current.delete(id);
    setToasts((current) => current.filter((toast) => toast.id !== id));
  };

  return createPortal(
    <div className="toast-viewport">
      {toasts.map((toast) => (
        <div key={toast.id} className={`toast is-${toast.kind}`} role={toast.kind === 'error' ? 'alert' : 'status'} aria-label={toast.title}>
          <div className="toast-body">
            <strong>{toast.title}</strong>
            {toast.description === undefined ? null : <p>{toast.description}</p>}
            {toast.actionLabel === undefined || toast.onAction === undefined ? null : (
              <button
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
            className="toast-close"
            type="button"
            aria-label={h5Message('enterprise.admin.h5.common.close')}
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
