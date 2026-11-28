import type { EnterpriseAdminPreferenceValues } from './enterprise-admin-preference-values';

export interface EnterpriseAdminPreferences {
  id: 'current';
  values: EnterpriseAdminPreferenceValues;
  /** Monotonically increasing preference version. */
  version: number;
  updatedAt: string;
  /** Whether a deployment-managed proxy credential exists; secret material is never returned. */
  proxyCredentialConfigured: boolean;
}
