import {
  createEnterpriseAdminConnectorsService,
  type EnterpriseAdminConnectorsService,
} from '@sdkwork/enterprise-admin-pc-admin-connectors';
import type { EnterpriseAdminAuthClients } from '../enterpriseAdminAuth.js';

type McpClient = NonNullable<EnterpriseAdminAuthClients['mcpBackendClient']>;

export function createLazyConnectorsService(
  mcpClient: McpClient | null,
): EnterpriseAdminConnectorsService | null {
  if (mcpClient === null) return null;
  return createEnterpriseAdminConnectorsService({ mcpAdmin: mcpClient.mcp });
}
