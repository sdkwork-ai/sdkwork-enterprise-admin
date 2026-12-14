import { useCallback, useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import type { ConsoleLocale } from '@sdkwork/enterprise-admin-pc-core';
import { knowledgeMessages, type KnowledgeMessages } from '../i18n.ts';
import {
  EnterpriseAdminKnowledgeServiceError,
  type EnterpriseAdminKnowledgeService,
  type KnowledgeSpaceScope,
  type KnowledgeSpaceSummary,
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
const KNOWLEDGE_SCOPES: readonly KnowledgeSpaceScope[] = ['personal', 'team', 'public', 'enterprise'];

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

function scopeLabel(scope: KnowledgeSpaceScope, messages: KnowledgeMessages): string {
  const labels: Readonly<Record<KnowledgeSpaceScope, string>> = {
    personal: messages.kbScopePersonal,
    team: messages.kbScopeTeam,
    public: messages.kbScopePublic,
    enterprise: messages.kbScopeEnterprise,
  };
  return labels[scope];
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
  const [scope, setScope] = useState<KnowledgeSpaceScope>('personal');
  const [spaces, setSpaces] = useState<readonly KnowledgeSpaceSummary[] | null>(null);
  const [spacesState, setSpacesState] = useState<LoadState>({ status: 'loading' });
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const [revision, setRevision] = useState(0);
  const spacesRequest = useRef(0);
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const refresh = useCallback(() => setRevision((value) => value + 1), []);

  useEffect(() => {
    const current = ++spacesRequest.current;
    setSpacesState({ status: 'loading' });
    void service.listSpaces({ pageSize: PAGE_SIZE, scope }).then((page) => {
      if (current !== spacesRequest.current) return;
      setSpaces(page.items);
      setNextCursor(page.nextCursor);
      setHasMore(page.hasMore);
      setSpacesState({ status: 'ready' });
    }).catch((reason: unknown) => {
      if (current === spacesRequest.current) setSpacesState({ status: 'error', reason });
    });
  }, [revision, scope, service]);

  const loadMore = async (): Promise<void> => {
    if (nextCursor === null) return;
    try {
      const page = await service.listSpaces({ cursor: nextCursor, pageSize: PAGE_SIZE, scope });
      setSpaces((current) => [...(current ?? []), ...page.items]);
      setNextCursor(page.nextCursor);
      setHasMore(page.hasMore);
    } catch {
      setSpacesState({ status: 'error', reason: new Error('load more failed') });
    }
  };

  const handleTabKeyDown = (index: number) => (event: KeyboardEvent<HTMLButtonElement>): void => {
    const lastIndex = KNOWLEDGE_SCOPES.length - 1;
    let nextIndex: number | null = null;
    if (event.key === 'ArrowRight') nextIndex = index === lastIndex ? 0 : index + 1;
    if (event.key === 'ArrowLeft') nextIndex = index === 0 ? lastIndex : index - 1;
    if (event.key === 'Home') nextIndex = 0;
    if (event.key === 'End') nextIndex = lastIndex;
    if (nextIndex === null) return;
    event.preventDefault();
    const nextScope = KNOWLEDGE_SCOPES[nextIndex];
    if (nextScope !== undefined) setScope(nextScope);
    tabRefs.current[nextIndex]?.focus();
  };

  return (
    <div className="ea-page-stack ea-knowledge-page ea-fill-page">
      <h2 className="ea-sr-only">{messages.kbTitle}</h2>
      <div className="ea-tabs" role="tablist" aria-label={messages.kbTitle}>
        {KNOWLEDGE_SCOPES.map((value, index) => (
          <button
            ref={(node) => { tabRefs.current[index] = node; }}
            key={value}
            id={`ea-knowledge-tab-${value}`}
            className={`ea-tab${scope === value ? ' is-active' : ''}`}
            type="button"
            role="tab"
            tabIndex={scope === value ? 0 : -1}
            aria-selected={scope === value}
            aria-controls="ea-knowledge-panel"
            onClick={() => setScope(value)}
            onKeyDown={handleTabKeyDown(index)}
          >
            {scopeLabel(value, messages)}
          </button>
        ))}
      </div>
      <section
        id="ea-knowledge-panel"
        className="ea-panel ea-table-panel"
        role="tabpanel"
        aria-labelledby={`ea-knowledge-tab-${scope}`}
        aria-label={messages.kbTitle}
      >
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
            <table className="ea-table ea-knowledge-bases-table" aria-label={scopeLabel(scope, messages)}>
              <thead><tr>
                <th scope="col">{messages.spaceId}</th>
                <th scope="col">{messages.spaceName}</th>
                <th scope="col">{messages.spaceStatus}</th>
                <th scope="col">{messages.description}</th>
                <th scope="col">{messages.okf}</th>
              </tr></thead>
              <tbody>
                {spaces.map((space) => (
                  <tr key={space.id}>
                    <td>{space.id}</td>
                    <td><strong>{space.name}</strong></td>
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
    </div>
  );
}
