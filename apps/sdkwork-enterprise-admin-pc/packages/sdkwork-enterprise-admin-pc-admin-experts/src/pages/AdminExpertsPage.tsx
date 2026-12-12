import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent as ReactKeyboardEvent,
  type ReactNode,
  type RefObject,
} from 'react';
import type { DriveUploadPort } from '@sdkwork/enterprise-admin-pc-core';
import {
  ENTERPRISE_EXPERT_DEFAULT_LOCAL_ENGINE_ID,
  ENTERPRISE_EXPERT_LOCAL_ENGINES,
  EnterpriseAdminExpertsServiceError,
  isEnterpriseExpertArchiveFile,
  type EnterpriseAdminExpertsListQuery,
  type EnterpriseAdminExpertsPage,
  type EnterpriseAdminExpertsService,
  type EnterpriseCreatedExpert,
  type EnterpriseExpert,
  type EnterpriseExpertCoordinatorTemplateId,
  type EnterpriseExpertCreateCommand,
  type EnterpriseExpertDetail,
  type EnterpriseExpertDivision,
  type EnterpriseExpertKind,
  type EnterpriseExpertShelf,
  type EnterpriseExpertShelfUpsertCommand,
  type EnterpriseExpertTeam,
  type EnterpriseExpertTeamMember,
  type EnterpriseExpertTeamMemberCommand,
  type EnterpriseExpertTeamUpsertCommand,
} from '../services/enterpriseAdminExpertsService.ts';
import { messagesFor, type ExpertsLocale, type ExpertsMessages } from '../i18n/manifest.ts';
import './experts.css';

const DEFAULT_PAGE_SIZE = 20;
const PAGE_SIZES = [10, 20, 50, 100] as const;

export interface AdminExpertsPageProps {
  readonly service: EnterpriseAdminExpertsService;
  readonly locale: ExpertsLocale;
  /** Drive upload port for expert avatars and local packages; mirrors the Agents page port. */
  readonly uploadPort?: DriveUploadPort;
}

type ExpertsTab = 'experts' | 'teams';
const EXPERTS_TABS: readonly ExpertsTab[] = ['experts', 'teams'];

/**
 * What the detail drawer knows before the detail read answers.
 *
 * `expert` is the catalog row the drawer was opened from, when it was opened
 * from the table; a collection member may not be on the visible page, so the
 * drawer can start with only the slug and the member label the owning module
 * served, and fills every other field from the detail read.
 */
interface ExpertDetailTarget {
  readonly slug: string;
  readonly label: string;
  readonly expert: EnterpriseExpert | null;
}

export type ExpertsMessageIssue = { readonly key: keyof ExpertsMessages } | { readonly reason: unknown };

export function formatMessage(template: string, values: Readonly<Record<string, string | number>>): string {
  return Object.entries(values).reduce((text, [key, value]) => text.replaceAll(`{${key}}`, String(value)), template);
}

export function expertsFailure(reason: unknown, messages: ExpertsMessages): string {
  if (reason instanceof EnterpriseAdminExpertsServiceError) {
    const errors: Readonly<Record<EnterpriseAdminExpertsServiceError['code'], string>> = {
      AUTH_REQUIRED: messages.authRequired,
      PERMISSION_DENIED: messages.permissionDenied,
      NOT_FOUND: messages.notFound,
      CATALOG_UNAVAILABLE: messages.catalogUnavailable,
      VALIDATION_FAILED: messages.validationFailed,
      CONFLICT: messages.conflict,
      NETWORK_FAILED: messages.networkFailed,
      TIMEOUT: messages.timeout,
      SERVER_FAILED: messages.serverFailed,
    };
    return errors[reason.code];
  }
  return messages.operationFailed;
}

function issueMessage(issue: ExpertsMessageIssue | null, messages: ExpertsMessages): string {
  if (issue === null) return '';
  return 'reason' in issue ? expertsFailure(issue.reason, messages) : messages[issue.key];
}

/** Maps the known editorial badge codes; an unknown code is shown verbatim, never invented. */
export function expertBadgeLabel(badgeCode: string, messages: ExpertsMessages): string {
  const labels: Readonly<Record<string, string>> = {
    leader: messages.badgeLeader,
    official: messages.badgeOfficial,
    enterprise: messages.badgeEnterprise,
  };
  return labels[badgeCode] ?? badgeCode;
}

/**
 * Resolves the display name of an expert's division.
 *
 * Division catalog rows carry the `expert-<code>` code while expert rows carry
 * the bare `<code>`; the fallback is the raw division code so an unmatched
 * division stays visible instead of being replaced by a guess.
 */
export function expertDivisionLabel(
  divisionCode: string,
  divisions: readonly EnterpriseExpertDivision[],
  messages: ExpertsMessages,
): string {
  const division = divisions.find((entry) => (
    entry.code === divisionCode || entry.code === `expert-${divisionCode}`
  ));
  if (division !== undefined) return division.name;
  return divisionCode.length > 0 ? divisionCode : messages.unknownDivision;
}

function formatDate(value: string, locale: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? value
    : new Intl.DateTimeFormat(locale, { dateStyle: 'medium' }).format(date);
}

function useDialogFocus(
  open: boolean,
  onClose: () => void,
  dialogRef: RefObject<HTMLElement | null>,
  initialFocusRef: RefObject<HTMLElement | null>,
): void {
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  useEffect(() => {
    if (!open) return;
    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    initialFocusRef.current?.focus();
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') {
        event.preventDefault();
        closeRef.current();
        return;
      }
      if (event.key !== 'Tab' || dialogRef.current === null) return;
      const focusable = [
        ...dialogRef.current.querySelectorAll<HTMLElement>(
          'button:not(:disabled), input:not(:disabled):not([tabindex="-1"]), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"])',
        ),
      ];
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (first === undefined || last === undefined) return;
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = previousOverflow;
      if (previousFocus?.isConnected) previousFocus.focus();
    };
  }, [dialogRef, initialFocusRef, open]);
}

