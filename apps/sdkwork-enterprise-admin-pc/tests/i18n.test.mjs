import test from 'node:test';
import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const appRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

async function collectFiles(directory) {
  const result = [];
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const target = path.join(directory, entry.name);
    if (entry.isDirectory()) result.push(...await collectFiles(target));
    else if (entry.isFile() && /\.tsx?$/.test(entry.name)) result.push(target);
  }
  return result;
}

function placeholders(value) {
  return [...value.matchAll(/\{([^{}]+)\}/g)].map((match) => match[1]).sort();
}

function assertMatchingMessages(actual, expected, location) {
  if (typeof expected !== 'object' || expected === null || Array.isArray(expected)) {
    assert.equal(typeof actual, typeof expected, `${location} type`);
    if (typeof expected === 'string') assert.deepEqual(placeholders(actual), placeholders(expected), `${location} placeholders`);
    return;
  }
  assert.deepEqual(Object.keys(actual).sort(), Object.keys(expected).sort(), `${location} keys`);
  for (const [key, value] of Object.entries(expected)) assertMatchingMessages(actual[key], value, `${location}.${key}`);
}

test('all authored locale fragments have matching keys and placeholders', async () => {
  const files = [...await collectFiles(path.join(appRoot, 'packages')), ...await collectFiles(path.join(appRoot, 'src', 'i18n'))];
  const zhFiles = files.filter((file) => file.includes(`${path.sep}zh-CN${path.sep}`));
  assert.ok(zhFiles.length > 0);
  for (const zhFile of zhFiles) {
    const enFile = zhFile.replace(`${path.sep}zh-CN${path.sep}`, `${path.sep}en-US${path.sep}`);
    assert.ok(files.includes(enFile), `Missing English fragment for ${path.relative(appRoot, zhFile)}`);
    const zh = await import(pathToFileURL(zhFile));
    const en = await import(pathToFileURL(enFile));
    const catalogName = (name) => name.replace(/(?:ZhCn|EnUs)$/, '');
    const zhCatalogs = new Map(Object.entries(zh).map(([name, value]) => [catalogName(name), value]));
    const enCatalogs = new Map(Object.entries(en).map(([name, value]) => [catalogName(name), value]));
    assert.deepEqual([...enCatalogs.keys()].sort(), [...zhCatalogs.keys()].sort(), `${path.relative(appRoot, zhFile)} exports`);
    for (const [name, value] of zhCatalogs) {
      const { locale: zhLocale, ...zhMessages } = value;
      const { locale: enLocale, ...enMessages } = enCatalogs.get(name);
      if ('locale' in value) assert.equal(zhLocale, 'zh-CN', `${path.relative(appRoot, zhFile)}:${name} locale`);
      if ('locale' in enCatalogs.get(name)) assert.equal(enLocale, 'en-US', `${path.relative(appRoot, zhFile)}:${name} locale`);
      assertMatchingMessages(enMessages, zhMessages, `${path.relative(appRoot, zhFile)}:${name}`);
    }
  }
});

test('browser locale detection is centralized in the core locale store', async () => {
  const files = [...await collectFiles(path.join(appRoot, 'packages')), ...await collectFiles(path.join(appRoot, 'src'))];
  for (const file of files) {
    if (file.endsWith(`${path.sep}locale.ts`)) continue;
    const source = await readFile(file, 'utf8');
    assert.doesNotMatch(source, /navigator\s*\.\s*language/, path.relative(appRoot, file));
    assert.doesNotMatch(source, /['"]Accept-Language['"]\s*:/, path.relative(appRoot, file));
  }
});
