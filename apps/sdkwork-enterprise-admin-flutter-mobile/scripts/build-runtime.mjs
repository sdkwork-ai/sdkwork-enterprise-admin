import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

const appRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const deploymentProfile = process.env.SDKWORK_DEPLOYMENT_PROFILE ?? 'standalone';
const environment = process.env.SDKWORK_ENVIRONMENT ?? 'development';
const profileId = `${deploymentProfile}.${environment}`;
const check = process.argv.includes('--check');
// `--env-profile` points at a generated online-dev overlay (for example
// `.sdkwork/tmp/online-dev/flutter/sdkwork.cloud.production.json`). The
// committed `env/sdkwork.<profile>.json` stays the default and is never edited
// per session.
const envProfileIndex = process.argv.indexOf('--env-profile');
const envProfile = envProfileIndex >= 0
  ? String(process.argv[envProfileIndex + 1] ?? '').trim()
  : '';
if (envProfileIndex >= 0 && !envProfile) {
  throw new Error('--env-profile requires a JSON profile path.');
}
const uploadOutput = path.join(
  appRoot,
  'packages/sdkwork_enterprise_admin_flutter_mobile_core/lib/generated/upload_declaration.dart',
);

function readJson(file) {
  return JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\uFEFF/u, ''));
}

function assertFields(value, allowed, label) {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error(`${label} must be an object.`);
  }
  for (const key of Object.keys(value)) {
    if (!allowed.includes(key)) throw new Error(`${label} contains unknown field ${key}.`);
  }
}

function buildUploadDeclaration() {
  const manifest = readJson(path.join(appRoot, 'agent.app.config.json'));
  const upload = readJson(path.join(appRoot, 'specs/upload.declaration.json'));
  assertFields(upload, ['schemaVersion', 'appId', 'declarations'], 'upload declaration');
  const appId = manifest.backend?.appId;
  if (typeof appId !== 'string' || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/u.test(appId)) {
    throw new Error('The Flutter application manifest must declare backend.appId.');
  }
  if (upload.schemaVersion !== 1 || upload.appId !== appId) {
    throw new Error('The Drive upload declaration does not match the Flutter application identity.');
  }
  if (!Array.isArray(upload.declarations) || upload.declarations.length !== 1) {
    throw new Error('The Flutter application must declare exactly one attachment upload purpose.');
  }
  const declaration = upload.declarations[0];
  assertFields(
    declaration,
    [
      'appResourceType',
      'appResourceIdKind',
      'scene',
      'source',
      'uploadProfileCode',
      'retention',
      'purpose',
    ],
    'upload declaration entry',
  );
  if (declaration.appResourceIdKind !== 'application' ||
      declaration.uploadProfileCode !== 'attachment' ||
      declaration.retention !== 'long_term' ||
      typeof declaration.purpose !== 'string' ||
      declaration.purpose.trim().isEmpty) {
    throw new Error('The Flutter attachment upload declaration is invalid.');
  }
  const patterns = {
    appResourceType: /^[a-z0-9]+(?:\.[a-z0-9]+)+$/u,
    scene: /^[a-z0-9]+(?:-[a-z0-9]+)*$/u,
    source: /^[a-z0-9]+(?:-[a-z0-9]+)*$/u,
  };
  for (const [field, pattern] of Object.entries(patterns)) {
    if (typeof declaration[field] !== 'string' || !pattern.test(declaration[field])) {
      throw new Error(`The Flutter upload declaration ${field} is invalid.`);
    }
  }
  if (declaration.scene === 'im') {
    throw new Error('The im upload scene is reserved by Drive.');
  }
  return `final class EnterpriseAdminUploadDeclaration {
  const EnterpriseAdminUploadDeclaration({
    required this.appResourceType,
    required this.appResourceId,
    required this.scene,
    required this.source,
    required this.uploadProfileCode,
  });

  final String appResourceType;
  final String appResourceId;
  final String scene;
  final String source;
  final String uploadProfileCode;

  static const EnterpriseAdminUploadDeclaration attachment =
      EnterpriseAdminUploadDeclaration(
        appResourceType: ${JSON.stringify(declaration.appResourceType)},
        appResourceId: ${JSON.stringify(appId)},
        scene: ${JSON.stringify(declaration.scene)},
        source: ${JSON.stringify(declaration.source)},
        uploadProfileCode: ${JSON.stringify(declaration.uploadProfileCode)},
      );
}
`;
}

const args = [
  path.resolve(appRoot, '../../../sdkwork-specs/tools/generate-app-env-config.mjs'),
  '--root', appRoot,
  '--profile', profileId,
  '--format', 'dart',
  '--output', 'lib/generated/env_config.dart',
];
if (envProfile) {
  args.push('--input', path.resolve(appRoot, envProfile));
}
if (check) args.push('--check');
const result = spawnSync(process.execPath, args, {
  cwd: appRoot,
  env: process.env,
  stdio: 'inherit',
  shell: false,
  windowsHide: true,
});
if (result.error) throw result.error;
if ((result.status ?? 1) !== 0) process.exit(result.status ?? 1);

const uploadSource = buildUploadDeclaration();
if (check) {
  if (!fs.existsSync(uploadOutput) || fs.readFileSync(uploadOutput, 'utf8') !== uploadSource) {
    throw new Error('Generated Flutter upload declaration is missing or stale; run env:generate.');
  }
} else {
  fs.mkdirSync(path.dirname(uploadOutput), { recursive: true });
  fs.writeFileSync(uploadOutput, uploadSource);
  console.log(`Upload declaration generated: ${path.relative(appRoot, uploadOutput)}`);
}
