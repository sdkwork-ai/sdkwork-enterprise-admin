import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { validateDeploy } from '../../sdkwork-specs/tools/deploy/validate.mjs';
import { resolveDefaultBuildDeploymentProfile } from '../scripts/sdkwork-command.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const APP_CODE = 'enterprise-admin';
const EXPECTED_ARCHITECTURES = ['pc', 'h5', 'mini-program', 'flutter'];
const EXPECTED_COMPONENTS = ['iam', 'appbase', 'drive'];
const ENVIRONMENTS = ['development', 'test', 'staging', 'demo', 'production'];
const DEPLOYMENT_PROFILES = ['standalone', 'cloud'];
const PROFILES = DEPLOYMENT_PROFILES.flatMap((deploymentProfile) =>
  ENVIRONMENTS.map((environment) => `${deploymentProfile}.${environment}`),
);
const ARCHITECTURES = [
  {
    id: 'pc',
    root: 'apps/sdkwork-enterprise-admin-pc',
    packageName: 'sdkwork-enterprise-admin-pc',
    entrypoint: 'src/main.tsx',
    runtimeDirectory: 'config/browser',
    runtimeFile: (profile) => `runtime-env.${profile}.json`,
    browser: true,
  },
  {
    id: 'h5',
    root: 'apps/sdkwork-enterprise-admin-h5',
    packageName: 'sdkwork-enterprise-admin-h5',
    entrypoint: 'src/main.tsx',
    runtimeDirectory: 'config/browser',
    runtimeFile: (profile) => `runtime-env.${profile}.json`,
    browser: true,
  },
  {
    id: 'mini-program',
    root: 'apps/sdkwork-enterprise-admin-mini-program',
    packageName: 'sdkwork-enterprise-admin-mini-program',
    entrypoint: 'src/app.ts',
    runtimeDirectory: 'config/mini-program',
    runtimeFile: (profile) => `runtime-env.${profile}.json`,
    browser: false,
  },
  {
    id: 'flutter',
    root: 'apps/sdkwork-enterprise-admin-flutter-mobile',
    packageName: 'sdkwork-enterprise-admin-flutter-mobile',
    entrypoint: 'lib/main.dart',
    runtimeDirectory: 'env',
    runtimeFile: (profile) => `sdkwork.${profile}.json`,
    browser: false,
  },
];
const TYPESCRIPT_PACKAGES = [
  ['apps/sdkwork-enterprise-admin-pc/packages/sdkwork-enterprise-admin-pc-core', '@sdkwork/enterprise-admin-pc-core', 'pc-react'],
  ['apps/sdkwork-enterprise-admin-pc/packages/sdkwork-enterprise-admin-pc-shell', '@sdkwork/enterprise-admin-pc-shell', 'pc-react'],
  ['apps/sdkwork-enterprise-admin-h5/packages/sdkwork-enterprise-admin-h5-commons', '@sdkwork/enterprise-admin-h5-commons', 'h5-react'],
  ['apps/sdkwork-enterprise-admin-h5/packages/sdkwork-enterprise-admin-h5-core', '@sdkwork/enterprise-admin-h5-core', 'h5-react'],
  ['apps/sdkwork-enterprise-admin-h5/packages/sdkwork-enterprise-admin-h5-drive', '@sdkwork/enterprise-admin-h5-drive', 'h5-react'],
  ['apps/sdkwork-enterprise-admin-h5/packages/sdkwork-enterprise-admin-h5-shell', '@sdkwork/enterprise-admin-h5-shell', 'h5-react'],
  ['apps/sdkwork-enterprise-admin-mini-program/packages/sdkwork-enterprise-admin-mp-commons', '@sdkwork/enterprise-admin-mp-commons', 'mini-program'],
  ['apps/sdkwork-enterprise-admin-mini-program/packages/sdkwork-enterprise-admin-mp-core', '@sdkwork/enterprise-admin-mp-core', 'mini-program'],
  ['apps/sdkwork-enterprise-admin-mini-program/packages/sdkwork-enterprise-admin-mp-drive', '@sdkwork/enterprise-admin-mp-drive', 'mini-program'],
  ['apps/sdkwork-enterprise-admin-mini-program/packages/sdkwork-enterprise-admin-mp-host', '@sdkwork/enterprise-admin-mp-host', 'mini-program'],
  ['apps/sdkwork-enterprise-admin-mini-program/packages/sdkwork-enterprise-admin-mp-shell', '@sdkwork/enterprise-admin-mp-shell', 'mini-program'],
];
const FLUTTER_PACKAGES = [
  'apps/sdkwork-enterprise-admin-flutter-mobile/packages/sdkwork_enterprise_admin_flutter_mobile_commons',
  'apps/sdkwork-enterprise-admin-flutter-mobile/packages/sdkwork_enterprise_admin_flutter_mobile_core',
  'apps/sdkwork-enterprise-admin-flutter-mobile/packages/sdkwork_enterprise_admin_flutter_mobile_drive',
  'apps/sdkwork-enterprise-admin-flutter-mobile/packages/sdkwork_enterprise_admin_flutter_mobile_shell',
];

