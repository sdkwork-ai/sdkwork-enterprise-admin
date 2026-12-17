import assert from 'node:assert/strict';
import test from 'node:test';
import { teamSubscriptionEnUs, teamSubscriptionZhCn } from '../src/index.ts';

test('the team subscription locales declare the same keys', () => {
  assert.deepEqual(Object.keys(teamSubscriptionZhCn).sort(), Object.keys(teamSubscriptionEnUs).sort());
});

test('the English team subscription copy carries no Han characters', () => {
  for (const [key, value] of Object.entries(teamSubscriptionEnUs)) {
    assert.equal(/[\u4e00-\u9fff]/u.test(value), false, `${key} must be English`);
  }
});

test('the team subscription copy keeps placeholders aligned across locales', () => {
  for (const key of Object.keys(teamSubscriptionZhCn)) {
    const zh = teamSubscriptionZhCn[key];
    const en = teamSubscriptionEnUs[key];
    const placeholders = (value) => [...value.matchAll(/\{[a-zA-Z]+\}/gu)].map((match) => match[0]).sort();
    assert.deepEqual(placeholders(en), placeholders(zh), `${key} placeholders must match`);
  }
});
