import type { ConsoleField, ConsoleLocale, ConsolePageId, ConsoleSettingsSection, ConsoleSettingValue } from '@sdkwork/enterprise-admin-pc-core';
import { shellSettingsZhCn } from '../i18n/zh-CN/enterprise/shell/settings.js';
import { shellSettingsEnUs } from '../i18n/en-US/enterprise/shell/settings.js';

const text = (id: string, label: string, defaultValue: ConsoleSettingValue = '', description?: string): ConsoleField => ({ id, label, type: 'text', defaultValue, ...(description === undefined ? {} : { description }) });
const email = (id: string, label: string, defaultValue = ''): ConsoleField => ({ id, label, type: 'email', defaultValue });
const url = (id: string, label: string, defaultValue = ''): ConsoleField => ({ id, label, type: 'url', defaultValue });
const toggle = (id: string, label: string, defaultValue: boolean, description?: string): ConsoleField => ({ id, label, type: 'switch', defaultValue, ...(description === undefined ? {} : { description }) });
const select = (id: string, label: string, defaultValue: string, options: readonly string[], description?: string): ConsoleField => ({
  id, label, type: 'select', defaultValue: settingOptionCode(defaultValue), ...(description === undefined ? {} : { description }),
  options: options.map((value) => ({ value: settingOptionCode(value), label: `option.${value}` })),
});
const section = (id: string, title: string, description: string, fields: readonly ConsoleField[]): ConsoleSettingsSection => ({ id, title, description, fields });
const label = (id: string): string => `field.${id}.label`;
const description = (id: string): string => `field.${id}.description`;

const settingOptionCodes: Readonly<Record<string, string>> = {
  '允许规则优先': 'allow-first', '拒绝规则优先': 'deny-first',
  'AI 助理': 'assistant', '企业知识': 'knowledge', '应用中心': 'apps', '企业网盘': 'drive',
  '欢迎与快速开始': 'welcome', '企业知识助手': 'knowledge-assistant', '研发效能助手': 'engineering-assistant', '通用助理': 'general-assistant',
  '1 天': '1d', '7 天': '7d', '30 天': '30d', '永久': 'never',
  '自动安装安全更新': 'security-auto', '提示后安装': 'ask', '完全手动': 'manual',
  '全员': 'everyone', '指定部门': 'departments', '灰度成员': 'canary',
  '1 小时': '1h', '4 小时': '4h', '8 小时': '8h', '24 小时': '24h',
  '姓名、部门、时间': 'name-department-time', '仅姓名': 'name-only', '姓名、账号': 'name-account',
  '允许自由复制': 'copy-allowed', '只允许粘贴到客户端': 'paste-client-only', '完全禁止': 'blocked',
  '公网访问': 'public', '企业内网': 'intranet', '专线网络': 'private-line',
  'Credit 计量': 'credit', 'Token 计量': 'token', '按席位计量': 'seat',
};

function settingOptionCode(value: string): string {
  if (value in settingOptionCodes) return settingOptionCodes[value] ?? value;
  const canonical = [...Object.entries(shellSettingsEnUs.options)].find(([, label]) => label === value)?.[0];
  return canonical === undefined ? value : settingOptionCodes[canonical] ?? canonical;
}

