import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from 'react';
import type { ConsoleLocale } from '@sdkwork/enterprise-admin-pc-core';
import {
  EnterpriseAdminObservabilityServiceError,
  EnterpriseAdminObservabilityValidationError,
  type EnterpriseAdminObservabilityService,
  type EnterpriseAdminRequestApiSurface,
  type EnterpriseAdminRequestLog,
  type EnterpriseAdminRequestLogDetail,
  type EnterpriseAdminRequestLogFilterQuery,
  type EnterpriseAdminRequestLogListQuery,
  type EnterpriseAdminRequestLogPage,
  type EnterpriseAdminRequestLogSort,
  type EnterpriseAdminRequestLogSortField,
  type EnterpriseAdminRequestStatusSummary,
} from '../services/enterpriseAdminObservabilityService.ts';
import { messagesFor, type ObservabilityMessages } from '../i18n/manifest.ts';

export { messagesFor } from '../i18n/manifest.ts';
export type { ObservabilityLocale, ObservabilityMessages } from '../i18n/manifest.ts';

/** The request-log API returns at most 200 rows per page; the console renders 10. */
const DEFAULT_PAGE_SIZE = 20;
const PAGE_SIZES = [10, 20, 50, 100] as const;
const METHODS = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'] as const;
const STATUS_CLASSES = ['2xx', '3xx', '4xx', '5xx'] as const;

type StatusClass = (typeof STATUS_CLASSES)[number];
type StatusClassFilter = StatusClass | '';
type MessageIssue = { readonly key: keyof ObservabilityMessages } | { readonly reason: unknown };

export interface AdminObservabilityPageProps {
  readonly service: EnterpriseAdminObservabilityService;
  readonly locale: ConsoleLocale;
}

export function formatMessage(
  template: string,
  values: Readonly<Record<string, string | number>>,
): string {
  return Object.entries(values).reduce(
    (text, [key, value]) => text.replaceAll(`{${key}}`, String(value)),
    template,
  );
}

/** Status bucket used by the page filter, badges, and page-level counts. */
export function statusClassOf(statusCode: number | null): StatusClass | null {
  if (statusCode === null || statusCode < 200) return null;
  if (statusCode < 300) return '2xx';
  if (statusCode < 400) return '3xx';
  if (statusCode < 500) return '4xx';
  return '5xx';
}

interface ObservabilityFilters {
  readonly keyword: string;
  readonly method: string;
  readonly from: string;
  readonly to: string;
  readonly statusClass: StatusClassFilter;
}

/**
 * Filter subset sent to the owning request-log operations. The status class is
 * applied on the server by `requestLogs.list`; the status-summary operation is
 * deliberately queried without it so its counts describe every status class of
 * the active filter set.
 */
function filterQuery(
  filters: ObservabilityFilters,
  includeStatusClass: boolean,
): EnterpriseAdminRequestLogFilterQuery {
  return {
    ...(filters.keyword === '' ? {} : { keyword: filters.keyword }),
    ...(filters.method === '' ? {} : { method: filters.method }),
    ...(filters.from === '' ? {} : { from: filters.from }),
    ...(filters.to === '' ? {} : { to: filters.to }),
    ...(filters.statusClass === '' || !includeStatusClass ? {} : { statusClass: filters.statusClass }),
  };
}

/** Localized message for a typed transport failure; unknown reasons fall back honestly. */
export function observabilityFailure(reason: unknown, messages: ObservabilityMessages): string {
  if (reason instanceof EnterpriseAdminObservabilityServiceError) {
    const errors: Readonly<Record<EnterpriseAdminObservabilityServiceError['code'], string>> = {
      AUTH_REQUIRED: messages.authRequired,
      PERMISSION_DENIED: messages.permissionDenied,
      NOT_FOUND: messages.notFound,
      VALIDATION_FAILED: messages.validationFailed,
      CONFLICT: messages.conflict,
      NETWORK_FAILED: messages.networkFailed,
      TIMEOUT: messages.timeout,
      SERVER_FAILED: messages.serverFailed,
    };
    return errors[reason.code];
  }
  if (reason instanceof EnterpriseAdminObservabilityValidationError) {
    return messages.invalidResponse;
  }
  return messages.operationFailed;
}

