import { initializeCredentialEntryTokenManager } from '@sdkwork/iam-credential-entry';
import { createTokenManager } from '@sdkwork/sdk-common';

const listeners = new Set<() => void>();

function emitSessionChange(): void {
  for (const listener of listeners) listener();
}

export const sessionTokenManager = createTokenManager(undefined, {
  onTokenSet: emitSessionChange,
  onTokenCleared: emitSessionChange,
  onTokenExpired: emitSessionChange,
  onTokenInvalid: emitSessionChange,
});

initializeCredentialEntryTokenManager(sessionTokenManager);

export function subscribeSession(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function getSessionSnapshot(): boolean {
  return sessionTokenManager.hasAccessToken()
    && sessionTokenManager.hasAuthToken()
    && !sessionTokenManager.isExpired();
}

/**
 * Tenant id projected by the verified IAM session response.
 *
 * The console never decodes a JWT to derive request context. The auth root
 * stores the server-projected value here for presentation and explicit
 * administration target paths; the server remains the scope authority.
 */
let projectedTenantId: string | null = null;

export function setProjectedSessionTenantId(value: string | null): void {
  const normalized = typeof value === 'string' && value.trim().length > 0
    ? value.trim()
    : null;
  if (projectedTenantId === normalized) return;
  projectedTenantId = normalized;
  emitSessionChange();
}

export function getSessionTenantId(): string | null {
  return projectedTenantId;
}
