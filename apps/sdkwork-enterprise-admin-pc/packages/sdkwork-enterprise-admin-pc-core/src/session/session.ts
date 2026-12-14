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

export function parseSessionTenantId(token: string | undefined): string | null {
  if (token === undefined) return null;
  const segments = token.split('.');
  const payload = segments[1];
  if (segments.length !== 3 || payload === undefined || payload.length === 0) return null;
  try {
    const base64 = payload.replaceAll('-', '+').replaceAll('_', '/');
    const bytes = Uint8Array.from(atob(base64.padEnd(Math.ceil(base64.length / 4) * 4, '=')), (character) => character.charCodeAt(0));
    const decoded: unknown = JSON.parse(new TextDecoder().decode(bytes));
    if (typeof decoded !== 'object' || decoded === null || !('tenant_id' in decoded)) return null;
    const tenantId: unknown = Reflect.get(decoded, 'tenant_id');
    return typeof tenantId === 'string' && tenantId.trim().length > 0 ? tenantId.trim() : null;
  } catch {
    return null;
  }
}

/**
 * Resolves the signed-in tenant from the dual-token pair. Per IAM_SPEC §5 both
 * tokens carry `tenant_id` and a claim present in both resolves from
 * `auth_token`; the access token is the fallback when the auth token carries
 * no tenant claim (for example a credential-entry public application token
 * occupying the access-token slot). The server re-validates the pair on every
 * request and rejects a contradictory access token.
 */
export function resolveSessionTenantId(
  authToken: string | undefined,
  accessToken: string | undefined,
): string | null {
  return parseSessionTenantId(authToken) ?? parseSessionTenantId(accessToken);
}

export function getSessionTenantId(): string | null {
  return resolveSessionTenantId(
    sessionTokenManager.getAuthToken(),
    sessionTokenManager.getAccessToken(),
  );
}
