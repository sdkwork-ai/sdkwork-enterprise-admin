import { useEffect, useState } from 'react';
import type { ConsolePageId } from '@sdkwork/enterprise-admin-pc-core';
import {
  formatOverviewMessage,
  overviewMessagesFor,
  type OverviewLocale,
  type OverviewMessages,
} from '../i18n.ts';
import {
  ENTERPRISE_ADMIN_OVERVIEW_AGENT_STATUSES,
  EnterpriseAdminOverviewServiceError,
  type EnterpriseAdminOverview,
  type EnterpriseAdminOverviewAgentStatus,
  type EnterpriseAdminOverviewLimitationCode,
  type EnterpriseAdminOverviewService,
  type EnterpriseAdminOverviewSource,
} from '../services/enterpriseAdminOverviewService.ts';

/** Console pages the overview may hand off to; every id belongs to the shared console navigation. */
export type AdminOverviewNavigationPageId = Extract<
  ConsolePageId,
  'accounts' | 'agents' | 'seats' | 'subscription' | 'admin-logs'
>;

export interface AdminOverviewPageProps {
  readonly service: EnterpriseAdminOverviewService;
  readonly locale: OverviewLocale;
  readonly onNavigate?: (pageId: AdminOverviewNavigationPageId) => void;
}

interface OverviewMetricCardModel {
  readonly key: 'members' | 'seats' | 'agents' | 'audit';
  readonly label: string;
  readonly hint: string;
  readonly value: string | null;
  readonly source: string;
}

