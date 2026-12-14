import { formatConnectorsMessage, type ConnectorsLocale, type ConnectorsMessages } from './i18n.ts';

export type ConnectorsBadgeTone = 'active' | 'inactive' | 'pending' | 'error';

const UNKNOWN_TONES: ConnectorsBadgeTone = 'inactive';

export function transportLabel(value: string, messages: ConnectorsMessages): string {
  if (value === 'stdio') return messages.transportStdio;
  if (value === 'sse') return messages.transportSse;
  if (value === 'http') return messages.transportHttp;
  if (value === 'streamable-http') return messages.transportStreamableHttp;
  return formatConnectorsMessage(messages.unknownValue, { value });
}

export function visibilityLabel(value: string, messages: ConnectorsMessages): string {
  if (value === 'private') return messages.visibilityPrivate;
  if (value === 'tenant') return messages.visibilityTenant;
  if (value === 'organization') return messages.visibilityOrganization;
  if (value === 'public') return messages.visibilityPublic;
  return formatConnectorsMessage(messages.unknownValue, { value });
}

export function lifecycleLabel(value: string, messages: ConnectorsMessages): string {
  if (value === 'draft') return messages.lifecycleDraft;
  if (value === 'active') return messages.lifecycleActive;
  if (value === 'disabled') return messages.lifecycleDisabled;
  if (value === 'archived') return messages.lifecycleArchived;
  if (value === 'deleted') return messages.lifecycleDeleted;
  return formatConnectorsMessage(messages.unknownValue, { value });
}

export function publishLabel(value: string, messages: ConnectorsMessages): string {
  if (value === 'draft') return messages.publishDraft;
  if (value === 'published') return messages.publishPublished;
  if (value === 'deprecated') return messages.publishDeprecated;
  return formatConnectorsMessage(messages.unknownValue, { value });
}

export function healthLabel(value: string, messages: ConnectorsMessages): string {
  if (value === 'unknown') return messages.healthUnknown;
  if (value === 'healthy') return messages.healthHealthy;
  if (value === 'degraded') return messages.healthDegraded;
  if (value === 'unhealthy') return messages.healthUnhealthy;
  return formatConnectorsMessage(messages.unknownValue, { value });
}

export function authTypeLabel(value: string, messages: ConnectorsMessages): string {
  if (value === 'none') return messages.authNone;
  if (value === 'bearer') return messages.authBearer;
  if (value === 'api-key') return messages.authApiKey;
  if (value === 'oauth') return messages.authOAuth;
  return formatConnectorsMessage(messages.unknownValue, { value });
}

export function healthTone(value: string): ConnectorsBadgeTone {
  if (value === 'healthy') return 'active';
  if (value === 'degraded') return 'pending';
  if (value === 'unhealthy') return 'error';
  return UNKNOWN_TONES;
}

export function lifecycleTone(value: string): ConnectorsBadgeTone {
  if (value === 'active') return 'active';
  if (value === 'draft') return 'pending';
  if (value === 'deleted') return 'error';
  return UNKNOWN_TONES;
}

export function publishTone(value: string): ConnectorsBadgeTone {
  if (value === 'published') return 'active';
  if (value === 'draft') return 'pending';
  return UNKNOWN_TONES;
}

export function invocationTone(value: string): ConnectorsBadgeTone {
  const normalized = value.toLowerCase();
  if (normalized === 'succeeded' || normalized === 'success' || normalized === 'ok') return 'active';
  if (normalized === 'pending' || normalized === 'running') return 'pending';
  if (normalized === 'failed' || normalized === 'error' || normalized === 'denied') return 'error';
  return UNKNOWN_TONES;
}

/** Splits a comma/newline separated operator input into trimmed, de-duplicated entries. */
export function parseListInput(value: string): readonly string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const entry of value.split(/[,，\n]/u)) {
    const trimmed = entry.trim();
    if (trimmed.length === 0) continue;
    const key = trimmed.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(trimmed);
  }
  return result;
}

export function formatConnectorsDate(value: string | null, locale: ConnectorsLocale): string {
  if (value === null || value.trim().length === 0) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short' }).format(date);
}

export function formatConnectorsNumber(value: number, locale: ConnectorsLocale): string {
  return new Intl.NumberFormat(locale).format(value);
}

export function pageCount(total: number, pageSize: number): number {
  return Math.max(1, Math.ceil(total / Math.max(1, pageSize)));
}

/**
 * Client-preview taxonomy, mirroring the member client's markets rail in
 * sdkwork-birdcoder2 (`ui-sdkwork-markets` + the MCP connector panel): the
 * rail is All / Official / Recommended followed by these stable codes in this
 * order; a catalog category that resolves to none of them lands in `other`.
 */
