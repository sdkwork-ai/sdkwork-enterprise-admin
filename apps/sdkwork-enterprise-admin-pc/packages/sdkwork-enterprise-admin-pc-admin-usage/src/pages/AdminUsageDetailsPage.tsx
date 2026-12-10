import { useCallback, useEffect, useRef, useState } from 'react';
import type { UsageLocale } from '../i18n/manifest.ts';
import { usageMessagesFor } from '../i18n/manifest.ts';
import type {
  EnterpriseAdminUsageService,
  UsageRecord,
  UsageRecordResult,
} from '../services/enterpriseAdminUsageService.ts';
import { usageErrorMessage } from '../usageErrors.ts';
import {
  createEmptyUsageFilterValues,
  formatUsageMessage,
  formatUsageNumber,
  formatUsageTimestamp,
  hasMoreRecords,
  usageFiltersToQuery,
  type UsageFilterValues,
} from '../usageView.ts';
import { UsageFilterBar } from '../components/UsageFilterBar.tsx';
import { UsageTableState } from '../components/UsageTableState.tsx';

export interface AdminUsageDetailsPageProps {
  readonly service: EnterpriseAdminUsageService;
  readonly locale: UsageLocale;
}

const PAGE_SIZE = 20;
const TABLE_COLUMNS = 8;

function recordCell(value: string | null, fallback: string): string {
  return value ?? fallback;
}

