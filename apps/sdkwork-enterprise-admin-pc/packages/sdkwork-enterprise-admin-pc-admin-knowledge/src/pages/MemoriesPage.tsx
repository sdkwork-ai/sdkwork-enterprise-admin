import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { ConsoleLocale } from '@sdkwork/enterprise-admin-pc-core';
import { knowledgeMessages, type KnowledgeMessages } from '../i18n.ts';
import {
  EnterpriseAdminMemoryServiceError,
  type EnterpriseAdminMemoryService,
  type MemoryRecordSummary,
  type MemorySpaceSummary,
} from '../services/memoryService.ts';
import './memories.css';

export interface MemoriesPageProps {
  readonly service: EnterpriseAdminMemoryService;
  readonly locale: ConsoleLocale;
  /** Opens the standalone memory detail page (`/memories/{spaceId}/{memoryId}`). */
  readonly onOpenMemory: (spaceId: string, memoryId: string) => void;
}

type LoadState =
  | { readonly status: 'loading' }
  | { readonly status: 'ready' }
  | { readonly status: 'error'; readonly reason: unknown };

/**
 * Memory taxonomy (professional classification, three orthogonal facets):
 * - Ownership: which kind of subject owns the memory's space
 *   (user / agent / organization), derived from the space's owner subject.
 * - Retention: working/session memories are short-lived; every canonical
 *   type is long-term memory.
 * - Content type: the record's own memoryType (semantic, episodic, ...).
 * Every memory belongs to exactly one space, so ownership and the owning
 * space are per-record facts shown in the list, not a pre-list selector.
 */
type OwnerKind = 'user' | 'agent' | 'organization';
type RetentionKind = 'longterm' | 'working';

const PAGE_SIZE = 20;
const SPACE_PAGE_SIZE = 100;
const MAX_SPACE_PAGES = 20;
const MAX_FETCH_PAGES = 25;

const ALL_MEMORY_TYPES: readonly MemoryRecordSummary['memoryType'][] = [
  'working', 'session', 'semantic', 'episodic', 'procedural', 'habit', 'relationship', 'domain_knowledge',
];
const ALL_MEMORY_STATUSES: readonly MemoryRecordSummary['status'][] = [
  'candidate', 'active', 'inactive', 'superseded', 'deleted', 'rejected',
];

function ownerKindOfSpace(space: MemorySpaceSummary | undefined): OwnerKind | null {
  if (space === undefined) return null;
  if (space.ownerSubjectType === 'user') return 'user';
  if (space.ownerSubjectType === 'agent') return 'agent';
  return 'organization';
}

function retentionOf(record: MemoryRecordSummary): RetentionKind {
  return record.memoryType === 'working' || record.memoryType === 'session' ? 'working' : 'longterm';
}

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

function ownerKindLabel(kind: OwnerKind, messages: KnowledgeMessages): string {
  const labels: Readonly<Record<OwnerKind, string>> = {
    user: messages.ownerUser,
    agent: messages.ownerAgent,
    organization: messages.ownerOrganization,
  };
  return labels[kind];
}

function retentionLabel(kind: RetentionKind, messages: KnowledgeMessages): string {
  return kind === 'longterm' ? messages.retentionLongterm : messages.retentionWorking;
}

