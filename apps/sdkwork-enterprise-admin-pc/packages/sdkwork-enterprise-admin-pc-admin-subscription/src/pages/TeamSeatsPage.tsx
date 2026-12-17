import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { TeamSeatAssignment, TeamSubscriptionOverview } from '@sdkwork/membership-app-sdk';
import type { OrganizationMember, OrganizationPort } from '@sdkwork/enterprise-admin-pc-core';
import { teamSubscriptionMessagesFor, type TeamSubscriptionLocale, type TeamSubscriptionMessages } from '../i18n/index.ts';
import type { EnterpriseAdminTeamSubscriptionService } from '../services/teamSubscriptionService.ts';
import { TeamPurchaseDialog } from '../components/TeamPurchaseDialog.tsx';
import { TeamSubscriptionSummary, formatCopy, formatDate } from '../components/TeamSubscriptionSummary.tsx';

const SEAT_PAGE_SIZE = 100;
const SEAT_MAX_PAGES = 20;
const ROSTER_PAGE_SIZE = 200;
const ROSTER_MAX_PAGES = 10;

export interface TeamSeatsPageProps {
  readonly service: EnterpriseAdminTeamSubscriptionService;
  readonly organizationPort: OrganizationPort;
  readonly locale: TeamSubscriptionLocale;
}

/**
 * Token Plan enterprise seat management. The enterprise organization is the
 * subscription subject and its active members can hold seats; everything is
 * resolved from the authenticated principal by the owning membership service.
 */
