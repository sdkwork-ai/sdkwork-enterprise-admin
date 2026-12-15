#!/usr/bin/env node

import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

import { validateOemBrandingSet } from '../tools/oem-branding.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

try {
  const results = validateOemBrandingSet(root);
  if (results.length === 0) {
    console.log('OEM branding check: no OEM catalog declared.');
  } else {
    console.log(`OEM branding check ok: ${results.length} binding(s).`);
    for (const result of results) {
      console.log(`  - ${result.oem}: ${result.logoUrl ?? 'default shell mark'}`);
    }
  }
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
}
