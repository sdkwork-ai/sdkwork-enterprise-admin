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
  ['apps/sdkwork-enterprise-admin-pc/packages/sdkwork-enterprise-admin-pc-ui', '@sdkwork/enterprise-admin-pc-ui', 'pc-react'],
  ['apps/sdkwork-enterprise-admin-pc/packages/sdkwork-enterprise-admin-pc-console-personalization', '@sdkwork/enterprise-admin-pc-console-personalization', 'pc-react'],
  ['apps/sdkwork-enterprise-admin-pc/packages/sdkwork-enterprise-admin-pc-admin-agents', '@sdkwork/enterprise-admin-pc-admin-agents', 'pc-react'],
  ['apps/sdkwork-enterprise-admin-pc/packages/sdkwork-enterprise-admin-pc-admin-appstore', '@sdkwork/enterprise-admin-pc-admin-appstore', 'pc-react'],
  ['apps/sdkwork-enterprise-admin-pc/packages/sdkwork-enterprise-admin-pc-admin-iam', '@sdkwork/enterprise-admin-pc-admin-iam', 'pc-react'],
  ['apps/sdkwork-enterprise-admin-pc/packages/sdkwork-enterprise-admin-pc-admin-settings', '@sdkwork/enterprise-admin-pc-admin-settings', 'pc-react'],
  ['apps/sdkwork-enterprise-admin-pc/packages/sdkwork-enterprise-admin-pc-admin-models', '@sdkwork/enterprise-admin-pc-admin-models', 'pc-react'],
  ['apps/sdkwork-enterprise-admin-pc/packages/sdkwork-enterprise-admin-pc-admin-skills', '@sdkwork/enterprise-admin-pc-admin-skills', 'pc-react'],
  ['apps/sdkwork-enterprise-admin-pc/packages/sdkwork-enterprise-admin-pc-admin-plugins', '@sdkwork/enterprise-admin-pc-admin-plugins', 'pc-react'],
  ['apps/sdkwork-enterprise-admin-pc/packages/sdkwork-enterprise-admin-pc-admin-connectors', '@sdkwork/enterprise-admin-pc-admin-connectors', 'pc-react'],
  ['apps/sdkwork-enterprise-admin-pc/packages/sdkwork-enterprise-admin-pc-admin-experts', '@sdkwork/enterprise-admin-pc-admin-experts', 'pc-react'],
  ['apps/sdkwork-enterprise-admin-pc/packages/sdkwork-enterprise-admin-pc-admin-prompts', '@sdkwork/enterprise-admin-pc-admin-prompts', 'pc-react'],
  ['apps/sdkwork-enterprise-admin-pc/packages/sdkwork-enterprise-admin-pc-admin-observability', '@sdkwork/enterprise-admin-pc-admin-observability', 'pc-react'],
  ['apps/sdkwork-enterprise-admin-pc/packages/sdkwork-enterprise-admin-pc-admin-commerce', '@sdkwork/enterprise-admin-pc-admin-commerce', 'pc-react'],
  ['apps/sdkwork-enterprise-admin-pc/packages/sdkwork-enterprise-admin-pc-admin-cloudrouter', '@sdkwork/enterprise-admin-pc-admin-cloudrouter', 'pc-react'],
  ['apps/sdkwork-enterprise-admin-pc/packages/sdkwork-enterprise-admin-pc-admin-overview', '@sdkwork/enterprise-admin-pc-admin-overview', 'pc-react'],
  ['apps/sdkwork-enterprise-admin-pc/packages/sdkwork-enterprise-admin-pc-admin-usage', '@sdkwork/enterprise-admin-pc-admin-usage', 'pc-react'],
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

