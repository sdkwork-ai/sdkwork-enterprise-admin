export interface EnterpriseAdminAccountUser {
  readonly avatarUrl?: string;
  readonly displayName: string;
  readonly email: string;
  readonly initials: string;
  readonly username?: string;
}

export interface EnterpriseAdminAccount {
  readonly error: boolean;
  readonly isSigningOut: boolean;
  readonly retry: () => void;
  readonly signOut: () => Promise<void>;
  readonly status: 'loading' | 'ready' | 'error';
  readonly user: EnterpriseAdminAccountUser | null;
}
