import { useCallback, useEffect, useRef, useState } from 'react';
import type { UsageLocale, UsageMessages } from '../i18n/manifest.ts';
import { usageMessagesFor } from '../i18n/manifest.ts';
import type {
  EnterpriseAdminUsageService,
  UsageAnalyticsSnapshot,
  UsageLeaderboardEntry,
} from '../services/enterpriseAdminUsageService.ts';
import { usageErrorMessage } from '../usageErrors.ts';
import {
  createEmptyUsageFilterValues,
  formatUsageMessage,
  formatUsageNumber,
  summaryMetrics,
  usageFiltersToQuery,
  type UsageFilterValues,
} from '../usageView.ts';
import { UsageFilterBar } from '../components/UsageFilterBar.tsx';
import { UsageMetricGrid } from '../components/UsageMetricGrid.tsx';
import { UsageTableState } from '../components/UsageTableState.tsx';

export interface AdminAnalyticsPageProps {
  readonly service: EnterpriseAdminUsageService;
  readonly locale: UsageLocale;
}

/** `analytics`: totals, a client-aggregated daily series, and top agents/models. */
export function AdminAnalyticsPage({ service, locale }: AdminAnalyticsPageProps) {
  const messages = usageMessagesFor(locale);
  const [draft, setDraft] = useState<UsageFilterValues>(createEmptyUsageFilterValues);
  const [filters, setFilters] = useState<UsageFilterValues>(createEmptyUsageFilterValues);
  const [snapshot, setSnapshot] = useState<UsageAnalyticsSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<unknown>(null);
  const [revision, setRevision] = useState(0);
  const requestRevision = useRef(0);

  const refresh = useCallback((): void => setRevision((value) => value + 1), []);
  const reset = useCallback((): void => {
    const empty = createEmptyUsageFilterValues();
    setDraft(empty);
    setFilters(empty);
  }, []);

  useEffect(() => {
    const current = { value: true };
    const request = requestRevision.current + 1;
    requestRevision.current = request;
    setLoading(true);
    setError(null);
    setSnapshot(null);
    void service.buildAnalytics(usageFiltersToQuery(filters)).then((next) => {
      if (!current.value || request !== requestRevision.current) return;
      setSnapshot(next);
    }).catch((reason: unknown) => {
      if (current.value && request === requestRevision.current) setError(reason);
    }).finally(() => {
      if (current.value && request === requestRevision.current) setLoading(false);
    });
    return () => {
      current.value = false;
    };
  }, [filters, revision, service]);

  const metrics = summaryMetrics(snapshot?.summary ?? null, messages, locale);
  const errorMessage = error === null ? '' : usageErrorMessage(error, messages);
  const daily = snapshot?.daily ?? [];
  const topAgents = snapshot?.topAgents ?? [];
  const topModels = snapshot?.topModels ?? [];

  return (
    <div className="ea-page-stack">
      <section className="ea-page-intro ea-page-intro-row">
        <div>
          <p className="ea-eyebrow">{messages.eyebrow}</p>
          <h2>{messages.analyticsTitle}</h2>
          <p>{messages.analyticsDescription}</p>
        </div>
      </section>
      {error !== null ? (
        <div className="ea-message is-error" role="alert">
          <strong>{messages.loadFailed}</strong>
          <p>{errorMessage}</p>
          <button className="ea-text-button" type="button" onClick={refresh}>{messages.retry}</button>
        </div>
      ) : null}
      <UsageMetricGrid metrics={metrics} ariaLabel={messages.summaryAriaLabel} />
      <section className="ea-panel ea-table-panel" aria-label={messages.analyticsTitle}>
        <UsageFilterBar
          fields={[]}
          value={draft}
          messages={messages}
          loading={loading}
          onChange={setDraft}
          onApply={() => setFilters({ ...draft })}
          onReset={reset}
        />
        {snapshot?.truncated === true ? <p className="ea-message" role="status">{messages.truncated}</p> : null}
      </section>
      <section className="ea-panel" aria-label={messages.dailySeries}>
        <div className="ea-panel-heading">
          <div>
            <h3>{messages.dailySeries}</h3>
            <p>{messages.dailySeriesHint}</p>
          </div>
          <span className="ea-panel-count">{formatUsageNumber(locale, daily.length)}</span>
        </div>
        {loading ? (
          <UsageTableState title={messages.loadingSummary} loading />
        ) : error !== null ? (
          <UsageTableState
            title={messages.loadFailed}
            description={errorMessage}
            action={<button className="ea-button" type="button" onClick={refresh}>{messages.retry}</button>}
          />
        ) : daily.length === 0 ? (
          <UsageTableState title={messages.noSeries} />
        ) : (
          <div className="ea-table-scroll">
            <table className="ea-table" aria-label={messages.dailySeries}>
              <thead>
                <tr>
                  <th scope="col">{messages.dailyDate}</th>
                  <th scope="col">{messages.turnsColumn}</th>
                  <th scope="col">{messages.tokensColumn}</th>
                </tr>
              </thead>
              <tbody>
                {daily.map((point) => (
                  <tr key={point.date}>
                    <td><time dateTime={point.date}>{point.date}</time></td>
                    <td>{formatUsageNumber(locale, point.turns)}</td>
                    <td>{formatUsageNumber(locale, point.tokens.total)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
      <div className="ea-overview-grid">
        <LeaderboardPanel
          title={messages.topAgents}
          messages={messages}
          emptyLabel={messages.noLeaderboard}
          entries={topAgents}
          locale={locale}
        />
        <LeaderboardPanel
          title={messages.topModels}
          messages={messages}
          emptyLabel={messages.noLeaderboard}
          entries={topModels}
          locale={locale}
        />
      </div>
      {snapshot !== null ? (
        <p className="ea-result-count">
          {formatUsageMessage(messages.windowNote, { count: formatUsageNumber(locale, snapshot.recordCount) })}
        </p>
      ) : null}
    </div>
  );
}

interface LeaderboardPanelProps {
  readonly title: string;
  readonly messages: UsageMessages;
  readonly emptyLabel: string;
  readonly entries: readonly UsageLeaderboardEntry[];
  readonly locale: UsageLocale;
}

function LeaderboardPanel({ title, messages, emptyLabel, entries, locale }: LeaderboardPanelProps) {
  return (
    <section className="ea-panel" aria-label={title}>
      <div className="ea-panel-heading">
        <h3>{title}</h3>
        <span className="ea-panel-count">{formatUsageNumber(locale, entries.length)}</span>
      </div>
      {entries.length === 0 ? (
        <UsageTableState title={emptyLabel} />
      ) : (
        <div className="ea-table-scroll">
          <table className="ea-table" aria-label={title}>
            <thead>
              <tr>
                <th scope="col">{title}</th>
                <th scope="col">{messages.turnsColumn}</th>
                <th scope="col">{messages.tokensColumn}</th>
              </tr>
            </thead>
            <tbody>
              {entries.map((entry) => (
                <tr key={entry.key}>
                  <td>{entry.label}</td>
                  <td>{formatUsageNumber(locale, entry.turns)}</td>
                  <td>{formatUsageNumber(locale, entry.tokens.total)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
