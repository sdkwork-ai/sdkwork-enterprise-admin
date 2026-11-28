import type {
  ConsoleCollectionDefinition,
  ConsoleCollectionId,
  ConsoleField,
  ConsoleLocale,
  ConsoleRecordStatus,
} from '@sdkwork/enterprise-admin-pc-core';
import { shellCollectionZhCn } from '../i18n/zh-CN/enterprise/shell/collection.js';
import { shellCollectionEnUs } from '../i18n/en-US/enterprise/shell/collection.js';

const nameField: ConsoleField = {
  id: 'title', label: 'field.name.label', type: 'text', required: true, placeholder: 'field.name.placeholder', defaultValue: '',
};
const descriptionField: ConsoleField = {
  id: 'subtitle', label: 'field.description.label', type: 'textarea', placeholder: 'field.description.placeholder', defaultValue: '',
};
const accountEmailField: ConsoleField = {
  id: 'email', label: 'field.email.label', type: 'email', placeholder: 'name@company.com', defaultValue: '',
};
const accountPhoneField: ConsoleField = {
  id: 'meta1', label: 'field.phone.label', type: 'text', placeholder: 'field.phone.placeholder', defaultValue: '',
};
const accountPasswordField: ConsoleField = {
  id: 'initialPassword', label: 'field.password.label', type: 'password', description: 'field.password.description', defaultValue: '',
};
const usernameField: ConsoleField = {
  id: 'subtitle', label: 'field.username.label', type: 'text', required: true, placeholder: 'field.username.placeholder', defaultValue: '',
};
const categoryField = (collectionId: ConsoleCollectionId, options: readonly string[]): ConsoleField => ({
  id: 'category', label: 'field.category.label', type: 'select',
  options: options.map((value) => ({ value, label: `category.${collectionId}.${value}` })),
  defaultValue: options[0] ?? '默认',
});
const ownerField: ConsoleField = {
  id: 'owner', label: 'field.owner.label', type: 'text', required: true,
  placeholder: 'field.owner.placeholder', defaultValue: 'everyone',
};
const statusField: ConsoleField = {
  id: 'status', label: 'field.status.label', type: 'select', defaultValue: 'active',
  options: [
    { value: 'active', label: 'status.active' },
    { value: 'inactive', label: 'status.inactive' },
    { value: 'pending', label: 'status.pending' },
    { value: 'error', label: 'status.error' },
  ],
};
const accountStatusField: ConsoleField = {
  id: 'status', label: 'field.status.label', type: 'select', defaultValue: 'active',
  options: [
    { value: 'active', label: 'accountStatus.active' },
    { value: 'inactive', label: 'status.inactive' },
    { value: 'error', label: 'accountStatus.error' },
    { value: 'expired', label: 'accountStatus.expired' },
  ],
};

const standardFields = (collectionId: ConsoleCollectionId, categories: readonly string[]): readonly ConsoleField[] => [
  nameField, descriptionField, categoryField(collectionId, categories), ownerField, statusField,
];

const defineCollection = (definition: ConsoleCollectionDefinition): ConsoleCollectionDefinition => definition;

