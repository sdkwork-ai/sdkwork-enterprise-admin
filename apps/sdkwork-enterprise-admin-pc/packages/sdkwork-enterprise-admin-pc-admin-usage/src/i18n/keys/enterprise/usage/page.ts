import type { ConsoleLocale } from '@sdkwork/enterprise-admin-pc-core';

/** Console locale supported by the usage pages. */
export type UsageLocale = ConsoleLocale;

/** Localized copy for the usage pages. All user-facing usage copy lives in the locale catalogs. */
export interface UsageMessages {
  readonly locale: UsageLocale;
  readonly eyebrow: string;

  readonly memberUsageTitle: string;
  readonly memberUsageDescription: string;
  readonly organizationUsageTitle: string;
  readonly organizationUsageDescription: string;
  readonly applicationUsageTitle: string;
  readonly applicationUsageDescription: string;
  readonly usageDetailsTitle: string;
  readonly usageDetailsDescription: string;
  readonly analyticsTitle: string;
  readonly analyticsDescription: string;
  readonly analyticsDetailsTitle: string;
  readonly analyticsDetailsDescription: string;

  readonly summaryAriaLabel: string;
  readonly totalTurns: string;
  readonly totalSessions: string;
  readonly inputTokens: string;
  readonly outputTokens: string;
  readonly totalTokens: string;
  readonly cost: string;
  readonly summaryHint: string;
  readonly notReported: string;

  readonly filtersAriaLabel: string;
  readonly fromDate: string;
  readonly toDate: string;
  readonly agentId: string;
  readonly agentIdPlaceholder: string;
  readonly modelId: string;
  readonly modelIdPlaceholder: string;
  readonly userId: string;
  readonly userIdPlaceholder: string;
  readonly departmentId: string;
  readonly departmentIdPlaceholder: string;
  readonly applicationId: string;
  readonly applicationIdPlaceholder: string;
  readonly applyFilters: string;
  readonly resetFilters: string;

  readonly loadingSummary: string;
  readonly loadFailed: string;
  readonly retry: string;
  readonly empty: string;
  readonly emptyHint: string;
  readonly noResults: string;
  readonly noResultsHint: string;
  readonly truncated: string;

  readonly memberColumn: string;
  readonly departmentColumn: string;
  readonly applicationColumn: string;
  readonly turnsColumn: string;
  readonly tokensColumn: string;
  readonly shareColumn: string;
  readonly unattributed: string;
  readonly aggregationFromRecords: string;
  readonly compositionFromDirectory: string;
  readonly departmentDirectoryUnavailable: string;

  readonly occurredAt: string;
  readonly user: string;
  readonly department: string;
  readonly agent: string;
  readonly application: string;
  readonly model: string;
  readonly tokens: string;
  readonly records: string;
  readonly showingRecords: string;
  readonly noMoreRecords: string;
  readonly loadMore: string;
  readonly loadingMore: string;
  readonly exportRecords: string;
  readonly exportingRecords: string;
  readonly exportTruncated: string;
  readonly exportReady: string;

  readonly dailySeries: string;
  readonly dailySeriesHint: string;
  readonly dailyDate: string;
  readonly topAgents: string;
  readonly topModels: string;
  readonly noSeries: string;
  readonly noLeaderboard: string;
  readonly windowNote: string;

  readonly dimension: string;
  readonly dimensionUser: string;
  readonly dimensionDepartment: string;
  readonly dimensionApplication: string;

  readonly authRequired: string;
  readonly permissionDenied: string;
  readonly notFound: string;
  readonly validationFailed: string;
  readonly conflict: string;
  readonly networkFailed: string;
  readonly timeout: string;
  readonly serverFailed: string;
  readonly operationFailed: string;
  readonly close: string;
}