function readJson(relativePath) {
  return JSON.parse(fs.readFileSync(path.join(ROOT, relativePath), 'utf8').replace(/^\uFEFF/u, ''));
}

function readText(relativePath) {
  return fs.readFileSync(path.join(ROOT, relativePath), 'utf8');
}

function assertExists(relativePath) {
  assert.ok(fs.existsSync(path.join(ROOT, relativePath)), `missing ${relativePath}`);
}

function containsFile(relativeDirectory, suffix) {
  return fs.readdirSync(path.join(ROOT, relativeDirectory), { withFileTypes: true })
    .some((entry) => (
      entry.isDirectory()
        ? containsFile(path.join(relativeDirectory, entry.name), suffix)
        : entry.name.endsWith(suffix)
    ));
}

function listComponentSpecs(relativeDirectory) {
  return fs.readdirSync(path.join(ROOT, relativeDirectory), { withFileTypes: true })
    .flatMap((entry) => {
      if (['.dart_tool', 'build', 'dist', 'generated', 'node_modules'].includes(entry.name)) return [];
      const relativePath = path.posix.join(relativeDirectory, entry.name);
      if (entry.isDirectory()) return listComponentSpecs(relativePath);
      return relativePath.endsWith('/specs/component.spec.json') ? [relativePath] : [];
    });
}

function pubspecName(relativePath) {
  const match = /^name:\s*([a-z0-9_]+)\s*$/mu.exec(readText(relativePath));
  assert.ok(match, `missing Dart package name in ${relativePath}`);
  return match[1];
}

function profileValue(source, key) {
  const match = new RegExp(`^${key}=(.*)$`, 'mu').exec(source);
  return match?.[1]?.trim();
}

test('repository declares all four SDKWork client architectures', () => {
  const manifest = readJson('agent.app.config.json');
  assert.equal(manifest.schemaVersion, 3);
  assert.equal(manifest.kind, 'agent.app');
  assert.equal(manifest.app.key, `sdkwork-${APP_CODE}`);
  assert.equal(manifest.app.appType, 'APP_REACT');
  assert.deepEqual(manifest.metadata.scaffold.architectures, EXPECTED_ARCHITECTURES);
  assert.deepEqual(manifest.metadata.scaffold.components, EXPECTED_COMPONENTS);
  assert.equal(manifest.metadata.deploymentConfig, 'etc/sdkwork.deployment.config.json');
});

test('scaffold provenance stays aligned with the four-architecture manifest', () => {
  const manifest = readJson('agent.app.config.json');
  const scaffold = readJson('.sdkwork/scaffold.json');
  assert.deepEqual(scaffold.application.architectures, EXPECTED_ARCHITECTURES);
  assert.deepEqual(scaffold.application.surfaces, EXPECTED_ARCHITECTURES);
  assert.deepEqual(scaffold.application.architectures, manifest.metadata.scaffold.architectures);
  assert.deepEqual(scaffold.application.components, EXPECTED_COMPONENTS);
});

