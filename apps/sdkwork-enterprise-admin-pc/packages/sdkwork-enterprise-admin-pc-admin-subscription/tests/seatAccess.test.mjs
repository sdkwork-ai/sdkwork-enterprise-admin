import assert from 'node:assert/strict';
import test from 'node:test';
import { resolveSeatWriteAccess } from '../src/seatAccess.ts';
import { teamSubscriptionEnUs as messages } from '../src/i18n/en-US/enterprise/subscription/page.ts';

const NOW = Date.parse('2026-12-18T00:00:00Z');
const activeGate = {
  subscriptionStatus: 'active',
  subscriptionExpiresAt: '2099-01-01T00:00:00Z',
  serviceAvailability: 'available',
  serviceUnavailableReason: null,
};

test('seat writes require an active, unexpired subscription and available or BYOK service', () => {
  const active = resolveSeatWriteAccess(activeGate, null, messages, NOW);
  assert.equal(active.allowed, true);
  assert.equal(active.statusAllowsWrites, true);
  assert.equal(active.blockedReason, undefined);
  assert.equal(
    resolveSeatWriteAccess({ ...activeGate, serviceAvailability: 'byok' }, null, messages, NOW).allowed,
    true,
  );
  assert.equal(
    resolveSeatWriteAccess({ ...activeGate, subscriptionStatus: 'grace_period' }, null, messages, NOW).allowed,
    true,
  );
});

test('reconcile and shrink use action-specific status gates', () => {
  const active = resolveSeatWriteAccess(activeGate, null, messages, NOW);
  assert.equal(active.statusAllowsReconcile, true);
  assert.equal(active.statusAllowsShrink, true);

  const pending = resolveSeatWriteAccess(
    { ...activeGate, subscriptionStatus: 'pending_activation' },
    null,
    messages,
    NOW,
  );
  assert.equal(pending.allowed, true);
  assert.equal(pending.statusAllowsWrites, true);
  assert.equal(pending.statusAllowsReconcile, false);
  assert.equal(pending.statusAllowsShrink, false);
  assert.equal(pending.reconcileBlockedReason, messages.reconcileRequiresActiveOrGrace);

  const grace = resolveSeatWriteAccess(
    { ...activeGate, subscriptionStatus: 'grace_period' },
    null,
    messages,
    NOW,
  );
  assert.equal(grace.allowed, true);
  assert.equal(grace.statusAllowsReconcile, true);
  assert.equal(grace.statusAllowsShrink, false);
});

test('grace_period trusts the owning subscription status past the raw expiry', () => {
  const gracePast = resolveSeatWriteAccess(
    { ...activeGate, subscriptionStatus: 'grace_period', subscriptionExpiresAt: '2020-01-01T00:00:00Z' },
    null,
    messages,
    NOW,
  );
  assert.equal(gracePast.expired, true);
  assert.equal(gracePast.expiryAllowsWrites, true);
  assert.equal(gracePast.allowed, true);
  assert.equal(gracePast.blockedReason, undefined);
  assert.equal(gracePast.statusAllowsReconcile, true);
  assert.equal(gracePast.reconcileBlockedReason, undefined);
  assert.equal(gracePast.statusAllowsShrink, false);

  const graceNoExpiry = resolveSeatWriteAccess(
    { ...activeGate, subscriptionStatus: 'grace_period', subscriptionExpiresAt: null },
    null,
    messages,
    NOW,
  );
  assert.equal(graceNoExpiry.expiryKnown, false);
  assert.equal(graceNoExpiry.allowed, true);
});

test('unknown/null status, expiry and availability fail closed with distinct visible reasons', () => {
  const unknownStatus = resolveSeatWriteAccess({ ...activeGate, subscriptionStatus: null }, null, messages, NOW);
  assert.equal(unknownStatus.allowed, false);
  assert.equal(unknownStatus.blockedReason, messages.subscriptionStatusUnknown);

  const inactive = resolveSeatWriteAccess({ ...activeGate, subscriptionStatus: 'expired' }, null, messages, NOW);
  assert.equal(inactive.allowed, false);
  assert.equal(inactive.blockedReason, messages.actionRequiresActiveSubscription);

  const missingExpiry = resolveSeatWriteAccess({ ...activeGate, subscriptionExpiresAt: null }, null, messages, NOW);
  assert.equal(missingExpiry.allowed, false);
  assert.equal(missingExpiry.expiryKnown, false);
  assert.equal(missingExpiry.blockedReason, messages.subscriptionExpiryUnknown);

  const expired = resolveSeatWriteAccess(
    { ...activeGate, subscriptionExpiresAt: '2020-01-01T00:00:00Z' },
    null,
    messages,
    NOW,
  );
  assert.equal(expired.allowed, false);
  assert.equal(expired.expired, true);
  assert.equal(expired.blockedReason, messages.subscriptionExpiredBlocked);

  const unavailable = resolveSeatWriteAccess(
    { ...activeGate, serviceAvailability: 'unavailable', serviceUnavailableReason: 'no_usable_token_bank_credits' },
    null,
    messages,
    NOW,
  );
  assert.equal(unavailable.allowed, false);
  assert.equal(unavailable.blockedReason, messages.serviceUnavailableBlocked);

  for (const availability of ['unknown', null]) {
    const result = resolveSeatWriteAccess({ ...activeGate, serviceAvailability: availability }, null, messages, NOW);
    assert.equal(result.allowed, false);
    assert.equal(result.blockedReason, messages.serviceAvailabilityUnknownBlocked);
  }
});

test('the overview read is primary and the full subscription is only a fallback', () => {
  const fromOverview = resolveSeatWriteAccess(
    { ...activeGate, subscriptionStatus: 'expired' },
    { ...activeGate, status: 'active', subscriptionStatus: 'active', expiresAt: '2099-01-01T00:00:00Z' },
    messages,
    NOW,
  );
  assert.equal(fromOverview.allowed, false);

  const legacySubscription = resolveSeatWriteAccess(
    { ...activeGate, subscriptionStatus: null, subscriptionExpiresAt: null, serviceAvailability: null },
    { subscriptionStatus: 'active', subscriptionExpiresAt: '2099-01-01T00:00:00Z', serviceAvailability: 'available', serviceUnavailableReason: null, status: 'active', expiresAt: '2099-01-01T00:00:00Z' },
    messages,
    NOW,
  );
  assert.equal(legacySubscription.allowed, true);
});
