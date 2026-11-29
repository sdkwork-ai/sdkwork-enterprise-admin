import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

/**
 * Production-boundary gate for the PC console.

 * AGENTS.md and the page → SDK matrix forbid production code from importing the
 * shell composition package, generated transport internals, raw HTTP clients or
 * manual Authorization headers, from hiding types behind `any`, and from
 * persisting business records in web storage. The only permitted local
 * persistence is the device-presentation preference bridge (locale, theme).
 *
 * Every package's `src/**` is scanned here and each package is reported, so a
 * regression in any admin capability package fails this suite by name with the
 * exact file/line evidence instead of being caught only in manual review.
 */

const testDirectory = path.dirname(fileURLToPath(import.meta.url));
// tests -> packages/sdkwork-enterprise-admin-pc-shell -> packages -> app root
const appRoot = path.resolve(testDirectory, '../../..');
const packagesRoot = path.join(appRoot, 'packages');
const SOURCE_FILE = /\.(?:ts|tsx)$/u;
const SKIP_DIRECTORIES = new Set(['node_modules', 'dist', 'generated', 'coverage', '.turbo']);

/**
 * Local persistence is only permitted for device-presentation preferences
 * (locale, theme). Each entry is an exact workspace-relative file; anything
 * else that touches web storage fails the gate.
 */
const PERMITTED_DEVICE_PREFERENCE_STORAGE = new Set([
  'packages/sdkwork-enterprise-admin-pc-core/src/locale.ts',
  'packages/sdkwork-enterprise-admin-pc-shell/src/appearance.ts',
  'packages/sdkwork-enterprise-admin-pc-shell/src/hooks/useConsoleTheme.ts',
]);

async function existingDirectory(directory) {
  try {
    await readdir(directory);
    return true;
  } catch (error) {
    if (error.code === 'ENOENT') return false;
    throw error;
  }
}

async function collectSourceFiles(directory) {
  const files = [];
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    if (SKIP_DIRECTORIES.has(entry.name)) continue;
    const target = path.join(directory, entry.name);
    if (entry.isDirectory()) files.push(...await collectSourceFiles(target));
    else if (entry.isFile() && SOURCE_FILE.test(entry.name)) files.push(target);
  }
  return files;
}

function relativeToApp(file) {
  return path.relative(appRoot, file).split(path.sep).join('/');
}

async function listPackages() {
  const packages = [];
  for (const entry of (await readdir(packagesRoot, { withFileTypes: true })).sort((left, right) => left.name.localeCompare(right.name))) {
    if (!entry.isDirectory()) continue;
    const srcRoot = path.join(packagesRoot, entry.name, 'src');
    if (!(await existingDirectory(srcRoot))) continue;
    packages.push({ name: entry.name, srcRoot, files: await collectSourceFiles(srcRoot) });
  }
  return packages;
}

function scan(files, pattern) {
  const offenders = [];
  for (const file of files) {
    const lines = readFileLinesCache.get(file) ?? [];
    lines.forEach((line, index) => {
      if (pattern.test(line)) offenders.push(`${relativeToApp(file)}:${index + 1}: ${line.trim()}`);
    });
  }
  return offenders;
}

/** Cache of every scanned file's lines so each rule reads source only once. */
const readFileLinesCache = new Map();

async function primeSourceCache(packages) {
  for (const { files } of packages) {
    for (const file of files) {
      readFileLinesCache.set(file, (await readFile(file, 'utf8')).split(/\r?\n/u));
    }
  }
}

let packagesPromise;

/** Enumerate and cache every production package's source files for all rules. */
async function loadPackages() {
  packagesPromise ??= (async () => {
    const packages = await listPackages();
    await primeSourceCache(packages);
    return packages;
  })();
  return packagesPromise;
}

function assertNoOffenders(label, offenders) {
  assert.deepEqual(offenders, [], `${label}\n${offenders.join('\n')}`);
}

const IMPORT_SPECIFIER = /(?:from\s+|import\s*\(\s*)['"]([^'"]+)['"]/u;

test('production source does not couple to the shell package or generated transport internals', async (t) => {
  const packages = await loadPackages();
  const offenders = [];
  for (const { name, files } of packages) {
    for (const file of files) {
      for (const [index, line] of (readFileLinesCache.get(file) ?? []).entries()) {
        const match = IMPORT_SPECIFIER.exec(line);
        if (match === null) continue;
        const specifier = match[1];
        if (specifier === '@sdkwork/enterprise-admin-pc-shell' || specifier.startsWith('@sdkwork/enterprise-admin-pc-shell/')) {
          offenders.push(`${relativeToApp(file)}:${index + 1}: imports ${specifier} (package ${name})`);
        }
        if (specifier.includes('/generated/') || specifier.startsWith('./generated/') || specifier.startsWith('../generated/')) {
          offenders.push(`${relativeToApp(file)}:${index + 1}: imports generated internals ${specifier} (package ${name})`);
        }
      }
    }
    t.diagnostic(`${name}: ${files.length} production file(s) checked`);
  }
  assertNoOffenders('production source must not import @sdkwork/enterprise-admin-pc-shell or generated transport internals', offenders);
});

test('production source does not construct raw HTTP clients or manual Authorization headers', async (t) => {
  const packages = await loadPackages();
  const rawHttp = [
    ['raw fetch(', /\bfetch\s*\(/u],
    ['axios', /\baxios\b/u],
    ['XMLHttpRequest', /\bXMLHttpRequest\b/u],
    // Match header construction only, not English UI copy such as
    // "Authorization mode" or an "Authorization" column title in a catalog.
    [
      'manual Authorization header',
      /headers\s*\.\s*(?:set|append)\s*\(\s*["']Authorization["']|\[\s*["']Authorization["']\s*\]|["']Authorization["']\s*:|\bAuthorization\s*:\s*(?:["'`]|Bearer\b|\$\{|[A-Za-z_$])|\bBearer\s+/u,
    ],
  ];
  for (const [label, matcher] of rawHttp) {
    const offenders = [];
    for (const { name, files } of packages) {
      offenders.push(...scan(files, matcher).map((offender) => `${label} — package ${name} — ${offender}`));
    }
    t.diagnostic(`${label}: ${offenders.length} offender(s)`);
    assertNoOffenders(`production source must not use ${label}; consume generated SDKs through injected ports`, offenders);
  }
});

test('production source does not hide types behind explicit any', async (t) => {
  const packages = await loadPackages();
  const offenders = [];
  for (const { name, files } of packages) {
    const packageOffenders = scan(files, /:\s*any\b|\bas\s+any\b|<any>/u);
    offenders.push(...packageOffenders.map((offender) => `package ${name} — ${offender}`));
  }
  t.diagnostic(`explicit any: ${offenders.length} offender(s)`);
  assertNoOffenders('production source must not declare `: any` / `as any`; use typed contracts', offenders);
});

test('business records are never persisted in web storage', async (t) => {
  const packages = await loadPackages();
  const offenders = [];
  for (const { name, files } of packages) {
    for (const file of files) {
      const relative = relativeToApp(file);
      if (PERMITTED_DEVICE_PREFERENCE_STORAGE.has(relative)) continue;
      const storageLines = scan([file], /\blocalStorage\b|\bsessionStorage\b|\bindexedDB\b/u);
      offenders.push(...storageLines.map((offender) => `package ${name} — ${offender}`));
    }
    t.diagnostic(`${name}: storage usage outside the permitted locale/theme bridge checked`);
  }
  assertNoOffenders(
    'web storage is permitted only for the device-presentation locale/theme bridge; business records must come from the owning SDK',
    offenders,
  );
});
