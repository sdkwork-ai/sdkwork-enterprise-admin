import type {
  ConsoleCollectionCapabilities,
  ConsoleCollectionId,
  ConsoleListQuery,
  ConsoleListResult,
  ConsoleLocale,
  ConsolePort,
  ConsoleRecord,
  ConsoleRecordStatus,
  ConsoleSettings,
  ConsoleSettingValue,
} from '@sdkwork/enterprise-admin-pc-core';
import { localConsoleSeedEnUs } from '../i18n/en-US/enterprise/local-console/seed.ts';
import { localConsoleSeedZhCn } from '../i18n/zh-CN/enterprise/local-console/seed.ts';

const STORAGE_KEY = 'sdkwork.enterprise-admin.preview.v1';
const SETTINGS_KEY = 'sdkwork.enterprise-admin.settings.v1';
const previewCapabilities: ConsoleCollectionCapabilities = {
  source: 'preview',
  canCreate: true,
  canUpdate: true,
  canRemove: true,
  canSearch: true,
  canFilterStatus: true,
  canFilterCategory: true,
};

const statusCycle: readonly ConsoleRecordStatus[] = ['active', 'active', 'active', 'pending', 'active', 'inactive', 'active', 'error'];
const fallbackCodes = {
  untitled: '@untitled', missingDescription: '@missing-description', defaultCategory: 'default',
  everyone: 'everyone', missingEmail: '@missing-email', missingPhone: '@missing-phone',
  notLoggedIn: '@not-signed-in', localPreview: '@local-preview',
} as const;

interface SeedRecordCopy {
  readonly title: string;
  readonly subtitle: string;
  readonly category: string;
  readonly owner: string;
  readonly meta: readonly string[];
}

function buildRecords(collectionId: ConsoleCollectionId, entries: readonly SeedRecordCopy[]): readonly ConsoleRecord[] {
  return entries.map((entry, index) => ({
    id: `${collectionId}-${index + 1}`,
    title: entry.title,
    subtitle: entry.subtitle,
    status: statusCycle[index % statusCycle.length] ?? 'active',
    category: localConsoleSeedZhCn[collectionId][index]?.category ?? entry.category,
    owner: entry.owner,
    meta: [...entry.meta],
    updatedAt: `2026-11-${String(28 - (index % 12)).padStart(2, '0')}T${String(10 + (index % 8)).padStart(2, '0')}:${String((index * 7 + 16) % 60).padStart(2, '0')}:00.000Z`,
  }));
}

export function createConsoleSeedRecords(locale: ConsoleLocale = 'zh-CN'): Readonly<Record<ConsoleCollectionId, readonly ConsoleRecord[]>> {
  const copy = locale === 'zh-CN' ? localConsoleSeedZhCn : localConsoleSeedEnUs;
  return {
    accounts: buildRecords('accounts', copy.accounts),
    roles: buildRecords('roles', copy.roles),
    'seat-members': buildRecords('seat-members', copy['seat-members']),
    models: buildRecords('models', copy.models),
    playbooks: buildRecords('playbooks', copy.playbooks),
    skills: buildRecords('skills', copy.skills),
    suites: buildRecords('suites', copy.suites),
    experts: buildRecords('experts', copy.experts),
    instructions: buildRecords('instructions', copy.instructions),
    connectors: buildRecords('connectors', copy.connectors),
    'buddy-apps': buildRecords('buddy-apps', copy['buddy-apps']),
    agents: buildRecords('agents', copy.agents),
    usage: buildRecords('usage', copy.usage),
    'admin-logs': buildRecords('admin-logs', copy['admin-logs']),
    'conversation-logs': buildRecords('conversation-logs', copy['conversation-logs']),
    applications: buildRecords('applications', copy.applications),
    orders: buildRecords('orders', copy.orders),
  };
}

const collectionIds: readonly ConsoleCollectionId[] = [
  'accounts', 'roles', 'seat-members', 'models', 'playbooks', 'skills', 'suites', 'experts',
  'instructions', 'connectors', 'buddy-apps', 'agents', 'usage', 'admin-logs', 'conversation-logs',
  'applications', 'orders',
];

function isRecordStatus(value: unknown): value is ConsoleRecordStatus {
  return value === 'unknown' || value === 'active' || value === 'inactive' || value === 'pending' || value === 'error' || value === 'expired';
}

function isConsoleRecord(value: unknown): value is ConsoleRecord {
  if (typeof value !== 'object' || value === null) return false;
  const candidate = value as Readonly<Record<string, unknown>>;
  return typeof candidate.id === 'string'
    && typeof candidate.title === 'string'
    && typeof candidate.subtitle === 'string'
    && typeof candidate.category === 'string'
    && typeof candidate.owner === 'string'
    && typeof candidate.updatedAt === 'string'
    && isRecordStatus(candidate.status)
    && Array.isArray(candidate.meta)
    && candidate.meta.every((entry) => typeof entry === 'string');
}