export function issueMessage(issue: MessageIssue | null, messages: ObservabilityMessages): string {
  if (issue === null) return '';
  return 'reason' in issue ? observabilityFailure(issue.reason, messages) : messages[issue.key];
}

export function apiSurfaceLabel(
  surface: EnterpriseAdminRequestApiSurface,
  messages: ObservabilityMessages,
): string {
  const labels: Readonly<Record<EnterpriseAdminRequestApiSurface, string>> = {
    'open-api': messages.apiSurfaceOpenApi,
    'app-api': messages.apiSurfaceAppApi,
    'backend-api': messages.apiSurfaceBackendApi,
    'internal-api': messages.apiSurfaceInternalApi,
    'gateway-api': messages.apiSurfaceGatewayApi,
    unknown: messages.apiSurfaceUnknown,
  };
  return labels[surface];
}

function statusBadgeClass(statusCode: number | null): string {
  const statusClass = statusClassOf(statusCode);
  const tone = statusClass === '2xx' || statusClass === '3xx'
    ? 'is-active'
    : statusClass === '4xx'
      ? 'is-pending'
      : statusClass === '5xx'
        ? 'is-error'
        : 'is-inactive';
  return `ea-status-badge ${tone}`;
}

function formatTimestamp(isoDate: string, locale: ConsoleLocale): string {
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) return isoDate;
  return new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'medium' }).format(date);
}

function formatDuration(
  durationMs: number | null,
  messages: ObservabilityMessages,
  formatNumber: (value: number) => string,
): string {
  return durationMs === null
    ? messages.notAvailable
    : formatMessage(messages.milliseconds, { value: formatNumber(durationMs) });
}

function statusText(statusCode: number | null, messages: ObservabilityMessages): string {
  return statusCode === null ? messages.notAvailable : String(statusCode);
}

interface DurationMetric {
  readonly value: string;
  readonly hint: string;
}

/**
 * The average-duration card renders the server-side aggregate only. Every
 * unavailable state is named explicitly: the aggregate is still loading or
 * failed, the response shape carries no duration aggregate (older server or
 * generated SDK), and the filtered set recorded no duration. A page-scoped
 * average or a fabricated zero is never shown.
 */
function durationMetric(
  summary: EnterpriseAdminRequestStatusSummary | null,
  summaryFailed: boolean,
  messages: ObservabilityMessages,
  formatNumber: (value: number) => string,
): DurationMetric {
  if (summaryFailed || summary === null) {
    return { value: messages.notAvailable, hint: messages.durationUnavailable };
  }
  const duration = summary.duration;
  if (duration === null) {
    return { value: messages.notAvailable, hint: messages.durationNotPublished };
  }
  if (duration.avgDurationMs === null) {
    return { value: messages.notAvailable, hint: messages.durationNoSamples };
  }
  const milliseconds = (value: number | null): string => (
    value === null
      ? messages.notAvailable
      : formatMessage(messages.milliseconds, { value: formatNumber(value) })
  );
  return {
    value: formatMessage(messages.milliseconds, { value: formatNumber(duration.avgDurationMs) }),
    hint: formatMessage(messages.durationServerHint, {
      count: formatNumber(duration.count),
      p95: milliseconds(duration.p95DurationMs),
      max: milliseconds(duration.maxDurationMs),
    }),
  };
}

/** Keeps dialog focus inside the drawer, closes on Escape, and restores the prior focus. */
function useDialogFocus(
  open: boolean,
  onClose: () => void,
  dialogRef: RefObject<HTMLElement | null>,
  initialFocusRef: RefObject<HTMLElement | null>,
): void {
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  useEffect(() => {
    if (!open) return;
    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    initialFocusRef.current?.focus();
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') {
        event.preventDefault();
        closeRef.current();
        return;
      }
      if (event.key !== 'Tab' || dialogRef.current === null) return;
      const focusable = [...dialogRef.current.querySelectorAll<HTMLElement>(
        'button:not(:disabled), input:not(:disabled):not([tabindex="-1"]), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"])',
      )];
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (first === undefined || last === undefined) return;
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = previousOverflow;
      if (previousFocus?.isConnected) previousFocus.focus();
    };
  }, [dialogRef, initialFocusRef, open]);
}

