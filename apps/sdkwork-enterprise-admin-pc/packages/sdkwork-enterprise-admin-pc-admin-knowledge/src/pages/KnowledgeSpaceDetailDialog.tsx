import { useCallback, useEffect, useId, useRef, useState } from 'react';
import type { KnowledgeMessages } from '../i18n.ts';
import {
  EnterpriseAdminKnowledgeServiceError,
  type EnterpriseAdminKnowledgeService,
  type KnowledgeBrowserNodeSummary,
  type KnowledgeBrowserView,
  type KnowledgeDocumentContentSummary,
  type KnowledgeMemberDirectory,
  type KnowledgeProviderBindingSummary,
  type KnowledgeSpaceMemberSummary,
  type KnowledgeSpaceScope,
  type KnowledgeSpaceSummary,
} from '../services/knowledgeService.ts';

export interface KnowledgeSpaceDetailDialogProps {
  readonly service: EnterpriseAdminKnowledgeService;
  readonly spaceId: string;
  readonly memberDirectory?: KnowledgeMemberDirectory | undefined;
  readonly messages: KnowledgeMessages;
  readonly onClose: () => void;
}

type DetailLoadState =
  | { readonly status: 'loading' }
  | { readonly status: 'ready'; readonly space: KnowledgeSpaceSummary }
  | { readonly status: 'error'; readonly reason: unknown };

type BrowserLoadState =
  | { readonly status: 'loading' }
  | {
      readonly status: 'ready';
      readonly items: readonly KnowledgeBrowserNodeSummary[];
      readonly nextCursor: string | null;
      readonly hasMore: boolean;
    }
  | { readonly status: 'error'; readonly reason: unknown };

type ContentLoadState =
  | { readonly status: 'idle' }
  | { readonly status: 'loading' }
  | { readonly status: 'ready'; readonly content: KnowledgeDocumentContentSummary }
  | { readonly status: 'error'; readonly reason: unknown };

type MembersLoadState =
  | { readonly status: 'loading' }
  | {
      readonly status: 'ready';
      readonly items: readonly KnowledgeSpaceMemberSummary[];
      readonly nextCursor: string | null;
      readonly hasMore: boolean;
    }
  | { readonly status: 'error'; readonly reason: unknown };

type BindingsLoadState =
  | { readonly status: 'loading' }
  | { readonly status: 'ready'; readonly items: readonly KnowledgeProviderBindingSummary[] }
  | { readonly status: 'error'; readonly reason: unknown };

interface FolderCrumb {
  readonly id: string;
  readonly name: string;
}

const DEFAULT_AVATAR = '📘';
const BROWSER_VIEWS: readonly KnowledgeBrowserView[] = ['files', 'okf_bundle', 'outputs'];
const BROWSER_PAGE_SIZE = 50;
const MEMBER_PAGE_SIZE = 50;
const BINDING_PAGE_SIZE = 50;