export function AdminExpertsPage({ service, locale, uploadPort }: AdminExpertsPageProps) {
  const messages = messagesFor(locale);
  const formatNumber = useCallback((value: number): string => new Intl.NumberFormat(locale).format(value), [locale]);
  const [keyword, setKeyword] = useState('');
  const [debouncedKeyword, setDebouncedKeyword] = useState('');
  const [divisionCode, setDivisionCode] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);
  const [result, setResult] = useState<EnterpriseAdminExpertsPage | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<ExpertsMessageIssue | null>(null);
  const [revision, setRevision] = useState(0);
  const [catalogRevision, setCatalogRevision] = useState(0);
  const [catalogLoading, setCatalogLoading] = useState(true);
  const [divisions, setDivisions] = useState<readonly EnterpriseExpertDivision[]>([]);
  const [teams, setTeams] = useState<readonly EnterpriseExpertTeam[]>([]);
  const [activeTab, setActiveTab] = useState<ExpertsTab>('experts');
  const [createExpertOpen, setCreateExpertOpen] = useState(false);
  const [catalogError, setCatalogError] = useState<ExpertsMessageIssue | null>(null);
  const [detailTarget, setDetailTarget] = useState<ExpertDetailTarget | null>(null);
  const [teamDialog, setTeamDialog] = useState<{ readonly team: EnterpriseExpertTeam | null } | null>(null);
  const [shelfDialog, setShelfDialog] = useState<
    | { readonly kind: 'manage' }
    | { readonly kind: 'create' }
    | { readonly kind: 'edit'; readonly shelf: EnterpriseExpertShelf }
    | { readonly kind: 'delete'; readonly shelf: EnterpriseExpertShelf }
    | null
  >(null);
  const [rolesTeam, setRolesTeam] = useState<EnterpriseExpertTeam | null>(null);
  const [pendingTeamDelete, setPendingTeamDelete] = useState<EnterpriseExpertTeam | null>(null);
  const [formBusy, setFormBusy] = useState(false);
  const [formError, setFormError] = useState<ExpertsMessageIssue | null>(null);
  const [notice, setNotice] = useState<string>('');
  const [expertOptions, setExpertOptions] = useState<readonly EnterpriseExpert[] | null>(null);
  const [expertOptionsError, setExpertOptionsError] = useState<ExpertsMessageIssue | null>(null);
  const requestRevision = useRef(0);
  const errorMessage = issueMessage(error, messages);
  const catalogErrorMessage = issueMessage(catalogError, messages);
  const experts = result?.items ?? [];
  const totalPages = Math.max(1, Math.ceil((result?.total ?? 0) / (result?.pageSize ?? pageSize)));
  const sortedDivisions = useMemo(
    () => [...divisions].sort((left, right) => left.sortOrder - right.sortOrder),
    [divisions],
  );
  const refresh = useCallback((): void => setRevision((value) => value + 1), []);
  const retryCatalog = useCallback((): void => setCatalogRevision((value) => value + 1), []);

  /** WAI-ARIA tab strip: arrows move focus and selection together, roving tabindex. */
  const handleTabKeyDown = (event: ReactKeyboardEvent<HTMLElement>): void => {
    if (!['ArrowRight', 'ArrowLeft', 'Home', 'End'].includes(event.key)) return;
    const tabs = Array.from(event.currentTarget.querySelectorAll<HTMLElement>('[role="tab"]'));
    const current = tabs.findIndex((tab) => tab.getAttribute('aria-selected') === 'true');
    if (current < 0) return;
    const next = event.key === 'ArrowRight' ? (current + 1) % tabs.length
      : event.key === 'ArrowLeft' ? (current - 1 + tabs.length) % tabs.length
        : event.key === 'Home' ? 0 : tabs.length - 1;
    tabs[next]?.focus();
    tabs[next]?.click();
  };

  const handleExpertCreated = (created: EnterpriseCreatedExpert): void => {
    setCreateExpertOpen(false);
    setNotice(formatMessage(messages.createdExpertSuccess, { name: created.name }));
    // The new expert must be pickable for teams right away.
    setExpertOptions(null);
    refresh();
  };

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedKeyword(keyword.trim());
      setPage(1);
    }, 220);
    return () => window.clearTimeout(timer);
  }, [keyword]);

  useEffect(() => {
    const controller = new AbortController();
    let current = true;
    setCatalogLoading(true);
    setCatalogError(null);
    // Divisions gate expert creation, so a teams failure must not blank
    // them (and vice versa): settle each slice independently and clear only
    // the slice that actually failed, surfacing the first failure reason.
    void Promise.allSettled([
      service.listDivisions(controller.signal),
      service.listTeams(locale, controller.signal),
    ]).then(([divisionsResult, teamsResult]) => {
      if (!current || controller.signal.aborted) return;
      if (divisionsResult.status === 'fulfilled') {
        setDivisions(divisionsResult.value);
      } else {
        setDivisions([]);
      }
      if (teamsResult.status === 'fulfilled') {
        setTeams(teamsResult.value);
      } else {
        setTeams([]);
      }
      const failed = [divisionsResult, teamsResult].find((result) => result.status === 'rejected');
      if (failed?.status === 'rejected') setCatalogError({ reason: failed.reason });
    }).finally(() => {
      if (current && !controller.signal.aborted) setCatalogLoading(false);
    });
    return () => {
      current = false;
      controller.abort();
    };
  }, [catalogRevision, locale, service]);

  useEffect(() => {
    const controller = new AbortController();
    const request = ++requestRevision.current;
    setLoading(true);
    setError(null);
    const query: EnterpriseAdminExpertsListQuery = {
      page,
      pageSize,
      signal: controller.signal,
      ...(debouncedKeyword ? { keyword: debouncedKeyword } : {}),
      ...(divisionCode ? { divisionCode } : {}),
    };
    void service.listExperts(query).then((next) => {
      if (request !== requestRevision.current || controller.signal.aborted) return;
      setResult(next);
      const lastPage = Math.max(1, Math.ceil(next.total / next.pageSize));
      if (next.page > lastPage) setPage(lastPage);
    }).catch((reason: unknown) => {
      if (request === requestRevision.current && !controller.signal.aborted) setError({ reason });
    }).finally(() => {
      if (request === requestRevision.current && !controller.signal.aborted) setLoading(false);
    });
    return () => {
      controller.abort();
    };
  }, [debouncedKeyword, divisionCode, page, pageSize, revision, service]);

  const metrics = [
    { label: messages.totalExperts, value: result?.total ?? 0 },
    { label: messages.divisions, value: divisions.length },
    { label: messages.teams, value: teams.length },
    { label: messages.featuredOnPage, value: experts.filter((expert) => expert.badgeCode !== null).length },
  ];
  const filtersActive = debouncedKeyword.length > 0 || divisionCode.length > 0;
  const openExpertDetail = (expert: EnterpriseExpert): void => {
    setDetailTarget({ slug: expert.slug, label: expert.name, expert });
  };
  const loadExpertOptions = useCallback(async (): Promise<void> => {
    if (expertOptions !== null) return;
    setExpertOptionsError(null);
    try {
      const collected: EnterpriseExpert[] = [];
      for (let page = 1; page <= 10; page += 1) {
        const next = await service.listExperts({ page, pageSize: 200 });
        collected.push(...next.items);
        if (collected.length >= next.total || next.items.length === 0) break;
      }
      setExpertOptions(collected);
    } catch (reason) {
      setExpertOptionsError({ reason });
      setExpertOptions(null);
    }
  }, [expertOptions, service]);

  const openTeamDialog = (team: EnterpriseExpertTeam | null): void => {
    setFormError(null);
    setTeamDialog({ team });
    void loadExpertOptions();
  };

  const runTeamMutation = async (action: () => Promise<void>, success: string): Promise<void> => {
    if (formBusy) return;
    setFormBusy(true);
    setFormError(null);
    try {
      await action();
      setTeamDialog(null);
      setRolesTeam(null);
      setPendingTeamDelete(null);
      setNotice(success);
      retryCatalog();
    } catch (reason) {
      setFormError({ reason });
    } finally {
      setFormBusy(false);
    }
  };

  const openShelfDialog = (next: NonNullable<typeof shelfDialog>): void => {
    setFormError(null);
    setShelfDialog(next);
    void loadExpertOptions();
  };

  const runShelfMutation = async (action: () => Promise<void>, success: string): Promise<void> => {
    if (formBusy) return;
    setFormBusy(true);
    setFormError(null);
    try {
      await action();
      setNotice(success);
      setShelfDialog({ kind: 'manage' });
    } catch (reason) {
      setFormError({ reason });
    } finally {
      setFormBusy(false);
    }
  };

  const submitShelfForm = (command: EnterpriseExpertShelfUpsertCommand): void => {
    if (shelfDialog === null || shelfDialog.kind === 'manage' || shelfDialog.kind === 'delete') return;
    const success = shelfDialog.kind === 'create' ? messages.createdShelfSuccess : messages.updatedShelfSuccess;
    void runShelfMutation(() => service.upsertFeaturedShelf(command).then(() => undefined), success);
  };

  const submitTeamForm = (command: EnterpriseExpertTeamUpsertCommand): void => {
    if (teamDialog === null) return;
    if (teamDialog.team === null) {
      void runTeamMutation(() => service.createTeam(command, locale).then(() => undefined), messages.createdTeamSuccess);
      return;
    }
    const target = teamDialog.team;
    void runTeamMutation(() => service.updateTeam(target.teamId, command, locale).then(() => undefined), messages.updatedTeamSuccess);
  };

  return (
    <div className="ea-page-stack ea-experts-page">
      <h2 className="ea-sr-only">{messages.title}</h2>
      {errorMessage ? (
        <div className="ea-message is-error" role="alert">
          <strong>{messages.operationFailed}</strong>
          <p>{errorMessage}</p>
          <button className="ea-text-button" type="button" onClick={() => setError(null)}>{messages.close}</button>
        </div>
      ) : null}
      {catalogErrorMessage ? (
        <div className="ea-message is-error" role="alert">
          <p>{messages.catalogFailed}</p>
          <button className="ea-text-button" type="button" onClick={retryCatalog}>{messages.retryCatalog}</button>
        </div>
      ) : null}
      {notice.length > 0 ? (
        <div className="ea-message is-success" role="status">
          {notice}
          <button className="ea-text-button" type="button" onClick={() => setNotice('')}>{messages.close}</button>
        </div>
      ) : null}
      <section className="ea-metric-grid ea-metric-grid-four" aria-label={messages.title}>
        {metrics.map((metric) => (
          <article className="ea-metric-card" key={metric.label}>
            <span>{metric.label}</span>
            <strong>{formatNumber(metric.value)}</strong>
          </article>
        ))}
      </section>
      <div className="ea-tabs" role="tablist" aria-label={messages.title} onKeyDown={handleTabKeyDown}>
        {EXPERTS_TABS.map((tab) => (
          <button
            key={tab}
            id={`ea-experts-tab-${tab}`}
            className={`ea-tab${activeTab === tab ? ' is-active' : ''}`}
            type="button"
            role="tab"
            tabIndex={activeTab === tab ? 0 : -1}
            aria-selected={activeTab === tab}
            aria-controls={`ea-experts-panel-${tab}`}
            onClick={() => setActiveTab(tab)}
          >
            {tab === 'experts' ? messages.expertsTab : messages.teams}
          </button>
        ))}
        <div className="ea-tabs-actions">
          {activeTab === 'experts' ? (
            <>
              <button className="ea-button" type="button" onClick={() => openShelfDialog({ kind: 'manage' })}>{messages.manageFeaturedShelves}</button>
              <button className="ea-button is-primary" type="button" onClick={() => setCreateExpertOpen(true)}>+ {messages.createExpert}</button>
            </>
          ) : (
            <button className="ea-button is-primary" type="button" onClick={() => openTeamDialog(null)}>+ {messages.createTeam}</button>
          )}
        </div>
      </div>
      {activeTab === 'experts' ? (
      <section id="ea-experts-panel-experts" className="ea-panel ea-table-panel" role="tabpanel" aria-labelledby="ea-experts-tab-experts">
        <div className="ea-table-toolbar">
          <label className="ea-search-field">
            <input
              value={keyword}
              onChange={(event) => setKeyword(event.target.value)}
              placeholder={messages.search}
              aria-label={messages.search}
            />
            {keyword ? (
              <button type="button" aria-label={messages.resetFilters} onClick={() => setKeyword('')}>×</button>
            ) : null}
          </label>
          <label className="ea-select-field">
            <span>{messages.division}</span>
            <select
              value={divisionCode}
              onChange={(event) => {
                setDivisionCode(event.target.value);
                setPage(1);
              }}
            >
              <option value="">{messages.allDivisions}</option>
              {sortedDivisions.map((division) => (
                <option key={division.code} value={division.code}>
                  {division.name} ({division.expertCount})
                </option>
              ))}
            </select>
          </label>
          <span className="ea-toolbar-spacer" />
          <button className="ea-button" type="button" disabled={loading || catalogLoading} onClick={refresh}>
            {messages.refresh}
          </button>
        </div>
        <div className="ea-table-scroll">
          <table className="ea-table">
            <caption className="ea-sr-only">{messages.title}</caption>
            <thead>
              <tr>
                <th>{messages.expert}</th>
                <th>{messages.division}</th>
                <th>{messages.tags}</th>
                <th>{messages.badge}</th>
                <th>{messages.usageCount}</th>
                <th>{messages.publishedAt}</th>
                <th className="ea-action-cell">{messages.actions}</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={7}><TableState title={messages.loading} loading /></td></tr>
              ) : errorMessage ? (
                <tr>
                  <td colSpan={7}>
                    <TableState
                      alert
                      title={messages.loadFailed}
                      action={<button className="ea-button" type="button" onClick={refresh}>{messages.retry}</button>}
                    />
                  </td>
                </tr>
              ) : experts.length > 0 ? experts.map((expert) => (
                <tr key={expert.slug}>
                  <td>
                    <span className="ea-experts-name">
                      <button className="ea-text-button" type="button" onClick={() => openExpertDetail(expert)}>
                        <strong>{expert.emoji ? `${expert.emoji} ${expert.name}` : expert.name}</strong>
                      </button>
                      <small>{expert.slug} · {expert.agentId}</small>
                    </span>
                  </td>
                  <td>{expertDivisionLabel(expert.divisionCode, divisions, messages)}</td>
                  <td>{expert.tags.length > 0 ? <span className="ea-meta-cell" title={expert.tags.join(', ')}>{expert.tags.join(', ')}</span> : messages.notProvided}</td>
                  <td>
                    {expert.badgeCode === null
                      ? messages.notProvided
                      : <span className="ea-status-badge is-active"><i />{expertBadgeLabel(expert.badgeCode, messages)}</span>}
                  </td>
                  <td>{formatNumber(expert.usageCount)}</td>
                  <td>
                    {expert.publishedAt === null
                      ? messages.notProvided
                      : <time dateTime={expert.publishedAt}>{formatDate(expert.publishedAt, locale)}</time>}
                  </td>
                  <td className="ea-action-cell">
                    <button type="button" onClick={() => openExpertDetail(expert)}>{messages.open}</button>
                  </td>
                </tr>
              )) : (
                <tr>
                  <td colSpan={7}>
                    <TableState
                      title={filtersActive ? messages.noResults : messages.empty}
                      {...(filtersActive ? {} : { description: messages.emptyHint })}
                      action={filtersActive ? (
                        <button
                          className="ea-button"
                          type="button"
                          onClick={() => {
                            setKeyword('');
                            setDivisionCode('');
                            setPage(1);
                          }}
                        >{messages.resetFilters}</button>
                      ) : null}
                    />
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <Pagination
          page={result?.page ?? page}
          pageSize={result?.pageSize ?? pageSize}
          total={result?.total ?? 0}
          totalPages={totalPages}
          loading={loading}
          messages={messages}
          locale={locale}
          onPage={setPage}
          onPageSize={(size) => { setPageSize(size); setPage(1); }}
        />
      </section>
      ) : null}
      {activeTab === 'teams' ? (
      <section id="ea-experts-panel-teams" className="ea-panel ea-table-panel" role="tabpanel" aria-labelledby="ea-experts-tab-teams" aria-label={messages.teamsTitle}>
        <div className="ea-table-toolbar">
          <div className="ea-experts-panel-title">
            <h3>{messages.teamsTitle}</h3>
            <p>{messages.teamsManageHint}</p>
          </div>
        </div>
        {catalogLoading ? (
          <div className="ea-experts-state"><p>{messages.teamsLoading}</p></div>
        ) : catalogError !== null ? (
          <div className="ea-experts-state is-error" role="alert"><p>{messages.teamsFailed}</p></div>
        ) : teams.length === 0 ? (
          <div className="ea-experts-state"><p>{messages.teamsEmpty}</p></div>
        ) : (
          <div className="ea-table-scroll">
            <table className="ea-table ea-experts-teams-table">
              <thead>
                <tr>
                  <th>{messages.teamName}</th>
                  <th>{messages.division}</th>
                  <th>{messages.membersTitle}</th>
                  <th className="ea-action-cell">{messages.actions}</th>
                </tr>
              </thead>
              <tbody>
                {teams.map((team) => (
                  <tr key={team.teamId}>
                    <td>
                      <span className="ea-table-title">
                        <strong>{team.name}</strong>
                        <small>{team.teamId}</small>
                      </span>
                    </td>
                    <td>{team.divisionCode !== null ? expertDivisionLabel(team.divisionCode, divisions, messages) : messages.notProvided}</td>
                    <td>{formatMessage(messages.teamMembersCount, { count: formatNumber(team.members.length) })}</td>
                    <td className="ea-action-cell">
                      <div className="ea-experts-row-actions">
                        <button type="button" onClick={() => openTeamDialog(team)}>{messages.editTeam}</button>
                        <button type="button" onClick={() => { setFormError(null); setRolesTeam(team); }}>{messages.editTeamRoles}</button>
                        <button type="button" className="is-danger" onClick={() => { setFormError(null); setPendingTeamDelete(team); }}>{messages.deleteTeam}</button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
      ) : null}
      {createExpertOpen ? (
        <CreateExpertDialog
          service={service}
          divisions={sortedDivisions}
          divisionsLoading={catalogLoading}
          divisionsLoadFailed={!catalogLoading && catalogError !== null && sortedDivisions.length === 0}
          onRetryDivisions={retryCatalog}
          messages={messages}
          {...(uploadPort === undefined ? {} : { uploadPort })}
          onClose={() => setCreateExpertOpen(false)}
          onCreated={handleExpertCreated}
        />
      ) : null}
      {detailTarget ? (
        <ExpertDetailDrawer
          target={detailTarget}
          service={service}
          divisions={divisions}
          teams={teams}
          teamsLoading={catalogLoading}
          teamsError={catalogErrorMessage !== ''}
          messages={messages}
          locale={locale}
          onClose={() => setDetailTarget(null)}
          onRetryTeams={retryCatalog}
        />
      ) : null}
      {teamDialog !== null ? (
        <ExpertTeamFormDialog
          team={teamDialog.team}
          divisions={divisions}
          expertOptions={expertOptions}
          expertOptionsError={expertOptionsError !== null ? issueMessage(expertOptionsError, messages) : ''}
          messages={messages}
          busy={formBusy}
          error={issueMessage(formError, messages)}
          onClose={() => { if (!formBusy) setTeamDialog(null); }}
          onSubmit={submitTeamForm}
        />
      ) : null}
      {rolesTeam !== null ? (
        <ExpertTeamRolesDialog
          team={rolesTeam}
          messages={messages}
          busy={formBusy}
          error={issueMessage(formError, messages)}
          onClose={() => { if (!formBusy) setRolesTeam(null); }}
          onSubmit={(allowedRoleCodes) => {
            const target = rolesTeam;
            void runTeamMutation(
              () => service.updateTeamRoles(target.teamId, allowedRoleCodes, locale).then(() => undefined),
              messages.updatedRolesSuccess,
            );
          }}
        />
      ) : null}
      {pendingTeamDelete !== null ? (
        <DeleteExpertTeamDialog
          team={pendingTeamDelete}
          messages={messages}
          busy={formBusy}
          error={issueMessage(formError, messages)}
          onClose={() => { if (!formBusy) setPendingTeamDelete(null); }}
          onConfirm={() => {
            const target = pendingTeamDelete;
            void runTeamMutation(() => service.deleteTeam(target.teamId), messages.deletedTeamSuccess);
          }}
        />
      ) : null}
      {shelfDialog?.kind === 'manage' ? (
        <ExpertFeaturedShelvesDialog
          service={service}
          messages={messages}
          busy={formBusy}
          onClose={() => { if (!formBusy) setShelfDialog(null); }}
          onCreate={() => openShelfDialog({ kind: 'create' })}
          onEdit={(shelf) => openShelfDialog({ kind: 'edit', shelf })}
          onDelete={(shelf) => openShelfDialog({ kind: 'delete', shelf })}
        />
      ) : null}
      {shelfDialog?.kind === 'create' || shelfDialog?.kind === 'edit' ? (
        <ExpertFeaturedShelfFormDialog
          shelf={shelfDialog.kind === 'edit' ? shelfDialog.shelf : null}
          expertOptions={expertOptions}
          expertOptionsError={expertOptionsError !== null ? issueMessage(expertOptionsError, messages) : ''}
          messages={messages}
          busy={formBusy}
          error={issueMessage(formError, messages)}
          onClose={() => { if (!formBusy) setShelfDialog({ kind: 'manage' }); }}
          onSubmit={submitShelfForm}
        />
      ) : null}
      {shelfDialog?.kind === 'delete' ? (
        <DeleteExpertShelfDialog
          shelf={shelfDialog.shelf}
          messages={messages}
          busy={formBusy}
          error={issueMessage(formError, messages)}
          onClose={() => { if (!formBusy) setShelfDialog({ kind: 'manage' }); }}
          onConfirm={() => {
            const target = shelfDialog.shelf;
            void runShelfMutation(() => service.deleteFeaturedShelf(target.shelfCode), messages.deletedShelfSuccess);
          }}
        />
      ) : null}
    </div>
  );
}

function TableState({ title, description, loading = false, alert = false, action }: {
  readonly title: string;
  readonly description?: string;
  readonly loading?: boolean;
  readonly alert?: boolean;
  readonly action?: ReactNode;
}) {
  return (
    <div className="ea-table-state" role={alert ? 'alert' : undefined}>
      {loading ? <span className="ea-loading-dot" /> : null}
      <strong>{title}</strong>
      {description ? <p>{description}</p> : null}
      {action}
    </div>
  );
}

function Pagination({ page, pageSize, total, totalPages, loading, messages, locale, onPage, onPageSize }: {
  readonly page: number;
  readonly pageSize: number;
  readonly total: number;
  readonly totalPages: number;
  readonly loading: boolean;
  readonly messages: ExpertsMessages;
  readonly locale: ExpertsLocale;
  readonly onPage: (page: number) => void;
  readonly onPageSize: (size: number) => void;
}) {
  const [jump, setJump] = useState('');
  const formatNumber = (value: number): string => new Intl.NumberFormat(locale).format(value);
  const pages = [...new Set([1, page - 1, page, page + 1, totalPages])]
    .filter((value) => value >= 1 && value <= totalPages)
    .sort((a, b) => a - b);
  return (
    <div className="ea-pagination">
      <span className="ea-pagination-summary">
        {formatMessage(messages.records, { total: formatNumber(total) })}
        {' · '}
        {formatMessage(messages.pageOf, { page: formatNumber(page), totalPages: formatNumber(totalPages) })}
      </span>
      <div className="ea-pagination-controls">
        <label className="ea-page-size-field"><select aria-label={messages.perPage} value={pageSize} disabled={loading} onChange={(event) => onPageSize(Number(event.target.value))}>{PAGE_SIZES.map((size) => <option key={size} value={size}>{formatNumber(size)} {messages.perPage}</option>)}</select></label>
        <button
          className="ea-button"
          type="button"
          aria-label={messages.previousPage}
          disabled={loading || page <= 1}
          onClick={() => onPage(page - 1)}
        >‹</button>
        <div className="ea-pagination-pages">
          {pages.map((value, index) => {
            const previous = pages[index - 1];
            return (
              <span key={value} className="ea-pagination-page-wrap">
                {previous !== undefined && value - previous > 1 ? <i className="ea-pagination-ellipsis">…</i> : null}
                <button
                  className={`ea-page-number${value === page ? ' is-active' : ''}`}
                  type="button"
                  aria-current={value === page ? 'page' : undefined}
                  disabled={loading}
                  onClick={() => onPage(value)}
                >{formatNumber(value)}</button>
              </span>
            );
          })}
        </div>
        <button
          className="ea-button"
          type="button"
          aria-label={messages.nextPage}
          disabled={loading || page >= totalPages}
          onClick={() => onPage(page + 1)}
        >›</button>
        <form className="ea-page-jump" onSubmit={(event) => { event.preventDefault(); const target = Number(jump); if (Number.isSafeInteger(target) && target >= 1 && target <= totalPages) onPage(target); setJump(''); }}><input aria-label={messages.jumpToPage} inputMode="numeric" value={jump} disabled={loading} onChange={(event) => setJump(event.target.value)} /><button className="ea-button" type="submit" disabled={loading || jump.length === 0}>{messages.goToPage}</button></form>
      </div>
    </div>
  );
}

function ExpertKindIcon({ kind }: { readonly kind: EnterpriseExpertKind }) {
  return kind === 'local-execution' ? (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="m7.5 4.27 9 5.15" />
      <path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z" />
      <path d="m3.3 7 8.7 5 8.7-5" />
      <path d="M12 22V12" />
    </svg>
  ) : (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 8V4H8" />
      <rect width="16" height="12" x="4" y="8" rx="2" />
      <path d="M2 14h2" />
      <path d="M20 14h2" />
      <path d="M15 13v2" />
      <path d="M9 13v2" />
    </svg>
  );
}

/**
 * Shared creation flow for one tenant expert, mirroring the generic agent
 * creation flow the Agents console and the CloudRouter admin mount: basic
 * information first (avatar, name, delivery shape, division, introduction),
 * then the zip package step for local-execution experts. A conversation
 * expert finishes as soon as its record (and pending avatar) persist.
 */
function CreateExpertDialog({ service, uploadPort, divisions, divisionsLoading, divisionsLoadFailed, onRetryDivisions, messages, onClose, onCreated }: {
  readonly service: EnterpriseAdminExpertsService;
  readonly uploadPort?: DriveUploadPort;
  readonly divisions: readonly EnterpriseExpertDivision[];
  readonly divisionsLoading: boolean;
  readonly divisionsLoadFailed: boolean;
  readonly onRetryDivisions: () => void;
  readonly messages: ExpertsMessages;
  readonly onClose: () => void;
  readonly onCreated: (created: EnterpriseCreatedExpert) => void;
}) {
  const titleId = useId();
  const divisionSelectId = useId();
  const divisionHintId = useId();
  const dialogRef = useRef<HTMLElement>(null);
  const nameRef = useRef<HTMLInputElement>(null);
  const avatarFileRef = useRef<HTMLInputElement>(null);
  const packageFileRef = useRef<HTMLInputElement>(null);
  const [step, setStep] = useState<'basics' | 'package'>('basics');
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [kind, setKind] = useState<EnterpriseExpertKind>('conversation');
  const [divisionCode, setDivisionCode] = useState('');
  const [runtimeEngine, setRuntimeEngine] = useState(ENTERPRISE_EXPERT_DEFAULT_LOCAL_ENGINE_ID);
  const [avatarFile, setAvatarFile] = useState<File | null>(null);
  const [avatarPreview, setAvatarPreview] = useState('');
  const [avatarName, setAvatarName] = useState('');
  const [uploadedAvatarUri, setUploadedAvatarUri] = useState('');
  const [created, setCreated] = useState<EnterpriseCreatedExpert | null>(null);
  const [busy, setBusy] = useState<'create' | 'avatar' | 'package' | null>(null);
  const [formError, setFormError] = useState<ExpertsMessageIssue | null>(null);
  const [packageFile, setPackageFile] = useState<File | null>(null);
  const [packageProgress, setPackageProgress] = useState<number | null>(null);
  const isLocal = kind === 'local-execution';
  const basicsReady = name.trim().length > 0 && divisionCode.length > 0;
  // The catalog spells divisions `expert-<code>` while the create command
  // takes the bare code; dedupe on the bare value so one division never
  // renders two indistinguishable options for the same selection.
  const divisionOptions = [...new Map(divisions.map((division) => {
    const bareCode = division.code.startsWith('expert-') ? division.code.slice('expert-'.length) : division.code;
    return [bareCode, { key: division.code, value: bareCode, name: division.name }] as const;
  })).values()];
  const divisionState = divisionsLoading
    ? 'loading'
    : divisionsLoadFailed
      ? 'failed'
      : divisionOptions.length === 0
        ? 'empty'
        : 'ready';

  const finish = (expert: EnterpriseCreatedExpert): void => {
    onCreated(expert);
  };
  const handleClose = (): void => {
    if (busy !== null) return;
    if (step === 'package' && created !== null) {
      finish(created);
      return;
    }
    onClose();
  };
  useDialogFocus(true, handleClose, dialogRef, nameRef);
  useEffect(() => () => { if (avatarPreview) URL.revokeObjectURL(avatarPreview); }, [avatarPreview]);

  const selectAvatar = (file: File | undefined): void => {
    if (file === undefined) return;
    if (!file.type.startsWith('image/')) {
      setFormError({ key: 'avatarInvalid' });
      return;
    }
    setFormError(null);
    setUploadedAvatarUri('');
    setAvatarFile(file);
    setAvatarName(file.name);
    setAvatarPreview(URL.createObjectURL(file));
  };

  const persistAvatar = async (expert: EnterpriseCreatedExpert, file: File): Promise<void> => {
    if (uploadPort === undefined) throw new Error('Avatar upload is unavailable');
    let uri = uploadedAvatarUri;
    if (uri.length === 0) {
      const uploaded = await uploadPort.uploadAttachment({
        file,
        fileName: file.name,
        contentType: file.type,
        appResourceType: 'agent-avatar',
        appResourceId: expert.agentId,
        scene: 'agent-avatar',
        source: 'enterprise-admin',
      });
      if (uploaded.nodeId === null || uploaded.spaceId === undefined || uploaded.spaceId.length === 0) {
        throw new Error('Incomplete Drive upload resource');
      }
      uri = `drive://spaces/${uploaded.spaceId}/nodes/${uploaded.nodeId}`;
      setUploadedAvatarUri(uri);
    }
    await service.updateExpertAvatar(expert.agentId, uri);
  };

  const submitBasics = async (event: FormEvent): Promise<void> => {
    event.preventDefault();
    if (busy !== null) return;
    let current = created;
    if (current === null) {
      if (name.trim().length === 0) {
        setFormError({ key: 'nameRequired' });
        nameRef.current?.focus();
        return;
      }
      if (divisionCode.length === 0) {
        setFormError({ key: 'divisionRequired' });
        return;
      }
      if (avatarFile !== null && uploadPort === undefined) {
        setFormError({ key: 'avatarUnavailable' });
        return;
      }
      setBusy('create');
      setFormError(null);
      try {
        const command: EnterpriseExpertCreateCommand = {
          name: name.trim(),
          description: description.trim(),
          kind,
          divisionCode,
          ...(isLocal ? { runtimeEngine } : {}),
        };
        current = await service.createExpert(command);
        setCreated(current);
      } catch (reason) {
        setFormError({ reason });
        setBusy(null);
        return;
      }
    }
    if (avatarFile !== null) {
      setBusy('avatar');
      try {
        await persistAvatar(current, avatarFile);
      } catch {
        setFormError({ key: 'avatarFailed' });
        setBusy(null);
        return;
      }
    }
    setBusy(null);
    if (isLocal) {
      setStep('package');
    } else {
      finish(current);
    }
  };

  const submitPackage = async (): Promise<void> => {
    if (created === null || packageFile === null || busy !== null) return;
    if (!isEnterpriseExpertArchiveFile(packageFile)) {
      setFormError({ key: 'packageInvalid' });
      return;
    }
    setBusy('package');
    setFormError(null);
    setPackageProgress(0);
    try {
      const uploaded = await service.uploadExpertPackage(created.agentId, packageFile, (ratio) => setPackageProgress(ratio));
      await service.attachExpertPackage(created.agentId, uploaded);
      finish(created);
    } catch {
      setFormError({ key: 'packageUploadFailed' });
      setBusy(null);
    }
  };

  const packageSizeLabel = packageFile === null ? '' : packageFile.size >= 1024 * 1024
    ? `${(packageFile.size / (1024 * 1024)).toFixed(1)} MiB`
    : `${Math.max(1, Math.round(packageFile.size / 1024))} KiB`;
  const errorText = issueMessage(formError, messages);

  return (
    <div className="ea-overlay ea-experts-overlay" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) handleClose(); }}>
      <section ref={dialogRef} className="ea-confirm-dialog ea-experts-create-dialog" role="dialog" aria-modal="true" aria-labelledby={titleId}>
        <header className="ea-experts-dialog-header">
          <div>
            <h2 id={titleId}>{step === 'package' ? messages.packageTitle : messages.createExpertTitle}</h2>
            <p>{step === 'package' ? messages.packageHint : messages.createExpertHint}</p>
          </div>
          <button className="ea-icon-button" type="button" aria-label={messages.close} disabled={busy !== null} onClick={handleClose}>×</button>
        </header>
        <form onSubmit={(event) => { if (step === 'basics') void submitBasics(event); else { event.preventDefault(); void submitPackage(); } }}>
          <div className="ea-experts-dialog-body">
            {errorText ? <div className="ea-message is-error" role="alert">{errorText}</div> : null}
            {step === 'basics' ? (
              <>
                <div className="ea-experts-avatar-field">
                  <button
                    className="ea-experts-avatar-button"
                    type="button"
                    aria-label={avatarFile === null ? messages.uploadAvatar : messages.replaceAvatar}
                    disabled={busy !== null || created !== null}
                    onClick={() => avatarFileRef.current?.click()}
                  >
                    {avatarPreview ? <img src={avatarPreview} alt="" /> : (
                      <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                        <rect width="18" height="18" x="3" y="3" rx="2" />
                        <circle cx="9" cy="9" r="2" />
                        <path d="m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21" />
                      </svg>
                    )}
                  </button>
                  <span>{avatarFile === null ? messages.uploadAvatar : messages.replaceAvatar}</span>
                  {avatarName ? <small>{avatarName}</small> : null}
                  {avatarFile !== null ? (
                    <button className="ea-text-button" type="button" disabled={busy !== null} onClick={() => { setAvatarPreview(''); setAvatarName(''); setAvatarFile(null); setUploadedAvatarUri(''); }}>{messages.removeAvatar}</button>
                  ) : null}
                  {uploadPort === undefined ? <small>{messages.avatarUnavailable}</small> : null}
                  <input ref={avatarFileRef} className="ea-experts-visually-hidden" type="file" accept="image/*" tabIndex={-1} onChange={(event) => { selectAvatar(event.target.files?.[0]); event.target.value = ''; }} />
                </div>
                <label className="ea-form-field">
                  <span>{messages.expertName} <em>*</em></span>
                  <input ref={nameRef} value={name} maxLength={120} required disabled={busy !== null || created !== null} placeholder={messages.expertNamePlaceholder} onChange={(event) => setName(event.target.value)} />
                </label>
                <fieldset className="ea-experts-kind-fieldset" disabled={busy !== null || created !== null}>
                  <legend>{messages.expertKind}</legend>
                  <div className="ea-experts-kind-grid" role="group" aria-label={messages.expertKind}>
                    <button
                      className={`ea-experts-kind-card${kind === 'conversation' ? ' is-selected' : ''}`}
                      type="button"
                      data-kind="conversation"
                      aria-pressed={kind === 'conversation'}
                      disabled={busy !== null || created !== null}
                      onClick={() => setKind('conversation')}
                    >
                      <ExpertKindIcon kind="conversation" />
                      <span>
                        <strong>{messages.conversationExpert}</strong>
                        <small>{messages.conversationExpertHint}</small>
                      </span>
                    </button>
                    <button
                      className={`ea-experts-kind-card${kind === 'local-execution' ? ' is-selected' : ''}`}
                      type="button"
                      data-kind="local-execution"
                      aria-pressed={kind === 'local-execution'}
                      disabled={busy !== null || created !== null}
                      onClick={() => setKind('local-execution')}
                    >
                      <ExpertKindIcon kind="local-execution" />
                      <span>
                        <strong>{messages.localExpert}</strong>
                        <small>{messages.localExpertHint}</small>
                      </span>
                    </button>
                  </div>
                </fieldset>
                {isLocal ? (
                  <label className="ea-form-field">
                    <span>{messages.engineLabel}</span>
                    <select value={runtimeEngine} disabled={busy !== null || created !== null} onChange={(event) => setRuntimeEngine(event.target.value)}>
                      {ENTERPRISE_EXPERT_LOCAL_ENGINES.map((engine) => (
                        <option key={engine.id} value={engine.id}>{engine.label}</option>
                      ))}
                    </select>
                    <small>{messages.engineHint}</small>
                  </label>
                ) : null}
                <div className="ea-form-field">
                  <label className="ea-form-label" htmlFor={divisionSelectId}>{messages.expertDivision} <em>*</em></label>
                  <select
                    id={divisionSelectId}
                    value={divisionCode}
                    aria-describedby={divisionHintId}
                    aria-invalid={divisionState === 'failed' || divisionState === 'empty' ? true : undefined}
                    disabled={busy !== null || created !== null || divisionState !== 'ready'}
                    onChange={(event) => setDivisionCode(event.target.value)}
                  >
                    <option value="">{divisionState === 'loading' ? messages.expertDivisionLoading : messages.selectExpertDivision}</option>
                    {divisionOptions.map((division) => (
                      <option key={division.key} value={division.value}>{division.name}</option>
                    ))}
                  </select>
                  <small id={divisionHintId} className={divisionState === 'failed' ? 'ea-experts-division-error' : undefined} role={divisionState === 'failed' ? 'alert' : undefined}>
                    {divisionState === 'loading'
                      ? messages.expertDivisionLoading
                      : divisionState === 'failed'
                        ? messages.expertDivisionUnavailable
                        : divisionState === 'empty'
                          ? messages.expertDivisionEmpty
                          : messages.expertDivisionHint}
                  </small>
                  {divisionState === 'failed' ? (
                    <button className="ea-text-button ea-experts-division-retry" type="button" disabled={busy !== null} onClick={() => onRetryDivisions()}>{messages.retry}</button>
                  ) : null}
                </div>
                <label className="ea-form-field">
                  <span>{messages.descriptionLabel}</span>
                  <textarea value={description} maxLength={2000} rows={3} disabled={busy !== null || created !== null} placeholder={messages.expertDescriptionPlaceholder} onChange={(event) => setDescription(event.target.value)} />
                </label>
              </>
            ) : (
              <div className="ea-experts-package-box">
                <input ref={packageFileRef} className="ea-experts-visually-hidden" type="file" accept=".zip,application/zip,application/x-zip-compressed" tabIndex={-1} aria-label={messages.packageSelectFile} onChange={(event) => { setPackageFile(event.target.files?.[0] ?? null); setPackageProgress(null); setFormError(null); event.target.value = ''; }} />
                <button className="ea-button" type="button" disabled={busy !== null} onClick={() => packageFileRef.current?.click()}>{messages.packageSelectFile}</button>
                {packageFile !== null ? <span>{packageFile.name} · {packageSizeLabel}</span> : null}
                {packageProgress !== null ? (
                  <span className="ea-experts-package-progress" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(packageProgress * 100)}>
                    <i style={{ width: `${Math.round(packageProgress * 100)}%` }} />
                  </span>
                ) : null}
              </div>
            )}
          </div>
          <footer className="ea-drawer-footer">
            {step === 'package' ? (
              <>
                <span className="ea-experts-footer-spacer" />
                <button className="ea-text-button" type="button" disabled={busy !== null} onClick={() => { if (created !== null) finish(created); }}>{messages.packageLater}</button>
                <button className="ea-button is-primary" type="submit" disabled={busy !== null || packageFile === null}>{busy === 'package' ? messages.processing : messages.packageUploadFinish}</button>
              </>
            ) : (
              <>
                <button className="ea-button" type="button" disabled={busy !== null} onClick={handleClose}>{messages.cancel}</button>
                <button className="ea-button is-primary" type="submit" disabled={busy !== null || (created === null && !basicsReady)}>
                  {busy === 'avatar' ? messages.avatarUploading : busy === 'create' ? messages.creating : created !== null ? messages.retry : messages.nextStep}
                </button>
              </>
            )}
          </footer>
        </form>
      </section>
    </div>
  );
}

