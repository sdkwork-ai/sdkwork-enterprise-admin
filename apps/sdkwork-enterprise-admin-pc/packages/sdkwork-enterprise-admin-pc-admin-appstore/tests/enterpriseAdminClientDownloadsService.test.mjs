import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import {
  CLIENT_RELEASE_MARKET_STATUSES,
  CLIENT_RELEASE_STATUSES,
  createEnterpriseAdminClientDownloadsService,
  EnterpriseAdminClientDownloadsServiceError,
  EnterpriseAdminClientDownloadsValidationError,
  parseClientChannel,
  parseClientRelease,
  parseClientReleaseRecord,
  parseDownloadGrant,
  parseReleaseArtifact,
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

const clientReleaseRecord = {
  id: 'release-1',
  releaseNo: 'REL-2026-001',
  listingId: 'listing-1',
  channelId: 'channel-stable',
  versionName: '2.4.0',
  versionCode: '240',
  buildNumber: '2401',
  releaseStatus: 'published',
  minimumOsVersion: '10.0',
  submittedAt: '2026-11-18T08:00:00Z',
  approvedAt: '2026-11-19T08:00:00Z',
  publishedAt: '2026-11-20T08:00:00Z',
  retiredAt: null,
  createdAt: '2026-11-17T08:00:00Z',
  updatedAt: '2026-11-20T08:00:00Z',
};

const artifactRecord = {
  id: 'artifact-1',
  artifactNo: 'ART-0001',
  releaseId: 'release-1',
  platform: 'windows',
  architecture: 'x86_64',
  packageFormat: 'msi',
  artifactStatus: 'verified',
  fileSizeBytes: '104857600',
  contentType: 'application/octet-stream',
  checksumSha256: 'abc123',
  minOsVersion: '10.0',
  createdAt: '2026-11-17T09:00:00Z',
  updatedAt: '2026-11-17T09:00:00Z',
};

const grantRecord = {
  id: 'grant-1',
  grantNo: 'DLG-0001',
  listingId: 'listing-1',
  releaseId: 'release-1',
  artifactId: 'artifact-1',
  grantStatus: 'consumed',
  grantReason: 'admin',
  expiresAt: '2026-11-29T08:05:00Z',
  consumedAt: '2026-11-29T08:00:01Z',
  downloadCount: 1,
  maxDownloadCount: 1,
  delivery: {
    downloadUrl: 'https://downloads.example.com/signed/artifact-1',
    downloadUrlExpiresAt: '2026-11-29T08:05:00Z',
    platform: 'windows',
    architecture: 'x86_64',
    packageFormat: 'msi',
    fileSizeBytes: '104857600',
    checksumSha256: 'abc123',
  },
};

function createFakeApis(options = {}) {
  const calls = {
    releases: [],
    channels: [],
    clientReleases: [],
    retrieve: [],
    artifacts: [],
    grants: [],
  };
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
    clientReleases: {
      async list(params, requestOptions) {
        calls.clientReleases.push({ params, requestOptions });
        if (options.clientReleasesError !== undefined) throw options.clientReleasesError;
        return options.clientReleasesPage ?? { items: [], pageInfo: emptyPageInfo };
      },
      async retrieve(releaseId, requestOptions) {
        calls.retrieve.push({ releaseId, requestOptions });
        if (options.retrieveError !== undefined) throw options.retrieveError;
        return options.retrieveItem ?? clientReleaseRecord;
      },
      artifacts: {
        async list(releaseId, params, requestOptions) {
          calls.artifacts.push({ releaseId, params, requestOptions });
          if (options.artifactsError !== undefined) throw options.artifactsError;
          return options.artifactsPage ?? { items: [], pageInfo: emptyPageInfo };
        },
      },
    },
    downloadGrants: {
      async create(body, params, requestOptions) {
        calls.grants.push({ body, params, requestOptions });
        if (options.grantError !== undefined) throw options.grantError;
        return options.grant ?? grantRecord;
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

test('maps one storefront release record with its lifecycle fields', async () => {
  const { apis, calls } = createFakeApis();
  const service = createEnterpriseAdminClientDownloadsService(apis);

  const page = await service.listClientReleases();
  assert.deepEqual(page.items, []);
  assert.deepEqual(calls.clientReleases[0].params, { pageSize: 20 });

  const record = parseClientReleaseRecord(clientReleaseRecord);
  assert.deepEqual(record, {
    id: 'release-1',
    releaseNo: 'REL-2026-001',
    listingId: 'listing-1',
    channelId: 'channel-stable',
    versionName: '2.4.0',
    versionCode: '240',
    buildNumber: '2401',
    releaseStatus: 'published',
    minimumOsVersion: '10.0',
    submittedAt: '2026-11-18T08:00:00Z',
    approvedAt: '2026-11-19T08:00:00Z',
    publishedAt: '2026-11-20T08:00:00Z',
    retiredAt: null,
    createdAt: '2026-11-17T08:00:00Z',
    updatedAt: '2026-11-20T08:00:00Z',
  });

  const detail = await service.retrieveClientRelease(' release-1 ');
  assert.deepEqual(detail, record);
  assert.deepEqual(calls.retrieve[0], { releaseId: 'release-1', requestOptions: undefined });
});

test('sends every storefront release filter and cursor through the generated client', async () => {
  const { apis, calls } = createFakeApis();
  const service = createEnterpriseAdminClientDownloadsService(apis);
  await service.listClientReleases({
    q: ' 2.4 ',
    status: 'published',
    platform: ' windows ',
    channelId: ' channel-stable ',
    listingId: ' listing-1 ',
    cursor: ' cursor-2 ',
    pageSize: 50,
  });

  assert.deepEqual(calls.clientReleases[0].params, {
    pageSize: 50,
    q: '2.4',
    status: 'published',
    platform: 'windows',
    channelId: 'channel-stable',
    listingId: 'listing-1',
    cursor: 'cursor-2',
  });
  assert.equal(calls.clientReleases[0].requestOptions, undefined);
});

test('omits all/blank storefront release filters and validates statuses', async () => {
  const { apis, calls } = createFakeApis();
  const service = createEnterpriseAdminClientDownloadsService(apis);
  await service.listClientReleases({
    status: 'all',
    q: '   ',
    platform: '',
    channelId: '',
    listingId: '  ',
    cursor: null,
  });
  assert.deepEqual(calls.clientReleases[0].params, { pageSize: 20 });

  await assert.rejects(
    service.listClientReleases({ status: 'archived' }),
    EnterpriseAdminClientDownloadsValidationError,
  );
  assert.deepEqual(CLIENT_RELEASE_STATUSES, [
    'draft',
    'submitted',
    'approved',
    'published',
    'retired',
  ]);
});

test('maps the release artifact inventory with server pagination', async () => {
  const { apis, calls } = createFakeApis({
    artifactsPage: {
      items: [artifactRecord],
      pageInfo: { mode: 'cursor', pageSize: 100, hasMore: true, nextCursor: 'artifact-2' },
    },
  });
  const service = createEnterpriseAdminClientDownloadsService(apis);
  const page = await service.listReleaseArtifacts(' release-1 ', {
    pageSize: 100,
    cursor: ' artifact-cursor ',
  });

  assert.deepEqual(page.items, [{
    id: 'artifact-1',
    artifactNo: 'ART-0001',
    releaseId: 'release-1',
    platform: 'windows',
    architecture: 'x86_64',
    packageFormat: 'msi',
    artifactStatus: 'verified',
    fileSizeBytes: '104857600',
    contentType: 'application/octet-stream',
    checksumSha256: 'abc123',
    minOsVersion: '10.0',
    createdAt: '2026-11-17T09:00:00Z',
    updatedAt: '2026-11-17T09:00:00Z',
  }]);
  assert.deepEqual(page.pageInfo, {
    mode: 'cursor',
    pageSize: 100,
    totalItems: null,
    hasMore: true,
    nextCursor: 'artifact-2',
  });
  assert.deepEqual(calls.artifacts[0], {
    releaseId: 'release-1',
    params: { pageSize: 100, cursor: 'artifact-cursor' },
    requestOptions: undefined,
  });
  assert.deepEqual(parseReleaseArtifact(artifactRecord), page.items[0]);
});

test('requests an admin download grant and maps the server-issued URL', async () => {
  const { apis, calls } = createFakeApis();
  const service = createEnterpriseAdminClientDownloadsService(apis);

  const grant = await service.createDownloadGrant({
    artifactId: ' artifact-1 ',
    idempotencyKey: ' key-1 ',
  });

  assert.deepEqual(calls.grants[0], {
    body: { artifactId: 'artifact-1' },
    params: { idempotencyKey: 'key-1' },
    requestOptions: undefined,
  });
  assert.equal(grant.grantReason, 'admin');
  assert.equal(grant.grantStatus, 'consumed');
  assert.equal(grant.maxDownloadCount, 1);
  assert.equal(grant.delivery.downloadUrl, 'https://downloads.example.com/signed/artifact-1');
  assert.equal(grant.delivery.checksumSha256, 'abc123');
  assert.equal(grant.delivery.platform, 'windows');
  assert.deepEqual(parseDownloadGrant(grantRecord), grant);
});

test('generates an idempotency key when the caller omits it', async () => {
  const { apis, calls } = createFakeApis();
  const service = createEnterpriseAdminClientDownloadsService(apis);
  await service.createDownloadGrant({ artifactId: 'artifact-1' });
  const generated = calls.grants[0].params.idempotencyKey;
  assert.equal(typeof generated, 'string');
  assert.ok(generated.length >= 8);
});

test('forwards abort signals through every generated request option', async () => {
  const { apis, calls } = createFakeApis();
  const service = createEnterpriseAdminClientDownloadsService(apis);
  const controller = new AbortController();
  await service.listReleases({ signal: controller.signal });
  await service.listClientReleases({ signal: controller.signal });
  await service.retrieveClientRelease('release-1', controller.signal);
  await service.listReleaseArtifacts('release-1', { signal: controller.signal });
  await service.createDownloadGrant({ artifactId: 'artifact-1', signal: controller.signal });
  assert.equal(calls.releases[0].requestOptions.signal, controller.signal);
  assert.equal(calls.clientReleases[0].requestOptions.signal, controller.signal);
  assert.equal(calls.retrieve[0].requestOptions.signal, controller.signal);
  assert.equal(calls.artifacts[0].requestOptions.signal, controller.signal);
  assert.equal(calls.grants[0].requestOptions.signal, controller.signal);
});

test('rejects invalid page sizes and blank identifiers', async () => {
  const { apis } = createFakeApis();
  const service = createEnterpriseAdminClientDownloadsService(apis);
  await assert.rejects(
    service.listReleases({ pageSize: 0 }),
    EnterpriseAdminClientDownloadsValidationError,
  );
  await assert.rejects(
    service.listClientReleases({ pageSize: 201 }),
    EnterpriseAdminClientDownloadsValidationError,
  );
  await assert.rejects(
    service.listReleaseArtifacts('   '),
    EnterpriseAdminClientDownloadsValidationError,
  );
  await assert.rejects(
    service.retrieveClientRelease(''),
    EnterpriseAdminClientDownloadsValidationError,
  );
  await assert.rejects(
    service.createDownloadGrant({ artifactId: '   ' }),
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
    clientReleasesPage: {
      items: [clientReleaseRecord],
      pageInfo: {
        mode: 'cursor',
        pageSize: 50,
        totalItems: '7',
        hasMore: false,
        nextCursor: null,
      },
    },
  });
  const service = createEnterpriseAdminClientDownloadsService(apis);
  const marketPage = await service.listReleases({ pageSize: 50 });
  assert.equal(marketPage.pageInfo.totalItems, 42);
  assert.equal(marketPage.pageInfo.pageSize, 50);
  const clientPage = await service.listClientReleases({ pageSize: 50 });
  assert.equal(clientPage.pageInfo.totalItems, 7);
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
    for (const optionKey of ['releasesError', 'clientReleasesError', 'retrieveError', 'artifactsError', 'grantError']) {
      const { apis } = createFakeApis({ [optionKey]: thrown });
      const service = createEnterpriseAdminClientDownloadsService(apis);
      const operation = optionKey === 'releasesError'
        ? () => service.listReleases()
        : optionKey === 'clientReleasesError'
          ? () => service.listClientReleases()
          : optionKey === 'retrieveError'
            ? () => service.retrieveClientRelease('release-1')
            : optionKey === 'artifactsError'
              ? () => service.listReleaseArtifacts('release-1')
              : () => service.createDownloadGrant({ artifactId: 'artifact-1' });
      await assert.rejects(operation(), (error) => {
        assert.ok(error instanceof EnterpriseAdminClientDownloadsServiceError, `${expectedCode}: typed error`);
        assert.equal(error.code, expectedCode);
        return true;
      });
    }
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
  assert.throws(
    () => parseClientReleaseRecord({ ...clientReleaseRecord, releaseStatus: 'archived' }),
    EnterpriseAdminClientDownloadsValidationError,
  );
  assert.throws(
    () => parseClientReleaseRecord({ ...clientReleaseRecord, versionCode: '' }),
    EnterpriseAdminClientDownloadsValidationError,
  );
  assert.throws(
    () => parseReleaseArtifact({ ...artifactRecord, checksumSha256: '' }),
    EnterpriseAdminClientDownloadsValidationError,
  );
  assert.throws(
    () => parseDownloadGrant({ ...grantRecord, delivery: {} }),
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
  for (const clientReleasesPage of cases) {
    const { apis } = createFakeApis({ clientReleasesPage });
    const service = createEnterpriseAdminClientDownloadsService(apis);
    await assert.rejects(
      service.listClientReleases(),
      EnterpriseAdminClientDownloadsValidationError,
    );
  }
});

test('publishes exactly the six verified backend operations', () => {
  const { apis } = createFakeApis();
  const service = createEnterpriseAdminClientDownloadsService(apis);
  assert.deepEqual(Object.keys(service).sort(), [
    'createDownloadGrant',
    'listChannels',
    'listClientReleases',
    'listReleaseArtifacts',
    'listReleases',
    'retrieveClientRelease',
  ]);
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
    // The only download location the console may render is the URL issued by
    // `appstore.downloadGrants.create`; a locally assembled URL is forbidden.
    assert.doesNotMatch(
      source,
      /new URL\(|https?:\/\/\$\{|`https?:\/\/|\.origin\s*\+|location\.origin/u,
      `${relativePath}: client-side download URL construction is forbidden`,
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
    [
      '@sdkwork/appstore-backend-sdk',
      '@sdkwork/enterprise-admin-pc-core',
      '@sdkwork/enterprise-admin-pc-ui',
    ],
  );
});

test('client-downloads i18n catalogs are complete, localized, and locale-parity checked', () => {
  const zhKeys = Object.keys(clientDownloadsZhCn).sort();
  const enKeys = Object.keys(clientDownloadsEnUs).sort();
  assert.deepEqual(enKeys, zhKeys);
  assert.ok(zhKeys.length >= 90);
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
  assert.equal(manifest.exports['./applications'].import, './src/pages/AdminApplicationsPage.tsx');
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
  assert.deepEqual(spec.contracts.publicExports, ['.', './page', './applications']);
});
