import type {
  ConsoleCollectionDefinition,
  ConsoleCollectionId,
  ConsoleField,
  ConsoleLocale,
  ConsoleRecordStatus,
} from '@sdkwork/enterprise-admin-pc-core';
import { shellCollectionZhCn } from '../i18n/zh-CN/enterprise/shell/collection.js';
import { shellCollectionEnUs } from '../i18n/en-US/enterprise/shell/collection.js';

/**
 * Collection blueprints carry stable category codes only. User-facing category
 * copy lives in the package-local `zh-CN`/`en-US` shell catalogs
 * (`shellCollectionZhCn.categories` / `shellCollectionEnUs.categories`), keyed
 * by the same canonical codes, so these definitions stay locale-neutral
 * (`I18N_SPEC.md` §1).
 */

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
  defaultValue: options[0] ?? 'default',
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
      { ...nameField, label: 'field.roleNameEn.label', placeholder: 'field.roleNameEn.placeholder' },
      {
        id: 'titleZh', label: 'field.roleNameZh.label', type: 'text', required: true,
        placeholder: 'field.roleNameZh.placeholder', defaultValue: '',
      },
      { ...usernameField, label: 'field.roleCode.label', placeholder: 'field.roleCode.placeholder' },
      {
        id: 'status', label: 'field.status.label', type: 'select', defaultValue: 'active',
        options: [{ value: 'active', label: 'status.active' }, { value: 'inactive', label: 'status.inactive' }],
      },
    ],
  }),
  'seat-members': defineCollection({
    id: 'seat-members', title: 'collection.seat-members.title', singularName: 'collection.seat-members.singularName', createLabel: 'collection.seat-members.createLabel',
    description: 'collection.seat-members.description', categories: ['specific-members', 'automatic', 'on-sign-in'],
    columns: [
      { id: 'title', label: 'collection.seat-members.columns.title' }, { id: 'category', label: 'collection.seat-members.columns.category' },
      { id: 'owner', label: 'collection.seat-members.columns.owner' }, { id: 'status', label: 'collection.seat-members.columns.status' },
      { id: 'meta', label: 'collection.seat-members.columns.meta' }, { id: 'updatedAt', label: 'collection.seat-members.columns.updatedAt' },
    ],
    fields: standardFields('seat-members', ['specific-members', 'automatic', 'on-sign-in']),
  }),
  models: defineCollection({
    id: 'models', title: 'collection.models.title', singularName: 'collection.models.singularName', createLabel: 'collection.models.createLabel',
    description: 'collection.models.description', categories: ['builtin-model', 'custom-model'],
    columns: [
      { id: 'title', label: 'collection.models.columns.title' }, { id: 'category', label: 'collection.models.columns.category' },
      { id: 'owner', label: 'collection.models.columns.owner' }, { id: 'status', label: 'collection.models.columns.status' },
      { id: 'meta', label: 'collection.models.columns.meta' }, { id: 'updatedAt', label: 'collection.models.columns.updatedAt' },
    ],
    fields: standardFields('models', ['builtin-model', 'custom-model']),
  }),
  playbooks: defineCollection({
    id: 'playbooks', title: 'collection.playbooks.title', singularName: 'collection.playbooks.singularName', createLabel: 'collection.playbooks.createLabel',
    description: 'collection.playbooks.description', categories: ['data-analytics', 'engineering', 'marketing', 'design', 'operations'],
    columns: [
      { id: 'title', label: 'collection.playbooks.columns.title' }, { id: 'category', label: 'collection.playbooks.columns.category' },
      { id: 'owner', label: 'collection.playbooks.columns.owner' }, { id: 'status', label: 'collection.playbooks.columns.status' },
      { id: 'meta', label: 'collection.playbooks.columns.meta' }, { id: 'updatedAt', label: 'collection.playbooks.columns.updatedAt' },
    ],
    fields: standardFields('playbooks', ['data-analytics', 'engineering', 'marketing', 'design', 'operations']),
  }),
  skills: defineCollection({
    id: 'skills', title: 'collection.skills.title', singularName: 'collection.skills.singularName', createLabel: 'collection.skills.createLabel',
    description: 'collection.skills.description', categories: ['builtin', 'enterprise-skill', 'skillhub', 'suite'],
    columns: [
      { id: 'title', label: 'collection.skills.columns.title' }, { id: 'category', label: 'collection.skills.columns.category' },
      { id: 'owner', label: 'collection.skills.columns.owner' }, { id: 'status', label: 'collection.skills.columns.status' },
      { id: 'meta', label: 'collection.skills.columns.meta' }, { id: 'updatedAt', label: 'collection.skills.columns.updatedAt' },
    ],
    fields: standardFields('skills', ['builtin', 'enterprise-skill', 'skillhub', 'suite']),
  }),
  suites: defineCollection({
    id: 'suites', title: 'collection.suites.title', singularName: 'collection.suites.singularName', createLabel: 'collection.suites.createLabel',
    description: 'collection.suites.description', categories: ['builtin-suite', 'enterprise-suite'],
    columns: [
      { id: 'title', label: 'collection.suites.columns.title' }, { id: 'category', label: 'collection.suites.columns.category' },
      { id: 'owner', label: 'collection.suites.columns.owner' }, { id: 'status', label: 'collection.suites.columns.status' },
      { id: 'meta', label: 'collection.suites.columns.meta' }, { id: 'updatedAt', label: 'collection.suites.columns.updatedAt' },
    ],
    fields: standardFields('suites', ['builtin-suite', 'enterprise-suite']),
  }),
  experts: defineCollection({
    id: 'experts', title: 'collection.experts.title', singularName: 'collection.experts.singularName', createLabel: 'collection.experts.createLabel',
    description: 'collection.experts.description', categories: ['custom', 'builtin-marketplace'],
    columns: [
      { id: 'title', label: 'collection.experts.columns.title' }, { id: 'category', label: 'collection.experts.columns.category' },
      { id: 'owner', label: 'collection.experts.columns.owner' }, { id: 'status', label: 'collection.experts.columns.status' },
      { id: 'meta', label: 'collection.experts.columns.meta' }, { id: 'updatedAt', label: 'collection.experts.columns.updatedAt' },
    ],
    fields: standardFields('experts', ['custom', 'builtin-marketplace']),
  }),
  instructions: defineCollection({
    id: 'instructions', title: 'collection.instructions.title', singularName: 'collection.instructions.singularName', createLabel: 'collection.instructions.createLabel',
    description: 'collection.instructions.description', categories: ['engineering', 'product', 'design', 'general'],
    columns: [
      { id: 'title', label: 'collection.instructions.columns.title' }, { id: 'category', label: 'collection.instructions.columns.category' },
      { id: 'owner', label: 'collection.instructions.columns.owner' }, { id: 'status', label: 'collection.instructions.columns.status' },
      { id: 'meta', label: 'collection.instructions.columns.meta' }, { id: 'updatedAt', label: 'collection.instructions.columns.updatedAt' },
    ],
    fields: standardFields('instructions', ['engineering', 'product', 'design', 'general']),
  }),
  connectors: defineCollection({
    id: 'connectors', title: 'collection.connectors.title', singularName: 'collection.connectors.singularName', createLabel: 'collection.connectors.createLabel',
    description: 'collection.connectors.description', categories: ['official-connector', 'custom-connector'],
    columns: [
      { id: 'title', label: 'collection.connectors.columns.title' }, { id: 'category', label: 'collection.connectors.columns.category' },
      { id: 'owner', label: 'collection.connectors.columns.owner' }, { id: 'status', label: 'collection.connectors.columns.status' },
      { id: 'meta', label: 'collection.connectors.columns.meta' }, { id: 'updatedAt', label: 'collection.connectors.columns.updatedAt' },
    ],
    fields: standardFields('connectors', ['official-connector', 'custom-connector']),
  }),
  'apps': defineCollection({
    id: 'apps', title: 'collection.apps.title', singularName: 'collection.apps.singularName', createLabel: 'collection.apps.createLabel',
    description: 'collection.apps.description', categories: ['productivity', 'engineering', 'customer-service', 'data'],
    columns: [
      { id: 'title', label: 'collection.apps.columns.title' }, { id: 'category', label: 'collection.apps.columns.category' },
      { id: 'owner', label: 'collection.apps.columns.owner' }, { id: 'status', label: 'collection.apps.columns.status' },
      { id: 'meta', label: 'collection.apps.columns.meta' }, { id: 'updatedAt', label: 'collection.apps.columns.updatedAt' },
    ],
    fields: standardFields('apps', ['productivity', 'engineering', 'customer-service', 'data']),
  }),
  agents: defineCollection({
    id: 'agents', title: 'collection.agents.title', singularName: 'collection.agents.singularName', createLabel: 'collection.agents.createLabel',
    description: 'collection.agents.description', categories: ['engineering-assistant', 'data-analytics', 'customer-service', 'knowledge-assistant', 'automation'],
    columns: [
      { id: 'title', label: 'collection.agents.columns.title' }, { id: 'category', label: 'collection.agents.columns.category' },
      { id: 'owner', label: 'collection.agents.columns.owner' }, { id: 'status', label: 'collection.agents.columns.status' },
      { id: 'meta', label: 'collection.agents.columns.meta' }, { id: 'updatedAt', label: 'collection.agents.columns.updatedAt' },
    ],
    fields: standardFields('agents', ['engineering-assistant', 'data-analytics', 'customer-service', 'knowledge-assistant', 'automation']),
  }),
  usage: defineCollection({
    id: 'usage', title: 'collection.usage.title', singularName: 'collection.usage.singularName', createLabel: 'collection.usage.createLabel',
    description: 'collection.usage.description', categories: ['shared-credit', 'model-calls', 'enterprise-agent', 'drive-storage'],
    columns: [
      { id: 'title', label: 'collection.usage.columns.title' }, { id: 'category', label: 'collection.usage.columns.category' },
      { id: 'owner', label: 'collection.usage.columns.owner' }, { id: 'status', label: 'collection.usage.columns.status' },
      { id: 'meta', label: 'collection.usage.columns.meta' }, { id: 'updatedAt', label: 'collection.usage.columns.updatedAt' },
    ],
    fields: standardFields('usage', ['shared-credit', 'model-calls', 'enterprise-agent', 'drive-storage']),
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
    description: 'collection.conversation-logs.description', categories: ['daily-work', 'engineering', 'data-analytics', 'customer-service'],
    columns: [
      { id: 'title', label: 'collection.conversation-logs.columns.title' }, { id: 'category', label: 'collection.conversation-logs.columns.category' },
      { id: 'owner', label: 'collection.conversation-logs.columns.owner' }, { id: 'status', label: 'collection.conversation-logs.columns.status' },
      { id: 'meta', label: 'collection.conversation-logs.columns.meta' }, { id: 'updatedAt', label: 'collection.conversation-logs.columns.updatedAt' },
    ],
    fields: standardFields('conversation-logs', ['daily-work', 'engineering', 'data-analytics', 'customer-service']),
  }),
  applications: defineCollection({
    id: 'applications', title: 'collection.applications.title', singularName: 'collection.applications.singularName', createLabel: 'collection.applications.createLabel',
    description: 'collection.applications.description', categories: ['internal-system', 'data-service', 'automation', 'third-party-integration'],
    columns: [
      { id: 'title', label: 'collection.applications.columns.title' }, { id: 'category', label: 'collection.applications.columns.category' },
      { id: 'owner', label: 'collection.applications.columns.owner' }, { id: 'status', label: 'collection.applications.columns.status' },
      { id: 'meta', label: 'collection.applications.columns.meta' }, { id: 'updatedAt', label: 'collection.applications.columns.updatedAt' },
    ],
    fields: standardFields('applications', ['internal-system', 'data-service', 'automation', 'third-party-integration']),
  }),
  orders: defineCollection({
    id: 'orders', title: 'collection.orders.title', singularName: 'collection.orders.singularName', createLabel: 'collection.orders.createLabel',
    description: 'collection.orders.description', categories: ['new-purchase', 'renewal', 'expansion', 'add-on'],
    columns: [
      { id: 'title', label: 'collection.orders.columns.title' }, { id: 'category', label: 'collection.orders.columns.category' },
      { id: 'owner', label: 'collection.orders.columns.owner' }, { id: 'status', label: 'collection.orders.columns.status' },
      { id: 'meta', label: 'collection.orders.columns.meta' }, { id: 'updatedAt', label: 'collection.orders.columns.updatedAt' },
    ],
    fields: standardFields('orders', ['new-purchase', 'renewal', 'expansion', 'add-on']),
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

const canonicalCategoryKeys: ReadonlySet<string> = new Set(Object.keys(shellCollectionZhCn.categories));

/**
 * Maps any category/owner value to its canonical stable code: SDK-provided
 * codes pass through, and legacy localized labels (including values persisted
 * before the catalog migration) resolve back to their canonical code.
 */
function canonicalCategory(value: string): string {
  if (canonicalCategoryKeys.has(value)) return value;
  return Object.entries(shellCollectionEnUs.categories).find(([, label]) => label === value)?.[0]
    ?? Object.entries(shellCollectionZhCn.categories).find(([, label]) => label === value)?.[0]
    ?? value;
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
  'apps': localizeConsoleCollection('apps', 'zh-CN'),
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
