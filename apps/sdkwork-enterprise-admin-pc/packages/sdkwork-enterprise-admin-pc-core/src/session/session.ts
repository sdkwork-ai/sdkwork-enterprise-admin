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

export function parseSessionTenantId(accessToken: string | undefined): string | null {
  if (accessToken === undefined) return null;
  const segments = accessToken.split('.');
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

export function getSessionTenantId(): string | null {
  return parseSessionTenantId(sessionTokenManager.getAccessToken());
}

export function getSessionPermissionScopes(): readonly string[] | null {
  const accessToken = sessionTokenManager.getAccessToken();
  const payload = accessToken?.split('.')[1];
  if (payload === undefined) return null;
  try {
    const base64 = payload.replaceAll('-', '+').replaceAll('_', '/');
    const bytes = Uint8Array.from(atob(base64.padEnd(Math.ceil(base64.length / 4) * 4, '=')), (character) => character.charCodeAt(0));
    const decoded: unknown = JSON.parse(new TextDecoder().decode(bytes));
    if (typeof decoded !== 'object' || decoded === null || !('permission_scope' in decoded)) return null;
    const scopes: unknown = Reflect.get(decoded, 'permission_scope');
    return Array.isArray(scopes) && scopes.every((scope) => typeof scope === 'string') ? scopes : null;
  } catch {
    return null;
  }
}
