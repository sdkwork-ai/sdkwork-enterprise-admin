import type { EnterpriseAdminSupplierProtocolCode } from './enterpriseAdminModelGroupsService.ts';
import { ENTERPRISE_ADMIN_VENDOR_CATALOG_MATRIX } from './vendorCatalogMatrix.generated.ts';
import type {
  EnterpriseAdminVendorCatalogEntry,
  EnterpriseAdminVendorCatalogProtocolCode,
  EnterpriseAdminVendorCatalogRegionCode,
  EnterpriseAdminVendorCatalogRegionEntry,
} from './enterpriseAdminVendorCatalog.types.ts';

/**
 * Vendor × region official-endpoint lookups for the supplier dialog.
 *
 * ---------------------------------------------------------------------------
 * Where the data comes from
 * ---------------------------------------------------------------------------
 * The sdkwork-models catalog is the single authority for "which LLM API
 * protocols does this vendor's official API speak, and at which Base URL".
 * `scripts/generate-enterprise-admin-vendor-catalog.mjs` joins that catalog's
 * `protocolBaseUrls` / `nativeApiBaseUrl` / `websiteUrl` / `docsUrl` into the
 * generated matrix this module reads. Nothing here restates a host: a catalog
 * change reaches the console through `--write`, and `--check` fails on a
 * stale matrix instead of silently serving old endpoints.
 *
 * The live models-backend vendor list remains the authority for which vendors
 * exist and which protocol codes each declares (`supportedProtocols`); this
 * matrix only supplies the official default Base URLs and link defaults.
 *
 * Lookups distinguish "vendor not described by the catalog" (`null` /
 * `undefined`: leave the operator unrestricted) from "described, publishes no
 * LLM API protocol" (empty set: a positive statement, mirrored in the form as
 * an explanation instead of a silent empty protocol list).
 */

export type {
  EnterpriseAdminVendorCatalogEntry,
  EnterpriseAdminVendorCatalogMatrix,
  EnterpriseAdminVendorCatalogProtocolCode,
  EnterpriseAdminVendorCatalogRegionCode,
  EnterpriseAdminVendorCatalogRegionEntry,
} from './enterpriseAdminVendorCatalog.types.ts';

const FORM_PROTOCOLS: readonly EnterpriseAdminSupplierProtocolCode[] = [
  'openai_chat_completions',
  'openai_responses',
  'anthropic_messages',
];

/**
 * Catalog protocol code -> the supplier contract's `LlmProtocolCode`.
 *
 * The catalog names the OpenAI Chat Completions compatible face
 * `openai_compatible`; the supplier contract names the same routing surface
 * `openai_chat_completions`. Any other catalog code (`google_gemini`,
 * `vendor_native`) has no supplier protocol and is deliberately not projected.
 */
export const ENTERPRISE_ADMIN_CATALOG_PROTOCOL_CODES: Readonly<Record<string, EnterpriseAdminSupplierProtocolCode>> = {
  openai_compatible: 'openai_chat_completions',
  openai_responses: 'openai_responses',
  anthropic_messages: 'anthropic_messages',
};

/** Map a catalog/backend protocol code onto the supplier form code, when one exists. */
export function mapEnterpriseAdminCatalogProtocol(
  protocolCode: string,
): EnterpriseAdminSupplierProtocolCode | undefined {
  return ENTERPRISE_ADMIN_CATALOG_PROTOCOL_CODES[protocolCode];
}

/** Region selector values that mean the mainland-China market half. */
const CN_REGION_ALIASES: readonly string[] = ['cn', 'china', 'mainland', 'china_mainland', 'zh'];

/** Collapse any catalog/DB region value onto the two halves the catalog publishes. */
export function normalizeEnterpriseAdminVendorRegion(
  regionCode: string | null | undefined,
): EnterpriseAdminVendorCatalogRegionCode {
  const normalized = (regionCode ?? '').trim().toLowerCase();
  return CN_REGION_ALIASES.includes(normalized) ? 'cn' : 'global';
}

/** The generated entry for a catalog vendor code, or undefined when undescribed. */
export function enterpriseAdminVendorCatalogEntry(
  vendorCode: string | null | undefined,
): EnterpriseAdminVendorCatalogEntry | undefined {
  if (vendorCode === null || vendorCode === undefined || vendorCode.trim().length === 0) return undefined;
  return ENTERPRISE_ADMIN_VENDOR_CATALOG_MATRIX[vendorCode.trim()];
}