function isRecordStore(value: unknown): value is Partial<Record<ConsoleCollectionId, readonly ConsoleRecord[]>> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isSettings(value: unknown): value is ConsoleSettings {
  if (typeof value !== 'object' || value === null) return false;
  const values = (value as Readonly<Record<string, unknown>>).values;
  return typeof values === 'object' && values !== null && !Array.isArray(values)
    && Object.values(values).every((entry) => typeof entry === 'string' || typeof entry === 'number' || typeof entry === 'boolean'
      || (Array.isArray(entry) && entry.every((item) => typeof item === 'string')));
}

function sameSeedRecord(left: ConsoleRecord, candidates: readonly ConsoleRecord[]): boolean {
  const first = candidates[0];
  if (first === undefined || left.id !== first.id || left.updatedAt !== first.updatedAt) return false;
  const hasValue = (value: string, read: (record: ConsoleRecord) => string): boolean => candidates.some((candidate) => read(candidate) === value);
  return hasValue(left.title, (record) => record.title)
    && hasValue(left.subtitle, (record) => record.subtitle)
    && hasValue(left.category, (record) => record.category)
    && hasValue(left.owner, (record) => record.owner)
    && left.meta.length === first.meta.length
    && left.meta.every((value, index) => candidates.some((candidate) => candidate.meta[index] === value));
}

export function localizeConsoleRecord(record: ConsoleRecord, collectionId: ConsoleCollectionId, locale: ConsoleLocale): ConsoleRecord {
  const candidates = [
    ...createConsoleSeedRecords('zh-CN')[collectionId],
    ...createConsoleSeedRecords('en-US')[collectionId],
  ];
  if (sameSeedRecord(record, candidates)) {
    return createConsoleSeedRecords(locale)[collectionId].find((entry) => entry.id === record.id) ?? record;
  }
  const fallbacks = locale === 'zh-CN' ? localConsoleSeedZhCn.fallbacks : localConsoleSeedEnUs.fallbacks;
  const localize = (value: string): string => {
    const entry = Object.entries(fallbackCodes).find(([, code]) => code === value);
    if (entry !== undefined) return fallbacks[entry[0] as keyof typeof fallbacks];
    const legacy = Object.entries(localConsoleSeedZhCn.fallbacks).find(([, label]) => label === value)?.[0]
      ?? Object.entries(localConsoleSeedEnUs.fallbacks).find(([, label]) => label === value)?.[0];
    return legacy === undefined ? value : fallbacks[legacy as keyof typeof fallbacks];
  };
  return {
    ...record,
    title: localize(record.title),
    subtitle: localize(record.subtitle),
    category: localize(record.category),
    owner: localize(record.owner),
    meta: record.meta.map(localize),
  };
}

function readStore(locale: ConsoleLocale): Readonly<Record<ConsoleCollectionId, readonly ConsoleRecord[]>> {
  const seed = createConsoleSeedRecords(locale);
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw === null) return seed;
    const parsed: unknown = JSON.parse(raw);
    if (!isRecordStore(parsed)) return seed;
    const zhSeed = createConsoleSeedRecords('zh-CN');
    const enSeed = createConsoleSeedRecords('en-US');
    const canonicalSeeds = new Map<string, ConsoleRecord[]>();
    for (const id of collectionIds) {
      for (const entry of [...zhSeed[id], ...enSeed[id]]) {
        const candidates = canonicalSeeds.get(entry.id) ?? [];
        candidates.push(entry);
        canonicalSeeds.set(entry.id, candidates);
      }
    }
    return Object.fromEntries(collectionIds.map((id) => {
      const records = parsed[id];
      if (!Array.isArray(records) || !records.every(isConsoleRecord)) return [id, seed[id]];
      const localizedSeeds = new Map(seed[id].map((entry) => [entry.id, entry]));
      return [id, records.map((entry) => {
        const normalized = { ...entry, updatedAt: normalizeTimestamp(entry.updatedAt) };
        const canonical = canonicalSeeds.get(entry.id);
        const localized = localizedSeeds.get(entry.id);
        return canonical !== undefined && sameSeedRecord(normalized, canonical) && localized !== undefined ? { ...localized, status: entry.status } : normalized;
      })];
    })) as Record<ConsoleCollectionId, readonly ConsoleRecord[]>;
  } catch {
    return seed;
  }
}

function writeStore(store: Readonly<Record<ConsoleCollectionId, readonly ConsoleRecord[]>>): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
}

function cloneRecord(recordValue: ConsoleRecord): ConsoleRecord {
  return { ...recordValue, meta: [...recordValue.meta] };
}

function normalize(value: string): string {
  return value.trim().toLocaleLowerCase();
}

