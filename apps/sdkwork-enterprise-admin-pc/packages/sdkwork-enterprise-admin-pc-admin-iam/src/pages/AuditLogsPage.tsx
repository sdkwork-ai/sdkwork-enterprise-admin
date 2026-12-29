import { useCallback, useEffect, useId, useRef, useState } from 'react';
import type { ConsoleListResult, ConsoleRecord } from '@sdkwork/enterprise-admin-pc-core';
import { AccessibleDialog } from '../components/AccessibleDialog.tsx';
import { ListPagination } from '../components/ListPagination.tsx';
import { formatCommerceDateTime, formatCommerceMessage } from '../commerceView.ts';
import { auditLogsErrorMessage } from '../iamErrors.ts';
import { auditLogsMessagesFor, type IamLocale } from '../i18n.ts';
import type { EnterpriseAdminIamService, IamAuditEventDetail } from '../services/enterpriseAdminIamService.ts';
import './auditLogs.css';

/**
 * Props of the PC audit-logs page: the injected IAM service plus the resolved locale.
 */
export interface AuditLogsPageProps {
  readonly service: EnterpriseAdminIamService;
  readonly locale: IamLocale;
}

const DEFAULT_PAGE_SIZE = 20;

/**
 * One audit row projected from the IAM console record.
 *
 * `toIamAuditRecord` keeps the event columns in the console projection: the action is
 * the title, the resource type is the subtitle, the actor display name is the owner,
 * the meta list carries the resource id, environment and actor id, and the occurrence
 * time is `updatedAt`.
 */
interface AuditLogRow {
  readonly id: string;
  readonly action: string;
  readonly resourceType: string;
  readonly resourceId: string;
  readonly actorName: string;
  readonly actorUserId: string;
  readonly environment: string;
  readonly createdAt: string;
}

function toAuditLogRow(record: ConsoleRecord): AuditLogRow {
  return {
    id: record.id,
    action: record.title,
    resourceType: record.subtitle,
    resourceId: record.meta[0] ?? '',
    actorName: record.owner,
    actorUserId: record.meta[2] ?? '',
    environment: record.meta[1] ?? '',
    createdAt: record.updatedAt,
  };
}

/**
 * PC audit-logs page: lists the audit events recorded by the IAM module through
 * `iam.auditEvents.list` and opens one event through `iam.auditEvents.retrieve`.
 *
 * Every row and every drawer field comes from the injected service; the page keeps no
 * local business cache, never builds a transport call, and renders the raw event
 * payload as text so it can never be interpreted as markup.
 *
 * @param props Injected IAM service and surface locale.
 * @returns The audit-logs page.
 */
