import { useMemo, useSyncExternalStore } from 'react';
import {
  getSessionPermissionScopes,
  getSessionSnapshot,
  getSessionTenantId,
  subscribeSession,
} from '@sdkwork/enterprise-admin-pc-core/session';

export function useSessionTenant(): { readonly signedIn: boolean; readonly tenantId: string | null } {
  const signedIn = useSyncExternalStore(subscribeSession, getSessionSnapshot, () => false);
  return { signedIn, tenantId: signedIn ? getSessionTenantId() : null };
}

export function useSessionPermissionScopes(): readonly string[] | null {
  const signedIn = useSyncExternalStore(subscribeSession, getSessionSnapshot, () => false);
  return useMemo(() => signedIn ? getSessionPermissionScopes() : null, [signedIn]);
}

