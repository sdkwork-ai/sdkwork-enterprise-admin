import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import {
  CLIENT_RELEASE_MARKET_STATUSES,
  createEnterpriseAdminClientDownloadsService,
  EnterpriseAdminClientDownloadsServiceError,
  EnterpriseAdminClientDownloadsValidationError,
  parseClientChannel,
  parseClientRelease,
} from '../src/index.ts';
import { clientDownloadsZhCn } from '../src/i18n/zh-CN/enterprise/client-downloads/page.ts';
import { clientDownloadsEnUs } from '../src/i18n/en-US/enterprise/client-downloads/page.ts';

const PACKAGE_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const emptyPageInfo = {
  mode: 'cursor',
  pageSize: 20,
  hasMore: false,
  nextCursor: null,
};

const releaseRecord = {
  id: 'market-release-1',
  tenant_id: 'tenant-1',
  organization_id: 'org-1',
  app_id: 'app-1',
  listing_id: 'listing-1',
  release_id: 'release-1',
  channel_id: 'channel-1',
  market_release_no: 'MR-2026-001',
  external_app_id: 'ext-app-1',
  external_release_id: 'ext-release-1',
  external_track: 'production',
  market_status: 'Published',
  rollout_percent: 25,
  countries: ['CN', 'US'],
  store_url: 'https://store.example.com/apps/app-1',
  external_status: {},
  submitted_at: '2026-11-20T08:00:00Z',
  approved_at: '2026-11-21T08:00:00Z',
  released_at: '2026-11-22T08:00:00Z',
  rejected_at: null,
  last_synced_at: '2026-11-23T08:00:00Z',
  created_at: '2026-11-19T08:00:00Z',
  updated_at: '2026-11-24T08:00:00Z',
};

const channelRecord = {
  id: 'channel-1',
  tenant_id: 'tenant-1',
  organization_id: 'org-1',
  channel_code: 'enterprise-direct',
  channel_type: 'Enterprise',
  provider: 'sdkwork',
  channel_status: 'active',
  external_store_code: null,
  api_capability: {},
  config: {},
  created_at: '2026-11-01T00:00:00Z',
  updated_at: '2026-11-02T00:00:00Z',
};

function createFakeApis(options = {}) {
  const calls = { releases: [], channels: [] };
  const apis = {
    marketReleases: {
      async list(params, requestOptions) {
        calls.releases.push({ params, requestOptions });
        if (options.releasesError !== undefined) throw options.releasesError;
        return options.releasesPage ?? { items: [], pageInfo: emptyPageInfo };
      },
    },
    marketChannels: {
      async list(params, requestOptions) {
        calls.channels.push({ params, requestOptions });
        if (options.channelsError !== undefined) throw options.channelsError;
        return options.channelsPage ?? { items: [], pageInfo: emptyPageInfo };
      },
    },
  };
  return { apis, calls };
}

test('maps market release projections without inventing fields', async () => {
  const { apis } = createFakeApis({
    releasesPage: {
      items: [releaseRecord],
      pageInfo: { mode: 'cursor', pageSize: 20, hasMore: true, nextCursor: 'market-release-2' },
    },
  });
  const service = createEnterpriseAdminClientDownloadsService(apis);
  const page = await service.listReleases();

  assert.deepEqual(page.items, [{
    id: 'market-release-1',
    appId: 'app-1',
    listingId: 'listing-1',
    releaseId: 'release-1',
    channelId: 'channel-1',
    marketReleaseNo: 'MR-2026-001',
    marketStatus: 'published',
    rolloutPercent: 25,
    countries: ['CN', 'US'],
    storeUrl: 'https://store.example.com/apps/app-1',
    externalReleaseId: 'ext-release-1',
    submittedAt: '2026-11-20T08:00:00Z',
    approvedAt: '2026-11-21T08:00:00Z',
    releasedAt: '2026-11-22T08:00:00Z',
    rejectedAt: null,
    lastSyncedAt: '2026-11-23T08:00:00Z',
    createdAt: '2026-11-19T08:00:00Z',
    updatedAt: '2026-11-24T08:00:00Z',
  }]);
  assert.deepEqual(page.pageInfo, {
    mode: 'cursor',
    pageSize: 20,
    totalItems: null,
    hasMore: true,
    nextCursor: 'market-release-2',
  });
});