/**
 * Region lookup.
 *
 * The requested region wins. A fallback to the vendor's other region is
 * allowed ONLY when the catalog publishes that vendor in a single region,
 * which is how mainland-only vendors (StepFun, Zhipu, Tencent, Baidu,
 * Meituan) still resolve for an operator whose selector sits on `global`.
 * A vendor published in BOTH regions is never substituted: Alibaba's cn and
 * global hosts serve different credentials, so prefilling the wrong half
 * would silently produce a supplier that cannot authenticate.
 */
function enterpriseAdminVendorRegionEntry(
  vendorCode: string | null | undefined,
  regionCode: string | null | undefined,
): { readonly region: EnterpriseAdminVendorCatalogRegionCode; readonly entry: EnterpriseAdminVendorCatalogRegionEntry } | undefined {
  const entry = enterpriseAdminVendorCatalogEntry(vendorCode);
  if (entry === undefined) return undefined;
  const region = normalizeEnterpriseAdminVendorRegion(regionCode);
  const exact = entry.regions[region];
  if (exact !== undefined) return { region, entry: exact };
  const published = Object.keys(entry.regions) as EnterpriseAdminVendorCatalogRegionCode[];
  if (published.length === 1) {
    const only = published[0] as EnterpriseAdminVendorCatalogRegionCode;
    return { region: only, entry: entry.regions[only] as EnterpriseAdminVendorCatalogRegionEntry };
  }
  return undefined;
}

/**
 * The LLM API protocols the catalog declares for this vendor, across both
 * regions.
 *
 * `null`  — the catalog does not describe this vendor; leave the operator free.
 * `[]`    — the vendor publishes no LLM API protocol at all.
 * `[...]` — exactly these protocols; the form auto-checks them.
 */
export function enterpriseAdminVendorSupportedProtocols(
  vendorCode: string | null | undefined,
): readonly EnterpriseAdminSupplierProtocolCode[] | null {
  const entry = enterpriseAdminVendorCatalogEntry(vendorCode);
  if (entry === undefined) return null;
  const codes = new Set<EnterpriseAdminVendorCatalogProtocolCode>();
  for (const regionEntry of Object.values(entry.regions)) {
    for (const code of Object.keys(regionEntry.protocols) as EnterpriseAdminVendorCatalogProtocolCode[]) {
      codes.add(code);
    }
  }
  return FORM_PROTOCOLS.filter((code) => codes.has(code));
}

export interface EnterpriseAdminVendorProtocolDefaultUrl {
  readonly baseUrl: string;
  readonly region: EnterpriseAdminVendorCatalogRegionCode;
}

/** Official default Base URL of one protocol, or undefined when the catalog publishes none. */
export function resolveEnterpriseAdminVendorProtocolDefaultUrl(
  vendorCode: string | null | undefined,
  regionCode: string | null | undefined,
  protocolCode: EnterpriseAdminSupplierProtocolCode,
): EnterpriseAdminVendorProtocolDefaultUrl | undefined {
  const resolved = enterpriseAdminVendorRegionEntry(vendorCode, regionCode);
  const baseUrl = resolved?.entry.protocols[protocolCode];
  if (resolved === undefined || baseUrl === undefined) return undefined;
  return { baseUrl, region: resolved.region };
}

/** Official default Base URL of the vendor's own native API surface, when published. */
export function enterpriseAdminVendorNativeBaseUrl(
  vendorCode: string | null | undefined,
  regionCode: string | null | undefined,
): string | undefined {
  return enterpriseAdminVendorRegionEntry(vendorCode, regionCode)?.entry.nativeBaseUrl;
}

/**
 * The Base URL to prefill the supplier's non-LLM "default Base URL" with: the
 * vendor's native host when it publishes one, otherwise the vendor's primary
 * LLM protocol endpoint. Undefined when the catalog publishes neither.
 */
export function enterpriseAdminVendorDefaultBaseUrl(
  vendorCode: string | null | undefined,
  regionCode: string | null | undefined,
): string | undefined {
  const native = enterpriseAdminVendorNativeBaseUrl(vendorCode, regionCode);
  if (native !== undefined) return native;
  for (const protocolCode of FORM_PROTOCOLS) {
    const resolved = resolveEnterpriseAdminVendorProtocolDefaultUrl(vendorCode, regionCode, protocolCode);
    if (resolved !== undefined) return resolved.baseUrl;
  }
  return undefined;
}

/** Official website/docs links the catalog records for this vendor/region. */
export function enterpriseAdminVendorRegionLinks(
  vendorCode: string | null | undefined,
  regionCode: string | null | undefined,
): { readonly websiteUrl: string | undefined; readonly docsUrl: string | undefined } {
  const resolved = enterpriseAdminVendorRegionEntry(vendorCode, regionCode);
  return {
    websiteUrl: resolved?.entry.websiteUrl,
    docsUrl: resolved?.entry.docsUrl,
  };
}
