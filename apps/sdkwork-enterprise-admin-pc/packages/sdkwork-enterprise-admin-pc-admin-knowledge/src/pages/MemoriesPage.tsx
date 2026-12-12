import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import type { ConsoleLocale } from '@sdkwork/enterprise-admin-pc-core';
import { knowledgeMessages, type KnowledgeMessages } from '../i18n.ts';
import {
  EnterpriseAdminMemoryServiceError,
  type EnterpriseAdminMemoryService,
  type MemoryRecordSummary,
  type MemorySpaceSummary,
} from '../services/memoryService.ts';

export interface MemoriesPageProps {
  readonly service: EnterpriseAdminMemoryService;
  readonly locale: ConsoleLocale;
}

type LoadState =
  | { readonly status: 'loading' }
  | { readonly status: 'ready' }
  | { readonly status: 'error'; readonly reason: unknown };

const PAGE_SIZE = 20;

function failureText(reason: unknown, messages: KnowledgeMessages): string {
  if (reason instanceof EnterpriseAdminMemoryServiceError) {
    const errors: Readonly<Record<EnterpriseAdminMemoryServiceError['code'], string>> = {
      AUTH_REQUIRED: messages.authRequired,
      PERMISSION_DENIED: messages.permissionDeniedMemory,
      NOT_FOUND: messages.notFoundMemory,
      VALIDATION_FAILED: messages.validationFailed,
      REQUEST_FAILED: messages.requestFailed,
      INVALID_RESPONSE: messages.invalid,
    };
    return errors[reason.code];
  }
  return messages.operationFailed;
}

function memoryStatusLabel(status: MemoryRecordSummary['status'], messages: KnowledgeMessages): string {
  const labels: Readonly<Record<MemoryRecordSummary['status'], string>> = {
    candidate: messages.memCandidate,
    active: messages.memActive,
    inactive: messages.memInactive,
    superseded: messages.memSuperseded,
    deleted: messages.memDeleted,
    rejected: messages.memRejected,
  };
  return labels[status];
}

function TableState({ title, description, loading = false, action }: {
  readonly title: string;
  readonly description?: string;
  readonly loading?: boolean;
  readonly action?: ReactNode;
}) {
  return (
    <div className="ea-table-state">
      {loading ? <span className="ea-spinner" /> : null}
      <strong>{title}</strong>
      {description ? <p>{description}</p> : null}
      {action}
    </div>
  );
}