export function AdminOverviewPage({ service, locale, onNavigate }: AdminOverviewPageProps) {
  const messages = overviewMessagesFor(locale);
  const [overview, setOverview] = useState<EnterpriseAdminOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [failure, setFailure] = useState<{ readonly reason: unknown } | null>(null);
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    let current = true;
    setLoading(true);
    setFailure(null);
    void service.loadOverview(controller.signal)
      .then((next) => {
        if (current) setOverview(next);
      })
      .catch((reason: unknown) => {
        if (current && !controller.signal.aborted) setFailure({ reason });
      })
      .finally(() => {
        if (current) setLoading(false);
      });
    return () => {
      current = false;
      controller.abort();
    };
  }, [revision, service]);

  const formatNumber = (value: number): string => new Intl.NumberFormat(locale).format(value);
  const errorMessage = failure === null ? '' : overviewErrorMessage(failure.reason, messages);
  const membersValue = overview !== null && overview.members !== null
    ? formatNumber(overview.members.value)
    : null;
  const seatsValue = overview !== null && overview.seats !== null
    ? `${formatNumber(overview.seats.active)} / ${formatNumber(overview.seats.total)}`
    : null;
  const agentsValue = overview !== null ? formatNumber(overview.agents.total) : null;
  const auditValue = overview !== null ? formatNumber(overview.auditActivity.value) : null;
  const metrics: readonly OverviewMetricCardModel[] = [
    {
      key: 'members',
      label: messages.membersMetric,
      hint: messages.membersMetricHint,
      value: membersValue,
      source: sourceLabel(overview?.members?.source ?? 'iam.organizationMemberships.roster.list', messages),
    },
    {
      key: 'seats',
      label: messages.seatsMetric,
      hint: messages.seatsMetricHint,
      value: seatsValue,
      source: sourceLabel(overview?.seats?.source ?? 'iam.enterpriseSeats.list', messages),
    },
    {
      key: 'agents',
      label: messages.agentsMetric,
      hint: messages.agentsMetricHint,
      value: agentsValue,
      source: sourceLabel(overview?.agents.source ?? 'ai.agents.list', messages),
    },
    {
      key: 'audit',
      label: messages.auditMetric,
      hint: messages.auditMetricHint,
      value: auditValue,
      source: sourceLabel(overview?.auditActivity.source ?? 'iam.auditEvents.list', messages),
    },
  ];
  const navigationLinks: readonly { readonly pageId: AdminOverviewNavigationPageId; readonly label: string }[] = [
    { pageId: 'accounts', label: messages.linkAccounts },
    { pageId: 'agents', label: messages.linkAgents },
    { pageId: 'seats', label: messages.linkSeats },
    { pageId: 'subscription', label: messages.linkSubscription },
    { pageId: 'admin-logs', label: messages.linkAdminLogs },
  ];

  return (
    <div className="ea-page-stack">
      <section className="ea-page-intro ea-page-intro-row">
        <div>
          <div className="ea-page-intro-meta">
            <p className="ea-eyebrow">{messages.eyebrow}</p>
            <span className="ea-source-badge">{messages.sourceOrganizations}</span>
          </div>
          <h2>{overview?.organization.name ?? messages.title}</h2>
          <p>{messages.description}</p>
        </div>
        {overview?.organization.status !== null && overview?.organization.status !== undefined ? (
          <span className={`ea-status-badge ${organizationStatusClass(overview.organization.status)}`}>
            <i />
            {overview.organization.status}
          </span>
        ) : null}
      </section>

      {failure !== null ? (
        <div className="ea-message is-error" role="alert">
          <strong>{messages.loadFailed}</strong>
          <p>{errorMessage}</p>
          <button className="ea-button" type="button" disabled={loading} onClick={() => setRevision((value) => value + 1)}>
            {messages.retry}
          </button>
        </div>
      ) : null}

      {loading && overview === null ? (
        <div className="ea-panel">
          <div className="ea-table-state" role="status">
            <span className="ea-loading-dot" />
            <strong>{messages.loading}</strong>
          </div>
        </div>
      ) : null}

      {overview !== null && overview.limitations.length > 0 ? (
        <div className="ea-message is-warning" role="status">
          <strong>{messages.limitationsTitle}</strong>
          {overview.limitations.map((limitation, index) => (
            <p key={`${limitation.code}-${index}`}>
              {limitationMessage(limitation.code, messages)}
              {' '}
              <small className="ea-muted">{sourceLabel(limitation.source, messages)}</small>
            </p>
          ))}
        </div>
      ) : null}

      <section className="ea-metric-grid ea-metric-grid-four" aria-label={messages.metricsLabel}>
        {metrics.map((metric) => (
          <article className="ea-metric-card" key={metric.key}>
            <span>{metric.label}</span>
            <strong>{metric.value ?? '—'}</strong>
            <small>{metric.value === null ? messages.metricUnavailable : metric.hint}</small>
            <span className="ea-source-badge">{metric.source}</span>
          </article>
        ))}
      </section>

      {overview !== null ? (
        <div className="ea-overview-grid">
          <section className="ea-panel">
            <div className="ea-panel-heading">
              <div>
                <h3>{messages.recentAuditTitle}</h3>
                <p>{formatOverviewMessage(messages.recentAuditHint, { limit: overview.auditActivity.value })}</p>
              </div>
              <span className="ea-source-badge">{messages.sourceAuditEvents}</span>
            </div>
            <div className="ea-table-scroll">
              <table className="ea-table">
                <thead>
                  <tr>
                    <th scope="col">{messages.auditTime}</th>
                    <th scope="col">{messages.auditAction}</th>
                    <th scope="col">{messages.auditActor}</th>
                    <th scope="col">{messages.auditResource}</th>
                  </tr>
                </thead>
                <tbody>
                  {overview.recentAuditEvents.length > 0 ? overview.recentAuditEvents.map((event, index) => (
                    <tr key={`${event.id ?? event.action}-${index}`}>
                      <td>{formatAuditTime(event.createdAt, locale)}</td>
                      <td><strong>{event.action}</strong></td>
                      <td>{event.actorUserId ?? messages.systemActor}</td>
                      <td>
                        {event.resourceType ?? '—'}
                        {event.resourceId !== null ? <small className="ea-muted">{` · ${event.resourceId}`}</small> : null}
                      </td>
                    </tr>
                  )) : (
                    <tr>
                      <td colSpan={4}>
                        <div className="ea-table-state"><strong>{messages.auditEmpty}</strong></div>
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>

          <div className="ea-page-stack">
            <section className="ea-panel">
              <div className="ea-panel-heading">
                <div>
                  <h3>{messages.agentStatusTitle}</h3>
                  <p>{messages.agentStatusHint}</p>
                </div>
                <span className="ea-source-badge">{messages.sourceAgents}</span>
              </div>
              <table className="ea-table">
                <thead>
                  <tr>
                    <th scope="col">{messages.statusColumn}</th>
                    <th scope="col">{messages.countColumn}</th>
                  </tr>
                </thead>
                <tbody>
                  {ENTERPRISE_ADMIN_OVERVIEW_AGENT_STATUSES.map((status) => (
                    <tr key={status}>
                      <td>
                        <span className={`ea-status-badge${status === 'active' ? ' is-active' : ''}`}>
                          <i />
                          {agentStatusLabel(status, messages)}
                        </span>
                      </td>
                      <td><strong>{formatNumber(overview.agents.countsByStatus[status])}</strong></td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {!overview.agents.complete ? <p className="ea-muted">{messages.partialDataHint}</p> : null}
            </section>

            <section className="ea-panel">
              <div className="ea-panel-heading">
                <div>
                  <h3>{messages.subscriptionTitle}</h3>
                  <p>{messages.subscriptionHint}</p>
                </div>
                <span className="ea-source-badge">{messages.sourceOrders}</span>
              </div>
              {overview.orders !== null ? (
                <>
                  <table className="ea-table">
                    <tbody>
                      <tr>
                        <td>{messages.ordersTotal}</td>
                        <td><strong>{formatNumber(overview.orders.total)}</strong></td>
                      </tr>
                      <tr>
                        <td>{messages.ordersActive}</td>
                        <td><strong>{formatNumber(overview.orders.active)}</strong></td>
                      </tr>
                    </tbody>
                  </table>
                  {!overview.orders.complete ? <p className="ea-muted">{messages.partialDataHint}</p> : null}
                </>
              ) : <p className="ea-muted">{messages.metricUnavailable}</p>}
            </section>
          </div>
        </div>
      ) : null}

      <section className="ea-panel">
        <div className="ea-panel-heading">
          <div>
            <h3>{messages.quickLinksTitle}</h3>
            <p>{messages.quickLinksHint}</p>
          </div>
        </div>
        <div className="ea-page-actions">
          {navigationLinks.map((link) => (
            <button
              className="ea-button"
              key={link.pageId}
              type="button"
              onClick={() => onNavigate?.(link.pageId)}
            >
              {link.label}
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}

function sourceLabel(source: EnterpriseAdminOverviewSource, messages: OverviewMessages): string {
  const labels: Readonly<Record<EnterpriseAdminOverviewSource, string>> = {
    'iam.organizations.retrieve': messages.sourceOrganizations,
    'iam.organizationMemberships.roster.list': messages.sourceRoster,
    'iam.enterpriseSeats.list': messages.sourceSeats,
    'iam.enterpriseOrders.list': messages.sourceOrders,
    'ai.agents.list': messages.sourceAgents,
    'iam.auditEvents.list': messages.sourceAuditEvents,
  };
  return labels[source];
}

function agentStatusLabel(status: EnterpriseAdminOverviewAgentStatus, messages: OverviewMessages): string {
  const labels: Readonly<Record<EnterpriseAdminOverviewAgentStatus, string>> = {
    draft: messages.statusDraft,
    active: messages.statusActive,
    disabled: messages.statusDisabled,
    archived: messages.statusArchived,
    deleted: messages.statusDeleted,
  };
  return labels[status];
}

function limitationMessage(code: EnterpriseAdminOverviewLimitationCode, messages: OverviewMessages): string {
  const labels: Readonly<Record<EnterpriseAdminOverviewLimitationCode, string>> = {
    membersUnavailable: messages.limitationMembersUnavailable,
    membersTotalUnavailable: messages.limitationMembersTotalUnavailable,
    seatsContextMissing: messages.limitationSeatsContextMissing,
    seatsUnavailable: messages.limitationSeatsUnavailable,
    seatTotalsUnavailable: messages.limitationSeatTotalsUnavailable,
    ordersContextMissing: messages.limitationOrdersContextMissing,
    ordersUnavailable: messages.limitationOrdersUnavailable,
    ordersPartial: messages.limitationOrdersPartial,
    agentsPartial: messages.limitationAgentsPartial,
  };
  return labels[code];
}

function overviewErrorMessage(reason: unknown, messages: OverviewMessages): string {
  if (reason instanceof EnterpriseAdminOverviewServiceError) {
    const labels: Readonly<Record<EnterpriseAdminOverviewServiceError['code'], string>> = {
      AUTH_REQUIRED: messages.authRequired,
      PERMISSION_DENIED: messages.permissionDenied,
      NOT_FOUND: messages.notFound,
      VALIDATION_FAILED: messages.validationFailed,
      CONFLICT: messages.conflict,
      NETWORK_FAILED: messages.networkFailed,
      TIMEOUT: messages.timeout,
      SERVER_FAILED: messages.serverFailed,
    };
    return labels[reason.code];
  }
  return messages.operationFailed;
}

function organizationStatusClass(status: string): string {
  return status === 'active' || status === 'enabled' ? 'is-active' : 'is-inactive';
}

function formatAuditTime(value: string | null, locale: OverviewLocale): string {
  if (value === null) return '—';
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? value
    : new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short' }).format(date);
}
