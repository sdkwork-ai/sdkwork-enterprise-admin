export type ObservabilityLocale = 'zh-CN' | 'en-US';

/**
 * Localized copy for the enterprise admin observability page.
 *
 * Every key is required in both locales; the service layer carries no user-facing text, so the
 * page can localize every state (loading, empty, filtered empty, error, detail) at render time.
 */
export interface ObservabilityMessages {
  readonly locale: ObservabilityLocale;
  readonly eyebrow: string;
  readonly title: string;
  readonly description: string;
  readonly refresh: string;

  readonly loading: string;
  readonly loadFailed: string;
  readonly retry: string;
  readonly close: string;
  readonly empty: string;
  readonly emptyHint: string;
  readonly noResults: string;
  readonly noResultsHint: string;
  readonly classFilteredEmpty: string;
  readonly classFilteredEmptyHint: string;

  readonly operationFailed: string;
  readonly invalidResponse: string;
  readonly authRequired: string;
  readonly permissionDenied: string;
  readonly notFound: string;
  readonly validationFailed: string;
  readonly conflict: string;
  readonly networkFailed: string;
  readonly timeout: string;
  readonly serverFailed: string;

  readonly filterFrom: string;
  readonly filterTo: string;
  readonly filterMethod: string;
  readonly methodAll: string;
  readonly filterStatusClass: string;
  readonly statusClassAll: string;
  readonly statusClass2xx: string;
  readonly statusClass3xx: string;
  readonly statusClass4xx: string;
  readonly statusClass5xx: string;
  readonly statusClassHint: string;
  readonly searchPath: string;
  readonly searchPathPlaceholder: string;
  readonly resetFilters: string;
  readonly dateRangeInvalid: string;

  readonly matchedTotal: string;
  readonly matchedTotalHint: string;
  readonly failuresTotal: string;
  readonly serverErrorsTotal: string;
  readonly averageDuration: string;
  readonly currentPageHint: string;
  readonly serverSummaryHint: string;
  readonly aggregateUnavailable: string;
  readonly durationServerHint: string;
  readonly durationNotPublished: string;
  readonly durationNoSamples: string;
  readonly durationUnavailable: string;

  readonly columnTime: string;
  readonly columnMethod: string;
  readonly columnPath: string;
  readonly columnApiSurface: string;
  readonly columnStatus: string;
  readonly columnDuration: string;
  readonly sortAscendingHint: string;
  readonly sortDescendingHint: string;
  readonly sortResetHint: string;
  readonly columnUser: string;
  readonly columnActions: string;

  readonly apiSurfaceOpenApi: string;
  readonly apiSurfaceAppApi: string;
  readonly apiSurfaceBackendApi: string;
  readonly apiSurfaceInternalApi: string;
  readonly apiSurfaceGatewayApi: string;
  readonly apiSurfaceUnknown: string;

  readonly openDetail: string;
  readonly detailTitle: string;
  readonly detailSubtitle: string;
  readonly detailLoading: string;
  readonly detailFailed: string;
  readonly detailRetry: string;
  readonly requestMetadata: string;
  readonly requestBody: string;
  readonly responseBody: string;
  readonly noBody: string;
  readonly fieldTraceId: string;
  readonly fieldRequestId: string;
  readonly fieldRowId: string;
  readonly fieldMethod: string;
  readonly fieldPath: string;
  readonly fieldApiSurface: string;
  readonly fieldStatus: string;
  readonly fieldDuration: string;
  readonly fieldOperationId: string;
  readonly fieldService: string;
  readonly fieldEnvironment: string;
  readonly fieldAuthMode: string;
  readonly fieldErrorCode: string;
  readonly fieldFailedStage: string;
  readonly fieldTenantId: string;
  readonly fieldUser: string;
  readonly fieldClientIp: string;
  readonly fieldCreatedAt: string;
  readonly fieldExpiresAt: string;

  readonly notAvailable: string;
  readonly milliseconds: string;
  readonly records: string;
  readonly pageSummary: string;
  readonly previousPage: string;
  readonly nextPage: string;
  readonly perPage: string;
  readonly jumpToPage: string;
  readonly goToPage: string;
}
