import type { ConsolePageId, ConsolePort } from '@sdkwork/enterprise-admin-pc-core';
import { ConsoleIcon } from '../components/ConsoleIcon.js';
import { CollectionPage } from '../components/CollectionPage.js';
import { useConsoleLocale } from '../components/ConsoleLocaleContext.js';
import { getConsoleCollection } from '../data/collectionDefinitions.js';
import { localizeResolvedConsoleNavigation } from '../navigation.js';
import { dashboardEnUs } from '../i18n/en-US/enterprise/dashboard/page.ts';
import { dashboardZhCn } from '../i18n/zh-CN/enterprise/dashboard/page.ts';

type DashboardMessages = { readonly [Key in keyof typeof dashboardZhCn]: string };
type UsageScope = 'member' | 'organization' | 'application';

interface NavigateProps { readonly onNavigate: (pageId: ConsolePageId) => void }
interface UsageRow {
  readonly name: string;
  readonly owner: string;
  readonly memberCount: number | null;
  readonly credits: number;
  readonly tasks: number;
}

function formatMessage(template: string, values: Readonly<Record<string, string>>): string {
  return Object.entries(values).reduce((message, [key, value]) => message.replaceAll(`{${key}}`, value), template);
}

export function SeatsPage({ onNavigate, port }: NavigateProps & { readonly port: ConsolePort }) {
  const { locale, formatNumber } = useConsoleLocale();
  const messages: DashboardMessages = locale === 'zh-CN' ? dashboardZhCn : dashboardEnUs;
  const seatDepartments: readonly (readonly [string, number, number])[] = [
    [messages.departmentProductTechnology, 68, 80], [messages.departmentMarketingBrand, 24, 30],
    [messages.departmentCustomerSuccess, 21, 25], [messages.departmentDataDesign, 18, 25],
    [messages.departmentFunctionalSupport, 21, 40],
  ];
  return (
    <div className="ea-page-stack">
      <section className="ea-page-intro ea-page-intro-row"><div><p className="ea-eyebrow">{messages.seatsEyebrow}</p><h2>{messages.seatsTitle}</h2><p>{messages.seatsDescription}</p></div><div className="ea-page-actions"><button className="ea-button" type="button" onClick={() => onNavigate('orders')}>{messages.expansionHistory}</button><button className="ea-button is-primary" type="button" onClick={() => onNavigate('accounts')}>{messages.addMember}</button></div></section>
      <section className="ea-metric-grid ea-metric-grid-four">
        <article className="ea-metric-card"><span>{messages.totalSeats}</span><strong>{formatNumber(200)}</strong><small>{messages.flagshipLicense}</small></article>
        <article className="ea-metric-card"><span>{messages.assigned}</span><strong>{formatNumber(152)}</strong><small>{formatMessage(messages.departmentCount, { count: formatNumber(12) })}</small></article>
        <article className="ea-metric-card"><span>{messages.remainingAvailable}</span><strong className="ea-text-green">{formatNumber(48)}</strong><small>{messages.availableAnytime}</small></article>
        <article className="ea-metric-card"><span>{messages.reclaimedThisMonth}</span><strong>{formatNumber(7)}</strong><small>{formatMessage(messages.autoReclaimed, { count: formatNumber(4) })}</small></article>
      </section>
      <section className="ea-panel">
        <header className="ea-panel-heading"><div><h3>{messages.departmentAllocation}</h3><p>{messages.assignmentPolicy}</p></div><button className="ea-button" type="button" onClick={() => document.getElementById('seat-assignments')?.scrollIntoView({ behavior: 'smooth' })}>{messages.viewAllAssignments}</button></header>
        <div className="ea-seat-departments">
          {seatDepartments.map(([name, used, total]) => <div className="ea-seat-row" key={name}><span>{name}</span><div><i style={{ width: `${used / total * 100}%` }} /></div><strong>{formatNumber(used)} / {formatNumber(total)}</strong></div>)}
        </div>
      </section>
      <section className="ea-panel ea-panel-muted"><div><h3>{messages.reclaimIdleSeats}</h3><p>{formatMessage(messages.reclaimDescription, { days: formatNumber(30) })}</p></div><button className="ea-button" type="button" onClick={() => document.getElementById('seat-assignments')?.scrollIntoView({ behavior: 'smooth' })}>{messages.viewAssignmentDetails}</button></section>
      <div id="seat-assignments"><CollectionPage definition={getConsoleCollection('seat-members')} port={port} /></div>
    </div>
  );
}