const settingsBlueprints: Readonly<Partial<Record<ConsolePageId, readonly ConsoleSettingsSection[]>>> = {
  'account-visibility': [
    section('visibility', 'section.visibility.title', 'section.visibility.description', [
      toggle('allowViewAll', label('allowViewAll'), true, description('allowViewAll')),
      toggle('restrictExternalDepartment', label('restrictExternalDepartment'), false),
      select('visibilityPriority', label('visibilityPriority'), '允许规则优先', ['允许规则优先', '拒绝规则优先']),
      text('visibleDepartments', label('visibleDepartments'), '产品技术中心、市场部', description('visibleDepartments')),
    ]),
    section('exceptions', 'section.exceptions.title', 'section.exceptions.description', [
      text('visibilityExceptions', label('visibilityExceptions'), '客户成功部', description('visibilityExceptions')),
      toggle('hideDepartments', label('hideDepartments'), false),
      text('hiddenDepartments', label('hiddenDepartments'), '管理层、人力资源部'),
    ]),
  ],
  'client-customization': [
    section('brand', 'section.brand.title', 'section.brand.description', [
      text('clientName', label('clientName'), 'SDKWork 企业版'),
      text('brandColor', label('brandColor'), '#1677ff', description('brandColor')),
      text('welcomeTitle', label('welcomeTitle'), '让 AI 成为你的工作伙伴'),
      text('welcomeDescription', label('welcomeDescription'), '连接企业知识、数据与工作流，在安全边界内完成每一次任务。'),
      url('logoUrl', label('logoUrl')),
    ]),
    section('navigation', 'section.navigation.title', 'section.navigation.description', [
      toggle('showAssistant', label('showAssistant'), true), toggle('showKnowledge', label('showKnowledge'), true),
      toggle('showApps', label('showApps'), true), toggle('showDrive', label('showDrive'), true),
    ]),
  ],
  'client-landing': [section('landing', 'section.landing.title', 'section.landing.description', [
    select('defaultLanding', label('defaultLanding'), 'AI 助理', ['AI 助理', '企业知识', '应用中心', '企业网盘']),
    toggle('rememberLastPage', label('rememberLastPage'), true),
    select('newMemberLanding', label('newMemberLanding'), '欢迎与快速开始', ['欢迎与快速开始', 'AI 助理']),
  ])],
  'client-assistant': [section('assistant', 'section.assistant.title', 'section.assistant.description', [
    select('defaultAssistant', label('defaultAssistant'), '企业知识助手', ['企业知识助手', '研发效能助手', '通用助理']),
    toggle('assistantWebSearch', label('assistantWebSearch'), false), toggle('assistantMemory', label('assistantMemory'), true),
    select('assistantModel', label('assistantModel'), 'Claude Sonnet 4.5', ['Claude Sonnet 4.5', 'GPT-5.1', 'Gemini 3 Pro']),
  ])],
  'client-sharing': [section('sharing', 'section.sharing.title', 'section.sharing.description', [
    toggle('allowExternalShare', label('allowExternalShare'), false, description('allowExternalShare')),
    toggle('shareApproval', label('shareApproval'), true),
    select('shareLinkExpiry', label('shareLinkExpiry'), '7 天', ['1 天', '7 天', '30 天', '永久']),
    toggle('allowGuestComment', label('allowGuestComment'), false),
  ])],
  'client-packaging': [section('release', 'section.release.title', 'section.release.description', [
    text('windowsVersion', label('windowsVersion'), '2.8.0'), text('macosVersion', label('macosVersion'), '2.8.0'),
    select('updatePolicy', label('updatePolicy'), '自动安装安全更新', ['自动安装安全更新', '提示后安装', '完全手动']),
    toggle('allowBeta', label('allowBeta'), false), text('releaseNotes', label('releaseNotes'), '优化企业知识检索与客户端启动性能。'),
  ])],
  'client-features': [section('features', 'section.features.title', 'section.features.description', [
    toggle('enableAgents', label('enableAgents'), true), toggle('enableConnectors', label('enableConnectors'), true),
    toggle('enableVoice', label('enableVoice'), false), toggle('enableLocalFiles', label('enableLocalFiles'), true),
    select('featureScope', label('featureScope'), '全员', ['全员', '指定部门', '灰度成员']),
    text('featureDepartments', label('featureDepartments'), '产品技术中心'),
  ])],
  security: [
    section('access', 'section.access.title', 'section.access.description', [
      toggle('requireSso', label('requireSso'), true), toggle('requireMfa', label('requireMfa'), true),
      select('sessionTimeout', label('sessionTimeout'), '8 小时', ['1 小时', '4 小时', '8 小时', '24 小时']),
      toggle('blockUnknownDevice', label('blockUnknownDevice'), true),
    ]),
    section('audit', 'section.audit.title', 'section.audit.description', [
      toggle('securityNotification', label('securityNotification'), true), toggle('adminLoginAlert', label('adminLoginAlert'), true),
      toggle('permissionChangeAlert', label('permissionChangeAlert'), true), email('securityEmail', label('securityEmail'), 'security@acme.cn'),
    ]),
  ],
  'client-security': [
    section('watermark', 'section.watermark.title', 'section.watermark.description', [
      toggle('desktopWatermark', label('desktopWatermark'), true, description('desktopWatermark')),
      toggle('mobileWatermark', label('mobileWatermark'), false), toggle('screenshotWatermark', label('screenshotWatermark'), true),
      select('watermarkContent', label('watermarkContent'), '姓名、部门、时间', ['姓名、部门、时间', '仅姓名', '姓名、账号']),
    ]),
    section('data', 'section.data.title', 'section.data.description', [
      select('clipboardRestriction', label('clipboardRestriction'), '只允许粘贴到客户端', ['允许自由复制', '只允许粘贴到客户端', '完全禁止']),
      toggle('blockDownload', label('blockDownload'), true), toggle('disableCache', label('disableCache'), false),
    ]),
  ],
  'company-info': [
    section('profile', 'section.profile.title', 'section.profile.description', [
      text('companyName', label('companyName'), '星海科技有限公司'), text('companyDomain', label('companyDomain'), 'acme.cn'),
      text('companyIndustry', label('companyIndustry'), '软件和信息技术服务业'), text('companyContact', label('companyContact'), '林知远'),
      email('contactEmail', label('contactEmail'), 'admin@acme.cn'), text('companyAddress', label('companyAddress'), '上海市浦东新区'),
    ]),
    section('identity', 'section.identity.title', 'section.identity.description', [
      url('companyWebsite', label('companyWebsite'), 'https://www.acme.cn'), text('companyTaxId', label('companyTaxId'), '91310000MA1FLXXXXX'),
      toggle('showCompanyLogo', label('showCompanyLogo'), true),
    ]),
  ],
  proxy: [section('proxy', 'section.proxy.title', 'section.proxy.description', [
    toggle('proxyEnabled', label('proxyEnabled'), false), select('proxyProtocol', label('proxyProtocol'), 'HTTP', ['HTTP', 'HTTPS', 'SOCKS5']),
    url('proxyHost', label('proxyHost')), text('proxyPort', label('proxyPort'), '8080'), text('proxyUsername', label('proxyUsername')),
    toggle('proxyBypassLocal', label('proxyBypassLocal'), true),
  ])],
  network: [section('network', 'section.network.title', 'section.network.description', [
    select('networkMode', label('networkMode'), '公网访问', ['公网访问', '企业内网', '专线网络']),
    text('allowedNetworks', label('allowedNetworks'), '203.0.113.0/24, 198.51.100.0/24', description('allowedNetworks')),
    toggle('blockUnknownIp', label('blockUnknownIp'), true), text('privateEndpoint', label('privateEndpoint'), 'https://admin.acme.internal'),
  ])],
  metering: [section('metering', 'section.metering.title', 'section.metering.description', [
    select('meteringMode', label('meteringMode'), 'Credit 计量', ['Credit 计量', 'Token 计量', '按席位计量']),
    text('monthlyBudget', label('monthlyBudget'), '1000000'), toggle('budgetAlert', label('budgetAlert'), true),
    text('budgetThreshold', label('budgetThreshold'), '80%'), toggle('allowOverage', label('allowOverage'), false),
    toggle('emailNotification', label('emailNotification'), true), toggle('usageNotification', label('usageNotification'), false),
  ])],
};

