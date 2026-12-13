// Generates the enterprise-admin vendor catalog matrix consumed by the
// /models supplier dialog (official-vendor protocol/base-URL presets).
//
// Source of truth: the sibling sdkwork-models catalog
//   ../sdkwork-models/models/<vendor>/<region>/vendor.json
//     protocolBaseUrls -> regions[<region>].protocols[<formProtocolCode>]
//     nativeApiBaseUrl -> regions[<region>].nativeBaseUrl
//     websiteUrl / docsUrl -> regions[<region>].websiteUrl / docsUrl
//
// The catalog protocol `openai_compatible` names the same routing surface the
// cloudrouter supplier contract calls `openai_chat_completions`; the other
// two codes are identical in both vocabularies. `google_gemini` and
// `vendor_native` have no supplier-form protocol and are not projected.
//
// Usage (from the repository root):
//   node scripts/generate-enterprise-admin-vendor-catalog.mjs --write
//   node scripts/generate-enterprise-admin-vendor-catalog.mjs --check
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), '..');
const catalogRoot = join(repoRoot, '..', 'sdkwork-models', 'models');
const outputPath = join(
  repoRoot,
  'apps/sdkwork-enterprise-admin-pc/packages/sdkwork-enterprise-admin-pc-admin-models/src/services/vendorCatalogMatrix.generated.ts',
);

const CATALOG_TO_FORM_PROTOCOL = {
  openai_compatible: 'openai_chat_completions',
  openai_responses: 'openai_responses',
  anthropic_messages: 'anthropic_messages',
};
const FORM_PROTOCOL_ORDER = ['openai_chat_completions', 'openai_responses', 'anthropic_messages'];
const FORM_REGIONS = ['cn', 'global'];

/**
 * How the cloudrouter transport turns a stored Base URL into the dialed URL:
 * the OpenAI faces strip a trailing `/v1` from the inbound path before
 * appending the operation path; the Anthropic face appends `/v1/messages`
 * verbatim. A stored Anthropic base URL that already ends in `/v1` therefore
 * dials `/v1/v1/messages`. The generator rejects any matrix entry whose
 * composed URL duplicates a version segment or contains an empty segment.
 */
const OPERATION_PATH = {
  openai_chat_completions: { path: '/chat/completions', stripsVersionPrefix: true },
  openai_responses: { path: '/responses', stripsVersionPrefix: true },
  anthropic_messages: { path: '/v1/messages', stripsVersionPrefix: false },
};

