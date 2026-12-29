import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import type { ConsolePageId } from '@sdkwork/enterprise-admin-pc-core';
import { OverviewTrendChart, type OverviewTrendChartPoint } from '../components/OverviewTrendChart.tsx';
import {
  formatOverviewMessage,
  overviewMessagesFor,
  type OverviewLocale,
  type OverviewMessages,
} from '../i18n.ts';
import {
  ENTERPRISE_ADMIN_OVERVIEW_AGENT_STATUSES,
  ENTERPRISE_ADMIN_OVERVIEW_REQUEST_STATUS_CLASSES,
  ENTERPRISE_ADMIN_OVERVIEW_TREND_GRANULARITIES,
  EnterpriseAdminOverviewServiceError,
  type EnterpriseAdminOverview,
  type EnterpriseAdminOverviewAgentStatus,
  type EnterpriseAdminOverviewAssetSummary,
  type EnterpriseAdminOverviewLimitationCode,
  type EnterpriseAdminOverviewRequestStatusClass,
  type EnterpriseAdminOverviewService,
  type EnterpriseAdminOverviewSource,
  type EnterpriseAdminOverviewTrendGranularity,
  type EnterpriseAdminOverviewTrends,
} from '../services/enterpriseAdminOverviewService.ts';

type TrendMetricId = 'tokens' | 'calls' | 'orders' | 'orderAmount';
type TrendChartKind = 'line' | 'bar';

const TREND_METRIC_IDS: readonly TrendMetricId[] = ['tokens', 'calls', 'orders', 'orderAmount'];

