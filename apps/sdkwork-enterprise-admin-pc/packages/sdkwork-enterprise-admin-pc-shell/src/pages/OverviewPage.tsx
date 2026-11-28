import type { ConsolePageId } from '@sdkwork/enterprise-admin-pc-core';
import { ConsoleIcon } from '../components/ConsoleIcon.js';
import { useConsoleLocale } from '../components/ConsoleLocaleContext.js';
import { overviewEnUs } from '../i18n/en-US/enterprise/overview/page.ts';
import { overviewZhCn } from '../i18n/zh-CN/enterprise/overview/page.ts';

type OverviewMessages = { readonly [Key in keyof typeof overviewZhCn]: string };
type ActivityTime =
  | { readonly type: 'minutes'; readonly value: number }
  | { readonly type: 'hours'; readonly value: number }
  | { readonly type: 'yesterday'; readonly value: Date };

interface OverviewPageProps {
  readonly onNavigate: (pageId: ConsolePageId) => void;
}

const trend = [
  { date: new Date(2026, 10, 22), value: 48 }, { date: new Date(2026, 10, 23), value: 64 },
  { date: new Date(2026, 10, 24), value: 57 }, { date: new Date(2026, 10, 25), value: 78 },
  { date: new Date(2026, 10, 26), value: 69 }, { date: new Date(2026, 10, 27), value: 88 },
  { date: new Date(2026, 10, 28), value: 96 },
];

function formatMessage(template: string, values: Readonly<Record<string, string>>): string {
  return Object.entries(values).reduce((message, [key, value]) => message.replaceAll(`{${key}}`, value), template);
}

export function OverviewPage({ onNavigate }: OverviewPageProps) {
  const { locale, formatNumber, formatDate } = useConsoleLocale();
  const messages: OverviewMessages = locale === 'zh-CN' ? overviewZhCn : overviewEnUs;
  const dateOptions: Intl.DateTimeFormatOptions = { year: 'numeric', month: 'short', day: 'numeric' };
  const subscriptionStart = formatDate(new Date(2026, 10, 1), dateOptions);
  const subscriptionEnd = formatDate(new Date(2027, 9, 31), dateOptions);

  return (
    <div className="ea-page-stack ea-overview">
      <section className="ea-overview-hero">
        <div><p className="ea-eyebrow">{messages.greetingEyebrow}</p><h2>{messages.morningGreeting}</h2><p>{formatMessage(messages.enterpriseStable, { count: formatNumber(3) })}</p><div className="ea-hero-actions"><button className="ea-button is-primary" type="button" onClick={() => onNavigate('accounts')}>{messages.manageMembers}</button><button className="ea-button is-hero" type="button" onClick={() => onNavigate('analytics')}>{messages.viewEfficiencyReport}</button></div></div>
        <div className="ea-overview-orbit" aria-hidden="true"><span /><span /><span /><ConsoleIcon id="ai-resources" size={42} /></div>
      </section>

      <section className="ea-overview-alert"><ConsoleIcon id="security" /><div><strong>{messages.seatLimitTitle}</strong><p>{formatMessage(messages.seatLimitDescription, { used: formatNumber(152), total: formatNumber(200) })}</p></div><button type="button" onClick={() => onNavigate('seats')}>{messages.manageSeats} <span aria-hidden="true">→</span></button></section>

      <section className="ea-metric-grid" aria-label={messages.keyMetrics}>
        <Metric label={messages.enterpriseMembers} value={formatNumber(286)} detail={formatMessage(messages.addedThisMonth, { count: formatNumber(18) })} icon="accounts" tone="green" />
        <Metric label={messages.assignedSeats} value={`${formatNumber(152)} / ${formatNumber(200)}`} detail={formatMessage(messages.seatUsageRate, { value: formatNumber(76) })} icon="seats" tone="blue" progress={76} />
        <Metric label={messages.monthlyCreditUsage} value={formatNumber(128640)} detail={formatMessage(messages.creditGrowth, { value: formatNumber(12.8, { minimumFractionDigits: 1 }) })} icon="subscription" tone="violet" />
        <Metric label={messages.activeAgents} value={formatNumber(12)} detail={formatMessage(messages.agentsRunning, { count: formatNumber(4) })} icon="agents" tone="orange" />
      </section>

      <div className="ea-overview-grid">
        <section className="ea-panel ea-usage-panel">
          <header className="ea-panel-heading"><div><p className="ea-eyebrow">{messages.usageTrend}</p><h3>{formatMessage(messages.sevenDayUsageTrend, { count: formatNumber(trend.length) })}</h3></div><button className="ea-text-button" type="button" onClick={() => onNavigate('analytics')}>{messages.viewDetails}</button></header>
          <div className="ea-chart-summary"><strong>{formatNumber(92480)}</strong><span>{messages.credits}</span><em>↑ {formatNumber(12.8, { minimumFractionDigits: 1 })}%</em></div>
          <div className="ea-bar-chart" role="img" aria-label={messages.trendAriaLabel}>
            {trend.map((entry, index) => <div className="ea-bar-column" key={entry.date.toISOString()}><div className="ea-bar-track"><span style={{ height: `${entry.value}%` }} className={index === trend.length - 1 ? 'is-current' : ''} /></div><small>{index === trend.length - 1 ? messages.today : formatDate(entry.date, { month: 'numeric', day: 'numeric' })}</small></div>)}
          </div>
        </section>

        <section className="ea-panel ea-subscription-card">
          <header className="ea-panel-heading"><div><p className="ea-eyebrow">{messages.subscription}</p><h3>{messages.subscription}</h3></div><span className="ea-status-badge is-active"><i />{messages.active}</span></header>
          <div className="ea-plan-name"><span className="ea-plan-icon">{messages.planIcon}</span><div><strong>{messages.proPlan}</strong><small>{formatMessage(messages.subscriptionPeriod, { start: subscriptionStart, end: subscriptionEnd })}</small></div></div>
          <dl><div><dt>{messages.seatsRemaining}</dt><dd>{formatNumber(48)}</dd></div><div><dt>{messages.creditsRemaining}</dt><dd>{formatNumber(371360)}</dd></div><div><dt>{messages.driveStorage}</dt><dd>{formatMessage(messages.storageValue, { used: formatNumber(2.4, { minimumFractionDigits: 1 }), total: formatNumber(5) })}</dd></div></dl>
          <button className="ea-button ea-full-button" type="button" onClick={() => onNavigate('subscription')}>{messages.manageSubscription}</button>
        </section>
      </div>

      <div className="ea-overview-grid ea-overview-grid-bottom">
        <section className="ea-panel">
          <header className="ea-panel-heading"><div><p className="ea-eyebrow">{messages.gettingStarted}</p><h3>{messages.setupTitle}</h3></div><span className="ea-panel-count">{formatMessage(messages.setupProgress, { completed: formatNumber(2), total: formatNumber(4) })}</span></header>
          <div className="ea-checklist">
            <ChecklistItem title={messages.importMembers} description={formatMessage(messages.importMembersDescription, { members: formatNumber(286), departments: formatNumber(12) })} complete actionLabel={messages.view} onNavigate={() => onNavigate('accounts')} />
            <ChecklistItem title={messages.assignSeats} description={formatMessage(messages.assignSeatsDescription, { count: formatNumber(152) })} complete actionLabel={messages.view} onNavigate={() => onNavigate('seats')} />
            <ChecklistItem title={messages.configureClient} description={messages.configureClientDescription} actionLabel={messages.configure} onNavigate={() => onNavigate('client-customization')} />
            <ChecklistItem title={messages.createAgent} description={messages.createAgentDescription} actionLabel={messages.configure} onNavigate={() => onNavigate('agents')} />
          </div>
        </section>

        <section className="ea-panel">
          <header className="ea-panel-heading"><div><p className="ea-eyebrow">{messages.recentActivity}</p><h3>{messages.recentActivity}</h3></div><button className="ea-text-button" type="button" onClick={() => onNavigate('admin-logs')}>{messages.allLogs}</button></header>
          <div className="ea-activity-list">
            <Activity avatar={[...messages.memberLinZhiyuan][0] ?? '·'} title={formatMessage(messages.rolePermissionsUpdated, { name: messages.memberLinZhiyuan })} detail={formatMessage(messages.rolePermissionsDetail, { count: formatNumber(14) })} time={{ type: 'minutes', value: 10 }} />
            <Activity avatar={[...messages.automaticSeatAssignment][0] ?? '·'} title={messages.automaticSeatAssignment} detail={formatMessage(messages.automaticSeatDetail, { count: formatNumber(3) })} time={{ type: 'minutes', value: 42 }} />
            <Activity avatar={[...messages.memberSuNian][0] ?? '·'} title={formatMessage(messages.watermarkEnabled, { name: messages.memberSuNian })} detail={messages.watermarkDetail} time={{ type: 'hours', value: 2 }} />
            <Activity avatar={[...messages.agentEngineeringEffectiveness][0] ?? '·'} title={formatMessage(messages.agentVersionPublished, { name: messages.agentEngineeringEffectiveness })} detail={messages.agentVersionDetail} time={{ type: 'yesterday', value: new Date(2026, 10, 27, 18, 30) }} />
          </div>
        </section>
      </div>
    </div>
  );
}

