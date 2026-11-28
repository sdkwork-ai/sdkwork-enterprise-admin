import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

const repositoryRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const appRoot = path.join(repositoryRoot, 'apps/sdkwork-enterprise-admin-flutter-mobile');
const excludedDirectories = new Set(['.dart_tool', 'build', 'dist', 'generated', 'node_modules']);
const excludedFiles = new Set([
  path.join(appRoot, 'lib/bootstrap/sdkwork_tls_trust.dart'),
  path.join(appRoot, 'test/bootstrap/sdkwork_tls_trust_test.dart'),
]);

function collectDartFiles(directory) {
  return fs.readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    if (excludedDirectories.has(entry.name)) return [];
    const filePath = path.join(directory, entry.name);
    if (entry.isDirectory()) return collectDartFiles(filePath);
    return entry.isFile() && entry.name.endsWith('.dart') && !excludedFiles.has(filePath)
      ? [filePath]
      : [];
  });
}

const files = collectDartFiles(appRoot);
if (files.length === 0) {
  throw new Error('No authored Flutter Dart files were found.');
}
const result = spawnSync('dart', ['format', ...files], {
  cwd: appRoot,
  shell: process.platform === 'win32',
  stdio: 'inherit',
});
if (result.error) throw result.error;
process.exitCode = result.status ?? 1;
