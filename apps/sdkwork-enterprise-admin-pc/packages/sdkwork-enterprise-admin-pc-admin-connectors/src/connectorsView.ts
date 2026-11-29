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
