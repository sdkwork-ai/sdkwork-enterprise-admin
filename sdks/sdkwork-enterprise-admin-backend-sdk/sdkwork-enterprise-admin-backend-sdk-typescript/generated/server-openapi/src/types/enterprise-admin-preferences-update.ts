import type { EnterpriseAdminPreferenceValues } from './enterprise-admin-preference-values';

export interface EnterpriseAdminPreferencesUpdate {
  values: EnterpriseAdminPreferenceValues;
  /** Version returned by the most recent retrieve or update. */
  expectedVersion: number;
}
