#!/usr/bin/env node

import { spawnSync } from 'node:child_process';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const tools = path.resolve(root, '../sdkwork-specs/tools');

let oemDomain = '';
const passThrough = [];
for (let index = 2; index < process.argv.length; index += 1) {
  const token = process.argv[index];
  if (token === '--check') continue;
  if (token === '--oem-domain') {
    oemDomain = String(process.argv[index + 1] ?? '').trim();
    if (!oemDomain) throw new Error('--oem-domain requires a value.');
    index += 1;
    continue;
  }
  if (token.startsWith('--oem-domain=')) {
    oemDomain = token.slice('--oem-domain='.length).trim();
    continue;
  }
  passThrough.push(token);
}
oemDomain = oemDomain || String(process.env.SDKWORK_OEM_DOMAIN ?? '').trim();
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
  const needsDomain = tool === 'materialize-topology-env.mjs' || tool === 'materialize-client-env.mjs';
  if (needsDomain && !check && !oemDomain) {
    throw new Error(
      'OEM access-token generation requires an explicit OEM domain: '
      + 'pass --oem-domain <domain> (or set SDKWORK_OEM_DOMAIN).',
    );
  }
  const args = [
    path.join(tools, tool),
    '--root', '.',
    ...toolArgs,
    ...(needsDomain && oemDomain ? ['--oem-domain', oemDomain] : []),
    ...passThrough,
  ];
  const result = spawnSync(process.execPath, args, {
    cwd: root,
    stdio: 'inherit',
    shell: false,
    windowsHide: true,
  });
  if (result.error) throw result.error;
  if (result.status !== 0) process.exit(result.status ?? 1);
}
