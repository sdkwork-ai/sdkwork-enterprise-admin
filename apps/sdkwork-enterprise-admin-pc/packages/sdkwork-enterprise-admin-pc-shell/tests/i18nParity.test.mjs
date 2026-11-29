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
 *    must not embed Han characters. User-facing copy belongs in the
 *    `zh-CN`/`en-US` catalogs; service-layer failures surface stable typed
 *    codes that the UI localizes (see `src/services/consoleErrors.ts`), and
 *    their `.message` payloads are locale-neutral English diagnostics only.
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
 * Narrow, documented exceptions to the locale-neutral production source rule.
 *
 * Maps an app-relative source path to the exact Han-bearing source lines that
 * are legitimate there. There are no entries today: every user-facing string
 * lives in the `zh-CN`/`en-US` catalogs, and service diagnostics are English.
 *
 * Do NOT reintroduce a count-based debt baseline. If a future platform
 * constraint genuinely forces a literal into non-i18n source (for example a
 * language self-name), add the single line here with a TODO explaining why it
 * cannot move into a catalog. A grown or stale entry fails the gate.
 */
const HARD_CODED_CHINESE_ALLOWLIST = new Map();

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

test('production source outside i18n catalogs contains no hard-coded Chinese', async (t) => {
  const offenders = new Map();
  const checked = [];
  for (const unit of await listSourceUnits()) {
    const files = (await collectFiles(unit.srcRoot)).filter((file) => !relativeToApp(file).includes('/i18n/'));
    checked.push(`${unit.name} (${files.length} file(s))`);
    for (const file of files) {
      const relative = relativeToApp(file);
      const lines = (await readFile(file, 'utf8')).split(/\r?\n/u);
      const offendingLines = lines.filter((line) => CJK.test(line)).map((line) => line.trim());
      if (offendingLines.length > 0) offenders.set(relative, offendingLines);
    }
  }
  t.diagnostic(`scanned non-i18n production source: ${checked.join(', ')}`);

  const unexpected = [];
  for (const [file, offendingLines] of offenders) {
    const allowed = HARD_CODED_CHINESE_ALLOWLIST.get(file) ?? [];
    const unexpectedLines = offendingLines.filter((line) => !allowed.includes(line));
    if (unexpectedLines.length > 0) unexpected.push({ file, lines: unexpectedLines });
  }
  assert.deepEqual(
    unexpected,
    [],
    'hard-coded Chinese in non-i18n production source (move the copy into the zh-CN/en-US catalogs '
      + 'or add a narrowly scoped, documented allowlist entry): '
      + unexpected.map((entry) => `${entry.file} :: ${entry.lines.join(' | ')}`).join(' ;; '),
  );

  for (const [file, allowedLines] of HARD_CODED_CHINESE_ALLOWLIST) {
    assert.ok(
      offenders.has(file),
      `${file}: allowlist entry is stale because the file no longer contains hard-coded Chinese; remove the entry.`,
    );
    const actualLines = offenders.get(file);
    for (const allowedLine of allowedLines) {
      assert.ok(
        actualLines.includes(allowedLine),
        `${file}: allowlist line is stale and must be removed: ${allowedLine}`,
      );
    }
  }
});
