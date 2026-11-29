import type { UsageMessages } from './i18n/manifest.ts';
import type { UsageLocale } from './i18n/manifest.ts';
import type {
  UsageDimension,
  UsageGroupedRow,
  UsageQuery,
  UsageRecordResult,
  UsageSummary,
} from './services/enterpriseAdminUsageService.ts';

/** Filter inputs offered by the usage pages. Date range inputs are always rendered. */
export type UsageFilterField = 'agent' | 'model' | 'user' | 'department' | 'application';

export interface UsageFilterValues {
  readonly from: string;
  readonly to: string;
  readonly agentId: string;
  readonly modelId: string;
  readonly userId: string;
  readonly departmentId: string;
  readonly applicationId: string;
}

export interface UsageMetric {
  readonly key: string;
  readonly label: string;
  readonly value: string;
  readonly hint: string;
}

export const USAGE_DIMENSIONS: readonly UsageDimension[] = ['user', 'department', 'application'];

export function createEmptyUsageFilterValues(): UsageFilterValues {
  return {
    from: '',
    to: '',
    agentId: '',
    modelId: '',
    userId: '',
    departmentId: '',
    applicationId: '',
  };
}

function dateInputToInstant(value: string, edge: 'start' | 'end'): string | null {
  const text = value.trim();
  if (text.length === 0) return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/u.exec(text);
  if (match === null) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (!Number.isSafeInteger(year) || !Number.isSafeInteger(month) || !Number.isSafeInteger(day)) return null;
  const date = edge === 'start'
    ? new Date(Date.UTC(year, month - 1, day))
    : new Date(Date.UTC(year, month - 1, day + 1));
  if (Number.isNaN(date.getTime())) return null;
  return date.toISOString();
}

/**
 * Converts the page-local date inputs into the inclusive-from / exclusive-to RFC 3339 window the
 * usage API expects. Empty inputs are omitted so the backend keeps its own default window.
 */
export function usageFiltersToQuery(values: UsageFilterValues): UsageQuery {
  const from = dateInputToInstant(values.from, 'start');
  const to = dateInputToInstant(values.to, 'end');
  const agentId = values.agentId.trim();
  const modelId = values.modelId.trim();
  const userId = values.userId.trim();
  const departmentId = values.departmentId.trim();
  const applicationId = values.applicationId.trim();
  return {
    ...(from !== null ? { from } : {}),
    ...(to !== null ? { to } : {}),
    ...(agentId.length > 0 ? { agentId } : {}),
    ...(modelId.length > 0 ? { modelId } : {}),
    ...(userId.length > 0 ? { userId } : {}),
    ...(departmentId.length > 0 ? { departmentId } : {}),
    ...(applicationId.length > 0 ? { applicationId } : {}),
  };
}

export function formatUsageNumber(locale: UsageLocale, value: number): string {
  return new Intl.NumberFormat(locale).format(value);
}

export function formatUsageShare(locale: UsageLocale, share: number): string {
  return new Intl.NumberFormat(locale, { style: 'percent', maximumFractionDigits: 1 }).format(share);
}

export function formatUsageTimestamp(locale: UsageLocale, value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? value
    : new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short' }).format(date);
}

export function formatUsageMessage(template: string, values: Readonly<Record<string, string | number>>): string {
  return Object.entries(values).reduce((text, [key, value]) => text.replaceAll(`{${key}}`, String(value)), template);
}

export function summaryMetrics(
  summary: UsageSummary | null,
  messages: UsageMessages,
  locale: UsageLocale,
): readonly UsageMetric[] {
  const format = (value: number | null): string => (value === null ? '—' : formatUsageNumber(locale, value));
  const hint = (value: number | null): string => (value === null ? messages.notReported : messages.summaryHint);
  const turns = summary?.turns ?? null;
  const tokens = summary?.tokens ?? null;
  const cost = summary?.cost ?? null;
  return [
    { key: 'turns', label: messages.totalTurns, value: format(turns), hint: hint(turns) },
    { key: 'tokens', label: messages.totalTokens, value: format(tokens?.total ?? null), hint: hint(tokens?.total ?? null) },
    { key: 'input', label: messages.inputTokens, value: format(tokens?.input ?? null), hint: hint(tokens?.input ?? null) },
    { key: 'output', label: messages.outputTokens, value: format(tokens?.output ?? null), hint: hint(tokens?.output ?? null) },
    { key: 'cost', label: messages.cost, value: format(cost), hint: hint(cost) },
  ];
}

export function dimensionColumnLabel(messages: UsageMessages, dimension: UsageDimension): string {
  if (dimension === 'department') return messages.departmentColumn;
  if (dimension === 'application') return messages.applicationColumn;
  return messages.memberColumn;
}

export function dimensionSwitchLabel(messages: UsageMessages, dimension: UsageDimension): string {
  if (dimension === 'department') return messages.dimensionDepartment;
  if (dimension === 'application') return messages.dimensionApplication;
  return messages.dimensionUser;
}

export function groupedRowLabel(row: UsageGroupedRow, messages: UsageMessages): string {
  return row.label ?? messages.unattributed;
}

export function hasMoreRecords(result: UsageRecordResult | null, loadedCount: number): boolean {
  if (result === null) return false;
  if (result.nextCursor !== null) return true;
  return result.total !== null && loadedCount < result.total;
}