test('every architecture root is a registered workspace with local contracts', () => {
  const workspace = readText('pnpm-workspace.yaml');
  assert.match(workspace, /apps\/\*/u);
  assert.match(workspace, /apps\/\*\/packages\/\*/u);
  for (const architecture of ARCHITECTURES) {
    const manifest = readJson(`${architecture.root}/package.json`);
    assert.equal(manifest.name, architecture.packageName);
    assert.equal(manifest.private, true);
    assertExists(`${architecture.root}/AGENTS.md`);
    assertExists(`${architecture.root}/README.md`);
    assertExists(`${architecture.root}/specs/README.md`);
    assertExists(`${architecture.root}/specs/component.spec.json`);
    assertExists(`${architecture.root}/etc/sdkwork.deployment.config.json`);
    assertExists(`${architecture.root}/${architecture.entrypoint}`);
  }
});

test('application roots expose stable lifecycle and verification commands', () => {
  for (const architecture of ARCHITECTURES) {
    const { scripts } = readJson(`${architecture.root}/package.json`);
    for (const script of ['dev', 'build', 'test', 'check', 'verify']) {
      assert.equal(typeof scripts[script], 'string', `${architecture.id} missing ${script}`);
    }
    const buildAlias = /^pnpm (build(?::[\w-]+)*)$/u.exec(scripts.build)?.[1];
    if (buildAlias) {
      assert.equal(typeof scripts[buildAlias], 'string', `${architecture.id} build references missing ${buildAlias}`);
    }
    const staticCheck = architecture.id === 'flutter' ? 'analyze' : 'typecheck';
    assert.equal(typeof scripts[staticCheck], 'string', `${architecture.id} missing ${staticCheck}`);
  }

  const h5 = readJson('apps/sdkwork-enterprise-admin-h5/package.json').scripts;
  assert.equal(h5.dev, 'pnpm dev:standalone');
  assert.equal(h5['dev:browser:standalone'], 'pnpm dev:standalone');
  assert.equal(h5['dev:browser:cloud'], 'pnpm dev:cloud');
  assert.match(h5['dev:standalone'], /--architecture h5/u);
  assert.match(h5['dev:cloud'], /--deployment-profile cloud/u);

  const miniProgram = readJson('apps/sdkwork-enterprise-admin-mini-program/package.json').scripts;
  assert.equal(miniProgram.dev, 'pnpm dev:standalone');
  assert.equal(miniProgram.build, 'pnpm build:mini-program:prod');
  assert.match(miniProgram['build:mini-program:prod'], /--environment production/u);

  const flutter = readJson('apps/sdkwork-enterprise-admin-flutter-mobile/package.json').scripts;
  for (const script of ['i18n:check', 'env:check', 'tls:check']) {
    assert.equal(typeof flutter[script], 'string', `flutter missing ${script}`);
  }
});

test('component contracts resolve canonical specs and manifests from their declared roots', () => {
  const specPaths = ['specs/component.spec.json', ...listComponentSpecs('apps')];
  for (const specPath of specPaths) {
    const spec = readJson(specPath);
    const componentRoot = path.resolve(ROOT, spec.component.root);
    for (const canonical of spec.canonicalSpecs) {
      assert.equal(path.basename(canonical.path), canonical.file, `${specPath} has a mismatched spec filename`);
      assert.ok(
        fs.existsSync(path.resolve(componentRoot, canonical.path)),
        `${specPath} references missing ${canonical.path}`,
      );
    }
    for (const manifest of spec.component.manifests) {
      assert.ok(
        fs.existsSync(path.resolve(componentRoot, manifest)),
        `${specPath} references missing manifest ${manifest}`,
      );
    }
  }
});

test('TypeScript packages expose standard SDKWork contracts and tests', () => {
  for (const [packageRoot, name, architecture] of TYPESCRIPT_PACKAGES) {
    const manifest = readJson(`${packageRoot}/package.json`);
    const spec = readJson(`${packageRoot}/specs/component.spec.json`);
    const appRoot = packageRoot.split('/packages/')[0];
    const appManifest = readJson(`${appRoot}/package.json`);
    assert.equal(manifest.name, name);
    assert.equal(manifest.private, true);
    assert.equal(manifest.type, 'module');
    assert.equal(manifest.sdkwork.architecture, architecture);
    assert.ok(manifest.exports['.']);
    assert.equal(appManifest.dependencies[name], 'workspace:*');
    assertExists(`${packageRoot}/README.md`);
    assert.equal(spec.component.name, name);
    assert.equal(spec.component.root, packageRoot);
    assert.ok(spec.canonicalSpecs.length > 0);
    assert.ok(spec.verification.commands.length > 0);
    assert.ok(fs.readdirSync(path.join(ROOT, packageRoot, 'tests')).some((file) => file.endsWith('.test.mjs')));
  }
});