const collectionBlueprints = {
  accounts: defineCollection({
    id: 'accounts', title: 'collection.accounts.title', singularName: 'collection.accounts.singularName', createLabel: 'collection.accounts.createLabel',
    description: 'collection.accounts.description', categories: [],
    columns: [
      { id: 'title', label: 'collection.accounts.columns.title' }, { id: 'status', label: 'collection.accounts.columns.status' },
      { id: 'meta', label: 'collection.accounts.columns.meta' }, { id: 'updatedAt', label: 'collection.accounts.columns.updatedAt' },
    ],
    fields: [{ ...nameField, label: 'field.accountName.label' }, usernameField, accountEmailField, accountPhoneField, accountPasswordField, accountStatusField],
  }),
  roles: defineCollection({
    id: 'roles', title: 'collection.roles.title', singularName: 'collection.roles.singularName', createLabel: 'collection.roles.createLabel',
    description: 'collection.roles.description', categories: [],
    columns: [
      { id: 'title', label: 'collection.roles.columns.title' }, { id: 'category', label: 'collection.roles.columns.category' },
      { id: 'status', label: 'collection.roles.columns.status' }, { id: 'meta', label: 'collection.roles.columns.meta' },
    ],
    fields: [
      { ...nameField, label: 'field.roleName.label' },
      { ...usernameField, label: 'field.roleCode.label', placeholder: 'field.roleCode.placeholder' },
      {
        id: 'status', label: 'field.status.label', type: 'select', defaultValue: 'active',
        options: [{ value: 'active', label: 'status.active' }, { value: 'inactive', label: 'status.inactive' }],
      },
    ],
  }),
  'seat-members': defineCollection({
    id: 'seat-members', title: 'collection.seat-members.title', singularName: 'collection.seat-members.singularName', createLabel: 'collection.seat-members.createLabel',
    description: 'collection.seat-members.description', categories: ['指定成员', '自动分配', '登录分配'],
    columns: [
      { id: 'title', label: 'collection.seat-members.columns.title' }, { id: 'category', label: 'collection.seat-members.columns.category' },
      { id: 'owner', label: 'collection.seat-members.columns.owner' }, { id: 'status', label: 'collection.seat-members.columns.status' },
      { id: 'meta', label: 'collection.seat-members.columns.meta' }, { id: 'updatedAt', label: 'collection.seat-members.columns.updatedAt' },
    ],
    fields: standardFields('seat-members', ['指定成员', '自动分配', '登录分配']),
  }),
  models: defineCollection({
    id: 'models', title: 'collection.models.title', singularName: 'collection.models.singularName', createLabel: 'collection.models.createLabel',
    description: 'collection.models.description', categories: ['内置模型', '自定义模型'],
    columns: [
      { id: 'title', label: 'collection.models.columns.title' }, { id: 'category', label: 'collection.models.columns.category' },
      { id: 'owner', label: 'collection.models.columns.owner' }, { id: 'status', label: 'collection.models.columns.status' },
      { id: 'meta', label: 'collection.models.columns.meta' }, { id: 'updatedAt', label: 'collection.models.columns.updatedAt' },
    ],
    fields: standardFields('models', ['内置模型', '自定义模型']),
  }),
  playbooks: defineCollection({
    id: 'playbooks', title: 'collection.playbooks.title', singularName: 'collection.playbooks.singularName', createLabel: 'collection.playbooks.createLabel',
    description: 'collection.playbooks.description', categories: ['数据分析', '研发', '市场', '设计', '运营'],
    columns: [
      { id: 'title', label: 'collection.playbooks.columns.title' }, { id: 'category', label: 'collection.playbooks.columns.category' },
      { id: 'owner', label: 'collection.playbooks.columns.owner' }, { id: 'status', label: 'collection.playbooks.columns.status' },
      { id: 'meta', label: 'collection.playbooks.columns.meta' }, { id: 'updatedAt', label: 'collection.playbooks.columns.updatedAt' },
    ],
    fields: standardFields('playbooks', ['数据分析', '研发', '市场', '设计', '运营']),
  }),
  skills: defineCollection({
    id: 'skills', title: 'collection.skills.title', singularName: 'collection.skills.singularName', createLabel: 'collection.skills.createLabel',
    description: 'collection.skills.description', categories: ['内置', '企业技能', 'SkillHub', '套件'],
    columns: [
      { id: 'title', label: 'collection.skills.columns.title' }, { id: 'category', label: 'collection.skills.columns.category' },
      { id: 'owner', label: 'collection.skills.columns.owner' }, { id: 'status', label: 'collection.skills.columns.status' },
      { id: 'meta', label: 'collection.skills.columns.meta' }, { id: 'updatedAt', label: 'collection.skills.columns.updatedAt' },
    ],
    fields: standardFields('skills', ['内置', '企业技能', 'SkillHub', '套件']),
  }),
  suites: defineCollection({
    id: 'suites', title: 'collection.suites.title', singularName: 'collection.suites.singularName', createLabel: 'collection.suites.createLabel',
    description: 'collection.suites.description', categories: ['内置套件', '企业套件'],
    columns: [
      { id: 'title', label: 'collection.suites.columns.title' }, { id: 'category', label: 'collection.suites.columns.category' },
      { id: 'owner', label: 'collection.suites.columns.owner' }, { id: 'status', label: 'collection.suites.columns.status' },
      { id: 'meta', label: 'collection.suites.columns.meta' }, { id: 'updatedAt', label: 'collection.suites.columns.updatedAt' },
    ],
    fields: standardFields('suites', ['内置套件', '企业套件']),
  }),
  experts: defineCollection({
    id: 'experts', title: 'collection.experts.title', singularName: 'collection.experts.singularName', createLabel: 'collection.experts.createLabel',
    description: 'collection.experts.description', categories: ['企业自建', '内置市场'],
    columns: [
      { id: 'title', label: 'collection.experts.columns.title' }, { id: 'category', label: 'collection.experts.columns.category' },
      { id: 'owner', label: 'collection.experts.columns.owner' }, { id: 'status', label: 'collection.experts.columns.status' },
      { id: 'meta', label: 'collection.experts.columns.meta' }, { id: 'updatedAt', label: 'collection.experts.columns.updatedAt' },
    ],
    fields: standardFields('experts', ['企业自建', '内置市场']),
  }),
  instructions: defineCollection({
    id: 'instructions', title: 'collection.instructions.title', singularName: 'collection.instructions.singularName', createLabel: 'collection.instructions.createLabel',
    description: 'collection.instructions.description', categories: ['研发', '产品', '设计', '通用'],
    columns: [
      { id: 'title', label: 'collection.instructions.columns.title' }, { id: 'category', label: 'collection.instructions.columns.category' },
      { id: 'owner', label: 'collection.instructions.columns.owner' }, { id: 'status', label: 'collection.instructions.columns.status' },
      { id: 'meta', label: 'collection.instructions.columns.meta' }, { id: 'updatedAt', label: 'collection.instructions.columns.updatedAt' },
    ],
    fields: standardFields('instructions', ['研发', '产品', '设计', '通用']),
  }),
  connectors: defineCollection({
    id: 'connectors', title: 'collection.connectors.title', singularName: 'collection.connectors.singularName', createLabel: 'collection.connectors.createLabel',
    description: 'collection.connectors.description', categories: ['官方连接器', '自定义连接器'],
    columns: [
      { id: 'title', label: 'collection.connectors.columns.title' }, { id: 'category', label: 'collection.connectors.columns.category' },
      { id: 'owner', label: 'collection.connectors.columns.owner' }, { id: 'status', label: 'collection.connectors.columns.status' },
      { id: 'meta', label: 'collection.connectors.columns.meta' }, { id: 'updatedAt', label: 'collection.connectors.columns.updatedAt' },
    ],
    fields: standardFields('connectors', ['官方连接器', '自定义连接器']),
  }),
  'buddy-apps': defineCollection({
    id: 'buddy-apps', title: 'collection.buddy-apps.title', singularName: 'collection.buddy-apps.singularName', createLabel: 'collection.buddy-apps.createLabel',
    description: 'collection.buddy-apps.description', categories: ['效率', '研发', '客户服务', '数据'],
    columns: [
      { id: 'title', label: 'collection.buddy-apps.columns.title' }, { id: 'category', label: 'collection.buddy-apps.columns.category' },
      { id: 'owner', label: 'collection.buddy-apps.columns.owner' }, { id: 'status', label: 'collection.buddy-apps.columns.status' },
      { id: 'meta', label: 'collection.buddy-apps.columns.meta' }, { id: 'updatedAt', label: 'collection.buddy-apps.columns.updatedAt' },
    ],
    fields: standardFields('buddy-apps', ['效率', '研发', '客户服务', '数据']),
  }),
  agents: defineCollection({
    id: 'agents', title: 'collection.agents.title', singularName: 'collection.agents.singularName', createLabel: 'collection.agents.createLabel',
    description: 'collection.agents.description', categories: ['研发助手', '数据分析', '客户服务', '知识助手', '自动化'],
    columns: [
      { id: 'title', label: 'collection.agents.columns.title' }, { id: 'category', label: 'collection.agents.columns.category' },
      { id: 'owner', label: 'collection.agents.columns.owner' }, { id: 'status', label: 'collection.agents.columns.status' },
      { id: 'meta', label: 'collection.agents.columns.meta' }, { id: 'updatedAt', label: 'collection.agents.columns.updatedAt' },
    ],
    fields: standardFields('agents', ['研发助手', '数据分析', '客户服务', '知识助手', '自动化']),
  }),
  usage: defineCollection({
    id: 'usage', title: 'collection.usage.title', singularName: 'collection.usage.singularName', createLabel: 'collection.usage.createLabel',
    description: 'collection.usage.description', categories: ['公共 Credit', '模型调用', '企业智能体', '网盘容量'],
    columns: [
      { id: 'title', label: 'collection.usage.columns.title' }, { id: 'category', label: 'collection.usage.columns.category' },
      { id: 'owner', label: 'collection.usage.columns.owner' }, { id: 'status', label: 'collection.usage.columns.status' },
      { id: 'meta', label: 'collection.usage.columns.meta' }, { id: 'updatedAt', label: 'collection.usage.columns.updatedAt' },
    ],
    fields: standardFields('usage', ['公共 Credit', '模型调用', '企业智能体', '网盘容量']),
  }),
  'admin-logs': defineCollection({
    id: 'admin-logs', title: 'collection.admin-logs.title', singularName: 'collection.admin-logs.singularName', createLabel: 'collection.admin-logs.createLabel',
    description: 'collection.admin-logs.description', categories: [],
    columns: [
      { id: 'title', label: 'collection.admin-logs.columns.title' }, { id: 'category', label: 'collection.admin-logs.columns.category' },
      { id: 'owner', label: 'collection.admin-logs.columns.owner' }, { id: 'meta', label: 'collection.admin-logs.columns.meta' },
      { id: 'updatedAt', label: 'collection.admin-logs.columns.updatedAt' },
    ],
    fields: [],
  }),
  'conversation-logs': defineCollection({
    id: 'conversation-logs', title: 'collection.conversation-logs.title', singularName: 'collection.conversation-logs.singularName', createLabel: 'collection.conversation-logs.createLabel',
    description: 'collection.conversation-logs.description', categories: ['日常办公', '研发', '数据分析', '客户服务'],
    columns: [
      { id: 'title', label: 'collection.conversation-logs.columns.title' }, { id: 'category', label: 'collection.conversation-logs.columns.category' },
      { id: 'owner', label: 'collection.conversation-logs.columns.owner' }, { id: 'status', label: 'collection.conversation-logs.columns.status' },
      { id: 'meta', label: 'collection.conversation-logs.columns.meta' }, { id: 'updatedAt', label: 'collection.conversation-logs.columns.updatedAt' },
    ],
    fields: standardFields('conversation-logs', ['日常办公', '研发', '数据分析', '客户服务']),
  }),
  applications: defineCollection({
    id: 'applications', title: 'collection.applications.title', singularName: 'collection.applications.singularName', createLabel: 'collection.applications.createLabel',
    description: 'collection.applications.description', categories: ['内部系统', '数据服务', '自动化', '第三方集成'],
    columns: [
      { id: 'title', label: 'collection.applications.columns.title' }, { id: 'category', label: 'collection.applications.columns.category' },
      { id: 'owner', label: 'collection.applications.columns.owner' }, { id: 'status', label: 'collection.applications.columns.status' },
      { id: 'meta', label: 'collection.applications.columns.meta' }, { id: 'updatedAt', label: 'collection.applications.columns.updatedAt' },
    ],
    fields: standardFields('applications', ['内部系统', '数据服务', '自动化', '第三方集成']),
  }),
  orders: defineCollection({
    id: 'orders', title: 'collection.orders.title', singularName: 'collection.orders.singularName', createLabel: 'collection.orders.createLabel',
    description: 'collection.orders.description', categories: ['新购', '续费', '扩容', '增购'],
    columns: [
      { id: 'title', label: 'collection.orders.columns.title' }, { id: 'category', label: 'collection.orders.columns.category' },
      { id: 'owner', label: 'collection.orders.columns.owner' }, { id: 'status', label: 'collection.orders.columns.status' },
      { id: 'meta', label: 'collection.orders.columns.meta' }, { id: 'updatedAt', label: 'collection.orders.columns.updatedAt' },
    ],
    fields: standardFields('orders', ['新购', '续费', '扩容', '增购']),
  }),
} satisfies Readonly<Record<ConsoleCollectionId, ConsoleCollectionDefinition>>;

