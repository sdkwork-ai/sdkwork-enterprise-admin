import {
  createEnterpriseAdminCommerceService,
  type EnterpriseAdminCommerceService,
} from '@sdkwork/enterprise-admin-pc-admin-commerce';
import type { EnterpriseAdminAuthClients } from '../enterpriseAdminAuth.js';

type OrderClient = NonNullable<EnterpriseAdminAuthClients['orderBackendClient']>;
type PaymentClient = NonNullable<EnterpriseAdminAuthClients['paymentBackendClient']>;
type MembershipClient = NonNullable<EnterpriseAdminAuthClients['membershipBackendClient']>;
type PromotionClient = NonNullable<EnterpriseAdminAuthClients['promotionBackendClient']>;

export function createLazyCommerceService(input: {
  readonly orderClient: OrderClient | null;
  readonly paymentClient: PaymentClient | null;
  readonly membershipClient: MembershipClient | null;
  readonly promotionClient: PromotionClient | null;
}): EnterpriseAdminCommerceService | null {
  const { orderClient, paymentClient, membershipClient, promotionClient } = input;
  if (orderClient === null || paymentClient === null) return null;
  return createEnterpriseAdminCommerceService({
    orders: orderClient.orders.admin,
    orderRefundRequests: orderClient.backend.refundRequests,
    attempts: paymentClient.payments.attempts,
    refunds: paymentClient.payments.refunds,
    ...(membershipClient === null ? {} : {
      memberships: {
        teamSubscriptions: membershipClient.memberships.teamSubscriptions,
        plans: membershipClient.memberships.plans,
      },
    }),
    ...(promotionClient === null ? {} : {
      promotions: {
        campaigns: promotionClient.promotions.campaigns,
        offers: promotionClient.promotions.offers,
      },
    }),
  });
}
