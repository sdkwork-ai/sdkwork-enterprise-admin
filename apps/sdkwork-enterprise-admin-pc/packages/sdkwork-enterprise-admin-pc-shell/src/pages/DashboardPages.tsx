import type { ConsolePageId, ConsolePort } from '@sdkwork/enterprise-admin-pc-core';
import { ConsoleIcon } from '../components/ConsoleIcon.js';
import { CollectionPage } from '../components/CollectionPage.js';
import { getConsoleCollection } from '../data/collectionDefinitions.js';

interface NavigateProps { readonly onNavigate: (pageId: ConsolePageId) => void }

export function SeatsPage({ onNavigate, port }: NavigateProps & { readonly port: ConsolePort }) {
  return (
    <div className="ea-page-stack">
      <section className="ea-page-intro ea-page-intro-row"><div><p className="ea-eyebrow">订阅与许可</p><h2>席位管理</h2><p>按成员、部门或登录行为分配旗舰版席位，实时掌握许可使用情况。</p></div><div className="ea-page-actions"><button className="ea-button" type="button" onClick={() => onNavigate('orders')}>扩容记录</button><button className="ea-button is-primary" type="button" onClick={() => onNavigate('accounts')}>添加成员</button></div></section>
      <section className="ea-metric-grid ea-metric-grid-four">
        <article className="ea-metric-card"><span>席位总数</span><strong>200</strong><small>旗舰版许可</small></article>
        <article className="ea-metric-card"><span>已分配</span><strong>152</strong><small>覆盖 12 个部门</small></article>
        <article className="ea-metric-card"><span>剩余可用</span><strong className="ea-text-green">48</strong><small>可随时分配</small></article>
        <article className="ea-metric-card"><span>本月回收</span><strong>7</strong><small>自动回收 4 个</small></article>
      </section>
      <section className="ea-panel">
        <header className="ea-panel-heading"><div><h3>部门席位分配</h3><p>自动分配策略会在成员首次登录时触发。</p></div><button className="ea-button" type="button" onClick={() => document.getElementById('seat-assignments')?.scrollIntoView({ behavior: 'smooth' })}>查看全部分配</button></header>
        <div className="ea-seat-departments">
          {[
            ['产品技术中心', 68, 80], ['市场与品牌', 24, 30], ['客户成功', 21, 25], ['数据与设计', 18, 25], ['职能支持', 21, 40],
          ].map(([name, used, total]) => <div className="ea-seat-row" key={String(name)}><span>{name}</span><div><i style={{ width: `${Number(used) / Number(total) * 100}%` }} /></div><strong>{used} / {total}</strong></div>)}
        </div>
      </section>
      <section className="ea-panel ea-panel-muted"><div><h3>批量回收闲置席位</h3><p>回收连续 30 天未登录成员的席位，不影响账号与历史数据。</p></div><button className="ea-button" type="button" onClick={() => document.getElementById('seat-assignments')?.scrollIntoView({ behavior: 'smooth' })}>查看分配明细</button></section>
      <div id="seat-assignments"><CollectionPage definition={getConsoleCollection('seat-members')} port={port} /></div>
    </div>
  );
}

