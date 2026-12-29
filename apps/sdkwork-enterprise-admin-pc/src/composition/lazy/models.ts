import {
  createEnterpriseAdminModelsService,
  createEnterpriseAdminModelGroupsService,
  type EnterpriseAdminModelGroupsService,
  type EnterpriseAdminModelsService,
} from '@sdkwork/enterprise-admin-pc-admin-models';
import type { EnterpriseAdminAuthClients } from '../enterpriseAdminAuth.js';

type ModelsClient = NonNullable<EnterpriseAdminAuthClients['modelsBackendClient']>;
type CloudRouterClient = NonNullable<EnterpriseAdminAuthClients['cloudRouterBackendClient']>;

export interface LazyModelsBundle {
  readonly modelsService: EnterpriseAdminModelsService | null;
  readonly modelGroupsService: EnterpriseAdminModelGroupsService | null;
}

export function createLazyModelsBundle(
  modelsClient: ModelsClient | null,
  cloudRouterClient: CloudRouterClient | null,
): LazyModelsBundle {
  const modelsService = modelsClient === null
    ? null
    : createEnterpriseAdminModelsService({
        models: modelsClient.ai.models,
        modelVendors: modelsClient.ai.modelVendors,
      });
  const modelGroupsService = cloudRouterClient === null
    ? null
    : createEnterpriseAdminModelGroupsService({
        suppliers: cloudRouterClient.ai.upstreamSuppliers,
        accountGroups: cloudRouterClient.ai.upstreamAccountGroups,
        accounts: cloudRouterClient.ai.upstreamAccounts,
        members: cloudRouterClient.ai.upstreamAccountGroups.members,
        accountCredentials: cloudRouterClient.ai.upstreamAccounts.credentials,
        accountResources: cloudRouterClient.ai.upstreamAccounts.resources,
        supplierAuthMethods: cloudRouterClient.ai.upstreamSuppliers.authMethods,
        prices: cloudRouterClient.ai.upstreamAccountGroups.prices,
        groupTags: cloudRouterClient.ai.upstreamAccountGroupTags,
        officialRates: cloudRouterClient.pricing.officialRates,
        resourceCatalog: cloudRouterClient.ai.upstreamResourceCatalog,
        supplierRecharge: cloudRouterClient.ai.upstreamSuppliers.recharge,
        providerSettings: cloudRouterClient.ai.modelProviderSettings,
      });
  return { modelsService, modelGroupsService };
}
