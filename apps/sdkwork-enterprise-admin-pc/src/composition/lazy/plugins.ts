import {
  createEnterpriseAdminPluginsService,
  type EnterpriseAdminPluginsService,
} from '@sdkwork/enterprise-admin-pc-admin-plugins';
import type { EnterpriseAdminAuthClients } from '../enterpriseAdminAuth.js';

type PluginsClient = NonNullable<EnterpriseAdminAuthClients['pluginsBackendClient']>;

export function createLazyPluginsService(
  pluginsClient: PluginsClient | null,
): EnterpriseAdminPluginsService | null {
  if (pluginsClient === null) return null;
  return createEnterpriseAdminPluginsService({ pluginsAdmin: pluginsClient.pluginsAdmin });
}
