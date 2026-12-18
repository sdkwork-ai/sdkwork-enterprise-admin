import type { SdkworkAppClient as OrderAppClient } from '@sdkwork/order-app-sdk';
import {
  configureSdkworkOrderSessionTokenProvider,
  createSdkworkCouponRechargeService,
  createSdkworkMembershipCheckoutService,
  createSdkworkOrderAppService,
  createSdkworkPointsRechargeService,
  type SdkworkCouponRedemptionService,
  type SdkworkOrderAppService,
  type SdkworkOrderSessionTokenProvider,
  type SdkworkPointsRechargeService,
} from '@sdkwork/order-service';
import type { TeamCheckoutGateway } from './services/teamSubscriptionService.ts';

/** Order-owned services the subscription page composes, all from one order app client. */
export interface EnterpriseAdminSubscriptionCommerce {
  readonly checkout: TeamCheckoutGateway;
  /** Membership-points recharge (`points_recharge` → `points`). */
  readonly pointsRecharge: SdkworkPointsRechargeService;
  /** Coupon/redemption-code exchange for points, cash, Token Bank or a subscription. */
  readonly couponRedemption: SdkworkCouponRedemptionService;
}

function buildOrderAppService(
  orderClient: OrderAppClient,
  readSessionTokens: SdkworkOrderSessionTokenProvider,
): SdkworkOrderAppService {
  configureSdkworkOrderSessionTokenProvider(readSessionTokens);
  return createSdkworkOrderAppService({ appClient: orderClient });
}

/**
 * Builds the order-owned services the enterprise subscription page needs:
 * membership checkout, membership-points recharge and coupon redemption.
 *
 * All three share one order app client and the verified enterprise session;
 * nothing here talks to an HTTP endpoint directly. The caller injects the
 * generated client, exactly like the shared Cloud Router Token Plan does.
 */
export function createEnterpriseAdminSubscriptionCommerce(
  orderClient: OrderAppClient,
  readSessionTokens: SdkworkOrderSessionTokenProvider,
): EnterpriseAdminSubscriptionCommerce {
  const appService = buildOrderAppService(orderClient, readSessionTokens);
  const membershipCheckout = createSdkworkMembershipCheckoutService({ appService });
  const checkout: TeamCheckoutGateway = {
    createCheckout: (input) => membershipCheckout.createCheckout(input),
    getCheckoutStatus: (orderId) => membershipCheckout.getCheckoutStatus(orderId),
    seatShrink: (input) => orderClient.memberships.orders.seatShrink(
      {
        subscriptionId: input.subscriptionId,
        expectedVersion: input.expectedVersion,
        targetSeats: input.targetSeats,
      },
      { idempotencyKey: input.idempotencyKey },
    ),
  };
  return {
    checkout,
    pointsRecharge: createSdkworkPointsRechargeService({ appService }),
    couponRedemption: createSdkworkCouponRechargeService({ appService }),
  };
}

/**
 * Builds the order-owned membership checkout against the console's order app
 * SDK client. The generated client already carries the session tokens; the
 * order service additionally checks that a session exists before dispatch.
 */
export function createEnterpriseAdminTeamCheckout(
  orderClient: OrderAppClient,
  readSessionTokens: SdkworkOrderSessionTokenProvider,
): TeamCheckoutGateway {
  return createEnterpriseAdminSubscriptionCommerce(orderClient, readSessionTokens).checkout;
}