interface OverviewTrendSeries {
  readonly points: readonly OverviewTrendChartPoint[];
  readonly totalDisplay: string | null;
  readonly averageDisplay: string | null;
  readonly peak: { readonly display: string; readonly label: string } | null;
  readonly available: boolean;
}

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
  const [trendGranularity, setTrendGranularity] = useState<EnterpriseAdminOverviewTrendGranularity>('day');
  const [trendMetric, setTrendMetric] = useState<TrendMetricId>('tokens');
  const [trendChartKind, setTrendChartKind] = useState<TrendChartKind>('line');
  const [trendCurrencySelection, setTrendCurrencySelection] = useState<string | null>(null);
  const [trendsCache, setTrendsCache] = useState<Readonly<Partial<Record<EnterpriseAdminOverviewTrendGranularity, EnterpriseAdminOverviewTrends>>>>({});
  const [trendsLoading, setTrendsLoading] = useState(false);
  const [trendsFailure, setTrendsFailure] = useState<{ readonly reason: unknown } | null>(null);
  const [trendsRevision, setTrendsRevision] = useState(0);
  const trendTabRefs = useRef<(HTMLButtonElement | null)[]>([]);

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

  // Trend series load lazily per granularity and cache in page state; a failure stays
  // inside the trends panel and never blanks the rest of the overview.
  useEffect(() => {
    if (trendsCache[trendGranularity] !== undefined) {
      setTrendsFailure(null);
      setTrendsLoading(false);
      return;
    }
    const controller = new AbortController();
    let current = true;
    setTrendsLoading(true);
    setTrendsFailure(null);
    void service.loadTrends(trendGranularity, controller.signal)
      .then((next) => {
        if (!current) return;
        setTrendsCache((previous) => (
          previous[trendGranularity] !== undefined
            ? previous
            : { ...previous, [trendGranularity]: next }
        ));
      })
      .catch((reason: unknown) => {
        if (current && !controller.signal.aborted) setTrendsFailure({ reason });
      })
      .finally(() => {
        if (current) setTrendsLoading(false);
      });
    return () => {
      current = false;
      controller.abort();
    };
  }, [service, trendGranularity, trendsRevision, trendsCache]);

  const onTrendTabKeyDown = (event: KeyboardEvent<HTMLDivElement>): void => {
    if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft' && event.key !== 'Home' && event.key !== 'End') {
      return;
    }
    event.preventDefault();
    const currentIndex = TREND_METRIC_IDS.indexOf(trendMetric);
    const nextIndex = event.key === 'Home'
      ? 0
      : event.key === 'End'
        ? TREND_METRIC_IDS.length - 1
        : (currentIndex + (event.key === 'ArrowRight' ? 1 : -1) + TREND_METRIC_IDS.length) % TREND_METRIC_IDS.length;
    const nextMetric = TREND_METRIC_IDS[nextIndex];
    if (nextMetric === undefined) return;
    setTrendMetric(nextMetric);
    trendTabRefs.current[nextIndex]?.focus();
  };

  const formatNumber = (value: number): string => new Intl.NumberFormat(locale).format(value);
  const formatCompact = (value: number): string => (Math.abs(value) >= 10000
    ? new Intl.NumberFormat(locale, { notation: 'compact', maximumFractionDigits: 1 }).format(value)
    : formatNumber(value));
  const errorMessage = failure === null ? '' : overviewErrorMessage(failure.reason, messages);

  const usage = overview?.aiUsage ?? null;
  const requests = overview?.requests ?? null;
  const modelRanking = overview?.modelRanking ?? null;
  const modelRankingTotal = modelRanking?.entries.reduce((sum, entry) => sum + entry.totalTokens, 0) ?? 0;
  const modelRankingMax = modelRanking?.entries[0]?.totalTokens ?? 0;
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
    },
    {
      key: 'cost',
      label: messages.costMetric,
      hint: messages.costMetricHint,
      value: usage?.cost === null || usage === null
        ? null
        : new Intl.NumberFormat(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(usage.cost),
    },
    {
      key: 'requests',
      label: messages.requestsMetric,
      hint: errorRate === null
        ? messages.notReported
        : formatOverviewMessage(messages.requestsMetricHint, { rate: formatPercent(errorRate, locale) }),
      value: requests === null ? null : formatCompact(requests.total),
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
    },
  ];

  const membersValue = overview !== null && overview.members !== null
    ? formatNumber(overview.members.value)
    : null;
  const seatsValue = overview !== null && overview.seats !== null
    ? `${formatNumber(overview.seats.used)} / ${formatNumber(overview.seats.total)}`
    : null;
  const agentsValue = overview !== null ? formatNumber(overview.agents.total) : null;
  const auditValue = overview !== null ? formatNumber(overview.auditActivity.value) : null;
  const organizationMetrics: readonly OverviewMetricCardModel[] = [
    {
      key: 'members',
      label: messages.membersMetric,
      hint: messages.membersMetricHint,
      value: membersValue,
    },
    {
      key: 'seats',
      label: messages.seatsMetric,
      hint: messages.seatsMetricHint,
      value: seatsValue,
    },
    {
      key: 'agents',
      label: messages.agentsMetric,
      hint: messages.agentsMetricHint,
      value: agentsValue,
    },
    {
      key: 'audit',
      label: messages.auditMetric,
      hint: messages.auditMetricHint,
      value: auditValue,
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
    ? Math.min(100, Math.round((overview.seats.used / overview.seats.total) * 100))
    : null;

  const activeTrends = trendsCache[trendGranularity] ?? null;
  const trendCurrencies = activeTrends?.orderCurrencies ?? [];
  const trendCurrency = trendCurrencySelection ?? trendCurrencies[0] ?? null;

  const trendMetricLabels: Readonly<Record<TrendMetricId, string>> = {
    tokens: messages.trendMetricTokens,
    calls: messages.trendMetricCalls,
    orders: messages.trendMetricOrders,
    orderAmount: messages.financeOrderAmount,
  };
  const trendGranularityLabels: Readonly<Record<EnterpriseAdminOverviewTrendGranularity, string>> = {
    hour: messages.trendGranularityHour,
    day: messages.trendGranularityDay,
    month: messages.trendGranularityMonth,
  };

  const bucketLabel = (bucketStart: string, tooltip: boolean): string => {
    const instant = new Date(bucketStart);
    if (Number.isNaN(instant.getTime())) return bucketStart;
    const options: Intl.DateTimeFormatOptions = tooltip
      ? trendGranularity === 'hour'
        ? { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'UTC' }
        : trendGranularity === 'day'
          ? { year: 'numeric', month: 'short', day: 'numeric', timeZone: 'UTC' }
          : { year: 'numeric', month: 'long', timeZone: 'UTC' }
      : trendGranularity === 'hour'
        ? { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'UTC' }
        : trendGranularity === 'day'
          ? { month: 'short', day: 'numeric', timeZone: 'UTC' }
          : { year: 'numeric', month: 'short', timeZone: 'UTC' };
    return new Intl.DateTimeFormat(locale, options).format(instant);
  };

  const buildNumericTrendSeries = (values: readonly (number | null)[] | null): OverviewTrendSeries => {
    if (values === null || activeTrends === null) {
      return { points: [], totalDisplay: null, averageDisplay: null, peak: null, available: false };
    }
    const points: OverviewTrendChartPoint[] = values.map((value, index) => {
      const bucketStart = activeTrends.buckets[index]?.start ?? '';
      return {
        label: bucketLabel(bucketStart, false),
        tooltipLabel: bucketLabel(bucketStart, true),
        value,
        display: value === null ? messages.notReported : formatNumber(value),
      };
    });
    const known = values.filter((value): value is number => value !== null);
    if (known.length === 0) {
      return { points, totalDisplay: null, averageDisplay: null, peak: null, available: false };
    }
    const total = known.reduce((sum, value) => sum + value, 0);
    const peakValue = Math.max(...known);
    const peakIndex = values.indexOf(peakValue);
    return {
      points,
      totalDisplay: formatNumber(total),
      averageDisplay: formatNumber(Math.round(total / known.length)),
      peak: {
        display: formatNumber(peakValue),
        label: peakIndex >= 0 ? bucketLabel(activeTrends.buckets[peakIndex]?.start ?? '', true) : '',
      },
      available: true,
    };
  };

  const buildMoneyTrendSeries = (): OverviewTrendSeries => {
    if (activeTrends === null || activeTrends.orders === null || trendCurrency === null) {
      return { points: [], totalDisplay: null, averageDisplay: null, peak: null, available: false };
    }
    const currency = trendCurrency;
    const minors = activeTrends.orders.map((point) => point.amountsMinor[currency] ?? '0');
    const points: OverviewTrendChartPoint[] = minors.map((minor, index) => {
      const bucketStart = activeTrends.buckets[index]?.start ?? '';
      return {
        label: bucketLabel(bucketStart, false),
        tooltipLabel: bucketLabel(bucketStart, true),
        value: minorToMajorNumber(minor, currency),
        display: formatMoneyMinor(minor, currency, locale),
      };
    });
    let totalMinor = 0n;
    let peakMinor: bigint | null = null;
    let peakIndex = -1;
    for (let index = 0; index < minors.length; index += 1) {
      const parsed = BigInt(minors[index] ?? '0');
      totalMinor += parsed;
      if (peakMinor === null || parsed > peakMinor) {
        peakMinor = parsed;
        peakIndex = index;
      }
    }
    return {
      points,
      totalDisplay: formatMoneyMinor(totalMinor.toString(), currency, locale),
      averageDisplay: formatMoneyMinor((totalMinor / BigInt(minors.length)).toString(), currency, locale),
      peak: peakIndex >= 0 && peakMinor !== null ? {
        display: formatMoneyMinor(peakMinor.toString(), currency, locale),
        label: bucketLabel(activeTrends.buckets[peakIndex]?.start ?? '', true),
      } : null,
      available: true,
    };
  };

  const trendSeries: OverviewTrendSeries = trendMetric === 'tokens'
    ? buildNumericTrendSeries(activeTrends?.usage?.map((point) => point.tokens) ?? null)
    : trendMetric === 'calls'
      ? buildNumericTrendSeries(activeTrends?.usage?.map((point) => point.calls) ?? null)
      : trendMetric === 'orders'
        ? buildNumericTrendSeries(activeTrends?.orders?.map((point) => point.orderCount) ?? null)
        : buildMoneyTrendSeries();

  const trendSeriesLabel = trendMetric === 'orderAmount' && trendCurrency !== null
    ? `${trendMetricLabels.orderAmount} (${trendCurrency})`
    : trendMetricLabels[trendMetric];

  const formatTrendTick = (value: number): string => {
    if (trendMetric !== 'orderAmount' || trendCurrency === null) return formatCompact(value);
    try {
      return new Intl.NumberFormat(locale, {
        style: 'currency',
        currency: trendCurrency,
        notation: 'compact',
        maximumFractionDigits: 1,
      }).format(value);
    } catch {
      return formatCompact(value);
    }
  };

  return (
    <div className="ea-page-stack ea-overview-page">
      <h2 className="ea-sr-only">{messages.title}</h2>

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

      <section className="ea-panel" aria-label={messages.trendsTitle}>
        <div className="ea-panel-heading">
          <div>
            <h3>{messages.trendsTitle}</h3>
            <p>{messages.trendsHint}</p>
          </div>
          {activeTrends !== null ? (
            <span className="ea-panel-count">
              {formatOverviewMessage(messages.trendsBuckets, { count: activeTrends.buckets.length })}
            </span>
          ) : null}
        </div>
        <div className="ea-trend-toolbar">
          <div
            className="ea-segmented-control ea-trend-metric-tabs"
            role="tablist"
            aria-label={messages.trendsMetricTabsLabel}
            onKeyDown={onTrendTabKeyDown}
          >
            {TREND_METRIC_IDS.map((metricId, index) => (
              <button
                key={metricId}
                id={`overview-trend-tab-${metricId}`}
                ref={(element) => {
                  trendTabRefs.current[index] = element;
                }}
                role="tab"
                type="button"
                aria-selected={trendMetric === metricId}
                tabIndex={trendMetric === metricId ? 0 : -1}
                className={trendMetric === metricId ? 'is-selected' : undefined}
                onClick={() => setTrendMetric(metricId)}
              >
                {trendMetricLabels[metricId]}
              </button>
            ))}
          </div>
          <div className="ea-trend-options">
            {trendMetric === 'orderAmount' && trendCurrencies.length > 1 ? (
              <label className="ea-select-field">
                {messages.trendCurrencyLabel}
                <select
                  value={trendCurrency ?? ''}
                  aria-label={messages.trendCurrencyLabel}
                  onChange={(event) => setTrendCurrencySelection(event.target.value)}
                >
                  {trendCurrencies.map((currency) => (
                    <option key={currency} value={currency}>{currency}</option>
                  ))}
                </select>
              </label>
            ) : null}
            <div className="ea-segmented-control" role="group" aria-label={messages.trendsGranularityLabel}>
              {ENTERPRISE_ADMIN_OVERVIEW_TREND_GRANULARITIES.map((granularity) => (
                <button
                  key={granularity}
                  type="button"
                  aria-pressed={trendGranularity === granularity}
                  className={trendGranularity === granularity ? 'is-selected' : undefined}
                  onClick={() => setTrendGranularity(granularity)}
                >
                  {trendGranularityLabels[granularity]}
                </button>
              ))}
            </div>
            <div className="ea-segmented-control" role="group" aria-label={messages.trendsChartKindLabel}>
              <button
                type="button"
                aria-pressed={trendChartKind === 'line'}
                className={trendChartKind === 'line' ? 'is-selected' : undefined}
                onClick={() => setTrendChartKind('line')}
              >
                {messages.trendChartLine}
              </button>
              <button
                type="button"
                aria-pressed={trendChartKind === 'bar'}
                className={trendChartKind === 'bar' ? 'is-selected' : undefined}
                onClick={() => setTrendChartKind('bar')}
              >
                {messages.trendChartBar}
              </button>
            </div>
          </div>
        </div>
        <div
          role="tabpanel"
          id={`overview-trend-panel-${trendMetric}`}
          aria-labelledby={`overview-trend-tab-${trendMetric}`}
        >
          {trendsLoading && activeTrends === null ? (
            <div className="ea-table-state" role="status">
              <span className="ea-loading-dot" />
              <strong>{messages.trendsLoading}</strong>
            </div>
          ) : trendsFailure !== null && activeTrends === null ? (
            <div className="ea-message is-error" role="alert">
              <strong>{messages.loadFailed}</strong>
              <p>{overviewErrorMessage(trendsFailure.reason, messages)}</p>
              <button
                className="ea-button"
                type="button"
                disabled={trendsLoading}
                onClick={() => setTrendsRevision((value) => value + 1)}
              >
                {messages.retry}
              </button>
            </div>
          ) : !trendSeries.available ? (
            <p className="ea-muted">{messages.trendsNoData}</p>
          ) : (
            <>
              <OverviewTrendChart
                points={trendSeries.points}
                kind={trendChartKind}
                formatTick={formatTrendTick}
                seriesLabel={trendSeriesLabel}
              />
              <div className="ea-trend-stats">
                <div className="ea-trend-stat">
                  <span>{messages.trendsTotal}</span>
                  <strong>{trendSeries.totalDisplay ?? '—'}</strong>
                </div>
                <div className="ea-trend-stat">
                  <span>{messages.trendsAverage}</span>
                  <strong>{trendSeries.averageDisplay ?? '—'}</strong>
                </div>
                <div className="ea-trend-stat">
                  <span>{messages.trendsPeak}</span>
                  <strong>{trendSeries.peak?.display ?? '—'}</strong>
                  {trendSeries.peak !== null ? <small>{trendSeries.peak.label}</small> : null}
                </div>
              </div>
            </>
          )}
          {activeTrends !== null && activeTrends.limitations.length > 0 ? (
            <div className="ea-trend-notes">
              {activeTrends.limitations.map((limitation, index) => (
                <p key={`${limitation.code}-${index}`} className="ea-muted">
                  {limitationMessage(limitation.code, messages)}
                </p>
              ))}
            </div>
          ) : null}
        </div>
      </section>

      <section className="ea-panel ea-model-ranking" aria-label={messages.modelsRankingTitle}>
        <div className="ea-panel-heading">
          <div>
            <h3>{messages.modelsRankingTitle}</h3>
            <p>{messages.modelsRankingHint}</p>
          </div>
        </div>
        {modelRanking === null ? (
          <p className="ea-muted">{messages.metricUnavailable}</p>
        ) : modelRanking.entries.length === 0 ? (
          <p className="ea-muted">{messages.modelsRankingEmpty}</p>
        ) : (
          <ol className="ea-ranking-list">
            {modelRanking.entries.map((entry, index) => {
              const share = modelRankingTotal > 0 ? entry.totalTokens / modelRankingTotal : 0;
              const barPercent = modelRankingMax > 0 ? Math.round((entry.totalTokens / modelRankingMax) * 100) : 0;
              return (
                <li className="ea-ranking-row" key={entry.key}>
                  <span className={`ea-ranking-rank${index < 3 ? ` is-${index + 1}` : ''}`} aria-hidden="true">{index + 1}</span>
                  <span className="ea-ranking-model">
                    <strong>{entry.label}</strong>
                    <small>{formatOverviewMessage(messages.modelsRankingTurns, { count: formatNumber(entry.turns) })}</small>
                  </span>
                  <span className="ea-ranking-bar" role="presentation">
                    <span style={{ width: `${barPercent}%` }} />
                  </span>
                  <span className="ea-ranking-value">
                    <strong>{formatCompact(entry.totalTokens)}</strong>
                    <small>{`${messages.modelsRankingShare} ${formatPercent(share, locale)}`}</small>
                  </span>
                </li>
              );
            })}
          </ol>
        )}
        {modelRanking?.truncated ? <p className="ea-muted">{messages.partialDataHint}</p> : null}
      </section>

      {overview !== null ? (
        <div className="ea-overview-grid">
          <div className="ea-page-stack">
            <section className="ea-panel" aria-label={messages.usagePanelTitle}>
              <div className="ea-panel-heading">
                <div>
                  <h3>{messages.usagePanelTitle}</h3>
                  <p>{messages.usagePanelHint}</p>
                </div>
              </div>
              {usage !== null ? (
                <div className="ea-table-scroll">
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
                </div>
              ) : <p className="ea-muted">{messages.metricUnavailable}</p>}
            </section>

            <section className="ea-panel" aria-label={messages.requestsPanelTitle}>
              <div className="ea-panel-heading">
                <div>
                  <h3>{messages.requestsPanelTitle}</h3>
                  <p>{messages.requestsPanelHint}</p>
                </div>
              </div>
              {requests !== null ? (
                <>
                  <div className="ea-table-scroll">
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
                  </div>
                </>
              ) : <p className="ea-muted">{messages.metricUnavailable}</p>}
            </section>

            <section className="ea-panel" aria-label={messages.financePanelTitle}>
              <div className="ea-panel-heading">
                <div>
                  <h3>{messages.financePanelTitle}</h3>
                  <p>{messages.financePanelHint}</p>
                </div>

              </div>
              {overview.finance !== null ? (
                <>
                  <p className="ea-muted">
                    {messages.financeRevenueNote}
                  </p>
                  <div className="ea-table-scroll">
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
                  </div>
                  {overview.finance.currencies.length > 0 ? (
                    <div className="ea-table-scroll">
                      <table className="ea-table ea-overview-finance-table">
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
              <div className="ea-table-scroll">
                <table className="ea-table ea-overview-assets-table">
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
              </div>
              <div className="ea-panel-heading">
                <div>
                  <h3>{messages.agentStatusTitle}</h3>
                  <p>{messages.agentStatusHint}</p>
                </div>
              </div>
              <div className="ea-table-scroll">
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
              </div>
              {!overview.agents.complete ? <p className="ea-muted">{messages.partialDataHint}</p> : null}
            </section>

            <section className="ea-panel" aria-label={messages.subscriptionTitle}>
              <div className="ea-panel-heading">
                <div>
                  <h3>{messages.subscriptionTitle}</h3>
                  <p>{messages.subscriptionHint}</p>
                </div>
              </div>
              {overview.entitlements !== null ? (
                <>
                  <div className="ea-table-scroll">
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
                  </div>
                  {!overview.entitlements.complete ? <p className="ea-muted">{messages.partialDataHint}</p> : null}
                </>
              ) : overview.orders !== null ? (
                <>
                  <div className="ea-table-scroll">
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
                  </div>
                  {!overview.orders.complete ? <p className="ea-muted">{messages.partialDataHint}</p> : null}
                </>
              ) : <p className="ea-muted">{messages.metricUnavailable}</p>}

              <div className="ea-panel-heading">
                <div>
                  <h3>{messages.publisherTitle}</h3>
                  <p>{messages.publisherHint}</p>
                </div>
              </div>
              {overview.publisherSales !== null ? (
                <div className="ea-table-scroll">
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
                </div>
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
          </div>
          <div className="ea-table-scroll">
            <table className="ea-table ea-overview-audit-table">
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
    'membership.teamSeatOverview.retrieve': messages.sourceTeamSeats,
    'iam.enterpriseOrders.list': messages.sourceOrders,
    'ai.agents.list': messages.sourceAgents,
    'ai.agents.summary.retrieve': messages.sourceAgents,
    'iam.auditEvents.list': messages.sourceAuditEvents,
    'ai.agents.usage.summary.retrieve': messages.sourceUsage,
    'ai.agents.usage.records.list': messages.sourceUsageRecords,
    'log.requestLogs.statusSummary.retrieve': messages.sourceRequests,
    'skills.skillPackages.list': messages.sourceSkills,
    'skills.skillPackages.summary.retrieve': messages.sourceSkills,
    'plugins.pluginsAdmin.listPlugins': messages.sourcePlugins,
    'plugins.pluginsAdmin.summarizePlugins': messages.sourcePlugins,
    'mcp.servers.list': messages.sourceConnectors,
    'mcp.servers.summary.retrieve': messages.sourceConnectors,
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
    modelRankingUnavailable: messages.limitationModelRankingUnavailable,
    modelRankingPartial: messages.limitationModelRankingPartial,
    usageTrendUnavailable: messages.limitationUsageTrendUnavailable,
    usageTrendPartial: messages.limitationUsageTrendPartial,
    ordersTrendUnavailable: messages.limitationOrdersTrendUnavailable,
    ordersTrendPartial: messages.limitationOrdersTrendPartial,
  };
  return labels[code];
}

function overviewErrorMessage(reason: unknown, messages: OverviewMessages): string {
  if (reason instanceof EnterpriseAdminOverviewServiceError) {
    const labels: Readonly<Record<EnterpriseAdminOverviewServiceError['code'], string>> = {
      AUTH_REQUIRED: messages.authRequired,
      ORGANIZATION_LOGIN_REQUIRED: messages.organizationLoginRequired,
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

function formatPercent(value: number, locale: OverviewLocale): string {
  return new Intl.NumberFormat(locale, { style: 'percent', maximumFractionDigits: 1 }).format(value);
}

function formatDuration(
  value: number | null,
  formatNumber: (value: number) => string,
  messages: OverviewMessages,
): string {
  return value === null
    ? messages.notReported
    : formatOverviewMessage(messages.durationMilliseconds, { value: formatNumber(Math.round(value)) });
}

function currencyExponent(currency: string): number {
  return ZERO_EXPONENT_CURRENCIES.has(currency)
    ? 0
    : THREE_EXPONENT_CURRENCIES.has(currency)
      ? 3
      : 2;
}

/**
 * Converts an exact minor-unit sum to the major-unit number used only for chart
 * scaling. Displayed amounts always go through `formatMoneyMinor` with the exact
 * minor-unit string; this conversion never decides a rendered money value.
 */
function minorToMajorNumber(minor: string, currency: string): number {
  return Number(minor) / 10 ** currencyExponent(currency);
}

function formatMoneyMinor(minor: string, currency: string, locale: OverviewLocale): string {
  const negative = minor.startsWith('-');
  const digits = (negative ? minor.slice(1) : minor) || '0';
  const exponent = currencyExponent(currency);
  const parts = new Intl.NumberFormat(locale).formatToParts(1000.1);
  const group = parts.find((part) => part.type === 'group')?.value ?? ',';
  const decimal = parts.find((part) => part.type === 'decimal')?.value ?? '.';
  const divisor = 10n ** BigInt(exponent);
  const value = BigInt(digits);
  const whole = (value / divisor).toString().replace(/\B(?=(\d{3})+(?!\d))/gu, group);
  const fraction = exponent === 0 ? '' : decimal + (value % divisor).toString().padStart(exponent, '0');
  const amount = `${whole}${fraction}`;
  const sign = negative ? '-' : '';
  // Keep the exact minor-unit digits, but take the currency symbol and its
  // placement from the active locale so e.g. USD renders as "$200.00" in
  // en-US and "US$200.00" in zh-CN instead of a raw code prefix in both.
  try {
    const currencyParts = new Intl.NumberFormat(locale, { style: 'currency', currency }).formatToParts(0);
    const isAmountPart = (part: Intl.NumberFormatPart): boolean =>
      part.type === 'integer' || part.type === 'group' || part.type === 'decimal' || part.type === 'fraction';
    const firstAmountIndex = currencyParts.findIndex(isAmountPart);
    let lastAmountIndex = -1;
    currencyParts.forEach((part, index) => {
      if (isAmountPart(part)) lastAmountIndex = index;
    });
    if (firstAmountIndex < 0 || lastAmountIndex < 0) throw new RangeError('No amount pattern for currency.');
    const affix = (slice: readonly Intl.NumberFormatPart[]): string =>
      slice.filter((part) => part.type === 'currency' || part.type === 'literal').map((part) => part.value).join('');
    const prefix = affix(currencyParts.slice(0, firstAmountIndex));
    const suffix = affix(currencyParts.slice(lastAmountIndex + 1));
    return `${sign}${prefix}${amount}${suffix}`;
  } catch {
    return `${sign}${currency} ${amount}`;
  }
}

function formatAuditTime(value: string | null, locale: OverviewLocale): string {
  if (value === null) return '—';
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? value
    : new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short' }).format(date);
}
