import assert from 'node:assert/strict';
import test from 'node:test';
import {
  COST_MULTIPLIER_DECIMAL_PLACES,
  formatCostMultiplier,
  normalizeCostMultiplierInput,
} from '../src/services/costMultiplierFormat.ts';

test('formatCostMultiplier keeps four decimal places and rounds values', () => {
  assert.equal(COST_MULTIPLIER_DECIMAL_PLACES, 4);
  assert.equal(formatCostMultiplier('1.000000000000'), '1.0000');
  assert.equal(formatCostMultiplier('1.234567'), '1.2346');
  assert.equal(formatCostMultiplier('1.2'), '1.2000');
  assert.equal(formatCostMultiplier(''), '1.0000');
  assert.equal(formatCostMultiplier(undefined), '1.0000');
  assert.equal(formatCostMultiplier('not-a-number'), 'not-a-number');
});

test('normalizeCostMultiplierInput rounds to four decimals and rejects invalid values', () => {
  assert.equal(normalizeCostMultiplierInput('1.0000'), '1');
  assert.equal(normalizeCostMultiplierInput('1.2500'), '1.25');
  assert.equal(normalizeCostMultiplierInput('1.23456'), '1.2346');
  assert.equal(normalizeCostMultiplierInput('1.2'), '1.2');
  assert.equal(normalizeCostMultiplierInput(''), null);
  assert.equal(normalizeCostMultiplierInput('0'), null);
  assert.equal(normalizeCostMultiplierInput('-1'), null);
  assert.equal(normalizeCostMultiplierInput('abc'), null);
  assert.equal(normalizeCostMultiplierInput('0.00001'), null);
});