test('PC and H5 cores publish all required public entrypoints', () => {
  for (const architectureId of ['pc', 'h5']) {
    const architecture = ARCHITECTURES.find((item) => item.id === architectureId);
    const core = readJson(`${architecture.root}/packages/sdkwork-enterprise-admin-${architectureId}-core/package.json`);
    for (const entrypoint of ['.', './sdk', './modules', './host', './session', './composition']) {
      assert.ok(core.exports[entrypoint], `${architectureId} core missing ${entrypoint}`);
    }
  }
});

test('Flutter packages expose authored library and component contracts', () => {
  const appManifest = readText('apps/sdkwork-enterprise-admin-flutter-mobile/pubspec.yaml');
  for (const packageRoot of FLUTTER_PACKAGES) {
    const name = pubspecName(`${packageRoot}/pubspec.yaml`);
    const spec = readJson(`${packageRoot}/specs/component.spec.json`);
    assertExists(`${packageRoot}/README.md`);
    assertExists(`${packageRoot}/lib/${name}.dart`);
    assert.equal(spec.component.name, name);
    assert.equal(spec.component.root, packageRoot);
    assert.ok(spec.canonicalSpecs.length > 0);
    assert.ok(spec.verification.commands.length > 0);
    assert.match(appManifest, new RegExp(`^\\s+${name}:`, 'mu'));
    assert.ok(containsFile(`${packageRoot}/test`, '_test.dart'), `${packageRoot} has no Dart tests`);
  }
});

test('all ten runtime profiles exist for every client root', () => {
  for (const architecture of ARCHITECTURES) {
    for (const profile of PROFILES) {
      const runtime = readJson(`${architecture.root}/${architecture.runtimeDirectory}/${architecture.runtimeFile(profile)}`);
      assert.equal(
        architecture.browser ? runtime.profileId : runtime.SDKWORK_PROFILE_ID,
        profile,
      );
      assert.equal(
        architecture.browser ? runtime.deploymentProfile : runtime.SDKWORK_DEPLOYMENT_PROFILE,
        profile.split('.')[0],
      );
      assert.equal(
        architecture.browser ? runtime.environment : runtime.SDKWORK_ENVIRONMENT,
        profile.split('.')[1],
      );
      if (architecture.browser) {
        assert.equal(runtime.runtimeTarget, 'browser');
        assert.equal(runtime.VITE_SDKWORK_ACCESS_TOKEN, undefined);
        assert.equal(runtime.SDKWORK_ACCESS_TOKEN, undefined);
        const materialized = readText(`${architecture.root}/.env.${profile}`);
        const token = profileValue(materialized, 'SDKWORK_ACCESS_TOKEN');
        assert.equal(token?.split('.').length, 3);
        assert.equal(profileValue(materialized, 'VITE_SDKWORK_ACCESS_TOKEN'), undefined);
      } else {
        assert.equal(runtime.SDKWORK_ACCESS_TOKEN?.split('.').length, 3);
      }
    }
  }
});

test('component selection resolves into all app-level configurations', () => {
  const selection = readJson('specs/components.selected.json');
  assert.deepEqual(selection.architectures, EXPECTED_ARCHITECTURES);
  assert.deepEqual(selection.components.map((component) => component.id), EXPECTED_COMPONENTS);
  for (const architecture of ARCHITECTURES) {
    for (const component of selection.components) {
      const config = readJson(`${architecture.root}/config/components/${component.id}.json`);
      const resolution = component.architectures[architecture.id];
      assert.equal(config.component, component.id);
      assert.equal(config.enabled, true);
      assert.equal(config.runtime.architecture, architecture.id);
      assert.equal(config.runtime.supported, resolution.supported);
      assert.equal(config.runtime.mode, resolution.mode);
      if (resolution.mode === 'linked') {
        assert.equal(config.sdk.package, resolution.packageName);
      }
    }
  }
});