export function SubscriptionPage({ onNavigate }: NavigateProps) {
  const { locale, formatNumber, formatDate } = useConsoleLocale();
  const messages: DashboardMessages = locale === 'zh-CN' ? dashboardZhCn : dashboardEnUs;
  const dateOptions: Intl.DateTimeFormatOptions = { year: 'numeric', month: 'short', day: 'numeric' };
  const storageUsed = formatNumber(2.4, { minimumFractionDigits: 1 });
  return (
    <div className="ea-page-stack">
      <section className="ea-page-intro ea-page-intro-row"><div><p className="ea-eyebrow">{messages.subscriptionEyebrow}</p><h2>{messages.subscriptionTitle}</h2><p>{messages.subscriptionDescription}</p></div><button className="ea-button is-primary" type="button" onClick={() => onNavigate('orders')}>{messages.viewOrders}</button></section>
      <section className="ea-current-plan">
        <div><span className="ea-plan-icon is-large">{messages.planIcon}</span><div><p className="ea-eyebrow">{messages.currentPlan}</p><h3>{messages.flagshipPlan}</h3><p>{formatMessage(messages.validUntil, { date: formatDate(new Date(2027, 9, 31), dateOptions) })}</p></div></div>
        <div className="ea-plan-actions"><span className="ea-status-badge is-active"><i />{messages.active}</span><button className="ea-button" type="button" onClick={() => onNavigate('seats')}>{messages.manageSeats}</button><button className="ea-button is-primary" type="button" onClick={() => onNavigate('orders')}>{messages.expandOrRenew}</button></div>
      </section>
      <section className="ea-metric-grid ea-metric-grid-four">
        <article className="ea-metric-card"><span>{messages.remainingSeats}</span><strong>{formatNumber(48)}</strong><small>{formatMessage(messages.seatTotal, { count: formatNumber(200) })}</small></article>
        <article className="ea-metric-card"><span>{messages.remainingCredits}</span><strong>{formatNumber(371360)}</strong><small>{formatMessage(messages.monthlyCredits, { count: formatNumber(500000) })}</small></article>
        <article className="ea-metric-card"><span>{messages.storageUsed}</span><strong>{storageUsed} TB</strong><small>{formatMessage(messages.storageTotal, { value: formatNumber(5) })}</small></article>
        <article className="ea-metric-card"><span>{messages.nextBillingDate}</span><strong>{formatDate(new Date(2027, 9, 1), dateOptions)}</strong><small>{messages.annualSubscription}</small></article>
      </section>
      <section className="ea-panel"><header className="ea-panel-heading"><div><h3>{messages.monthlyResourceUsage}</h3><p>{formatMessage(messages.usagePeriod, { start: formatDate(new Date(2026, 10, 1), dateOptions), end: formatDate(new Date(2026, 10, 30), dateOptions) })}</p></div><button className="ea-text-button" type="button" onClick={() => onNavigate('usage-details')}>{messages.viewDetails}</button></header><div className="ea-resource-list"><ResourceRow label={messages.sharedCredits} used={128640} total={500000} unit={messages.creditsUnit} /><ResourceRow label={messages.enterpriseAgentCalls} used={42800} total={100000} unit={messages.callsUnit} /><ResourceRow label={messages.driveStorage} used={2.4} total={5} unit="TB" /><ResourceRow label={messages.administratorAccounts} used={6} total={20} unit={messages.accountsUnit} /></div></section>
      <section className="ea-plan-grid">
        <PlanCard name={messages.teamPlan} description={messages.teamPlanDescription} price={formatNumber(299, { style: 'currency', currency: 'CNY', maximumFractionDigits: 0 })} seats={formatMessage(messages.teamPlanSeats, { count: formatNumber(50) })} features={[messages.basicModels, formatMessage(messages.monthlyCreditAllowance, { count: formatNumber(100000) }), formatMessage(messages.driveAllowance, { value: formatNumber(5) })]} current={false} onSelect={() => onNavigate('orders')} />
        <PlanCard name={messages.proPlan} description={messages.proPlanDescription} price={messages.customPrice} seats={formatMessage(messages.proPlanSeats, { count: formatNumber(200) })} features={[messages.allModels, formatMessage(messages.monthlyCreditAllowance, { count: formatNumber(500000) }), messages.agentsAndConnectors]} current onSelect={() => onNavigate('orders')} />
        <PlanCard name={messages.dedicatedPlan} description={messages.dedicatedPlanDescription} price={messages.contactSalesPrice} seats={messages.unlimitedSeats} features={[messages.dedicatedModels, messages.privateDeployment, messages.enterpriseCompliance]} current={false} onSelect={() => onNavigate('orders')} />
      </section>
    </div>
  );
}

