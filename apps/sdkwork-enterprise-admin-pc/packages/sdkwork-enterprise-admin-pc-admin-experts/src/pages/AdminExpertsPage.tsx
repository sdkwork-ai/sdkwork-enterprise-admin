import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from 'react';
import {
  EnterpriseAdminExpertsServiceError,
  type EnterpriseAdminExpertsListQuery,
  type EnterpriseAdminExpertsPage,
  type EnterpriseAdminExpertsService,
  type EnterpriseExpert,
  type EnterpriseExpertDivision,
  type EnterpriseExpertTeam,
  type EnterpriseExpertTeamMember,
} from '../services/enterpriseAdminExpertsService.ts';
import { messagesFor, type ExpertsLocale, type ExpertsMessages } from '../i18n/manifest.ts';

const PAGE_SIZE = 8;

export interface AdminExpertsPageProps {
  readonly service: EnterpriseAdminExpertsService;
  readonly locale: ExpertsLocale;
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

export function AdminExpertsPage({ service, locale }: AdminExpertsPageProps) {
  const messages = messagesFor(locale);
  const formatNumber = useCallback((value: number): string => new Intl.NumberFormat(locale).format(value), [locale]);
  const [keyword, setKeyword] = useState('');
  const [debouncedKeyword, setDebouncedKeyword] = useState('');
  const [divisionCode, setDivisionCode] = useState('');
  const [page, setPage] = useState(1);
  const [result, setResult] = useState<EnterpriseAdminExpertsPage | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<ExpertsMessageIssue | null>(null);
  const [revision, setRevision] = useState(0);
  const [catalogRevision, setCatalogRevision] = useState(0);
  const [catalogLoading, setCatalogLoading] = useState(true);
  const [divisions, setDivisions] = useState<readonly EnterpriseExpertDivision[]>([]);
  const [teams, setTeams] = useState<readonly EnterpriseExpertTeam[]>([]);
  const [catalogError, setCatalogError] = useState<ExpertsMessageIssue | null>(null);
  const [detailExpert, setDetailExpert] = useState<EnterpriseExpert | null>(null);
  const requestRevision = useRef(0);
  const errorMessage = issueMessage(error, messages);
  const catalogErrorMessage = issueMessage(catalogError, messages);
  const experts = result?.items ?? [];
  const totalPages = Math.max(1, Math.ceil((result?.total ?? 0) / (result?.pageSize ?? PAGE_SIZE)));
  const sortedDivisions = useMemo(
    () => [...divisions].sort((left, right) => left.sortOrder - right.sortOrder),
    [divisions],
  );
  const refresh = useCallback((): void => setRevision((value) => value + 1), []);
  const retryCatalog = useCallback((): void => setCatalogRevision((value) => value + 1), []);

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
    void Promise.all([
      service.listDivisions(controller.signal),
      service.listTeams(locale, controller.signal),
    ]).then(([nextDivisions, nextTeams]) => {
      if (!current) return;
      setDivisions(nextDivisions);
      setTeams(nextTeams);
    }).catch((reason: unknown) => {
      if (current && !controller.signal.aborted) setCatalogError({ reason });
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
      pageSize: PAGE_SIZE,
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
  }, [debouncedKeyword, divisionCode, page, revision, service]);

  const metrics = [
    { label: messages.totalExperts, value: result?.total ?? 0 },
    { label: messages.divisions, value: divisions.length },
    { label: messages.teams, value: teams.length },
    { label: messages.featuredOnPage, value: experts.filter((expert) => expert.badgeCode !== null).length },
  ];
  const filtersActive = debouncedKeyword.length > 0 || divisionCode.length > 0;

  return (
    <div className="ea-page-stack">
      <section className="ea-page-intro ea-page-intro-row">
        <div>
          <p className="ea-eyebrow">{messages.eyebrow}</p>
          <h2>{messages.title}</h2>
          <p>{messages.description}</p>
        </div>
      </section>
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
      <section className="ea-metric-grid ea-metric-grid-four" aria-label={messages.title}>
        {metrics.map((metric) => (
          <article className="ea-metric-card" key={metric.label}>
            <span>{metric.label}</span>
            <strong>{formatNumber(metric.value)}</strong>
            <small>{messages.currentPageHint}</small>
          </article>
        ))}
      </section>
      <section className="ea-panel ea-table-panel">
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
                      title={messages.loadFailed}
                      action={<button className="ea-button" type="button" onClick={refresh}>{messages.retry}</button>}
                    />
                  </td>
                </tr>
              ) : experts.length > 0 ? experts.map((expert) => (
                <tr key={expert.slug}>
                  <td>
                    <button className="ea-text-button" type="button" onClick={() => setDetailExpert(expert)}>
                      <strong>{expert.emoji ? `${expert.emoji} ${expert.name}` : expert.name}</strong>
                    </button>
                    <small>{expert.slug} · {expert.agentId}</small>
                  </td>
                  <td>{expertDivisionLabel(expert.divisionCode, divisions, messages)}</td>
                  <td>{expert.tags.length > 0 ? expert.tags.join(', ') : messages.notProvided}</td>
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
                    <button type="button" onClick={() => setDetailExpert(expert)}>{messages.open}</button>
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
          pageSize={result?.pageSize ?? PAGE_SIZE}
          total={result?.total ?? 0}
          totalPages={totalPages}
          loading={loading}
          messages={messages}
          locale={locale}
          onPage={setPage}
        />
      </section>
      {detailExpert ? (
        <ExpertDetailDrawer
          expert={detailExpert}
          divisions={divisions}
          teams={teams}
          teamsLoading={catalogLoading}
          teamsError={catalogErrorMessage !== ''}
          messages={messages}
          locale={locale}
          onClose={() => setDetailExpert(null)}
          onRetryTeams={retryCatalog}
        />
      ) : null}
    </div>
  );
}

function TableState({ title, description, loading = false, action }: {
  readonly title: string;
  readonly description?: string;
  readonly loading?: boolean;
  readonly action?: ReactNode;
}) {
  return (
    <div className="ea-table-state">
      {loading ? <span className="ea-loading-dot" /> : null}
      <strong>{title}</strong>
      {description ? <p>{description}</p> : null}
      {action}
    </div>
  );
}

function Pagination({ page, pageSize, total, totalPages, loading, messages, locale, onPage }: {
  readonly page: number;
  readonly pageSize: number;
  readonly total: number;
  readonly totalPages: number;
  readonly loading: boolean;
  readonly messages: ExpertsMessages;
  readonly locale: ExpertsLocale;
  readonly onPage: (page: number) => void;
}) {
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
        <small>· {formatNumber(pageSize)}</small>
      </span>
      <div className="ea-pagination-controls">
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
      </div>
    </div>
  );
}

function ExpertDetailDrawer({ expert, divisions, teams, teamsLoading, teamsError, messages, locale, onClose, onRetryTeams }: {
  readonly expert: EnterpriseExpert;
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
  const memberships = teams
    .map((team) => ({ team, member: team.members.find((member) => member.expertSlug === expert.slug) }))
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
            <p className="ea-eyebrow">{messages.detailTitle}</p>
            <h2 id={titleId}>{expert.emoji ? `${expert.emoji} ${expert.name}` : expert.name}</h2>
            <p>{expert.slug} · {messages.agentId}: {expert.agentId}</p>
          </div>
          <button ref={closeRef} className="ea-icon-button" type="button" aria-label={messages.close} onClick={onClose}>×</button>
        </header>
        <div className="ea-drawer-body">
          <dl className="ea-detail-list">
            <div><dt>{messages.descriptionLabel}</dt><dd>{expert.description || messages.notProvided}</dd></div>
            <div><dt>{messages.division}</dt><dd>{expertDivisionLabel(expert.divisionCode, divisions, messages)}</dd></div>
            <div><dt>{messages.tags}</dt><dd>{expert.tags.length > 0 ? expert.tags.join(', ') : messages.notProvided}</dd></div>
            <div>
              <dt>{messages.badge}</dt>
              <dd>{expert.badgeCode === null ? messages.notProvided : expertBadgeLabel(expert.badgeCode, messages)}</dd>
            </div>
            <div><dt>{messages.usageCount}</dt><dd>{new Intl.NumberFormat(locale).format(expert.usageCount)}</dd></div>
            <div><dt>{messages.sortOrder}</dt><dd>{new Intl.NumberFormat(locale).format(expert.sortOrder)}</dd></div>
            <div>
              <dt>{messages.publishedAt}</dt>
              <dd>
                {expert.publishedAt === null
                  ? messages.notProvided
                  : <time dateTime={expert.publishedAt}>{formatDate(expert.publishedAt, locale)}</time>}
              </dd>
            </div>
            <div><dt>{messages.slug}</dt><dd>{expert.slug}</dd></div>
          </dl>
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
