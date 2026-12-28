/**
 * Shared Vite performance-delivery plugins for the PC and H5 browser roots.
 *
 * Authority: APP_PERFORMANCE_ARCHITECTURE_SPEC.md sections 3, 4, 5, and 11,
 * PERFORMANCE_SPEC.md section 4, and FRONTEND_CODE_SPEC.md section 6.
 */
import { readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { brotliCompressSync, gzipSync } from 'node:zlib';

import { auditWebBundleBudget } from '../../sdkwork-specs/tools/audit-web-app-bundle-budget.mjs';

const PRECOMPRESS_EXTENSION_PATTERN = /\.(?:js|mjs|css|html|json|svg|wasm)$/u;
const PRECOMPRESS_SKIP_PATTERN = /\.(?:gz|br|map)$/u;
const PRECOMPRESS_MIN_BYTES = 1024;

function findStaticChunkCycle(graph) {
  const visited = new Set();
  const active = new Set();
  const stack = [];

  function visit(chunkName) {
    if (active.has(chunkName)) {
      const start = stack.indexOf(chunkName);
      return [...stack.slice(start), chunkName];
    }
    if (visited.has(chunkName)) {
      return null;
    }
    visited.add(chunkName);
    active.add(chunkName);
    stack.push(chunkName);
    for (const imported of graph.get(chunkName) ?? []) {
      if (!graph.has(imported)) continue;
      const cycle = visit(imported);
      if (cycle) return cycle;
    }
    stack.pop();
    active.delete(chunkName);
    return null;
  }

  for (const chunkName of graph.keys()) {
    const cycle = visit(chunkName);
    if (cycle) return cycle;
  }
  return null;
}

function walkOutputFiles(directory, files = []) {
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const absolute = path.join(directory, entry.name);
    if (entry.isDirectory()) {
      walkOutputFiles(absolute, files);
    } else if (entry.isFile()) {
      files.push(absolute);
    }
  }
  return files;
}

/**
 * Emits `.gz` (level 9) and `.br` sidecars for emitted static payloads >= 1 KiB.
 * The canonical gate then verifies every sidecar decompresses byte-identically.
 */
export function precompressStaticOutput(outDir) {
  if (!outDir) return 0;
  let written = 0;
  for (const filePath of walkOutputFiles(outDir)) {
    if (!PRECOMPRESS_EXTENSION_PATTERN.test(filePath)) continue;
    if (PRECOMPRESS_SKIP_PATTERN.test(filePath)) continue;
    if (statSync(filePath).size < PRECOMPRESS_MIN_BYTES) continue;
    const bytes = readFileSync(filePath);
    writeFileSync(`${filePath}.gz`, gzipSync(bytes, { level: 9 }));
    writeFileSync(`${filePath}.br`, brotliCompressSync(bytes));
    written += 1;
  }
  return written;
}

/**
 * Fails the production build when emitted static chunks contain an import cycle.
 * Cycles force eager loading of chunks intended to be lazy and break the entry budget.
 */
export function createStaticChunkCycleGuardPlugin() {
  return {
    name: 'sdkwork-static-chunk-cycle-guard',
    apply: 'build',
    generateBundle(_options, bundle) {
      const graph = new Map();
      for (const output of Object.values(bundle)) {
        if (output.type === 'chunk') {
          graph.set(output.fileName, output.imports);
        }
      }
      const cycle = findStaticChunkCycle(graph);
      if (cycle) {
        this.error(`Production bundle contains a static chunk import cycle: ${cycle.join(' -> ')}`);
      }
    },
  };
}

/**
 * HTML boot shaping for browser entries:
 * - defers non-critical external bootstrap scripts (credential-entry token script);
 * - gives the primary module entry `crossorigin` and `fetchpriority="high"`;
 * - preloads the runtime environment carrier in parallel with the entry script.
 */
export function createHtmlBootPlugin({ runtimeEnvPath = '/runtime-env.json' } = {}) {
  return {
    name: 'sdkwork-html-boot',
    transformIndexHtml: {
      order: 'post',
      handler(html) {
        let output = html.replace(
          /<script\b([^>]*\bsrc=["'][^"']+["'][^>]*)><\/script>/gu,
          (tag, attrs) => {
            if (/\btype=["']module["']/u.test(attrs) || /\bdefer\b/u.test(attrs)) {
              return tag;
            }
            return `<script defer${attrs}></script>`;
          },
        );
        output = output.replace(
          /<script\b([^>]*\btype=["']module["'][^>]*)>/gu,
          (tag) => {
            let next = tag;
            if (!/\bcrossorigin\b/u.test(next)) {
              next = next.replace('<script', '<script crossorigin');
            }
            if (!/\bfetchpriority=["']high["']/u.test(next)) {
              next = next.replace('<script', '<script fetchpriority="high"');
            }
            return next;
          },
        );
        if (runtimeEnvPath) {
          const preloadPattern = new RegExp(
            `<link[^>]*rel=["']preload["'][^>]*href=["']${runtimeEnvPath.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&')}["']|`
            + `<link[^>]*href=["']${runtimeEnvPath.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&')}["'][^>]*rel=["']preload["']`,
            'u',
          );
          if (!preloadPattern.test(output)) {
            output = output.replace(
              '</head>',
              `    <link rel="preload" as="fetch" href="${runtimeEnvPath}" crossorigin="use-credentials" />\n  </head>`,
            );
          }
        }
        return output;
      },
    },
  };
}

/**
 * Production delivery gate: emits precompressed sidecars, then measures the built
 * HTML entry graph with the canonical bundle-budget auditor and fails the build on
 * any budget, sidecar, or lazy-boundary violation.
 */
export function createPerformanceDeliveryGatePlugin({ outDir, html = 'index.html', pageClass }) {
  const resolvedOutDir = path.resolve(outDir);
  return {
    name: 'sdkwork-performance-delivery-gate',
    apply: 'build',
    closeBundle() {
      const compressed = precompressStaticOutput(resolvedOutDir);
      const result = auditWebBundleBudget({
        distRoot: resolvedOutDir,
        html,
        pageClass,
        requireSidecars: true,
      });
      if (!result.summary || result.failures.length > 0) {
        const details = result.failures.length > 0
          ? result.failures
          : ['bundle budget audit did not produce a summary'];
        this.error(
          `Bundle budget gate failed [${pageClass}] ${path.relative(process.cwd(), resolvedOutDir)}:\n`
          + details.map((failure) => `  - ${failure}`).join('\n'),
        );
        return;
      }
      const summary = result.summary;
      console.log(
        `[sdkwork-performance] PASS [${pageClass}] ${summary.html}: `
        + `${summary.initialAssetCount} initial assets, `
        + `JS ${(summary.jsGzipBytes / 1024).toFixed(1)} KiB gzip, `
        + `CSS ${(summary.cssGzipBytes / 1024).toFixed(1)} KiB gzip, `
        + `largest ${summary.largestInitialChunk.name} ${(summary.largestInitialChunk.gzip / 1024).toFixed(1)} KiB gzip, `
        + `${summary.lazyRouteChunkCount} lazy chunks, ${compressed} precompressed payload(s)`,
      );
    },
  };
}
