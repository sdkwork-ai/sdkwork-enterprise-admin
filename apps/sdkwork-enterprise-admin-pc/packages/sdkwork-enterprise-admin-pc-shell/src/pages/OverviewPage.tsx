import type { ConsolePageId } from '@sdkwork/enterprise-admin-pc-core';
import { ConsoleIcon } from '../components/ConsoleIcon.js';

interface OverviewPageProps {
  readonly onNavigate: (pageId: ConsolePageId) => void;
}

const trend = [
  { label: '11/22', value: 48 }, { label: '11/23', value: 64 }, { label: '11/24', value: 57 },
  { label: '11/25', value: 78 }, { label: '11/26', value: 69 }, { label: '11/27', value: 88 }, { label: '今天', value: 96 },
];

export function OverviewPage({ onNavigate }: OverviewPageProps) {
  return (
    <div className="ea-page-stack ea-overview">
      <section className="ea-overview-hero">
        <div><p className="ea-eyebrow">GOOD MORNING, LIN</p><h2>上午好，林知远</h2><p>企业运行平稳。今天有 3 项待办需要你的关注。</p><div className="ea-hero-actions"><button className="ea-button is-primary" type="button" onClick={() => onNavigate('accounts')}>管理成员</button><button className="ea-button is-hero" type="button" onClick={() => onNavigate('analytics')}>查看效能报告</button></div></div>
        <div className="ea-overview-orbit" aria-hidden="true"><span /><span /><span /><ConsoleIcon id="ai-resources" size={42} /></div>
      </section>

      <section className="ea-overview-alert"><ConsoleIcon id="security" /><div><strong>企业席位即将达到使用上限</strong><p>已分配 152 / 200 个席位，建议提前规划扩容。</p></div><button type="button" onClick={() => onNavigate('seats')}>管理席位 <span aria-hidden="true">→</span></button></section>

      <section className="ea-metric-grid" aria-label="企业关键指标">
        <Metric label="企业成员" value="286" detail="本月新增 18 人" icon="accounts" tone="green" />
        <Metric label="已分配席位" value="152 / 200" detail="使用率 76%" icon="seats" tone="blue" progress={76} />
        <Metric label="本月 Credit 用量" value="128,640" detail="较上月增长 12.8%" icon="subscription" tone="violet" />
        <Metric label="活跃智能体" value="12" detail="4 个正在运行" icon="agents" tone="orange" />
      </section>

      <div className="ea-overview-grid">
        <section className="ea-panel ea-usage-panel">
          <header className="ea-panel-heading"><div><p className="ea-eyebrow">USAGE TREND</p><h3>近 7 天 AI 使用趋势</h3></div><button className="ea-text-button" type="button" onClick={() => onNavigate('analytics')}>查看详情 →</button></header>
          <div className="ea-chart-summary"><strong>92,480</strong><span>Credits</span><em>↑ 12.8%</em></div>
          <div className="ea-bar-chart" role="img" aria-label="近七天 AI 使用量整体呈上升趋势">
            {trend.map((entry, index) => <div className="ea-bar-column" key={entry.label}><div className="ea-bar-track"><span style={{ height: `${entry.value}%` }} className={index === trend.length - 1 ? 'is-current' : ''} /></div><small>{entry.label}</small></div>)}
          </div>
        </section>

        <section className="ea-panel ea-subscription-card">
          <header className="ea-panel-heading"><div><p className="ea-eyebrow">SUBSCRIPTION</p><h3>企业订阅</h3></div><span className="ea-status-badge is-active"><i />生效中</span></header>
          <div className="ea-plan-name"><span className="ea-plan-icon">旗舰</span><div><strong>SDKWork 旗舰版</strong><small>2026-11-01 至 2027-10-31</small></div></div>
          <dl><div><dt>剩余席位</dt><dd>48</dd></div><div><dt>剩余 Credit</dt><dd>371,360</dd></div><div><dt>网盘空间</dt><dd>2.4 / 5 TB</dd></div></dl>
          <button className="ea-button ea-full-button" type="button" onClick={() => onNavigate('subscription')}>管理订阅与用量</button>
        </section>
      </div>

      <div className="ea-overview-grid ea-overview-grid-bottom">
        <section className="ea-panel">
          <header className="ea-panel-heading"><div><p className="ea-eyebrow">GETTING STARTED</p><h3>快速完成企业配置</h3></div><span className="ea-panel-count">2 / 4 已完成</span></header>
          <div className="ea-checklist">
            <ChecklistItem title="导入企业成员" description="已同步 286 位成员与 12 个部门" complete onNavigate={() => onNavigate('accounts')} />
            <ChecklistItem title="分配企业席位" description="已为 152 位成员分配旗舰版席位" complete onNavigate={() => onNavigate('seats')} />
            <ChecklistItem title="配置客户端与品牌" description="设置默认落地页、品牌与安全水印" onNavigate={() => onNavigate('client-customization')} />
            <ChecklistItem title="创建企业智能体" description="连接企业知识并发布首个智能体" onNavigate={() => onNavigate('agents')} />
          </div>
        </section>

        <section className="ea-panel">
          <header className="ea-panel-heading"><div><p className="ea-eyebrow">RECENT ACTIVITY</p><h3>最近动态</h3></div><button className="ea-text-button" type="button" onClick={() => onNavigate('admin-logs')}>全部日志 →</button></header>
          <div className="ea-activity-list">
            <Activity avatar="林" title="林知远 更新了角色权限" detail="部门管理员 · 14 项权限" time="10 分钟前" />
            <Activity avatar="系" title="系统完成了席位自动分配" detail="研发效能部新增 3 个席位" time="42 分钟前" />
            <Activity avatar="苏" title="苏念 启用了客户端水印" detail="桌面端全局水印" time="2 小时前" />
            <Activity avatar="研" title="研发效能助手 发布了新版本" detail="v2.8 · 新增测试生成能力" time="昨天 18:30" />
          </div>
        </section>
      </div>
    </div>
  );
}

function Metric({ label, value, detail, icon, tone, progress }: { readonly label: string; readonly value: string; readonly detail: string; readonly icon: 'accounts' | 'seats' | 'subscription' | 'agents'; readonly tone: string; readonly progress?: number }) {
  return <article className="ea-metric-card"><div className="ea-metric-top"><span>{label}</span><i className={`ea-metric-icon tone-${tone}`}><ConsoleIcon id={icon} /></i></div><strong>{value}</strong>{progress === undefined ? <small>{detail}</small> : <><div className="ea-mini-progress"><span style={{ width: `${progress}%` }} /></div><small>{detail}</small></>}</article>;
}

function ChecklistItem({ title, description, complete = false, onNavigate }: { readonly title: string; readonly description: string; readonly complete?: boolean; readonly onNavigate: () => void }) {
  return <button className="ea-checklist-item" type="button" onClick={onNavigate}><span className={`ea-check-icon${complete ? ' is-complete' : ''}`}>{complete ? '✓' : '→'}</span><span><strong>{title}</strong><small>{description}</small></span><span className="ea-checklist-action">{complete ? '查看' : '去配置'}</span></button>;
}

function Activity({ avatar, title, detail, time }: { readonly avatar: string; readonly title: string; readonly detail: string; readonly time: string }) {
  return <div className="ea-activity-item"><span className="ea-activity-avatar">{avatar}</span><div><strong>{title}</strong><p>{detail}</p></div><time>{time}</time></div>;
}
