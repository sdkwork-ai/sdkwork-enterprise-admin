#!/usr/bin/env node

/**
 * PC entry-graph bundle budget gate.
 *
 * Authority: APP_PERFORMANCE_ARCHITECTURE_SPEC.md section 11,
 * PERFORMANCE_SPEC.md section 4.1. The canonical tool measures the initial
 * static graph from the built HTML entry and enforces the admin-dense budget.
 */

import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

import { auditWebBundleBudget } from '../../../../sdkwork-specs/tools/audit-web-app-bundle-budget.mjs';

const APP_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PAGE_CLASS = 'admin-dense';

function parseArgs(argv) {
  const options = {
    dist: path.join(APP_ROOT, 'dist', 'cloud', 'prod'),
    html: 'index.html',
    requireSidecars: true,
  };
  for (let index = 0; index < argv.length; index += 1) {
    const value = argv[index];
    if (value === '--dist') {
      options.dist = path.resolve(argv[++index] ?? '');
    } else if (value === '--html') {
      options.html = argv[++index] ?? 'index.html';
    } else if (value === '--no-sidecars') {
      options.requireSidecars = false;
    }
  }
  return options;
}

const options = parseArgs(process.argv.slice(2));
const result = auditWebBundleBudget({
  distRoot: options.dist,
  html: options.html,
  pageClass: PAGE_CLASS,
  requireSidecars: options.requireSidecars,
});
if (!result.summary || result.failures.length > 0) {
  for (const failure of result.failures) {
    console.error(`FAIL ${failure}`);
  }
  process.exitCode = 1;
} else {
  const { summary } = result;
  console.log(
    `Bundle budget passed [${summary.pageClass}] ${summary.html}: `
      + `${summary.initialAssetCount} initial assets, `
      + `JS ${(summary.jsRawBytes / 1024).toFixed(1)} KiB raw / ${(summary.jsGzipBytes / 1024).toFixed(1)} KiB gzip, `
      + `CSS ${(summary.cssRawBytes / 1024).toFixed(1)} KiB raw / ${(summary.cssGzipBytes / 1024).toFixed(1)} KiB gzip, `
      + `largest initial chunk ${summary.largestInitialChunk.name} `
      + `(${(summary.largestInitialChunk.raw / 1024).toFixed(1)} KiB raw / ${(summary.largestInitialChunk.gzip / 1024).toFixed(1)} KiB gzip), `
      + `${summary.lazyRouteChunkCount} lazy route chunks`,
  );
}
