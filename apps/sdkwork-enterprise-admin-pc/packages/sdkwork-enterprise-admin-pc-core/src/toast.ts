/**
 * Framework-neutral transient feedback dispatch for the Enterprise Admin PC
 * console. Pages call {@link showSuccessToast} / {@link showErrorToast} for
 * operation results instead of rendering inline success/error banners into
 * the page flow; the shell's toast viewport subscribes to the dispatched
 * event and presents the toast without shifting layout.
 *
 * The event bridge (rather than a module-level store) keeps delivery working
 * when dev pre-bundling splits module graphs, so a toast raised from a
 * feature package still reaches the single viewport mounted by the shell.
 */

export type ConsoleToastKind = 'success' | 'error' | 'info' | 'warning';

export interface ConsoleToastOptions {
  readonly description?: string;
  readonly actionLabel?: string;
  readonly onAction?: () => void;
  /** Auto-dismiss delay override; 0 keeps the toast until the user closes it. */
  readonly durationMs?: number;
}

export interface ConsoleToastDetail {
  readonly id: string;
  readonly kind: ConsoleToastKind;
  readonly title: string;
  readonly description?: string;
  readonly actionLabel?: string;
  readonly onAction?: () => void;
  readonly durationMs?: number;
}

export const CONSOLE_TOAST_EVENT = 'sdkwork-enterprise-admin:toast';

let toastSequence = 0;

function nextToastId(): string {
  toastSequence += 1;
  const random = Math.random().toString(36).slice(2, 8);
  return `toast-${Date.now().toString(36)}-${toastSequence}-${random}`;
}

export function showConsoleToast(kind: ConsoleToastKind, title: string, options: ConsoleToastOptions = {}): string {
  const detail: ConsoleToastDetail = {
    id: nextToastId(),
    kind,
    title,
    ...(options.description === undefined ? {} : { description: options.description }),
    ...(options.actionLabel === undefined ? {} : { actionLabel: options.actionLabel }),
    ...(options.onAction === undefined ? {} : { onAction: options.onAction }),
    ...(options.durationMs === undefined ? {} : { durationMs: options.durationMs }),
  };
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent<ConsoleToastDetail>(CONSOLE_TOAST_EVENT, { detail }));
  }
  return detail.id;
}

export function showSuccessToast(title: string, description?: string): string {
  return showConsoleToast('success', title, description === undefined ? {} : { description });
}

export function showErrorToast(title: string, description?: string, options: ConsoleToastOptions = {}): string {
  return showConsoleToast('error', title, {
    ...(description === undefined ? {} : { description }),
    ...(options.actionLabel === undefined ? {} : { actionLabel: options.actionLabel }),
    ...(options.onAction === undefined ? {} : { onAction: options.onAction }),
    ...(options.description === undefined ? {} : { description: options.description }),
    ...(options.durationMs === undefined ? {} : { durationMs: options.durationMs }),
  });
}

function isConsoleToastDetail(value: unknown): value is ConsoleToastDetail {
  if (typeof value !== 'object' || value === null) return false;
  const record = value as Record<string, unknown>;
  return (
    typeof record['id'] === 'string'
    && (record['kind'] === 'success' || record['kind'] === 'error' || record['kind'] === 'info' || record['kind'] === 'warning')
    && typeof record['title'] === 'string'
  );
}

/** Subscribe to toasts raised anywhere in the window; returns an unsubscribe. */
export function subscribeConsoleToasts(listener: (toast: ConsoleToastDetail) => void): () => void {
  if (typeof window === 'undefined') return () => undefined;
  const handler = (event: Event): void => {
    if (!(event instanceof CustomEvent)) return;
    const detail: unknown = event.detail;
    if (isConsoleToastDetail(detail)) listener(detail);
  };
  window.addEventListener(CONSOLE_TOAST_EVENT, handler);
  return () => window.removeEventListener(CONSOLE_TOAST_EVENT, handler);
}
