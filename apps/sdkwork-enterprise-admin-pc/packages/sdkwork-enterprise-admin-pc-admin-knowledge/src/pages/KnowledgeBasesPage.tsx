import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import type { ConsoleLocale } from '@sdkwork/enterprise-admin-pc-core';
import { knowledgeMessages, type KnowledgeMessages } from '../i18n.ts';
import {
  EnterpriseAdminKnowledgeServiceError,
  type EnterpriseAdminKnowledgeService,
  type KnowledgeSpaceMemberSummary,
  type KnowledgeSpaceSummary,
  type KnowledgeSourceSummary,
} from '../services/knowledgeService.ts';

export interface KnowledgeBasesPageProps {
  readonly service: EnterpriseAdminKnowledgeService;
  readonly locale: ConsoleLocale;
}

type LoadState =
  | { readonly status: 'loading' }
  | { readonly status: 'ready' }
  | { readonly status: 'error'; readonly reason: unknown };

const PAGE_SIZE = 20;

function failureText(reason: unknown, messages: KnowledgeMessages): string {
  if (reason instanceof EnterpriseAdminKnowledgeServiceError) {
    const errors: Readonly<Record<EnterpriseAdminKnowledgeServiceError['code'], string>> = {
      AUTH_REQUIRED: messages.authRequired,
      PERMISSION_DENIED: messages.permissionDeniedKnowledge,
      NOT_FOUND: messages.notFoundKnowledge,
      VALIDATION_FAILED: messages.validationFailed,
      REQUEST_FAILED: messages.requestFailed,
      INVALID_RESPONSE: messages.invalid,
    };
    return errors[reason.code];
  }
  return messages.operationFailed;
}

