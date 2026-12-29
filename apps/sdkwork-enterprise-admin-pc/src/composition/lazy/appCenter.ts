import {
  createEnterpriseAdminAppCenterService,
  type EnterpriseAdminAppCenterService,
} from '@sdkwork/enterprise-admin-pc-admin-app-center';
import type { EnterpriseAdminAuthClients } from '../enterpriseAdminAuth.js';

type DeployAppClient = NonNullable<EnterpriseAdminAuthClients['deployAppClient']>;
type PaymentClient = NonNullable<EnterpriseAdminAuthClients['paymentBackendClient']>;

export function createLazyAppCenterService(
  deployAppClient: DeployAppClient | null,
  paymentClient: PaymentClient | null,
): EnterpriseAdminAppCenterService | null {
  if (deployAppClient === null || paymentClient === null) return null;
  return createEnterpriseAdminAppCenterService({
    apps: deployAppClient.app,
    paymentApps: paymentClient.payments.paymentApps,
    paymentMerchants: paymentClient.payments.paymentMerchants,
    paymentMethods: paymentClient.payments.methods,
    merchantBindings: paymentClient.payments.merchantBindings,
  });
}