/** The drawer heading: the served expert name while available, else the label it was opened with. */
function expertDisplayName(expert: EnterpriseExpert | null, fallback: string): string {
  if (expert === null) return fallback;
  return expert.emoji.length > 0 ? `${expert.emoji} ${expert.name}` : expert.name;
}

function ExpertDetailDrawer({ target, service, divisions, teams, teamsLoading, teamsError, messages, locale, onClose, onRetryTeams }: {
  readonly target: ExpertDetailTarget;
  readonly service: EnterpriseAdminExpertsService;
  readonly divisions: readonly EnterpriseExpertDivision[];
  readonly teams: readonly EnterpriseExpertTeam[];
  readonly teamsLoading: boolean;
  readonly teamsError: boolean;
  readonly messages: ExpertsMessages;
  readonly locale: ExpertsLocale;
  readonly onClose: () => void;
  readonly onRetryTeams: () => void;
}) {
  const titleId = useId();
  const dialogRef = useRef<HTMLElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  useDialogFocus(true, onClose, dialogRef, closeRef);
  const slug = target.slug;
  const [detail, setDetail] = useState<EnterpriseExpertDetail | null>(null);
  const [detailIssue, setDetailIssue] = useState<ExpertsMessageIssue | null>(null);
  const [detailLoading, setDetailLoading] = useState(true);
  const [detailRevision, setDetailRevision] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    let current = true;
    setDetailLoading(true);
    setDetailIssue(null);
    setDetail(null);
    void service.retrieveExpert(slug, locale, controller.signal).then((next) => {
      if (current && !controller.signal.aborted) setDetail(next);
    }).catch((reason: unknown) => {
      if (current && !controller.signal.aborted) setDetailIssue({ reason });
    }).finally(() => {
      if (current && !controller.signal.aborted) setDetailLoading(false);
    });
    return () => {
      current = false;
      controller.abort();
    };
  }, [detailRevision, locale, service, slug]);

  const summary: EnterpriseExpert | null = detail ?? target.expert;
  const memberships = teams
    .map((team) => ({ team, member: team.members.find((member) => member.expertSlug === slug) }))
    .filter((entry): entry is { team: EnterpriseExpertTeam; member: EnterpriseExpertTeamMember } => entry.member !== undefined);

  return (
    <div
      className="ea-overlay ea-drawer-overlay"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <aside ref={dialogRef} className="ea-drawer" role="dialog" aria-modal="true" aria-labelledby={titleId}>
        <header className="ea-drawer-header">
          <div>
            <h2 id={titleId}>{expertDisplayName(summary, target.label)}</h2>
          </div>
          <button ref={closeRef} className="ea-icon-button" type="button" aria-label={messages.close} onClick={onClose}>×</button>
        </header>
        <div className="ea-drawer-body">
          {summary === null ? null : (
            <dl className="ea-detail-list">
              <div><dt>{messages.descriptionLabel}</dt><dd>{summary.description || messages.notProvided}</dd></div>
              <div><dt>{messages.division}</dt><dd>{expertDivisionLabel(summary.divisionCode, divisions, messages)}</dd></div>
              <div><dt>{messages.tags}</dt><dd>{summary.tags.length > 0 ? summary.tags.join(', ') : messages.notProvided}</dd></div>
              <div>
                <dt>{messages.badge}</dt>
                <dd>{summary.badgeCode === null ? messages.notProvided : expertBadgeLabel(summary.badgeCode, messages)}</dd>
              </div>
              <div><dt>{messages.usageCount}</dt><dd>{new Intl.NumberFormat(locale).format(summary.usageCount)}</dd></div>
              <div><dt>{messages.sortOrder}</dt><dd>{new Intl.NumberFormat(locale).format(summary.sortOrder)}</dd></div>
              <div>
                <dt>{messages.publishedAt}</dt>
                <dd>
                  {summary.publishedAt === null
                    ? messages.notProvided
                    : <time dateTime={summary.publishedAt}>{formatDate(summary.publishedAt, locale)}</time>}
                </dd>
              </div>
              <div><dt>{messages.slug}</dt><dd>{summary.slug}</dd></div>
              <div><dt>{messages.agentId}</dt><dd>{summary.agentId}</dd></div>
            </dl>
          )}
          <h3>{messages.personaTitle}</h3>
          {detailIssue !== null ? (
            <div className="ea-message is-error" role="alert">
              <strong>{messages.personaFailed}</strong>
              <p>{issueMessage(detailIssue, messages)}</p>
              <button
                className="ea-text-button"
                type="button"
                onClick={() => setDetailRevision((value) => value + 1)}
              >{messages.retry}</button>
            </div>
          ) : detailLoading ? (
            <p className="ea-panel-muted" role="status">{messages.personaLoading}</p>
          ) : detail === null ? (
            <p className="ea-panel-muted">{messages.personaEmpty}</p>
          ) : (
            <>
              {detail.persona.length > 0
                ? <pre className="ea-detail-note">{detail.persona}</pre>
                : <p className="ea-panel-muted">{messages.personaEmpty}</p>}
              <dl className="ea-detail-list">
                <div><dt>{messages.personaLocale}</dt><dd>{detail.personaLocale}</dd></div>
                <div>
                  <dt>{messages.personaLocales}</dt>
                  <dd>{detail.personaLocales.length > 0 ? detail.personaLocales.join(', ') : messages.notProvided}</dd>
                </div>
                <div><dt>{messages.contentSha256}</dt><dd>{detail.contentSha256}</dd></div>
              </dl>
            </>
          )}
          <h3>{messages.teamsTitle}</h3>
          {teamsLoading ? (
            <p className="ea-panel-muted">{messages.teamsLoading}</p>
          ) : teamsError ? (
            <div className="ea-message is-error" role="alert">
              <p>{messages.teamsFailed}</p>
              <button className="ea-text-button" type="button" onClick={onRetryTeams}>{messages.retry}</button>
            </div>
          ) : memberships.length === 0 ? (
            <p className="ea-panel-muted">{messages.teamsEmpty}</p>
          ) : (
            <ul className="ea-detail-list-inline">
              {memberships.map(({ team, member }) => (
                <li key={team.teamId}>
                  <strong>{team.name}</strong>
                  <small>{messages.teamDuty}: {member.duty || messages.notProvided}</small>
                </li>
              ))}
            </ul>
          )}
        </div>
        <footer className="ea-drawer-footer">
          <button className="ea-button" type="button" onClick={onClose}>{messages.close}</button>
        </footer>
      </aside>
    </div>
  );
}