test('normalizes every published market status wire form', () => {
  const wireForms = {
    draft: ['draft', 'Draft'],
    submitted: ['submitted', 'Submitted'],
    in_review: ['in_review', 'InReview'],
    approved: ['approved', 'Approved'],
    rejected: ['rejected', 'Rejected'],
    published: ['published', 'Published'],
    retired: ['retired', 'Retired'],
  };
  assert.deepEqual(Object.keys(wireForms), [...CLIENT_RELEASE_MARKET_STATUSES]);
  for (const [expected, forms] of Object.entries(wireForms)) {
    for (const form of forms) {
      const release = parseClientRelease({ ...releaseRecord, market_status: form });
      assert.equal(release.marketStatus, expected, `${form} must normalize to ${expected}`);
    }
  }
});

test('sends server-side filters and cursor pagination to the generated client', async () => {
  const { apis, calls } = createFakeApis();
  const service = createEnterpriseAdminClientDownloadsService(apis);
  await service.listReleases({
    releaseId: ' release-1 ',
    channelId: ' channel-1 ',
    marketStatus: 'published',
    cursor: ' cursor-2 ',
    pageSize: 50,
  });

  assert.deepEqual(calls.releases[0].params, {
    pageSize: 50,
    releaseId: 'release-1',
    channelId: 'channel-1',
    marketStatus: 'published',
    cursor: 'cursor-2',
  });
  assert.equal(calls.releases[0].requestOptions, undefined);
});

test('omits the all/blank filters instead of sending them', async () => {
  const { apis, calls } = createFakeApis();
  const service = createEnterpriseAdminClientDownloadsService(apis);
  await service.listReleases({ marketStatus: 'all', releaseId: '   ', channelId: '', cursor: null });

  assert.deepEqual(calls.releases[0].params, { pageSize: 20 });
});

test('forwards the abort signal through the generated request options', async () => {
  const { apis, calls } = createFakeApis();
  const service = createEnterpriseAdminClientDownloadsService(apis);
  const controller = new AbortController();
  await service.listReleases({ signal: controller.signal });
  assert.equal(calls.releases[0].requestOptions.signal, controller.signal);
});

test('rejects unsupported market status and invalid page sizes', async () => {
  const { apis } = createFakeApis();
  const service = createEnterpriseAdminClientDownloadsService(apis);
  await assert.rejects(
    service.listReleases({ marketStatus: 'archived' }),
    EnterpriseAdminClientDownloadsValidationError,
  );
  await assert.rejects(
    service.listReleases({ pageSize: 0 }),
    EnterpriseAdminClientDownloadsValidationError,
  );
  await assert.rejects(
    service.listReleases({ pageSize: 201 }),
    EnterpriseAdminClientDownloadsValidationError,
  );
});

test('maps string totalItems and page info fields', async () => {
  const { apis } = createFakeApis({
    releasesPage: {
      items: [releaseRecord],
      pageInfo: {
        mode: 'cursor',
        pageSize: 50,
        totalItems: '42',
        hasMore: true,
        nextCursor: 'market-release-2',
      },
    },
  });
  const service = createEnterpriseAdminClientDownloadsService(apis);
  const page = await service.listReleases({ pageSize: 50 });
  assert.equal(page.pageInfo.totalItems, 42);
  assert.equal(page.pageInfo.pageSize, 50);
});

test('maps the market channel directory and its cursor pagination', async () => {
  const { apis, calls } = createFakeApis({
    channelsPage: {
      items: [channelRecord],
      pageInfo: { mode: 'cursor', pageSize: 200, hasMore: false, nextCursor: null },
    },
  });
  const service = createEnterpriseAdminClientDownloadsService(apis);
  const page = await service.listChannels({ pageSize: 200, cursor: 'channel-cursor' });

  assert.deepEqual(page.items, [{
    id: 'channel-1',
    channelCode: 'enterprise-direct',
    provider: 'sdkwork',
  }]);
  assert.deepEqual(calls.channels[0].params, { pageSize: 200, cursor: 'channel-cursor' });
  assert.equal(parseClientChannel(channelRecord).provider, 'sdkwork');
});

