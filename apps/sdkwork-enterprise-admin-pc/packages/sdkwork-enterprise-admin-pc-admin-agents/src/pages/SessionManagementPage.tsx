import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type {
  OrganizationDepartment,
  OrganizationMember,
  OrganizationPort,
} from '@sdkwork/enterprise-admin-pc-core';
import {
  EnterpriseAdminAgentsServiceError,
  type EnterpriseAdminAgentsServiceErrorCode,
} from '../services/enterpriseAdminAgentsService.ts';
import {
  sessionManagementMessagesFor,
  type AgentsLocale,
  type SessionManagementMessages,
} from '../i18n/manifest.ts';
import type {
  EnterpriseAdminSessionItem,
  EnterpriseAdminSessionStatus,
  EnterpriseAdminSessionSummary,
} from '../services/enterpriseAdminAgentsSessionService.ts';
import type {
  EnterpriseAdminSessionAgentOption,
  EnterpriseAdminSessionManagementService,
} from '../services/enterpriseAdminSessionManagementService.ts';
import {
  SessionMessageCard,
  entrySurfaceLabel,
  formatSessionDate,
  formatSessionNumber,
  formatTokens,
  sessionKindLabel,
  sessionStatusLabel,
  sessionStatusTone,
} from './sessionMessageCard.tsx';
import './sessionManagement.css';

/** Props of the PC session-management page. */
export interface SessionManagementPageProps {
  readonly locale: AgentsLocale;
  readonly service: EnterpriseAdminSessionManagementService;
  readonly organizationPort: OrganizationPort;
}

const SESSION_PAGE_SIZE = 30;
const MESSAGE_PAGE_SIZE = 50;
const KEYWORD_DEBOUNCE_MS = 280;
const SESSION_STATUSES: readonly EnterpriseAdminSessionStatus[] = ['active', 'idle', 'closed', 'archived'];
const MEMBER_PAGE_SIZE = 100;

type Issue = { readonly reason: unknown };

function mergeItems(
  existing: readonly EnterpriseAdminSessionItem[],
  incoming: readonly EnterpriseAdminSessionItem[],
): readonly EnterpriseAdminSessionItem[] {
  const unique = new Map<string, EnterpriseAdminSessionItem>();
  for (const item of existing) unique.set(item.itemId, item);
  for (const item of incoming) unique.set(item.itemId, item);
  return [...unique.values()].sort((left, right) => left.sequence - right.sequence || left.itemId.localeCompare(right.itemId));
}

function initialGlyph(name: string, fallback: string): string {
  const trimmed = name.trim();
  if (trimmed.length === 0) return fallback;
  return [...trimmed].slice(0, 2).join('').toUpperCase();
}

function avatarTone(seed: string): string {
  let hash = 0;
  for (const character of seed) {
    hash = (hash * 31 + (character.codePointAt(0) ?? 0)) >>> 0;
  }
  return `tone-${hash % 6}`;
}

function failureMessage(reason: unknown, messages: SessionManagementMessages): string {
  if (reason instanceof EnterpriseAdminAgentsServiceError) {
    const codes: Readonly<Record<EnterpriseAdminAgentsServiceErrorCode, string>> = {
      AUTH_REQUIRED: messages.authRequired,
      PERMISSION_DENIED: messages.permissionDenied,
      NOT_FOUND: messages.notFound,
      VALIDATION_FAILED: messages.validationFailed,
      CONFLICT: messages.conflict,
      NETWORK_FAILED: messages.networkFailed,
      TIMEOUT: messages.timeout,
      SERVER_FAILED: messages.serverFailed,
    };
    return codes[reason.code] ?? messages.operationFailed;
  }
  return messages.operationFailed;
}

