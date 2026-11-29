import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

/**
 * Localization gate for the PC console.

 * 1. Locale parity — every `src/i18n/zh-CN` fragment has an `src/i18n/en-US`
 *    counterpart (and vice versa) that exports the same catalogs with the same
 *    nested key set and the same `{placeholder}` names.
 * 2. Hard-coded Chinese gate — production `src/**` files outside `src/i18n/**`
 *    must not embed Han characters. The current legacy debt is frozen in
 *    `LEGACY_HARD_CODED_CHINESE` as an explicit TODO baseline: a NEW offender
 *    fails the gate, and fixing or growing a baseline entry also fails until
 *    the baseline (and the QA report) is updated.
 *
 * The surface-level `tests/i18n.test.mjs` only validates fragments it can pair;
 * this suite additionally reports and gates every admin package individually
 * (the packages added for the page → SDK matrix work).
 */

const testDirectory = path.dirname(fileURLToPath(import.meta.url));
// tests -> packages/sdkwork-enterprise-admin-pc-shell -> packages -> app root
const appRoot = path.resolve(testDirectory, '../../..');
const packagesRoot = path.join(appRoot, 'packages');
const LOCALES = ['zh-CN', 'en-US'];
const SOURCE_FILE = /\.(?:ts|tsx)$/u;
const SKIP_DIRECTORIES = new Set(['node_modules', 'dist', 'generated', 'coverage', '.turbo']);
const CJK = /[\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff]/u;

/**
 * Known legacy hard-coded Chinese outside i18n catalogs, with the number of
 * source lines that currently contain Han characters.
 *
 * Each entry is a TODO(localization): user-facing copy belongs in the
 * `zh-CN`/`en-US` catalogs and service code should surface typed error codes
 * that the UI localizes (it already maps `code` through
 * `src/services/consoleErrors.ts`; these `.message` strings are diagnostics
 * only). The gate below fails on any new or grown occurrence and on any stale
 * entry so the debt stays visible.
 */