test('repository declares all four client architectures', () => {
  const manifest = readJson('agent.app.config.json');
  assert.equal(manifest.schemaVersion, 3);
  assert.equal(manifest.kind, 'agent.app');
  assert.equal(manifest.app.key, `sdkwork-${APP_CODE}`);
  assert.equal(manifest.app.appType, 'APP_REACT');
  assert.deepEqual(manifest.metadata.scaffold.architectures, EXPECTED_ARCHITECTURES);
  assert.deepEqual(manifest.metadata.scaffold.components, EXPECTED_COMPONENTS);
  assert.equal(manifest.metadata.deploymentConfig, 'etc/sdkwork.deployment.config.json');
});

test('repository remains a frontend-only application without backend authority', () => {
  const assembly = readJson('crates/sdkwork-api-enterprise-admin-assembly/assembly-manifest.json');
  assert.equal(assembly.apiMode, 'none');
  assert.deepEqual(assembly.routeCrates, []);
  for (const retired of ['apis', 'sdks']) {
    assert.equal(fs.existsSync(path.join(ROOT, retired)), false, `${retired}: application-owned API/SDK tree must not exist`);
  }
  assert.match(readText('AGENTS.md'), /^## Frontend-Only Application Boundary$/mu);
  assert.match(readText('AGENTS.md'), /MUST NOT implement or host Rust backends, databases, server routes/u);
  assert.match(readText('apps/sdkwork-enterprise-admin-pc/AGENTS.md'), /^## Frontend-Only And SDK Consumer Boundary$/mu);
  const scripts = readJson('package.json').scripts;
  assert.equal(typeof scripts['api:assembly:materialize'], 'string');
  assert.equal(typeof scripts['api:assembly:validate'], 'string');
});

test('HTTP SDK dependencies declare executable remote surfaces', () => {
  const specs = [
    { path: 'specs/component.spec.json', root: '.' },
    { path: 'apps/sdkwork-enterprise-admin-pc/specs/component.spec.json', root: 'apps/sdkwork-enterprise-admin-pc' },
  ];
  for (const { path: specPath, root } of specs) {
    const { contracts } = readJson(specPath);
    assert.deepEqual(contracts.sdkClients, [], `${specPath}: application consumers own no generated SDK family`);
    assert.equal(contracts.dependencyApiSurfaces.length, contracts.sdkDependencies.length, `${specPath}: missing dependency surface`);
    for (const dependency of contracts.sdkDependencies) {
      const surface = contracts.dependencyApiSurfaces.find((entry) => entry.dependencyWorkspace === dependency.workspace);
      assert.ok(surface, `${specPath}: missing ${dependency.workspace} surface`);
      assert.equal(surface.sdkFamily, dependency.workspace);
      assert.equal(surface.executablePublicExport, dependency.packageName);
      assert.equal(surface.surface, dependency.surface);
      assert.equal(surface.runtimeMode, 'remote-sdk');
      assert.equal(surface.apiPrefix, dependency.surface === 'backend-api' ? '/backend/v3/api' : '/app/v3/api');
      assert.equal(surface.requiredBaseUrlKey, dependency.surface === 'backend-api'
        ? 'VITE_SDKWORK_BACKEND_API_BASE_URL'
        : 'VITE_SDKWORK_API_BASE_URL');
      assert.deepEqual(surface.profileCoverage, DEPLOYMENT_PROFILES);
      assert.ok(surface.coverageEvidence.length > 0);
      for (const evidence of surface.coverageEvidence) assertExists(path.posix.join(root, evidence));
    }
  }
});

test('enterprise settings consume the independent Settings SDK', () => {
  const authoredPaths = [
    'apps/sdkwork-enterprise-admin-pc/package.json',
    'apps/sdkwork-enterprise-admin-pc/src/composition/enterpriseAdminAuth.ts',
    'apps/sdkwork-enterprise-admin-pc/src/composition/enterpriseAdminConsoleClients.ts',
    'apps/sdkwork-enterprise-admin-pc/packages/sdkwork-enterprise-admin-pc-admin-settings/package.json',
    'apps/sdkwork-enterprise-admin-pc/packages/sdkwork-enterprise-admin-pc-admin-settings/src/services/enterpriseAdminSettingsService.ts',
    'apps/sdkwork-enterprise-admin-pc/packages/sdkwork-enterprise-admin-pc-admin-settings/specs/component.spec.json',
  ];
  for (const authoredPath of authoredPaths) {
    const source = readText(authoredPath);
    assert.match(source, /@sdkwork\/settings-backend-sdk/u, `${authoredPath}: Settings SDK dependency`);
    assert.doesNotMatch(source, /@sdkwork\/enterprise-admin-backend-sdk/u, `${authoredPath}: retired application SDK dependency`);
  }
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

test('TypeScript packages expose standard package contracts and tests', () => {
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

test('all enterprise-admin surfaces accept both organization and tenant logins', () => {
  const selection = readJson('specs/components.selected.json');
  const iamSelection = selection.components.find((component) => component.id === 'iam');
  assert.equal(iamSelection?.config.requiredLoginScope, undefined);

  for (const architecture of ARCHITECTURES) {
    const iam = readJson(`${architecture.root}/config/components/iam.json`);
    assert.equal(iam.config.requiredLoginScope, undefined, `${architecture.id}: IAM must not force an organization-only login`);
  }
});

test('settings module owns organization-scoped enterprise preferences', () => {
  const contract = readJson('../sdkwork-settings/apis/backend-api/settings/sdkwork-settings-backend-api.openapi.json');
  const operations = contract.paths['/backend/v3/api/settings/enterprise_admin/preferences'];
  assert.ok(operations?.get);
  assert.ok(operations?.patch);
  for (const operation of [operations.get, operations.patch]) {
    assert.equal(operation['x-sdkwork-required-surface'], 'organizationMember');
    assert.equal(operation['x-sdkwork-owner'], 'sdkwork-settings');
    assert.equal(operation['x-sdkwork-auth-mode'], 'dual-token');
  }
  assert.deepEqual(Object.keys(operations.get.security[0]), ['AuthToken', 'AccessToken']);
  assert.deepEqual(Object.keys(operations.patch.security[0]), ['AuthToken', 'AccessToken']);
});

test('Settings owns the enterprise preferences permission catalog', () => {
  const manifest = readJson('../sdkwork-settings/specs/iam.module.manifest.json');
  assert.equal(manifest.moduleId, 'enterprise-settings');
  assert.equal(manifest.domain, 'enterprise');
  assert.equal(manifest.owner, 'sdkwork-settings');
  assert.deepEqual(manifest.permissions.openapiAuthorities, [
    'apis/backend-api/settings/sdkwork-settings-backend-api.openapi.json',
  ]);
  assert.deepEqual(
    manifest.permissions.catalog.map((permission) => permission.code),
    ['enterprise.settings.read', 'enterprise.settings.update'],
  );

  const featureSpec = readJson('apps/sdkwork-enterprise-admin-pc/packages/sdkwork-enterprise-admin-pc-admin-settings/specs/component.spec.json');
  assert.deepEqual(featureSpec.contracts.sdkClients, []);
  assert.equal(featureSpec.contracts.sdkDependencies[0].permissionModuleId, 'enterprise-settings');
  assert.equal(featureSpec.contracts.permissions, undefined);
});

test('SDK consumer features do not duplicate dependency permission authority', () => {
  const featureRoots = [
    'apps/sdkwork-enterprise-admin-pc/packages/sdkwork-enterprise-admin-pc-admin-iam',
    'apps/sdkwork-enterprise-admin-pc/packages/sdkwork-enterprise-admin-pc-admin-agents',
  ];
  for (const featureRoot of featureRoots) {
    const { contracts } = readJson(`${featureRoot}/specs/component.spec.json`);
    assert.deepEqual(contracts.sdkClients, [], `${featureRoot}: consumer owns no generated SDK family`);
    assert.equal(contracts.permissions, undefined, `${featureRoot}: no local dependency permission catalog`);
    assert.ok(contracts.sdkDependencies.length > 0);
  }
  const iamFeature = readJson(`${featureRoots[0]}/specs/component.spec.json`);
  assert.equal(iamFeature.contracts.sdkDependencies[0].permissionModuleId, 'iam');
  assert.equal(iamFeature.integration.commandAuthority, undefined);
  const agentsFeature = readJson(`${featureRoots[1]}/specs/component.spec.json`);
  assert.equal(agentsFeature.contracts.sdkDependencies[0].permissionModuleId, 'agents');
  assert.equal(agentsFeature.integration.commandAuthority, undefined);
});

test('application permission composition references existing dependency catalogs', () => {
  for (const owner of ['.', 'apps/sdkwork-enterprise-admin-pc']) {
    const component = readJson(`${owner}/specs/component.spec.json`);
    const composition = component.contracts.permissionComposition;
    assert.equal(composition.inheritanceMode, 'module-catalog-with-overrides');
    assert.equal(composition.applicationModule, undefined, `${owner}: consumer owns no application permission catalog`);
    assert.equal(composition.consumerPolicy.forbidLocalPermissionCatalogForDependencyDomains, true);
    assert.equal(composition.consumerPolicy.allowExplicitOverridesOnly, true);
    assert.ok(composition.moduleCatalogRefs.length > 0);

    for (const catalogRef of composition.moduleCatalogRefs) {
      const manifestPath = path.join(owner, catalogRef.manifestRef);
      const manifest = readJson(path.relative(ROOT, manifestPath));
      assert.equal(manifest.moduleId, catalogRef.moduleId, `${owner}: ${catalogRef.moduleId} catalog identity`);
      assert.equal(catalogRef.inheritPermissions, true, `${owner}: ${catalogRef.moduleId} permission inheritance`);
    }
    const settingsCatalog = composition.moduleCatalogRefs.find((entry) => entry.moduleId === 'enterprise-settings');
    assert.equal(settingsCatalog?.manifestRef, owner === '.'
      ? '../sdkwork-settings/specs/iam.module.manifest.json'
      : '../../../sdkwork-settings/specs/iam.module.manifest.json');
  }
});

test('commerce backend OpenAPI permissions are published in the IAM commerce catalog', () => {
  const manifest = readJson('../sdkwork-iam/iam/modules/commerce/iam.module.manifest.json');
  const published = new Set(manifest.permissions.catalog.map((permission) => permission.code));
  const authorities = [
    ['Order', '../sdkwork-order/apis/backend-api/order/order-backend-api.openapi.json'],
    ['Membership', '../sdkwork-membership/apis/backend-api/membership/membership-backend-api.openapi.json'],
    ['Promotion', '../sdkwork-promotion/apis/backend-api/promotion/sdkwork-promotion-backend-api.openapi.json'],
  ];

  for (const [module, authorityPath] of authorities) {
    const authority = readJson(authorityPath);
    const required = new Set();
    for (const pathItem of Object.values(authority.paths ?? {})) {
      for (const [method, operation] of Object.entries(pathItem ?? {})) {
        if (!['get', 'post', 'put', 'patch', 'delete'].includes(method)) continue;
        const permission = operation?.['x-sdkwork-permission'];
        if (typeof permission === 'string' && permission.startsWith('commerce.')) {
          required.add(permission);
        }
      }
    }
    assert.ok(required.size > 0, `${module}: no commerce permissions extracted from ${authorityPath}`);
    for (const permission of required) {
      assert.equal(published.has(permission), true, `${module}: ${permission} is not published by IAM commerce`);
    }
  }
});

test('Order review permissions stay distinct from ordinary order management', () => {
  const router = readText('../sdkwork-order/crates/sdkwork-routes-order-backend-api/src/backend_commerce_admin_router.rs');
  assert.match(router, /pub const ACCOUNT_VALUE_READ: &str = "commerce\.accountValue\.read"/u);
  assert.match(router, /pub const ACCOUNT_VALUE_REVIEW: &str = "commerce\.accountValue\.review"/u);

  const orderApi = readJson('../sdkwork-order/apis/backend-api/order/order-backend-api.openapi.json');
  const reviewOperations = ['approve', 'reject', 'retry'].map(
    (action) => orderApi.paths[`/backend/v3/api/refund_requests/{refundRequestId}/${action}`].post,
  );
  assert.equal(orderApi.paths['/backend/v3/api/refund_requests'].get['x-sdkwork-permission'], 'commerce.accountValue.read');
  for (const operation of reviewOperations) {
    assert.equal(operation['x-sdkwork-permission'], 'commerce.accountValue.review');
  }

  const roles = readJson('../sdkwork-iam/iam/modules/commerce/iam.module.manifest.json').roles;
  const finance = roles.roleGrantExtensions.find((grant) => grant.roleCode === 'org_finance');
  assert.ok(finance, 'org_finance grant extension must exist');
  assert.equal(finance.patterns.some((pattern) => pattern.includes('accountValue')), false);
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
  assert.match(wrapper, /\['materialize-topology-env\.mjs', '--check'\]/u);
  assert.match(wrapper, /\['materialize-client-env\.mjs', '--check'\]/u);
  assert.match(wrapper, /'check-oem-binding-standard\.mjs'/u);
  assert.match(wrapper, /'check-app-access-token-env\.mjs'/u);
  assert.doesNotMatch(wrapper, /__SDKWORK_DEPLOY_APPLICATION_ID__/u);
  assert.doesNotMatch(wrapper, /process\.env\.SDKWORK_DEPLOY_APPLICATION_ID/u);
});

const OEM_LIFECYCLE_SUFFIX = {
  development: '-dev',
  test: '-test',
  staging: '-staging',
  demo: '-demo',
  production: '',
};

function readOemCatalog() {
  const catalog = readJson('etc/oem/oem.catalog.json');
  assert.equal(catalog.kind, 'sdkwork.oem.catalog');
  assert.ok(catalog.oems && typeof catalog.oems === 'object', 'catalog declares oems');
  return catalog;
}

function readOemBinding(catalog, key) {
  const entry = catalog.oems[key];
  assert.ok(entry && typeof entry.binding === 'string', `catalog entry ${key} declares a binding`);
  const binding = readJson(path.posix.join('etc/oem', entry.binding));
  assert.equal(binding.key, key, `${key} binding identity matches its catalog key`);
  return binding;
}

test('OEM catalog declares the brand bindings and a resolvable default', () => {
  const catalog = readOemCatalog();
  for (const key of ['sdkwork', 'birdcoder', 'aidaxuesheng']) {
    assert.ok(Object.hasOwn(catalog.oems, key), `catalog declares ${key}`);
    readOemBinding(catalog, key);
  }
  assert.ok(Object.hasOwn(catalog.oems, catalog.default), 'default resolves to a declared binding');
});

test('staged OEM bindings carry brand identity but no deploy-application anchors', () => {
  const catalog = readOemCatalog();
  const stagedKeys = [];
  for (const key of Object.keys(catalog.oems)) {
    const binding = readOemBinding(catalog, key);
    if (binding.release?.enabled !== false) continue;
    stagedKeys.push(key);
    assert.equal(binding.repository?.deployApplicationId, undefined, `${key}: staged binding authors no repository anchor`);
    for (const [surfaceId, surface] of Object.entries(binding.surfaces ?? {})) {
      assert.equal(surface.deployApplicationId, undefined, `${key}/${surfaceId}: staged binding authors no surface anchor`);
      assert.equal(typeof surface.primaryDomain, 'string', `${key}/${surfaceId}: staged binding still declares a domain formula`);
    }
  }
  // aidaxuesheng and birdcoder were promoted out of staging when their
  // deploy applications were registered (OEM deployment standard adoption):
  // both are now release-enabled and must carry anchors. No binding in the
  // catalog is staged today; if a future binding is staged, it is covered
  // by the no-anchor assertions above and this expectation must be revisited.
  assert.deepEqual(stagedKeys.sort(), [], 'no staged bindings after aidaxuesheng/birdcoder promotion');
  for (const key of ['aidaxuesheng', 'birdcoder']) {
    const binding = readOemBinding(catalog, key);
    assert.equal(binding.release?.enabled, true, `${key}: promoted binding is release-enabled`);
    assert.match(String(binding.repository?.deployApplicationId ?? ''), /^\d+$/u, `${key}: promoted binding authors a repository anchor`);
    for (const [surfaceId, surface] of Object.entries(binding.surfaces ?? {})) {
      assert.match(String(surface.deployApplicationId ?? ''), /^\d+$/u, `${key}/${surfaceId}: promoted binding authors a surface anchor`);
    }
  }
});

test('release-enabled OEM bindings carry deploy-application anchors', () => {
  const catalog = readOemCatalog();
  const binding = readOemBinding(catalog, catalog.default);
  assert.notEqual(binding.release?.enabled, false, 'default binding is release-enabled');
  assert.match(String(binding.repository?.deployApplicationId ?? ''), /^\d+$/u, 'default binding authors a repository anchor');
  const surfaces = Object.entries(binding.surfaces ?? {});
  assert.ok(surfaces.length > 0, 'default binding declares surfaces');
  for (const [surfaceId, surface] of surfaces) {
    assert.match(String(surface.deployApplicationId ?? ''), /^\d+$/u, `${surfaceId}: default binding authors a surface anchor`);
  }
});

test('non-default OEM bindings use independent, lifecycle-suffixed brand hosts', () => {
  const catalog = readOemCatalog();
  for (const key of Object.keys(catalog.oems)) {
    if (key === catalog.default) continue;
    const binding = readOemBinding(catalog, key);
    const suffix = binding.brand?.domainSuffix;
    assert.ok(typeof suffix === 'string' && suffix.length > 0, `${key}: declares a domainSuffix`);
    for (const environment of ENVIRONMENTS) {
      const env = binding.environments?.[environment];
      assert.ok(env, `${key}: declares environment ${environment}`);
      const lifecycleSuffix = OEM_LIFECYCLE_SUFFIX[environment];
      assert.equal(
        new URL(env.apiBaseUrl).host,
        `api${lifecycleSuffix}.${suffix}`,
        `${key}/${environment}: api host is the lifecycle gateway on the brand domain`,
      );
      for (const urlKey of ['deployBaseUrl', 'iamBaseUrl']) {
        assert.ok(new URL(env[urlKey]).host.endsWith(`.${suffix}`), `${key}/${environment}: ${urlKey} is on the brand domain`);
      }
    }
  }
});

test('browser builds refuse a mismatched or missing OEM binding', () => {
  for (const relativePath of [
    'apps/sdkwork-enterprise-admin-pc/vite.config.ts',
    'apps/sdkwork-enterprise-admin-h5/vite.config.ts',
  ]) {
    const config = readText(relativePath);
    assert.match(config, /selectedOemKey\s*=\s*\(env\.SDKWORK_OEM/u, `${relativePath}: reads the build-selected OEM`);
    assert.match(config, /materializedOemKey\s*=\s*\(env\.VITE_SDKWORK_OEM/u, `${relativePath}: reads the materialized OEM`);
    assert.match(config, /materializedOemKey\s*!==\s*selectedOemKey/u, `${relativePath}: fails a mismatched OEM build`);
  }
});

test('package scripts expose the OEM matrix and release gates', () => {
  const manifest = readJson('package.json');
  assert.match(manifest.scripts['check:oem'] ?? '', /check-oem-binding-standard\.mjs.*--all\b/u);
  assert.match(manifest.scripts['check:oem:release'] ?? '', /check-oem-binding-standard\.mjs.*--all --require-materialized\b/u);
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

const PAGE_SDK_MATRIX = 'docs/engineering/reviews/REVIEW-20261129-enterprise-admin-page-sdk-matrix.md';
const OWNERLESS_PAGES = ['account-egress', 'suites'];
const SOURCE_KINDS = ['SDK', 'CFG', 'DEVICE', 'VOID'];

function walkAuthoredSource(relativeDirectory, suffixes) {
  const ignoredDirectories = new Set(['node_modules', 'dist', 'build', 'generated', '.sdkwork', 'tests', 'test', 'i18n']);
  const results = [];
  const visit = (relative) => {
    for (const entry of fs.readdirSync(path.join(ROOT, relative), { withFileTypes: true })) {
      if (ignoredDirectories.has(entry.name)) continue;
      const child = path.posix.join(relative, entry.name);
      if (entry.isDirectory()) visit(child);
      else if (suffixes.some((suffix) => entry.name.endsWith(suffix))) results.push(child);
    }
  };
  visit(relativeDirectory);
  return results;
}

function consolePageIdsFromNavigation() {
  const navigation = readText('apps/sdkwork-enterprise-admin-pc/packages/sdkwork-enterprise-admin-pc-core/src/navigation.ts');
  return [...new Set([...navigation.matchAll(/\bitem\('([a-z0-9-]+)'/gu)].map((match) => match[1]))];
}

function pageSdkMatrixRows() {
  return readText(PAGE_SDK_MATRIX)
    .split('\n')
    .filter((line) => /^\| \d+ \| `[a-z0-9-]+`/u.test(line))
    .map((line) => {
      const cells = line.split('|').map((cell) => cell.trim());
      return {
        pageId: cells[2].replaceAll('`', ''),
        source: cells[4],
        owner: cells[5],
        sdk: cells[6],
      };
    });
}

test('every console page declares its owning module and data source in the integration matrix', () => {
  const pageIds = consolePageIdsFromNavigation();
  assert.equal(pageIds.length, 51, 'navigation.ts must declare 51 console pages');
  const rows = pageSdkMatrixRows();
  assert.equal(rows.length, 51, `${PAGE_SDK_MATRIX} must document 51 pages`);
  assert.equal(new Set(rows.map((row) => row.pageId)).size, rows.length, 'matrix page ids must be unique');
  assert.deepEqual([...rows.map((row) => row.pageId)].sort(), [...pageIds].sort(), 'matrix must cover every console page id');

  for (const row of rows) {
    assert.ok(SOURCE_KINDS.includes(row.source), `${row.pageId}: unknown source kind ${row.source}`);
    if (row.source === 'SDK') {
      const sdkPackage = /`(@sdkwork\/[a-z0-9-]+)`/u.exec(row.sdk)?.[1];
      assert.ok(sdkPackage, `${row.pageId}: SDK page must name a generated SDK package`);
      const moduleCode = /^@sdkwork\/([a-z0-9]+)-(?:backend|app)?-?sdk$/u.exec(sdkPackage)?.[1];
      assert.ok(moduleCode, `${row.pageId}: cannot derive owning module from ${sdkPackage}`);
      const sdkKind = sdkPackage.endsWith('-app-sdk') ? 'app' : 'backend';
      assertExists(`../sdkwork-${moduleCode}/sdks/sdkwork-${moduleCode}-${sdkKind}-sdk/sdk-manifest.json`);
    }
    if (row.source === 'VOID') {
      assert.ok(OWNERLESS_PAGES.includes(row.pageId), `${row.pageId}: unexpected no-owner page; update the reviewed decision`);
    }
  }
  assert.deepEqual(rows.filter((row) => row.source === 'VOID').map((row) => row.pageId).sort(), [...OWNERLESS_PAGES].sort());
});

test('PC production source has no mock services, local business persistence, or raw HTTP fallback', () => {
  const localStorageExceptions = new Set([
    'apps/sdkwork-enterprise-admin-pc/src/composition/authSession.ts',
    'apps/sdkwork-enterprise-admin-pc/packages/sdkwork-enterprise-admin-pc-core/src/locale.ts',
    'apps/sdkwork-enterprise-admin-pc/packages/sdkwork-enterprise-admin-pc-shell/src/appearance.ts',
    'apps/sdkwork-enterprise-admin-pc/packages/sdkwork-enterprise-admin-pc-shell/src/hooks/useConsoleTheme.ts',
  ]);
  const retiredMockPaths = [
    'apps/sdkwork-enterprise-admin-pc/packages/sdkwork-enterprise-admin-pc-shell/src/services/localConsoleService.ts',
    'apps/sdkwork-enterprise-admin-pc/packages/sdkwork-enterprise-admin-pc-shell/src/services/localOrganizationService.ts',
    'apps/sdkwork-enterprise-admin-pc/packages/sdkwork-enterprise-admin-pc-shell/src/i18n/zh-CN/enterprise/local-console/seed.ts',
    'apps/sdkwork-enterprise-admin-pc/packages/sdkwork-enterprise-admin-pc-shell/src/i18n/en-US/enterprise/local-console/seed.ts',
  ];
  for (const retired of retiredMockPaths) {
    assert.ok(!fs.existsSync(path.join(ROOT, retired)), `${retired}: local mock business service must not exist`);
  }

  const sources = [
    ...walkAuthoredSource('apps/sdkwork-enterprise-admin-pc/src', ['.ts', '.tsx']),
    ...walkAuthoredSource('apps/sdkwork-enterprise-admin-pc/packages', ['.ts', '.tsx']),
  ];
  for (const sourcePath of sources) {
    const source = readText(sourcePath);
    assert.doesNotMatch(source, /\bfetch\s*\(/u, `${sourcePath}: raw fetch is forbidden`);
    assert.doesNotMatch(source, /\bXMLHttpRequest\b|\baxios\b/u, `${sourcePath}: raw HTTP client is forbidden`);
    assert.doesNotMatch(source, /\bAuthorization\b/u, `${sourcePath}: manual authorization headers are forbidden`);
    if (!localStorageExceptions.has(sourcePath)) {
      assert.doesNotMatch(source, /\blocalStorage\b|\bsessionStorage\b|\bindexedDB\b/u, `${sourcePath}: local business persistence is forbidden`);
    }
  }
});

test('PC production source derives tenant context from the server session projection, never by decoding a JWT', () => {
  const sources = [
    ...walkAuthoredSource('apps/sdkwork-enterprise-admin-pc/src', ['.ts', '.tsx']),
    ...walkAuthoredSource('apps/sdkwork-enterprise-admin-pc/packages', ['.ts', '.tsx']),
  ];
  for (const sourcePath of sources) {
    const source = readText(sourcePath);
    assert.doesNotMatch(source, /\bparseSessionTenantId\b|\bresolveSessionTenantId\b/u, `${sourcePath}: client JWT tenant decoding is forbidden`);
    assert.doesNotMatch(source, /\batob\s*\(/u, `${sourcePath}: client JWT payload decoding is forbidden`);
    assert.doesNotMatch(source, /\bjwtDecode\b|\bjwt-decode\b/u, `${sourcePath}: client JWT decoding is forbidden`);
  }
  const runtime = readText('apps/sdkwork-enterprise-admin-pc/src/composition/enterpriseAdminRuntime.ts');
  assert.doesNotMatch(runtime, /\bgetSessionTenantId\b/u, 'console runtime must use the server-projected tenant id, not token state');
  const seatsPage = readText('apps/sdkwork-enterprise-admin-pc/packages/sdkwork-enterprise-admin-pc-admin-iam/src/pages/SeatsPage.tsx');
  assert.doesNotMatch(seatsPage, /\buseSessionTenant\b/u, 'SeatsPage must receive the projected tenant id as a prop');
  const authRoot = readText('apps/sdkwork-enterprise-admin-pc/src/auth/EnterpriseAdminAuthRoot.tsx');
  assert.match(authRoot, /sessionContext\?\.tenantId/u, 'auth root must project the server session tenant id');
});