function ResourceRow({ label, used, total, unit }: { readonly label: string; readonly used: number; readonly total: number; readonly unit: string }) {
  const { formatNumber } = useConsoleLocale();
  return <div className="ea-resource-row"><div><strong>{label}</strong><span>{formatNumber(used, { maximumFractionDigits: 1 })} / {formatNumber(total)} {unit}</span></div><div className="ea-resource-track"><span style={{ width: `${Math.min(100, used / total * 100)}%` }} /></div></div>;
}

function PlanCard({ name, description, price, seats, features, current, onSelect }: { readonly name: string; readonly description: string; readonly price: string; readonly seats: string; readonly features: readonly string[]; readonly current: boolean; readonly onSelect: () => void }) {
  const { locale } = useConsoleLocale();
  const messages: DashboardMessages = locale === 'zh-CN' ? dashboardZhCn : dashboardEnUs;
  return <article className={`ea-plan-card${current ? ' is-current' : ''}`}><header><div><h3>{name}</h3><p>{description}</p></div>{current ? <span className="ea-preview-badge">{messages.currentPlan}</span> : null}</header><strong className="ea-plan-price">{price}</strong><span className="ea-plan-seats">{seats}</span><ul>{features.map((feature) => <li key={feature}>{feature}</li>)}</ul><button className={`ea-button${current ? '' : ' is-primary'}`} type="button" onClick={onSelect}>{current ? messages.managePlan : messages.contactSales}</button></article>;
}