function memoryTypeLabel(type: MemoryRecordSummary['memoryType'], messages: KnowledgeMessages): string {
  const labels: Readonly<Record<MemoryRecordSummary['memoryType'], string>> = {
    working: messages.typeWorking,
    session: messages.typeSession,
    semantic: messages.typeSemantic,
    episodic: messages.typeEpisodic,
    procedural: messages.typeProcedural,
    habit: messages.typeHabit,
    relationship: messages.typeRelationship,
    domain_knowledge: messages.typeDomainKnowledge,
  };
  return labels[type];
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

function memoryStatusBadgeClass(status: MemoryRecordSummary['status']): string {
  const classes: Readonly<Record<MemoryRecordSummary['status'], string>> = {
    candidate: 'is-pending',
    active: 'is-active',
    inactive: 'is-inactive',
    superseded: 'is-inactive',
    deleted: 'is-error',
    rejected: 'is-inactive',
  };
  return classes[status];
}

function formatDateTime(value: string, locale: ConsoleLocale): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat(locale === 'zh-CN' ? 'zh-CN' : 'en-US', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(date);
}

function formatConfidence(value: number): string {
  return value >= 0 && value <= 1 ? `${Math.round(value * 100)}%` : String(value);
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

export function MemoriesPage({ service, locale, onOpenMemory }: MemoriesPageProps) {
  const messages = knowledgeMessages(locale);
  const [spacesById, setSpacesById] = useState<ReadonlyMap<string, MemorySpaceSummary>>(new Map());
  const [spacesSettled, setSpacesSettled] = useState(false);
  const [keyword, setKeyword] = useState('');
  const [debouncedKeyword, setDebouncedKeyword] = useState('');
  const [ownerFilter, setOwnerFilter] = useState<'all' | OwnerKind>('all');
  const [retentionFilter, setRetentionFilter] = useState<'all' | RetentionKind>('all');
  const [typeFilter, setTypeFilter] = useState<'all' | MemoryRecordSummary['memoryType']>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | MemoryRecordSummary['status']>('all');
  const [records, setRecords] = useState<readonly MemoryRecordSummary[]>([]);
  const [recordsState, setRecordsState] = useState<LoadState>({ status: 'loading' });
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [revision, setRevision] = useState(0);
  const recordsRequest = useRef(0);

  const refresh = useCallback(() => setRevision((value) => value + 1), []);

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedKeyword(keyword.trim()), 220);
    return () => window.clearTimeout(timer);
  }, [keyword]);

  // The owning space is a per-record fact, so the full space directory is
  // loaded once (bounded cursor walk) to label each record's owner kind and
  // space name. Failure degrades to space ids and an unfiltered owner facet.
  useEffect(() => {
    let cancelled = false;
    void (async (): Promise<void> => {
      const byId = new Map<string, MemorySpaceSummary>();
      let cursor: string | undefined;
      for (let page = 0; page < MAX_SPACE_PAGES; page += 1) {
        const result = await service.listSpaces({
          pageSize: SPACE_PAGE_SIZE,
          ...(cursor === undefined ? {} : { cursor }),
        });
        if (cancelled) return;
        for (const space of result.items) byId.set(space.spaceId, space);
        if (!result.hasMore || result.nextCursor === null) break;
        cursor = result.nextCursor;
      }
      if (!cancelled) {
        setSpacesById(byId);
        setSpacesSettled(true);
      }
    })().catch(() => {
      if (!cancelled) setSpacesSettled(true);
    });
    return () => { cancelled = true; };
  }, [service]);

  const matchesFilters = useCallback((record: MemoryRecordSummary): boolean => {
    if (typeFilter !== 'all' && record.memoryType !== typeFilter) return false;
    if (statusFilter !== 'all' && record.status !== statusFilter) return false;
    if (retentionFilter !== 'all' && retentionOf(record) !== retentionFilter) return false;
    if (ownerFilter !== 'all') {
      const kind = ownerKindOfSpace(spacesById.get(record.spaceId));
      if (kind !== ownerFilter) return false;
    }
    return true;
  }, [ownerFilter, retentionFilter, spacesById, statusFilter, typeFilter]);

  const matchesRef = useRef(matchesFilters);
  matchesRef.current = matchesFilters;

  // Tenant-wide cursor list with client-side facet filtering: keep fetching
  // server pages until a full visible page is collected or the stream ends,
  // so filtered views never render short pages while more matches exist.
  const fetchVisiblePage = useCallback(async (
    request: number,
    startCursor: string | null,
    append: boolean,
  ): Promise<void> => {
    const collected: MemoryRecordSummary[] = [];
    let cursor: string | null = startCursor;
    let pageHasMore = false;
    let pageNextCursor: string | null = null;
    for (let fetched = 0; fetched < MAX_FETCH_PAGES; fetched += 1) {
      const page = await service.listMemories({
        pageSize: PAGE_SIZE,
        ...(cursor === null ? {} : { cursor }),
        ...(debouncedKeyword === '' ? {} : { q: debouncedKeyword }),
      });
      if (request !== recordsRequest.current) return;
      for (const record of page.items) {
        if (matchesRef.current(record)) collected.push(record);
      }
      pageHasMore = page.hasMore;
      pageNextCursor = page.nextCursor;
      if (collected.length >= PAGE_SIZE || !page.hasMore || page.nextCursor === null) break;
      cursor = page.nextCursor;
    }
    if (request !== recordsRequest.current) return;
    setRecords((current) => append ? [...current, ...collected] : collected);
    setNextCursor(pageNextCursor);
    setHasMore(pageHasMore);
    setRecordsState({ status: 'ready' });
    setLoadingMore(false);
  }, [debouncedKeyword, service]);

  useEffect(() => {
    if (!spacesSettled) return;
    const request = ++recordsRequest.current;
    setRecordsState({ status: 'loading' });
    setRecords([]);
    setLoadingMore(false);
    void fetchVisiblePage(request, null, false).catch((reason: unknown) => {
      if (request === recordsRequest.current) {
        setRecordsState({ status: 'error', reason });
        setLoadingMore(false);
      }
    });
  }, [fetchVisiblePage, ownerFilter, retentionFilter, revision, spacesSettled, statusFilter, typeFilter]);

  const loadMore = (): void => {
    if (nextCursor === null || loadingMore) return;
    const request = ++recordsRequest.current;
    setLoadingMore(true);
    void fetchVisiblePage(request, nextCursor, true).catch((reason: unknown) => {
      if (request === recordsRequest.current) {
        setRecordsState({ status: 'error', reason });
        setLoadingMore(false);
      }
    });
  };

  const ownerTabs: readonly { readonly value: 'all' | OwnerKind; readonly label: string }[] = useMemo(() => [
    { value: 'all', label: messages.memories },
    { value: 'user', label: messages.ownerUser },
    { value: 'agent', label: messages.ownerAgent },
    { value: 'organization', label: messages.ownerOrganization },
  ], [messages]);

  return (
    <div className="ea-page-stack ea-memory-page ea-fill-page">
      <div className="ea-memory-page-head">
        <div>
          <p className="ea-eyebrow">{messages.memEyebrow}</p>
          <h1>{messages.memories}</h1>
          <p>{messages.memDescription}</p>
        </div>
      </div>
      <div className="ea-memory-facetbar">
        <div className="ea-memory-owner-tabs" role="group" aria-label={messages.ownership}>
          {ownerTabs.map((tab) => (
            <button
              key={tab.value}
              type="button"
              className={`ea-button${ownerFilter === tab.value ? ' is-primary' : ''}`}
              aria-pressed={ownerFilter === tab.value}
              onClick={() => setOwnerFilter(tab.value)}
            >
              {tab.label}
            </button>
          ))}
        </div>
        <label className="ea-memory-filter-field">
          <span>{messages.lifecycle}</span>
          <select
            value={retentionFilter}
            aria-label={messages.lifecycle}
            onChange={(event) => setRetentionFilter(event.target.value as 'all' | RetentionKind)}
          >
            <option value="all">{messages.retentionAll}</option>
            <option value="longterm">{messages.retentionLongterm}</option>
            <option value="working">{messages.retentionWorking}</option>
          </select>
        </label>
        <label className="ea-memory-filter-field">
          <span>{messages.memoryType}</span>
          <select
            value={typeFilter}
            aria-label={messages.memoryType}
            onChange={(event) => setTypeFilter(event.target.value as 'all' | MemoryRecordSummary['memoryType'])}
          >
            <option value="all">{messages.typeAll}</option>
            {ALL_MEMORY_TYPES.map((type) => (
              <option key={type} value={type}>{memoryTypeLabel(type, messages)}</option>
            ))}
          </select>
        </label>
        <label className="ea-memory-filter-field">
          <span>{messages.memoryStatus}</span>
          <select
            value={statusFilter}
            aria-label={messages.memoryStatus}
            onChange={(event) => setStatusFilter(event.target.value as 'all' | MemoryRecordSummary['status'])}
          >
            <option value="all">{messages.statusAll}</option>
            {ALL_MEMORY_STATUSES.map((status) => (
              <option key={status} value={status}>{memoryStatusLabel(status, messages)}</option>
            ))}
          </select>
        </label>
        <label className="ea-search-field ea-memory-search-field">
          <input
            value={keyword}
            aria-label={messages.searchMemories}
            placeholder={messages.searchMemories}
            onChange={(event) => setKeyword(event.target.value)}
          />
        </label>
      </div>
      <section className="ea-panel ea-table-panel ea-memory-records-panel" aria-label={messages.memories}>
        <div className="ea-table-toolbar">
          <strong>{messages.memories}</strong>
          <span className="ea-toolbar-spacer" />
          <button className="ea-button" type="button" onClick={refresh}>{messages.retry}</button>
        </div>
        {recordsState.status === 'loading' ? <TableState title={messages.loading} loading /> : null}
        {recordsState.status === 'error' ? (
          <div className="ea-message is-error" role="alert">
            <strong>{messages.error}</strong><p>{failureText(recordsState.reason, messages)}</p>
            <button className="ea-button" type="button" onClick={refresh}>{messages.retry}</button>
          </div>
        ) : null}
        {recordsState.status === 'ready' && records.length === 0 ? <TableState title={messages.noMemories} /> : null}
        {recordsState.status === 'ready' && records.length > 0 ? (
          <div className="ea-table-scroll">
            <table className="ea-table ea-memories-table" aria-label={messages.memories}>
              <thead><tr>
                <th scope="col">{messages.summary}</th>
                <th scope="col">{messages.category}</th>
                <th scope="col">{messages.memoryType}</th>
                <th scope="col">{messages.memoryStatus}</th>
                <th scope="col">{messages.memorySpace}</th>
                <th scope="col">{messages.confidence}</th>
                <th scope="col">{messages.updatedAt}</th>
              </tr></thead>
              <tbody>
                {records.map((record) => {
                  const space = spacesById.get(record.spaceId);
                  const ownerKind = ownerKindOfSpace(space);
                  return (
                    <tr key={record.memoryId}>
                      <td>
                        <div className="ea-memory-record-title">
                          <button
                            type="button"
                            className="ea-text-button"
                            title={record.summaryText ?? record.canonicalText}
                            onClick={() => onOpenMemory(record.spaceId, record.memoryId)}
                          >
                            {record.summaryText ?? record.canonicalText}
                          </button>
                          <small>{record.memoryId}</small>
                        </div>
                      </td>
                      <td>
                        <span className="ea-memory-category-cell">
                          {ownerKind !== null ? (
                            <span className="ea-status-badge">{ownerKindLabel(ownerKind, messages)}</span>
                          ) : null}
                          <span className="ea-status-badge">{retentionLabel(retentionOf(record), messages)}</span>
                        </span>
                      </td>
                      <td>{memoryTypeLabel(record.memoryType, messages)}</td>
                      <td>
                        <span className={`ea-status-badge ${memoryStatusBadgeClass(record.status)}`}>
                          <i aria-hidden="true" />{memoryStatusLabel(record.status, messages)}
                        </span>
                      </td>
                      <td>
                        <div className="ea-memory-record-title">
                          <strong>{space?.displayName ?? record.spaceId}</strong>
                          {space !== undefined ? <small>{record.spaceId}</small> : null}
                        </div>
                      </td>
                      <td>{formatConfidence(record.confidence)}</td>
                      <td>{formatDateTime(record.updatedAt, locale)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : null}
        {hasMore && nextCursor !== null ? (
          <div className="ea-pagination">
            <span />
            <button className="ea-button" type="button" disabled={loadingMore} onClick={loadMore}>
              {loadingMore ? messages.loading : messages.loadMore}
            </button>
          </div>
        ) : null}
      </section>
    </div>
  );
}
