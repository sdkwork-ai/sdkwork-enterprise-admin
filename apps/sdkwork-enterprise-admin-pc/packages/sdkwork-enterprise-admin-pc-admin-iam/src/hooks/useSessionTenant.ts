import { useSyncExternalStore } from 'react';
import {
  getSessionSnapshot,
  getSessionTenantId,
  subscribeSession,
} from '@sdkwork/enterprise-admin-pc-core/session';

export function useSessionTenant(): { readonly signedIn: boolean; readonly tenantId: string | null } {
  const signedIn = useSyncExternalStore(subscribeSession, getSessionSnapshot, () => false);
  return { signedIn, tenantId: signedIn ? getSessionTenantId() : null };
}

