import { useEffect, useState, type ReactNode } from 'react';
import type { TeamSeatAssignment, TeamSeatDetail } from '@sdkwork/membership-app-sdk';
import type { TeamSubscriptionMessages } from '../i18n/index.ts';
import {
  isTeamSeatPermissionError,
  type EnterpriseAdminTeamSubscriptionService,
} from '../services/teamSubscriptionService.ts';
import { formatCopy, formatDate } from './TeamSubscriptionSummary.tsx';
import { AccessibleDialog } from './AccessibleDialog.tsx';
import { scopedSeatIdentityFields, scopedSeatIdentityName } from '../seatIdentity.ts';
import {
  assignmentStateLabel,
  changeOutcomeLabel,
  claimStateLabel,
  firstSourceLabel,
  seatSourceLabel,
  seatStateLabel,
} from '../seatLabels.ts';

export interface SeatDetailDrawerProps {
  readonly seat: TeamSeatAssignment;
  readonly rosterName?: string | undefined;
  readonly service: EnterpriseAdminTeamSubscriptionService;
  readonly messages: TeamSubscriptionMessages;
  readonly locale: string;
  readonly renderSeatConsumption?: (seat: TeamSeatAssignment, displayName: string) => ReactNode;
  readonly onClose: () => void;
}

/**
 * Member seat detail inside the caller's management scope: immutable first
 * acquisition source, current support, assignment history, source claims and
 * the per-seat change log. No out-of-scope identity or directory data is read.
 */
