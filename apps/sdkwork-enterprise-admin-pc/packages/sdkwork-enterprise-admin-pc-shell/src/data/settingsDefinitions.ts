import type { ConsoleField, ConsoleLocale, ConsolePageId, ConsoleSettingsSection, ConsoleSettingValue } from '@sdkwork/enterprise-admin-pc-core';
import { shellSettingsZhCn } from '../i18n/zh-CN/enterprise/shell/settings.js';
import { shellSettingsEnUs } from '../i18n/en-US/enterprise/shell/settings.js';

/**
 * Settings blueprints carry stable select-option codes and locale-neutral
 * English sample defaults only. `src/i18n/<locale>/enterprise/shell/settings.ts`
 * owns the localized option labels (`options`) and sample-default translations
 * (`defaults`), so this module never embeds localized copy (`I18N_SPEC.md` §1).
 */

const text = (id: string, label: string, defaultValue: ConsoleSettingValue = '', description?: string): ConsoleField => ({ id, label, type: 'text', defaultValue, runtimeEffect: 'unverified', ...(description === undefined ? {} : { description }) });
const email = (id: string, label: string, defaultValue = ''): ConsoleField => ({ id, label, type: 'email', defaultValue, runtimeEffect: 'unverified' });
const url = (id: string, label: string, defaultValue = ''): ConsoleField => ({ id, label, type: 'url', defaultValue, runtimeEffect: 'unverified' });
const toggle = (id: string, label: string, defaultValue: boolean, description?: string): ConsoleField => ({ id, label, type: 'switch', defaultValue, runtimeEffect: 'unverified', ...(description === undefined ? {} : { description }) });
const select = (id: string, label: string, defaultValue: string, options: readonly string[], description?: string): ConsoleField => ({
  id, label, type: 'select', defaultValue: settingOptionCode(defaultValue), runtimeEffect: 'unverified', ...(description === undefined ? {} : { description }),
  options: options.map((value) => ({ value: settingOptionCode(value), label: `option.${value}` })),
});
const section = (id: string, title: string, description: string, fields: readonly ConsoleField[]): ConsoleSettingsSection => ({ id, title, description, fields });
const label = (id: string): string => `field.${id}.label`;
const description = (id: string): string => `field.${id}.description`;

/** Canonical select-option codes owned by the settings catalogs. */
const canonicalOptionCodes: ReadonlySet<string> = new Set(Object.keys(shellSettingsEnUs.options));

const profileSettingIds: ReadonlySet<string> = new Set([
  'companyName', 'companyDomain', 'companyIndustry', 'companyContact',
  'contactEmail', 'companyAddress', 'companyWebsite', 'companyTaxId',
]);

/**
 * Resolves a select value to its canonical stable code. Canonical codes pass
 * through; legacy localized labels (values persisted by earlier console
 * versions) resolve back to their code so saved settings stay readable.
 */
function settingOptionCode(value: string): string {
  if (canonicalOptionCodes.has(value)) return value;
  const fromChinese = Object.entries(shellSettingsZhCn.options).find(([, localized]) => localized === value)?.[0];
  if (fromChinese !== undefined) return fromChinese;
  return Object.entries(shellSettingsEnUs.options).find(([, localized]) => localized === value)?.[0] ?? value;
}

/** Resolves a sample default to its canonical English key, if it is one. */
function canonicalSettingDefault(value: string): string | undefined {
  if (value in shellSettingsEnUs.defaults) return value;
  const fromChinese = Object.entries(shellSettingsZhCn.defaults).find(([, localized]) => localized === value)?.[0];
  if (fromChinese !== undefined) return fromChinese;
  return Object.entries(shellSettingsEnUs.defaults).find(([, localized]) => localized === value)?.[0];
}