test('normalizes SDK transport failures into typed service errors', async () => {
  const cases = [
    [{ code: 'UNAUTHORIZED' }, 'AUTH_REQUIRED'],
    [{ code: 'TOKEN_EXPIRED' }, 'AUTH_REQUIRED'],
    [new Error('non-open-api request requires Access-Token before request dispatch'), 'AUTH_REQUIRED'],
    [{ code: 'FORBIDDEN', httpStatus: 403 }, 'PERMISSION_DENIED'],
    [{ code: 'NOT_FOUND' }, 'NOT_FOUND'],
    [{ httpStatus: 400 }, 'VALIDATION_FAILED'],
    [{ code: 'CONFLICT' }, 'CONFLICT'],
    [{ code: 'NETWORK_ERROR' }, 'NETWORK_FAILED'],
    [{ code: 'TIMEOUT' }, 'TIMEOUT'],
    [{ code: 'SERVER_ERROR', httpStatus: 503 }, 'SERVER_FAILED'],
    [new Error('socket closed'), 'SERVER_FAILED'],
  ];
  for (const [thrown, expectedCode] of cases) {
    const { apis } = createFakeApis({ releasesError: thrown });
    const service = createEnterpriseAdminClientDownloadsService(apis);
    await assert.rejects(service.listReleases(), (error) => {
      assert.ok(error instanceof EnterpriseAdminClientDownloadsServiceError, `${expectedCode}: typed error`);
      assert.equal(error.code, expectedCode);
      return true;
    });
  }
});

test('rejects invalid generated DTO shapes instead of projecting partial records', () => {
  assert.throws(
    () => parseClientRelease({ ...releaseRecord, market_release_no: '' }),
    EnterpriseAdminClientDownloadsValidationError,
  );
  assert.throws(
    () => parseClientRelease({ ...releaseRecord, market_status: 'archived' }),
    EnterpriseAdminClientDownloadsValidationError,
  );
  assert.throws(
    () => parseClientRelease({ ...releaseRecord, countries: 'CN' }),
    EnterpriseAdminClientDownloadsValidationError,
  );
  assert.throws(
    () => parseClientChannel({ id: 'channel-1', channel_code: 'x' }),
    EnterpriseAdminClientDownloadsValidationError,
  );
});

test('rejects malformed list envelopes and page info', async () => {
  const cases = [
    {},
    { items: 'nope', pageInfo: emptyPageInfo },
    { items: [], pageInfo: null },
    { items: [], pageInfo: { mode: 'unknown' } },
  ];
  for (const releasesPage of cases) {
    const { apis } = createFakeApis({ releasesPage });
    const service = createEnterpriseAdminClientDownloadsService(apis);
    await assert.rejects(
      service.listReleases(),
      EnterpriseAdminClientDownloadsValidationError,
      JSON.stringify(releasesPage),
    );
  }
});

test('publishes only the two verified backend read operations', () => {
  const { apis } = createFakeApis();
  const service = createEnterpriseAdminClientDownloadsService(apis);
  assert.deepEqual(Object.keys(service).sort(), ['listChannels', 'listReleases']);
  assert.equal(service.resolveDownloadUrl, undefined);
  assert.equal(service.listArtifacts, undefined);
  assert.equal(service.retrieveRelease, undefined);
});

async function sourceFiles(relativeDirectory) {
  const results = [];
  const entries = await readdir(path.join(PACKAGE_ROOT, relativeDirectory), { withFileTypes: true });
  for (const entry of entries) {
    const relativePath = path.posix.join(relativeDirectory, entry.name);
    if (entry.isDirectory()) {
      results.push(...await sourceFiles(relativePath));
    } else if (entry.name.endsWith('.ts') || entry.name.endsWith('.tsx')) {
      results.push(relativePath);
    }
  }
  return results;
}