export const CONNECTOR_PREVIEW_CATEGORY_CODES = [
  'enterprise-data',
  'finance-investment',
  'legal-compliance',
  'developer-tools',
  'office-collaboration',
  'research-analysis',
  'design-creative',
  'productivity',
  'other',
] as const;

export type ConnectorPreviewCategoryCode = (typeof CONNECTOR_PREVIEW_CATEGORY_CODES)[number];

/**
 * Stable-code aliases of the client taxonomy, verbatim from the member
 * client plus the catalog seed category codes (`enterprise`, `finance`,
 * `legal`). Keys are matched lower-cased and trimmed, so tenant category
 * names in either language resolve the same way the client resolves them.
 */
const CONNECTOR_PREVIEW_CATEGORY_ALIASES: Readonly<Record<string, ConnectorPreviewCategoryCode>> = {
  '\u4f01\u4e1a\u6570\u636e': 'enterprise-data',
  'company data': 'enterprise-data',
  'enterprise data': 'enterprise-data',
  'business data': 'enterprise-data',
  'company-data': 'enterprise-data',
  'enterprise-data': 'enterprise-data',
  'enterprise': 'enterprise-data',
  '\u91d1\u878d\u6570\u636e': 'finance-investment',
  '\u91d1\u878d\u6295\u8d44': 'finance-investment',
  '\u91d1\u878d\u884c\u60c5': 'finance-investment',
  'finance & investment': 'finance-investment',
  'finance and investment': 'finance-investment',
  'finance data': 'finance-investment',
  'finance-investment': 'finance-investment',
  'finance': 'finance-investment',
  '\u6cd5\u5f8b\u6570\u636e': 'legal-compliance',
  '\u6cd5\u5f8b\u5408\u89c4': 'legal-compliance',
  'legal & compliance': 'legal-compliance',
  'legal and compliance': 'legal-compliance',
  'legal data': 'legal-compliance',
  'legal-compliance': 'legal-compliance',
  'legal': 'legal-compliance',
  '\u5f00\u53d1\u5de5\u5177': 'developer-tools',
  'developer tools': 'developer-tools',
  'developer-tools': 'developer-tools',
  '\u529e\u516c\u534f\u4f5c': 'office-collaboration',
  'office & collaboration': 'office-collaboration',
  'office and collaboration': 'office-collaboration',
  'office collaboration': 'office-collaboration',
  'office-collaboration': 'office-collaboration',
  '\u8c03\u7814\u5206\u6790': 'research-analysis',
  'research & analysis': 'research-analysis',
  'research and analysis': 'research-analysis',
  'research-analysis': 'research-analysis',
  '\u8bbe\u8ba1\u521b\u610f': 'design-creative',
  'design & creative': 'design-creative',
  'design and creative': 'design-creative',
  'design-creative': 'design-creative',
  '\u6570\u636e\u91c7\u96c6': 'productivity',
  '\u6548\u7387\u5de5\u5177': 'productivity',
  'productivity': 'productivity',
  '\u901a\u7528\u5de5\u5177': 'other',
  '\u5176\u4ed6': 'other',
  'other': 'other',
};

/**
 * Resolves one server's tenant category to the client preview taxonomy:
 * the category code first, then the tenant category's display name, both
 * through the alias table. Unknown or missing categories land in `other`,
 * exactly like the member client's `categoryCode`.
 */
export function resolveConnectorPreviewCategory(
  categoryCode: string | null,
  categoryNameByCode: ReadonlyMap<string, string>,
): ConnectorPreviewCategoryCode {
  const candidates = [
    categoryCode ?? '',
    categoryCode !== null ? categoryNameByCode.get(categoryCode) ?? '' : '',
  ];
  for (const candidate of candidates) {
    const resolved = CONNECTOR_PREVIEW_CATEGORY_ALIASES[candidate.trim().toLowerCase()]
      ?? CONNECTOR_PREVIEW_CATEGORY_ALIASES[candidate.trim()];
    if (resolved !== undefined) return resolved;
  }
  return 'other';
}

/** The client storefront tile glyph: the first two characters of the name. */
export function connectorStorefrontInitials(name: string): string {
  return Array.from(name.trim()).slice(0, 2).join('').toUpperCase();
}

/** Stable tile tone for a connector name: a pure hash onto six theme washes. */
export function connectorStorefrontTone(name: string): number {
  let hash = 0;
  for (const character of name) hash = (hash * 31 + (character.codePointAt(0) ?? 0)) % 997;
  return hash % 6;
}

/** Whether an icon reference is a browser-loadable image (mirrors the client panel). */
export function isConnectorPreviewImageIcon(value: string | null): boolean {
  return value !== null && /^(?:https?:|data:image\/|\/)/u.test(value);
}