function detailFailureText(reason: unknown, messages: KnowledgeMessages): string {
  if (reason instanceof EnterpriseAdminKnowledgeServiceError) {
    const codes: Readonly<Record<EnterpriseAdminKnowledgeServiceError['code'], string>> = {
      AUTH_REQUIRED: messages.authRequired,
      PERMISSION_DENIED: messages.permissionDeniedKnowledge,
      ORGANIZATION_LOGIN_REQUIRED: messages.organizationLoginRequired,
      NOT_FOUND: messages.notFoundKnowledge,
      VALIDATION_FAILED: messages.validationFailed,
      REQUEST_FAILED: messages.requestFailed,
      INVALID_RESPONSE: messages.invalid,
    };
    return codes[reason.code];
  }
  return messages.operationFailed;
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

function statusLabel(space: KnowledgeSpaceSummary, messages: KnowledgeMessages): string {
  const labels: Readonly<Record<KnowledgeSpaceSummary['status'], string>> = {
    provisioning: messages.provisioning,
    active: messages.active,
    archived: messages.archived,
    deleted: messages.deleted,
  };
  return labels[space.status];
}

function viewLabel(view: KnowledgeBrowserView, messages: KnowledgeMessages): string {
  const labels: Readonly<Record<KnowledgeBrowserView, string>> = {
    files: messages.kbDetailBrowserFiles,
    okf_bundle: messages.kbDetailBrowserOkf,
    outputs: messages.kbDetailBrowserOutputs,
  };
  return labels[view];
}

function nodeTypeLabel(nodeType: string, messages: KnowledgeMessages): string {
  const labels: Readonly<Record<string, string>> = {
    folder: messages.kbDetailNodeFolder,
    document: messages.kbDetailNodeDocument,
    okf_concept: messages.kbDetailNodeOkfConcept,
    candidate: messages.kbDetailNodeCandidate,
    answer: messages.kbDetailNodeAnswer,
    report: messages.kbDetailNodeReport,
    virtual_folder: messages.kbDetailNodeVirtualFolder,
  };
  return labels[nodeType] ?? nodeType;
}

function nodeGlyph(node: KnowledgeBrowserNodeSummary): string {
  if (node.nodeType === 'folder' || node.nodeType === 'virtual_folder') return '📁';
  if (node.nodeType === 'okf_concept') return '📘';
  if (node.nodeType === 'candidate') return '🧩';
  if (node.nodeType === 'answer') return '💬';
  if (node.nodeType === 'report') return '📊';
  return '📄';
}

function roleLabel(role: string, messages: KnowledgeMessages): string {
  if (role === 'owner') return messages.kbDetailRoleOwner;
  if (role === 'writer') return messages.kbDetailRoleWriter;
  if (role === 'reader') return messages.kbDetailRoleReader;
  return role;
}

function subjectTypeLabel(subjectType: string, messages: KnowledgeMessages): string {
  if (subjectType === 'user') return messages.kbDetailSubjectUser;
  if (subjectType === 'group') return messages.kbDetailSubjectGroup;
  if (subjectType === 'domain') return messages.kbDetailSubjectDomain;
  if (subjectType === 'app') return messages.kbDetailSubjectApp;
  return subjectType;
}

function bindingStateLabel(state: string, messages: KnowledgeMessages): string {
  const labels: Readonly<Record<string, string>> = {
    draft: messages.kbDetailBindingDraft,
    testing: messages.kbDetailBindingTesting,
    active: messages.kbDetailBindingActive,
    degraded: messages.kbDetailBindingDegraded,
    disabled: messages.kbDetailBindingDisabled,
    failed: messages.kbDetailBindingFailed,
  };
  return labels[state] ?? state;
}

function formatBytes(value: string | null): string {
  if (value === null || !/^[0-9]+$/.test(value)) return '—';
  let size = BigInt(value);
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  let unit = 0;
  while (size >= 1024n && unit < units.length - 1) {
    size /= 1024n;
    unit += 1;
  }
  return `${size.toString()} ${units[unit]}`;
}

export function KnowledgeSpaceDetailDialog({
  service,
  spaceId,
  memberDirectory,
  messages,
  onClose,
}: KnowledgeSpaceDetailDialogProps) {
  const titleId = useId();
  const closeRef = useRef<HTMLButtonElement>(null);
  const closeHandlerRef = useRef(onClose);
  closeHandlerRef.current = onClose;

  const [spaceState, setSpaceState] = useState<DetailLoadState>({ status: 'loading' });
  const [spaceRevision, setSpaceRevision] = useState(0);
  const [view, setView] = useState<KnowledgeBrowserView>('files');
  const [folderPath, setFolderPath] = useState<readonly FolderCrumb[]>([]);
  const [browserState, setBrowserState] = useState<BrowserLoadState>({ status: 'loading' });
  const [browserRevision, setBrowserRevision] = useState(0);
  const browserCache = useRef(new Map<string, {
    readonly service: EnterpriseAdminKnowledgeService;
    readonly spaceRevision: number;
    readonly state: Extract<BrowserLoadState, { status: 'ready' }>;
  }>());
  const [loadingMore, setLoadingMore] = useState(false);
  const [loadMoreError, setLoadMoreError] = useState<string | null>(null);
  const [selectedNode, setSelectedNode] = useState<KnowledgeBrowserNodeSummary | null>(null);
  const [contentState, setContentState] = useState<ContentLoadState>({ status: 'idle' });
  const [contentRevision, setContentRevision] = useState(0);
  const [membersState, setMembersState] = useState<MembersLoadState>({ status: 'loading' });
  const [membersRevision, setMembersRevision] = useState(0);
  const [memberNames, setMemberNames] = useState<ReadonlyMap<string, string>>(new Map());
  const [loadingMoreMembers, setLoadingMoreMembers] = useState(false);
  const [bindingsState, setBindingsState] = useState<BindingsLoadState>({ status: 'loading' });
  const [bindingsRevision, setBindingsRevision] = useState(0);
  const requestedNameIdsRef = useRef(new Set<string>());

  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    closeRef.current?.focus();
    const onKeyDown = (event: globalThis.KeyboardEvent): void => {
      if (event.key === 'Escape') {
        event.preventDefault();
        closeHandlerRef.current();
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = previousOverflow;
    };
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    setSpaceState({ status: 'loading' });
    void service.retrieveSpace(spaceId, controller.signal).then((space) => {
      if (!controller.signal.aborted) setSpaceState({ status: 'ready', space });
    }).catch((reason: unknown) => {
      if (!controller.signal.aborted) setSpaceState({ status: 'error', reason });
    });
    return () => controller.abort();
  }, [service, spaceId, spaceRevision]);

  const currentParentId = folderPath.length > 0 ? folderPath[folderPath.length - 1]?.id ?? null : null;
  const browserCacheKey = `${spaceId}:${view}:${currentParentId ?? ''}`;

  useEffect(() => {
    const cached = browserCache.current.get(browserCacheKey);
    if (cached !== undefined && cached.service === service && cached.spaceRevision === spaceRevision) {
      setBrowserState(cached.state);
      setLoadMoreError(null);
      return;
    }
    const controller = new AbortController();
    setBrowserState({ status: 'loading' });
    setLoadMoreError(null);
    void service.listSpaceBrowser(spaceId, {
      view,
      ...(currentParentId === null ? {} : { parentId: currentParentId }),
      pageSize: BROWSER_PAGE_SIZE,
      signal: controller.signal,
    }).then((page) => {
      if (controller.signal.aborted) return;
      const nextState: Extract<BrowserLoadState, { status: 'ready' }> = {
        status: 'ready',
        items: page.items,
        nextCursor: page.nextCursor,
        hasMore: page.hasMore,
      };
      browserCache.current.set(browserCacheKey, { service, spaceRevision, state: nextState });
      setBrowserState(nextState);
    }).catch((reason: unknown) => {
      if (!controller.signal.aborted) setBrowserState({ status: 'error', reason });
    });
    return () => controller.abort();
  }, [browserCacheKey, browserRevision, service, spaceId, spaceRevision, view, currentParentId]);

  useEffect(() => {
    if (selectedNode === null || selectedNode.documentId === null) {
      setContentState({ status: 'idle' });
      return undefined;
    }
    const controller = new AbortController();
    setContentState({ status: 'loading' });
    void service.retrieveDocumentContent(selectedNode.documentId, controller.signal).then((content) => {
      if (!controller.signal.aborted) setContentState({ status: 'ready', content });
    }).catch((reason: unknown) => {
      if (!controller.signal.aborted) setContentState({ status: 'error', reason });
    });
    return () => controller.abort();
  }, [contentRevision, selectedNode, service]);

  useEffect(() => {
    const controller = new AbortController();
    setMembersState({ status: 'loading' });
    void service.listSpaceMembers(spaceId, {
      pageSize: MEMBER_PAGE_SIZE,
      signal: controller.signal,
    }).then((page) => {
      if (controller.signal.aborted) return;
      setMembersState({
        status: 'ready',
        items: page.items,
        nextCursor: page.nextCursor,
        hasMore: page.hasMore,
      });
    }).catch((reason: unknown) => {
      if (!controller.signal.aborted) setMembersState({ status: 'error', reason });
    });
    return () => controller.abort();
  }, [membersRevision, service, spaceId, spaceRevision]);

  useEffect(() => {
    if (memberDirectory === undefined || membersState.status !== 'ready') return undefined;
    const ids = [...new Set(
      membersState.items
        .filter((member) => member.subjectType === 'user'
          && !memberNames.has(member.subjectId)
          && !requestedNameIdsRef.current.has(member.subjectId))
        .map((member) => member.subjectId),
    )];
    if (ids.length === 0) return undefined;
    for (const id of ids) requestedNameIdsRef.current.add(id);
    let active = true;
    void memberDirectory.resolveNames(ids).then((names) => {
      if (!active || names.size === 0) return;
      setMemberNames((current) => {
        let changed = false;
        const next = new Map(current);
        for (const [id, name] of names) {
          if (!next.has(id) && name.trim().length > 0) {
            next.set(id, name);
            changed = true;
          }
        }
        return changed ? next : current;
      });
    }).catch(() => undefined);
    return () => { active = false; };
  }, [memberDirectory, memberNames, membersState]);

  useEffect(() => {
    const controller = new AbortController();
    setBindingsState({ status: 'loading' });
    void service.listSpaceProviderBindings(spaceId, {
      pageSize: BINDING_PAGE_SIZE,
      signal: controller.signal,
    }).then((page) => {
      if (!controller.signal.aborted) {
        setBindingsState({ status: 'ready', items: page.items });
      }
    }).catch((reason: unknown) => {
      if (!controller.signal.aborted) setBindingsState({ status: 'error', reason });
    });
    return () => controller.abort();
  }, [bindingsRevision, service, spaceId, spaceRevision]);

  const refreshSpace = useCallback(() => setSpaceRevision((value) => value + 1), []);

  const changeView = (next: KnowledgeBrowserView): void => {
    if (next === view) return;
    setView(next);
    setFolderPath([]);
    setSelectedNode(null);
    setContentState({ status: 'idle' });
  };

  const enterFolder = (node: KnowledgeBrowserNodeSummary): void => {
    const folderId = node.driveNodeId;
    if (folderId === null || folderId.trim().length === 0) return;
    setFolderPath((current) => [...current, { id: folderId, name: node.name }]);
    setSelectedNode(null);
    setContentState({ status: 'idle' });
  };

  const selectNode = (node: KnowledgeBrowserNodeSummary): void => {
    if (node.nodeType === 'folder' || node.nodeType === 'virtual_folder') {
      enterFolder(node);
      return;
    }
    setSelectedNode(node);
  };

  const loadMoreNodes = async (): Promise<void> => {
    if (browserState.status !== 'ready' || !browserState.hasMore || browserState.nextCursor === null || loadingMore) {
      return;
    }
    setLoadingMore(true);
    setLoadMoreError(null);
    try {
      const page = await service.listSpaceBrowser(spaceId, {
        view,
        ...(currentParentId === null ? {} : { parentId: currentParentId }),
        cursor: browserState.nextCursor,
        pageSize: BROWSER_PAGE_SIZE,
      });
      setBrowserState((current) => {
        if (current.status !== 'ready') return current;
        const nextState: Extract<BrowserLoadState, { status: 'ready' }> = {
          status: 'ready',
          items: [...current.items, ...page.items.filter((item) => !current.items.some((existing) => existing.id === item.id))],
          nextCursor: page.nextCursor,
          hasMore: page.hasMore,
        };
        browserCache.current.set(browserCacheKey, { service, spaceRevision, state: nextState });
        return nextState;
      });
    } catch (reason) {
      setLoadMoreError(detailFailureText(reason, messages));
    } finally {
      setLoadingMore(false);
    }
  };

  const loadMoreMembers = async (): Promise<void> => {
    if (membersState.status !== 'ready' || !membersState.hasMore || membersState.nextCursor === null || loadingMoreMembers) {
      return;
    }
    setLoadingMoreMembers(true);
    try {
      const page = await service.listSpaceMembers(spaceId, {
        cursor: membersState.nextCursor,
        pageSize: MEMBER_PAGE_SIZE,
      });
      setMembersState((current) => current.status === 'ready'
        ? {
            status: 'ready',
            items: [...current.items, ...page.items.filter((item) => !current.items.some((existing) => (
              existing.subjectType === item.subjectType && existing.subjectId === item.subjectId && existing.role === item.role
            )))],
            nextCursor: page.nextCursor,
            hasMore: page.hasMore,
          }
        : current);
    } catch {
      // Leave the loaded member page intact; the operator can retry by reopening the dialog.
    } finally {
      setLoadingMoreMembers(false);
    }
  };

  const space = spaceState.status === 'ready' ? spaceState.space : null;
  const creatorName = space === null || space.createdBy === null
    ? null
    : memberNames.get(space.createdBy) ?? null;

  useEffect(() => {
    if (space === null || space.createdBy === null || memberDirectory === undefined
      || memberNames.has(space.createdBy) || requestedNameIdsRef.current.has(space.createdBy)) {
      return undefined;
    }
    const creatorId = space.createdBy;
    requestedNameIdsRef.current.add(creatorId);
    let active = true;
    void memberDirectory.resolveNames([creatorId]).then((names) => {
      if (!active) return;
      const name = names.get(creatorId);
      if (name !== undefined && name.trim().length > 0) {
        setMemberNames((current) => {
          if (current.has(creatorId)) return current;
          const next = new Map(current);
          next.set(creatorId, name);
          return next;
        });
      }
    }).catch(() => undefined);
    return () => { active = false; };
  }, [memberDirectory, memberNames, space]);

  return (
    <div
      className="ea-overlay ea-knowledge-detail-overlay"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section
        className="ea-knowledge-detail-dialog"
        role="dialog"
        aria-modal="true"
        aria-label={messages.kbDetailTitle}
      >
        <header className="ea-knowledge-detail-header">
          <div className="ea-knowledge-detail-heading">
            <span className="ea-knowledge-avatar" aria-hidden="true">{space?.icon ?? DEFAULT_AVATAR}</span>
            <div>
              <h2 id={titleId}>{space?.name ?? messages.kbDetailTitle}</h2>
              {space !== null ? (
                <p>
                  {scopeLabel(space.scope, messages)} · {statusLabel(space, messages)}
                  {' · '}{messages.kbCreator}: {space.createdBy === null ? '—' : (creatorName ?? messages.kbCreatorUnknown)}
                </p>
              ) : (
                <p>{messages.kbDetailTitle}</p>
              )}
            </div>
          </div>
          <button
            ref={closeRef}
            className="ea-icon-button"
            type="button"
            aria-label={messages.close}
            onClick={onClose}
          >
            ×
          </button>
        </header>

        {spaceState.status === 'loading' ? (
          <div className="ea-table-state" role="status">
            <span className="ea-spinner" /><strong>{messages.kbDetailLoading}</strong>
          </div>
        ) : null}

        {spaceState.status === 'error' ? (
          <div className="ea-knowledge-detail-state">
            <div className="ea-message is-error" role="alert">
              <strong>{messages.error}</strong>
              <p>{detailFailureText(spaceState.reason, messages)}</p>
              <button className="ea-button" type="button" onClick={refreshSpace}>{messages.retry}</button>
            </div>
          </div>
        ) : null}

        {space !== null ? (
          <div className="ea-knowledge-detail-body">
            <aside className="ea-knowledge-detail-sidebar" aria-label={messages.kbDetailBrowserFiles}>
              <div className="ea-knowledge-detail-view-tabs" role="tablist" aria-label={messages.kbDetailTitle}>
                {BROWSER_VIEWS.map((option) => (
                  <button
                    key={option}
                    type="button"
                    role="tab"
                    aria-selected={view === option}
                    className={`ea-knowledge-detail-view-tab${view === option ? ' is-active' : ''}`}
                    onClick={() => changeView(option)}
                  >
                    {viewLabel(option, messages)}
                  </button>
                ))}
              </div>
              <div className="ea-knowledge-detail-breadcrumb">
                {folderPath.length > 0 ? (
                  <button
                    type="button"
                    className="ea-text-button"
                    onClick={() => {
                      setFolderPath((current) => current.slice(0, -1));
                      setSelectedNode(null);
                    }}
                  >
                    ← {folderPath.length >= 2 ? (folderPath[folderPath.length - 2]?.name ?? messages.kbDetailRoot) : messages.kbDetailRoot}
                  </button>
                ) : (
                  <span>{messages.kbDetailRoot}</span>
                )}
              </div>
              <div className="ea-knowledge-detail-file-list">
                {browserState.status === 'loading' ? (
                  <div className="ea-table-state" role="status">
                    <span className="ea-spinner" /><strong>{messages.loading}</strong>
                  </div>
                ) : null}
                {browserState.status === 'error' ? (
                  <div className="ea-message is-error" role="alert">
                    <p>{detailFailureText(browserState.reason, messages)}</p>
                    <button className="ea-button" type="button" onClick={() => { browserCache.current.delete(browserCacheKey); setBrowserRevision((value) => value + 1); }}>
                      {messages.retry}
                    </button>
                  </div>
                ) : null}
                {browserState.status === 'ready' && browserState.items.length === 0 ? (
                  <div className="ea-knowledge-detail-empty-browser">
                    <span aria-hidden="true">📄</span>
                    <strong>{messages.kbDetailBrowserEmpty}</strong>
                    <p>{messages.kbDetailBrowserEmptyHint}</p>
                  </div>
                ) : null}
                {browserState.status === 'ready' && browserState.items.length > 0 ? (
                  <ul className="ea-knowledge-detail-node-list">
                    {browserState.items.map((node) => {
                      const isSelected = selectedNode?.id === node.id;
                      const isFolder = node.nodeType === 'folder' || node.nodeType === 'virtual_folder';
                      return (
                        <li key={node.id}>
                          <button
                            type="button"
                            className={`ea-knowledge-detail-node${isSelected ? ' is-selected' : ''}`}
                            aria-current={isSelected ? 'true' : undefined}
                            onClick={() => selectNode(node)}
                          >
                            <span className="ea-knowledge-detail-node-glyph" aria-hidden="true">{nodeGlyph(node)}</span>
                            <span className="ea-knowledge-detail-node-body">
                              <strong>{node.name}</strong>
                              <small>{nodeTypeLabel(node.nodeType, messages)}{isFolder ? ' ›' : ''}</small>
                            </span>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                ) : null}
                {loadMoreError !== null ? <p className="ea-knowledge-detail-inline-error" role="alert">{loadMoreError}</p> : null}
                {browserState.status === 'ready' && browserState.hasMore && browserState.nextCursor !== null ? (
                  <button
                    className="ea-button ea-knowledge-detail-load-more"
                    type="button"
                    disabled={loadingMore}
                    onClick={() => void loadMoreNodes()}
                  >
                    {loadingMore ? messages.loading : messages.loadMore}
                  </button>
                ) : null}
              </div>
            </aside>

            <main className="ea-knowledge-detail-main" aria-label={messages.kbDetailDocumentPreview}>
              {selectedNode === null ? (
                <div className="ea-knowledge-detail-placeholder">
                  <span aria-hidden="true">📄</span>
                  <strong>{messages.kbDetailSelectPrompt}</strong>
                  <p>{messages.kbDetailSelectHint}</p>
                </div>
              ) : (
                <div className="ea-knowledge-detail-preview">
                  <div className="ea-knowledge-detail-preview-head">
                    <div>
                      <h3>{selectedNode.name}</h3>
                      <p>{selectedNode.path}</p>
                    </div>
                    <span className="ea-status-badge">{nodeTypeLabel(selectedNode.nodeType, messages)}</span>
                  </div>
                  <dl className="ea-knowledge-detail-preview-facts">
                    <div><dt>{messages.kbDetailType}</dt><dd>{selectedNode.mimeType ?? nodeTypeLabel(selectedNode.nodeType, messages)}</dd></div>
                    <div><dt>{messages.kbDetailSize}</dt><dd>{formatBytes(selectedNode.sizeBytes)}</dd></div>
                    <div><dt>{messages.kbDetailUpdatedAt}</dt><dd>{selectedNode.updatedAt}</dd></div>
                    <div><dt>{messages.kbDetailContentSource}</dt><dd>{contentState.status === 'ready' ? contentState.content.contentSource : '—'}</dd></div>
                  </dl>
                  {selectedNode.documentId === null ? (
                    <div className="ea-knowledge-detail-document-empty">{messages.kbDetailContentUnavailable}</div>
                  ) : null}
                  {selectedNode.documentId !== null && contentState.status === 'loading' ? (
                    <div className="ea-table-state" role="status">
                      <span className="ea-spinner" /><strong>{messages.kbDetailContentLoading}</strong>
                    </div>
                  ) : null}
                  {selectedNode.documentId !== null && contentState.status === 'error' ? (
                    <div className="ea-message is-error" role="alert">
                      <p>
                        {contentState.reason instanceof EnterpriseAdminKnowledgeServiceError
                          && contentState.reason.code === 'NOT_FOUND'
                          ? messages.kbDetailContentUnavailable
                          : detailFailureText(contentState.reason, messages)}
                      </p>
                      <button className="ea-button" type="button" onClick={() => setContentRevision((value) => value + 1)}>
                        {messages.retry}
                      </button>
                    </div>
                  ) : null}
                  {selectedNode.documentId !== null && contentState.status === 'ready' ? (
                    contentState.content.contentMarkdown.trim().length === 0 ? (
                      <div className="ea-knowledge-detail-document-empty">{messages.kbDetailContentEmpty}</div>
                    ) : (
                      <pre className="ea-knowledge-detail-content">{contentState.content.contentMarkdown}</pre>
                    )
                  ) : null}
                </div>
              )}
            </main>

            <aside className="ea-knowledge-detail-meta" aria-label={messages.kbDetailBasicInfo}>
              <section className="ea-knowledge-detail-meta-section">
                <h3>{messages.kbDetailBasicInfo}</h3>
                <p className="ea-knowledge-detail-description">{space.description ?? messages.kbDetailNoDescription}</p>
                <dl className="ea-knowledge-detail-meta-facts">
                  <div><dt>{messages.spaceId}</dt><dd>{space.id}</dd></div>
                  <div><dt>{messages.kbDetailType}</dt><dd>{scopeLabel(space.scope, messages)}</dd></div>
                  <div><dt>{messages.spaceStatus}</dt><dd>{statusLabel(space, messages)}</dd></div>
                  <div><dt>{messages.kbCreator}</dt><dd>{space.createdBy === null ? '—' : (creatorName ?? messages.kbCreatorUnknown)}</dd></div>
                  <div><dt>{messages.okf}</dt><dd>{space.okfBundleInitialized ? messages.okfInitialized : messages.okfNotInitialized}</dd></div>
                </dl>
              </section>

              <section className="ea-knowledge-detail-meta-section">
                <h3>{messages.kbDetailBindings}</h3>
                {bindingsState.status === 'loading' ? (
                  <div className="ea-table-state" role="status"><span className="ea-spinner" /><strong>{messages.loading}</strong></div>
                ) : null}
                {bindingsState.status === 'error' ? (
                  <div className="ea-message is-error" role="alert">
                    <p>{detailFailureText(bindingsState.reason, messages)}</p>
                    <button className="ea-button" type="button" onClick={() => setBindingsRevision((value) => value + 1)}>
                      {messages.retry}
                    </button>
                  </div>
                ) : null}
                {bindingsState.status === 'ready' && bindingsState.items.length === 0 ? (
                  <p className="ea-knowledge-detail-muted">{messages.kbDetailBindingsEmpty}</p>
                ) : null}
                {bindingsState.status === 'ready' && bindingsState.items.length > 0 ? (
                  <ul className="ea-knowledge-detail-binding-list">
                    {bindingsState.items.map((binding) => (
                      <li key={binding.id}>
                        <strong>{binding.implementationId}</strong>
                        <span>{binding.remoteResourceType} · {binding.remoteResourceId}</span>
                        <small>
                          {bindingStateLabel(binding.lifecycleState, messages)}
                          {binding.lastTestedAt === null ? '' : ` · ${messages.kbDetailBindingLastTested}: ${binding.lastTestedAt}`}
                          {binding.lastErrorCategory === null ? '' : ` · ${messages.kbDetailBindingError}: ${binding.lastErrorCategory}`}
                        </small>
                      </li>
                    ))}
                  </ul>
                ) : null}
              </section>

              <section className="ea-knowledge-detail-meta-section">
                <h3>{messages.kbDetailMembers}</h3>
                {membersState.status === 'loading' ? (
                  <div className="ea-table-state" role="status"><span className="ea-spinner" /><strong>{messages.loading}</strong></div>
                ) : null}
                {membersState.status === 'error' ? (
                  <div className="ea-message is-error" role="alert">
                    <p>{detailFailureText(membersState.reason, messages)}</p>
                    <button className="ea-button" type="button" onClick={() => setMembersRevision((value) => value + 1)}>
                      {messages.retry}
                    </button>
                  </div>
                ) : null}
                {membersState.status === 'ready' && membersState.items.length === 0 ? (
                  <p className="ea-knowledge-detail-muted">{messages.kbDetailMembersEmpty}</p>
                ) : null}
                {membersState.status === 'ready' && membersState.items.length > 0 ? (
                  <ul className="ea-knowledge-detail-member-list">
                    {membersState.items.map((member) => (
                      <li key={`${member.subjectType}:${member.subjectId}:${member.role}`}>
                        <span className="ea-knowledge-detail-member-avatar" aria-hidden="true">
                          {(member.subjectType === 'user' ? (memberNames.get(member.subjectId) ?? member.subjectId) : member.subjectId).slice(0, 1).toUpperCase()}
                        </span>
                        <span className="ea-knowledge-detail-member-body">
                          <strong>
                            {member.subjectType === 'user'
                              ? (memberNames.get(member.subjectId) ?? member.subjectId)
                              : member.subjectId}
                          </strong>
                          <small>
                            {subjectTypeLabel(member.subjectType, messages)} · {roleLabel(member.role, messages)}
                            {member.inherited ? ` · ${messages.kbDetailInherited}` : ''}
                          </small>
                        </span>
                      </li>
                    ))}
                  </ul>
                ) : null}
                {membersState.status === 'ready' && membersState.hasMore && membersState.nextCursor !== null ? (
                  <button
                    className="ea-button ea-knowledge-detail-load-more"
                    type="button"
                    disabled={loadingMoreMembers}
                    onClick={() => void loadMoreMembers()}
                  >
                    {loadingMoreMembers ? messages.loading : messages.loadMore}
                  </button>
                ) : null}
              </section>
            </aside>
          </div>
        ) : null}
      </section>
    </div>
  );
}
