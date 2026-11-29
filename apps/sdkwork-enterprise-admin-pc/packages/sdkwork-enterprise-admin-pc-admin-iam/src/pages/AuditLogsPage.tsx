import { useCallback, useEffect, useId, useRef, useState } from 'react';
import type { ConsoleListResult, ConsoleRecord } from '@sdkwork/enterprise-admin-pc-core';
import { AccessibleDialog } from '../components/AccessibleDialog.tsx';
import { useDebouncedValue } from '../hooks/useDebouncedValue.ts';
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

const PAGE_SIZE = 8;

/**
 * One audit row projected from the IAM console record.
 *
 * `toIamAuditRecord` keeps the event columns in the console projection: the action is
 * the title, the resource type is the subtitle, the actor is the owner, the meta list
 * carries the resource id and the environment, and the occurrence time is `updatedAt`.
 */
interface AuditLogRow {
  readonly id: string;
  readonly action: string;
  readonly resourceType: string;
  readonly resourceId: string;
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
    actorUserId: record.owner,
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
  const debouncedKeyword = useDebouncedValue(keyword.trim());
  const [page, setPage] = useState(1);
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
    const request = ++listRequest.current;
    setLoading(true);
    setLoadError(null);
    void service.listAuditEvents({
      page,
      pageSize: PAGE_SIZE,
      ...(debouncedKeyword.length > 0 ? { keyword: debouncedKeyword } : {}),
    }).then((next) => {
      if (request !== listRequest.current) return;
      setResult(next);
      const lastPage = Math.max(1, Math.ceil(next.total / (next.pageSize > 0 ? next.pageSize : PAGE_SIZE)));
      if (page > lastPage) setPage(lastPage);
    }).catch((reason: unknown) => {
      if (request === listRequest.current) setLoadError(reason);
    }).finally(() => {
      if (request === listRequest.current) setLoading(false);
    });
  }, [debouncedKeyword, page, revision, service]);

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
  const hasFilters = debouncedKeyword.length > 0;
  const totalPages = Math.max(1, Math.ceil((result?.total ?? 0) / (result?.pageSize ?? PAGE_SIZE)));
  const loadErrorText = loadError === null ? '' : auditLogsErrorMessage(loadError, messages);
  const detailErrorText = detailError === null ? '' : auditLogsErrorMessage(detailError, messages);
  const payloadText = detail === null ? '' : JSON.stringify(detail.payload, null, 2);

  return (
    <div className="ea-page-stack ea-audit-logs-page">
      <section className="ea-page-intro">
        <p className="ea-eyebrow">{messages.eyebrow}</p>
        <h2>{messages.title}</h2>
        <p>{messages.description}</p>
      </section>

      <section className="ea-panel ea-table-panel" aria-label={messages.title}>
        <div className="ea-table-toolbar">
          <label className="ea-search-field">
            <input
              value={keyword}
              placeholder={messages.searchPlaceholder}
              aria-label={messages.searchPlaceholder}
              onChange={(event) => { setKeyword(event.target.value); setPage(1); }}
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

        {rows.length > 0 ? (
          <div className="ea-pagination">
            <span>{formatCommerceMessage(messages.total, { total: result?.total ?? 0 })}</span>
            <div className="ea-pagination-controls ea-order-pagination">
              <button className="ea-button" type="button" disabled={loading || page <= 1} onClick={() => setPage((value) => Math.max(1, value - 1))}>{messages.previousPage}</button>
              <span>{page} / {totalPages}</span>
              <button className="ea-button" type="button" disabled={loading || page >= totalPages} onClick={() => setPage((value) => value + 1)}>{messages.nextPage}</button>
            </div>
          </div>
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
              <p className="ea-eyebrow">{messages.eyebrow}</p>
              <h2 id={detailTitleId}>{messages.detailsTitle}</h2>
            </div>
            <button className="ea-text-button" type="button" onClick={closeDetail}>{messages.close}</button>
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
                  <div><dt>{messages.actor}</dt><dd>{detail.actorUserId ?? '—'}</dd></div>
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
