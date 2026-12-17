import assert from 'node:assert/strict';
import test from 'node:test';
import {
  teamCommerceEnUs,
  teamCommerceMessagesFor,
  teamCommerceZhCn,
  teamSubscriptionEnUs,
  teamSubscriptionZhCn,
  teamSurfaceMessagesFor,
} from '../src/i18n/index.ts';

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

test('the shared team surface copy has the same keys and placeholders in both locales', () => {
  const en = teamSurfaceMessagesFor('en-US');
  const zh = teamSurfaceMessagesFor('zh-CN');
  assert.deepEqual(Object.keys(zh).sort(), Object.keys(en).sort());
  for (const key of Object.keys(zh)) {
    assert.equal(/[\u4e00-\u9fff]/u.test(en[key]), false, `${key} must be English`);
    const placeholders = (value) => [...value.matchAll(/\{[a-zA-Z]+\}/gu)].map((match) => match[0]).sort();
    assert.deepEqual(placeholders(en[key]), placeholders(zh[key]), `${key} placeholders must match`);
  }
});

test('the subscription commerce copy has the same keys and placeholders in both locales', () => {
  assert.deepEqual(Object.keys(teamCommerceZhCn).sort(), Object.keys(teamCommerceEnUs).sort());
  assert.deepEqual(teamCommerceMessagesFor('zh-CN'), teamCommerceZhCn);
  assert.deepEqual(teamCommerceMessagesFor('en-US'), teamCommerceEnUs);
  for (const [key, zh] of Object.entries(teamCommerceZhCn)) {
    const en = teamCommerceEnUs[key];
    assert.equal(/[\u4e00-\u9fff]/u.test(en), false, `${key} must be English`);
    const placeholders = (value) => [...value.matchAll(/\{[a-zA-Z]+\}/gu)].map((match) => match[0]).sort();
    assert.deepEqual(placeholders(en), placeholders(zh), `${key} placeholders must match`);
  }
});