function spaceStatusLabel(status: KnowledgeSpaceSummary['status'], messages: KnowledgeMessages): string {
  const labels: Readonly<Record<KnowledgeSpaceSummary['status'], string>> = {
    provisioning: messages.provisioning,
    active: messages.active,
    archived: messages.archived,
    deleted: messages.deleted,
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

export function KnowledgeBasesPage({ service, locale }: KnowledgeBasesPageProps) {
  const messages = knowledgeMessages(locale);
  const [spaces, setSpaces] = useState<readonly KnowledgeSpaceSummary[] | null>(null);
  const [spacesState, setSpacesState] = useState<LoadState>({ status: 'loading' });
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const [selectedId, setSelectedId] = useState('');
  const [members, setMembers] = useState<readonly KnowledgeSpaceMemberSummary[] | null>(null);
  const [membersState, setMembersState] = useState<LoadState | null>(null);
  const [membersNextCursor, setMembersNextCursor] = useState<string | null>(null);
  const [membersHasMore, setMembersHasMore] = useState(false);
  const [sources, setSources] = useState<readonly KnowledgeSourceSummary[] | null>(null);
  const [sourcesState, setSourcesState] = useState<LoadState>({ status: 'loading' });
  const [revision, setRevision] = useState(0);
  const spacesRequest = useRef(0);
  const membersRequest = useRef(0);

  const refresh = useCallback(() => setRevision((value) => value + 1), []);

  useEffect(() => {
    const current = ++spacesRequest.current;
    setSpacesState({ status: 'loading' });
    void service.listSpaces({ pageSize: PAGE_SIZE }).then((page) => {
      if (current !== spacesRequest.current) return;
      setSpaces(page.items);
      setNextCursor(page.nextCursor);
      setHasMore(page.hasMore);
      setSelectedId((previous) => previous !== '' ? previous : (page.items[0]?.id ?? ''));
      setSpacesState({ status: 'ready' });
    }).catch((reason: unknown) => {
      if (current === spacesRequest.current) setSpacesState({ status: 'error', reason });
    });
  }, [revision, service]);

  useEffect(() => {
    const current = ++membersRequest.current;
    if (selectedId === '') {
      setMembers(null);
      setMembersState(null);
      setMembersNextCursor(null);
      setMembersHasMore(false);
      return;
    }
    setMembersState({ status: 'loading' });
    setMembersNextCursor(null);
    setMembersHasMore(false);
    void service.listSpaceMembers(selectedId, { pageSize: PAGE_SIZE }).then((page) => {
      if (current !== membersRequest.current) return;
      setMembers(page.items);
      setMembersNextCursor(page.nextCursor);
      setMembersHasMore(page.hasMore);
      setMembersState({ status: 'ready' });
    }).catch((reason: unknown) => {
      if (current === membersRequest.current) setMembersState({ status: 'error', reason });
    });
  }, [revision, selectedId, service]);

  useEffect(() => {
    let current = true;
    setSourcesState({ status: 'loading' });
    void service.listSources({ pageSize: PAGE_SIZE }).then((page) => {
      if (!current) return;
      setSources(page.items);
      setSourcesState({ status: 'ready' });
    }).catch((reason: unknown) => {
      if (current) setSourcesState({ status: 'error', reason });
    });
    return () => { current = false; };
  }, [revision, service]);

  const loadMore = async (): Promise<void> => {
    if (nextCursor === null) return;
    try {
      const page = await service.listSpaces({ cursor: nextCursor, pageSize: PAGE_SIZE });
      setSpaces((current) => [...(current ?? []), ...page.items]);
      setNextCursor(page.nextCursor);
      setHasMore(page.hasMore);
    } catch {
      setSpacesState({ status: 'error', reason: new Error('load more failed') });
    }
  };

  const loadMoreMembers = async (): Promise<void> => {
    if (membersNextCursor === null || selectedId === '') return;
    const request = membersRequest.current;
    const cursor = membersNextCursor;
    try {
      const page = await service.listSpaceMembers(selectedId, { cursor, pageSize: PAGE_SIZE });
      if (request !== membersRequest.current) return;
      setMembers((current) => {
        const existing = new Set((current ?? []).map((member) => `${member.subjectType}:${member.subjectId}`));
        return [...(current ?? []), ...page.items.filter((member) => !existing.has(`${member.subjectType}:${member.subjectId}`))];
      });
      setMembersNextCursor(page.nextCursor);
      setMembersHasMore(page.hasMore);
    } catch (reason) {
      if (request === membersRequest.current) setMembersState({ status: 'error', reason });
    }
  };

  const selected = (spaces ?? []).find((space) => space.id === selectedId) ?? null;

  return (
    <div className="ea-page-stack ea-knowledge-page">
      <section className="ea-page-intro">
        <p className="ea-eyebrow">{messages.kbEyebrow}</p>
        <h2>{messages.kbTitle}</h2>
        <p>{messages.kbDescription}</p>
      </section>
      <section className="ea-panel ea-table-panel" aria-label={messages.kbTitle}>
        <div className="ea-table-toolbar">
          <strong>{messages.kbTitle}</strong>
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
        {spacesState.status === 'ready' && (spaces?.length ?? 0) === 0 ? <TableState title={messages.empty} /> : null}
        {spacesState.status === 'ready' && spaces !== null && spaces.length > 0 ? (
          <div className="ea-table-scroll">
            <table className="ea-table" aria-label={messages.kbTitle}>
              <thead><tr>
                <th scope="col">{messages.spaceName}</th>
                <th scope="col">{messages.spaceStatus}</th>
                <th scope="col">{messages.description}</th>
                <th scope="col">{messages.okf}</th>
              </tr></thead>
              <tbody>
                {spaces.map((space) => (
                  <tr key={space.id} aria-selected={space.id === selectedId}>
                    <td>
                      <button type="button" className="ea-text-button" onClick={() => setSelectedId(space.id)}>
                        <strong>{space.name}</strong><small>{space.id}</small>
                      </button>
                    </td>
                    <td>{spaceStatusLabel(space.status, messages)}</td>
                    <td>{space.description ?? '—'}</td>
                    <td>{space.okfBundleInitialized ? messages.okfInitialized : messages.okfNotInitialized}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null}
        {hasMore && nextCursor !== null ? (
          <div className="ea-pagination">
            <span />
            <button className="ea-button" type="button" onClick={() => void loadMore()}>{messages.loadMore}</button>
          </div>
        ) : null}
      </section>
      {selected !== null ? (
        <section className="ea-panel" aria-label={messages.members}>
          <h3>{messages.members}: {selected.name}</h3>
          {membersState?.status === 'loading' ? <TableState title={messages.loading} loading /> : null}
          {membersState?.status === 'error' ? (
            <div className="ea-message is-error" role="alert">
              <strong>{messages.error}</strong><p>{failureText(membersState.reason, messages)}</p>
              <button className="ea-button" type="button" onClick={refresh}>{messages.retry}</button>
            </div>
          ) : null}
          {membersState?.status === 'ready' && (members?.length ?? 0) === 0 ? <p>{messages.noMembers}</p> : null}
          {membersState?.status === 'ready' && members !== null && members.length > 0 ? (
            <div className="ea-table-scroll">
              <table className="ea-table" aria-label={messages.members}>
                <thead><tr>
                  <th scope="col">{messages.subject}</th>
                  <th scope="col">{messages.subjectId}</th>
                  <th scope="col">{messages.role}</th>
                  <th scope="col">{messages.inherited}</th>
                </tr></thead>
                <tbody>
                  {members.map((member, index) => (
                    <tr key={`${member.subjectType}:${member.subjectId}:${index}`}>
                      <td>{member.subjectType}</td><td>{member.subjectId}</td><td>{member.role}</td>
                      <td>{member.inherited ? messages.inherited : messages.direct}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : null}
          {membersHasMore && membersNextCursor !== null ? (
            <div className="ea-pagination">
              <span />
              <button className="ea-button" type="button" onClick={() => void loadMoreMembers()}>{messages.loadMore}</button>
            </div>
          ) : null}
        </section>
      ) : null}
      <section className="ea-panel ea-table-panel" aria-label={messages.sources}>
        <div className="ea-table-toolbar">
          <strong>{messages.sources}</strong>
          <span className="ea-muted">{messages.sourcesScopeHint}</span>
        </div>
        {sourcesState.status === 'loading' ? <TableState title={messages.loading} loading /> : null}
        {sourcesState.status === 'error' ? (
          <div className="ea-message is-error" role="alert">
            <strong>{messages.error}</strong><p>{failureText(sourcesState.reason, messages)}</p>
            <button className="ea-button" type="button" onClick={refresh}>{messages.retry}</button>
          </div>
        ) : null}
        {sourcesState.status === 'ready' && (sources?.length ?? 0) === 0 ? <TableState title={messages.noSources} /> : null}
        {sourcesState.status === 'ready' && sources !== null && sources.length > 0 ? (
          <div className="ea-table-scroll">
            <table className="ea-table" aria-label={messages.sources}>
              <thead><tr>
                <th scope="col">{messages.spaceId}</th>
                <th scope="col">{messages.sourceType}</th>
                <th scope="col">{messages.provider}</th>
              </tr></thead>
              <tbody>
                {sources.map((source) => (
                  <tr key={source.id}>
                    <td>{source.spaceId}</td><td>{source.sourceType}</td><td>{source.provider ?? '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null}
      </section>
    </div>
  );
}
