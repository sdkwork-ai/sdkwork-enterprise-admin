import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
// Canonical TLS layer is byte-identical across applications by spec
// (`check-flutter-tls`); its header comment is framework-owned, not display copy.
const CANONICAL_TLS_FILE = 'apps/sdkwork-enterprise-admin-flutter-mobile/lib/bootstrap/sdkwork_tls_trust.dart';
const SCAN_EXTENSIONS = new Set(['.ts', '.tsx', '.js', '.jsx', '.dart', '.json', '.html']);
const SKIP_SEGMENTS = new Set(['node_modules', 'dist', 'build', '.dart_tool', 'tests', 'test']);

function* walk(dir) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.isDirectory() && (SKIP_SEGMENTS.has(entry.name) || entry.name.startsWith('.'))) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) yield* walk(full);
    else if (entry.isFile()) yield full;
  }
}

function isDisplaySource(relative) {
  const normalized = relative.split(path.sep).join('/');
  if (normalized === CANONICAL_TLS_FILE) return false;
  if (normalized.includes('/src/runtime/')) return false; // generated mini-program bundle
  if (normalized.includes('/l10n/generated/')) return false; // generated localizations
  if (normalized.includes('/src/') || normalized.includes('/lib/')) return true;
  if (normalized.endsWith('/index.html') || normalized.endsWith('/vite.config.ts')) return true;
  return false;
}

const BRAND_LITERAL = /\bSDKWork\b/u;
const STANDALONE_BRAND_LITERAL = /(?<![A-Z0-9_])SDKWORK(?![A-Z0-9_])/u;

test('production display sources carry no hard-coded SDKWork brand literal', () => {
  const failures = [];
  for (const file of walk(path.join(root, 'apps'))) {
    if (!SCAN_EXTENSIONS.has(path.extname(file))) continue;
    const relative = path.relative(root, file);
    if (!isDisplaySource(relative)) continue;
    const lines = readFileSync(file, 'utf8').split(/\r?\n/u);
    lines.forEach((line, index) => {
      if (BRAND_LITERAL.test(line) || STANDALONE_BRAND_LITERAL.test(line)) {
        failures.push(`${relative.split(path.sep).join('/')}:${index + 1}: ${line.trim()}`);
      }
    });
  }
  assert.deepEqual(failures, [], 'display copy must resolve the OEM brand or use the generic product name');
});

test('application manifests and component contracts use generic display names', () => {
  const failures = [];
  const checkFields = (relative, fields) => {
    for (const [field, value] of fields) {
      if (typeof value === 'string' && (BRAND_LITERAL.test(value) || STANDALONE_BRAND_LITERAL.test(value))) {
        failures.push(`${relative}: ${field} = ${value}`);
      }
    }
  };

  for (const file of walk(root)) {
    const relative = path.relative(root, file).split(path.sep).join('/');
    if (relative.startsWith('apps/') && relative.endsWith('agent.app.config.json')) {
      const manifest = JSON.parse(readFileSync(file, 'utf8'));
      checkFields(relative, [
        ['app.name', manifest.app?.name],
        ['app.displayName', manifest.app?.displayName],
        ['app.description', manifest.app?.description],
        ['app.vendor', manifest.app?.vendor],
        ...((manifest.release?.notes ?? []).flatMap((note, i) => [
          [`release.notes[${i}].title`, note.title],
          [`release.notes[${i}].summary`, note.summary],
          [`release.notes[${i}].content`, note.content],
        ])),
      ]);
    }
    if (relative.endsWith('specs/component.spec.json') && existsSync(file)) {
      const spec = JSON.parse(readFileSync(file, 'utf8'));
      checkFields(relative, [['displayName', spec.displayName]]);
    }
  }
  assert.deepEqual(failures, [], 'manifest/contract display names must be brand-neutral (OEM_BRANDING_SPEC.md section 6)');
});
