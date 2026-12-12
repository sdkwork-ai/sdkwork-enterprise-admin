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
  ENTERPRISE_ADMIN_OVERVIEW_REQUEST_STATUS_CLASSES,
  EnterpriseAdminOverviewServiceError,
  type EnterpriseAdminOverview,
  type EnterpriseAdminOverviewAgentStatus,
  type EnterpriseAdminOverviewAssetSummary,
  type EnterpriseAdminOverviewLimitationCode,
  type EnterpriseAdminOverviewRequestStatusClass,
  type EnterpriseAdminOverviewService,
  type EnterpriseAdminOverviewSource,
} from '../services/enterpriseAdminOverviewService.ts';

/** Console pages the overview may hand off to; every id belongs to the shared console navigation. */
export type AdminOverviewNavigationPageId = Extract<
  ConsolePageId,
  | 'accounts'
  | 'agents'
  | 'seats'
  | 'subscription'
  | 'admin-logs'
  | 'analytics'
  | 'member-usage'
  | 'observability'
  | 'commerce'
  | 'skills'
  | 'plugins'
  | 'connectors'
  | 'models'
>;

export interface AdminOverviewPageProps {
  readonly service: EnterpriseAdminOverviewService;
  readonly locale: OverviewLocale;
  readonly onNavigate?: (pageId: AdminOverviewNavigationPageId) => void;
}

interface OverviewMetricCardModel {
  readonly key: string;
  readonly label: string;
  readonly hint: string;
  readonly value: string | null;
  readonly source: string;
}

