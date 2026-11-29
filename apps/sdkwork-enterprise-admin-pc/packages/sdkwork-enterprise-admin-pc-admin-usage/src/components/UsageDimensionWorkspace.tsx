import { useCallback, useEffect, useRef, useState } from 'react';
import type { UsageLocale } from '../i18n/manifest.ts';
import { usageMessagesFor } from '../i18n/manifest.ts';
import type {
  EnterpriseAdminUsageService,
  UsageDimension,
  UsageDimensionResult,
  UsageSummary,
} from '../services/enterpriseAdminUsageService.ts';
import { usageErrorMessage } from '../usageErrors.ts';
import {
  createEmptyUsageFilterValues,
  dimensionColumnLabel,
  dimensionSwitchLabel,
  formatUsageMessage,
  formatUsageNumber,
  formatUsageShare,
  groupedRowLabel,
  summaryMetrics,
  usageFiltersToQuery,
  USAGE_DIMENSIONS,
  type UsageFilterField,
  type UsageFilterValues,
} from '../usageView.ts';
import { UsageFilterBar } from './UsageFilterBar.tsx';
import { UsageMetricGrid } from './UsageMetricGrid.tsx';
import { UsageTableState } from './UsageTableState.tsx';

export interface UsageDimensionWorkspaceProps {
  readonly service: EnterpriseAdminUsageService;
  readonly locale: UsageLocale;
  readonly dimension: UsageDimension;
  readonly eyebrow: string;
  readonly title: string;
  readonly description: string;
  readonly fields: readonly UsageFilterField[];
  readonly onDimensionChange?: (dimension: UsageDimension) => void;
}

const TABLE_COLUMNS = 4;

/**
 * Shared grouped-usage workspace: summary metrics, filters, and one dimension table. The summary
 * and grouped totals both come from the injected usage service; when the called module returns
 * nothing, the table renders an honest empty state.
 */
export function UsageDimensionWorkspace(props: UsageDimensionWorkspaceProps) {
  const { service, locale, dimension, eyebrow, title, description, fields, onDimensionChange } = props;
  const messages = usageMessagesFor(locale);
  const [draft, setDraft] = useState<UsageFilterValues>(createEmptyUsageFilterValues);
  const [filters, setFilters] = useState<UsageFilterValues>(createEmptyUsageFilterValues);
  const [summary, setSummary] = useState<UsageSummary | null>(null);
  const [result, setResult] = useState<UsageDimensionResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<unknown>(null);
  const [revision, setRevision] = useState(0);
  const requestRevision = useRef(0);

  const refresh = useCallback((): void => setRevision((value) => value + 1), []);
  const reset = useCallback((): void => {
    const empty = createEmptyUsageFilterValues();
    setDraft(empty);
    setFilters(empty);
  }, []);

  useEffect(() => {
    const current = { value: true };
    const request = requestRevision.current + 1;
    requestRevision.current = request;
    setLoading(true);
    setError(null);
    setSummary(null);
    setResult(null);
    const query = usageFiltersToQuery(filters);
    void Promise.all([
      service.retrieveSummary(query),
      service.listUsageByDimension(dimension, query),
    ]).then(([nextSummary, nextResult]) => {
      if (!current.value || request !== requestRevision.current) return;
      setSummary(nextSummary);
      setResult(nextResult);
    }).catch((reason: unknown) => {
      if (current.value && request === requestRevision.current) setError(reason);
    }).finally(() => {
      if (current.value && request === requestRevision.current) setLoading(false);
    });
    return () => {
      current.value = false;
    };
  }, [dimension, filters, revision, service]);

  const rows = result?.items ?? [];
  const metrics = summaryMetrics(summary, messages, locale);
  const errorMessage = error === null ? '' : usageErrorMessage(error, messages);
  const columnLabel = dimensionColumnLabel(messages, dimension);

  return (
    <div className="ea-page-stack">
      <section className="ea-page-intro ea-page-intro-row">
        <div>
          <p className="ea-eyebrow">{eyebrow}</p>
          <h2>{title}</h2>
          <p>{description}</p>
        </div>
        {onDimensionChange !== undefined ? (
          <div className="ea-page-actions">
            <div className="ea-segmented-control" role="group" aria-label={messages.dimension}>
              {USAGE_DIMENSIONS.map((value) => (
                <button
                  key={value}
                  type="button"
                  className={value === dimension ? 'is-selected' : ''}
                  aria-pressed={value === dimension}
                  onClick={() => onDimensionChange(value)}
                >
                  {dimensionSwitchLabel(messages, value)}
                </button>
              ))}
            </div>
          </div>
        ) : null}
      </section>
      {error !== null ? (
        <div className="ea-message is-error" role="alert">
          <strong>{messages.loadFailed}</strong>
          <p>{errorMessage}</p>
          <button className="ea-text-button" type="button" onClick={refresh}>{messages.retry}</button>
        </div>
      ) : null}
      <UsageMetricGrid metrics={metrics} ariaLabel={messages.summaryAriaLabel} />
      <section className="ea-panel ea-table-panel" aria-label={title}>
        <UsageFilterBar
          fields={fields}
          value={draft}
          messages={messages}
          loading={loading}
          onChange={setDraft}
          onApply={() => setFilters({ ...draft })}
          onReset={reset}
        />
        {result?.truncated === true ? <p className="ea-message" role="status">{messages.truncated}</p> : null}
        {result?.directory === 'unavailable' ? (
          <p className="ea-message" role="status">{messages.departmentDirectoryUnavailable}</p>
        ) : null}
        <div className="ea-table-scroll">
          <table className="ea-table" aria-label={title}>
            <thead>
              <tr>
                <th scope="col">{columnLabel}</th>
                <th scope="col">{messages.turnsColumn}</th>
                <th scope="col">{messages.tokensColumn}</th>
                <th scope="col">{messages.shareColumn}</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={TABLE_COLUMNS}><UsageTableState title={messages.loadingSummary} loading /></td></tr>
              ) : error !== null ? (
                <tr>
                  <td colSpan={TABLE_COLUMNS}>
                    <UsageTableState
                      title={messages.loadFailed}
                      description={errorMessage}
                      action={<button className="ea-button" type="button" onClick={refresh}>{messages.retry}</button>}
                    />
                  </td>
                </tr>
              ) : rows.length > 0 ? rows.map((row) => (
                <tr key={row.key}>
                  <td>{groupedRowLabel(row, messages)}</td>
                  <td>{formatUsageNumber(locale, row.turns)}</td>
                  <td>{formatUsageNumber(locale, row.tokens.total)}</td>
                  <td>{formatUsageShare(locale, row.share)}</td>
                </tr>
              )) : (
                <tr>
                  <td colSpan={TABLE_COLUMNS}>
                    <UsageTableState
                      title={messages.empty}
                      description={messages.emptyHint}
                      action={<button className="ea-button" type="button" onClick={reset}>{messages.resetFilters}</button>}
                    />
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        {result !== null ? (
          <div className="ea-pagination">
            <span className="ea-pagination-summary">
              {formatUsageMessage(messages.showingRecords, { count: formatUsageNumber(locale, rows.length) })}
            </span>
            {result.aggregation === 'client-directory' ? (
              <span>
                {formatUsageMessage(messages.compositionFromDirectory, {
                  count: formatUsageNumber(locale, result.recordCount ?? 0),
                })}
              </span>
            ) : result.aggregation === 'client' ? <span>{messages.aggregationFromRecords}</span> : null}
          </div>
        ) : null}
      </section>
    </div>
  );
}
