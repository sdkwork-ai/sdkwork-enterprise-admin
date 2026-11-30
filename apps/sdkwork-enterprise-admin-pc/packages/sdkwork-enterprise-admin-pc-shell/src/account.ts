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

export interface EnterpriseAdminAccount {
  readonly authorization: {
    readonly revision: string;
    readonly permissionScopes: readonly string[];
  };
  readonly error: boolean;
  readonly isSigningOut: boolean;
  readonly organization: EnterpriseAdminAccountOrganization | null;
  readonly retry: () => void;
  readonly signOut: () => Promise<void>;
  readonly status: 'loading' | 'ready' | 'error' | 'organization-required';
  readonly user: EnterpriseAdminAccountUser | null;
}
