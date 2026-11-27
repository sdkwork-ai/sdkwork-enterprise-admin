import assert from 'node:assert/strict';
import test from 'node:test';

import { h5Message } from '../src/index.ts';

test('returns localized shell messages', () => {
  assert.equal(h5Message('enterprise.admin.h5.app.title'), 'SDKWork Enterprise Admin');
  assert.equal(h5Message('enterprise.admin.h5.files.retry'), 'Retry');
  assert.equal(h5Message('enterprise.admin.h5.auth.error'), 'Unable to sign in. Check your credentials and try again.');
});

test('falls back to the key for unknown message identifiers', () => {
  assert.equal(h5Message('enterprise.admin.h5.unknown'), 'enterprise.admin.h5.unknown');
  assert.equal(h5Message('__proto__'), '__proto__');
});