const settingsBlueprints: Readonly<Partial<Record<ConsolePageId, readonly ConsoleSettingsSection[]>>> = {
  'account-visibility': [
    section('visibility', 'section.visibility.title', 'section.visibility.description', [
      toggle('allowViewAll', label('allowViewAll'), true, description('allowViewAll')),
      toggle('restrictExternalDepartment', label('restrictExternalDepartment'), false),
      select('visibilityPriority', label('visibilityPriority'), 'allow-first', ['allow-first', 'deny-first']),
      text('visibleDepartments', label('visibleDepartments'), '', description('visibleDepartments')),
    ]),
    section('exceptions', 'section.exceptions.title', 'section.exceptions.description', [
      text('visibilityExceptions', label('visibilityExceptions'), '', description('visibilityExceptions')),
      toggle('hideDepartments', label('hideDepartments'), false),
      text('hiddenDepartments', label('hiddenDepartments'), ''),
    ]),
  ],
  'client-customization': [
    section('brand', 'section.brand.title', 'section.brand.description', [
      text('clientName', label('clientName'), 'SDKWork Enterprise'),
      text('brandColor', label('brandColor'), '#1677ff', description('brandColor')),
      text('welcomeTitle', label('welcomeTitle'), 'Make AI your work partner'),
      text('welcomeDescription', label('welcomeDescription'), 'Connect enterprise knowledge, data and workflows to complete every task within secure boundaries.'),
      url('logoUrl', label('logoUrl')),
    ]),
    section('navigation', 'section.navigation.title', 'section.navigation.description', [
      toggle('showAssistant', label('showAssistant'), true), toggle('showKnowledge', label('showKnowledge'), true),
      toggle('showApps', label('showApps'), true), toggle('showDrive', label('showDrive'), true),
    ]),
  ],
  'client-landing': [section('landing', 'section.landing.title', 'section.landing.description', [
    select('defaultLanding', label('defaultLanding'), 'assistant', ['assistant', 'knowledge', 'apps', 'drive']),
    toggle('rememberLastPage', label('rememberLastPage'), true),
    select('newMemberLanding', label('newMemberLanding'), 'welcome', ['welcome', 'assistant']),
  ])],
  'client-assistant': [section('assistant', 'section.assistant.title', 'section.assistant.description', [
    select('defaultAssistant', label('defaultAssistant'), 'knowledge-assistant', ['knowledge-assistant', 'engineering-assistant', 'general-assistant']),
    toggle('assistantWebSearch', label('assistantWebSearch'), false), toggle('assistantMemory', label('assistantMemory'), true),
    select('assistantModel', label('assistantModel'), 'Claude Sonnet 4.5', ['Claude Sonnet 4.5', 'GPT-5.1', 'Gemini 3 Pro']),
  ])],
  'client-sharing': [section('sharing', 'section.sharing.title', 'section.sharing.description', [
    toggle('allowExternalShare', label('allowExternalShare'), false, description('allowExternalShare')),
    toggle('shareApproval', label('shareApproval'), true),
    select('shareLinkExpiry', label('shareLinkExpiry'), '7d', ['1d', '7d', '30d', 'never']),
    toggle('allowGuestComment', label('allowGuestComment'), false),
  ])],
  'client-packaging': [section('release', 'section.release.title', 'section.release.description', [
    text('windowsVersion', label('windowsVersion'), '2.8.0'), text('macosVersion', label('macosVersion'), '2.8.0'),
    select('updatePolicy', label('updatePolicy'), 'security-auto', ['security-auto', 'ask', 'manual']),
    toggle('allowBeta', label('allowBeta'), false), text('releaseNotes', label('releaseNotes'), 'Improved enterprise knowledge search and client startup performance.'),
  ])],
  'client-features': [section('features', 'section.features.title', 'section.features.description', [
    toggle('enableAgents', label('enableAgents'), true), toggle('enableConnectors', label('enableConnectors'), true),
    toggle('enableVoice', label('enableVoice'), false), toggle('enableLocalFiles', label('enableLocalFiles'), true),
    select('featureScope', label('featureScope'), 'everyone', ['everyone', 'departments', 'canary']),
    text('featureDepartments', label('featureDepartments'), 'Product & Technology'),
  ])],
  security: [
    section('access', 'section.access.title', 'section.access.description', [
      toggle('requireSso', label('requireSso'), true), toggle('requireMfa', label('requireMfa'), true),
      select('sessionTimeout', label('sessionTimeout'), '8h', ['1h', '4h', '8h', '24h']),
      toggle('blockUnknownDevice', label('blockUnknownDevice'), true),
    ]),
    section('audit', 'section.audit.title', 'section.audit.description', [
      toggle('securityNotification', label('securityNotification'), true), toggle('adminLoginAlert', label('adminLoginAlert'), true),
      toggle('permissionChangeAlert', label('permissionChangeAlert'), true), email('securityEmail', label('securityEmail')),
    ]),
  ],
  'client-security': [
    section('watermark', 'section.watermark.title', 'section.watermark.description', [
      toggle('desktopWatermark', label('desktopWatermark'), true, description('desktopWatermark')),
      toggle('mobileWatermark', label('mobileWatermark'), false), toggle('screenshotWatermark', label('screenshotWatermark'), true),
      select('watermarkContent', label('watermarkContent'), 'name-department-time', ['name-department-time', 'name-only', 'name-account']),
    ]),
    section('data', 'section.data.title', 'section.data.description', [
      select('clipboardRestriction', label('clipboardRestriction'), 'paste-client-only', ['copy-allowed', 'paste-client-only', 'blocked']),
      toggle('blockDownload', label('blockDownload'), true), toggle('disableCache', label('disableCache'), false),
    ]),
  ],
  'company-info': [
    section('profile', 'section.profile.title', 'section.profile.description', [
      text('companyName', label('companyName')), text('companyDomain', label('companyDomain')),
      text('companyIndustry', label('companyIndustry')), text('companyContact', label('companyContact')),
      email('contactEmail', label('contactEmail')), text('companyAddress', label('companyAddress')),
    ]),
    section('identity', 'section.identity.title', 'section.identity.description', [
      url('companyWebsite', label('companyWebsite')), text('companyTaxId', label('companyTaxId')),
      toggle('showCompanyLogo', label('showCompanyLogo'), true),
    ]),
  ],
  proxy: [section('proxy', 'section.proxy.title', 'section.proxy.description', [
    toggle('proxyEnabled', label('proxyEnabled'), false), select('proxyProtocol', label('proxyProtocol'), 'HTTP', ['HTTP', 'HTTPS', 'SOCKS5']),
    url('proxyHost', label('proxyHost')), text('proxyPort', label('proxyPort'), '8080'), text('proxyUsername', label('proxyUsername')),
    toggle('proxyBypassLocal', label('proxyBypassLocal'), true),
  ])],
  network: [section('network', 'section.network.title', 'section.network.description', [
    select('networkMode', label('networkMode'), 'public', ['public', 'intranet', 'private-line']),
    text('allowedNetworks', label('allowedNetworks'), '', description('allowedNetworks')),
    toggle('blockUnknownIp', label('blockUnknownIp'), false), text('privateEndpoint', label('privateEndpoint')),
  ])],
  metering: [section('metering', 'section.metering.title', 'section.metering.description', [
    select('meteringMode', label('meteringMode'), 'credit', ['credit', 'token', 'seat']),
    text('monthlyBudget', label('monthlyBudget')), toggle('budgetAlert', label('budgetAlert'), false),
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
  return locale === 'zh-CN' ? shellSettingsZhCn.options : shellSettingsEnUs.options;
}

function defaultMessages(locale: ConsoleLocale): Readonly<Record<string, string>> {
  return locale === 'zh-CN' ? shellSettingsZhCn.defaults : shellSettingsEnUs.defaults;
}

function localizeSettingDefault(value: ConsoleSettingValue, locale: ConsoleLocale): ConsoleSettingValue {
  if (typeof value !== 'string') return value;
  const canonical = canonicalSettingDefault(value);
  return canonical === undefined ? value : defaultMessages(locale)[canonical] ?? canonical;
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
      runtimeEffect: profileSettingIds.has(field.id) ? 'profile' : field.runtimeEffect ?? 'unverified',
      ...(field.description === undefined ? {} : { description: messages[field.description] ?? field.description }),
      ...(field.options === undefined ? {} : {
        options: field.options.map((option) => ({ ...option, label: options[option.value] ?? option.value })),
      }),
    })),
  }));
}

