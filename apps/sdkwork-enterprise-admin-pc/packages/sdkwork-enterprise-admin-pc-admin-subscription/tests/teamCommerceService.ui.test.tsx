import { describe, expect, it } from 'vitest';
import { createEnterpriseAdminSubscriptionCommerce } from '../src/checkout.ts';

describe('subscription commerce service composition', () => {
  it('creates the order-owned checkout, points recharge and coupon redemption services', () => {
    const commerce = createEnterpriseAdminSubscriptionCommerce(
      {} as Parameters<typeof createEnterpriseAdminSubscriptionCommerce>[0],
      () => ({ accessToken: 'test-access-token', authToken: 'test-auth-token' }),
    );

    expect(typeof commerce.checkout.createCheckout).toBe('function');
    expect(typeof commerce.checkout.getCheckoutStatus).toBe('function');
    expect(typeof commerce.pointsRecharge.listPackages).toBe('function');
    expect(typeof commerce.pointsRecharge.createOrder).toBe('function');
    expect(typeof commerce.pointsRecharge.getOrderStatus).toBe('function');
    expect(typeof commerce.pointsRecharge.readSettings).toBe('function');
    expect(typeof commerce.couponRedemption.redeem).toBe('function');
  });

  it('creates independent service instances for each call', () => {
    const first = createEnterpriseAdminSubscriptionCommerce(
      {} as Parameters<typeof createEnterpriseAdminSubscriptionCommerce>[0],
      () => ({}),
    );
    const second = createEnterpriseAdminSubscriptionCommerce(
      {} as Parameters<typeof createEnterpriseAdminSubscriptionCommerce>[0],
      () => ({}),
    );

    expect(first).not.toBe(second);
    expect(first.checkout).not.toBe(second.checkout);
    expect(first.pointsRecharge).not.toBe(second.pointsRecharge);
    expect(first.couponRedemption).not.toBe(second.couponRedemption);
  });
});