export function ObservabilityPage({ onNavigate }: NavigateProps) {
  const { locale, formatNumber } = useConsoleLocale();
  const messages: DashboardMessages = locale === 'zh-CN' ? dashboardZhCn : dashboardEnUs;
  const percent = (value: number, digits = 1): string => formatNumber(value, { minimumFractionDigits: digits, maximumFractionDigits: digits });
  return (
    <div className="ea-page-stack">
      <section className="ea-page-intro ea-page-intro-row"><div><p className="ea-eyebrow">{messages.observabilityEyebrow}</p><h2>{messages.observabilityTitle}</h2><p>{messages.observabilityDescription}</p></div><button className="ea-button" type="button" onClick={() => onNavigate('conversation-logs')}>{messages.viewConversationLogs}</button></section>
      <section className="ea-metric-grid ea-metric-grid-four"><article className="ea-metric-card"><span>{messages.requestsToday}</span><strong>{formatNumber(24892)}</strong><small className="ea-text-green">{formatMessage(messages.increase, { value: percent(8.2) })}</small></article><article className="ea-metric-card"><span>{messages.averageResponseTime}</span><strong>{percent(1.42, 2)}s</strong><small>P95 · {percent(3.86, 2)}s</small></article><article className="ea-metric-card"><span>{messages.successRate}</span><strong>{percent(99.82, 2)}%</strong><small>{formatMessage(messages.lastHours, { count: formatNumber(24) })}</small></article><article className="ea-metric-card"><span>{messages.abnormalCalls}</span><strong>{formatNumber(45)}</strong><small>{formatMessage(messages.retriedCount, { count: formatNumber(38) })}</small></article></section>
      <div className="ea-overview-grid"><section className="ea-panel"><header className="ea-panel-heading"><div><h3>{messages.callVolumeTrend}</h3><p>{messages.hourlyCalls}</p></div><span className="ea-panel-count">{messages.realtime}</span></header><div className="ea-line-chart" role="img" aria-label={messages.trendAriaLabel}><svg viewBox="0 0 600 200" preserveAspectRatio="none"><defs><linearGradient id="eaArea" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="var(--ea-accent)" stopOpacity=".28" /><stop offset="100%" stopColor="var(--ea-accent)" stopOpacity="0" /></linearGradient></defs><path d="M0 170 C40 165 60 120 100 130 S160 160 200 115 S260 55 300 80 S360 120 400 65 S460 90 500 35 S560 45 600 20 L600 200 L0 200Z" fill="url(#eaArea)" /><path d="M0 170 C40 165 60 120 100 130 S160 160 200 115 S260 55 300 80 S360 120 400 65 S460 90 500 35 S560 45 600 20" fill="none" stroke="var(--ea-accent)" strokeWidth="3" /></svg></div></section><ServiceHealth /></div>
      <section className="ea-panel"><header className="ea-panel-heading"><div><h3>{messages.agentRuntimeStatus}</h3><p>{formatMessage(messages.runtimeSummary, { count: formatNumber(24) })}</p></div><button className="ea-text-button" type="button" onClick={() => onNavigate('agents')}>{messages.manageAgents}</button></header><div className="ea-health-grid">{[messages.agentEngineeringEffectiveness, messages.agentBusinessAnalytics, messages.agentCustomerSuccess, messages.agentEnterpriseKnowledge].map((name) => <div key={name}><span className="ea-health-dot" /><strong>{name}</strong><small>{messages.runningNormally}</small><em>{percent(99.9)}%</em></div>)}</div></section>
    </div>
  );
}

function ServiceHealth() {
  const { locale, formatNumber } = useConsoleLocale();
  const messages: DashboardMessages = locale === 'zh-CN' ? dashboardZhCn : dashboardEnUs;
  const services: readonly (readonly [string, number])[] = [
    [messages.serviceIdentity, 12], [messages.serviceModelGateway, 86], [messages.serviceKnowledgeBase, 34],
    [messages.serviceObjectStorage, 21], [messages.serviceMessageQueue, 18],
  ];
  return <section className="ea-panel"><header className="ea-panel-heading"><div><h3>{messages.serviceHealth}</h3><p>{messages.enterpriseServiceStatus}</p></div></header><div className="ea-service-list">{services.map(([name, latency]) => <div key={name}><span className="ea-health-dot" /><strong>{name}</strong><small>{formatNumber(latency)}ms</small></div>)}</div></section>;
}