const TEAM_ID_PATTERN = /^team-[a-z][a-z0-9-]{0,63}$/u;
const COORDINATOR_TEMPLATES: readonly EnterpriseExpertCoordinatorTemplateId[] = [
  'general',
  'product',
  'technical',
  'content',
  'data',
  'research',
];

interface ExpertTeamFormValues {
  readonly teamId: string;
  readonly divisionCode: string;
  readonly name: string;
  readonly description: string;
  readonly goal: string;
  readonly constraints: string;
  readonly deliveryRequirements: string;
  readonly tags: string;
  readonly examples: string;
  readonly coordinatorMode: 'template' | 'custom';
  readonly coordinatorTemplateId: EnterpriseExpertCoordinatorTemplateId;
  readonly coordinatorPrompt: string;
  readonly allowedRoleCodes: string;
  readonly members: readonly EnterpriseExpertTeamMemberCommand[];
}

function parseListInput(value: string): readonly string[] {
  return value.split(/[,;\n]/u).map((entry) => entry.trim()).filter((entry) => entry.length > 0);
}

function ExpertTeamFormDialog({ team, divisions, expertOptions, expertOptionsError, messages, busy, error, onClose, onSubmit }: {
  readonly team: EnterpriseExpertTeam | null;
  readonly divisions: readonly EnterpriseExpertDivision[];
  readonly expertOptions: readonly EnterpriseExpert[] | null;
  readonly expertOptionsError: string;
  readonly messages: ExpertsMessages;
  readonly busy: boolean;
  readonly error: string;
  readonly onClose: () => void;
  readonly onSubmit: (command: EnterpriseExpertTeamUpsertCommand) => void;
}) {
  const titleId = useId();
  const dialogRef = useRef<HTMLElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const editing = team !== null;
  useDialogFocus(true, onClose, dialogRef, closeRef);
  const [values, setValues] = useState<ExpertTeamFormValues>(() => ({
    teamId: team?.teamId ?? '',
    divisionCode: team?.divisionCode ?? '',
    name: team?.name ?? '',
    description: team?.description ?? '',
    goal: team?.goal ?? '',
    constraints: team?.constraints ?? '',
    deliveryRequirements: team?.deliveryRequirements ?? '',
    tags: team?.tags.join(', ') ?? '',
    examples: team?.examples.join(', ') ?? '',
    coordinatorMode: team?.coordinatorMode ?? 'template',
    coordinatorTemplateId: (COORDINATOR_TEMPLATES.includes(team?.coordinatorTemplateId as EnterpriseExpertCoordinatorTemplateId)
      ? team?.coordinatorTemplateId as EnterpriseExpertCoordinatorTemplateId
      : 'general'),
    coordinatorPrompt: team?.coordinatorPrompt ?? '',
    allowedRoleCodes: team?.allowedRoleCodes.join(', ') ?? '',
    members: team?.members.map((member) => ({
      expertSlug: member.expertSlug,
      duty: member.duty,
      instructions: member.instructions,
    })) ?? [{ expertSlug: '', duty: '', instructions: '' }],
  }));
  const [formError, setFormError] = useState<string | null>(null);
  const update = (patch: Partial<ExpertTeamFormValues>): void => {
    setFormError(null);
    setValues((current) => ({ ...current, ...patch }));
  };
  const updateMember = (index: number, patch: Partial<EnterpriseExpertTeamMemberCommand>): void => {
    setFormError(null);
    setValues((current) => ({
      ...current,
      members: current.members.map((member, entryIndex) => (entryIndex === index ? { ...member, ...patch } : member)),
    }));
  };
  const submit = (event: FormEvent): void => {
    event.preventDefault();
    if (!editing) {
      const teamId = values.teamId.trim();
      if (teamId.length === 0) { setFormError(messages.requiredTeamId); return; }
      if (!TEAM_ID_PATTERN.test(teamId)) { setFormError(messages.invalidTeamId); return; }
    }
    if (values.name.trim().length === 0) { setFormError(messages.requiredTeamName); return; }
    if (values.goal.trim().length === 0) { setFormError(messages.requiredGoal); return; }
    if (values.deliveryRequirements.trim().length === 0) { setFormError(messages.requiredDelivery); return; }
    if (values.coordinatorMode === 'custom' && values.coordinatorPrompt.trim().length === 0) { setFormError(messages.requiredCoordinatorPrompt); return; }
    if (values.members.length === 0 || values.members.some((member) => member.expertSlug.trim().length === 0)) { setFormError(messages.requiredMember); return; }
    const slugs = values.members.map((member) => member.expertSlug.trim());
    if (new Set(slugs).size !== slugs.length) { setFormError(messages.duplicateMember); return; }
    onSubmit({
      ...(editing ? {} : { teamId: values.teamId.trim() }),
      ...(values.divisionCode.length > 0 ? { divisionCode: values.divisionCode } : {}),
      name: values.name.trim(),
      description: values.description.trim(),
      goal: values.goal.trim(),
      deliveryRequirements: values.deliveryRequirements.trim(),
      tags: parseListInput(values.tags),
      examples: parseListInput(values.examples),
      coordinatorMode: values.coordinatorMode,
      ...(values.coordinatorMode === 'template'
        ? { coordinatorTemplateId: values.coordinatorTemplateId }
        : { coordinatorPrompt: values.coordinatorPrompt.trim() }),
      ...(values.constraints.trim().length > 0 ? { constraints: values.constraints.trim() } : {}),
      allowedRoleCodes: parseListInput(values.allowedRoleCodes),
      members: values.members.map((member) => ({
        expertSlug: member.expertSlug.trim(),
        duty: member.duty.trim(),
        instructions: member.instructions.trim(),
      })),
    });
  };
  const combinedError = formError ?? error;
  const templateLabel = (templateId: EnterpriseExpertCoordinatorTemplateId): string => {
    switch (templateId) {
      case 'product': return messages.templateProduct;
      case 'technical': return messages.templateTechnical;
      case 'content': return messages.templateContent;
      case 'data': return messages.templateData;
      case 'research': return messages.templateResearch;
      default: return messages.templateGeneral;
    }
  };
  return (
    <div className="ea-overlay ea-drawer-overlay" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !busy) onClose(); }}>
      <section ref={dialogRef} className="ea-drawer ea-experts-drawer-wide" role="dialog" aria-modal="true" aria-labelledby={titleId}>
        <header className="ea-drawer-header">
          <div>
            <h2 id={titleId}>{editing ? messages.editTeam : messages.createTeam}</h2>
          </div>
          <button ref={closeRef} className="ea-icon-button" type="button" aria-label={messages.close} disabled={busy} onClick={onClose}>×</button>
        </header>
        <form className="ea-drawer-form" onSubmit={submit} aria-busy={busy}>
          <div className="ea-drawer-body">
            <p className="ea-drawer-hint">{messages.teamFormHint}</p>
            {combinedError.length > 0 ? <div className="ea-message is-error" role="alert"><p>{combinedError}</p></div> : null}
            {!editing ? (
              <label className="ea-form-field">
                <span>{messages.teamId}</span>
                <input value={values.teamId} disabled={busy} onChange={(event) => update({ teamId: event.target.value })} />
                <small>{messages.teamIdHint}</small>
              </label>
            ) : null}
            <label className="ea-form-field">
              <span>{messages.teamName}</span>
              <input value={values.name} disabled={busy} onChange={(event) => update({ name: event.target.value })} />
            </label>
            <label className="ea-form-field">
              <span>{messages.descriptionLabel}</span>
              <textarea value={values.description} rows={3} disabled={busy} onChange={(event) => update({ description: event.target.value })} />
            </label>
            <label className="ea-form-field">
              <span>{messages.division}</span>
              <select value={values.divisionCode} disabled={busy} onChange={(event) => update({ divisionCode: event.target.value })}>
                <option value="">{messages.unknownDivision}</option>
                {divisions.map((division) => {
                  const bareCode = division.code.startsWith('expert-') ? division.code.slice('expert-'.length) : division.code;
                  return <option key={division.code} value={bareCode}>{division.name}</option>;
                })}
              </select>
            </label>
            <label className="ea-form-field">
              <span>{messages.teamGoal}</span>
              <textarea value={values.goal} rows={2} disabled={busy} onChange={(event) => update({ goal: event.target.value })} />
            </label>
            <label className="ea-form-field">
              <span>{messages.teamConstraints}</span>
              <textarea value={values.constraints} rows={2} disabled={busy} onChange={(event) => update({ constraints: event.target.value })} />
            </label>
            <label className="ea-form-field">
              <span>{messages.teamDelivery}</span>
              <textarea value={values.deliveryRequirements} rows={2} disabled={busy} onChange={(event) => update({ deliveryRequirements: event.target.value })} />
            </label>
            <div className="ea-form-grid">
              <label className="ea-form-field">
                <span>{messages.tags}</span>
                <input value={values.tags} disabled={busy} onChange={(event) => update({ tags: event.target.value })} />
              </label>
              <label className="ea-form-field">
                <span>{messages.teamExamples}</span>
                <input value={values.examples} disabled={busy} onChange={(event) => update({ examples: event.target.value })} />
              </label>
            </div>
            <div className="ea-form-grid">
              <label className="ea-form-field">
                <span>{messages.coordinatorMode}</span>
                <select value={values.coordinatorMode} disabled={busy} onChange={(event) => update({ coordinatorMode: event.target.value as 'template' | 'custom' })}>
                  <option value="template">{messages.coordinatorTemplateMode}</option>
                  <option value="custom">{messages.coordinatorCustomMode}</option>
                </select>
              </label>
              {values.coordinatorMode === 'template' ? (
                <label className="ea-form-field">
                  <span>{messages.coordinatorTemplate}</span>
                  <select value={values.coordinatorTemplateId} disabled={busy} onChange={(event) => update({ coordinatorTemplateId: event.target.value as EnterpriseExpertCoordinatorTemplateId })}>
                    {COORDINATOR_TEMPLATES.map((templateId) => (
                      <option key={templateId} value={templateId}>{templateLabel(templateId)}</option>
                    ))}
                  </select>
                </label>
              ) : null}
            </div>
            {values.coordinatorMode === 'custom' ? (
              <label className="ea-form-field">
                <span>{messages.coordinatorPrompt}</span>
                <textarea value={values.coordinatorPrompt} rows={3} disabled={busy} onChange={(event) => update({ coordinatorPrompt: event.target.value })} />
              </label>
            ) : null}
            <label className="ea-form-field">
              <span>{messages.allowedRoles}</span>
              <input value={values.allowedRoleCodes} disabled={busy} onChange={(event) => update({ allowedRoleCodes: event.target.value })} />
            </label>
            <h3>{messages.membersTitle}</h3>
            {expertOptions === null ? (
              <p className="ea-panel-muted">{expertOptionsError.length > 0 ? expertOptionsError : messages.expertOptionsLoading}</p>
            ) : null}
            {values.members.map((member, index) => (
              <div className="ea-experts-member-row" key={index}>
                <div className="ea-experts-member-grid">
                  <label className="ea-form-field">
                    <span>{messages.memberExpert}</span>
                    <select value={member.expertSlug} disabled={busy || expertOptions === null} onChange={(event) => updateMember(index, { expertSlug: event.target.value })}>
                      <option value="">{''}</option>
                      {(expertOptions ?? []).map((expert) => (
                        <option key={expert.slug} value={expert.slug}>{expert.name} · {expert.slug}</option>
                      ))}
                    </select>
                  </label>
                  <label className="ea-form-field">
                    <span>{messages.memberDuty}</span>
                    <input value={member.duty} disabled={busy} onChange={(event) => updateMember(index, { duty: event.target.value })} />
                  </label>
                </div>
                <label className="ea-form-field">
                  <span>{messages.memberInstructions}</span>
                  <textarea value={member.instructions} rows={2} disabled={busy} onChange={(event) => updateMember(index, { instructions: event.target.value })} />
                </label>
                {values.members.length > 1 ? (
                  <button className="ea-text-button ea-experts-member-remove" type="button" disabled={busy} onClick={() => update({ members: values.members.filter((_, entryIndex) => entryIndex !== index) })}>{messages.removeMember}</button>
                ) : null}
              </div>
            ))}
            <button className="ea-button" type="button" disabled={busy} onClick={() => update({ members: [...values.members, { expertSlug: '', duty: '', instructions: '' }] })}>+ {messages.addMember}</button>
          </div>
          <footer className="ea-drawer-footer">
            <button className="ea-button" type="button" disabled={busy} onClick={onClose}>{messages.cancel}</button>
            <button className="ea-button is-primary" type="submit" disabled={busy}>{busy ? messages.saving : messages.save}</button>
          </footer>
        </form>
      </section>
    </div>
  );
}