/** `usage-details`: turn-level usage records with cursor or offset pagination. */
export function AdminUsageDetailsPage({ service, locale }: AdminUsageDetailsPageProps) {
  const messages = usageMessagesFor(locale);
  const [draft, setDraft] = useState<UsageFilterValues>(createEmptyUsageFilterValues);
  const [filters, setFilters] = useState<UsageFilterValues>(createEmptyUsageFilterValues);
  const [items, setItems] = useState<readonly UsageRecord[]>([]);
  const [pageResult, setPageResult] = useState<UsageRecordResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [exporting, setExporting] = useState(false);
  const [exportNotice, setExportNotice] = useState<string | null>(null);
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
    setItems([]);
    setPageResult(null);
    void service.listRecords({ ...usageFiltersToQuery(filters), pageSize: PAGE_SIZE }).then((result) => {
      if (!current.value || request !== requestRevision.current) return;
      setItems(result.items);
      setPageResult(result);
    }).catch((reason: unknown) => {
      if (current.value && request === requestRevision.current) setError(reason);
    }).finally(() => {
      if (current.value && request === requestRevision.current) setLoading(false);
    });
    return () => {
      current.value = false;
    };
  }, [filters, revision, service]);

  const loadMore = async (): Promise<void> => {
    if (pageResult === null || loading || loadingMore) return;
    setLoadingMore(true);
    setError(null);
    try {
      const next = await service.listRecords({
        ...usageFiltersToQuery(filters),
        pageSize: pageResult.pageSize,
        ...(pageResult.nextCursor !== null
          ? { cursor: pageResult.nextCursor }
          : { page: (pageResult.page ?? 1) + 1 }),
      });
      setItems((previous) => [...previous, ...next.items]);
      setPageResult(next);
    } catch (reason) {
      setError(reason);
    } finally {
      setLoadingMore(false);
    }
  };

  const exportCsv = async (): Promise<void> => {
    setExporting(true);
    setExportNotice(null);
    setError(null);
    try {
      const result = await service.exportUsageRecords(usageFiltersToQuery(filters));
      const blob = new Blob([result.csv], { type: 'text/csv;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = 'usage-records.csv';
      anchor.click();
      URL.revokeObjectURL(url);
      setExportNotice(
        result.truncated
          ? messages.exportTruncated
          : formatUsageMessage(messages.exportReady, { count: formatUsageNumber(locale, result.rowCount) }),
      );
    } catch (reason) {
      setError(reason);
    } finally {
      setExporting(false);
    }
  };

  const errorMessage = error === null ? '' : usageErrorMessage(error, messages);
  const more = hasMoreRecords(pageResult, items.length);
  const total = pageResult?.total ?? null;

  return (
    <div className="ea-page-stack">
      <section className="ea-page-intro ea-page-intro-row">
        <div>
          <p className="ea-eyebrow">{messages.eyebrow}</p>
          <h2>{messages.usageDetailsTitle}</h2>
          <p>{messages.usageDetailsDescription}</p>
        </div>
        <div className="ea-page-actions">
          <button className="ea-button" type="button" disabled={exporting} onClick={() => void exportCsv()}>
            {exporting ? messages.exportingRecords : messages.exportRecords}
          </button>
        </div>
      </section>
      {exportNotice !== null ? (
        <div className="ea-message is-success" role="status">
          {exportNotice}
          <button className="ea-text-button" type="button" onClick={() => setExportNotice(null)}>{messages.close}</button>
        </div>
      ) : null}
      {error !== null && items.length > 0 ? (
        <div className="ea-message is-error" role="alert">
          <strong>{messages.loadFailed}</strong>
          <p>{errorMessage}</p>
          <button className="ea-text-button" type="button" onClick={refresh}>{messages.retry}</button>
        </div>
      ) : null}
      <section className="ea-panel ea-table-panel" aria-label={messages.usageDetailsTitle}>
        <UsageFilterBar
          fields={['agent', 'model', 'user', 'department', 'application']}
          value={draft}
          messages={messages}
          loading={loading}
          onChange={setDraft}
          onApply={() => setFilters({ ...draft })}
          onReset={reset}
        />
        <div className="ea-table-scroll">
          <table className="ea-table" aria-label={messages.usageDetailsTitle}>
            <thead>
              <tr>
                <th scope="col">{messages.occurredAt}</th>
                <th scope="col">{messages.user}</th>
                <th scope="col">{messages.department}</th>
                <th scope="col">{messages.agent}</th>
                <th scope="col">{messages.application}</th>
                <th scope="col">{messages.model}</th>
                <th scope="col">{messages.turnsColumn}</th>
                <th scope="col">{messages.tokensColumn}</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={TABLE_COLUMNS}><UsageTableState title={messages.loadingSummary} loading /></td></tr>
              ) : error !== null && items.length === 0 ? (
                <tr>
                  <td colSpan={TABLE_COLUMNS}>
                    <UsageTableState
                      title={messages.loadFailed}
                      description={errorMessage}
                      action={<button className="ea-button" type="button" onClick={refresh}>{messages.retry}</button>}
                    />
                  </td>
                </tr>
              ) : items.length > 0 ? items.map((record) => (
                <tr key={record.id}>
                  <td><time dateTime={record.occurredAt}>{formatUsageTimestamp(locale, record.occurredAt)}</time></td>
                  <td>{recordCell(record.userDisplayName ?? record.userId, messages.unattributed)}</td>
                  <td>{recordCell(record.departmentName ?? record.departmentId, messages.unattributed)}</td>
                  <td>{recordCell(record.agentName ?? record.agentId, messages.unattributed)}</td>
                  <td>{recordCell(record.applicationName ?? record.applicationId, messages.unattributed)}</td>
                  <td>{recordCell(record.modelId, messages.unattributed)}</td>
                  <td>{formatUsageNumber(locale, record.turns)}</td>
                  <td>{formatUsageNumber(locale, record.tokens.total)}</td>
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
        <div className="ea-pagination">
          <span className="ea-pagination-summary">
            {formatUsageMessage(messages.showingRecords, { count: formatUsageNumber(locale, items.length) })}
            {total !== null ? ` · ${formatUsageNumber(locale, total)} ${messages.records}` : ''}
          </span>
          <div className="ea-pagination-controls">
            {more ? (
              <button className="ea-button" type="button" disabled={loadingMore} onClick={() => void loadMore()}>
                {loadingMore ? messages.loadingMore : messages.loadMore}
              </button>
            ) : <span>{messages.noMoreRecords}</span>}
          </div>
        </div>
      </section>
    </div>
  );
}