test('all enterprise-admin surfaces require an organization login', () => {
  const selection = readJson('specs/components.selected.json');
  const iamSelection = selection.components.find((component) => component.id === 'iam');
  assert.equal(iamSelection?.config.requiredLoginScope, 'ORGANIZATION');

  for (const architecture of ARCHITECTURES) {
    const iam = readJson(`${architecture.root}/config/components/iam.json`);
    assert.equal(iam.config.requiredLoginScope, 'ORGANIZATION', `${architecture.id}: organization-only IAM configuration`);
  }
});

test('backend settings operations require organization membership in authored and materialized contracts', () => {
  const authoredPath = 'apis/backend-api/enterprise/sdkwork-enterprise-admin-backend-api.openapi.yaml';
  const derivedPath = 'sdks/sdkwork-enterprise-admin-backend-sdk/openapi/sdkwork-enterprise-admin-backend-api.sdkgen.yaml';

  for (const contractPath of [authoredPath, derivedPath]) {
    const contract = readText(contractPath);
    for (const operationId of ['preferences.retrieve', 'preferences.update']) {
      const operationPattern = new RegExp(`operationId:\\s*${operationId.replace('.', '\\.')}[\\s\\S]*?x-sdkwork-required-surface:\\s*organizationMember`);
      assert.match(contract, operationPattern, `${contractPath}: ${operationId} requires organization membership`);
    }
    assert.doesNotMatch(contract, /x-sdkwork-required-surface:\s*enterpriseOperator/u);
  }
});

test('application-owned settings permissions are declared in the IAM module catalog', () => {
  const manifest = readJson('specs/iam.module.manifest.json');
  assert.equal(manifest.moduleId, 'enterprise-settings');
  assert.deepEqual(
    manifest.permissions.catalog.map((permission) => permission.code),
    ['enterprise.settings.read', 'enterprise.settings.update'],
  );
});

test('application permission composition references existing dependency catalogs', () => {
  for (const owner of ['.', 'apps/sdkwork-enterprise-admin-pc']) {
    const component = readJson(`${owner}/specs/component.spec.json`);
    const composition = component.contracts.permissionComposition;
    assert.equal(composition.inheritanceMode, 'module-catalog-with-overrides');
    assert.equal(composition.consumerPolicy.forbidLocalPermissionCatalogForDependencyDomains, true);
    assert.equal(composition.consumerPolicy.allowExplicitOverridesOnly, true);
    assert.ok(composition.moduleCatalogRefs.length > 0);

    for (const catalogRef of composition.moduleCatalogRefs) {
      const manifestPath = path.join(owner, catalogRef.manifestRef);
      const manifest = readJson(path.relative(ROOT, manifestPath));
      assert.equal(manifest.moduleId, catalogRef.moduleId, `${owner}: ${catalogRef.moduleId} catalog identity`);
      assert.equal(catalogRef.inheritPermissions, true, `${owner}: ${catalogRef.moduleId} permission inheritance`);
    }
  }
});

