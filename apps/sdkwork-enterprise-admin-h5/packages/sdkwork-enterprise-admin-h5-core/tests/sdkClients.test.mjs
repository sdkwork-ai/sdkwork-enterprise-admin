import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const clientSource = readFileSync(new URL('../src/sdk/clients.ts', import.meta.url), 'utf8');
const sessionSource = readFileSync(new URL('../src/session/session.ts', import.meta.url), 'utf8');

test('core creates one TokenManager and shares the same client config with IAM and lazy Drive', () => {
  assert.equal(clientSource.match(/createTokenManager\(\)/gu)?.length, 1);
  assert.equal(clientSource.match(/initializeCredentialEntryTokenManager\(/gu)?.length, 1);
  assert.match(clientSource, /createIamClient\(sharedConfig\)/u);
  assert.match(clientSource, /import\('@sdkwork\/drive-app-sdk'\)/u);
  assert.match(clientSource, /createDriveAppClient\(sharedConfig\)/u);
  assert.match(clientSource, /wrapCredentialEntryClient\([\s\S]*?tokenManager,/u);
  assert.doesNotMatch(clientSource, /^import \{ createDriveAppClient/mu);
  assert.doesNotMatch(clientSource, /\bfetch\s*\(/u);
  assert.doesNotMatch(clientSource, /['"]Authorization['"]/u);
});

test('session service consumes the injected TokenManager rather than creating another', () => {
  assert.match(sessionSource, /input\.tokenManager\.setTokens\(/u);
  assert.match(sessionSource, /input\.tokenManager\.clearTokens\(/u);
  assert.doesNotMatch(sessionSource, /createTokenManager\s*\(/u);
  assert.doesNotMatch(sessionSource, /localStorage\.setItem\s*\(\s*['"][^'"]*(?:access|auth|refresh)[^'']*['"]/iu);
});
