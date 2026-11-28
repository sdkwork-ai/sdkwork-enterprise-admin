import type { EnterpriseAdminPreferences } from './enterprise-admin-preferences';

export interface EnterpriseAdminPreferencesResponse {
  code: 0;
  data: unknown & { item: EnterpriseAdminPreferences; };
  /** Server-owned request correlation identifier. */
  traceId: string;
}