function collectionMessages(locale: ConsoleLocale): Readonly<Record<string, string>> {
  if (locale === 'zh-CN') {
    const { categories: _categories, ...messages } = shellCollectionZhCn;
    return messages;
  }
  const { categories: _categories, ...messages } = shellCollectionEnUs;
  return messages;
}

function categoryMessages(locale: ConsoleLocale): Readonly<Record<string, string>> {
  return locale === 'zh-CN' ? shellCollectionZhCn.categories : shellCollectionEnUs.categories;
}

function localizeField(field: ConsoleField, messages: Readonly<Record<string, string>>): ConsoleField {
  return {
    ...field,
    label: messages[field.label] ?? field.label,
    ...(field.placeholder === undefined ? {} : { placeholder: messages[field.placeholder] ?? field.placeholder }),
    ...(field.description === undefined ? {} : { description: messages[field.description] ?? field.description }),
  };
}

export function localizeConsoleCollection(id: ConsoleCollectionId, locale: ConsoleLocale): ConsoleCollectionDefinition {
  const definition = collectionBlueprints[id];
  const messages = collectionMessages(locale);
  const categories = categoryMessages(locale);
  return {
    ...definition,
    title: messages[definition.title] ?? definition.title,
    description: messages[definition.description] ?? definition.description,
    singularName: messages[definition.singularName] ?? definition.singularName,
    createLabel: messages[definition.createLabel] ?? definition.createLabel,
    columns: definition.columns.map((column) => ({ ...column, label: messages[column.label] ?? column.label })),
    fields: definition.fields.map((field) => ({
      ...localizeField(field, messages),
      defaultValue: field.defaultValue,
      ...(field.options === undefined ? {} : {
        options: field.options.map((option) => ({
          ...option,
          label: option.label.startsWith('category.') ? categories[option.value] ?? option.value : messages[option.label] ?? option.label,
        })),
      }),
    })),
  };
}

