#!/usr/bin/env node

import { spawnSync } from 'node:child_process';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const tools = path.resolve(root, '../sdkwork-specs/tools');

const check = process.argv.includes('--check');
const steps = check
  ? [
      ['materialize-topology-env.mjs', '--check'],
      ['materialize-client-env.mjs', '--check'],
      ['check-oem-binding-standard.mjs'],
      ['check-app-access-token-env.mjs'],
    ]
  : [
      ['materialize-topology-env.mjs'],
      ['materialize-client-env.mjs'],
      ['check-oem-binding-standard.mjs'],
      ['check-app-access-token-env.mjs'],
    ];

for (const [tool, ...toolArgs] of steps) {
  const args = [path.join(tools, tool), '--root', '.', ...toolArgs];
  const result = spawnSync(process.execPath, args, {
    cwd: root,
    stdio: 'inherit',
    shell: false,
    windowsHide: true,
  });
  if (result.error) throw result.error;
  if (result.status !== 0) process.exit(result.status ?? 1);
}
