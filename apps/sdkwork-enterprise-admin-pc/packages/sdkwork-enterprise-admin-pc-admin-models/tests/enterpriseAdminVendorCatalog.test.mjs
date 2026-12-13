import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  enterpriseAdminVendorCatalogEntry,
  enterpriseAdminVendorDefaultBaseUrl,
  enterpriseAdminVendorSupportedProtocols,
  mapEnterpriseAdminCatalogProtocol,
  normalizeEnterpriseAdminVendorRegion,
  resolveEnterpriseAdminVendorProtocolDefaultUrl,
} from '../src/services/enterpriseAdminVendorCatalog.ts';
import { ENTERPRISE_ADMIN_VENDOR_CATALOG_MATRIX } from '../src/services/vendorCatalogMatrix.generated.ts';

test('catalog protocol codes map onto the three supplier protocols only', () => {
  assert.equal(mapEnterpriseAdminCatalogProtocol('openai_compatible'), 'openai_chat_completions');
  assert.equal(mapEnterpriseAdminCatalogProtocol('openai_responses'), 'openai_responses');
  assert.equal(mapEnterpriseAdminCatalogProtocol('anthropic_messages'), 'anthropic_messages');
  assert.equal(mapEnterpriseAdminCatalogProtocol('google_gemini'), undefined);
  assert.equal(mapEnterpriseAdminCatalogProtocol('vendor_native'), undefined);
});

test('region normalization collapses aliases onto cn/global', () => {
  assert.equal(normalizeEnterpriseAdminVendorRegion('cn'), 'cn');
  assert.equal(normalizeEnterpriseAdminVendorRegion('CN'), 'cn');
  assert.equal(normalizeEnterpriseAdminVendorRegion('china_mainland'), 'cn');
  assert.equal(normalizeEnterpriseAdminVendorRegion('global'), 'global');
  assert.equal(normalizeEnterpriseAdminVendorRegion(''), 'global');
  assert.equal(normalizeEnterpriseAdminVendorRegion(null), 'global');
  assert.equal(normalizeEnterpriseAdminVendorRegion('us'), 'global');
});

test('official defaults resolve per vendor, protocol, and region', () => {
  assert.deepEqual(enterpriseAdminVendorSupportedProtocols('openai'), [
    'openai_chat_completions',
    'openai_responses',
  ]);
  assert.equal(
    resolveEnterpriseAdminVendorProtocolDefaultUrl('openai', 'global', 'openai_chat_completions')?.baseUrl,
    'https://api.openai.com/v1',
  );
  assert.equal(
    resolveEnterpriseAdminVendorProtocolDefaultUrl('anthropic', '', 'anthropic_messages')?.baseUrl,
    'https://api.anthropic.com',
  );
  // DeepSeek documents its Responses face at the bare origin (no /v1 segment).
  assert.equal(
    resolveEnterpriseAdminVendorProtocolDefaultUrl('deepseek', 'cn', 'openai_responses')?.baseUrl,
    'https://api.deepseek.com',
  );
  assert.equal(
    resolveEnterpriseAdminVendorProtocolDefaultUrl('deepseek', 'cn', 'openai_chat_completions')?.baseUrl,
    'https://api.deepseek.com/v1',
  );
});

test('a vendor published in both regions is never substituted across regions', () => {
  assert.equal(
    resolveEnterpriseAdminVendorProtocolDefaultUrl('alibaba', 'cn', 'openai_chat_completions')?.baseUrl,
    'https://dashscope.aliyuncs.com/compatible-mode/v1',
  );
  assert.equal(
    resolveEnterpriseAdminVendorProtocolDefaultUrl('alibaba', 'global', 'openai_chat_completions')?.baseUrl,
    'https://dashscope-intl.aliyuncs.com/compatible-mode/v1',
  );
  // Unspecified region normalizes to global, matching the cn/global selector default.
  assert.equal(
    resolveEnterpriseAdminVendorProtocolDefaultUrl('alibaba', '', 'openai_chat_completions')?.baseUrl,
    'https://dashscope-intl.aliyuncs.com/compatible-mode/v1',
  );
});

test('a vendor published in a single region still resolves from the other selector half', () => {
  // Zhipu is mainland-only in the catalog; a `global` selector must not lose it.
  assert.equal(
    resolveEnterpriseAdminVendorProtocolDefaultUrl('zhipu', 'global', 'openai_chat_completions')?.baseUrl,
    'https://open.bigmodel.cn/api/paas/v4',
  );
  assert.equal(
    resolveEnterpriseAdminVendorProtocolDefaultUrl('zhipu', 'global', 'anthropic_messages')?.region,
    'cn',
  );
});

test('undescribed vendors stay unrestricted; described media vendors publish no LLM protocol', () => {
  assert.equal(enterpriseAdminVendorSupportedProtocols('not_a_vendor'), null);
  assert.equal(enterpriseAdminVendorSupportedProtocols(''), null);
  assert.equal(enterpriseAdminVendorSupportedProtocols(null), null);
  assert.deepEqual(enterpriseAdminVendorSupportedProtocols('kuaishou'), []);
  assert.equal(
    resolveEnterpriseAdminVendorProtocolDefaultUrl('not_a_vendor', 'global', 'openai_chat_completions'),
    undefined,
  );
  assert.equal(enterpriseAdminVendorCatalogEntry('openai')?.regions.global?.protocols.openai_responses, 'https://api.openai.com/v1');
  assert.equal(enterpriseAdminVendorDefaultBaseUrl('not_a_vendor', 'global'), undefined);
});

test('every generated default dials a well-formed URL under the transport rules', () => {
  const operationPath = {
    openai_chat_completions: { path: '/chat/completions', stripsVersionPrefix: true },
    openai_responses: { path: '/responses', stripsVersionPrefix: true },
    anthropic_messages: { path: '/v1/messages', stripsVersionPrefix: false },
  };
  for (const [vendorCode, entry] of Object.entries(ENTERPRISE_ADMIN_VENDOR_CATALOG_MATRIX)) {
    for (const [region, regionEntry] of Object.entries(entry.regions)) {
      for (const [protocolCode, baseUrl] of Object.entries(regionEntry.protocols)) {
        const spec = operationPath[protocolCode];
        assert.ok(spec, `${vendorCode}/${region} ${protocolCode} uses an unknown form protocol`);
        let path = spec.path;
        const basePath = new URL(baseUrl).pathname.replace(/\/+$/u, '');
        if (spec.stripsVersionPrefix && (basePath === '/v1' || basePath.endsWith('/v1'))) {
          path = path.replace(/^\/v1(?=\/)/u, '') || path;
        }
        const dialedPath = new URL(`${baseUrl.replace(/\/+$/u, '')}${path}`).pathname;
        assert.equal(/\/(v\d+[a-z]*)\/\1\//u.test(dialedPath), false, `${vendorCode}/${region} ${protocolCode} dials ${dialedPath} with a duplicated version segment`);
        assert.equal(dialedPath.includes('//'), false, `${vendorCode}/${region} ${protocolCode} dials ${dialedPath} with an empty segment`);
      }
    }
  }
});
