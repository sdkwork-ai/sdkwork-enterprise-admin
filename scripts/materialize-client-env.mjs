#!/usr/bin/env node

import { spawnSync } from 'node:child_process';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const tools = path.resolve(root, '../sdkwork-specs/tools');
const env = {
  ...process.env,
  SDKWORK_DEPLOY_APPLICATION_ID: process.env.SDKWORK_DEPLOY_APPLICATION_ID
    ?? '__SDKWORK_DEPLOY_APPLICATION_ID__',
};

const check = process.argv.includes('--check');
const toolsToRun = check
  ? ['materialize-client-env.mjs']
  : ['materialize-topology-env.mjs', 'materialize-client-env.mjs'];
for (const tool of toolsToRun) {
  const args = [path.join(tools, tool), '--root', '.'];
  if (check && tool === 'materialize-client-env.mjs') args.push('--check');
  const result = spawnSync(process.execPath, args, {
    cwd: root,
    env,
    stdio: 'inherit',
    shell: false,
    windowsHide: true,
  });
  if (result.error) throw result.error;
  if (result.status !== 0) process.exit(result.status ?? 1);
}
