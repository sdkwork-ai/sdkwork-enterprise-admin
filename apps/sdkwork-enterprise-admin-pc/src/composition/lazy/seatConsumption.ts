import {
  createEnterpriseAdminSeatConsumptionService,
  type EnterpriseAdminSeatConsumptionService,
} from '@sdkwork/enterprise-admin-pc-admin-cloudrouter';
import type { EnterpriseAdminAuthClients } from '../enterpriseAdminAuth.js';

type CloudRouterClient = NonNullable<EnterpriseAdminAuthClients['cloudRouterBackendClient']>;

export function createLazySeatConsumptionService(
  cloudRouterClient: CloudRouterClient | null,
): EnterpriseAdminSeatConsumptionService | null {
  if (cloudRouterClient === null) return null;
  return createEnterpriseAdminSeatConsumptionService({ records: cloudRouterClient.system.records });
}
