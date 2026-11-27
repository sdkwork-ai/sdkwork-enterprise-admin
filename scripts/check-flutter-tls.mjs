import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

const repositoryRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const specsRoot = path.resolve(repositoryRoot, '../sdkwork-specs');
const appRoot = path.join(repositoryRoot, 'apps/sdkwork-enterprise-admin-flutter-mobile');
const vendoredFiles = [
  ['lib/bootstrap/sdkwork_tls_trust.dart', 'sdkwork_tls_trust.dart'],
  ['test/bootstrap/sdkwork_tls_trust_test.dart', 'sdkwork_tls_trust_test.dart'],
];

function digest(value) {
  return crypto.createHash('sha256').update(value).digest('hex');
}

export function validateFlutterTlsTrust() {
  const problems = [];
  for (const [relativePath, templateName] of vendoredFiles) {
    const filePath = path.join(appRoot, relativePath);
    const templatePath = path.join(specsRoot, 'templates/flutter', templateName);
    if (!fs.existsSync(filePath)) {
      problems.push(`${relativePath}: missing-vendored-file`);
      continue;
    }
    if (digest(fs.readFileSync(filePath)) !== digest(fs.readFileSync(templatePath))) {
      problems.push(`${relativePath}: stale-vendored-file`);
    }
  }

  const mainPath = path.join(appRoot, 'lib/main.dart');
  const main = fs.readFileSync(mainPath, 'utf8');
  const installAt = main.search(/SdkworkTlsTrust\.install(?:ForApp|FromEnvironment)?\s*\(/u);
  if (!main.includes('bootstrap/sdkwork_tls_trust.dart')) {
    problems.push('lib/main.dart: missing-trust-import');
  }
  if (installAt < 0) {
    problems.push('lib/main.dart: missing-install-call');
  } else {
    for (const anchor of ['runApp(', 'WidgetsFlutterBinding.ensureInitialized(']) {
      const anchorAt = main.indexOf(anchor);
      if (anchorAt >= 0 && anchorAt < installAt) {
        problems.push(`lib/main.dart: trust-installed-after-startup (${anchor})`);
      }
    }
  }

  const allowed = new Set(vendoredFiles.map(([relativePath]) => path.resolve(appRoot, relativePath)));
  const pending = [path.join(appRoot, 'lib')];
  while (pending.length > 0) {
    const directory = pending.pop();
    for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
      const filePath = path.join(directory, entry.name);
      if (entry.isDirectory()) {
        pending.push(filePath);
      } else if (entry.name.endsWith('.dart') && !allowed.has(filePath)
        && /badCertificateCallback\s*=|HttpOverrides\.global\s*=/u.test(fs.readFileSync(filePath, 'utf8'))) {
        problems.push(`${path.relative(appRoot, filePath)}: certificate-override-outside-template`);
      }
    }
  }
  return problems;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const problems = validateFlutterTlsTrust();
  for (const problem of problems) console.error(`FAIL ${problem}`);
  console.log(problems.length === 0
    ? 'Flutter TLS trust passed for apps/sdkwork-enterprise-admin-flutter-mobile.'
    : `Flutter TLS trust failed: ${problems.length} problem(s).`);
  process.exitCode = problems.length === 0 ? 0 : 1;
}