function ExpertTeamRolesDialog({ team, messages, busy, error, onClose, onSubmit }: {
  readonly team: EnterpriseExpertTeam;
  readonly messages: ExpertsMessages;
  readonly busy: boolean;
  readonly error: string;
  readonly onClose: () => void;
  readonly onSubmit: (allowedRoleCodes: readonly string[]) => void;
}) {
  const titleId = useId();
  const dialogRef = useRef<HTMLElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  useDialogFocus(true, onClose, dialogRef, closeRef);
  const [value, setValue] = useState(team.allowedRoleCodes.join(', '));
  const submit = (event: FormEvent): void => {
    event.preventDefault();
    onSubmit(parseListInput(value));
  };
  return (
    <div className="ea-overlay ea-drawer-overlay" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !busy) onClose(); }}>
      <section ref={dialogRef} className="ea-drawer" role="dialog" aria-modal="true" aria-labelledby={titleId}>
        <header className="ea-drawer-header">
          <div>
            <h2 id={titleId}>{messages.editTeamRoles} · {team.name}</h2>
          </div>
          <button ref={closeRef} className="ea-icon-button" type="button" aria-label={messages.close} disabled={busy} onClick={onClose}>×</button>
        </header>
        <form className="ea-drawer-form" onSubmit={submit} aria-busy={busy}>
          <div className="ea-drawer-body">
            <p className="ea-drawer-hint">{messages.rolesFormHint}</p>
            {error.length > 0 ? <div className="ea-message is-error" role="alert"><p>{error}</p></div> : null}
            <label className="ea-form-field">
              <span>{messages.allowedRoles}</span>
              <input value={value} disabled={busy} onChange={(event) => setValue(event.target.value)} />
            </label>
          </div>
          <footer className="ea-drawer-footer">
            <button className="ea-button" type="button" disabled={busy} onClick={onClose}>{messages.cancel}</button>
            <button className="ea-button is-primary" type="submit" disabled={busy}>{busy ? messages.saving : messages.save}</button>
          </footer>
        </form>
      </section>
    </div>
  );
}

