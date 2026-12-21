export interface EnterpriseAdminAccountUser {
  readonly avatarUrl?: string;
  readonly displayName: string;
  readonly email: string;
  readonly initials: string;
  readonly username?: string;
}

export interface EnterpriseAdminAccountOrganization {
  readonly id: string;
  readonly name?: string;
}

import type { ConsoleMenuVisibilityPolicy } from '@sdkwork/enterprise-admin-pc-core';

export interface EnterpriseAdminAccount {
  readonly authorization: {
    readonly revision: string;
    readonly permissionScopes: readonly string[];
    /** Effective role menu-visibility policy from the IAM session, when present. */
    readonly menuVisibility?: ConsoleMenuVisibilityPolicy;
  };
  readonly error: boolean;
  readonly isSigningOut: boolean;
  readonly organization: EnterpriseAdminAccountOrganization | null;
  /** Server-projected login scope of the verified session (presentation only). */
  readonly loginScope?: 'TENANT' | 'ORGANIZATION';
  /**
   * Tenant id projected by the verified IAM session response. It is display
   * and admin-target context only; it is never decoded from a JWT or used as
   * an ambient request scope.
   */
  readonly tenantId?: string;
  readonly retry: () => void;
  readonly signOut: () => Promise<void>;
  readonly status: 'loading' | 'ready' | 'error' | 'organization-required';
  readonly user: EnterpriseAdminAccountUser | null;
}