export function DownloadsPage() {
  const { locale, formatNumber } = useConsoleLocale();
  const messages: DashboardMessages = locale === 'zh-CN' ? dashboardZhCn : dashboardEnUs;
  const platforms = [
    { id: 'windows', name: 'Windows', detail: messages.windowsRequirement, version: 'v2.8.0', size: `${formatNumber(128)} MB` },
    { id: 'macos', name: 'macOS', detail: messages.macosRequirement, version: 'v2.8.0', size: `${formatNumber(142)} MB` },
    { id: 'ios', name: 'iOS', detail: messages.iosRequirement, version: 'v2.8.0', size: messages.appStore },
    { id: 'android', name: 'Android', detail: messages.androidRequirement, version: 'v2.8.0', size: `${formatNumber(86)} MB` },
  ];
  return (
    <div className="ea-page-stack">
      <section className="ea-download-hero"><p className="ea-eyebrow">{messages.downloadsEyebrow}</p><h2>{messages.downloadsTitle}</h2><p>{messages.downloadsDescription}</p><div className="ea-download-primary"><button className="ea-button is-primary" type="button" onClick={() => window.alert(messages.windowsDownloadUnavailable)}>{messages.downloadWindows}</button><span>{messages.recommendedWindows}</span></div></section>
      <section className="ea-download-grid">{platforms.map((platform) => <article className="ea-panel ea-platform-card" key={platform.name}><span className="ea-platform-icon">{platform.id === 'windows' ? <WindowsIcon /> : platform.id === 'macos' || platform.id === 'ios' ? <AppleIcon /> : <AndroidIcon />}</span><h3>{platform.name}</h3><p>{platform.detail}</p><div><span>{platform.version}</span><span>{platform.size}</span></div><button className="ea-button ea-full-button" type="button" onClick={() => window.alert(formatMessage(messages.platformDownloadUnavailable, { platform: platform.name }))}>{messages.getClient}</button></article>)}</section>
      <section className="ea-panel ea-panel-muted"><div><h3>{messages.bulkDeployment}</h3><p>{messages.bulkDeploymentDescription}</p></div><button className="ea-button" type="button" onClick={() => window.alert(messages.deploymentGuideUnavailable)}>{messages.viewDeploymentGuide}</button></section>
    </div>
  );
}

