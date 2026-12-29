import {
  createEnterpriseAdminOAuthAccountService,
  type EnterpriseAdminOAuthAccountService,
} from '@sdkwork/enterprise-admin-pc-admin-oauth-accounts';
import type { EnterpriseAdminAuthClients } from '../enterpriseAdminAuth.js';

type IamClient = NonNullable<EnterpriseAdminAuthClients['iamBackendClient']>;

export function createLazyOAuthAccountService(
  iamClient: IamClient | null,
): EnterpriseAdminOAuthAccountService | null {
  if (iamClient === null) return null;
  return createEnterpriseAdminOAuthAccountService({
    resourceAccounts: iamClient.iamOauth.iam.oauth.resourceAccounts,
    integrations: iamClient.iamOauth.iam.oauth.integrations,
  });
}