function dialShapeProblem(formProtocol, baseUrl) {
  const spec = OPERATION_PATH[formProtocol];
  if (!spec) return `unknown form protocol ${formProtocol}`;
  let path = spec.path;
  let basePath = '';
  try {
    basePath = new URL(baseUrl).pathname.replace(/\/+$/u, '');
  } catch {
    return `cannot parse Base URL ${JSON.stringify(baseUrl)}`;
  }
  if (spec.stripsVersionPrefix && (basePath === '/v1' || basePath.endsWith('/v1'))) {
    path = path.replace(/^\/v1(?=\/)/u, '') || path;
  }
  const dialed = `${baseUrl.replace(/\/+$/u, '')}${path}`;
  const dialedPath = new URL(dialed).pathname;
  const duplicated = dialedPath.match(/\/(v\d+[a-z]*)\/\1\//u);
  if (duplicated) {
    return `the router would dial ${dialed}: the version segment "${duplicated[1]}" appears twice`;
  }
  if (dialedPath.includes('//')) return `the router would dial ${dialed}, which has an empty path segment`;
  return null;
}

function endpointToBaseUrl(endpoint) {
  if (typeof endpoint?.host !== 'string' || typeof endpoint?.pathPrefix !== 'string') return null;
  if (endpoint.host.trim().length === 0) return null;
  return `https://${endpoint.host}${endpoint.pathPrefix.replace(/\/+$/u, '')}`;
}

function buildMatrix() {
  if (!existsSync(catalogRoot)) {
    throw new Error(`sdkwork-models catalog not found at ${catalogRoot}; the sibling repository must be checked out next to this one.`);
  }
  const matrix = {};
  const problems = [];
  for (const vendorDir of readdirSync(catalogRoot, { withFileTypes: true })) {
    if (!vendorDir.isDirectory()) continue;
    const vendorRoot = join(catalogRoot, vendorDir.name);
    for (const region of FORM_REGIONS) {
      const vendorFile = join(vendorRoot, region, 'vendor.json');
      if (!existsSync(vendorFile)) continue;
      const vendor = JSON.parse(readFileSync(vendorFile, 'utf8'));
      const vendorCode = typeof vendor.vendorCode === 'string' && vendor.vendorCode.length > 0 ? vendor.vendorCode : vendorDir.name;
      const entry = (matrix[vendorCode] ??= { regions: {} });
      const regionEntry = { protocols: {} };
      for (const [catalogCode, formCode] of Object.entries(CATALOG_TO_FORM_PROTOCOL)) {
        const baseUrl = endpointToBaseUrl(vendor.protocolBaseUrls?.[catalogCode]);
        if (baseUrl === null) continue;
        const problem = dialShapeProblem(formCode, baseUrl);
        if (problem !== null) problems.push(`${vendorCode}/${region} ${formCode}: ${problem}`);
        regionEntry.protocols[formCode] = baseUrl;
      }
      const nativeBaseUrl = endpointToBaseUrl(vendor.nativeApiBaseUrl);
      if (nativeBaseUrl !== null) regionEntry.nativeBaseUrl = nativeBaseUrl;
      if (typeof vendor.websiteUrl === 'string' && vendor.websiteUrl.length > 0) regionEntry.websiteUrl = vendor.websiteUrl;
      if (typeof vendor.docsUrl === 'string' && vendor.docsUrl.length > 0) regionEntry.docsUrl = vendor.docsUrl;
      entry.regions[region] = regionEntry;
    }
  }
  if (problems.length > 0) {
    throw new Error(`vendor catalog matrix would dial malformed URLs:\n${problems.join('\n')}`);
  }
  return matrix;
}

function orderedProtocols(protocols) {
  const ordered = {};
  for (const code of FORM_PROTOCOL_ORDER) {
    if (protocols[code] !== undefined) ordered[code] = protocols[code];
  }
  return ordered;
}

function render(matrix) {
  const sorted = {};
  for (const vendorCode of Object.keys(matrix).sort()) {
    const regions = {};
    for (const region of FORM_REGIONS) {
      const regionEntry = matrix[vendorCode].regions[region];
      if (regionEntry === undefined) continue;
      const rendered = { protocols: orderedProtocols(regionEntry.protocols) };
      if (regionEntry.nativeBaseUrl !== undefined) rendered.nativeBaseUrl = regionEntry.nativeBaseUrl;
      if (regionEntry.websiteUrl !== undefined) rendered.websiteUrl = regionEntry.websiteUrl;
      if (regionEntry.docsUrl !== undefined) rendered.docsUrl = regionEntry.docsUrl;
      regions[region] = rendered;
    }
    sorted[vendorCode] = { regions };
  }
  return [
    '// GENERATED FILE — DO NOT EDIT BY HAND.',
    '//',
    '// Source of truth: sdkwork-models `models/<vendor>/<region>/vendor.json`',
    '//   protocolBaseUrls -> regions[<region>].protocols[<formProtocolCode>]',
    '//   nativeApiBaseUrl -> regions[<region>].nativeBaseUrl',
    '//   websiteUrl / docsUrl -> regions[<region>].websiteUrl / docsUrl',
    '//',
    '// Regenerate with: node scripts/generate-enterprise-admin-vendor-catalog.mjs --write',
    '// Verify with:     node scripts/generate-enterprise-admin-vendor-catalog.mjs --check',
    '',
    "import type { EnterpriseAdminVendorCatalogMatrix } from './enterpriseAdminVendorCatalog.types.ts';",
    '',
    `export const ENTERPRISE_ADMIN_VENDOR_CATALOG_MATRIX: EnterpriseAdminVendorCatalogMatrix = ${JSON.stringify(sorted, null, 2)};`,
    '',
  ].join('\n');
}

const matrix = buildMatrix();
const expected = render(matrix);
const mode = process.argv.includes('--write') ? 'write' : 'check';
if (mode === 'write') {
  writeFileSync(outputPath, expected, 'utf8');
  console.log(`wrote ${outputPath} (${Object.keys(matrix).length} vendors)`);
} else {
  const actual = existsSync(outputPath) ? readFileSync(outputPath, 'utf8') : '';
  if (actual !== expected) {
    console.error(`vendor catalog matrix is stale: ${outputPath}`);
    console.error('regenerate with: node scripts/generate-enterprise-admin-vendor-catalog.mjs --write');
    process.exit(1);
  }
  console.log(`vendor catalog matrix is current (${Object.keys(matrix).length} vendors)`);
}
