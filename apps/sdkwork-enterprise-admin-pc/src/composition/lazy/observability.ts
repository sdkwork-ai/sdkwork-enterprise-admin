import {
  createEnterpriseAdminObservabilityService,
  type EnterpriseAdminObservabilityService,
} from '@sdkwork/enterprise-admin-pc-admin-observability';
import type { EnterpriseAdminAuthClients } from '../enterpriseAdminAuth.js';

type LogClient = NonNullable<EnterpriseAdminAuthClients['logBackendClient']>;

export function createLazyObservabilityService(
  logClient: LogClient | null,
): EnterpriseAdminObservabilityService | null {
  if (logClient === null) return null;
  return createEnterpriseAdminObservabilityService({ requestLogs: logClient.log.requestLogs });
}