export function MemoriesPage({ service, locale }: MemoriesPageProps) {
  const messages = knowledgeMessages(locale);
  const [spaces, setSpaces] = useState<readonly MemorySpaceSummary[] | null>(null);
  const [spacesState, setSpacesState] = useState<LoadState>({ status: 'loading' });
  const [spacesNextCursor, setSpacesNextCursor] = useState<string | null>(null);
  const [spacesHasMore, setSpacesHasMore] = useState(false);
  const [selectedId, setSelectedId] = useState('');
  const [keyword, setKeyword] = useState('');
  const [debouncedKeyword, setDebouncedKeyword] = useState('');
  const [records, setRecords] = useState<readonly MemoryRecordSummary[] | null>(null);
  const [recordsState, setRecordsState] = useState<LoadState | null>(null);
  const [recordsNextCursor, setRecordsNextCursor] = useState<string | null>(null);
  const [recordsHasMore, setRecordsHasMore] = useState(false);
  const [detail, setDetail] = useState<MemoryRecordSummary | null>(null);
  const [detailState, setDetailState] = useState<LoadState | null>(null);
  const [revision, setRevision] = useState(0);
  const spacesRequest = useRef(0);
  const recordsRequest = useRef(0);
  const detailRequest = useRef(0);

  const refresh = useCallback(() => setRevision((value) => value + 1), []);

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedKeyword(keyword.trim()), 220);
    return () => window.clearTimeout(timer);
  }, [keyword]);

  useEffect(() => {
    const current = ++spacesRequest.current;
    setSpacesState({ status: 'loading' });
    void service.listSpaces({ pageSize: PAGE_SIZE }).then((page) => {
      if (current !== spacesRequest.current) return;
      setSpaces(page.items);
      setSpacesNextCursor(page.nextCursor);
      setSpacesHasMore(page.hasMore);
      setSelectedId((previous) => previous !== '' ? previous : (page.items[0]?.spaceId ?? ''));
      setSpacesState({ status: 'ready' });
    }).catch((reason: unknown) => {
      if (current === spacesRequest.current) setSpacesState({ status: 'error', reason });
    });
  }, [revision, service]);

  useEffect(() => {
    const current = ++recordsRequest.current;
    if (selectedId === '') { setRecords(null); setRecordsState(null); setRecordsNextCursor(null); setRecordsHasMore(false); return; }
    setRecordsState({ status: 'loading' });
    setRecordsNextCursor(null);
    setRecordsHasMore(false);
    setDetail(null);
    setDetailState(null);
    void service.listMemories({
      spaceId: selectedId,
      pageSize: PAGE_SIZE,
      ...(debouncedKeyword === '' ? {} : { q: debouncedKeyword }),
    }).then((page) => {
      if (current !== recordsRequest.current) return;
      setRecords(page.items);
      setRecordsNextCursor(page.nextCursor);
      setRecordsHasMore(page.hasMore);
      setRecordsState({ status: 'ready' });
    }).catch((reason: unknown) => {
      if (current === recordsRequest.current) setRecordsState({ status: 'error', reason });
    });
  }, [debouncedKeyword, revision, selectedId, service]);

  const loadMoreSpaces = async (): Promise<void> => {
    if (spacesNextCursor === null) return;
    const request = spacesRequest.current;
    const cursor = spacesNextCursor;
    try {
      const page = await service.listSpaces({ cursor, pageSize: PAGE_SIZE });
      if (request !== spacesRequest.current) return;
      setSpaces((currentSpaces) => [...(currentSpaces ?? []), ...page.items]);
      setSpacesNextCursor(page.nextCursor);
      setSpacesHasMore(page.hasMore);
    } catch (reason) {
      if (request === spacesRequest.current) setSpacesState({ status: 'error', reason });
    }
  };

  const loadMoreRecords = async (): Promise<void> => {
    if (recordsNextCursor === null || selectedId === '') return;
    const request = recordsRequest.current;
    const cursor = recordsNextCursor;
    const spaceId = selectedId;
    try {
      const page = await service.listMemories({
        spaceId,
        cursor,
        pageSize: PAGE_SIZE,
        ...(debouncedKeyword === '' ? {} : { q: debouncedKeyword }),
      });
      if (request !== recordsRequest.current) return;
      setRecords((currentRecords) => [...(currentRecords ?? []), ...page.items]);
      setRecordsNextCursor(page.nextCursor);
      setRecordsHasMore(page.hasMore);
    } catch (reason) {
      if (request === recordsRequest.current) setRecordsState({ status: 'error', reason });
    }
  };

  const openDetail = (record: MemoryRecordSummary): void => {
    const current = ++detailRequest.current;
    setDetail(null);
    setDetailState({ status: 'loading' });
    void service.retrieveMemory(record.memoryId, record.spaceId).then((result) => {
      if (current !== detailRequest.current) return;
      setDetail(result);
      setDetailState({ status: 'ready' });
    }).catch((reason: unknown) => {
      if (current === detailRequest.current) setDetailState({ status: 'error', reason });
    });
  };

  const selectedSpace = (spaces ?? []).find((space) => space.spaceId === selectedId) ?? null;

  return (
    <div className="ea-page-stack ea-memory-page">
      <h2 className="ea-sr-only">{messages.memTitle}</h2>
      <section className="ea-panel ea-table-panel" aria-label={messages.memTitle}>
        <div className="ea-table-toolbar">
          <strong>{messages.memTitle}</strong>
          <span className="ea-toolbar-spacer" />
          <button className="ea-button" type="button" onClick={refresh}>{messages.retry}</button>
        </div>
        {spacesState.status === 'loading' ? <TableState title={messages.loading} loading /> : null}
        {spacesState.status === 'error' ? (
          <div className="ea-message is-error" role="alert">
            <strong>{messages.error}</strong><p>{failureText(spacesState.reason, messages)}</p>
            <button className="ea-button" type="button" onClick={refresh}>{messages.retry}</button>
          </div>
        ) : null}
        {spacesState.status === 'ready' && (spaces?.length ?? 0) === 0 ? <TableState title={messages.noSpaces} /> : null}
        {spacesState.status === 'ready' && spaces !== null && spaces.length > 0 ? (
          <div className="ea-table-scroll">
            <table className="ea-table" aria-label={messages.memTitle}>
              <thead><tr>
                <th scope="col">{messages.displayName}</th>
                <th scope="col">{messages.spaceType}</th>
                <th scope="col">{messages.lifecycleStatus}</th>
                <th scope="col">{messages.updatedAt}</th>
              </tr></thead>
              <tbody>
                {spaces.map((space) => (
                  <tr key={space.spaceId}>
                    <td>
                      <button type="button" className="ea-text-button" onClick={() => setSelectedId(space.spaceId)}>
                        <strong>{space.displayName}</strong><small>{space.spaceId}</small>
                      </button>
                    </td>
                    <td>{space.spaceType}</td>
                    <td>{space.lifecycleStatus}</td>
                    <td>{space.updatedAt}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null}
        {spacesHasMore && spacesNextCursor !== null ? (
          <div className="ea-pagination">
            <span />
            <button className="ea-button" type="button" onClick={() => void loadMoreSpaces()}>{messages.loadMore}</button>
          </div>
        ) : null}
      </section>
      <section className="ea-panel ea-table-panel" aria-label={messages.memories}>
        <div className="ea-table-toolbar">
          <strong>{selectedSpace === null ? messages.memories : `${messages.memories}: ${selectedSpace.displayName}`}</strong>
          <label className="ea-search-field">
            <input
              value={keyword}
              aria-label={messages.searchMemories}
              placeholder={messages.searchMemories}
              onChange={(event) => setKeyword(event.target.value)}
            />
          </label>
          <span className="ea-toolbar-spacer" />
          <button className="ea-button" type="button" onClick={refresh}>{messages.retry}</button>
        </div>
        {selectedId === '' ? <TableState title={messages.selectSpaceFirst} /> : null}
        {selectedId !== '' && recordsState?.status === 'loading' ? <TableState title={messages.loading} loading /> : null}
        {recordsState?.status === 'error' ? (
          <div className="ea-message is-error" role="alert">
            <strong>{messages.error}</strong><p>{failureText(recordsState.reason, messages)}</p>
            <button className="ea-button" type="button" onClick={refresh}>{messages.retry}</button>
          </div>
        ) : null}
        {recordsState?.status === 'ready' && (records?.length ?? 0) === 0 ? <TableState title={messages.noMemories} /> : null}
        {recordsState?.status === 'ready' && records !== null && records.length > 0 ? (
          <div className="ea-table-scroll">
            <table className="ea-table" aria-label={messages.memories}>
              <thead><tr>
                <th scope="col">{messages.summary}</th>
                <th scope="col">{messages.memoryType}</th>
                <th scope="col">{messages.memoryStatus}</th>
                <th scope="col">{messages.scope}</th>
                <th scope="col">{messages.confidence}</th>
                <th scope="col">{messages.updatedAt}</th>
                <th scope="col">{messages.detail}</th>
              </tr></thead>
              <tbody>
                {records.map((record) => (
                  <tr key={record.memoryId}>
                    <td>{record.summaryText ?? record.canonicalText}</td>
                    <td>{record.memoryType}</td>
                    <td>{memoryStatusLabel(record.status, messages)}</td>
                    <td>{record.scope}</td>
                    <td>{record.confidence}</td>
                    <td>{record.updatedAt}</td>
                    <td><button type="button" className="ea-text-button" onClick={() => openDetail(record)}>{messages.detail}</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null}
        {recordsHasMore && recordsNextCursor !== null ? (
          <div className="ea-pagination">
            <span />
            <button className="ea-button" type="button" onClick={() => void loadMoreRecords()}>{messages.loadMore}</button>
          </div>
        ) : null}
      </section>
      {detailState?.status === 'loading' ? <p role="status">{messages.loading}</p> : null}
      {detailState?.status === 'error' ? (
        <div className="ea-message is-error" role="alert">
          <strong>{messages.error}</strong><p>{failureText(detailState.reason, messages)}</p>
        </div>
      ) : null}
      {detail !== null ? (
        <section className="ea-panel" aria-label={messages.detail}>
          <h3>{messages.detail}: {detail.memoryId}</h3>
          <dl className="ea-seat-consumption-metrics">
            <div><dt>{messages.memoryType}</dt><dd>{detail.memoryType}</dd></div>
            <div><dt>{messages.memoryStatus}</dt><dd>{memoryStatusLabel(detail.status, messages)}</dd></div>
            <div><dt>{messages.scope}</dt><dd>{detail.scope}</dd></div>
            <div><dt>{messages.subjectLabel}</dt><dd>{detail.subject ?? '—'}</dd></div>
            <div><dt>{messages.confidence}</dt><dd>{detail.confidence}</dd></div>
            <div><dt>{messages.sensitivity}</dt><dd>{detail.sensitivityLevel ?? '—'}</dd></div>
          </dl>
          <h4>{messages.canonicalText}</h4>
          <p>{detail.canonicalText}</p>
          {detail.summaryText ? <><h4>{messages.summary}</h4><p>{detail.summaryText}</p></> : null}
        </section>
      ) : null}
    </div>
  );
}