export function SubscriptionPage({ onNavigate }: NavigateProps) {
  return (
    <div className="ea-page-stack">
      <section className="ea-page-intro ea-page-intro-row"><div><p className="ea-eyebrow">订阅与资源</p><h2>订阅管理</h2><p>管理企业版本、席位、Credit 与存储资源。</p></div><button className="ea-button is-primary" type="button" onClick={() => onNavigate('orders')}>查看订单</button></section>
      <section className="ea-current-plan">
        <div><span className="ea-plan-icon is-large">旗舰</span><div><p className="ea-eyebrow">CURRENT PLAN</p><h3>SDKWork 旗舰版</h3><p>有效期至 2027-10-31 · 自动续费已开启</p></div></div>
        <div className="ea-plan-actions"><span className="ea-status-badge is-active"><i />生效中</span><button className="ea-button" type="button" onClick={() => onNavigate('seats')}>管理席位</button><button className="ea-button is-primary" type="button" onClick={() => onNavigate('orders')}>扩容 / 续费</button></div>
      </section>
      <section className="ea-metric-grid ea-metric-grid-four">
        <article className="ea-metric-card"><span>剩余席位</span><strong>48</strong><small>共 200 个</small></article><article className="ea-metric-card"><span>剩余 Credit</span><strong>371,360</strong><small>本月可用 500,000</small></article><article className="ea-metric-card"><span>已用存储</span><strong>2.4 TB</strong><small>总容量 5 TB</small></article><article className="ea-metric-card"><span>下次账单日</span><strong>2027-10-01</strong><small>年付订阅</small></article>
      </section>
      <section className="ea-panel"><header className="ea-panel-heading"><div><h3>本月资源使用情况</h3><p>统计周期：2026-11-01 至 2026-11-30</p></div><button className="ea-text-button" type="button" onClick={() => onNavigate('usage-details')}>查看明细 →</button></header><div className="ea-resource-list"><ResourceRow label="公共 Credit" used={128640} total={500000} unit="Credits" /><ResourceRow label="企业智能体调用" used={42800} total={100000} unit="次" /><ResourceRow label="网盘空间" used={2.4} total={5} unit="TB" /><ResourceRow label="管理员账号" used={6} total={20} unit="个" /></div></section>
      <section className="ea-plan-grid"><PlanCard name="团队版" description="适合中小型团队" price="¥ 299" seats="50 席位" features={['基础 AI 模型', '100,000 Credits / 月', '5 TB 企业网盘']} current={false} onSelect={() => onNavigate('orders')} /><PlanCard name="旗舰版" description="适合中大型企业" price="定制" seats="200 席位起" features={['全部 AI 模型', '500,000 Credits / 月', '企业智能体与连接器']} current onSelect={() => onNavigate('orders')} /><PlanCard name="专享版" description="适合私有化部署" price="联系销售" seats="席位不限" features={['专属模型与算力', '私有化部署', '企业级安全合规']} current={false} onSelect={() => onNavigate('orders')} /></section>
    </div>
  );
}

function ResourceRow({ label, used, total, unit }: { readonly label: string; readonly used: number; readonly total: number; readonly unit: string }) {
  return <div className="ea-resource-row"><div><strong>{label}</strong><span>{used.toLocaleString()} / {total.toLocaleString()} {unit}</span></div><div className="ea-resource-track"><span style={{ width: `${Math.min(100, used / total * 100)}%` }} /></div></div>;
}

function PlanCard({ name, description, price, seats, features, current, onSelect }: { readonly name: string; readonly description: string; readonly price: string; readonly seats: string; readonly features: readonly string[]; readonly current: boolean; readonly onSelect: () => void }) {
  return <article className={`ea-plan-card${current ? ' is-current' : ''}`}><header><div><h3>{name}</h3><p>{description}</p></div>{current ? <span className="ea-preview-badge">当前方案</span> : null}</header><strong className="ea-plan-price">{price}</strong><span className="ea-plan-seats">{seats}</span><ul>{features.map((feature) => <li key={feature}>{feature}</li>)}</ul><button className={`ea-button${current ? '' : ' is-primary'}`} type="button" onClick={onSelect}>{current ? '管理方案' : '联系销售'}</button></article>;
}