function WindowsIcon() { return <svg width="28" height="28" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M2 4.5 10.5 3v8H2zm9.5-1.8L22 1v10h-10.5zM2 12.5h8.5v8L2 19zm9.5 0H22v10l-10.5-1.8z" /></svg>; }
function AppleIcon() { return <svg width="30" height="30" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M16.7 12.8c0-2.3 1.9-3.4 2-3.5-1.1-1.6-2.8-1.8-3.4-1.8-1.5-.1-2.8.9-3.6.9-.7 0-1.9-.9-3.1-.8-1.6 0-3.1.9-3.9 2.3-1.7 2.8-.4 7 1.2 9.3.8 1.1 1.7 2.3 2.9 2.2 1.2 0 1.6-.7 3-.7s1.8.7 3 .7 2-1.1 2.8-2.2c.9-1.3 1.3-2.6 1.3-2.7-.1 0-2.2-.9-2.2-3.7ZM14 5.8c.6-.8 1.1-1.9 1-3-.9 0-2.1.6-2.8 1.4-.6.7-1.2 1.8-1 2.9 1.1.1 2.1-.5 2.8-1.3Z" /></svg>; }
function AndroidIcon() { return <svg width="30" height="30" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="m7.1 4.5 1.2-2 1.2.7-1.2 2zm7.4 0 1.2-2 1.2.7-1.2 2zM4 7h16v11H4zm3 2v7h2V9zm8 0v7h2V9zM2 9h2v7H2zm18 0h2v7h-2zM8 20h2v2H8zm6 0h2v2h-2z" /></svg>; }

export function AnalyticsPage({ onNavigate }: NavigateProps) {
  const { locale, formatNumber } = useConsoleLocale();
  const messages: DashboardMessages = locale === 'zh-CN' ? dashboardZhCn : dashboardEnUs;
  const rows: readonly (readonly [string, number, number, number])[] = [
    [messages.departmentProductTechnology, 58420, 286, 64.2], [messages.departmentMarketingBrand, 24180, 42, 38.6],
    [messages.departmentCustomerSuccess, 18640, 35, 31.8], [messages.departmentDataDesign, 16220, 29, 29.4],
    [messages.departmentFunctionalSupport, 11180, 54, 18.2],
  ];
  const percent = (value: number): string => formatNumber(value, { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  return (
    <div className="ea-page-stack">
      <section className="ea-page-intro ea-page-intro-row"><div><p className="ea-eyebrow">{messages.analyticsEyebrow}</p><h2>{messages.analyticsTitle}</h2><p>{messages.analyticsDescription}</p></div><button className="ea-button" type="button" onClick={() => onNavigate('analytics-details')}>{messages.viewDetailedData}</button></section>
      <section className="ea-metric-grid ea-metric-grid-four"><article className="ea-metric-card"><span>{messages.activeMembers}</span><strong>{formatNumber(218)}</strong><small>{formatMessage(messages.activityRate, { value: percent(76.2) })}</small></article><article className="ea-metric-card"><span>{messages.aiTasks}</span><strong>{formatNumber(18642)}</strong><small>{formatMessage(messages.comparedWithLastMonth, { value: percent(18.4) })}</small></article><article className="ea-metric-card"><span>{messages.averageTimeSaved}</span><strong>{percent(3.6)}h</strong><small>{messages.perPersonPerWeek}</small></article><article className="ea-metric-card"><span>{messages.estimatedCostSaved}</span><strong>{formatNumber(286400, { style: 'currency', currency: 'CNY', maximumFractionDigits: 0 })}</strong><small>{messages.thisMonth}</small></article></section>
      <div className="ea-overview-grid"><section className="ea-panel"><header className="ea-panel-heading"><div><h3>{messages.departmentRanking}</h3><p>{messages.rankingDescription}</p></div></header><div className="ea-ranking">{rows.map(([name, credits, members, rate], index) => <div key={name}><span className="ea-rank-number">{formatNumber(index + 1, { minimumIntegerDigits: 2 })}</span><div><strong>{name}</strong><small>{formatMessage(messages.membersUnit, { count: formatNumber(members) })} · {formatMessage(messages.rankingActivityRate, { value: percent(rate) })}</small><i style={{ width: `${100 - index * 15}%` }} /></div><b>{formatNumber(credits)}</b></div>)}</div></section><section className="ea-panel ea-insight-card"><p className="ea-eyebrow">{messages.aiInsight}</p><ConsoleIcon id="ai-resources" size={34} /><h3>{messages.insightTitle}</h3><p>{formatMessage(messages.insightDescription, { taskShare: formatNumber(42), hours: percent(5.2) })}</p><button className="ea-button" type="button" onClick={() => onNavigate('usage-details')}>{messages.viewUsageComposition}</button></section></div>
    </div>
  );
}

export function AnalyticsDetailsPage() {
  const { locale, formatNumber } = useConsoleLocale();
  const messages: DashboardMessages = locale === 'zh-CN' ? dashboardZhCn : dashboardEnUs;
  const navigation = localizeResolvedConsoleNavigation('analytics-details', locale);
  const rows: readonly UsageRow[] = [
    { name: messages.memberLinZhiyuan, owner: messages.departmentProductTechnology, memberCount: null, credits: 12840, tasks: 86 },
    { name: messages.memberZhouZiang, owner: messages.departmentEngineeringEnablement, memberCount: null, credits: 9460, tasks: 72 },
    { name: messages.memberChenYutong, owner: messages.departmentMarketingBrand, memberCount: null, credits: 6920, tasks: 48 },
    { name: messages.memberXuQinghe, owner: messages.departmentDataPlatform, memberCount: null, credits: 5180, tasks: 39 },
  ];
  return (
    <div className="ea-page-stack">
      <section className="ea-page-intro"><p className="ea-eyebrow">{messages.analyticsEyebrow}</p><h2>{navigation.item.label}</h2><p>{navigation.item.description}</p></section>
      <section className="ea-metric-grid ea-metric-grid-four">
        <article className="ea-metric-card"><span>{messages.activeUsers}</span><strong>{formatNumber(218)}</strong><small>{formatMessage(messages.activityRate, { value: formatNumber(76.2, { minimumFractionDigits: 1, maximumFractionDigits: 1 }) })}</small></article>
        <article className="ea-metric-card"><span>{messages.aiTasks}</span><strong>{formatNumber(18642)}</strong><small>{formatMessage(messages.comparedWithLastMonth, { value: formatNumber(18.4, { minimumFractionDigits: 1, maximumFractionDigits: 1 }) })}</small></article>
        <article className="ea-metric-card"><span>{messages.monthlyCreditUsage}</span><strong>{formatNumber(128640)}</strong><small>{messages.thisMonth}</small></article>
        <article className="ea-metric-card"><span>{messages.averageTimeSaved}</span><strong>{formatNumber(3.6, { minimumFractionDigits: 1, maximumFractionDigits: 1 })}h</strong><small>{messages.perPersonPerWeek}</small></article>
      </section>
      <section className="ea-panel ea-table-panel"><div className="ea-table-scroll"><table className="ea-table"><thead><tr><th>{messages.member}</th><th>{messages.scope}</th><th>{messages.creditUsage}</th><th>{messages.taskColumn}</th></tr></thead><tbody>{rows.map((row) => <tr key={row.name}><td><span className="ea-table-title">{row.name}</span></td><td>{row.owner}</td><td><strong>{formatNumber(row.credits)}</strong></td><td>{formatNumber(row.tasks)} {messages.tasksUnit}</td></tr>)}</tbody></table></div></section>
    </div>
  );
}

export function AccountEgressPage() {
  const { locale } = useConsoleLocale();
  const messages: DashboardMessages = locale === 'zh-CN' ? dashboardZhCn : dashboardEnUs;
  return <div className="ea-page-stack"><section className="ea-page-intro"><p className="ea-eyebrow">{messages.networkSecurity}</p><h2>{messages.serverEgressIp}</h2><p>{messages.egressDescription}</p></section><section className="ea-panel ea-ip-list"><div><span className="ea-ip-icon"><ConsoleIcon id="open-platform" size={20} /></span><div><strong>{messages.primaryEgress}</strong><p>203.0.113.24</p></div><span className="ea-status-badge is-active">{messages.enabled}</span></div><div><span className="ea-ip-icon"><ConsoleIcon id="open-platform" size={20} /></span><div><strong>{messages.backupEgress}</strong><p>203.0.113.25</p></div><span className="ea-status-badge is-active">{messages.enabled}</span></div></section><section className="ea-message is-warning"><strong>{messages.configurationNotice}</strong><p>{messages.configurationNoticeDescription}</p></section></div>;
}

export function ClientCapabilitiesPage() {
  const { locale } = useConsoleLocale();
  const messages: DashboardMessages = locale === 'zh-CN' ? dashboardZhCn : dashboardEnUs;
  const items = [
    { title: messages.brandCustomization, description: messages.brandCustomizationDescription, page: 'client-customization' },
    { title: messages.navigationAndLanding, description: messages.navigationAndLandingDescription, page: 'client-landing' },
    { title: messages.securityAndWatermark, description: messages.securityAndWatermarkDescription, page: 'client-security' },
    { title: messages.featureRollout, description: messages.featureRolloutDescription, page: 'client-features' },
  ] as const;
  return <div className="ea-page-stack"><section className="ea-page-intro"><p className="ea-eyebrow">{messages.clientCapabilities}</p><h2>{messages.clientCapabilitiesTitle}</h2><p>{messages.clientCapabilitiesDescription}</p></section><section className="ea-component-grid">{items.map((item) => <article className="ea-panel ea-capability-card" key={item.page}><span className="ea-capability-icon"><ConsoleIcon id="client-config" /></span><h3>{item.title}</h3><p>{item.description}</p><a href={`#/${item.page}`}>{messages.configureNow}</a></article>)}</section></div>;
}

export function MemberUsagePage(props: NavigateProps) {
  return <UsageBreakdownPage {...props} scope="member" />;
}

export function OrganizationUsagePage(props: NavigateProps) {
  return <UsageBreakdownPage {...props} scope="organization" />;
}

export function ApplicationUsagePage(props: NavigateProps) {
  return <UsageBreakdownPage {...props} scope="application" />;
}

export function UsageBreakdownPage({ onNavigate, scope }: NavigateProps & { readonly scope: UsageScope }) {
  const { locale, formatNumber } = useConsoleLocale();
  const messages: DashboardMessages = locale === 'zh-CN' ? dashboardZhCn : dashboardEnUs;
  const rows: readonly UsageRow[] = scope === 'member' ? [
    { name: messages.memberLinZhiyuan, owner: messages.departmentProductTechnology, memberCount: null, credits: 12840, tasks: 86 },
    { name: messages.memberZhouZiang, owner: messages.departmentEngineeringEnablement, memberCount: null, credits: 9460, tasks: 72 },
    { name: messages.memberChenYutong, owner: messages.departmentMarketingBrand, memberCount: null, credits: 6920, tasks: 48 },
    { name: messages.memberXuQinghe, owner: messages.departmentDataPlatform, memberCount: null, credits: 5180, tasks: 39 },
  ] : scope === 'organization' ? [
    { name: messages.departmentProductTechnology, owner: '', memberCount: 286, credits: 58420, tasks: 4218 },
    { name: messages.departmentMarketingBrand, owner: '', memberCount: 42, credits: 24180, tasks: 1862 },
    { name: messages.departmentCustomerSuccess, owner: '', memberCount: 35, credits: 18640, tasks: 1204 },
    { name: messages.departmentDataDesign, owner: '', memberCount: 29, credits: 16220, tasks: 986 },
  ] : [
    { name: messages.agentEngineeringEffectiveness, owner: messages.scopeEngineering, memberCount: null, credits: 28420, tasks: 3218 },
    { name: messages.agentEnterpriseKnowledge, owner: messages.scopeEveryone, memberCount: null, credits: 22180, tasks: 2862 },
    { name: messages.agentBusinessAnalytics, owner: messages.departmentStrategyOperations, memberCount: null, credits: 18640, tasks: 1204 },
    { name: messages.agentCustomerSuccess, owner: messages.departmentCustomerSuccess, memberCount: null, credits: 16220, tasks: 986 },
  ];
  const title = scope === 'member' ? messages.memberUsageTitle : scope === 'organization' ? messages.organizationUsageTitle : messages.applicationUsageTitle;
  const description = scope === 'member' ? messages.memberUsageDescription : scope === 'organization' ? messages.organizationUsageDescription : messages.applicationUsageDescription;
  const subject = scope === 'member' ? messages.member : scope === 'organization' ? messages.organization : messages.application;
  const percent = (value: number): string => formatNumber(value, { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  return <div className="ea-page-stack"><section className="ea-page-intro ea-page-intro-row"><div><p className="ea-eyebrow">{messages.usageEyebrow}</p><h2>{title}</h2><p>{description}</p></div><button className="ea-button" type="button" onClick={() => onNavigate('usage-details')}>{messages.viewIndividualDetails}</button></section><section className="ea-metric-grid ea-metric-grid-four"><article className="ea-metric-card"><span>{messages.monthlyCreditUsage}</span><strong>{formatNumber(128640)}</strong><small>{formatMessage(messages.comparedWithLastMonth, { value: percent(12.8) })}</small></article><article className="ea-metric-card"><span>{messages.aiTasks}</span><strong>{formatNumber(18642)}</strong><small>{formatMessage(messages.comparedWithLastMonth, { value: percent(18.4) })}</small></article><article className="ea-metric-card"><span>{messages.activeUsers}</span><strong>{formatNumber(218)}</strong><small>{formatMessage(messages.activityRate, { value: percent(76.2) })}</small></article><article className="ea-metric-card"><span>{messages.perCapitaUsage}</span><strong>{formatNumber(590)}</strong><small>{messages.creditsPerPerson}</small></article></section><section className="ea-panel ea-table-panel"><div className="ea-table-scroll"><table className="ea-table"><thead><tr><th>{subject}</th><th>{messages.scope}</th><th>{messages.creditUsage}</th><th>{messages.taskColumn}</th><th>{messages.trend}</th></tr></thead><tbody>{rows.map((row) => <tr key={row.name}><td><span className="ea-table-title">{row.name}</span></td><td>{row.memberCount === null ? row.owner : formatMessage(messages.membersUnit, { count: formatNumber(row.memberCount) })}</td><td><strong>{formatNumber(row.credits)}</strong></td><td>{formatNumber(row.tasks)} {messages.tasksUnit}</td><td><span className="ea-trend-up">{formatMessage(messages.trendUp, { value: percent(12.8) })}</span></td></tr>)}</tbody></table></div></section></div>;
}