const LEGACY_HARD_CODED_CHINESE = new Map([
  // TODO(localization): admin service-layer diagnostics are Chinese-only.
  ['packages/sdkwork-enterprise-admin-pc-admin-agents/src/services/enterpriseAdminAgentsService.ts', 19],
  ['packages/sdkwork-enterprise-admin-pc-admin-iam/src/services/enterpriseAdminIamConsolePort.ts', 2],
  ['packages/sdkwork-enterprise-admin-pc-admin-iam/src/services/enterpriseAdminIamService.ts', 134],
  ['packages/sdkwork-enterprise-admin-pc-admin-iam/src/services/enterpriseAdminOrganizationService.ts', 10],
  ['packages/sdkwork-enterprise-admin-pc-admin-settings/src/services/enterpriseAdminSettingsService.ts', 11],
  // TODO(localization): canonical navigation labels and shell fallback values
  // duplicate the zh-CN catalogs instead of residing only there.
  ['packages/sdkwork-enterprise-admin-pc-core/src/navigation.ts', 62],
  ['packages/sdkwork-enterprise-admin-pc-shell/src/appearance.ts', 6],
  ['packages/sdkwork-enterprise-admin-pc-shell/src/data/collectionDefinitions.ts', 29],
  ['packages/sdkwork-enterprise-admin-pc-shell/src/data/settingsDefinitions.ts', 34],
  ['packages/sdkwork-enterprise-admin-pc-shell/src/EnterpriseAdminShell.tsx', 1],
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

async function collectFiles(directory) {
  if (!(await existingDirectory(directory))) return [];
  const files = [];
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    if (SKIP_DIRECTORIES.has(entry.name)) continue;
    const target = path.join(directory, entry.name);
    if (entry.isDirectory()) files.push(...await collectFiles(target));
    else if (entry.isFile() && SOURCE_FILE.test(entry.name)) files.push(target);
  }
  return files;
}

function relativeToApp(file) {
  return path.relative(appRoot, file).split(path.sep).join('/');
}

/** Every production package (`packages/<name>/src`) plus the app composition root. */
async function listSourceUnits() {
  const units = [];
  for (const entry of (await readdir(packagesRoot, { withFileTypes: true })).sort((left, right) => left.name.localeCompare(right.name))) {
    if (!entry.isDirectory()) continue;
    const packageRoot = path.join(packagesRoot, entry.name);
    const srcRoot = path.join(packageRoot, 'src');
    if (!(await existingDirectory(srcRoot))) continue;
    units.push({ kind: 'package', name: entry.name, srcRoot });
  }
  units.push({ kind: 'app', name: '(app)', srcRoot: path.join(appRoot, 'src') });
  return units;
}

/** Locale fragment files keyed by their path relative to the locale directory. */
async function localeFragments(unit) {
  const fragments = new Map(LOCALES.map((locale) => [locale, new Map()]));
  for (const locale of LOCALES) {
    const localeRoot = path.join(unit.srcRoot, 'i18n', locale);
    for (const file of await collectFiles(localeRoot)) {
      fragments.get(locale).set(path.relative(localeRoot, file).split(path.sep).join('/'), file);
    }
  }
  return fragments;
}

function placeholders(value) {
  return [...value.matchAll(/\{([^{}]+)\}/gu)].map((match) => match[1]).sort();
}

function assertMatchingMessages(actual, expected, location) {
  if (typeof expected !== 'object' || expected === null || Array.isArray(expected)) {
    assert.equal(typeof actual, typeof expected, `${location}: value type`);
    if (typeof expected === 'string') {
      assert.deepEqual(placeholders(actual), placeholders(expected), `${location}: {placeholder} names`);
    }
    return;
  }
  assert.notEqual(actual, null, `${location}: en-US catalog must exist`);
  assert.equal(typeof actual, 'object', `${location}: en-US catalog must be an object`);
  assert.deepEqual(Object.keys(actual).sort(), Object.keys(expected).sort(), `${location}: keys`);
  for (const [key, value] of Object.entries(expected)) {
    assertMatchingMessages(actual[key], value, `${location}.${key}`);
  }
}

function withoutLocale(catalog) {
  const { locale: _locale, ...messages } = catalog;
  return messages;
}

test('every admin package and the app bundle is scanned for locale parity', async (t) => {
  const units = await listSourceUnits();
  assert.ok(units.length >= 13, `expected at least 13 production packages, found ${units.length}`);
  t.diagnostic(`units: ${units.map((unit) => unit.name).join(', ')}`);
});

test('zh-CN and en-US catalogs have identical keys and placeholders', async (t) => {
  for (const unit of await listSourceUnits()) {
    await t.test(unit.name, async (subtest) => {
      const fragments = await localeFragments(unit);
      const zhFragments = fragments.get('zh-CN');
      const enFragments = fragments.get('en-US');
      subtest.diagnostic(`zh-CN fragments: ${zhFragments.size}, en-US fragments: ${enFragments.size}`);

      assert.deepEqual(
        [...enFragments.keys()].sort(),
        [...zhFragments.keys()].sort(),
        `${unit.name}: every locale fragment must exist in both zh-CN and en-US`,
      );

      let catalogCount = 0;
      for (const [relative, zhFile] of zhFragments) {
        const enFile = enFragments.get(relative);
        const zhModule = await import(pathToFileURL(zhFile).href);
        const enModule = await import(pathToFileURL(enFile).href);
        const catalogName = (name) => name.replace(/(?:ZhCn|EnUs)$/u, '');
        const zhCatalogs = new Map(Object.entries(zhModule).map(([name, value]) => [catalogName(name), value]));
        const enCatalogs = new Map(Object.entries(enModule).map(([name, value]) => [catalogName(name), value]));

        assert.ok(zhCatalogs.size > 0, `${unit.name}/${relative}: must export at least one catalog`);
        assert.deepEqual(
          [...enCatalogs.keys()].sort(),
          [...zhCatalogs.keys()].sort(),
          `${unit.name}/${relative}: exported catalog names`,
        );
        for (const [name, zhCatalog] of zhCatalogs) {
          catalogCount += 1;
          assertMatchingMessages(withoutLocale(enCatalogs.get(name)), withoutLocale(zhCatalog), `${unit.name}/${relative}:${name}`);
        }
      }
      subtest.diagnostic(`catalogs checked: ${catalogCount}`);
    });
  }
});

test('production source outside i18n catalogs contains no hard-coded Chinese beyond the documented legacy baseline', async (t) => {
  const actual = new Map();
  const checked = [];
  for (const unit of await listSourceUnits()) {
    const files = (await collectFiles(unit.srcRoot)).filter((file) => !relativeToApp(file).includes('/i18n/'));
    checked.push(`${unit.name} (${files.length} file(s))`);
    for (const file of files) {
      const lines = (await readFile(file, 'utf8')).split(/\r?\n/u);
      const offendingLines = lines.reduce((count, line) => (CJK.test(line) ? count + 1 : count), 0);
      if (offendingLines > 0) actual.set(relativeToApp(file), offendingLines);
    }
  }
  t.diagnostic(`scanned non-i18n production source: ${checked.join(', ')}`);

  const newOffenders = [...actual.keys()].filter((file) => !LEGACY_HARD_CODED_CHINESE.has(file));
  assert.deepEqual(
    newOffenders,
    [],
    `new hard-coded Chinese in production source (move the copy into the zh-CN/en-US catalogs): ${newOffenders.join(', ')}`,
  );

  for (const [file, expectedLines] of LEGACY_HARD_CODED_CHINESE) {
    assert.equal(
      actual.get(file),
      expectedLines,
      `${file}: localized-debt baseline expects ${expectedLines} CJK line(s), found ${actual.get(file) ?? 0}. `
        + 'Update LEGACY_HARD_CODED_CHINESE and the QA report together when this debt changes.',
    );
  }
});

test.todo('remove the hard-coded Chinese service diagnostics from admin-agents, admin-iam and admin-settings');
test.todo('move the core navigation labels and shell fallback values out of non-i18n modules into the catalogs');
