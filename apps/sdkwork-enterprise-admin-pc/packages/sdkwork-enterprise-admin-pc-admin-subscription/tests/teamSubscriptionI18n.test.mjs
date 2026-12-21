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

test('the shared team surface renew and upgrade actions are explicitly localized', () => {
  const en = teamSurfaceMessagesFor('en-US');
  const zh = teamSurfaceMessagesFor('zh-CN');
  const required = [
    'token_plan.team.change_success',
    'token_plan.team.downgrade_hint',
    'token_plan.team.manage_plan',
    'token_plan.team.plan_title',
    'token_plan.team.renew_hint',
    'token_plan.team.renew_seats',
    'token_plan.team.upgrade_hint',
    'token_plan.team.upgrade_plan',
    'token_plan.team.upgrade_seats_below_min',
  ];
  for (const key of required) {
    assert.equal(typeof zh[key], 'string', `${key} must be localized in zh-CN`);
    assert.equal(typeof en[key], 'string', `${key} must be localized in en-US`);
    assert.ok(zh[key].trim().length > 0, `${key} zh-CN copy must not be empty`);
    assert.ok(en[key].trim().length > 0, `${key} en-US copy must not be empty`);
    assert.equal(/[\u4e00-\u9fff]/u.test(en[key]), false, `${key} en-US copy must not fall back to Han`);
  }
  assert.ok(en['token_plan.team.renew_seats'].includes('{{seats}}'));
  assert.ok(en['token_plan.team.upgrade_plan'].includes('{{plan}}'));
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