export function TeamSeatsPage({ service, organizationPort, locale }: TeamSeatsPageProps) {
  const messages = teamSubscriptionMessagesFor(locale);
  const [overview, setOverview] = useState<TeamSubscriptionOverview | null>(null);
  const [seats, setSeats] = useState<readonly TeamSeatAssignment[]>([]);
  const [members, setMembers] = useState<readonly OrganizationMember[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [revision, setRevision] = useState(0);
  const [notice, setNotice] = useState('');
  const [actionError, setActionError] = useState('');
  const [busy, setBusy] = useState(false);
  const [purchaseOpen, setPurchaseOpen] = useState(false);
  const [assignOpen, setAssignOpen] = useState(false);
  const [releaseTarget, setReleaseTarget] = useState<TeamSeatAssignment | null>(null);
  const [seatPolicy, setSeatPolicy] = useState<'strict' | 'flex_overflow'>('strict');
  const [autoAssign, setAutoAssign] = useState(false);
  const request = useRef(0);

  useEffect(() => {
    const id = ++request.current;
    setLoading(true);
    setError(false);
    void Promise.all([
      service.getSubscription(),
      loadAllSeats(service),
      // The roster only resolves member names and target choices; a directory
      // read failure must not hide the subscription and its seat ledger.
      loadRoster(organizationPort).catch(() => []),
    ]).then(([nextOverview, nextSeats, nextMembers]) => {
      if (id !== request.current) return;
      setOverview(nextOverview);
      setSeats(nextSeats);
      setMembers(nextMembers);
      setSeatPolicy(nextOverview.seatPolicy);
      setAutoAssign(nextOverview.autoAssignSeat);
    }).catch(() => {
      if (id === request.current) setError(true);
    }).finally(() => {
      if (id === request.current) setLoading(false);
    });
  }, [organizationPort, revision, service]);

  const refresh = useCallback((): void => {
    setRevision((value) => value + 1);
  }, []);

  const memberById = useMemo(() => new Map(members.map((member) => [member.id, member])), [members]);
  const assignedUserIds = useMemo(() => new Set(seats.map((seat) => seat.userId)), [seats]);
  const hasSubscription = overview?.hasSubscription === true;
  const available = overview?.seatsAvailable ?? 0;

  const run = useCallback((action: () => Promise<void>): void => {
    setBusy(true);
    setNotice('');
    setActionError('');
    void action().catch(() => {
      setActionError(messages.operationFailed);
    }).finally(() => {
      setBusy(false);
    });
  }, [messages]);

  const reconcile = (): void => {
    run(async () => {
      await service.reconcileSeats();
      setNotice(messages.reconcileSuccess);
      refresh();
    });
  };

  const allocate = (): void => {
    run(async () => {
      const granted = await service.allocateSeats();
      setNotice(granted.length === 0 ? messages.allocateNone : messages.allocateSuccess);
      refresh();
    });
  };

  const savePolicy = (): void => {
    run(async () => {
      const updated = await service.updateSeatPolicy({ seatPolicy, autoAssignSeat: autoAssign });
      setOverview(updated);
      setNotice(messages.policySaved);
    });
  };

  const assign = (userId: string): void => {
    setAssignOpen(false);
    run(async () => {
      await service.assignSeat(userId);
      setNotice(messages.assignSuccess);
      refresh();
    });
  };

  const release = (): void => {
    const target = releaseTarget;
    setReleaseTarget(null);
    if (target === null) return;
    run(async () => {
      await service.revokeSeat(target.userId);
      setNotice(messages.releaseSuccess);
      refresh();
    });
  };

  return (
    <div className="ea-page-stack ea-seats-page ea-fill-page">
      <header className="ea-seats-page-header">
        <div>
          <h2>{messages.titleSeats}</h2>
          <p>{messages.descriptionSeats}</p>
        </div>
        <span className="ea-toolbar-spacer" />
        {hasSubscription ? (
          <>
            <button className="ea-button" type="button" disabled={busy} onClick={reconcile}>{messages.reconcile}</button>
            <button className="ea-button" type="button" disabled={busy || available <= 0} onClick={allocate}>{messages.allocate}</button>
            <button className="ea-button" type="button" disabled={busy} onClick={() => setPurchaseOpen(true)}>{messages.buyMoreSeats}</button>
            <button
              className="ea-button is-primary"
              type="button"
              disabled={busy || available <= 0}
              title={available <= 0 ? messages.seatsExhausted : undefined}
              onClick={() => setAssignOpen(true)}
            >
              {messages.assignSeat}
            </button>
          </>
        ) : null}
      </header>

      {notice ? <div className="ea-message" role="status">{notice}</div> : null}
      {actionError ? (
        <div className="ea-message is-error" role="alert">
          <strong>{actionError}</strong>
          <button className="ea-text-button" type="button" onClick={() => setActionError('')}>{messages.close}</button>
        </div>
      ) : null}

      {loading && overview === null ? (
        <div className="ea-table-state" role="status"><span className="ea-spinner" /><p>{messages.loading}</p></div>
      ) : null}

      {error && overview === null ? (
        <div className="ea-message is-error" role="alert">
          <strong>{messages.loadFailed}</strong>
          <button className="ea-button" type="button" onClick={refresh}>{messages.retry}</button>
        </div>
      ) : null}

      {error && overview !== null ? (
        <div className="ea-message is-error" role="alert">
          <strong>{messages.loadFailed}</strong>
          <button className="ea-button" type="button" onClick={refresh}>{messages.retry}</button>
        </div>
      ) : null}

      {!loading && !error && overview !== null && !overview.hasSubscription ? (
        <section className="ea-seat-empty-card">
          <h3>{messages.noSubscriptionTitle}</h3>
          <p>{messages.noSubscriptionHint}</p>
          <button className="ea-button is-primary" type="button" onClick={() => setPurchaseOpen(true)}>{messages.subscribeNow}</button>
        </section>
      ) : null}

      {overview !== null && overview.hasSubscription ? (
        <>
          <TeamSubscriptionSummary overview={overview} messages={messages} locale={locale} />
          {overview.seatsUsed > overview.seatsPurchased ? (
            <div className="ea-message is-warning" role="note">{messages.overflowWarning}</div>
          ) : null}
          <section className="ea-panel" aria-label={messages.seatPolicy}>
            <div className="ea-panel-heading">
              <div>
                <h3>{messages.seatPolicy}</h3>
                <p>{messages.policyHint}</p>
              </div>
            </div>
            <div className="ea-seat-policy-row">
              <label className="ea-form-field">
                <span>{messages.seatPolicy}</span>
                <select
                  value={seatPolicy}
                  disabled={busy}
                  onChange={(event) => setSeatPolicy(event.target.value === 'flex_overflow' ? 'flex_overflow' : 'strict')}
                >
                  <option value="strict">{messages.policyStrict}</option>
                  <option value="flex_overflow">{messages.policyFlex}</option>
                </select>
              </label>
              <label className="ea-check-field">
                <input type="checkbox" checked={autoAssign} disabled={busy} onChange={(event) => setAutoAssign(event.target.checked)} />
                <span>{messages.autoAssignSeat}</span>
              </label>
              <button className="ea-button" type="button" disabled={busy} onClick={savePolicy}>{messages.updatePolicy}</button>
            </div>
          </section>
          <section className="ea-panel ea-table-panel" aria-label={messages.seatListTitle}>
            <div className="ea-table-toolbar">
              <div>
                <h3>{messages.seatListTitle}</h3>
                <p className="ea-muted">{messages.seatListHint}</p>
              </div>
              <span className="ea-panel-count">{formatCopy(messages.total, { total: overview.seatsUsed })}</span>
            </div>
            {seats.length === 0 ? (
              <div className="ea-table-state"><strong>{messages.noSeats}</strong><p>{messages.noSeatsHint}</p></div>
            ) : (
              <div className="ea-table-scroll">
                <table className="ea-table ea-team-seats-table" aria-label={messages.seatListTitle}>
                  <thead>
                    <tr>
                      <th scope="col">{messages.seatNo}</th>
                      <th scope="col">{messages.member}</th>
                      <th scope="col">{messages.assignedAt}</th>
                      <th scope="col">{messages.actions}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {seats.map((seat) => {
                      const member = memberById.get(seat.userId);
                      return (
                        <tr key={seat.userId}>
                          <td>{formatCopy(messages.seatUsed, { no: seat.seatNo })}</td>
                          <td>
                            <strong>{member?.name ?? formatCopy(messages.memberFallback, { id: seat.userId })}</strong>
                            {member?.username ? <div className="ea-muted">{member.username}</div> : null}
                          </td>
                          <td>{formatDate(seat.assignedAt, locale)}</td>
                          <td>
                            <button
                              className="ea-text-button"
                              type="button"
                              disabled={busy}
                              onClick={() => setReleaseTarget(seat)}
                            >
                              {messages.release}
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      ) : null}

      {purchaseOpen && overview !== null ? (
        <TeamPurchaseDialog
          service={service}
          messages={messages}
          mode={overview.hasSubscription ? 'add_seats' : 'purchase'}
          currentSeats={overview.hasSubscription ? overview.seatsPurchased : undefined}
          onClose={() => setPurchaseOpen(false)}
          onCompleted={refresh}
        />
      ) : null}

      {assignOpen ? (
        <SeatMemberPickerDialog
          organizationPort={organizationPort}
          messages={messages}
          locale={locale}
          excludedUserIds={assignedUserIds}
          onClose={() => setAssignOpen(false)}
          onPick={assign}
        />
      ) : null}

      {releaseTarget !== null ? (
        <div className="ea-overlay ea-drawer-overlay" role="presentation">
          <section className="ea-drawer ea-subscribe-dialog" role="alertdialog" aria-modal="true" aria-labelledby="ea-team-release-title">
            <header className="ea-drawer-header">
              <div><h2 id="ea-team-release-title">{messages.releaseTitle}</h2></div>
              <button className="ea-icon-button" type="button" aria-label={messages.close} onClick={() => setReleaseTarget(null)}>×</button>
            </header>
            <div className="ea-drawer-body ea-subscribe-body">
              <p>{messages.releaseHint}</p>
              <p><strong>{memberById.get(releaseTarget.userId)?.name ?? releaseTarget.userId}</strong></p>
            </div>
            <footer className="ea-drawer-footer">
              <button className="ea-button" type="button" onClick={() => setReleaseTarget(null)}>{messages.cancel}</button>
              <button className="ea-button is-primary" type="button" disabled={busy} onClick={release}>{messages.confirm}</button>
            </footer>
          </section>
        </div>
      ) : null}
    </div>
  );
}

async function loadAllSeats(service: EnterpriseAdminTeamSubscriptionService): Promise<readonly TeamSeatAssignment[]> {
  const collected: TeamSeatAssignment[] = [];
  let total = 0;
  for (let page = 1; page <= SEAT_MAX_PAGES; page += 1) {
    const result = await service.listSeats(page, SEAT_PAGE_SIZE);
    collected.push(...result.items);
    total = result.total;
    if (result.items.length === 0 || collected.length >= total) break;
  }
  return collected;
}

async function loadRoster(port: OrganizationPort): Promise<readonly OrganizationMember[]> {
  const collected: OrganizationMember[] = [];
  for (let page = 1; page <= ROSTER_MAX_PAGES; page += 1) {
    const result = await port.listMembers({
      departmentId: null,
      includeDescendants: false,
      keyword: '',
      status: 'active',
      page,
      pageSize: ROSTER_PAGE_SIZE,
    });
    collected.push(...result.items);
    if (result.items.length === 0 || collected.length >= result.total) break;
  }
  return collected;
}

interface SeatMemberPickerDialogProps {
  readonly organizationPort: OrganizationPort;
  readonly messages: TeamSubscriptionMessages;
  readonly locale: TeamSubscriptionLocale;
  readonly excludedUserIds: ReadonlySet<string>;
  readonly onClose: () => void;
  readonly onPick: (userId: string) => void;
}

function SeatMemberPickerDialog({
  organizationPort,
  messages,
  excludedUserIds,
  onClose,
  onPick,
}: SeatMemberPickerDialogProps) {
  const [keyword, setKeyword] = useState('');
  const [members, setMembers] = useState<readonly OrganizationMember[]>([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [revision, setRevision] = useState(0);
  const search = keyword.trim();

  useEffect(() => {
    const handle = window.setTimeout(() => {
      let active = true;
      setLoading(true);
      setFailed(false);
      void organizationPort.listMembers({
        departmentId: null,
        includeDescendants: false,
        keyword: search,
        status: 'active',
        page: 1,
        pageSize: 100,
      }).then((result) => {
        if (active) setMembers(result.items.filter((member) => !excludedUserIds.has(member.id)));
      }).catch(() => {
        if (active) {
          setMembers([]);
          setFailed(true);
        }
      }).finally(() => {
        if (active) setLoading(false);
      });
    }, 250);
    return () => {
      window.clearTimeout(handle);
    };
  }, [excludedUserIds, organizationPort, revision, search]);

  return (
    <div className="ea-overlay ea-drawer-overlay" role="presentation">
      <section className="ea-drawer ea-subscribe-dialog" role="dialog" aria-modal="true" aria-labelledby="ea-team-assign-title">
        <header className="ea-drawer-header">
          <div><h2 id="ea-team-assign-title">{messages.assignTitle}</h2></div>
          <button className="ea-icon-button" type="button" aria-label={messages.close} onClick={onClose}>×</button>
        </header>
        <div className="ea-drawer-body ea-subscribe-body">
          <p className="ea-drawer-hint">{messages.assignHint}</p>
          <label className="ea-form-field">
            <span>{messages.searchMembers}</span>
            <input value={keyword} onChange={(event) => setKeyword(event.target.value)} placeholder={messages.searchMembers} />
          </label>
          {loading ? (
            <div className="ea-table-state" role="status"><span className="ea-spinner" /><p>{messages.loading}</p></div>
          ) : failed ? (
            <div className="ea-table-state" role="alert">
              <strong>{messages.loadFailed}</strong>
              <button className="ea-button" type="button" onClick={() => setRevision((value) => value + 1)}>{messages.retry}</button>
            </div>
          ) : members.length === 0 ? (
            <div className="ea-table-state"><strong>{messages.noMembers}</strong></div>
          ) : (
            <ul className="ea-team-member-list">
              {members.map((member) => (
                <li key={member.id}>
                  <div>
                    <strong>{member.name}</strong>
                    <small>{[member.username, member.email].filter((value) => value.trim().length > 0).join(' · ')}</small>
                  </div>
                  <button className="ea-button" type="button" onClick={() => onPick(member.id)}>{messages.assignSeat}</button>
                </li>
              ))}
            </ul>
          )}
        </div>
        <footer className="ea-drawer-footer">
          <button className="ea-button" type="button" onClick={onClose}>{messages.close}</button>
        </footer>
      </section>
    </div>
  );
}
