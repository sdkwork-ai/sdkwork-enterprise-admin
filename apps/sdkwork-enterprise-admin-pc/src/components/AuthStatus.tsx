/**
 * Lightweight status surface shared by the auth gate, the console route
 * service boundary, and the app-level error fallback.
 *
 * It deliberately has no dependency on the IAM/auth packages so importing it
 * never pulls the authentication UI graph into the console chunk.
 */
export function AuthStatus({
  actionLabel,
  hint,
  message,
  onRetry,
  onSecondaryAction,
  secondaryActionLabel,
}: {
  readonly actionLabel?: string;
  readonly hint?: string;
  readonly message: string;
  readonly onRetry?: () => void;
  readonly onSecondaryAction?: () => void;
  readonly secondaryActionLabel?: string;
}) {
  const hasActions = Boolean((actionLabel && onRetry) || (secondaryActionLabel && onSecondaryAction));
  return (
    <main className="ea-auth-status" role={hasActions ? 'alert' : 'status'}>
      <strong>{message}</strong>
      {hint ? <p>{hint}</p> : null}
      {hasActions ? (
        <div className="ea-auth-status-actions">
          {actionLabel && onRetry ? <button type="button" onClick={onRetry}>{actionLabel}</button> : null}
          {secondaryActionLabel && onSecondaryAction ? (
            <button className="ea-auth-status-secondary" type="button" onClick={onSecondaryAction}>
              {secondaryActionLabel}
            </button>
          ) : null}
        </div>
      ) : null}
    </main>
  );
}
