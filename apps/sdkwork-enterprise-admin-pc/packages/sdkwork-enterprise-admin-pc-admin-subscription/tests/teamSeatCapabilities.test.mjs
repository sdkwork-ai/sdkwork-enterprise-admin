import assert from 'node:assert/strict';
import test from 'node:test';
import {
  hasAnyTeamSeatCapability,
  resolveTeamSeatCapabilities,
} from '../src/teamSeatCapabilities.ts';

test('seat capabilities are independent and generic membership read grants none of them', () => {
  const none = resolveTeamSeatCapabilities(['commerce.memberships.read']);
  assert.deepEqual(none, { read: false, manage: false, export: false, subscriptionRead: true });
  assert.equal(hasAnyTeamSeatCapability(none), false);

  assert.deepEqual(resolveTeamSeatCapabilities(['commerce.memberships.seats.read']), {
    read: true,
    manage: false,
    export: false,
    subscriptionRead: false,
  });
  assert.deepEqual(resolveTeamSeatCapabilities(['commerce.memberships.seats.manage']), {
    read: false,
    manage: true,
    export: false,
    subscriptionRead: false,
  });
  assert.deepEqual(resolveTeamSeatCapabilities(['commerce.memberships.seats.export']), {
    read: false,
    manage: false,
    export: true,
    subscriptionRead: false,
  });
});

test('seat read/export open the page, manage-only is refused, and wildcard grants resolve through core matching', () => {
  for (const permission of [
    'commerce.memberships.seats.read',
    'commerce.memberships.seats.export',
  ]) {
    assert.equal(hasAnyTeamSeatCapability(resolveTeamSeatCapabilities([permission])), true);
  }
  // The page requires either seat read or the server export panel; manage alone
  // cannot render any useful surface (every read is a separate permission).
  assert.equal(
    hasAnyTeamSeatCapability(resolveTeamSeatCapabilities(['commerce.memberships.seats.manage'])),
    false,
  );
  const wildcard = resolveTeamSeatCapabilities(['commerce.memberships.seats.*', 'commerce.*']);
  assert.deepEqual(wildcard, {
    read: true,
    manage: true,
    export: true,
    subscriptionRead: true,
  });
});