export function ObservabilityPage({ onNavigate }: NavigateProps) {
  return (
    <div className="ea-page-stack">
      <section className="ea-page-intro ea-page-intro-row"><div><p className="ea-eyebrow">运行洞察</p><h2>可观测中心</h2><p>统一追踪模型调用、智能体运行与服务健康度。</p></div><button className="ea-button" type="button" onClick={() => onNavigate('conversation-logs')}>查看对话日志</button></section>
      <section className="ea-metric-grid ea-metric-grid-four"><article className="ea-metric-card"><span>今日请求</span><strong>24,892</strong><small className="ea-text-green">↑ 8.2%</small></article><article className="ea-metric-card"><span>平均响应时间</span><strong>1.42s</strong><small>P95 · 3.86s</small></article><article className="ea-metric-card"><span>成功率</span><strong>99.82%</strong><small>近 24 小时</small></article><article className="ea-metric-card"><span>异常调用</span><strong>45</strong><small>已自动重试 38 次</small></article></section>
      <div className="ea-overview-grid"><section className="ea-panel"><header className="ea-panel-heading"><div><h3>调用量趋势</h3><p>按小时统计模型与工具调用</p></div><span className="ea-panel-count">实时</span></header><div className="ea-line-chart" role="img" aria-label="今日调用量在晚间达到峰值"><svg viewBox="0 0 600 200" preserveAspectRatio="none"><defs><linearGradient id="eaArea" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="var(--ea-accent)" stopOpacity=".28" /><stop offset="100%" stopColor="var(--ea-accent)" stopOpacity="0" /></linearGradient></defs><path d="M0 170 C40 165 60 120 100 130 S160 160 200 115 S260 55 300 80 S360 120 400 65 S460 90 500 35 S560 45 600 20 L600 200 L0 200Z" fill="url(#eaArea)" /><path d="M0 170 C40 165 60 120 100 130 S160 160 200 115 S260 55 300 80 S360 120 400 65 S460 90 500 35 S560 45 600 20" fill="none" stroke="var(--ea-accent)" strokeWidth="3" /></svg></div></section><ServiceHealth /></div>
      <section className="ea-panel"><header className="ea-panel-heading"><div><h3>智能体运行状态</h3><p>最近 24 小时运行概况</p></div><button className="ea-text-button" type="button" onClick={() => onNavigate('agents')}>管理智能体 →</button></header><div className="ea-health-grid">{['研发效能助手', '经营分析助手', '客户成功助手', '企业知识助手'].map((name) => <div key={name}><span className="ea-health-dot" /><strong>{name}</strong><small>运行正常</small><em>99.9%</em></div>)}</div></section>
    </div>
  );
}

function ServiceHealth() {
  return <section className="ea-panel"><header className="ea-panel-heading"><div><h3>服务健康度</h3><p>企业依赖服务状态</p></div></header><div className="ea-service-list">{[['身份认证服务', '12ms'], ['模型网关', '86ms'], ['企业知识库', '34ms'], ['对象存储', '21ms'], ['消息队列', '18ms']].map(([name, latency]) => <div key={name}><span className="ea-health-dot" /><strong>{name}</strong><small>{latency}</small></div>)}</div></section>;
}

export function DownloadsPage() {
  const platforms = [
    { name: 'Windows', detail: 'Windows 10 / 11 · x64', version: 'v2.8.0', size: '128 MB', icon: '⊞' },
    { name: 'macOS', detail: 'Apple Silicon / Intel', version: 'v2.8.0', size: '142 MB', icon: '' },
    { name: 'iOS', detail: 'iOS 16 及以上', version: 'v2.8.0', size: 'App Store', icon: '' },
    { name: 'Android', detail: 'Android 10 及以上', version: 'v2.8.0', size: '86 MB', icon: '▲' },
  ];
  return (
    <div className="ea-page-stack">
      <section className="ea-download-hero"><p className="ea-eyebrow">SDKWORK FOR ENTERPRISE</p><h2>让企业 AI 触手可及</h2><p>下载企业客户端，使用统一账号安全访问模型、知识、应用与智能体。</p><div className="ea-download-primary"><button className="ea-button is-primary" type="button" onClick={() => window.alert('安装包下载需接入企业发布服务。')}>下载 Windows 客户端</button><span>推荐 Windows 10 / 11 · v2.8.0</span></div></section>
      <section className="ea-download-grid">{platforms.map((platform) => <article className="ea-panel ea-platform-card" key={platform.name}><span className="ea-platform-icon">{platform.name === 'Windows' ? <WindowsIcon /> : platform.name === 'macOS' ? <AppleIcon /> : platform.name === 'iOS' ? <AppleIcon /> : <AndroidIcon />}</span><h3>{platform.name}</h3><p>{platform.detail}</p><div><span>{platform.version}</span><span>{platform.size}</span></div><button className="ea-button ea-full-button" type="button" onClick={() => window.alert(`${platform.name} 安装包下载需接入企业发布服务。`)}>获取客户端</button></article>)}</section>
      <section className="ea-panel ea-panel-muted"><div><h3>企业批量部署</h3><p>通过 MSI / PKG 安装包与 MDM 统一部署，支持企业代理、SSO 和静默安装。</p></div><button className="ea-button" type="button" onClick={() => window.alert('批量部署指引需接入企业知识库。')}>查看部署指引</button></section>
    </div>
  );
}

