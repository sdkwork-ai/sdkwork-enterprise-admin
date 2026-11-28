import type { ConsolePageId, ConsoleField, ConsoleSettingsSection, ConsoleSettingValue } from '@sdkwork/enterprise-admin-pc-core';

const text = (id: string, label: string, defaultValue: ConsoleSettingValue = '', description?: string): ConsoleField => ({ id, label, type: 'text', defaultValue, ...(description === undefined ? {} : { description }) });
const email = (id: string, label: string, defaultValue = ''): ConsoleField => ({ id, label, type: 'email', defaultValue });
const url = (id: string, label: string, defaultValue = ''): ConsoleField => ({ id, label, type: 'url', defaultValue });
const toggle = (id: string, label: string, defaultValue: boolean, description?: string): ConsoleField => ({ id, label, type: 'switch', defaultValue, ...(description === undefined ? {} : { description }) });
const select = (id: string, label: string, defaultValue: string, options: readonly string[], description?: string): ConsoleField => ({
  id, label, type: 'select', defaultValue, ...(description === undefined ? {} : { description }), options: options.map((value) => ({ value, label: value })),
});
const section = (id: string, title: string, description: string, fields: readonly ConsoleField[]): ConsoleSettingsSection => ({ id, title, description, fields });

const settingsPages: Readonly<Partial<Record<ConsolePageId, readonly ConsoleSettingsSection[]>>> = {
  'account-visibility': [
    section('visibility', '通讯录可见范围', '控制成员可以查看的部门与同事范围。', [
      toggle('allowViewAll', '允许查看全员通讯录', true, '关闭后，成员只能查看授权部门及协作成员。'),
      toggle('restrictExternalDepartment', '限制跨部门查看', false),
      select('visibilityPriority', '规则优先级', '允许规则优先', ['允许规则优先', '拒绝规则优先']),
      text('visibleDepartments', '额外可见部门', '产品技术中心、市场部', '多个部门使用逗号分隔。'),
    ]),
    section('exceptions', '例外规则', '为特定成员或部门设置独立的可见范围。', [
      text('visibilityExceptions', '例外范围', '客户成功部', '多个部门使用逗号分隔。'),
      toggle('hideDepartments', '隐藏指定部门', false),
      text('hiddenDepartments', '隐藏部门', '管理层、人力资源部'),
    ]),
  ],
  'client-customization': [
    section('brand', '品牌与外观', '配置客户端名称、品牌色与登录页文案。', [
      text('clientName', '客户端名称', 'SDKWork 企业版'),
      text('brandColor', '品牌色', '#16a34a', '使用十六进制颜色值。'),
      text('welcomeTitle', '欢迎语标题', '让 AI 成为你的工作伙伴'),
      text('welcomeDescription', '欢迎语描述', '连接企业知识、数据与工作流，在安全边界内完成每一次任务。'),
      url('logoUrl', '品牌 Logo 地址'),
    ]),
    section('navigation', '客户端导航', '控制客户端内置导航的展示与顺序。', [
      toggle('showAssistant', '显示 AI 助理', true), toggle('showKnowledge', '显示企业知识', true),
      toggle('showApps', '显示应用中心', true), toggle('showDrive', '显示企业网盘', true),
    ]),
  ],
  'client-landing': [section('landing', '默认落地页', '设置成员登录客户端后默认打开的页面。', [
    select('defaultLanding', '默认页面', 'AI 助理', ['AI 助理', '企业知识', '应用中心', '企业网盘']),
    toggle('rememberLastPage', '记住上次访问页面', true),
    select('newMemberLanding', '新成员落地页', '欢迎与快速开始', ['欢迎与快速开始', 'AI 助理']),
  ])],
  'client-assistant': [section('assistant', '助理设置', '配置企业默认助理及其可用能力。', [
    select('defaultAssistant', '默认助理', '企业知识助手', ['企业知识助手', '研发效能助手', '通用助理']),
    toggle('assistantWebSearch', '允许联网搜索', false), toggle('assistantMemory', '允许会话记忆', true),
    select('assistantModel', '默认模型', 'Claude Sonnet 4.5', ['Claude Sonnet 4.5', 'GPT-5.1', 'Gemini 3 Pro']),
  ])],
  'client-sharing': [section('sharing', '分享与协作', '控制会话、文件与知识内容的分享方式。', [
    toggle('allowExternalShare', '允许外部分享', false, '开启后，成员可向企业外部成员分享内容。'),
    toggle('shareApproval', '外部分享需要管理员审批', true),
    select('shareLinkExpiry', '分享链接有效期', '7 天', ['1 天', '7 天', '30 天', '永久']),
    toggle('allowGuestComment', '允许访客评论', false),
  ])],
  'client-packaging': [section('release', '安装包与升级', '管理 Windows、macOS 与移动端客户端版本。', [
    text('windowsVersion', 'Windows 当前版本', '2.8.0'), text('macosVersion', 'macOS 当前版本', '2.8.0'),
    select('updatePolicy', '升级策略', '自动安装安全更新', ['自动安装安全更新', '提示后安装', '完全手动']),
    toggle('allowBeta', '允许体验版本', false), text('releaseNotes', '版本说明', '优化企业知识检索与客户端启动性能。'),
  ])],
  'client-features': [section('features', '功能开放策略', '按成员、部门与客户端版本控制功能可用性。', [
    toggle('enableAgents', '开放企业智能体', true), toggle('enableConnectors', '开放连接器', true),
    toggle('enableVoice', '开放语音输入', false), toggle('enableLocalFiles', '开放本地文件读取', true),
    select('featureScope', '功能开放范围', '全员', ['全员', '指定部门', '灰度成员']),
    text('featureDepartments', '指定部门', '产品技术中心'),
  ])],
  security: [
    section('access', '访问与登录安全', '统一管理企业成员访问控制台的认证要求。', [
      toggle('requireSso', '仅允许企业 SSO 登录', true), toggle('requireMfa', '强制多因素认证', true),
      select('sessionTimeout', '会话超时时间', '8 小时', ['1 小时', '4 小时', '8 小时', '24 小时']),
      toggle('blockUnknownDevice', '拦截未授权设备', true),
    ]),
    section('audit', '审计与告警', '在风险事件发生时通知企业安全负责人。', [
      toggle('securityNotification', '安全事件通知', true), toggle('adminLoginAlert', '管理员异地登录告警', true),
      toggle('permissionChangeAlert', '权限变更告警', true), email('securityEmail', '安全告警邮箱', 'security@acme.cn'),
    ]),
  ],
  'client-security': [
    section('watermark', '水印与防泄露', '降低客户端内容被截图或外传的风险。', [
      toggle('desktopWatermark', '桌面端显示水印', true, '水印包含成员姓名、部门与时间。'),
      toggle('mobileWatermark', '移动端显示水印', false), toggle('screenshotWatermark', '截图附加水印', true),
      select('watermarkContent', '水印内容', '姓名、部门、时间', ['姓名、部门、时间', '仅姓名', '姓名、账号']),
    ]),
    section('data', '数据防护', '控制剪贴板、下载与本地缓存行为。', [
      select('clipboardRestriction', '剪贴板策略', '只允许粘贴到客户端', ['允许自由复制', '只允许粘贴到客户端', '完全禁止']),
      toggle('blockDownload', '禁止下载敏感文件', true), toggle('disableCache', '禁止本地缓存', false),
    ]),
  ],
  'company-info': [
    section('profile', '企业资料', '维护企业名称、标识与联系信息。', [
      text('companyName', '企业名称', '星海科技有限公司'), text('companyDomain', '企业域名', 'acme.cn'),
      text('companyIndustry', '所属行业', '软件和信息技术服务业'), text('companyContact', '联系人', '林知远'),
      email('contactEmail', '联系邮箱', 'admin@acme.cn'), text('companyAddress', '企业地址', '上海市浦东新区'),
    ]),
    section('identity', '身份认证', '用于客户端展示与企业身份识别。', [
      url('companyWebsite', '企业网站', 'https://www.acme.cn'), text('companyTaxId', '企业识别码', '91310000MA1FLXXXXX'),
      toggle('showCompanyLogo', '在客户端显示企业标识', true),
    ]),
  ],
  proxy: [section('proxy', '系统代理', '配置服务访问外部模型与集成时的网络代理。', [
    toggle('proxyEnabled', '启用系统代理', false), select('proxyProtocol', '代理协议', 'HTTP', ['HTTP', 'HTTPS', 'SOCKS5']),
    url('proxyHost', '代理服务器'), text('proxyPort', '端口', '8080'), text('proxyUsername', '用户名'), text('proxyPassword', '密码'),
    toggle('proxyBypassLocal', '绕过内网地址', true),
  ])],
  network: [section('network', '网络与访问', '控制企业控制台及客户端的网络访问策略。', [
    select('networkMode', '访问模式', '公网访问', ['公网访问', '企业内网', '专线网络']),
    text('allowedNetworks', '允许访问的网络', '203.0.113.0/24, 198.51.100.0/24', '多个 CIDR 使用逗号分隔。'),
    toggle('blockUnknownIp', '拦截未知 IP', true), text('privateEndpoint', '私网接入点', 'https://admin.acme.internal'),
  ])],
  metering: [section('metering', '计量与预算', '配置 Credit 计量、预算与超额提醒。', [
    select('meteringMode', '计量模式', 'Credit 计量', ['Credit 计量', 'Token 计量', '按席位计量']),
    text('monthlyBudget', '每月预算', '1000000'), toggle('budgetAlert', '预算阈值告警', true),
    text('budgetThreshold', '告警阈值', '80%'), toggle('allowOverage', '允许超额使用', false),
  ])],
};

export function getConsoleSettingsSections(pageId: ConsolePageId): readonly ConsoleSettingsSection[] {
  return settingsPages[pageId] ?? [];
}