export function AdminObservabilityPage({ service, locale }: AdminObservabilityPageProps) {
  const messages = messagesFor(locale);
  const formatNumber = useCallback(
    (value: number): string => new Intl.NumberFormat(locale).format(value),
    [locale],
  );

  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [method, setMethod] = useState('');
  const [statusClass, setStatusClass] = useState<StatusClassFilter>('');
  // Server-side sort keys; `null` is the documented default (-createdAt).
  const [sort, setSort] = useState<readonly EnterpriseAdminRequestLogSort[] | null>(null);
  const [keyword, setKeyword] = useState('');
  const [debouncedKeyword, setDebouncedKeyword] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);
  const [jump, setJump] = useState('');
  const [result, setResult] = useState<EnterpriseAdminRequestLogPage | null>(null);
  const [summary, setSummary] = useState<EnterpriseAdminRequestStatusSummary | null>(null);
  const [summaryFailed, setSummaryFailed] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<MessageIssue | null>(null);
  const [revision, setRevision] = useState(0);
  const requestRevision = useRef(0);

  const [detailRow, setDetailRow] = useState<EnterpriseAdminRequestLog | null>(null);
  const [detail, setDetail] = useState<EnterpriseAdminRequestLogDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState<MessageIssue | null>(null);
  const [detailRevision, setDetailRevision] = useState(0);

  const rangeInvalid = from !== '' && to !== '' && from > to;
  const refresh = useCallback((): void => setRevision((value) => value + 1), []);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedKeyword(keyword.trim());
      setPage(1);
    }, 220);
    return () => window.clearTimeout(timer);
  }, [keyword]);

  useEffect(() => {
    if (rangeInvalid) {
      requestRevision.current += 1;
      setLoading(false);
      setResult(null);
      setError({ key: 'dateRangeInvalid' });
      return;
    }
    const controller = new AbortController();
    const request = ++requestRevision.current;
    setLoading(true);
    setError(null);
    const query: EnterpriseAdminRequestLogListQuery = {
      page,
      pageSize,
      signal: controller.signal,
      ...filterQuery({ keyword: debouncedKeyword, method, from, to, statusClass }, true),
      ...(sort === null ? {} : { sort }),
    };
    void service.listRequests(query).then((next) => {
      if (request !== requestRevision.current || controller.signal.aborted) return;
      setResult(next);
      const lastPage = Math.max(1, Math.ceil(next.total / next.pageSize));
      if (next.page > lastPage) setPage(lastPage);
    }).catch((reason: unknown) => {
      if (request === requestRevision.current && !controller.signal.aborted) setError({ reason });
    }).finally(() => {
      if (request === requestRevision.current && !controller.signal.aborted) setLoading(false);
    });
    return () => controller.abort();
  }, [debouncedKeyword, from, method, page, pageSize, rangeInvalid, revision, service, sort, statusClass, to]);

  // Server-side status-class aggregate for the active filters. It intentionally excludes the
  // page and the status-class selector so the metric cards keep describing the whole filtered
  // set; page-level counts are rendered (and labelled) as the honest fallback when this fails.
  useEffect(() => {
    if (rangeInvalid) {
      setSummary(null);
      setSummaryFailed(false);
      return;
    }
    const controller = new AbortController();
    let current = true;
    setSummaryFailed(false);
    const query = {
      ...filterQuery({ keyword: debouncedKeyword, method, from, to, statusClass: '' }, false),
      signal: controller.signal,
    };
    void service.summarizeRequests(query).then((next) => {
      if (!current || controller.signal.aborted) return;
      setSummary(next);
      setSummaryFailed(false);
    }).catch(() => {
      // The list stays usable; the cards fall back to clearly labelled current-page counts.
      if (!current || controller.signal.aborted) return;
      setSummary(null);
      setSummaryFailed(true);
    });
    return () => {
      current = false;
      controller.abort();
    };
  }, [debouncedKeyword, from, method, rangeInvalid, revision, service, to]);

  useEffect(() => {
    if (detailRow === null) return;
    const controller = new AbortController();
    let current = true;
    setDetailLoading(true);
    setDetailError(null);
    setDetail(null);
    void service.retrieveRequest({ id: detailRow.id }, controller.signal).then((next) => {
      if (current && !controller.signal.aborted) setDetail(next);
    }).catch((reason: unknown) => {
      if (current && !controller.signal.aborted) setDetailError({ reason });
    }).finally(() => {
      if (current && !controller.signal.aborted) setDetailLoading(false);
    });
    return () => {
      current = false;
      controller.abort();
    };
  }, [detailRevision, detailRow, service]);

  const openDetail = useCallback((row: EnterpriseAdminRequestLog): void => {
    setDetailRow(row);
    setDetailRevision((value) => value + 1);
  }, []);
  const closeDetail = useCallback((): void => {
    setDetailRow(null);
    setDetail(null);
    setDetailError(null);
  }, []);

  const resetFilters = (): void => {
    setFrom('');
    setTo('');
    setMethod('');
    setStatusClass('');
    setKeyword('');
    setDebouncedKeyword('');
    setSort(null);
    setPage(1);
  };

  /**
   * Header-click sorting cycle: inactive column -> descending (for duration:
   * slowest first), active descending -> ascending, active ascending -> the
   * default order. The default order is `-createdAt`, so activating the time
   * column from the default state moves straight to ascending.
   */
  const cycleSort = (field: EnterpriseAdminRequestLogSortField): void => {
    const active = sort?.[0];
    if (sort === null) {
      setSort([{ field, direction: field === 'createdAt' ? 'asc' : 'desc' }]);
    } else if (active?.field !== field) {
      setSort([{ field, direction: 'desc' }]);
    } else if (active.direction === 'desc') {
      setSort([{ field, direction: 'asc' }]);
    } else {
      setSort(null);
    }
    setPage(1);
  };

  const sortHeaderState = (
    field: EnterpriseAdminRequestLogSortField,
  ): { readonly ariaSort: 'ascending' | 'descending' | 'none'; readonly hint: string; readonly arrow: string } => {
    const active = sort?.[0];
    const effective = active?.field === field
      ? active.direction
      : field === 'createdAt' && sort === null
        ? 'desc'
        : null;
    if (effective === 'desc') {
      return { ariaSort: 'descending', hint: messages.sortAscendingHint, arrow: '↓' };
    }
    if (effective === 'asc') {
      return { ariaSort: 'ascending', hint: messages.sortResetHint, arrow: '↑' };
    }
    return { ariaSort: 'none', hint: messages.sortDescendingHint, arrow: '↕' };
  };

  const rows = result?.items ?? [];
  const total = result?.total ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / (result?.pageSize ?? pageSize)));
  const pageNumbers = [...new Set([1, page - 1, page, page + 1, totalPages])].filter((value) => value >= 1 && value <= totalPages).sort((left, right) => left - right);
  const hasFilters = method !== '' || from !== '' || to !== '' || debouncedKeyword !== '' || statusClass !== '';
  const failuresOnPage = rows.filter((row) => row.statusCode !== null && row.statusCode >= 400).length;
  const serverErrorsOnPage = rows.filter((row) => row.statusCode !== null && row.statusCode >= 500).length;
  // Server aggregate when available; otherwise honestly labelled current-page counts.
  const failures = summary === null
    ? failuresOnPage
    : summary.counts['4xx'] + summary.counts['5xx'];
  const serverErrors = summary === null ? serverErrorsOnPage : summary.counts['5xx'];
  const countHint = summary === null ? messages.currentPageHint : messages.serverSummaryHint;
  const duration = durationMetric(summary, summaryFailed, messages, formatNumber);
  const errorMessage = issueMessage(error, messages);
  const detailErrorMessage = issueMessage(detailError, messages);
  const dateRangeInvalid = error !== null && 'key' in error && error.key === 'dateRangeInvalid';
  const metrics = [
    { label: messages.matchedTotal, value: formatNumber(total), hint: messages.matchedTotalHint },
    { label: messages.failuresTotal, value: formatNumber(failures), hint: countHint },
    { label: messages.serverErrorsTotal, value: formatNumber(serverErrors), hint: countHint },
    {
      label: messages.averageDuration,
      value: duration.value,
      hint: duration.hint,
    },
  ];

  return (
    <div className="ea-page-stack ea-observability-page ea-fill-page">
      <h2 className="ea-sr-only">{messages.title}</h2>

      <section className="ea-metric-grid ea-metric-grid-four" aria-label={messages.title}>
        {metrics.map((metric) => (
          <article className="ea-metric-card" key={metric.label}>
            <span>{metric.label}</span>
            <strong>{metric.value}</strong>
            <small>{metric.hint}</small>
          </article>
        ))}
      </section>

      {summaryFailed ? (
        <p className="ea-observability-note" role="note">
          {messages.aggregateUnavailable}
        </p>
      ) : null}

      <section className="ea-panel ea-table-panel" aria-label={messages.title}>
        <div className="ea-table-toolbar">
          <label className="ea-select-field">
            <span>{messages.filterFrom}</span>
            <input
              type="date"
              value={from}
              {...(to === '' ? {} : { max: to })}
              onChange={(event) => {
                setFrom(event.target.value);
                setPage(1);
              }}
            />
          </label>
          <label className="ea-select-field">
            <span>{messages.filterTo}</span>
            <input
              type="date"
              value={to}
              {...(from === '' ? {} : { min: from })}
              onChange={(event) => {
                setTo(event.target.value);
                setPage(1);
              }}
            />
          </label>
          <label className="ea-select-field">
            <span>{messages.filterMethod}</span>
            <select
              value={method}
              onChange={(event) => {
                setMethod(event.target.value);
                setPage(1);
              }}
            >
              <option value="">{messages.methodAll}</option>
              {METHODS.map((value) => <option key={value} value={value}>{value}</option>)}
            </select>
          </label>
          <label className="ea-select-field">
            <span>{messages.filterStatusClass}</span>
            <select
              value={statusClass}
              onChange={(event) => {
                setStatusClass(statusClassFilterValue(event.target.value));
                setPage(1);
              }}
            >
              <option value="">{messages.statusClassAll}</option>
              {STATUS_CLASSES.map((value) => (
                <option key={value} value={value}>{statusClassLabel(value, messages)}</option>
              ))}
            </select>
          </label>
          <label className="ea-search-field">
            <input
              value={keyword}
              aria-label={messages.searchPath}
              placeholder={messages.searchPathPlaceholder}
              onChange={(event) => setKeyword(event.target.value)}
            />
            {keyword === '' ? null : (
              <button type="button" aria-label={messages.resetFilters} onClick={() => { setKeyword(''); setDebouncedKeyword(''); setPage(1); }}>×</button>
            )}
          </label>
          <span className="ea-toolbar-spacer" />
          {statusClass === '' ? null : <span className="ea-result-count">{messages.statusClassHint}</span>}
          <button
            className="ea-button"
            type="button"
            onClick={resetFilters}
            disabled={!hasFilters && sort === null && keyword.trim() === ''}
          >
            {messages.resetFilters}
          </button>
          <button className="ea-button" type="button" disabled={loading} onClick={refresh}>
            {messages.refresh}
          </button>
        </div>
        <div className="ea-table-scroll">
          <table className="ea-table ea-observability-requests-table">
            <thead>
              <tr>
                <SortableHeader
                  label={messages.columnTime}
                  state={sortHeaderState('createdAt')}
                  disabled={loading}
                  onSort={() => cycleSort('createdAt')}
                />
                <th>{messages.columnMethod}</th>
                <th>{messages.columnPath}</th>
                <th>{messages.columnApiSurface}</th>
                <SortableHeader
                  label={messages.columnStatus}
                  state={sortHeaderState('statusCode')}
                  disabled={loading}
                  onSort={() => cycleSort('statusCode')}
                />
                <SortableHeader
                  label={messages.columnDuration}
                  state={sortHeaderState('durationMs')}
                  disabled={loading}
                  onSort={() => cycleSort('durationMs')}
                />
                <th>{messages.columnUser}</th>
                <th className="ea-action-cell">{messages.columnActions}</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={8}><TableState title={messages.loading} loading /></td></tr>
              ) : errorMessage !== '' ? (
                <tr>
                  <td colSpan={8}>
                    <TableState
                      alert
                      title={messages.loadFailed}
                      description={errorMessage}
                      action={dateRangeInvalid ? (
                        <button className="ea-button" type="button" onClick={resetFilters}>{messages.resetFilters}</button>
                      ) : (
                        <button className="ea-button" type="button" onClick={refresh}>{messages.retry}</button>
                      )}
                    />
                  </td>
                </tr>
              ) : rows.length > 0 ? (
                rows.map((row) => (
                  <tr key={row.id} onClick={() => openDetail(row)}>
                    <td><time dateTime={row.createdAt}>{formatTimestamp(row.createdAt, locale)}</time></td>
                    <td>{row.method}</td>
                    <td>
                      <span className="ea-table-title ea-observability-path" title={row.path}>
                        <strong>{row.path}</strong>
                        {row.operationId === null ? null : <small>{row.operationId}</small>}
                      </span>
                    </td>
                    <td>{apiSurfaceLabel(row.apiSurface, messages)}</td>
                    <td>
                      <span className={statusBadgeClass(row.statusCode)}>
                        <i />
                        {statusText(row.statusCode, messages)}
                      </span>
                    </td>
                    <td>{formatDuration(row.durationMs, messages, formatNumber)}</td>
                    <td>{row.userName ?? row.userId ?? messages.notAvailable}</td>
                    <td className="ea-action-cell">
                      <button
                        type="button"
                        onClick={(event) => {
                          event.stopPropagation();
                          openDetail(row);
                        }}
                      >
                        {messages.openDetail}
                      </button>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={8}>
                    {statusClass !== '' && result !== null ? (
                      <TableState
                        title={messages.classFilteredEmpty}
                        description={messages.classFilteredEmptyHint}
                        action={<button className="ea-button" type="button" onClick={() => { setStatusClass(''); setPage(1); }}>{messages.resetFilters}</button>}
                      />
                    ) : hasFilters ? (
                      <TableState
                        title={messages.noResults}
                        description={messages.noResultsHint}
                        action={<button className="ea-button" type="button" onClick={resetFilters}>{messages.resetFilters}</button>}
                      />
                    ) : (
                      <TableState
                        title={messages.empty}
                        description={messages.emptyHint}
                        action={<button className="ea-button" type="button" onClick={refresh}>{messages.retry}</button>}
                      />
                    )}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <div className="ea-pagination">
          <span className="ea-pagination-summary">
            {formatMessage(messages.records, { total: formatNumber(total) })}
          </span>
          <div className="ea-pagination-controls">
            <label className="ea-page-size-field"><select aria-label={messages.perPage} value={pageSize} disabled={loading} onChange={(event) => { setPageSize(Number(event.target.value)); setPage(1); }}>{PAGE_SIZES.map((size) => <option key={size} value={size}>{formatNumber(size)} {messages.perPage}</option>)}</select></label>
            <span>{formatMessage(messages.pageSummary, { page: formatNumber(page), totalPages: formatNumber(totalPages) })}</span>
            <button
              className="ea-button"
              type="button"
              aria-label={messages.previousPage}
              disabled={loading || page <= 1}
              onClick={() => setPage(page - 1)}
            >
              ‹
            </button>
            <div className="ea-pagination-pages">{pageNumbers.map((value, index) => <span key={value} className="ea-pagination-page-wrap">{index > 0 && value - (pageNumbers[index - 1] ?? value) > 1 ? <i className="ea-pagination-ellipsis">…</i> : null}<button className={`ea-page-number${value === page ? ' is-active' : ''}`} type="button" aria-current={value === page ? 'page' : undefined} disabled={loading} onClick={() => setPage(value)}>{formatNumber(value)}</button></span>)}</div>
            <button
              className="ea-button"
              type="button"
              aria-label={messages.nextPage}
              disabled={loading || page >= totalPages}
              onClick={() => setPage(page + 1)}
            >
              ›
            </button>
            <form className="ea-page-jump" onSubmit={(event) => { event.preventDefault(); const target = Number(jump); if (Number.isSafeInteger(target) && target >= 1 && target <= totalPages) setPage(target); setJump(''); }}><input aria-label={messages.jumpToPage} inputMode="numeric" value={jump} disabled={loading} onChange={(event) => setJump(event.target.value)} /><button className="ea-button" type="submit" disabled={loading || jump.length === 0}>{messages.goToPage}</button></form>
          </div>
        </div>
      </section>

      {detailRow === null ? null : (
        <DetailDrawer
          row={detailRow}
          detail={detail}
          loading={detailLoading}
          errorMessage={detailErrorMessage}
          messages={messages}
          locale={locale}
          formatNumber={formatNumber}
          onClose={closeDetail}
          onRetry={() => setDetailRevision((value) => value + 1)}
        />
      )}
    </div>
  );
}

function statusClassLabel(statusClass: StatusClass, messages: ObservabilityMessages): string {
  const labels: Readonly<Record<StatusClass, string>> = {
    '2xx': messages.statusClass2xx,
    '3xx': messages.statusClass3xx,
    '4xx': messages.statusClass4xx,
    '5xx': messages.statusClass5xx,
  };
  return labels[statusClass];
}

function statusClassFilterValue(value: string): StatusClassFilter {
  return STATUS_CLASSES.find((candidate) => candidate === value) ?? '';
}

/**
 * A sortable column header: the button cycles descending -> ascending ->
 * default order, `aria-sort` on the header cell carries the effective state
 * (the default order counts as descending time), and the arrow is decorative.
 */
function SortableHeader({
  label,
  state,
  disabled,
  onSort,
}: {
  readonly label: string;
  readonly state: {
    readonly ariaSort: 'ascending' | 'descending' | 'none';
    readonly hint: string;
    readonly arrow: string;
  };
  readonly disabled: boolean;
  readonly onSort: () => void;
}) {
  return (
    <th aria-sort={state.ariaSort}>
      <button
        type="button"
        className="ea-sort-button"
        disabled={disabled}
        aria-label={`${label}: ${state.hint}`}
        onClick={onSort}
      >
        {label}
        <span aria-hidden="true">{state.arrow}</span>
      </button>
    </th>
  );
}

function TableState({
  title,
  description,
  loading = false,
  alert = false,
  action,
}: {
  readonly title: string;
  readonly description?: string;
  readonly loading?: boolean;
  readonly alert?: boolean;
  readonly action?: ReactNode;
}) {
  return (
    <div className="ea-table-state" role={alert ? 'alert' : undefined}>
      {loading ? <span className="ea-spinner" aria-hidden="true" /> : null}
      <strong>{title}</strong>
      {description === undefined ? null : <p>{description}</p>}
      {action}
    </div>
  );
}

function DetailDrawer({
  row,
  detail,
  loading,
  errorMessage,
  messages,
  locale,
  formatNumber,
  onClose,
  onRetry,
}: {
  readonly row: EnterpriseAdminRequestLog;
  readonly detail: EnterpriseAdminRequestLogDetail | null;
  readonly loading: boolean;
  readonly errorMessage: string;
  readonly messages: ObservabilityMessages;
  readonly locale: ConsoleLocale;
  readonly formatNumber: (value: number) => string;
  readonly onClose: () => void;
  readonly onRetry: () => void;
}) {
  const titleId = useId();
  const dialogRef = useRef<HTMLElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  useDialogFocus(true, onClose, dialogRef, closeRef);

  const summary = detail ?? row;
  const entries: { label: string; value: string }[] = [
    { label: messages.fieldTraceId, value: summary.traceId },
    { label: messages.fieldRequestId, value: summary.requestId },
    { label: messages.fieldRowId, value: summary.id },
    { label: messages.fieldMethod, value: summary.method },
    { label: messages.fieldPath, value: summary.path },
    { label: messages.fieldApiSurface, value: apiSurfaceLabel(summary.apiSurface, messages) },
    { label: messages.fieldStatus, value: statusText(summary.statusCode, messages) },
    { label: messages.fieldDuration, value: formatDuration(summary.durationMs, messages, formatNumber) },
    { label: messages.fieldCreatedAt, value: formatTimestamp(summary.createdAt, locale) },
  ];
  const optionalEntries: readonly (readonly [string, string | null])[] = [
    [messages.fieldOperationId, summary.operationId],
    [messages.fieldService, summary.service],
    [messages.fieldEnvironment, summary.environment],
    [messages.fieldAuthMode, summary.authMode],
    [messages.fieldErrorCode, summary.errorCode === null ? null : String(summary.errorCode)],
    [messages.fieldFailedStage, summary.failedStage],
    [messages.fieldTenantId, summary.tenantId],
    [messages.fieldUser, summary.userName ?? summary.userId],
    [messages.fieldClientIp, summary.clientIpMasked],
    [messages.fieldExpiresAt, summary.expiresAt === null ? null : formatTimestamp(summary.expiresAt, locale)],
  ];
  for (const [label, value] of optionalEntries) {
    if (value !== null && value !== '') entries.push({ label, value });
  }

  return (
    <div
      className="ea-overlay ea-drawer-overlay"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section
        ref={dialogRef}
        className="ea-drawer"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
      >
        <header className="ea-drawer-header">
          <div>
            <h2 id={titleId}>{messages.detailTitle}</h2>
          </div>
          <button ref={closeRef} className="ea-icon-button" type="button" aria-label={messages.close} onClick={onClose}>
            ×
          </button>
        </header>
        <div className="ea-drawer-body">
          <p className="ea-drawer-hint">{messages.detailSubtitle}</p>
          <section aria-label={messages.requestMetadata}>
            <h3>{messages.requestMetadata}</h3>
            <dl className="ea-detail-list">
              {entries.map((entry) => (
                <div key={entry.label}>
                  <dt>{entry.label}</dt>
                  <dd>{entry.value}</dd>
                </div>
              ))}
            </dl>
          </section>
          {loading ? (
            <div className="ea-table-state" role="status">
              <span className="ea-spinner" aria-hidden="true" />
              <strong>{messages.detailLoading}</strong>
            </div>
          ) : errorMessage !== '' ? (
            <div className="ea-message is-error" role="alert">
              <strong>{messages.detailFailed}</strong>
              <p>{errorMessage}</p>
              <button className="ea-button" type="button" onClick={onRetry}>{messages.detailRetry}</button>
            </div>
          ) : detail === null ? null : (
            <>
              <Section title={messages.requestBody} body={detail.requestBody} messages={messages} />
              <Section title={messages.responseBody} body={detail.responseBody} messages={messages} />
            </>
          )}
        </div>
        <footer className="ea-drawer-footer">
          <button className="ea-button" type="button" onClick={onClose}>{messages.close}</button>
        </footer>
      </section>
    </div>
  );
}

function Section({
  title,
  body,
  messages,
}: {
  readonly title: string;
  readonly body: string | null;
  readonly messages: ObservabilityMessages;
}) {
  return (
    <section aria-label={title}>
      <h3>{title}</h3>
      <pre className="ea-detail-note">{body === null || body === '' ? messages.noBody : body}</pre>
    </section>
  );
}