function DeleteExpertTeamDialog({ team, messages, busy, error, onClose, onConfirm }: {
  readonly team: EnterpriseExpertTeam;
  readonly messages: ExpertsMessages;
  readonly busy: boolean;
  readonly error: string;
  readonly onClose: () => void;
  readonly onConfirm: () => void;
}) {
  const titleId = useId();
  const dialogRef = useRef<HTMLElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  useDialogFocus(true, () => { if (!busy) onClose(); }, dialogRef, cancelRef);
  return (
    <div className="ea-overlay" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !busy) onClose(); }}>
      <section ref={dialogRef} className="ea-confirm-dialog" role="alertdialog" aria-modal="true" aria-labelledby={titleId}>
        <h2 id={titleId}>{messages.deleteTeamTitle}</h2>
        <p><strong>{team.name}</strong> · {team.teamId}</p>
        <p>{messages.deleteTeamHint}</p>
        {error.length > 0 ? <div className="ea-message is-error" role="alert"><p>{error}</p></div> : null}
        <div className="ea-drawer-footer">
          <button ref={cancelRef} className="ea-button" type="button" disabled={busy} onClick={onClose}>{messages.cancel}</button>
          <button className="ea-button is-danger" type="button" disabled={busy} onClick={onConfirm}>{busy ? messages.saving : messages.deleteTeam}</button>
        </div>
      </section>
    </div>
  );
}

