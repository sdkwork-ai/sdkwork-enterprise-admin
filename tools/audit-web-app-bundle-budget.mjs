import {
  existsSync,
  readFileSync,
  readdirSync,
  realpathSync,
  statSync,
} from 'node:fs';
import path from 'node:path';
import { brotliDecompressSync, gunzipSync, gzipSync } from 'node:zlib';

const BUDGETS = Object.freeze({
  'admin-dense': {
    initialJsGzipBytes: 409600,
    initialCssGzipBytes: 49152,
    initialTotalGzipBytes: 458752,
    largestInitialChunkGzipBytes: 163840,
    initialAssetCount: 96,
    minLazyRouteChunks: 1,
  },
  'web-mobile': {
    initialJsGzipBytes: 266240,
    initialCssGzipBytes: 40960,
    initialTotalGzipBytes: 307200,
    largestInitialChunkGzipBytes: 153600,
    initialAssetCount: 64,
    minLazyRouteChunks: 1,
  },
});

const SIDECAR_EXTENSION = /\.(?:js|mjs|css|html|json|svg|wasm)$/iu;
const SIDECAR_SKIP_EXTENSION = /\.(?:gz|br|map)$/iu;
const MIN_SIDECAR_BYTES = 1024;

function parseAttributes(attributes) {
  const values = new Map();
  const pattern = /([a-zA-Z_:][-a-zA-Z0-9_:.]*)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/gu;
  for (const match of attributes.matchAll(pattern)) {
    values.set(match[1].toLowerCase(), match[2] ?? match[3] ?? match[4] ?? '');
  }
  return values;
}

