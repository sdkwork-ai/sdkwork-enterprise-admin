#!/usr/bin/env node

import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const familyRoot = path.resolve(scriptDir, '..');
const repositoryRoot = path.resolve(familyRoot, '../..');
const generatorPath = path.resolve(repositoryRoot, '../sdkwork-sdk-generator/bin/sdkgen.js');
const authorityPath = path.join(repositoryRoot, 'apis/backend-api/enterprise/sdkwork-enterprise-admin-backend-api.openapi.yaml');
const inputPath = path.join(familyRoot, 'openapi/sdkwork-enterprise-admin-backend-api.sdkgen.yaml');
const outputPath = path.join(familyRoot, 'sdkwork-enterprise-admin-backend-sdk-typescript/generated/server-openapi');
const dryRun = process.argv.includes('--dry-run');
const copy = spawnSync(process.execPath, ['-e', "require('node:fs').copyFileSync(process.argv[1], process.argv[2])", authorityPath, inputPath], { stdio: 'inherit' });

if (copy.status !== 0) {
  process.exit(copy.status ?? 1);
}

const args = [
  generatorPath,
  'generate',
  '-i', inputPath,
  '-o', outputPath,
  '-n', 'sdkwork-enterprise-admin-backend-sdk',
  '-t', 'backend',
  '-l', 'typescript',
  '--base-url', 'http://localhost:8080',
  '--api-prefix', '/backend/v3/api',
  '--package-name', '@sdkwork/enterprise-admin-backend-sdk',
  '--standard-profile', 'sdkwork-v3',
  '--sdk-root', familyRoot,
  '--sdk-name', 'sdkwork-enterprise-admin-backend-sdk',
  '--fixed-sdk-version', '0.1.0',
  '--no-sync-published-version',
];

if (dryRun) {
  args.push('--dry-run', '--json');
}

const result = spawnSync(process.execPath, args, { stdio: 'inherit' });
process.exit(result.status ?? 1);