function canonicalCategory(value: string): string {
  if (value in shellCollectionZhCn.categories) return value;
  return Object.entries(shellCollectionEnUs.categories).find(([, label]) => label === value)?.[0] ?? value;
}

export function localizeConsoleCategory(_id: ConsoleCollectionId, value: string, locale: ConsoleLocale): string {
  return categoryMessages(locale)[canonicalCategory(value)] ?? value;
}

export function localizeConsoleOwner(_id: ConsoleCollectionId, value: string, locale: ConsoleLocale): string {
  return categoryMessages(locale)[canonicalCategory(value)] ?? value;
}

export function localizeConsoleRecordStatus(id: ConsoleCollectionId, status: ConsoleRecordStatus, locale: ConsoleLocale): string {
  const messages = collectionMessages(locale);
  const key = id === 'accounts' && status !== 'inactive' && status !== 'unknown' ? `accountStatus.${status}` : `status.${status}`;
  return messages[key] ?? status;
}

export const consoleCollections: Readonly<Record<ConsoleCollectionId, ConsoleCollectionDefinition>> = {
  accounts: localizeConsoleCollection('accounts', 'zh-CN'),
  roles: localizeConsoleCollection('roles', 'zh-CN'),
  'seat-members': localizeConsoleCollection('seat-members', 'zh-CN'),
  models: localizeConsoleCollection('models', 'zh-CN'),
  playbooks: localizeConsoleCollection('playbooks', 'zh-CN'),
  skills: localizeConsoleCollection('skills', 'zh-CN'),
  suites: localizeConsoleCollection('suites', 'zh-CN'),
  experts: localizeConsoleCollection('experts', 'zh-CN'),
  instructions: localizeConsoleCollection('instructions', 'zh-CN'),
  connectors: localizeConsoleCollection('connectors', 'zh-CN'),
  'buddy-apps': localizeConsoleCollection('buddy-apps', 'zh-CN'),
  agents: localizeConsoleCollection('agents', 'zh-CN'),
  usage: localizeConsoleCollection('usage', 'zh-CN'),
  'admin-logs': localizeConsoleCollection('admin-logs', 'zh-CN'),
  'conversation-logs': localizeConsoleCollection('conversation-logs', 'zh-CN'),
  applications: localizeConsoleCollection('applications', 'zh-CN'),
  orders: localizeConsoleCollection('orders', 'zh-CN'),
};

export function getConsoleCollection(id: ConsoleCollectionId, locale: ConsoleLocale = 'zh-CN'): ConsoleCollectionDefinition {
  return localizeConsoleCollection(id, locale);
}