function settingsMessages(locale: ConsoleLocale): Readonly<Record<string, string>> {
  if (locale === 'zh-CN') {
    const { options: _options, defaults: _defaults, ...messages } = shellSettingsZhCn;
    return messages;
  }
  const { options: _options, defaults: _defaults, ...messages } = shellSettingsEnUs;
  return messages;
}

function optionMessages(locale: ConsoleLocale): Readonly<Record<string, string>> {
  const messages = locale === 'zh-CN' ? shellSettingsZhCn.options : shellSettingsEnUs.options;
  return Object.fromEntries(Object.entries(messages));
}

function localizeSettingDefault(value: ConsoleSettingValue, locale: ConsoleLocale): ConsoleSettingValue {
  if (typeof value !== 'string') return value;
  const englishDefaults = new Map(Object.entries(shellSettingsEnUs.defaults));
  if (locale === 'en-US') return englishDefaults.get(value) ?? value;
  const canonical = [...englishDefaults].find(([, translated]) => translated === value)?.[0];
  const chineseDefaults = new Map(Object.entries(shellSettingsZhCn.defaults));
  return canonical === undefined ? value : chineseDefaults.get(canonical) ?? canonical;
}

export function localizeConsoleSettingsSections(pageId: ConsolePageId, locale: ConsoleLocale): readonly ConsoleSettingsSection[] {
  const sections = settingsBlueprints[pageId] ?? [];
  const messages = settingsMessages(locale);
  const options = optionMessages(locale);
  return sections.map((entry) => ({
    ...entry,
    title: messages[entry.title] ?? entry.title,
    description: messages[entry.description] ?? entry.description,
    fields: entry.fields.map((field) => ({
      ...field,
      label: messages[field.label] ?? field.label,
      defaultValue: localizeSettingDefault(field.defaultValue, locale),
      ...(field.description === undefined ? {} : { description: messages[field.description] ?? field.description }),
      ...(field.options === undefined ? {} : {
        options: field.options.map((option) => {
          const canonical = Object.entries(settingOptionCodes).find(([, code]) => code === option.value)?.[0] ?? option.value;
          return { ...option, label: options[canonical] ?? canonical };
        }),
      }),
    })),
  }));
}

export function getConsoleSettingsSections(pageId: ConsolePageId, locale: ConsoleLocale = 'zh-CN'): readonly ConsoleSettingsSection[] {
  return localizeConsoleSettingsSections(pageId, locale);
}

export function normalizeConsoleSettingsValues(
  sections: readonly ConsoleSettingsSection[],
  values: Readonly<Record<string, ConsoleSettingValue>>,
): Readonly<Record<string, ConsoleSettingValue>> {
  const normalized = localizeConsoleSettingsValues(sections, values, 'zh-CN');
  return Object.fromEntries(sections.flatMap((section) => section.fields.map((field) => [field.id, normalized[field.id] ?? field.defaultValue])));
}

export function localizeConsoleSettingsValues(
  sections: readonly ConsoleSettingsSection[],
  values: Readonly<Record<string, ConsoleSettingValue>>,
  locale: ConsoleLocale,
): Readonly<Record<string, ConsoleSettingValue>> {
  const fields = new Map(sections.flatMap((entry) => entry.fields.map((field) => [field.id, field] as const)));
  return Object.fromEntries(Object.entries(values).map(([id, value]) => {
    const field = fields.get(id);
    if (field === undefined || typeof value !== 'string') return [id, value];
    if (field.type === 'select') return [id, settingOptionCode(value)];
    if (typeof field.defaultValue !== 'string') return [id, value];
    const canonical = localizeSettingDefault(field.defaultValue, 'zh-CN');
    const localized = localizeSettingDefault(canonical, locale);
    return [id, value === canonical || value === localized ? localized : value];
  }));
}