export function getConsoleSettingsSections(pageId: ConsolePageId, locale: ConsoleLocale = 'zh-CN'): readonly ConsoleSettingsSection[] {
  return localizeConsoleSettingsSections(pageId, locale);
}

/**
 * Maps persisted settings values back to the canonical representation used by
 * the blueprints: stable select codes and English sample-default keys. Legacy
 * localized values persisted by earlier console versions are canonicalized the
 * same way, so a save round-trip is idempotent.
 */
export function normalizeConsoleSettingsValues(
  sections: readonly ConsoleSettingsSection[],
  values: Readonly<Record<string, ConsoleSettingValue>>,
): Readonly<Record<string, ConsoleSettingValue>> {
  return Object.fromEntries(sections.flatMap((section) => section.fields.map((field) => {
    const fallback = typeof field.defaultValue === 'string' && field.type !== 'select'
      ? canonicalSettingDefault(field.defaultValue) ?? field.defaultValue
      : field.defaultValue;
    const value = values[field.id];
    if (value === undefined || value === null) return [field.id, fallback];
    if (typeof value !== 'string') return [field.id, value];
    if (field.type === 'select') return [field.id, settingOptionCode(value)];
    if (typeof field.defaultValue !== 'string') return [field.id, value];
    return [field.id, canonicalSettingDefault(value) ?? value];
  })));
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
    return [id, localizeSettingDefault(value, locale)];
  }));
}
