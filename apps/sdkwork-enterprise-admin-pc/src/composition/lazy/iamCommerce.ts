import {
  createEnterpriseAdminIamCommerceService,
  type EnterpriseAdminIamCommerceService,
} from '@sdkwork/enterprise-admin-pc-admin-iam';
import type { EnterpriseAdminAuthClients } from '../enterpriseAdminAuth.js';
import { isOrganizationSession } from './organizationScope.js';

type IamClient = NonNullable<EnterpriseAdminAuthClients['iamBackendClient']>;

export function createLazyIamCommerceService(
  iamClient: IamClient | null,
  organizationId: string,
  tenantId: string | null,
): EnterpriseAdminIamCommerceService | null {
  if (iamClient === null) return null;
  const organizationSession = isOrganizationSession(organizationId);
  return createEnterpriseAdminIamCommerceService({
    enterpriseOrders: iamClient.iam.enterpriseOrders,
    publisherEnterpriseOrders: iamClient.iam.publisherEnterpriseOrders,
    enterpriseGrants: iamClient.iam.enterpriseGrants,
    oauthClients: iamClient.iamOauth.iam.oauth.clients,
    apiKeys: iamClient.iam.apiKeys,
    installations: iamClient.iam.installations,
  }, { ...(organizationSession ? { organizationId } : {}), tenantId });
}