export function SessionManagementPage({ locale, service, organizationPort }: SessionManagementPageProps) {
  const messages = sessionManagementMessagesFor(locale);

  // --- Organization members -------------------------------------------------
  const [departments, setDepartments] = useState<readonly OrganizationDepartment[]>([]);
  const [memberOptions, setMemberOptions] = useState<readonly OrganizationMember[]>([]);
  const [ownerNames, setOwnerNames] = useState<ReadonlyMap<string, OrganizationMember>>(new Map());
  const requestedOwnerIds = useRef(new Set<string>());
  const [membersLoading, setMembersLoading] = useState(false);
  const [membersError, setMembersError] = useState<Issue | null>(null);
  const [membersRevision, setMembersRevision] = useState(0);
  const [selectedMemberId, setSelectedMemberId] = useState<string | null>(null);
  const [selectedMember, setSelectedMember] = useState<OrganizationMember | null>(null);
  const [memberPickerOpen, setMemberPickerOpen] = useState(false);
  const [memberSearch, setMemberSearch] = useState('');
  const memberPickerRef = useRef<HTMLDivElement>(null);
  const [filterOpen, setFilterOpen] = useState(false);
  const filterRef = useRef<HTMLDivElement>(null);
  const filterButtonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    let active = true;
    void organizationPort.listDepartments().then((departmentList) => {
      if (active) setDepartments(departmentList);
    }).catch(() => {
      if (active) setDepartments([]);
    });
    return () => { active = false; };
  }, [organizationPort]);

  // The member picker searches and pages on the server; it never walks the
  // whole roster to narrow choices in the browser.
  useEffect(() => {
    if (!memberPickerOpen) return undefined;
    let active = true;
    const handle = window.setTimeout(() => {
      setMembersLoading(true);
      setMembersError(null);
      void organizationPort.listMembers({
        departmentId: null,
        includeDescendants: true,
        keyword: memberSearch.trim(),
        status: 'all',
        page: 1,
        pageSize: MEMBER_PAGE_SIZE,
      }).then((result) => {
        if (active) setMemberOptions(result.items);
      }).catch((reason: unknown) => {
        if (active) {
          setMemberOptions([]);
          setMembersError({ reason });
        }
      }).finally(() => {
        if (active) setMembersLoading(false);
      });
    }, memberSearch.trim().length === 0 ? 0 : KEYWORD_DEBOUNCE_MS);
    return () => {
      active = false;
      window.clearTimeout(handle);
    };
  }, [memberPickerOpen, memberSearch, membersRevision, organizationPort]);

  useEffect(() => {
    if (!memberPickerOpen) return;
    const onPointerDown = (event: MouseEvent): void => {
      if (event.target instanceof Node && memberPickerRef.current !== null && !memberPickerRef.current.contains(event.target)) {
        setMemberPickerOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') {
        event.preventDefault();
        setMemberPickerOpen(false);
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [memberPickerOpen]);

  const departmentNames = useMemo(
    () => new Map(departments.map((department) => [department.id, department.name])),
    [departments],
  );
  const memberSubtitle = (member: OrganizationMember): string => {
    const departmentId = member.primaryDepartmentId ?? member.departmentIds[0] ?? null;
    const department = departmentId === null ? undefined : departmentNames.get(departmentId);
    const identity = member.username.trim().length > 0 ? member.username : member.email;
    const parts = [identity, department].filter((part): part is string => part !== undefined && part.trim().length > 0);
    if (member.status !== 'active') parts.push(messages.memberStatusDisabled);
    return parts.join(messages.memberDepartmentSeparator);
  };
  const memberName = useCallback((userId: string | null): string => {
    if (userId === null) return messages.memberUnknown;
    return ownerNames.get(userId)?.name
      ?? (selectedMember?.id === userId ? selectedMember.name : undefined)
      ?? messages.memberUnknown;
  }, [messages.memberUnknown, ownerNames, selectedMember]);

  const chooseMember = (member: OrganizationMember | null): void => {
    setSelectedMemberId(member?.id ?? null);
    setSelectedMember(member);
    setMemberPickerOpen(false);
    setMemberSearch('');
  };

  // --- Agent directory (display projection only) ----------------------------
  const [agentDirectory, setAgentDirectory] = useState<ReadonlyMap<string, EnterpriseAdminSessionAgentOption>>(new Map());
  const [agentDirectoryError, setAgentDirectoryError] = useState<Issue | null>(null);
  const [agentDirectoryRevision, setAgentDirectoryRevision] = useState(0);
  useEffect(() => {
    let active = true;
    setAgentDirectoryError(null);
    void service.listAgentDirectory().then((list) => {
      if (!active) return;
      setAgentDirectory(new Map(list.map((agent) => [agent.agentId, agent])));
    }).catch((reason: unknown) => {
      if (active) setAgentDirectoryError({ reason });
    });
    return () => { active = false; };
  }, [agentDirectoryRevision, service]);

  const agentName = useCallback(
    (agentId: string): string => agentDirectory.get(agentId)?.name ?? agentId,
    [agentDirectory],
  );

  // --- Sessions list --------------------------------------------------------
  const [keyword, setKeyword] = useState('');
  const [debouncedKeyword, setDebouncedKeyword] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const searchButtonRef = useRef<HTMLButtonElement>(null);
  const restoreSearchFocusRef = useRef(false);
  const [statusFilter, setStatusFilter] = useState<EnterpriseAdminSessionStatus | null>(null);
  const [includeArchived, setIncludeArchived] = useState(false);
  const [sessions, setSessions] = useState<readonly EnterpriseAdminSessionSummary[]>([]);
  const [sessionsNextCursor, setSessionsNextCursor] = useState<string | null>(null);
  const [sessionsHasMore, setSessionsHasMore] = useState(false);
  const [sessionsLoading, setSessionsLoading] = useState(false);
  const [sessionsLoadingMore, setSessionsLoadingMore] = useState(false);
  const [sessionsError, setSessionsError] = useState<Issue | null>(null);
  const [sessionsMoreError, setSessionsMoreError] = useState<Issue | null>(null);
  const [sessionsRevision, setSessionsRevision] = useState(0);
  const [selectedSession, setSelectedSession] = useState<EnterpriseAdminSessionSummary | null>(null);

  useEffect(() => {
    if (!filterOpen) return;
    const onPointerDown = (event: MouseEvent): void => {
      if (event.target instanceof Node && filterRef.current !== null && !filterRef.current.contains(event.target)) {
        setFilterOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') {
        event.preventDefault();
        setFilterOpen(false);
        filterButtonRef.current?.focus();
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [filterOpen]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedKeyword(keyword.trim());
    }, KEYWORD_DEBOUNCE_MS);
    return () => window.clearTimeout(timer);
  }, [keyword]);

  useEffect(() => {
    if (searchOpen) {
      searchInputRef.current?.focus();
    } else if (restoreSearchFocusRef.current) {
      restoreSearchFocusRef.current = false;
      searchButtonRef.current?.focus();
    }
  }, [searchOpen]);

  useEffect(() => {
    setSelectedSession(null);
  }, [selectedMemberId, debouncedKeyword, statusFilter, includeArchived]);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;
    setSessionsLoading(true);
    setSessionsError(null);
    setSessionsMoreError(null);
    setSessions([]);
    setSessionsNextCursor(null);
    setSessionsHasMore(false);
    void service.listOrganizationSessions({
      ...(selectedMemberId === null ? {} : { ownerUserId: selectedMemberId }),
      ...(debouncedKeyword.length === 0 ? {} : { keyword: debouncedKeyword }),
      ...(statusFilter === null ? {} : { status: statusFilter }),
      includeArchived,
      pageSize: SESSION_PAGE_SIZE,
      signal: controller.signal,
    }).then((page) => {
      if (!active || controller.signal.aborted) return;
      setSessions(page.items);
      setSessionsNextCursor(page.nextCursor);
      setSessionsHasMore(page.hasMore);
      setSelectedSession((previous) => {
        if (previous !== null) {
          const refreshed = page.items.find((item) => item.sessionId === previous.sessionId);
          return refreshed ?? previous;
        }
        return page.items[0] ?? null;
      });
    }).catch((reason: unknown) => {
      if (active && !controller.signal.aborted) setSessionsError({ reason });
    }).finally(() => {
      if (active) setSessionsLoading(false);
    });
    return () => {
      active = false;
      controller.abort();
    };
  }, [debouncedKeyword, includeArchived, selectedMemberId, service, sessionsRevision, statusFilter]);

  // Resolve display names only for the owners present in the loaded session
  // rows (constant batches of at most 200), never by walking the whole roster.
  useEffect(() => {
    const ids = [...new Set(
      sessions
        .map((session) => session.ownerUserId)
        .filter((id): id is string => (
          id !== null
          && id.trim().length > 0
          && !ownerNames.has(id)
          && !requestedOwnerIds.current.has(id)
        )),
    )];
    if (ids.length === 0) return undefined;
    for (const id of ids) requestedOwnerIds.current.add(id);
    let active = true;
    void (async () => {
      const collected = new Map<string, OrganizationMember>();
      for (let index = 0; index < ids.length; index += 200) {
        const chunk = ids.slice(index, index + 200);
        const result = await organizationPort.listMembers({
          departmentId: null,
          includeDescendants: false,
          keyword: '',
          status: 'all',
          userIds: chunk,
          page: 1,
          pageSize: chunk.length,
        });
        for (const member of result.items) collected.set(member.id, member);
      }
      if (active && collected.size > 0) {
        setOwnerNames((current) => {
          let changed = false;
          const next = new Map(current);
          for (const [id, member] of collected) {
            if (!next.has(id)) {
              next.set(id, member);
              changed = true;
            }
          }
          return changed ? next : current;
        });
      }
    })().catch(() => undefined);
    return () => { active = false; };
  }, [organizationPort, ownerNames, sessions]);

  const loadMoreSessions = (): void => {
    if (sessionsLoadingMore || sessionsLoading || !sessionsHasMore || sessionsNextCursor === null) return;
    setSessionsLoadingMore(true);
    setSessionsMoreError(null);
    void service.listOrganizationSessions({
      ...(selectedMemberId === null ? {} : { ownerUserId: selectedMemberId }),
      ...(debouncedKeyword.length === 0 ? {} : { keyword: debouncedKeyword }),
      ...(statusFilter === null ? {} : { status: statusFilter }),
      includeArchived,
      pageSize: SESSION_PAGE_SIZE,
      cursor: sessionsNextCursor,
    }).then((page) => {
      setSessions((existing) => {
        const merged = new Map<string, EnterpriseAdminSessionSummary>();
        for (const item of existing) merged.set(item.sessionId, item);
        for (const item of page.items) {
          if (!merged.has(item.sessionId)) merged.set(item.sessionId, item);
        }
        return [...merged.values()];
      });
      setSessionsNextCursor(page.nextCursor);
      setSessionsHasMore(page.hasMore);
    }).catch((reason: unknown) => {
      setSessionsMoreError({ reason });
    }).finally(() => {
      setSessionsLoadingMore(false);
    });
  };

  const openSearch = (): void => {
    setMemberPickerOpen(false);
    setFilterOpen(false);
    setSearchOpen(true);
  };

  const closeSearch = (): void => {
    restoreSearchFocusRef.current = true;
    setKeyword('');
    setDebouncedKeyword('');
    setSearchOpen(false);
  };

  const resetSessionFilters = (): void => {
    setKeyword('');
    setDebouncedKeyword('');
    setStatusFilter(null);
    setIncludeArchived(false);
  };

  // --- Selected session detail ----------------------------------------------
  const [detail, setDetail] = useState<EnterpriseAdminSessionSummary | null>(null);
  const [detailError, setDetailError] = useState<Issue | null>(null);
  const [detailRevision, setDetailRevision] = useState(0);
  const activeSession = selectedSession === null
    ? null
    : detail !== null && detail.sessionId === selectedSession.sessionId
      ? detail
      : selectedSession;
  const activeAgentId = selectedSession?.agentId ?? null;
  const activeSessionId = selectedSession?.sessionId ?? null;

  useEffect(() => {
    if (selectedSession === null) {
      setDetail(null);
      setDetailError(null);
      return;
    }
    setDetail(selectedSession);
    setDetailError(null);
    const controller = new AbortController();
    let active = true;
    void service.retrieveSession(selectedSession.agentId, selectedSession.sessionId, controller.signal).then((record) => {
      if (active && !controller.signal.aborted) setDetail(record);
    }).catch((reason: unknown) => {
      if (active && !controller.signal.aborted) setDetailError({ reason });
    });
    return () => {
      active = false;
      controller.abort();
    };
  }, [detailRevision, selectedSession, service]);

  // --- Session messages -----------------------------------------------------
  const [messageItems, setMessageItems] = useState<readonly EnterpriseAdminSessionItem[]>([]);
  const [olderCursor, setOlderCursor] = useState<string | null>(null);
  const [messagesHasOlder, setMessagesHasOlder] = useState(false);
  const [messagesLoading, setMessagesLoading] = useState(false);
  const [messagesLoadingOlder, setMessagesLoadingOlder] = useState(false);
  const [messagesError, setMessagesError] = useState<Issue | null>(null);
  const [olderError, setOlderError] = useState<Issue | null>(null);
  const [messagesRevision, setMessagesRevision] = useState(0);
  const [expandAll, setExpandAll] = useState<boolean | null>(null);
  const [expansionVersion, setExpansionVersion] = useState(0);
  const messageScrollRef = useRef<HTMLDivElement>(null);
  const [scrollRequest, setScrollRequest] = useState(0);
  const [copiedSessionId, setCopiedSessionId] = useState(false);

  useEffect(() => {
    if (activeAgentId === null || activeSessionId === null) {
      setMessageItems([]);
      setOlderCursor(null);
      setMessagesHasOlder(false);
      setMessagesError(null);
      setOlderError(null);
      setExpandAll(null);
      return;
    }
    const controller = new AbortController();
    let active = true;
    setMessagesLoading(true);
    setMessagesError(null);
    setOlderError(null);
    setMessageItems([]);
    setOlderCursor(null);
    setMessagesHasOlder(false);
    setExpandAll(null);
    void service.listSessionMessages(activeAgentId, activeSessionId, {
      pageSize: MESSAGE_PAGE_SIZE,
      signal: controller.signal,
    }).then((page) => {
      if (!active || controller.signal.aborted) return;
      setMessageItems(page.items);
      setOlderCursor(page.nextCursor);
      setMessagesHasOlder(page.hasMore);
      setScrollRequest((value) => value + 1);
    }).catch((reason: unknown) => {
      if (active && !controller.signal.aborted) setMessagesError({ reason });
    }).finally(() => {
      if (active) setMessagesLoading(false);
    });
    return () => {
      active = false;
      controller.abort();
    };
  }, [activeAgentId, activeSessionId, messagesRevision, service]);

  useEffect(() => {
    if (scrollRequest === 0) return;
    const container = messageScrollRef.current;
    if (container !== null) container.scrollTop = container.scrollHeight;
  }, [scrollRequest]);

  const loadOlderMessages = (): void => {
    if (activeAgentId === null || activeSessionId === null || messagesLoadingOlder || !messagesHasOlder || olderCursor === null) return;
    const container = messageScrollRef.current;
    const previousHeight = container?.scrollHeight ?? 0;
    const previousTop = container?.scrollTop ?? 0;
    setMessagesLoadingOlder(true);
    setOlderError(null);
    void service.listSessionMessages(activeAgentId, activeSessionId, {
      cursor: olderCursor,
      pageSize: MESSAGE_PAGE_SIZE,
    }).then((page) => {
      setMessageItems((existing) => mergeItems(existing, page.items));
      setOlderCursor(page.nextCursor);
      setMessagesHasOlder(page.hasMore);
      if (typeof window.requestAnimationFrame === 'function') {
        window.requestAnimationFrame(() => {
          const current = messageScrollRef.current;
          if (current !== null) current.scrollTop = previousTop + (current.scrollHeight - previousHeight);
        });
      }
    }).catch((reason: unknown) => {
      setOlderError({ reason });
    }).finally(() => {
      setMessagesLoadingOlder(false);
    });
  };

  const applyExpandAll = (value: boolean): void => {
    setExpandAll(value);
    setExpansionVersion((version) => version + 1);
  };

  const refreshDetail = (): void => {
    setDetailRevision((value) => value + 1);
    setMessagesRevision((value) => value + 1);
  };

  const copyActiveSessionId = (): void => {
    if (activeSession === null || typeof navigator === 'undefined' || navigator.clipboard === undefined) return;
    void navigator.clipboard.writeText(activeSession.sessionId).then(() => {
      setCopiedSessionId(true);
      window.setTimeout(() => setCopiedSessionId(false), 1600);
    }).catch(() => undefined);
  };

  const hasKeyword = debouncedKeyword.length > 0;
  const hasFilters = hasKeyword || statusFilter !== null;

  return (
    <div className="ea-page-stack ea-session-management-page ea-fill-page">
      <h2 className="ea-sr-only">{messages.title}</h2>
      <div className="ea-session-layout">
        <aside className="ea-session-list-pane" aria-label={messages.sessionListTitle}>
          <header className="ea-session-list-header">
            {searchOpen ? (
              <div className="ea-session-list-search-row">
                <label className="ea-session-search-field">
                  <SearchGlyph />
                  <input
                    ref={searchInputRef}
                    value={keyword}
                    placeholder={messages.sessionSearchPlaceholder}
                    aria-label={messages.sessionSearchLabel}
                    onChange={(event) => setKeyword(event.target.value)}
                    onKeyDown={(event) => {
                      if (event.key === 'Escape') {
                        event.preventDefault();
                        closeSearch();
                      }
                    }}
                  />
                </label>
                <button type="button" className="ea-session-search-cancel" onClick={closeSearch}>
                  {messages.cancelSearch}
                </button>
              </div>
            ) : (
            <div className="ea-session-list-toolbar">
              <div className="ea-session-member-switcher" ref={memberPickerRef}>
                <button
                  type="button"
                  className="ea-session-member-trigger"
                  aria-haspopup="listbox"
                  aria-expanded={memberPickerOpen}
                  aria-label={messages.membersLabel}
                  title={selectedMember?.name ?? messages.allMembers}
                  onClick={() => setMemberPickerOpen((open) => !open)}
                >
                  <span className={`ea-session-avatar ${selectedMember === null ? 'tone-all' : avatarTone(selectedMember.id)}`} aria-hidden="true">
                    {selectedMember === null ? 'ALL' : initialGlyph(selectedMember.name, '?')}
                  </span>
                  <span className="ea-session-member-trigger-name">{selectedMember?.name ?? messages.allMembers}</span>
                  <Chevron open={memberPickerOpen} />
                </button>
                {memberPickerOpen ? (
                  <div className="ea-session-member-popover" role="dialog" aria-label={messages.membersLabel}>
                    <div className="ea-session-member-search">
                      <input
                        value={memberSearch}
                        placeholder={messages.memberSearchPlaceholder}
                        aria-label={messages.memberSearchPlaceholder}
                        autoFocus
                        onChange={(event) => setMemberSearch(event.target.value)}
                      />
                      {memberSearch.length > 0 ? (
                        <button type="button" aria-label={messages.resetFilters} onClick={() => setMemberSearch('')}>×</button>
                      ) : null}
                    </div>
                    <ul className="ea-session-member-options" role="listbox" aria-label={messages.membersLabel}>
                      <li>
                        <button
                          type="button"
                          role="option"
                          aria-selected={selectedMemberId === null}
                          className={`ea-session-member-option${selectedMemberId === null ? ' is-selected' : ''}`}
                          onClick={() => chooseMember(null)}
                        >
                          <span className="ea-session-avatar tone-all" aria-hidden="true">ALL</span>
                          <span>
                            <strong>{messages.allMembers}</strong>
                            <small>{messages.allMembersHint}</small>
                          </span>
                        </button>
                      </li>
                      {membersLoading && memberOptions.length === 0 ? (
                        <li className="ea-session-member-state">{messages.membersLoading}</li>
                      ) : null}
                      {!membersLoading && membersError !== null ? (
                        <li className="ea-session-member-state is-error" role="alert">
                          <span>{failureMessage(membersError.reason, messages)}</span>
                          <button type="button" className="ea-session-text-button" onClick={() => setMembersRevision((value) => value + 1)}>
                            {messages.membersRetry}
                          </button>
                        </li>
                      ) : null}
                      {!membersLoading && membersError === null && memberOptions.length === 0 ? (
                        <li className="ea-session-member-state">{messages.membersEmpty}</li>
                      ) : null}
                      {memberOptions.map((member) => (
                        <li key={member.id}>
                          <button
                            type="button"
                            role="option"
                            aria-selected={selectedMemberId === member.id}
                            className={`ea-session-member-option${selectedMemberId === member.id ? ' is-selected' : ''}`}
                            onClick={() => chooseMember(member)}
                          >
                            <span className={`ea-session-avatar ${avatarTone(member.id)}`} aria-hidden="true">{initialGlyph(member.name, '?')}</span>
                            <span>
                              <strong>{member.name}</strong>
                              <small>{memberSubtitle(member)}</small>
                            </span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : null}
              </div>

              <div className="ea-session-list-actions">
                <button
                  ref={searchButtonRef}
                  type="button"
                  className="ea-session-icon-button"
                  aria-label={messages.sessionSearchLabel}
                  title={messages.sessionSearchLabel}
                  onClick={openSearch}
                >
                  <SearchGlyph />
                </button>

                <div className="ea-session-filter-switcher" ref={filterRef}>
                  <button
                    ref={filterButtonRef}
                    type="button"
                    className={`ea-session-icon-button ea-session-filter-trigger${hasFilters || includeArchived ? ' has-active' : ''}`}
                    aria-label={messages.filtersLabel}
                    title={messages.filtersLabel}
                    aria-haspopup="dialog"
                    aria-expanded={filterOpen}
                    onClick={() => setFilterOpen((open) => !open)}
                  >
                    <FilterGlyph />
                  </button>
                  {filterOpen ? (
                    <div className="ea-session-filter-popover" role="dialog" aria-label={messages.filtersLabel}>
                      <label className="ea-session-filter-field">
                        <span>{messages.statusFilter}</span>
                        <select
                          aria-label={messages.statusFilter}
                          value={statusFilter ?? ''}
                          onChange={(event) => {
                            const value = event.target.value;
                            setStatusFilter(value === '' ? null : SESSION_STATUSES.find((entry) => entry === value) ?? null);
                          }}
                        >
                          <option value="">{messages.allStatuses}</option>
                          {SESSION_STATUSES.map((entry) => (
                            <option key={entry} value={entry}>{sessionStatusLabel(entry, messages)}</option>
                          ))}
                        </select>
                      </label>
                      <label className="ea-session-filter-checkbox">
                        <input
                          type="checkbox"
                          aria-label={messages.includeArchived}
                          checked={includeArchived}
                          onChange={(event) => setIncludeArchived(event.target.checked)}
                        />
                        <span>{messages.includeArchived}</span>
                      </label>
                      <div className="ea-session-filter-actions">
                        <button
                          type="button"
                          className="ea-session-text-button"
                          disabled={!hasFilters && !includeArchived}
                          onClick={resetSessionFilters}
                        >
                          {messages.resetFilters}
                        </button>
                      </div>
                    </div>
                  ) : null}
                </div>

                <button
                  type="button"
                  className="ea-session-icon-button"
                  aria-label={messages.refresh}
                  title={messages.refresh}
                  disabled={sessionsLoading}
                  onClick={() => setSessionsRevision((value) => value + 1)}
                >
                  <RefreshGlyph />
                </button>
              </div>
            </div>
            )}

            {agentDirectoryError !== null ? (
              <div className="ea-session-inline-warning" role="alert">
                <span>{failureMessage(agentDirectoryError.reason, messages)}</span>
                <button type="button" className="ea-session-text-button" onClick={() => setAgentDirectoryRevision((value) => value + 1)}>
                  {messages.retry}
                </button>
              </div>
            ) : null}
          </header>

          <div className="ea-session-list-scroll" aria-label={messages.sessionListTitle}>
            {sessionsLoading ? (
              <SessionState title={messages.sessionsLoading} loading />
            ) : sessionsError !== null ? (
              <SessionState
                title={messages.sessionsFailed}
                description={failureMessage(sessionsError.reason, messages)}
                alert
                action={<button type="button" className="ea-session-button" onClick={() => setSessionsRevision((value) => value + 1)}>{messages.retry}</button>}
              />
            ) : sessions.length === 0 ? (
              <SessionState
                title={hasFilters ? messages.sessionsNoResultsTitle : messages.sessionsEmptyTitle}
                description={hasFilters ? messages.sessionsNoResultsHint : messages.sessionsEmptyHint}
                action={hasFilters ? <button type="button" className="ea-session-button" onClick={resetSessionFilters}>{messages.resetFilters}</button> : undefined}
              />
            ) : (
              sessions.map((session) => {
                const selected = activeSessionId === session.sessionId && activeAgentId === session.agentId;
                return (
                  <button
                    key={session.sessionId}
                    type="button"
                    aria-current={selected ? 'true' : undefined}
                    className={`ea-session-item${selected ? ' is-selected' : ''}`}
                    title={session.sessionId}
                    onClick={() => setSelectedSession(session)}
                  >
                    <span className="ea-session-item-top">
                      <strong className="ea-session-item-title">{session.title ?? messages.sessionFallback}</strong>
                      <span className={`ea-session-status ${sessionStatusTone(session.status)}`}>
                        {sessionStatusLabel(session.status, messages)}
                      </span>
                    </span>
                    <span className="ea-session-item-agent">{agentName(session.agentId)}</span>
                    <span className="ea-session-item-member">
                      <span className={`ea-session-mini-avatar ${avatarTone(session.ownerUserId ?? 'unknown')}`} aria-hidden="true">
                        {initialGlyph(memberName(session.ownerUserId), '?')}
                      </span>
                      {memberName(session.ownerUserId)}
                    </span>
                    <span className="ea-session-item-foot">
                      <span>{messages.itemCountLabel}: {formatSessionNumber(session.itemCount, locale)}</span>
                      <time dateTime={session.lastItemAt ?? session.updatedAt}>
                        {formatSessionDate(session.lastItemAt ?? session.updatedAt, locale)}
                      </time>
                    </span>
                  </button>
                );
              })
            )}
            {sessionsMoreError !== null ? (
              <div className="ea-session-inline-error" role="alert">
                <span>{failureMessage(sessionsMoreError.reason, messages)}</span>
                <button type="button" className="ea-session-text-button" onClick={loadMoreSessions}>{messages.retry}</button>
              </div>
            ) : null}
          </div>

          {sessions.length > 0 ? (
            <footer className="ea-session-list-footer">
              {sessionsHasMore ? (
                <button type="button" className="ea-session-button" disabled={sessionsLoadingMore} onClick={loadMoreSessions}>
                  {sessionsLoadingMore ? messages.loadingMore : messages.loadMoreSessions}
                </button>
              ) : (
                <span>{messages.allSessionsLoaded}</span>
              )}
            </footer>
          ) : null}
        </aside>

        <main className="ea-session-detail-pane" aria-label={messages.title}>
          {activeSession === null ? (
            <div className="ea-session-placeholder">
              <span className="ea-session-placeholder-icon" aria-hidden="true"><ChatGlyph /></span>
              <strong>{messages.selectSessionTitle}</strong>
              <p>{messages.selectSessionHint}</p>
            </div>
          ) : (
            <>
              <header className="ea-session-detail-header">
                <div className="ea-session-detail-heading">
                  <div className="ea-session-detail-title-row">
                    <h3>{activeSession.title ?? messages.sessionFallback}</h3>
                    <span className={`ea-session-status ${sessionStatusTone(activeSession.status)}`}>
                      {sessionStatusLabel(activeSession.status, messages)}
                    </span>
                  </div>
                  <div className="ea-session-detail-identifiers">
                    <button type="button" className="ea-session-id-chip" title={activeSession.sessionId} onClick={copyActiveSessionId}>
                      <span>{messages.sessionIdLabel}: {shortId(activeSession.sessionId)}</span>
                      <small>{copiedSessionId ? messages.copied : messages.copySessionId}</small>
                    </button>
                    <span className="ea-session-kind-chip">{sessionKindLabel(activeSession.sessionKind, messages)}</span>
                    <span className="ea-session-kind-chip">{entrySurfaceLabel(activeSession.entrySurface, messages)}</span>
                    {activeSession.sourceModule === null ? null : (
                      <span className="ea-session-kind-chip">{activeSession.sourceModule}</span>
                    )}
                  </div>
                </div>
                <div className="ea-session-detail-actions">
                  <button type="button" className="ea-session-ghost-button" disabled={messageItems.length === 0} onClick={() => applyExpandAll(true)}>
                    {messages.expandAll}
                  </button>
                  <button type="button" className="ea-session-ghost-button" disabled={messageItems.length === 0} onClick={() => applyExpandAll(false)}>
                    {messages.collapseAll}
                  </button>
                  <button type="button" className="ea-session-button" disabled={messagesLoading} onClick={refreshDetail}>
                    {messages.refresh}
                  </button>
                </div>
              </header>

              <section className="ea-session-detail-meta" aria-label={messages.title}>
                <MetaItem icon={<MemberGlyph />} label={messages.memberLabel} value={memberName(activeSession.ownerUserId)} title={activeSession.ownerUserId ?? undefined} />
                <MetaItem icon={<AgentGlyph />} label={messages.agentLabel} value={agentName(activeSession.agentId)} title={activeSession.agentId} />
                <MetaItem icon={<ClockGlyph />} label={messages.startedLabel} value={formatSessionDate(activeSession.startedAt, locale, { dateStyle: 'medium', timeStyle: 'short' })} />
                <MetaItem icon={<ClockGlyph />} label={messages.updatedLabel} value={formatSessionDate(activeSession.updatedAt, locale, { dateStyle: 'medium', timeStyle: 'short' })} />
                <MetaItem
                  icon={<TokenGlyph />}
                  label={messages.itemCountLabel}
                  value={formatSessionNumber(activeSession.itemCount, locale)}
                />
                <MetaItem
                  icon={<TokenGlyph />}
                  label={messages.tokenUsageLabel}
                  value={formatTokens(messages.tokensLabel, {
                    input: formatSessionNumber(activeSession.totalInputTokens, locale),
                    output: formatSessionNumber(activeSession.totalOutputTokens, locale),
                  })}
                />
                {activeSession.lastItemAt === null ? null : (
                  <MetaItem
                    icon={<ClockGlyph />}
                    label={messages.lastItemLabel}
                    value={formatSessionDate(activeSession.lastItemAt, locale, { dateStyle: 'medium', timeStyle: 'short' })}
                  />
                )}
              </section>

              {detailError !== null ? (
                <div className="ea-session-inline-error is-banner" role="alert">
                  <span>{failureMessage(detailError.reason, messages)}</span>
                  <button type="button" className="ea-session-text-button" onClick={() => setDetailRevision((value) => value + 1)}>
                    {messages.retry}
                  </button>
                </div>
              ) : null}

              <div className="ea-session-message-toolbar">
                <span>{formatTokens(messages.attachedMessages, { count: formatSessionNumber(messageItems.length, locale) })}</span>
                {!messagesHasOlder && messageItems.length > 0 && !messagesLoading ? (
                  <span className="ea-session-loaded-all">{messages.allMessagesLoaded}</span>
                ) : null}
              </div>

              <div className="ea-session-message-scroll" ref={messageScrollRef} aria-live="polite">
                {messagesLoading ? (
                  <SessionState title={messages.messagesLoading} loading />
                ) : messagesError !== null ? (
                  <SessionState
                    title={messages.messagesFailed}
                    description={failureMessage(messagesError.reason, messages)}
                    alert
                    action={<button type="button" className="ea-session-button" onClick={() => setMessagesRevision((value) => value + 1)}>{messages.retry}</button>}
                  />
                ) : messageItems.length === 0 ? (
                  <SessionState title={messages.messagesEmptyTitle} description={messages.messagesEmptyHint} />
                ) : (
                  <>
                    {olderError !== null ? (
                      <div className="ea-session-inline-error is-banner" role="alert">
                        <span>{failureMessage(olderError.reason, messages)}</span>
                        <button type="button" className="ea-session-text-button" onClick={loadOlderMessages}>{messages.retry}</button>
                      </div>
                    ) : null}
                    {messagesHasOlder ? (
                      <div className="ea-session-older-bar">
                        <button type="button" className="ea-session-button" disabled={messagesLoadingOlder} onClick={loadOlderMessages}>
                          {messagesLoadingOlder ? messages.loadingOlder : messages.loadOlderMessages}
                        </button>
                      </div>
                    ) : null}
                    <ol className="ea-session-message-list" aria-label={messages.messageListLabel}>
                      {messageItems.map((item) => (
                        <SessionMessageCard
                          key={item.itemId}
                          item={item}
                          session={activeSession}
                          memberName={memberName(activeSession.ownerUserId)}
                          agentName={agentName(activeSession.agentId)}
                          messages={messages}
                          locale={locale}
                          expandAll={expandAll}
                          expansionVersion={expansionVersion}
                        />
                      ))}
                    </ol>
                  </>
                )}
              </div>
            </>
          )}
        </main>
      </div>
    </div>
  );
}

function shortId(value: string): string {
  return value.length > 28 ? `${value.slice(0, 28)}…` : value;
}

function SessionState({ title, description, loading = false, alert = false, action }: {
  readonly title: string;
  readonly description?: string;
  readonly loading?: boolean;
  readonly alert?: boolean;
  readonly action?: ReactNode;
}) {
  return (
    <div className="ea-session-state" role={alert ? 'alert' : undefined}>
      {loading ? <span className="ea-spinner" /> : null}
      <strong>{title}</strong>
      {description === undefined ? null : <p>{description}</p>}
      {action}
    </div>
  );
}

function MetaItem({ icon, label, value, title }: {
  readonly icon: ReactNode;
  readonly label: string;
  readonly value: string;
  readonly title?: string | undefined;
}) {
  return (
    <div className="ea-session-meta-item" title={title}>
      <span className="ea-session-meta-icon" aria-hidden="true">{icon}</span>
      <span>
        <small>{label}</small>
        <strong>{value}</strong>
      </span>
    </div>
  );
}

function Chevron({ open }: { readonly open: boolean }) {
  return (
    <svg className={`ea-session-chevron${open ? ' is-open' : ''}`} width="14" height="14" viewBox="0 0 12 12" aria-hidden="true">
      <path d="M2.5 4.5 6 8l3.5-3.5" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function SearchGlyph() {
  return (
    <svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true">
      <circle cx="7" cy="7" r="4.5" fill="none" stroke="currentColor" strokeWidth="1.5" />
      <path d="m10.5 10.5 3 3" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  );
}

function FilterGlyph() {
  return (
    <svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true">
      <path d="M2.5 3.5h11l-4.2 5v4l-2.6 1.3V8.5Z" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" />
    </svg>
  );
}

function RefreshGlyph() {
  return (
    <svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true">
      <path d="M12.8 8a4.8 4.8 0 1 1-1.5-3.5L13 6.2M13 3.5v2.7h-2.7" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function ChatGlyph() {
  return (
    <svg width="28" height="28" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M4 6.5A2.5 2.5 0 0 1 6.5 4h11A2.5 2.5 0 0 1 20 6.5v7A2.5 2.5 0 0 1 17.5 16H10l-4.5 3.5V16A2.5 2.5 0 0 1 4 13.5Z" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" />
      <path d="M8 8.5h8M8 11.5h5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  );
}

function MemberGlyph() {
  return (
    <svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true">
      <circle cx="8" cy="5.5" r="2.5" fill="none" stroke="currentColor" strokeWidth="1.4" />
      <path d="M3 13.5c.5-2.6 2.4-4 5-4s4.5 1.4 5 4" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
    </svg>
  );
}

function AgentGlyph() {
  return (
    <svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true">
      <rect x="3" y="4.5" width="10" height="8" rx="2.5" fill="none" stroke="currentColor" strokeWidth="1.4" />
      <path d="M8 2v2.5M5.8 9h.6M9.6 9h.6M6 12v1.5M10 12v1.5" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
    </svg>
  );
}

function ClockGlyph() {
  return (
    <svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true">
      <circle cx="8" cy="8" r="5.5" fill="none" stroke="currentColor" strokeWidth="1.4" />
      <path d="M8 4.8V8l2.2 1.4" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
    </svg>
  );
}

function TokenGlyph() {
  return (
    <svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true">
      <path d="M8 2.5 13 5.3v5.4L8 13.5 3 10.7V5.3Z" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" />
      <path d="M3.2 5.4 8 8l4.8-2.6M8 8v5.4" fill="none" stroke="currentColor" strokeWidth="1.4" />
    </svg>
  );
}