export function AuditLogsPage({ service, locale }: AuditLogsPageProps) {
  const messages = auditLogsMessagesFor(locale);
  const [keyword, setKeyword] = useState('');
  const [appliedKeyword, setAppliedKeyword] = useState('');
  const appliedKeywordRef = useRef('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);
  const [result, setResult] = useState<ConsoleListResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<unknown>(null);
  const [revision, setRevision] = useState(0);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [detail, setDetail] = useState<IamAuditEventDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState<unknown>(null);
  const [detailRevision, setDetailRevision] = useState(0);
  const listRequest = useRef(0);
  const detailRequest = useRef(0);
  const baseId = useId();
  const detailTitleId = `${baseId}-detail-title`;

  const refresh = useCallback((): void => {
    setRevision((value) => value + 1);
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      const next = keyword.trim();
      if (next === appliedKeywordRef.current) return;
      appliedKeywordRef.current = next;
      setAppliedKeyword(next);
      setPage(1);
    }, 220);
    return () => window.clearTimeout(timer);
  }, [keyword]);

  useEffect(() => {
    const request = ++listRequest.current;
    setLoading(true);
    setLoadError(null);
    void service.listAuditEvents({
      page,
      pageSize,
      ...(appliedKeyword.length > 0 ? { keyword: appliedKeyword } : {}),
    }).then((next) => {
      if (request !== listRequest.current) return;
      setResult(next);
      const lastPage = Math.max(1, Math.ceil(next.total / (next.pageSize > 0 ? next.pageSize : pageSize)));
      if (page > lastPage) setPage(lastPage);
    }).catch((reason: unknown) => {
      if (request === listRequest.current) setLoadError(reason);
    }).finally(() => {
      if (request === listRequest.current) setLoading(false);
    });
  }, [appliedKeyword, page, pageSize, revision, service]);

  useEffect(() => {
    const request = ++detailRequest.current;
    setDetail(null);
    setDetailError(null);
    if (selectedId === null) {
      setDetailLoading(false);
      return;
    }
    setDetailLoading(true);
    void service.retrieveAuditEvent(selectedId).then((next) => {
      if (request === detailRequest.current) setDetail(next);
    }).catch((reason: unknown) => {
      if (request === detailRequest.current) setDetailError(reason);
    }).finally(() => {
      if (request === detailRequest.current) setDetailLoading(false);
    });
  }, [detailRevision, selectedId, service]);

  const closeDetail = (): void => setSelectedId(null);

  const rows = (result?.items ?? []).map(toAuditLogRow);
  const hasFilters = appliedKeyword.length > 0;
  const loadErrorText = loadError === null ? '' : auditLogsErrorMessage(loadError, messages);
  const detailErrorText = detailError === null ? '' : auditLogsErrorMessage(detailError, messages);
  const payloadText = detail === null ? '' : JSON.stringify(detail.payload, null, 2);

  return (
    <div className="ea-page-stack ea-audit-logs-page ea-fill-page">
      <h2 className="ea-sr-only">{messages.title}</h2>

      <section className="ea-panel ea-table-panel" aria-label={messages.title}>
        <div className="ea-table-toolbar">
          <label className="ea-search-field">
            <input
              value={keyword}
              placeholder={messages.searchPlaceholder}
              aria-label={messages.searchPlaceholder}
              onChange={(event) => setKeyword(event.target.value)}
            />
          </label>
          <span className="ea-toolbar-spacer" />
          <span className="ea-muted">{formatCommerceMessage(messages.total, { total: result?.total ?? 0 })}</span>
        </div>

        {loadError !== null && result === null ? (
          <div className="ea-message is-error" role="alert">
            <strong>{messages.loadFailed}</strong>
            <p>{loadErrorText}</p>
            <button className="ea-button" type="button" onClick={refresh}>{messages.retry}</button>
          </div>
        ) : null}

        {loading && result === null ? <div className="ea-table-state" role="status"><span className="ea-spinner" /><p>{messages.loading}</p></div> : null}

        {!loading && result !== null && rows.length === 0 ? (
          <div className="ea-table-state">
            <strong>{hasFilters ? messages.noResults : messages.noLogs}</strong>
            <p>{hasFilters ? messages.noResults : messages.noLogsHint}</p>
          </div>
        ) : null}

        {rows.length > 0 ? (
          <div className="ea-table-scroll">
            <table className="ea-table ea-audit-logs-table" aria-label={messages.title}>
              <thead>
                <tr>
                  <th scope="col">{messages.action}</th>
                  <th scope="col">{messages.resourceType}</th>
                  <th scope="col">{messages.resourceId}</th>
                  <th scope="col">{messages.actor}</th>
                  <th scope="col">{messages.actorId}</th>
                  <th scope="col">{messages.environment}</th>
                  <th scope="col">{messages.createdAt}</th>
                  <th scope="col">{messages.actions}</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.id}>
                    <td><strong>{row.action}</strong></td>
                    <td>{row.resourceType}</td>
                    <td>{row.resourceId.length > 0 ? row.resourceId : '—'}</td>
                    <td>{row.actorName.length > 0 ? row.actorName : '—'}</td>
                    <td>{row.actorUserId.length > 0 ? row.actorUserId : '—'}</td>
                    <td>{row.environment.length > 0 ? row.environment : '—'}</td>
                    <td>{formatCommerceDateTime(row.createdAt, locale)}</td>
                    <td className="ea-action-cell">
                      <button className="ea-text-button" type="button" onClick={() => setSelectedId(row.id)}>{messages.viewDetails}</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null}

        {result !== null && rows.length > 0 ? (
          <ListPagination page={page} pageSize={result.pageSize} total={result.total} totalLabel={formatCommerceMessage(messages.total, { total: result.total })} loading={loading} messages={messages} onPage={setPage} onPageSize={(size) => { setPageSize(size); setPage(1); }} />
        ) : null}
      </section>

      {selectedId !== null ? (
        <AccessibleDialog
          className="ea-drawer"
          overlayClassName="ea-drawer-overlay"
          labelledBy={detailTitleId}
          onClose={closeDetail}
        >
          <header className="ea-drawer-header">
            <div>
              <h2 id={detailTitleId}>{messages.detailsTitle}</h2>
            </div>
            <button className="ea-icon-button" type="button" aria-label={messages.close} onClick={closeDetail}>×</button>
          </header>
          <div className="ea-drawer-body">
            {detailLoading && detail === null ? <div className="ea-table-state" role="status"><span className="ea-spinner" /><p>{messages.detailLoading}</p></div> : null}
            {detailError !== null && detail === null ? (
              <div className="ea-message is-error" role="alert">
                <strong>{messages.detailLoadFailed}</strong>
                <p>{detailErrorText}</p>
                <button className="ea-button" type="button" onClick={() => setDetailRevision((value) => value + 1)}>{messages.retry}</button>
              </div>
            ) : null}
            {detail !== null ? (
              <>
                <dl className="ea-detail-list">
                  <div><dt>{messages.eventId}</dt><dd>{detail.id}</dd></div>
                  <div><dt>{messages.action}</dt><dd>{detail.action}</dd></div>
                  <div><dt>{messages.resourceType}</dt><dd>{detail.resourceType}</dd></div>
                  <div><dt>{messages.resourceId}</dt><dd>{detail.resourceId ?? '—'}</dd></div>
                  <div><dt>{messages.actor}</dt><dd>{detail.actorName ?? detail.actorUserId ?? '—'}</dd></div>
                  <div><dt>{messages.actorId}</dt><dd>{detail.actorUserId ?? '—'}</dd></div>
                  <div><dt>{messages.environment}</dt><dd>{detail.environment ?? '—'}</dd></div>
                  <div><dt>{messages.createdAt}</dt><dd>{formatCommerceDateTime(detail.createdAt, locale)}</dd></div>
                </dl>
                <h3>{messages.payloadTitle}</h3>
                <pre className="ea-audit-payload" aria-label={messages.payloadTitle}>{payloadText}</pre>
              </>
            ) : null}
          </div>
          <footer className="ea-drawer-footer">
            <button className="ea-button" type="button" onClick={closeDetail}>{messages.close}</button>
          </footer>
        </AccessibleDialog>
      ) : null}
    </div>
  );
}