function normalizeTimestamp(value: string): string {
  const date = new Date(value);
  return Number.isFinite(date.getTime()) ? date.toISOString() : value;
}

const defaultSettings: Readonly<Record<string, ConsoleSettingValue>> = {
  companyName: '星海科技有限公司', companyDomain: 'acme.cn', contactEmail: 'admin@acme.cn',
  defaultLanding: 'assistant', defaultAssistant: 'knowledge', allowExternalShare: false, requireApproval: true,
  desktopWatermark: true, mobileWatermark: false, clipboardRestriction: 'readonly', sessionTimeout: '480',
  proxyEnabled: false, proxyHost: '', proxyPort: '8080', networkMode: 'public',
  meteringMode: 'credits', monthlyBudget: '1000000', budgetAlert: true,
  emailNotification: true, securityNotification: true, usageNotification: false,
};

export interface LocalConsoleServiceOptions {
  readonly now?: () => string;
  readonly locale?: () => ConsoleLocale;
}

export function createLocalConsoleService(options: LocalConsoleServiceOptions = {}): ConsolePort {
  const locale = (): ConsoleLocale => options.locale?.() ?? 'zh-CN';
  const now = options.now ?? (() => new Date().toISOString());
  return {
    async list(query: ConsoleListQuery): Promise<ConsoleListResult> {
      const store = readStore(locale());
      const keyword = normalize(query.keyword);
      const filtered = (store[query.collectionId] ?? []).filter((entry) => {
        const matchesKeyword = keyword.length === 0 || normalize([entry.title, entry.subtitle, entry.owner, ...entry.meta].join(' ')).includes(keyword);
        return matchesKeyword
          && (query.status === 'all' || entry.status === query.status)
          && (query.category === 'all' || entry.category === query.category);
      });
      const safePageSize = Math.min(100, Math.max(1, Math.floor(query.pageSize)));
      const safePage = Math.max(1, Math.floor(query.page));
      const start = (safePage - 1) * safePageSize;
      return {
        items: filtered.slice(start, start + safePageSize).map(cloneRecord),
        total: filtered.length,
        page: safePage,
        pageSize: safePageSize,
      };
    },
    async create(collectionId, values): Promise<ConsoleRecord> {
      const store = readStore(locale());
      const status = values.status;
      const created: ConsoleRecord = {
        id: `${collectionId}-${crypto.randomUUID()}`,
        title: values.title?.trim() || fallbackCodes.untitled,
        subtitle: values.subtitle?.trim() || fallbackCodes.missingDescription,
        category: values.category?.trim() || fallbackCodes.defaultCategory,
        owner: values.owner?.trim() || fallbackCodes.everyone,
        status: isRecordStatus(status) ? status : 'active',
        meta: collectionId === 'accounts' ? [values.email?.trim() || fallbackCodes.missingEmail, values.meta1?.trim() || fallbackCodes.missingPhone, fallbackCodes.notLoggedIn] : [fallbackCodes.localPreview, now()],
        updatedAt: now(),
      };
      writeStore({ ...store, [collectionId]: [created, ...(store[collectionId] ?? [])] });
      return cloneRecord(created);
    },
    async update(recordValue): Promise<ConsoleRecord> {
      const store = readStore(locale());
      let updated: ConsoleRecord | null = null;
      for (const collectionId of collectionIds) {
        if (!store[collectionId]?.some((entry) => entry.id === recordValue.id)) continue;
        updated = { ...cloneRecord(recordValue), updatedAt: now() };
        writeStore({
          ...store,
          [collectionId]: (store[collectionId] ?? []).map((entry) => entry.id === recordValue.id ? updated : entry),
        });
        break;
      }
      if (updated === null) throw new Error(locale() === 'zh-CN' ? localConsoleSeedZhCn.fallbacks.recordNotFound : localConsoleSeedEnUs.fallbacks.recordNotFound);
      return cloneRecord(updated);
    },
    async remove(collectionId, ids): Promise<void> {
      const store = readStore(locale());
      const targetIds = new Set(ids);
      writeStore({ ...store, [collectionId]: (store[collectionId] ?? []).filter((entry) => !targetIds.has(entry.id)) });
    },
    describeCollection: () => previewCapabilities,
    async readSettings(): Promise<ConsoleSettings> {
      try {
        const raw = localStorage.getItem(SETTINGS_KEY);
        if (raw === null) return { values: { ...defaultSettings } };
        const parsed: unknown = JSON.parse(raw);
        return isSettings(parsed) ? parsed : { values: { ...defaultSettings } };
      } catch {
        return { values: { ...defaultSettings } };
      }
    },
    async saveSettings(values): Promise<ConsoleSettings> {
      const current = await this.readSettings();
      const next = { values: { ...current.values, ...values } };
      localStorage.setItem(SETTINGS_KEY, JSON.stringify(next));
      return next;
    },
  };
}