function WindowsIcon() { return <svg width="28" height="28" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M2 4.5 10.5 3v8H2zm9.5-1.8L22 1v10h-10.5zM2 12.5h8.5v8L2 19zm9.5 0H22v10l-10.5-1.8z" /></svg>; }
function AppleIcon() { return <svg width="30" height="30" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M16.7 12.8c0-2.3 1.9-3.4 2-3.5-1.1-1.6-2.8-1.8-3.4-1.8-1.5-.1-2.8.9-3.6.9-.7 0-1.9-.9-3.1-.8-1.6 0-3.1.9-3.9 2.3-1.7 2.8-.4 7 1.2 9.3.8 1.1 1.7 2.3 2.9 2.2 1.2 0 1.6-.7 3-.7s1.8.7 3 .7 2-1.1 2.8-2.2c.9-1.3 1.3-2.6 1.3-2.7-.1 0-2.2-.9-2.2-3.7ZM14 5.8c.6-.8 1.1-1.9 1-3-.9 0-2.1.6-2.8 1.4-.6.7-1.2 1.8-1 2.9 1.1.1 2.1-.5 2.8-1.3Z" /></svg>; }
function AndroidIcon() { return <svg width="30" height="30" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="m7.1 4.5 1.2-2 1.2.7-1.2 2zm7.4 0 1.2-2 1.2.7-1.2 2zM4 7h16v11H4zm3 2v7h2V9zm8 0v7h2V9zM2 9h2v7H2zm18 0h2v7h-2zM8 20h2v2H8zm6 0h2v2h-2z" /></svg>; }

export function AnalyticsPage({ onNavigate }: NavigateProps) {
  const rows = [['产品技术中心', '58,420', '286 人', '64.2%'], ['市场与品牌', '24,180', '42 人', '38.6%'], ['客户成功', '18,640', '35 人', '31.8%'], ['数据与设计', '16,220', '29 人', '29.4%'], ['职能支持', '11,180', '54 人', '18.2%']];
  return (
    <div className="ea-page-stack">
      <section className="ea-page-intro ea-page-intro-row"><div><p className="ea-eyebrow">数据洞察</p><h2>研效看板</h2><p>从使用广度、任务效率与投入产出洞察企业 AI 价值。</p></div><button className="ea-button" type="button" onClick={() => onNavigate('analytics-details')}>查看明细数据</button></section>
      <section className="ea-metric-grid ea-metric-grid-four"><article className="ea-metric-card"><span>活跃成员</span><strong>218</strong><small>活跃率 76.2%</small></article><article className="ea-metric-card"><span>AI 任务数</span><strong>18,642</strong><small>较上月 +18.4%</small></article><article className="ea-metric-card"><span>平均节省时长</span><strong>3.6h</strong><small>每人每周</small></article><article className="ea-metric-card"><span>预估节省成本</span><strong>¥ 286,400</strong><small>本月</small></article></section>
      <div className="ea-overview-grid"><section className="ea-panel"><header className="ea-panel-heading"><div><h3>部门使用排行</h3><p>按本月 Credit 消耗统计</p></div></header><div className="ea-ranking">{rows.map(([name, value, members, rate], index) => <div key={name}><span className="ea-rank-number">{String(index + 1).padStart(2, '0')}</span><div><strong>{name}</strong><small>{members} · 活跃率 {rate}</small><i style={{ width: `${100 - index * 15}%` }} /></div><b>{value}</b></div>)}</div></section><section className="ea-panel ea-insight-card"><p className="ea-eyebrow">AI INSIGHT</p><ConsoleIcon id="ai-resources" size={34} /><h3>研发部门使用深度提升最快</h3><p>代码评审与测试生成任务占本月全部 AI 任务的 42%，人均每周节省约 5.2 小时。</p><button className="ea-button" type="button" onClick={() => onNavigate('usage-details')}>查看用量构成</button></section></div>
    </div>
  );
}

export function AccountEgressPage() {
  return <div className="ea-page-stack"><section className="ea-page-intro"><p className="ea-eyebrow">网络安全</p><h2>服务器出口 IP</h2><p>将以下地址加入企业身份提供方与数据源白名单，确保回调与访问安全。</p></section><section className="ea-panel ea-ip-list"><div><span className="ea-ip-icon"><ConsoleIcon id="open-platform" size={20} /></span><div><strong>主要出口</strong><p>203.0.113.24</p></div><span className="ea-status-badge is-active">已启用</span></div><div><span className="ea-ip-icon"><ConsoleIcon id="open-platform" size={20} /></span><div><strong>备用出口</strong><p>203.0.113.25</p></div><span className="ea-status-badge is-active">已启用</span></div></section><section className="ea-message is-warning"><strong>配置提示</strong><p>出口 IP 可能随部署区域变化，请在企业网络策略中同时允许两个地址。</p></section></div>;
}

export function ClientCapabilitiesPage() {
  const items = [['品牌定制', '自定义客户端名称、Logo、品牌色与欢迎语。', 'client-customization'], ['导航与落地页', '配置内置导航、菜单顺序与成员默认入口。', 'client-landing'], ['安全与水印', '按客户端类型配置水印、剪贴板与下载策略。', 'client-security'], ['功能灰度', '按部门、成员与版本控制功能开放。', 'client-features']] as const;
  return <div className="ea-page-stack"><section className="ea-page-intro"><p className="ea-eyebrow">客户端能力</p><h2>一套配置，统一企业体验</h2><p>无需重新打包即可下发品牌、导航、功能与安全策略。</p></section><section className="ea-component-grid">{items.map(([title, description, page]) => <article className="ea-panel ea-capability-card" key={page}><span className="ea-capability-icon"><ConsoleIcon id="client-config" /></span><h3>{title}</h3><p>{description}</p><a href={`#/${page}`}>立即配置 →</a></article>)}</section></div>;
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

export function UsageBreakdownPage({ onNavigate, scope }: NavigateProps & { readonly scope: 'member' | 'organization' | 'application' }) {
  const rows = scope === 'member' ? [['林知远', '产品技术中心', '12,840', '86 次'], ['周子昂', '研发效能部', '9,460', '72 次'], ['陈雨桐', '市场与品牌', '6,920', '48 次'], ['许清和', '数据平台部', '5,180', '39 次']] : scope === 'organization' ? [['产品技术中心', '286 人', '58,420', '4,218 次'], ['市场与品牌', '42 人', '24,180', '1,862 次'], ['客户成功', '35 人', '18,640', '1,204 次'], ['数据与设计', '29 人', '16,220', '986 次']] : [['研发效能助手', '研发', '28,420', '3,218 次'], ['企业知识助手', '全员', '22,180', '2,862 次'], ['经营分析助手', '战略运营', '18,640', '1,204 次'], ['客户成功助手', '客户成功', '16,220', '986 次']];
  return <div className="ea-page-stack"><section className="ea-page-intro ea-page-intro-row"><div><p className="ea-eyebrow">用量分析</p><h2>{scope === 'member' ? '成员用量' : scope === 'organization' ? '组织用量' : '应用用量'}</h2><p>按{scope === 'member' ? '成员' : scope === 'organization' ? '组织' : '应用'}维度查看 Credit 消耗与任务分布。</p></div><button className="ea-button" type="button" onClick={() => onNavigate('usage-details')}>查看逐条明细</button></section><section className="ea-metric-grid ea-metric-grid-four"><article className="ea-metric-card"><span>本月 Credit</span><strong>128,640</strong><small>较上月 +12.8%</small></article><article className="ea-metric-card"><span>AI 任务</span><strong>18,642</strong><small>较上月 +18.4%</small></article><article className="ea-metric-card"><span>活跃用户</span><strong>218</strong><small>活跃率 76.2%</small></article><article className="ea-metric-card"><span>人均消耗</span><strong>590</strong><small>Credits / 人</small></article></section><section className="ea-panel ea-table-panel"><div className="ea-table-scroll"><table className="ea-table"><thead><tr><th>{scope === 'member' ? '成员' : scope === 'organization' ? '组织' : '应用'}</th><th>所属范围</th><th>Credit 消耗</th><th>AI 任务</th><th>趋势</th></tr></thead><tbody>{rows.map(([name, owner, credit, tasks]) => <tr key={name}><td><span className="ea-table-title">{name}</span></td><td>{owner}</td><td><strong>{credit}</strong></td><td>{tasks}</td><td><span className="ea-trend-up">↗ 12.8%</span></td></tr>)}</tbody></table></div></section></div>;
}