function containedPath(distRoot, urlPath) {
  if (typeof urlPath !== 'string' || !urlPath.startsWith('/') || urlPath.startsWith('//')) {
    return null;
  }
  const withoutSuffix = urlPath.split(/[?#]/u, 1)[0];
  const candidate = path.resolve(distRoot, `.${decodeURIComponent(withoutSuffix)}`);
  const relative = path.relative(distRoot, candidate);
  return relative === '' || relative.startsWith('..') || path.isAbsolute(relative) ? null : candidate;
}

function htmlReferences(html, distRoot) {
  const scripts = [];
  const styles = [];
  const preloads = [];
  for (const match of html.matchAll(/<script\b([^>]*)>/giu)) {
    const attributes = parseAttributes(match[1] ?? '');
    const src = attributes.get('src');
    if (src === undefined) continue;
    const absolute = containedPath(distRoot, src);
    if (absolute !== null && /\.(?:m?js)$/iu.test(absolute)) {
      scripts.push({ absolute, module: attributes.get('type') === 'module' });
    }
  }
  for (const match of html.matchAll(/<link\b([^>]*)>/giu)) {
    const attributes = parseAttributes(match[1] ?? '');
    const href = attributes.get('href');
    if (href === undefined) continue;
    const absolute = containedPath(distRoot, href);
    if (absolute === null) continue;
    const rel = (attributes.get('rel') ?? '').toLowerCase().split(/\s+/u);
    if (rel.includes('stylesheet') && /\.css$/iu.test(absolute)) {
      styles.push(absolute);
    }
    if (rel.includes('modulepreload') && /\.(?:m?js)$/iu.test(absolute)) {
      preloads.push(absolute);
    }
  }
  return { scripts, styles, preloads };
}

function staticImports(filePath, distRoot) {
  if (!existsSync(filePath)) return [];
  const source = readFileSync(filePath, 'utf8');
  const imports = [];
  const pattern = /(?:^|[;}\n])\s*(?:import|export)\s+(?:[^'"]*?\s+from\s+)?["'](\.\.?\/[^"']+)["']/gmu;
  for (const match of source.matchAll(pattern)) {
    const resolved = path.resolve(path.dirname(filePath), match[1]);
    const relative = path.relative(distRoot, resolved);
    if (!relative.startsWith('..') && !path.isAbsolute(relative) && existsSync(resolved)) {
      imports.push(resolved);
    }
  }
  return imports;
}

function initialJavaScriptGraph(modules, preloads, distRoot) {
  const graph = new Set();
  const pending = [...modules, ...preloads];
  while (pending.length > 0) {
    const file = pending.pop();
    if (graph.has(file)) continue;
    graph.add(file);
    for (const dependency of staticImports(file, distRoot)) {
      if (!graph.has(dependency)) pending.push(dependency);
    }
  }
  return graph;
}

function walkFiles(directory, files = []) {
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const absolute = path.join(directory, entry.name);
    if (entry.isDirectory()) {
      walkFiles(absolute, files);
    } else if (entry.isFile()) {
      files.push(absolute);
    }
  }
  return files;
}

function validateSidecars(distRoot, failures) {
  for (const file of walkFiles(distRoot)) {
    if (!SIDECAR_EXTENSION.test(file) || SIDECAR_SKIP_EXTENSION.test(file)) continue;
    if (statSync(file).size < MIN_SIDECAR_BYTES) continue;
    const expected = readFileSync(file);
    for (const [extension, decompress] of [
      ['.gz', gunzipSync],
      ['.br', brotliDecompressSync],
    ]) {
      const sidecar = `${file}${extension}`;
      if (!existsSync(sidecar)) {
        failures.push(`missing precompressed sidecar: ${path.relative(distRoot, sidecar)}`);
        continue;
      }
      try {
        if (!decompress(readFileSync(sidecar)).equals(expected)) {
          failures.push(`precompressed sidecar mismatch: ${path.relative(distRoot, sidecar)}`);
        }
      } catch (error) {
        failures.push(
          `precompressed sidecar is unreadable: ${path.relative(distRoot, sidecar)} (${error instanceof Error ? error.message : String(error)})`,
        );
      }
    }
  }
}

export function auditWebBundleBudget({
  distRoot,
  html = 'index.html',
  pageClass,
  requireSidecars = true,
}) {
  const failures = [];
  const resolvedRoot = path.resolve(distRoot);
  const rootRealPath = existsSync(resolvedRoot) ? realpathSync(resolvedRoot) : resolvedRoot;
  const htmlPath = path.resolve(rootRealPath, html);
  const budget = BUDGETS[pageClass];
  if (budget === undefined) {
    return { summary: null, failures: [`unknown performance page class: ${String(pageClass)}`] };
  }
  if (!existsSync(resolvedRoot) || !statSync(resolvedRoot).isDirectory()) {
    return { summary: null, failures: [`dist directory does not exist: ${resolvedRoot}`] };
  }
  if (!existsSync(htmlPath)) {
    return { summary: null, failures: [`HTML entry does not exist: ${htmlPath}`] };
  }

  const htmlText = readFileSync(htmlPath, 'utf8');
  const references = htmlReferences(htmlText, rootRealPath);
  const moduleScripts = references.scripts.filter((entry) => entry.module).map((entry) => entry.absolute);
  const classicScripts = references.scripts.filter((entry) => !entry.module).map((entry) => entry.absolute);
  const initialJsFiles = initialJavaScriptGraph(moduleScripts, references.preloads, rootRealPath);
  for (const script of classicScripts) initialJsFiles.add(script);
  const initialCssFiles = new Set(references.styles);

  for (const file of [...initialJsFiles, ...initialCssFiles]) {
    const relative = path.relative(rootRealPath, file);
    if (relative.startsWith('..') || path.isAbsolute(relative)) {
      failures.push(`HTML references a file outside dist: ${file}`);
    } else if (!existsSync(file) || !statSync(file).isFile()) {
      failures.push(`HTML references a missing file: ${relative}`);
    }
  }
  if (failures.length > 0) return { summary: null, failures };

  let jsRawBytes = 0;
  let jsGzipBytes = 0;
  let largestInitialChunk = { name: '', raw: 0, gzip: 0 };
  for (const file of initialJsFiles) {
    const bytes = readFileSync(file);
    const gzip = gzipSync(bytes, { level: 9 }).length;
    jsRawBytes += bytes.length;
    jsGzipBytes += gzip;
    if (gzip > largestInitialChunk.gzip) {
      largestInitialChunk = {
        name: path.relative(rootRealPath, file).replaceAll(path.sep, '/'),
        raw: bytes.length,
        gzip,
      };
    }
  }
  let cssRawBytes = 0;
  let cssGzipBytes = 0;
  for (const file of initialCssFiles) {
    const bytes = readFileSync(file);
    cssRawBytes += bytes.length;
    cssGzipBytes += gzipSync(bytes, { level: 9 }).length;
  }

  const allFiles = walkFiles(rootRealPath);
  for (const file of allFiles) {
    if (file.endsWith('.map')) {
      failures.push(`public source map must not be shipped: ${path.relative(rootRealPath, file)}`);
    }
  }
  if (requireSidecars) validateSidecars(rootRealPath, failures);

  const allJavaScriptFiles = allFiles.filter((file) => /\.m?js$/iu.test(file));
  const lazyRouteChunkCount = allJavaScriptFiles
    .filter((file) => !initialJsFiles.has(file))
    .length;
  const initialAssetCount = initialJsFiles.size + initialCssFiles.size;
  const initialTotalGzipBytes = jsGzipBytes + cssGzipBytes;

  if (jsGzipBytes > budget.initialJsGzipBytes) {
    failures.push(`initial JS gzip ${jsGzipBytes} exceeds budget ${budget.initialJsGzipBytes}`);
  }
  if (cssGzipBytes > budget.initialCssGzipBytes) {
    failures.push(`initial CSS gzip ${cssGzipBytes} exceeds budget ${budget.initialCssGzipBytes}`);
  }
  if (initialTotalGzipBytes > budget.initialTotalGzipBytes) {
    failures.push(`initial total gzip ${initialTotalGzipBytes} exceeds budget ${budget.initialTotalGzipBytes}`);
  }
  if (largestInitialChunk.gzip > budget.largestInitialChunkGzipBytes) {
    failures.push(
      `largest initial chunk ${largestInitialChunk.name} gzip ${largestInitialChunk.gzip} exceeds budget ${budget.largestInitialChunkGzipBytes}`,
    );
  }
  if (initialAssetCount > budget.initialAssetCount) {
    failures.push(`initial asset count ${initialAssetCount} exceeds budget ${budget.initialAssetCount}`);
  }
  if (lazyRouteChunkCount < budget.minLazyRouteChunks) {
    failures.push(
      `lazy route chunk count ${lazyRouteChunkCount} is below required ${budget.minLazyRouteChunks}`,
    );
  }

  return {
    summary: {
      pageClass,
      html: path.relative(rootRealPath, htmlPath).replaceAll(path.sep, '/'),
      initialAssetCount,
      jsRawBytes,
      jsGzipBytes,
      cssRawBytes,
      cssGzipBytes,
      largestInitialChunk,
      lazyRouteChunkCount,
    },
    failures,
  };
}