const ZERO_EXPONENT_CURRENCIES = new Set([
  'BIF', 'CLP', 'DJF', 'GNF', 'ISK', 'JPY', 'KMF', 'KRW', 'PYG', 'RWF', 'UGX', 'UYI', 'VND', 'VUV', 'XAF', 'XOF', 'XPF',
]);
const THREE_EXPONENT_CURRENCIES = new Set(['BHD', 'IQD', 'JOD', 'KWD', 'LYD', 'OMR', 'TND']);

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
  const formatCompact = (value: number): string => (Math.abs(value) >= 10000
    ? new Intl.NumberFormat(locale, { notation: 'compact', maximumFractionDigits: 1 }).format(value)
    : formatNumber(value));
  const errorMessage = failure === null ? '' : overviewErrorMessage(failure.reason, messages);

  const usage = overview?.aiUsage ?? null;
  const requests = overview?.requests ?? null;
  const errorRate = requests !== null && requests.total > 0
    ? (requests.counts['4xx'] + requests.counts['5xx']) / requests.total
    : null;
  const cachedLabel = usage?.cachedTokens === null || usage === null
    ? messages.notReported
    : formatNumber(usage.cachedTokens);

  const coreMetrics: readonly OverviewMetricCardModel[] = [
    {
      key: 'tokens',
      label: messages.tokensMetric,
      hint: usage === null ? messages.metricUnavailable : formatOverviewMessage(messages.tokensMetricHint, {
        input: formatNumber(usage.inputTokens),
        output: formatNumber(usage.outputTokens),
        cached: cachedLabel,
      }),
      value: usage === null ? null : formatCompact(usage.totalTokens),
      source: sourceLabel('ai.agents.usage.summary.retrieve', messages),
    },
    {
      key: 'cost',
      label: messages.costMetric,
      hint: messages.costMetricHint,
      value: usage?.cost === null || usage === null
        ? null
        : new Intl.NumberFormat(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(usage.cost),
      source: sourceLabel('ai.agents.usage.summary.retrieve', messages),
    },
    {
      key: 'requests',
      label: messages.requestsMetric,
      hint: errorRate === null
        ? messages.notReported
        : formatOverviewMessage(messages.requestsMetricHint, { rate: formatPercent(errorRate, locale) }),
      value: requests === null ? null : formatCompact(requests.total),
      source: sourceLabel('log.requestLogs.statusSummary.retrieve', messages),
    },
    {
      key: 'turns',
      label: messages.turnsMetric,
      hint: usage === null
        ? messages.metricUnavailable
        : formatOverviewMessage(messages.turnsMetricHint, {
          sessions: usage.sessionCount === null ? messages.notReported : formatNumber(usage.sessionCount),
        }),
      value: usage === null ? null : formatCompact(usage.turns),
      source: sourceLabel('ai.agents.usage.summary.retrieve', messages),
    },
  ];

  const membersValue = overview !== null && overview.members !== null
    ? formatNumber(overview.members.value)
    : null;
  const seatsValue = overview !== null && overview.seats !== null
    ? `${formatNumber(overview.seats.active)} / ${formatNumber(overview.seats.total)}`
    : null;
  const agentsValue = overview !== null ? formatNumber(overview.agents.total) : null;
  const auditValue = overview !== null ? formatNumber(overview.auditActivity.value) : null;
  const organizationMetrics: readonly OverviewMetricCardModel[] = [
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
    { pageId: 'analytics', label: messages.linkAnalytics },
    { pageId: 'member-usage', label: messages.linkMemberUsage },
    { pageId: 'observability', label: messages.linkObservability },
    { pageId: 'commerce', label: messages.linkCommerce },
    { pageId: 'skills', label: messages.linkSkills },
    { pageId: 'plugins', label: messages.linkPlugins },
    { pageId: 'connectors', label: messages.linkConnectors },
    { pageId: 'models', label: messages.linkModels },
  ];

  const seatUsagePercent = overview?.seats !== null && overview?.seats !== undefined && overview.seats.total > 0
    ? Math.min(100, Math.round((overview.seats.active / overview.seats.total) * 100))
    : null;

  return (
    <div className="ea-page-stack">
      <section className="ea-panel" aria-label={messages.title}>
        <div className="ea-panel-heading">
          <div>
            <p className="ea-eyebrow">{messages.eyebrow}</p>
            <h2>{overview?.organization.name ?? messages.title}</h2>
            <p>{messages.description}</p>
          </div>
          <div className="ea-page-actions">
            {overview?.organization.status !== null && overview?.organization.status !== undefined ? (
              <span className={`ea-status-badge ${organizationStatusClass(overview.organization.status)}`}>
                <i />
                {overview.organization.status}
              </span>
            ) : null}
            <button
              className="ea-button"
              type="button"
              disabled={loading}
              onClick={() => setRevision((value) => value + 1)}
            >
              {messages.refresh}
            </button>
          </div>
        </div>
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
        {coreMetrics.map((metric) => (
          <MetricCard key={metric.key} metric={metric} messages={messages} />
        ))}
      </section>

      <section className="ea-metric-grid ea-metric-grid-four" aria-label={messages.organizationStatusLabel}>
        {organizationMetrics.map((metric) => (
          <MetricCard key={metric.key} metric={metric} messages={messages} />
        ))}
      </section>

      {overview !== null && seatUsagePercent !== null ? (
        <div className="ea-mini-progress" role="presentation">
          <span style={{ width: `${seatUsagePercent}%` }} />
        </div>
      ) : null}

      {overview !== null ? (
        <div className="ea-overview-grid">
          <div className="ea-page-stack">
            <section className="ea-panel" aria-label={messages.usagePanelTitle}>
              <div className="ea-panel-heading">
                <div>
                  <h3>{messages.usagePanelTitle}</h3>
                  <p>{messages.usagePanelHint}</p>
                </div>
                <span className="ea-source-badge">{messages.sourceUsage}</span>
              </div>
              {usage !== null ? (
                <table className="ea-table">
                  <tbody>
                    <tr>
                      <td>{messages.usageTotalTokens}</td>
                      <td><strong>{formatNumber(usage.totalTokens)}</strong></td>
                    </tr>
                    <tr>
                      <td>{messages.usageInputTokens}</td>
                      <td><strong>{formatNumber(usage.inputTokens)}</strong></td>
                    </tr>
                    <tr>
                      <td>{messages.usageOutputTokens}</td>
                      <td><strong>{formatNumber(usage.outputTokens)}</strong></td>
                    </tr>
                    <tr>
                      <td>{messages.usageCachedTokens}</td>
                      <td><strong>{usage.cachedTokens === null ? messages.notReported : formatNumber(usage.cachedTokens)}</strong></td>
                    </tr>
                    <tr>
                      <td>{messages.turnsMetric}</td>
                      <td><strong>{formatNumber(usage.turns)}</strong></td>
                    </tr>
                    <tr>
                      <td>{messages.usageSessions}</td>
                      <td><strong>{usage.sessionCount === null ? messages.notReported : formatNumber(usage.sessionCount)}</strong></td>
                    </tr>
                    <tr>
                      <td>{messages.usageAvgTokensPerTurn}</td>
                      <td>
                        <strong>
                          {usage.turns > 0 ? formatNumber(Math.round(usage.totalTokens / usage.turns)) : messages.notReported}
                        </strong>
                      </td>
                    </tr>
                    <tr>
                      <td>{messages.usageCost}</td>
                      <td>
                        <strong>
                          {usage.cost === null
                            ? messages.notReported
                            : new Intl.NumberFormat(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(usage.cost)}
                        </strong>
                      </td>
                    </tr>
                  </tbody>
                </table>
              ) : <p className="ea-muted">{messages.metricUnavailable}</p>}
            </section>

            <section className="ea-panel" aria-label={messages.requestsPanelTitle}>
              <div className="ea-panel-heading">
                <div>
                  <h3>{messages.requestsPanelTitle}</h3>
                  <p>{messages.requestsPanelHint}</p>
                </div>
                <span className="ea-source-badge">{messages.sourceRequests}</span>
              </div>
              {requests !== null ? (
                <>
                  <table className="ea-table">
                    <tbody>
                      <tr>
                        <td>{messages.requestsTotal}</td>
                        <td><strong>{formatNumber(requests.total)}</strong></td>
                      </tr>
                      <tr>
                        <td>{messages.requestsErrorRate}</td>
                        <td><strong>{errorRate === null ? messages.notReported : formatPercent(errorRate, locale)}</strong></td>
                      </tr>
                      {ENTERPRISE_ADMIN_OVERVIEW_REQUEST_STATUS_CLASSES.map((statusClass) => (
                        <tr key={statusClass}>
                          <td>{statusClassLabel(statusClass, messages)}</td>
                          <td>
                            <strong>{formatNumber(requests.counts[statusClass])}</strong>
                            {requests.total > 0 ? (
                              <span className="ea-muted">{` · ${formatPercent(requests.counts[statusClass] / requests.total, locale)}`}</span>
                            ) : null}
                          </td>
                        </tr>
                      ))}
                      <tr>
                        <td>{messages.requestsUnclassified}</td>
                        <td><strong>{formatNumber(requests.unclassified)}</strong></td>
                      </tr>
                      <tr>
                        <td>{messages.requestsAvgDuration}</td>
                        <td><strong>{formatDuration(requests.duration?.avgDurationMs ?? null, formatNumber, messages)}</strong></td>
                      </tr>
                      <tr>
                        <td>{messages.requestsP95Duration}</td>
                        <td><strong>{formatDuration(requests.duration?.p95DurationMs ?? null, formatNumber, messages)}</strong></td>
                      </tr>
                      <tr>
                        <td>{messages.requestsMaxDuration}</td>
                        <td><strong>{formatDuration(requests.duration?.maxDurationMs ?? null, formatNumber, messages)}</strong></td>
                      </tr>
                    </tbody>
                  </table>
                </>
              ) : <p className="ea-muted">{messages.metricUnavailable}</p>}
            </section>

            <section className="ea-panel" aria-label={messages.financePanelTitle}>
              <div className="ea-panel-heading">
                <div>
                  <h3>{messages.financePanelTitle}</h3>
                  <p>{messages.financePanelHint}</p>
                </div>
                <div className="ea-page-actions">
                  <span className="ea-source-badge">{messages.sourceFinanceOrders}</span>
                  <span className="ea-source-badge">{messages.sourceFinanceRefunds}</span>
                </div>
              </div>
              {overview.finance !== null ? (
                <>
                  <p className="ea-muted">
                    {messages.financeRevenueNote}
                  </p>
                  <table className="ea-table">
                    <tbody>
                      <tr>
                        <td>{messages.financeOrdersTotal}</td>
                        <td>
                          <strong>{`${formatNumber(overview.finance.loadedOrders)} / ${formatNumber(overview.finance.ordersTotal)}`}</strong>
                        </td>
                      </tr>
                      <tr>
                        <td>{messages.financeRefundsTotal}</td>
                        <td>
                          <strong>{`${formatNumber(overview.finance.loadedRefunds)} / ${formatNumber(overview.finance.refundsTotal)}`}</strong>
                        </td>
                      </tr>
                    </tbody>
                  </table>
                  {overview.finance.currencies.length > 0 ? (
                    <div className="ea-table-scroll">
                      <table className="ea-table">
                        <thead>
                          <tr>
                            <th scope="col">{messages.financeCurrency}</th>
                            <th scope="col">{messages.financeOrderAmount}</th>
                            <th scope="col">{messages.financePaid}</th>
                            <th scope="col">{messages.financeRefundSucceeded}</th>
                            <th scope="col">{messages.financeNetPaid}</th>
                            <th scope="col">{messages.financePaidOrders}</th>
                          </tr>
                        </thead>
                        <tbody>
                          {overview.finance.currencies.map((row) => (
                            <tr key={row.currency}>
                              <td><strong>{row.currency}</strong></td>
                              <td>{formatMoneyMinor(row.orderAmountMinor, row.currency, locale)}</td>
                              <td>{formatMoneyMinor(row.paidMinor, row.currency, locale)}</td>
                              <td>{formatMoneyMinor(row.refundSucceededMinor, row.currency, locale)}</td>
                              <td><strong>{formatMoneyMinor(row.netPaidMinor, row.currency, locale)}</strong></td>
                              <td>{formatNumber(row.paidOrderCount)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  ) : (
                    <p className="ea-muted">{messages.financeEmpty}</p>
                  )}
                  {!overview.finance.complete ? (
                    <p className="ea-muted">
                      {formatOverviewMessage(messages.financeLoadedNote, {
                        loaded: formatNumber(overview.finance.loadedOrders + overview.finance.loadedRefunds),
                      })}
                    </p>
                  ) : null}
                </>
              ) : <p className="ea-muted">{messages.metricUnavailable}</p>}
            </section>
          </div>

          <div className="ea-page-stack">
            <section className="ea-panel" aria-label={messages.assetsPanelTitle}>
              <div className="ea-panel-heading">
                <div>
                  <h3>{messages.assetsPanelTitle}</h3>
                  <p>{messages.assetsPanelHint}</p>
                </div>
              </div>
              <table className="ea-table">
                <thead>
                  <tr>
                    <th scope="col">{messages.assetName}</th>
                    <th scope="col">{messages.assetTotal}</th>
                    <th scope="col">{messages.assetActive}</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td>{messages.agentsMetric}</td>
                    <td><strong>{formatNumber(overview.agents.total)}</strong></td>
                    <td><strong>{formatNumber(overview.agents.countsByStatus.active)}</strong></td>
                  </tr>
                  <AssetRow label={messages.skillsMetric} asset={overview.skills} formatNumber={formatNumber} messages={messages} />
                  <AssetRow label={messages.pluginsMetric} asset={overview.plugins} formatNumber={formatNumber} messages={messages} />
                  <AssetRow label={messages.connectorsMetric} asset={overview.connectors} formatNumber={formatNumber} messages={messages} />
                  <AssetRow label={messages.modelsMetric} asset={overview.models} formatNumber={formatNumber} messages={messages} />
                </tbody>
              </table>
              <div className="ea-panel-heading">
                <div>
                  <h3>{messages.agentStatusTitle}</h3>
                  <p>{messages.agentStatusHint}</p>
                </div>
                <span className="ea-source-badge">{messages.sourceAgents}</span>
              </div>
              <table className="ea-table">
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

            <section className="ea-panel" aria-label={messages.subscriptionTitle}>
              <div className="ea-panel-heading">
                <div>
                  <h3>{messages.subscriptionTitle}</h3>
                  <p>{messages.subscriptionHint}</p>
                </div>
                <span className="ea-source-badge">{messages.sourceOrders}</span>
              </div>
              {overview.entitlements !== null ? (
                <>
                  <table className="ea-table">
                    <tbody>
                      <tr>
                        <td>{messages.entitlementsActive}</td>
                        <td>
                          <strong>{`${formatNumber(overview.entitlements.active)} / ${formatNumber(overview.entitlements.total)}`}</strong>
                          <small className="ea-muted">{` ${messages.sourceGrants}`}</small>
                        </td>
                      </tr>
                      <tr>
                        <td>{messages.seatsPurchased}</td>
                        <td><strong>{formatNumber(overview.entitlements.seatsPurchased)}</strong></td>
                      </tr>
                      <tr>
                        <td>{messages.seatsInUse}</td>
                        <td><strong>{formatNumber(overview.entitlements.seatsInUse)}</strong></td>
                      </tr>
                    </tbody>
                  </table>
                  {!overview.entitlements.complete ? <p className="ea-muted">{messages.partialDataHint}</p> : null}
                </>
              ) : overview.orders !== null ? (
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

              <div className="ea-panel-heading">
                <div>
                  <h3>{messages.publisherTitle}</h3>
                  <p>{messages.publisherHint}</p>
                </div>
                <span className="ea-source-badge">{messages.sourcePublisherOrders}</span>
              </div>
              {overview.publisherSales !== null ? (
                <table className="ea-table">
                  <tbody>
                    <tr>
                      <td>{messages.publisherActive}</td>
                      <td>
                        <strong>{`${formatNumber(overview.publisherSales.active)} / ${formatNumber(overview.publisherSales.total)}`}</strong>
                      </td>
                    </tr>
                    <tr>
                      <td>{messages.publisherSeatsSold}</td>
                      <td><strong>{formatNumber(overview.publisherSales.seatsPurchased)}</strong></td>
                    </tr>
                    <tr>
                      <td>{messages.publisherSeatsInUse}</td>
                      <td><strong>{formatNumber(overview.publisherSales.seatsInUse)}</strong></td>
                    </tr>
                  </tbody>
                </table>
              ) : <p className="ea-muted">{messages.metricUnavailable}</p>}
              {overview.publisherSales !== null && !overview.publisherSales.complete ? (
                <p className="ea-muted">{messages.partialDataHint}</p>
              ) : null}
            </section>
          </div>
        </div>
      ) : null}

      {overview !== null ? (
        <section className="ea-panel" aria-label={messages.recentAuditTitle}>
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

function MetricCard({ metric, messages }: { readonly metric: OverviewMetricCardModel; readonly messages: OverviewMessages }) {
  return (
    <article className="ea-metric-card">
      <span>{metric.label}</span>
      <strong>{metric.value ?? '—'}</strong>
      <small>{metric.value === null ? messages.metricUnavailable : metric.hint}</small>
      <span className="ea-source-badge">{metric.source}</span>
    </article>
  );
}

function AssetRow({
  label,
  asset,
  formatNumber,
  messages,
}: {
  readonly label: string;
  readonly asset: EnterpriseAdminOverviewAssetSummary | null;
  readonly formatNumber: (value: number) => string;
  readonly messages: OverviewMessages;
}) {
  return (
    <tr>
      <td>
        {label}
        {asset !== null && !asset.complete ? <small className="ea-muted">{` · ${messages.partialDataHint}`}</small> : null}
      </td>
      <td><strong>{asset === null ? messages.metricUnavailable : formatNumber(asset.total)}</strong></td>
      <td><strong>{asset === null ? '—' : formatNumber(asset.active)}</strong></td>
    </tr>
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
    'ai.agents.usage.summary.retrieve': messages.sourceUsage,
    'log.requestLogs.statusSummary.retrieve': messages.sourceRequests,
    'skills.skillPackages.list': messages.sourceSkills,
    'plugins.pluginsAdmin.listPlugins': messages.sourcePlugins,
    'mcp.mcpAdmin.listServers': messages.sourceConnectors,
    'ai.models.list': messages.sourceModels,
    'order.orders.admin.list': messages.sourceFinanceOrders,
    'payment.payments.refunds.list': messages.sourceFinanceRefunds,
    'iam.enterpriseGrants.list': messages.sourceGrants,
    'iam.publisherEnterpriseOrders.list': messages.sourcePublisherOrders,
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

function statusClassLabel(statusClass: EnterpriseAdminOverviewRequestStatusClass, messages: OverviewMessages): string {
  const labels: Readonly<Record<EnterpriseAdminOverviewRequestStatusClass, string>> = {
    '2xx': messages.status2xx,
    '3xx': messages.status3xx,
    '4xx': messages.status4xx,
    '5xx': messages.status5xx,
  };
  return labels[statusClass];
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
    usageUnavailable: messages.limitationUsageUnavailable,
    requestsUnavailable: messages.limitationRequestsUnavailable,
    skillsUnavailable: messages.limitationSkillsUnavailable,
    pluginsUnavailable: messages.limitationPluginsUnavailable,
    connectorsUnavailable: messages.limitationConnectorsUnavailable,
    modelsUnavailable: messages.limitationModelsUnavailable,
    financeUnavailable: messages.limitationFinanceUnavailable,
    financePartial: messages.limitationFinancePartial,
    entitlementsUnavailable: messages.limitationEntitlementsUnavailable,
    entitlementsPartial: messages.limitationEntitlementsPartial,
    publisherSalesUnavailable: messages.limitationPublisherSalesUnavailable,
    publisherSalesPartial: messages.limitationPublisherSalesPartial,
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

function formatPercent(value: number, locale: OverviewLocale): string {
  return new Intl.NumberFormat(locale, { style: 'percent', maximumFractionDigits: 1 }).format(value);
}

function formatDuration(
  value: number | null,
  formatNumber: (value: number) => string,
  messages: OverviewMessages,
): string {
  return value === null ? messages.notReported : `${formatNumber(Math.round(value))} ms`;
}

function formatMoneyMinor(minor: string, currency: string, locale: OverviewLocale): string {
  const negative = minor.startsWith('-');
  const digits = (negative ? minor.slice(1) : minor) || '0';
  const exponent = ZERO_EXPONENT_CURRENCIES.has(currency)
    ? 0
    : THREE_EXPONENT_CURRENCIES.has(currency)
      ? 3
      : 2;
  const parts = new Intl.NumberFormat(locale).formatToParts(1000.1);
  const group = parts.find((part) => part.type === 'group')?.value ?? ',';
  const decimal = parts.find((part) => part.type === 'decimal')?.value ?? '.';
  const divisor = 10n ** BigInt(exponent);
  const value = BigInt(digits);
  const whole = (value / divisor).toString().replace(/\B(?=(\d{3})+(?!\d))/gu, group);
  const fraction = exponent === 0 ? '' : decimal + (value % divisor).toString().padStart(exponent, '0');
  return `${negative ? '-' : ''}${currency} ${whole}${fraction}`;
}

function formatAuditTime(value: string | null, locale: OverviewLocale): string {
  if (value === null) return '—';
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? value
    : new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short' }).format(date);
}
