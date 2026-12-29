import {
  createEnterpriseAdminPaymentConfigService,
  type EnterpriseAdminPaymentConfigService,
} from '@sdkwork/enterprise-admin-pc-admin-payment-config';
import type { EnterpriseAdminAuthClients } from '../enterpriseAdminAuth.js';

type PaymentClient = NonNullable<EnterpriseAdminAuthClients['paymentBackendClient']>;

export function createLazyPaymentConfigService(
  paymentClient: PaymentClient | null,
): EnterpriseAdminPaymentConfigService | null {
  if (paymentClient === null) return null;
  return createEnterpriseAdminPaymentConfigService({ providerAccounts: paymentClient.payments.providerAccounts });
}