function ExpertFeaturedShelvesDialog({ service, messages, busy, onClose, onCreate, onEdit, onDelete }: {
  readonly service: EnterpriseAdminExpertsService;
  readonly messages: ExpertsMessages;
  readonly busy: boolean;
  readonly onClose: () => void;
  readonly onCreate: () => void;
  readonly onEdit: (shelf: EnterpriseExpertShelf) => void;
  readonly onDelete: (shelf: EnterpriseExpertShelf) => void;
}) {
  const titleId = useId();
  const dialogRef = useRef<HTMLElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  useDialogFocus(true, onClose, dialogRef, closeRef);
  const [shelves, setShelves] = useState<readonly EnterpriseExpertShelf[] | null>(null);
  const [loadError, setLoadError] = useState<ExpertsMessageIssue | null>(null);
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    let current = true;
    setShelves(null);
    setLoadError(null);
    void service.listFeaturedShelves(controller.signal).then((next) => {
      if (current) setShelves(next);
    }).catch((reason: unknown) => {
      if (current && !controller.signal.aborted) setLoadError({ reason });
    });
    return () => { current = false; controller.abort(); };
  }, [revision, service]);
  return (
    <div className="ea-overlay ea-drawer-overlay" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !busy) onClose(); }}>
      <section ref={dialogRef} className="ea-drawer ea-experts-drawer-wide" role="dialog" aria-modal="true" aria-labelledby={titleId}>
        <header className="ea-drawer-header">
          <div>
            <h2 id={titleId}>{messages.manageFeaturedShelves}</h2>
          </div>
          <button ref={closeRef} className="ea-icon-button" type="button" aria-label={messages.close} disabled={busy} onClick={onClose}>×</button>
        </header>
        <div className="ea-drawer-body">
          <p className="ea-drawer-hint">{messages.shelfFormHint}</p>
          <div className="ea-page-actions">
            <button className="ea-button is-primary" type="button" disabled={busy} onClick={onCreate}>+ {messages.createFeaturedShelf}</button>
          </div>
          {loadError !== null ? (
            <div className="ea-message is-error" role="alert">
              <p>{messages.loadFailed} {issueMessage(loadError, messages)}</p>
              <button className="ea-text-button" type="button" onClick={() => setRevision((value) => value + 1)}>{messages.retry}</button>
            </div>
          ) : shelves === null ? (
            <p className="ea-panel-muted">{messages.loading}</p>
          ) : shelves.length === 0 ? (
            <p className="ea-panel-muted">{messages.emptyShelves}</p>
          ) : (
            <div className="ea-table-scroll">
              <table className="ea-table">
                <thead>
                  <tr>
                    <th>{messages.shelfTitle}</th>
                    <th>{messages.shelfCode}</th>
                    <th>{messages.shelfKind}</th>
                    <th className="ea-action-cell">{messages.actions}</th>
                  </tr>
                </thead>
                <tbody>
                  {shelves.map((shelf) => (
                    <tr key={shelf.shelfCode}>
                      <td><span className="ea-table-title">{shelf.title}</span></td>
                      <td>{shelf.shelfCode}</td>
                      <td>{shelf.kind === 'item' ? messages.shelfKindItem : messages.shelfKindCollection}</td>
                      <td className="ea-action-cell">
                        <button type="button" disabled={busy} onClick={() => onEdit(shelf)}>{messages.editTeam}</button>
                        <button type="button" className="is-danger" disabled={busy} onClick={() => onDelete(shelf)}>{messages.deleteTeam}</button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
        <footer className="ea-drawer-footer">
          <button className="ea-button" type="button" disabled={busy} onClick={onClose}>{messages.close}</button>
        </footer>
      </section>
    </div>
  );
}

interface ExpertShelfMemberFormValue {
  readonly itemKey: string;
  readonly installWithCollection: boolean;
}

function ExpertFeaturedShelfFormDialog({ shelf, expertOptions, expertOptionsError, messages, busy, error, onClose, onSubmit }: {
  readonly shelf: EnterpriseExpertShelf | null;
  readonly expertOptions: readonly EnterpriseExpert[] | null;
  readonly expertOptionsError: string;
  readonly messages: ExpertsMessages;
  readonly busy: boolean;
  readonly error: string;
  readonly onClose: () => void;
  readonly onSubmit: (command: EnterpriseExpertShelfUpsertCommand) => void;
}) {
  const titleId = useId();
  const dialogRef = useRef<HTMLElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const editing = shelf !== null;
  useDialogFocus(true, onClose, dialogRef, closeRef);
  const [shelfCode, setShelfCode] = useState(shelf?.shelfCode ?? '');
  const [kind, setKind] = useState<'item' | 'collection'>(shelf?.kind ?? 'collection');
  const [title, setTitle] = useState(shelf?.title ?? '');
  const [description, setDescription] = useState(shelf?.description ?? '');
  const [artworkUrl, setArtworkUrl] = useState(shelf?.artworkUrl ?? '');
  const [sortOrder, setSortOrder] = useState(shelf !== null ? String(shelf.sortOrder) : '');
  const [visibility, setVisibility] = useState(shelf?.visibility ?? 'organization');
  const [allowedRoleCodes, setAllowedRoleCodes] = useState(shelf?.allowedRoleCodes.join(', ') ?? '');
  const [members, setMembers] = useState<readonly ExpertShelfMemberFormValue[]>(
    shelf !== null && shelf.items.length > 0
      ? shelf.items.map((item) => ({ itemKey: item.itemKey, installWithCollection: item.installWithCollection }))
      : [{ itemKey: '', installWithCollection: true }],
  );
  const [formError, setFormError] = useState<string | null>(null);
  const submit = (event: FormEvent): void => {
    event.preventDefault();
    const code = shelfCode.trim();
    if (!editing) {
      if (code.length === 0) { setFormError(messages.requiredShelfCode); return; }
      if (!/^[a-z0-9][a-z0-9_-]{0,127}$/u.test(code)) { setFormError(messages.invalidShelfCode); return; }
    }
    if (title.trim().length === 0) { setFormError(messages.requiredShelfTitle); return; }
    if (members.length === 0 || members.some((member) => member.itemKey.length === 0)) { setFormError(messages.requiredShelfMember); return; }
    if (kind === 'item' && members.length !== 1) { setFormError(messages.itemShelfSingleMember); return; }
    onSubmit({
      shelfCode: code,
      kind,
      title: title.trim(),
      ...(description.trim().length > 0 ? { description: description.trim() } : {}),
      ...(artworkUrl.trim().length > 0 ? { artworkUrl: artworkUrl.trim() } : {}),
      ...(sortOrder.trim().length > 0 ? { sortOrder: Number(sortOrder.trim()) } : {}),
      visibility,
      allowedRoleCodes: parseListInput(allowedRoleCodes),
      members: members.map((member, index) => ({
        itemKey: member.itemKey,
        sortOrder: index,
        installWithCollection: member.installWithCollection,
      })),
    });
  };
  const combinedError = formError ?? error;
  return (
    <div className="ea-overlay ea-drawer-overlay" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !busy) onClose(); }}>
      <section ref={dialogRef} className="ea-drawer ea-experts-drawer-wide" role="dialog" aria-modal="true" aria-labelledby={titleId}>
        <header className="ea-drawer-header">
          <div>
            <h2 id={titleId}>{editing ? messages.editFeaturedShelf : messages.createFeaturedShelf}</h2>
          </div>
          <button ref={closeRef} className="ea-icon-button" type="button" aria-label={messages.close} disabled={busy} onClick={onClose}>×</button>
        </header>
        <form className="ea-drawer-form" onSubmit={submit} aria-busy={busy}>
          <div className="ea-drawer-body">
            <p className="ea-drawer-hint">{messages.shelfFormHint}</p>
            {combinedError.length > 0 ? <div className="ea-message is-error" role="alert"><p>{combinedError}</p></div> : null}
            {!editing ? (
              <label className="ea-form-field">
                <span>{messages.shelfCode}</span>
                <input value={shelfCode} disabled={busy} onChange={(event) => { setFormError(null); setShelfCode(event.target.value); }} />
                <small>{messages.shelfCodeHint}</small>
              </label>
            ) : null}
            <label className="ea-form-field">
              <span>{messages.shelfTitle}</span>
              <input value={title} disabled={busy} onChange={(event) => { setFormError(null); setTitle(event.target.value); }} />
            </label>
            <label className="ea-form-field">
              <span>{messages.shelfDescription}</span>
              <textarea value={description} rows={3} disabled={busy} onChange={(event) => setDescription(event.target.value)} />
            </label>
            <div className="ea-form-grid">
              <label className="ea-form-field">
                <span>{messages.shelfKind}</span>
                <select value={kind} disabled={busy} onChange={(event) => setKind(event.target.value as 'item' | 'collection')}>
                  <option value="collection">{messages.shelfKindCollection}</option>
                  <option value="item">{messages.shelfKindItem}</option>
                </select>
              </label>
              <label className="ea-form-field">
                <span>{messages.shelfSortOrder}</span>
                <input value={sortOrder} inputMode="numeric" disabled={busy} onChange={(event) => setSortOrder(event.target.value)} />
              </label>
            </div>
            <div className="ea-form-grid">
              <label className="ea-form-field">
                <span>{messages.visibilityField}</span>
                <select value={visibility} disabled={busy} onChange={(event) => setVisibility(event.target.value)}>
                  <option value="private">{messages.visibilityPrivate}</option>
                  <option value="tenant">{messages.visibilityTenant}</option>
                  <option value="organization">{messages.visibilityOrganization}</option>
                  <option value="public">{messages.visibilityPublic}</option>
                </select>
              </label>
              <label className="ea-form-field">
                <span>{messages.shelfArtworkUrl}</span>
                <input value={artworkUrl} disabled={busy} onChange={(event) => setArtworkUrl(event.target.value)} />
              </label>
            </div>
            <label className="ea-form-field">
              <span>{messages.allowedRoles}</span>
              <input value={allowedRoleCodes} disabled={busy} onChange={(event) => setAllowedRoleCodes(event.target.value)} />
            </label>
            <h3>{messages.shelfMembersTitle}</h3>
            {expertOptions === null ? (
              <p className="ea-panel-muted">{expertOptionsError.length > 0 ? expertOptionsError : messages.expertOptionsLoading}</p>
            ) : null}
            {members.map((member, index) => (
              <div className="ea-experts-member-row" key={index}>
                <label className="ea-form-field">
                  <span>{messages.shelfMemberKey}</span>
                  <select
                    value={member.itemKey}
                    disabled={busy || expertOptions === null}
                    onChange={(event) => {
                      setFormError(null);
                      setMembers((current) => current.map((entry, entryIndex) => (entryIndex === index ? { ...entry, itemKey: event.target.value } : entry)));
                    }}
                  >
                    <option value="">{''}</option>
                    {(expertOptions ?? []).map((expert) => (
                      <option key={expert.slug} value={expert.agentId}>{expert.name} · {expert.slug}</option>
                    ))}
                  </select>
                </label>
                <label className="ea-form-field">
                  <input
                    type="checkbox"
                    checked={member.installWithCollection}
                    disabled={busy}
                    onChange={(event) => setMembers((current) => current.map((entry, entryIndex) => (entryIndex === index ? { ...entry, installWithCollection: event.currentTarget.checked } : entry)))}
                  /> {messages.shelfInstallWithCollection}
                </label>
                {members.length > 1 ? (
                  <button className="ea-text-button ea-experts-member-remove" type="button" disabled={busy} onClick={() => setMembers((current) => current.filter((_, entryIndex) => entryIndex !== index))}>{messages.removeShelfMember}</button>
                ) : null}
              </div>
            ))}
            <button className="ea-button" type="button" disabled={busy} onClick={() => setMembers((current) => [...current, { itemKey: '', installWithCollection: true }])}>+ {messages.addShelfMember}</button>
          </div>
          <footer className="ea-drawer-footer">
            <button className="ea-button" type="button" disabled={busy} onClick={onClose}>{messages.cancel}</button>
            <button className="ea-button is-primary" type="submit" disabled={busy}>{busy ? messages.saving : messages.save}</button>
          </footer>
        </form>
      </section>
    </div>
  );
}

