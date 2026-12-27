import test from 'node:test';
import assert from 'node:assert/strict';

import { entityCodeBase, generateEntityCode, generateUniqueEntityCode } from '../src/entityCode.ts';

test('entityCodeBase derives a letter-led bounded token and falls back for non-Latin names', () => {
  assert.equal(entityCodeBase('Developer picks', { maxBaseLength: 40 }), 'developer-picks');
  assert.equal(entityCodeBase('精选专区', { fallback: 'shelf' }), 'shelf');
  assert.equal(entityCodeBase('3D tools', { fallback: 'item' }), 'item-3d-tools');
  assert.equal(entityCodeBase('A very long supplier display name', { maxBaseLength: 10 }), 'a-very-lon');
});

test('generateEntityCode keeps the requested prefix and opaque suffix', () => {
  assert.match(generateEntityCode('Developer picks', { prefix: 'collection-', fallback: 'shelf' }), /^collection-developer-picks-[0-9a-f]{16}$/u);
  assert.match(generateEntityCode('Web search', { prefix: 'capability.', suffixLength: 8 }), /^capability\.web-search-[0-9a-f]{8}$/u);
});

test('generateUniqueEntityCode retries when a generated code is already taken', () => {
  const first = generateEntityCode('Web search');
  const unique = generateUniqueEntityCode('Web search', [first], { fallback: 'item' });
  assert.notEqual(unique, first);
  assert.match(unique, /^web-search-[0-9a-f]{16}$/u);
});
