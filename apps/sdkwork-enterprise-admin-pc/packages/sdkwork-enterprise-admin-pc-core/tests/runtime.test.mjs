import assert from 'node:assert/strict';
import test from 'node:test';

import {
  createRuntimeComponentStatus,
  hasReadyRuntime,
  normalizeOptionalText,
} from '../src/runtime.ts';

test('normalizeOptionalText trims values and rejects blanks', () => {
  assert.equal(normalizeOptionalText('  https://api.example.test  '), 'https://api.example.test');
  assert.equal(normalizeOptionalText('   '), null);
  assert.equal(normalizeOptionalText(undefined), null);
});

test('component status reflects runtime availability', () => {
  const ready = createRuntimeComponentStatus({
    id: 'drive',
    label: 'Drive',
    available: true,
    configuredDetail: 'Uploader ready',
    unconfiguredDetail: 'Uploader unavailable',
  });
  const unconfigured = createRuntimeComponentStatus({
    id: 'iam',
    label: 'IAM',
    available: false,
    configuredDetail: 'Session ready',
    unconfiguredDetail: 'Session unavailable',
  });

  assert.equal(ready.availability, 'ready');
  assert.equal(unconfigured.availability, 'unconfigured');
  assert.equal(hasReadyRuntime({
    profile: 'standalone',
    environment: 'development',
    apiBaseUrl: 'https://api.example.test',
    components: [ready, unconfigured],
  }), false);
});