function DeleteExpertShelfDialog({ shelf, messages, busy, error, onClose, onConfirm }: {
  readonly shelf: EnterpriseExpertShelf;
  readonly messages: ExpertsMessages;
  readonly busy: boolean;
  readonly error: string;
  readonly onClose: () => void;
  readonly onConfirm: () => void;
}) {
  const titleId = useId();
  const dialogRef = useRef<HTMLElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  useDialogFocus(true, () => { if (!busy) onClose(); }, dialogRef, cancelRef);
  return (
    <div className="ea-overlay" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !busy) onClose(); }}>
      <section ref={dialogRef} className="ea-confirm-dialog" role="alertdialog" aria-modal="true" aria-labelledby={titleId}>
        <h2 id={titleId}>{messages.deleteFeaturedShelfTitle}</h2>
        <p><strong>{shelf.title}</strong> · {shelf.shelfCode}</p>
        <p>{messages.deleteFeaturedShelfHint}</p>
        {error.length > 0 ? <div className="ea-message is-error" role="alert"><p>{error}</p></div> : null}
        <div className="ea-drawer-footer">
          <button ref={cancelRef} className="ea-button" type="button" disabled={busy} onClick={onClose}>{messages.cancel}</button>
          <button className="ea-button is-danger" type="button" disabled={busy} onClick={onConfirm}>{busy ? messages.saving : messages.deleteTeam}</button>
        </div>
      </section>
    </div>
  );
}