test('production sources stay on the generated Appstore backend SDK boundary', async () => {
  const files = await sourceFiles('src');
  assert.ok(files.length > 0);
  const sdkSpecifiers = new Set();
  for (const relativePath of files) {
    const source = await readFile(path.join(PACKAGE_ROOT, relativePath), 'utf8');
    for (const match of source.matchAll(/from '(@sdkwork\/[a-z0-9-]+)'/gu)) {
      sdkSpecifiers.add(match[1]);
    }
    assert.doesNotMatch(source, /\bfetch\s*\(/u, `${relativePath}: raw fetch is forbidden`);
    assert.doesNotMatch(source, /\bXMLHttpRequest\b|\baxios\b/u, `${relativePath}: raw HTTP client is forbidden`);
    assert.doesNotMatch(source, /\bAuthorization\b/u, `${relativePath}: manual authorization headers are forbidden`);
    assert.doesNotMatch(
      source,
      /\blocalStorage\b|\bsessionStorage\b|\bindexedDB\b/u,
      `${relativePath}: local business persistence is forbidden`,
    );
    assert.doesNotMatch(
      source,
      /@sdkwork\/appstore-app-sdk|sdkwork-appstore-app-sdk/u,
      `${relativePath}: only the Appstore backend SDK may be imported`,
    );
    assert.doesNotMatch(
      source,
      /generated\/server-openapi/u,
      `${relativePath}: generated transport internals must not be imported`,
    );
    assert.doesNotMatch(
      source,
      /\bdownloadUrl\b|\bdownload_url\b|\bpresign\w*/iu,
      `${relativePath}: download URL resolution must come from the owning module`,
    );
    if (!relativePath.includes('/zh-CN/')) {
      assert.doesNotMatch(
        source,
        /[\u3400-\u9fff]/u,
        `${relativePath}: Han copy is only allowed in the zh-CN i18n catalog`,
      );
    }
  }

  assert.deepEqual(
    [...sdkSpecifiers].sort(),
    ['@sdkwork/appstore-backend-sdk', '@sdkwork/enterprise-admin-pc-core'],
  );
});

test('client-downloads i18n catalogs are complete, localized, and locale-parity checked', () => {
  const zhKeys = Object.keys(clientDownloadsZhCn).sort();
  const enKeys = Object.keys(clientDownloadsEnUs).sort();
  assert.deepEqual(enKeys, zhKeys);
  assert.ok(zhKeys.length >= 60);
  for (const key of zhKeys) {
    const zh = clientDownloadsZhCn[key];
    const en = clientDownloadsEnUs[key];
    assert.equal(typeof zh, 'string', `zh-CN ${key}`);
    assert.equal(typeof en, 'string', `en-US ${key}`);
    assert.ok(zh.trim().length > 0, `zh-CN ${key} must not be empty`);
    assert.ok(en.trim().length > 0, `en-US ${key} must not be empty`);
    assert.doesNotMatch(en, /[\u3400-\u9fff]/u, `en-US ${key} must not contain Han copy`);
    assert.deepEqual(
      [...en.matchAll(/\{([a-z]+)\}/gu)].map((match) => match[1]).sort(),
      [...zh.matchAll(/\{([a-z]+)\}/gu)].map((match) => match[1]).sort(),
      `${key}: placeholder parity`,
    );
  }
});

test('package publishes the documented page export and declares its SDK dependency', async () => {
  const manifest = JSON.parse(await readFile(path.join(PACKAGE_ROOT, 'package.json'), 'utf8'));
  assert.equal(manifest.name, '@sdkwork/enterprise-admin-pc-admin-appstore');
  assert.ok(manifest.exports['.']);
  assert.equal(manifest.exports['./page'].import, './src/pages/AdminClientDownloadsPage.tsx');
  assert.equal(manifest.dependencies['@sdkwork/appstore-backend-sdk'], 'workspace:*');
  assert.equal(manifest.sdkwork.capability, 'admin-appstore');
  assert.equal(manifest.sdkwork.surface, 'backend-admin');

  const spec = JSON.parse(await readFile(path.join(PACKAGE_ROOT, 'specs/component.spec.json'), 'utf8'));
  assert.equal(spec.contracts.sdkClients.length, 0);
  assert.deepEqual(spec.contracts.sdkDependencies, [{
    workspace: 'sdkwork-appstore-backend-sdk',
    permissionModuleId: 'appstore',
    surface: 'backend-api',
    credentialMode: 'dual-token',
    packageName: '@sdkwork/appstore-backend-sdk',
    architecture: 'pc',
  }]);
  assert.deepEqual(spec.contracts.publicExports, ['.', './page']);
});