export function SeatDetailDrawer({
  seat,
  rosterName,
  service,
  messages,
  locale,
  renderSeatConsumption,
  onClose,
}: SeatDetailDrawerProps) {
  const [detail, setDetail] = useState<TeamSeatDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState<'load' | 'forbidden' | null>(null);
  const [revision, setRevision] = useState(0);
  const titleId = 'ea-team-seat-detail-title';
  const identityName = scopedSeatIdentityName(seat, rosterName, messages, seat.userId);
  const identityFields = scopedSeatIdentityFields(seat, messages);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setFailed(null);
    void service.getSeatDetail(seat.userId).then((next) => {
      if (active) setDetail(next);
    }).catch((reason: unknown) => {
      if (!active) return;
      setDetail(null);
      setFailed(isTeamSeatPermissionError(reason) ? 'forbidden' : 'load');
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, [revision, seat.userId, service]);

  return (
    <AccessibleDialog
      className="ea-drawer ea-subscribe-dialog"
      overlayClassName="ea-drawer-overlay"
      labelledBy={titleId}
      onClose={onClose}
    >
      <header className="ea-drawer-header">
        <div><h2 id={titleId}>{messages.detailTitle}</h2></div>
        <button className="ea-icon-button" type="button" aria-label={messages.close} onClick={onClose}>×</button>
      </header>
      <div className="ea-drawer-body ea-subscribe-body">
        <p className="ea-drawer-hint">{messages.detailHint}</p>
        <section aria-label={messages.member}>
          <h3>{identityName}</h3>
          {identityFields.length > 0 ? (
            <dl className="ea-definition-list">
              {identityFields.map((field) => (
                <div key={field.key}>
                  <dt>{field.label}</dt>
                  <dd>{field.value}</dd>
                </div>
              ))}
            </dl>
          ) : null}
          <p className="ea-muted">{messages.seatIdentityHint}</p>
        </section>

        {renderSeatConsumption === undefined || typeof seat.assignmentId !== 'string' || seat.assignmentId.trim().length === 0 ? null : (
          <section className="ea-seat-detail-consumption" aria-label={messages.seatUsageDetails}>
            {renderSeatConsumption(seat, identityName)}
          </section>
        )}

        {loading && detail === null ? (
          <div className="ea-table-state" role="status"><span className="ea-spinner" /><p>{messages.detailLoading}</p></div>
        ) : null}

        {failed !== null && detail === null ? (
          <div className="ea-message is-error" role="alert">
            <strong>{failed === 'forbidden' ? messages.detailForbidden : messages.detailLoadFailed}</strong>
            <button className="ea-button" type="button" onClick={() => { setRevision((value) => value + 1) }}>{messages.retry}</button>
          </div>
        ) : null}

        {detail !== null ? (
          <>
            <dl className="ea-definition-list">
              <div><dt>{messages.firstSource}</dt><dd>{firstSourceLabel(detail.firstSource, messages)}</dd></div>
              <div><dt>{messages.primarySource}</dt><dd>{seatSourceLabel(detail.primarySource, messages)}</dd></div>
              <div>
                <dt>{messages.supportingSources}</dt>
                <dd>
                  {detail.supportingSources.length === 0
                    ? messages.sourceNone
                    : `${detail.supportingSources.map((source) => seatSourceLabel(source, messages)).join(', ')} (${formatCopy(messages.sourceCount, { count: detail.supportingCount })})`}
                </dd>
              </div>
              <div>
                <dt>{messages.detailStateColumn}</dt>
                <dd>{detail.state === null ? messages.detailUnsupportedValue : seatStateLabel(detail.state, messages)}</dd>
              </div>
            </dl>

            <section aria-label={messages.detailCurrentAssignment}>
              <h3>{messages.detailCurrentAssignment}</h3>
              {detail.currentAssignment === null ? (
                <p className="ea-muted">{messages.detailUnsupportedValue}</p>
              ) : (
                <dl className="ea-definition-list">
                  <div><dt>{messages.detailSeatColumn}</dt><dd>{formatCopy(messages.seatUsed, { no: detail.currentAssignment.seatNo })}</dd></div>
                  <div><dt>{messages.detailStateColumn}</dt><dd>{seatStateLabel(detail.currentAssignment.state, messages)}</dd></div>
                  <div><dt>{messages.detailFirstSourceColumn}</dt><dd>{firstSourceLabel(detail.currentAssignment.firstSource, messages)}</dd></div>
                  <div><dt>{messages.detailAssignedAtColumn}</dt><dd>{formatDate(detail.currentAssignment.assignedAt, locale)}</dd></div>
                </dl>
              )}
            </section>

            <section aria-label={messages.detailAssignments}>
              <h3>{messages.detailAssignments}</h3>
              {detail.assignments.length === 0 ? (
                <p className="ea-muted">{messages.detailNoAssignments}</p>
              ) : (
                <div className="ea-table-scroll">
                  <table className="ea-table ea-seat-detail-assignments-table" aria-label={messages.detailAssignments}>
                    <thead>
                      <tr>
                        <th scope="col">{messages.detailSeatColumn}</th>
                        <th scope="col">{messages.detailStateColumn}</th>
                        <th scope="col">{messages.detailFirstSourceColumn}</th>
                        <th scope="col">{messages.detailAssignedAtColumn}</th>
                        <th scope="col">{messages.detailAssignedByColumn}</th>
                        <th scope="col">{messages.detailRevokedAtColumn}</th>
                        <th scope="col">{messages.detailRevokedReasonColumn}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {detail.assignments.map((entry) => (
                        <tr key={entry.assignmentId}>
                          <td>{formatCopy(messages.seatUsed, { no: entry.seatNo })}</td>
                          <td>{assignmentStateLabel(entry.state, messages)}</td>
                          <td>{firstSourceLabel(entry.firstSource, messages)}</td>
                          <td>{formatDate(entry.assignedAt, locale)}</td>
                          <td>{entry.assignedByUserId ?? messages.detailNoActor}</td>
                          <td>{entry.revokedAt === null ? messages.detailUnsupportedValue : formatDate(entry.revokedAt, locale)}</td>
                          <td>{entry.revokedReason ?? messages.detailUnsupportedValue}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>

            <section aria-label={messages.detailSourceClaims}>
              <h3>{messages.detailSourceClaims}</h3>
              {detail.sourceClaims.length === 0 ? (
                <p className="ea-muted">{messages.detailNoSourceClaims}</p>
              ) : (
                <div className="ea-table-scroll">
                  <table className="ea-table ea-seat-detail-source-claims-table" aria-label={messages.detailSourceClaims}>
                    <thead>
                      <tr>
                        <th scope="col">{messages.detailClaimSourceColumn}</th>
                        <th scope="col">{messages.detailStateColumn}</th>
                        <th scope="col">{messages.detailClaimPolicyColumn}</th>
                        <th scope="col">{messages.detailClaimDepartmentColumn}</th>
                        <th scope="col">{messages.detailClaimCreatedAtColumn}</th>
                        <th scope="col">{messages.detailClaimClosedAtColumn}</th>
                        <th scope="col">{messages.detailClaimCloseReasonColumn}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {detail.sourceClaims.map((claim) => (
                        <tr key={claim.claimId}>
                          <td>{seatSourceLabel(claim.sourceType, messages)}</td>
                          <td>{claimStateLabel(claim.state, messages)}</td>
                          <td>{claim.policyId ?? messages.detailUnsupportedValue}</td>
                          <td>{claim.departmentId ?? messages.detailUnsupportedValue}</td>
                          <td>{formatDate(claim.createdAt, locale)}</td>
                          <td>{claim.closedAt === null ? messages.detailUnsupportedValue : formatDate(claim.closedAt, locale)}</td>
                          <td>{claim.closeReason ?? messages.detailUnsupportedValue}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>

            <section aria-label={messages.detailChangeLog}>
              <h3>{messages.detailChangeLog}</h3>
              {detail.changeLog.length === 0 ? (
                <p className="ea-muted">{messages.detailNoChangeLog}</p>
              ) : (
                <div className="ea-table-scroll">
                  <table className="ea-table ea-seat-detail-change-log-table" aria-label={messages.detailChangeLog}>
                    <thead>
                      <tr>
                        <th scope="col">{messages.detailTimeColumn}</th>
                        <th scope="col">{messages.detailActionColumn}</th>
                        <th scope="col">{messages.detailOutcomeColumn}</th>
                        <th scope="col">{messages.detailReasonColumn}</th>
                        <th scope="col">{messages.detailActorColumn}</th>
                        <th scope="col">{messages.detailRequestColumn}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {detail.changeLog.map((entry) => (
                        <tr key={entry.id}>
                          <td>{formatDate(entry.createdAt, locale)}</td>
                          <td>{entry.action}</td>
                          <td>{changeOutcomeLabel(entry.outcome, messages)}</td>
                          <td>{entry.reason ?? messages.detailUnsupportedValue}</td>
                          <td>{entry.actorUserId ?? messages.detailNoActor}</td>
                          <td>{entry.batchId ?? messages.detailUnsupportedValue}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </>
        ) : null}
      </div>
      <footer className="ea-drawer-footer">
        <button className="ea-button" type="button" onClick={onClose}>{messages.close}</button>
      </footer>
    </AccessibleDialog>
  );
}