function Metric({ label, value, detail, icon, tone, progress }: { readonly label: string; readonly value: string; readonly detail: string; readonly icon: 'accounts' | 'seats' | 'subscription' | 'agents'; readonly tone: string; readonly progress?: number }) {
  return <article className="ea-metric-card"><div className="ea-metric-top"><span>{label}</span><i className={`ea-metric-icon tone-${tone}`}><ConsoleIcon id={icon} /></i></div><strong>{value}</strong>{progress === undefined ? <small>{detail}</small> : <><div className="ea-mini-progress"><span style={{ width: `${progress}%` }} /></div><small>{detail}</small></>}</article>;
}

function ChecklistItem({ title, description, complete = false, actionLabel, onNavigate }: { readonly title: string; readonly description: string; readonly complete?: boolean; readonly actionLabel: string; readonly onNavigate: () => void }) {
  return <button className="ea-checklist-item" type="button" onClick={onNavigate}><span className={`ea-check-icon${complete ? ' is-complete' : ''}`}>{complete ? '✓' : '→'}</span><span><strong>{title}</strong><small>{description}</small></span><span className="ea-checklist-action">{actionLabel}</span></button>;
}

function Activity({ avatar, title, detail, time }: { readonly avatar: string; readonly title: string; readonly detail: string; readonly time: ActivityTime }) {
  const { locale, formatNumber, formatDate } = useConsoleLocale();
  const messages: OverviewMessages = locale === 'zh-CN' ? overviewZhCn : overviewEnUs;
  const timeLabel = time.type === 'minutes'
    ? formatMessage(messages.minutesAgo, { count: formatNumber(time.value) })
    : time.type === 'hours'
      ? formatMessage(messages.hoursAgo, { count: formatNumber(time.value) })
      : formatMessage(messages.yesterdayAt, { time: formatDate(time.value, { hour: '2-digit', minute: '2-digit', hour12: false }) });
  return <div className="ea-activity-item"><span className="ea-activity-avatar">{avatar}</span><div><strong>{title}</strong><p>{detail}</p></div><time>{timeLabel}</time></div>;
}