test('Drive uploads stay behind the generated SDK uploader boundary on every surface', () => {
  const adapters = [
    'apps/sdkwork-enterprise-admin-pc/packages/sdkwork-enterprise-admin-pc-shell/src/services/driveUploadService.ts',
    'apps/sdkwork-enterprise-admin-h5/packages/sdkwork-enterprise-admin-h5-core/src/driveUpload.ts',
    'apps/sdkwork-enterprise-admin-mini-program/packages/sdkwork-enterprise-admin-mp-core/src/driveUpload.ts',
    'apps/sdkwork-enterprise-admin-flutter-mobile/packages/sdkwork_enterprise_admin_flutter_mobile_core/lib/src/sdk/drive_attachment_uploader.dart',
  ];
  for (const adapter of adapters) {
    const source = readText(adapter);
    assert.match(source, /uploadAttachment/u, `${adapter} must delegate to Drive Uploader`);
    assert.doesNotMatch(source, /\bfetch\s*\(/u);
    assert.doesNotMatch(source, /Authorization/u);
    assert.doesNotMatch(source, /presign(?:ed)?Url/u);
  }
});

test('browser build commands cover both deployment profiles and five environments', () => {
  const scripts = readJson('package.json').scripts;
  for (const architecture of ['pc', 'h5']) {
    for (const suffix of ['dev', 'test', 'staging', 'demo', 'prod']) {
      assert.equal(typeof scripts[`build:${architecture}:${suffix}`], 'string');
      assert.equal(typeof scripts[`build:${architecture}:${suffix}:cloud`], 'string');
    }
  }
});

test('default production builds select cloud while named lifecycle builds keep both profiles', () => {
  assert.equal(readJson('agent.app.config.json').runtime.defaultDeploymentProfile, 'cloud');
  assert.equal(readJson('apps/sdkwork-enterprise-admin-h5/agent.app.config.json').runtime.defaultDeploymentProfile, 'cloud');
  assert.equal(resolveDefaultBuildDeploymentProfile(), 'cloud');

  const rootScripts = readJson('package.json').scripts;
  assert.equal(rootScripts.build, 'node scripts/sdkwork-command.mjs build --architecture pc --runtime-target browser');
  assert.doesNotMatch(rootScripts.build, /--deployment-profile/u);

  for (const architecture of ['pc', 'h5']) {
    const scripts = readJson(`apps/sdkwork-enterprise-admin-${architecture}/package.json`).scripts;
    assert.equal(scripts.build, 'pnpm build:prod:cloud');
    assert.equal(scripts.preview, 'pnpm exec vite preview --mode cloud.production');
    assert.match(scripts['build:prod:cloud'], /--deployment-profile cloud/u);
    assert.doesNotMatch(scripts['build:prod'], /--deployment-profile cloud/u);
  }

  const h5Scripts = readJson('apps/sdkwork-enterprise-admin-h5/package.json').scripts;
  assert.equal(h5Scripts['build:browser'], 'pnpm build:prod:cloud');
  assert.equal(h5Scripts['build:browser:staging'], 'pnpm build:staging:cloud');
  assert.equal(h5Scripts['build:browser:prod'], 'pnpm build:prod:cloud');
});

test('deployment commands validate both production profiles and keep side effects explicit', () => {
  const scripts = readJson('package.json').scripts;
  for (const phase of ['plan', 'apply', 'rollback', 'validate']) {
    assert.match(scripts[`deploy:${phase}`], /deployctl\.mjs/u);
    assert.match(scripts[`deploy:${phase}:standalone`], /--profile standalone\.production/u);
    assert.match(scripts[`deploy:${phase}:cloud`], /--profile cloud\.production/u);
  }
  for (const phase of ['apply', 'rollback']) {
    assert.doesNotMatch(scripts[`deploy:${phase}`], /--environment/u);
    assert.doesNotMatch(scripts[`deploy:${phase}:cloud`], /--environment/u);
  }

  const defaultPlan = validateDeploy(ROOT);
  assert.equal(defaultPlan.ok, true, defaultPlan.errors.join('\n'));
  assert.equal(defaultPlan.profileId, 'cloud.production');
  for (const profile of ['standalone.production', 'cloud.production']) {
    const plan = validateDeploy(ROOT, profile);
    assert.equal(plan.ok, true, plan.errors.join('\n'));
    assert.equal(plan.deployment.deploymentProfile, profile.split('.')[0]);
    assert.equal(plan.deployment.environment, 'production');
    assert.equal(plan.deployment.deliveryKind, 'static-web');
    assert.equal(plan.deployment.deploymentDriver, 'nginx');
    assert.equal(plan.layout, 'binary-package');
  }
});

test('mini-program and Flutter production build aliases remain explicit', () => {
  const scripts = readJson('package.json').scripts;
  for (const script of [
    'build:mini-program',
    'build:mini-program:staging',
    'build:mini-program:prod',
    'build:flutter-android',
    'build:flutter-android:prod',
    'build:flutter-ios',
    'build:flutter-ios:prod',
  ]) {
    assert.equal(typeof scripts[script], 'string', `missing script ${script}`);
  }
  assert.match(scripts['build:mini-program:prod'], /--environment production/u);
  assert.match(scripts['build:flutter-android:prod'], /--runtime-target flutter-android/u);
  assert.match(scripts['build:flutter-ios:prod'], /--runtime-target flutter-ios/u);
});

test('Flutter TLS bootstrap and generated environment contracts remain explicit', () => {
  const main = readText('apps/sdkwork-enterprise-admin-flutter-mobile/lib/main.dart');
  assert.ok(main.indexOf('SdkworkTlsTrust.installForApp()') < main.indexOf('WidgetsFlutterBinding.ensureInitialized()'));
  assert.ok(main.indexOf('WidgetsFlutterBinding.ensureInitialized()') < main.indexOf('runApp('));
  const runtime = readText('apps/sdkwork-enterprise-admin-flutter-mobile/lib/bootstrap/runtime.dart');
  assert.match(runtime, /AppEnvConfig\.applicationPublicHttpUrl/u);
  assert.match(runtime, /AppEnvConfig\.accessToken/u);
  assert.doesNotMatch(runtime, /String\.fromEnvironment/u);

  const rootScripts = readJson('package.json').scripts;
  assert.equal(rootScripts['format:dart'], 'node scripts/format-dart.mjs');
  const formatter = readText('scripts/format-dart.mjs');
  assert.match(formatter, /lib\/bootstrap\/sdkwork_tls_trust\.dart/u);
  assert.match(formatter, /test\/bootstrap\/sdkwork_tls_trust_test\.dart/u);
  assert.match(formatter, /'generated'/u);
});

test('mini-program restore validates cached sessions before authenticated routing', () => {
  const session = readText('apps/sdkwork-enterprise-admin-mini-program/packages/sdkwork-enterprise-admin-mp-core/src/session/session.ts');
  assert.match(session, /restore\(\): Promise<boolean>/u);
  assert.match(session, /auth\.sessions\.current\.retrieve\(\)/u);
  const app = readText('apps/sdkwork-enterprise-admin-mini-program/src/app.ts');
  assert.match(app, /await runtime\.sessionService\.restore\(\)/u);
  assert.ok(app.indexOf('await runtime.sessionService.restore()') < app.indexOf('resolveEnterpriseAdminMpLaunchPagePath'));
});

test('source-only release metadata does not claim published install artifacts', () => {
  const manifest = readJson('agent.app.config.json');
  assert.equal(manifest.publish.status, 'DRAFT');
  assert.equal(manifest.publish.preLaunch, true);
  assert.deepEqual(manifest.artifacts.installConfig.packages, []);
  assert.equal(manifest.release.notes[0].publishedAt, undefined);
  assert.deepEqual(manifest.release.latest, { DEV: '0.1.0' });
});

test('root dispatcher generates Flutter inputs and respects architecture filters', () => {
  const dispatcher = readText('scripts/sdkwork-command.mjs');
  assert.match(dispatcher, /runPnpm\(\['run', 'env:generate'\], app\.directory, env\)/u);
  assert.doesNotMatch(dispatcher, /architecture: flags\.architecture \?\? 'flutter'/u);
  assert.match(dispatcher, /return withApplications\(flags, \(app\) => \(\s*runPnpm\(\['run', 'test'\], app\.directory, env\)/u);
  assert.match(dispatcher, /const architectures = flags\.architecture \|\| flags\['runtime-target'\]/u);
});

test('client environment checks do not fabricate deployment identity', () => {
  const wrapper = readText('scripts/materialize-client-env.mjs');
  assert.match(wrapper, /\['materialize-topology-env\.mjs', 'check-app-access-token-env\.mjs'\]/u);
  assert.doesNotMatch(wrapper, /__SDKWORK_DEPLOY_APPLICATION_ID__/u);
  assert.doesNotMatch(wrapper, /process\.env\.SDKWORK_DEPLOY_APPLICATION_ID/u);
});

test('standard root command surface is complete', () => {
  const manifest = readJson('package.json');
  for (const script of [
    'dev',
    'dev:standalone',
    'dev:cloud',
    'stop',
    'build',
    'test',
    'check',
    'verify',
    'clean',
    'api:assembly:materialize',
    'api:assembly:validate',
  ]) {
    assert.equal(typeof manifest.scripts[script], 'string', `missing script ${script}`);
  }
  assert.equal(manifest.scripts.dev, 'pnpm dev:standalone');
});

test('Canon documentation exists', () => {
  for (const relativePath of [
    'docs/README.md',
    'docs/product/prd/PRD.md',
    'docs/architecture/tech/TECH_ARCHITECTURE.md',
    'docs/INDEX.yaml',
    'docs/components/README.md',
    'specs/component.spec.json',
  ]) {
    assertExists(relativePath);
  }
});
