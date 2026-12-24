import { useEffect, useMemo, useRef, useState, type FormEvent, type KeyboardEvent, type ReactNode } from 'react';
import { EnterpriseAdminModal } from '../components/EnterpriseAdminModal.tsx';
import type { ModelsPageMessages } from '../i18n/index.ts';
import {
  ENTERPRISE_ADMIN_ACCOUNT_GROUP_FALLBACK_MODES,
  ENTERPRISE_ADMIN_ACCOUNT_GROUP_ROUTING_STRATEGIES,
  ENTERPRISE_ADMIN_ACCOUNT_GROUP_TYPES,
  type EnterpriseAdminAccountGroupCommand,
  type EnterpriseAdminAccountGroupTagOption,
  type EnterpriseAdminGroupOfficialRate,
  type EnterpriseAdminGroupPrice,
  type EnterpriseAdminGroupPriceInput,
  type EnterpriseAdminModelGroupsService,
  type EnterpriseAdminResourceVendor,
  type EnterpriseAdminSupplierModelEntry,
  type EnterpriseAdminUpstreamAccountGroup,
} from '../services/enterpriseAdminModelGroupsService.ts';
import { SearchableSelect } from './SearchableSelect.tsx';

type AccessTab = 'allowed' | 'forbidden' | 'price';
type PriceMode = 'multiplier' | 'markup' | 'unit_price' | 'free';
type GroupType = EnterpriseAdminUpstreamAccountGroup['groupType'];

interface PriceDraft {
  readonly id?: string;
  readonly resourceType: string;
  readonly catalogKey: string;
  readonly operationCode: string;
  readonly meterCode: string;
  readonly regionCode: string;
  readonly providerCode: string;
  readonly currencyCode: string;
  readonly priceMode: Exclude<PriceMode, 'free'> | 'free';
  readonly multiplier: string;
  readonly markupAmount: string;
  readonly unitPriceOverride: string;
  readonly effectiveFrom: string;
  readonly effectiveTo: string;
  readonly billingSchedule?: EnterpriseAdminGroupPriceInput['billingSchedule'];
}

interface RateRow {
  readonly key: string;
  readonly catalogKey: string;
  readonly label: string;
  readonly vendorCode: string;
  readonly meterCode: string;
  readonly meterLabel: string;
  readonly regionCode: string;
  readonly unitCode: string;
  readonly unitSize: string;
  readonly currencyCode: string;
  readonly unitPrice: string;
}

const TAG_FALLBACK_KEYS: Readonly<Record<string, keyof ModelsPageMessages>> = {
  stable: 'tagStable',
  hot: 'tagHot',
  recommended: 'tagRecommended',
  promotion: 'tagPromotion',
  new: 'tagNew',
  premium: 'tagPremium',
  high_value: 'tagHighValue',
  official: 'tagOfficial',
  beta: 'tagBeta',
  limited: 'tagLimited',
};

function interpolate(template: string, values: Readonly<Record<string, string | number>>): string {
  return template.replace(/\{([a-zA-Z0-9_]+)\}/gu, (match, key: string) => {
    const value = values[key];
    return value === undefined ? match : String(value);
  });
}

function priceKey(price: Pick<PriceDraft, 'catalogKey' | 'meterCode' | 'regionCode'>): string {
  return `${price.catalogKey.trim().toUpperCase()}::${price.meterCode.trim().toUpperCase()}::${price.regionCode.trim().toUpperCase()}`;
}

function normalizeEntries(entries: readonly EnterpriseAdminSupplierModelEntry[]): EnterpriseAdminSupplierModelEntry[] {
  const byVendor = new Map<string, { vendorCode: string; models: string[] }>();
  for (const entry of entries) {
    const vendorCode = entry.vendorCode.trim();
    if (vendorCode === '') continue;
    const key = vendorCode.toLowerCase();
    const existing = byVendor.get(key) ?? { vendorCode, models: [] };
    const seen = new Set(existing.models.map((model) => model.toLowerCase()));
    for (const raw of entry.models) {
      const model = raw.trim();
      if (model === '' || seen.has(model.toLowerCase())) continue;
      seen.add(model.toLowerCase());
      existing.models.push(model);
    }
    byVendor.set(key, existing);
  }
  return [...byVendor.values()];
}

function parseModelNames(value: string): string[] {
  return value.split(/[,，\n]/u).map((model) => model.trim()).filter(Boolean);
}

function draftFromPrice(price: EnterpriseAdminGroupPrice): PriceDraft {
  const mode = price.priceMode === 'markup' || price.priceMode === 'unit_price' || price.priceMode === 'free'
    ? price.priceMode
    : 'multiplier';
  return {
    ...(price.id ? { id: price.id } : {}),
    resourceType: price.resourceType.trim() || 'model',
    catalogKey: price.catalogKey,
    operationCode: price.operationCode,
    meterCode: price.meterCode,
    regionCode: price.regionCode,
    providerCode: price.providerCode,
    currencyCode: price.currencyCode || 'CNY',
    priceMode: mode,
    multiplier: price.multiplier || '1',
    markupAmount: price.markupAmount || '0',
    unitPriceOverride: price.unitPriceOverride ?? '',
    effectiveFrom: price.effectiveFrom,
    effectiveTo: price.effectiveTo ?? '',
    ...(price.billingSchedule ? { billingSchedule: price.billingSchedule } : {}),
  };
}

function draftToInput(draft: PriceDraft): EnterpriseAdminGroupPriceInput {
  return {
    ...(draft.id ? { id: draft.id } : {}),
    resourceType: draft.resourceType || 'model',
    catalogKey: draft.catalogKey,
    operationCode: draft.operationCode,
    meterCode: draft.meterCode,
    regionCode: draft.regionCode,
    providerCode: draft.providerCode,
    currencyCode: draft.currencyCode || 'CNY',
    priceMode: draft.priceMode,
    effectiveFrom: draft.effectiveFrom || new Date().toISOString(),
    ...(draft.effectiveTo.trim() ? { effectiveTo: draft.effectiveTo.trim() } : {}),
    ...(draft.priceMode === 'multiplier' ? { multiplier: draft.multiplier.trim() || '1' } : {}),
    ...(draft.priceMode === 'markup' ? { markupAmount: draft.markupAmount.trim() || '0' } : {}),
    ...(draft.priceMode === 'unit_price' ? { unitPriceOverride: draft.unitPriceOverride.trim() } : {}),
    ...(draft.billingSchedule ? { billingSchedule: draft.billingSchedule } : {}),
  };
}

function numeric(value: string): number | null {
  const trimmed = value.trim();
  if (!/^(?:[0-9]+(?:\.[0-9]+)?|\.[0-9]+)$/u.test(trimmed)) return null;
  const parsed = Number(trimmed);
  return Number.isFinite(parsed) ? parsed : null;
}

function amount(value: number, currency: string): string {
  if (value === 0) return '0';
  return `${currency} ${Number(value.toFixed(6)).toString()}`;
}

function rateMatchesEntry(rate: EnterpriseAdminGroupOfficialRate, entries: readonly EnterpriseAdminSupplierModelEntry[]): boolean {
  if (entries.length === 0) return false;
  const vendor = rate.vendorCode.trim().toLowerCase();
  const model = (rate.catalogKey ?? '').trim().toLowerCase();
  return entries.some((entry) => {
    if (entry.vendorCode.trim().toLowerCase() !== vendor) return false;
    if (entry.models.length === 0) return true;
    return entry.models.some((item) => {
      const wanted = item.trim().toLowerCase();
      return wanted === model || wanted === model.split('/').pop();
    });
  });
}

function rateRows(
  rates: readonly EnterpriseAdminGroupOfficialRate[],
  entries: readonly EnterpriseAdminSupplierModelEntry[],
  query: string,
): RateRow[] {
  const rows = new Map<string, RateRow>();
  const standardRows = new Set<string>();
  for (const rate of rates) {
    const catalogKey = (rate.catalogKey ?? '').trim();
    if (catalogKey === '' || !rateMatchesEntry(rate, entries)) continue;
    const key = `${catalogKey.toUpperCase()}::${rate.meterCode.toUpperCase()}::${rate.regionCode.toUpperCase()}`;
    const standard = rate.rateVariant === undefined || rate.rateVariant === 'standard';
    if (standardRows.has(key) || (rows.has(key) && !standard)) continue;
    const row: RateRow = {
      key,
      catalogKey,
      label: rate.productDisplayName?.trim() || catalogKey,
      vendorCode: rate.vendorCode,
      meterCode: rate.meterCode,
      meterLabel: rate.meterDisplayName || rate.meterCode,
      regionCode: rate.regionCode,
      unitCode: rate.unitCode,
      unitSize: rate.unitSize,
      currencyCode: rate.currencyCode,
      unitPrice: rate.unitPrice,
    };
    rows.set(key, row);
    if (standard) standardRows.add(key);
  }
  const keyword = query.trim().toLowerCase();
  return [...rows.values()]
    .filter((row) => keyword === ''
      || row.label.toLowerCase().includes(keyword)
      || row.catalogKey.toLowerCase().includes(keyword)
      || row.meterLabel.toLowerCase().includes(keyword)
      || row.meterCode.toLowerCase().includes(keyword))
    .sort((left, right) => left.label.localeCompare(right.label) || left.meterCode.localeCompare(right.meterCode));
}

function salePriceOf(row: RateRow, draft: PriceDraft | undefined, saleMultiplier: string): string {
  const base = numeric(row.unitPrice);
  if (base === null) return '—';
  if (draft === undefined) {
    const multiplier = numeric(saleMultiplier) ?? 1;
    return amount(base * multiplier, row.currencyCode);
  }
  switch (draft.priceMode) {
    case 'free':
      return amount(0, row.currencyCode);
    case 'unit_price': {
      const fixed = numeric(draft.unitPriceOverride);
      return fixed === null ? '—' : amount(fixed, row.currencyCode);
    }
    case 'markup': {
      const markup = numeric(draft.markupAmount);
      return markup === null ? '—' : amount(base + markup, row.currencyCode);
    }
    case 'multiplier': {
      const multiplier = numeric(draft.multiplier);
      return multiplier === null ? '—' : amount(base * multiplier, row.currencyCode);
    }
  }
}

function tagLabel(
  option: EnterpriseAdminAccountGroupTagOption,
  messages: ModelsPageMessages,
  locale: 'zh-CN' | 'en-US',
): string {
  const exact = option.labels[locale]?.trim();
  if (exact) return exact;
  const fallback = option.labels[locale === 'zh-CN' ? 'en-US' : 'zh-CN']?.trim();
  if (fallback) return fallback;
  const key = TAG_FALLBACK_KEYS[option.code];
  return key === undefined ? option.code : messages[key];
}

function builtInTags(messages: ModelsPageMessages): EnterpriseAdminAccountGroupTagOption[] {
  return Object.entries(TAG_FALLBACK_KEYS).map(([code, key]) => ({
    code,
    labels: { 'en-US': messages[key] },
    color: 'slate',
    status: 1,
    system: true,
  }));
}

interface FormState {
  readonly groupName: string;
  readonly groupType: GroupType;
  readonly environment: number;
  readonly routingStrategy: EnterpriseAdminUpstreamAccountGroup['routingStrategy'];
  readonly fallbackMode: EnterpriseAdminUpstreamAccountGroup['fallbackMode'];
  readonly saleMultiplier: string;
  readonly priority: string;
  readonly status: EnterpriseAdminUpstreamAccountGroup['status'];
  readonly description: string;
  readonly tags: readonly string[];
}

function formFromGroup(group: EnterpriseAdminUpstreamAccountGroup | null): FormState {
  return {
    groupName: group?.groupName ?? '',
    groupType: group?.groupType ?? 'llm',
    environment: group?.environment ?? 1,
    routingStrategy: group?.routingStrategy ?? 'least_cost',
    fallbackMode: group?.fallbackMode ?? 'cross_supplier',
    saleMultiplier: group?.saleMultiplier || '1',
    priority: group === null ? '100' : String(group.priority),
    status: group?.status ?? 'active',
    description: group?.description ?? '',
    tags: group?.tags ?? [],
  };
}

export function AccountGroupDialog({
  service,
  group,
  messages,
  locale,
  onClose,
  onSaved,
}: {
  readonly service: EnterpriseAdminModelGroupsService;
  readonly group: EnterpriseAdminUpstreamAccountGroup | null;
  readonly messages: ModelsPageMessages;
  readonly locale: 'zh-CN' | 'en-US';
  readonly onClose: () => void;
  readonly onSaved: (group: EnterpriseAdminUpstreamAccountGroup, created: boolean) => void;
}) {
  const titleId = useRef(`account-group-title-${Math.random().toString(36).slice(2)}`);
  const nameRef = useRef<HTMLInputElement>(null);
  const [form, setForm] = useState<FormState>(() => formFromGroup(group));
  const [allowed, setAllowed] = useState<EnterpriseAdminSupplierModelEntry[]>(
    () => normalizeEntries(group?.modelWhitelist.length ? group.modelWhitelist : group?.supportedModels ?? []),
  );
  const [blocked, setBlocked] = useState<EnterpriseAdminSupplierModelEntry[]>(
    () => normalizeEntries(group?.modelBlacklist ?? []),
  );
  const [persisted, setPersisted] = useState<EnterpriseAdminUpstreamAccountGroup | null>(group);
  const [createdHere, setCreatedHere] = useState(false);
  const [activeTab, setActiveTab] = useState<AccessTab>('allowed');
  const [tags, setTags] = useState<readonly EnterpriseAdminAccountGroupTagOption[]>(() => builtInTags(messages));
  const [rates, setRates] = useState<readonly EnterpriseAdminGroupOfficialRate[]>([]);
  const [resourceVendors, setResourceVendors] = useState<readonly EnterpriseAdminResourceVendor[]>([]);
  const [ratesState, setRatesState] = useState<'loading' | 'ready' | 'failed'>('loading');
  const [prices, setPrices] = useState<PriceDraft[]>([]);
  const [pricesDirty, setPricesDirty] = useState(false);
  const [pricesState, setPricesState] = useState<'idle' | 'loading' | 'ready' | 'failed'>(group === null ? 'ready' : 'loading');
  const [vendorModels, setVendorModels] = useState<Readonly<Record<string, readonly string[]>>>({});
  const [pickerVendor, setPickerVendor] = useState('');
  const [addingVendor, setAddingVendor] = useState(false);
  const [modelQuery, setModelQuery] = useState<Record<string, string>>({});
  const [priceQuery, setPriceQuery] = useState('');
  const [batchMultiplier, setBatchMultiplier] = useState('1');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [priceError, setPriceError] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    void service.listGroupTags(controller.signal).then((items) => {
      if (!controller.signal.aborted && items.length > 0) setTags(items);
    }).catch(() => undefined);
    return () => controller.abort();
  }, [service]);

  useEffect(() => {
    const controller = new AbortController();
    void service.listResourceVendors(controller.signal).then((items) => {
      if (!controller.signal.aborted) setResourceVendors(items);
    }).catch(() => undefined);
    return () => controller.abort();
  }, [service]);

  useEffect(() => {
    const controller = new AbortController();
    setRatesState('loading');
    void service.listOfficialRates(controller.signal).then((items) => {
      if (controller.signal.aborted) return;
      setRates(items);
      setRatesState('ready');
    }).catch(() => {
      if (!controller.signal.aborted) setRatesState('failed');
    });
    return () => controller.abort();
  }, [service]);

  useEffect(() => {
    if (group === null) return undefined;
    const controller = new AbortController();
    setPricesState('loading');
    void service.listGroupPrices(group.id, controller.signal).then((items) => {
      if (controller.signal.aborted) return;
      setPrices(items.map(draftFromPrice));
      setPricesState('ready');
    }).catch(() => {
      if (!controller.signal.aborted) setPricesState('failed');
    });
    return () => controller.abort();
  }, [group, service]);

  useEffect(() => {
    if (allowed.length === 0) return undefined;
    let cancelled = false;
    void service.previewGroupModels(form.groupType, allowed.map((entry) => entry.vendorCode)).then((entries) => {
      if (cancelled) return;
      setVendorModels((current) => {
        const next: Record<string, readonly string[]> = { ...current };
        for (const entry of entries) next[entry.vendorCode.toLowerCase()] = entry.models;
        return next;
      });
    }).catch(() => undefined);
    return () => { cancelled = true; };
  }, [allowed, form.groupType, service]);

  const availableVendors = useMemo(() => {
    const codes = new Map<string, { code: string; label: string }>();
    for (const rate of rates) {
      const code = rate.vendorCode.trim();
      if (code !== '') codes.set(code.toLowerCase(), { code, label: code });
    }
    for (const vendor of resourceVendors) codes.set(vendor.code.toLowerCase(), vendor);
    for (const entry of [...allowed, ...blocked]) {
      const code = entry.vendorCode.trim();
      if (code !== '' && !codes.has(code.toLowerCase())) codes.set(code.toLowerCase(), { code, label: code });
    }
    const selected = new Set(allowed.map((entry) => entry.vendorCode.toLowerCase()));
    return [...codes.values()]
      .sort((left, right) => left.label.localeCompare(right.label))
      .map((vendor) => ({ ...vendor, selected: selected.has(vendor.code.toLowerCase()) }));
  }, [allowed, blocked, rates, resourceVendors]);

  const addableVendors = availableVendors.filter((vendor) => !vendor.selected);
  const rows = useMemo(() => rateRows(rates, allowed, priceQuery), [allowed, priceQuery, rates]);
  const modelCount = allowed.reduce((sum, entry) => sum + (entry.models.length > 0
    ? entry.models.length
    : (vendorModels[entry.vendorCode.toLowerCase()]?.length ?? 1)), 0);

  const patchForm = (patch: Partial<FormState>): void => setForm((current) => ({ ...current, ...patch }));

  const addVendor = async (): Promise<void> => {
    const code = pickerVendor.trim();
    if (code === '' || addingVendor) return;
    setAddingVendor(true);
    setError(null);
    try {
      const entries = await service.previewGroupModels(form.groupType, [code]);
      const models = entries.find((entry) => entry.vendorCode.toLowerCase() === code.toLowerCase())?.models ?? [];
      setAllowed((current) => normalizeEntries([...current, { vendorCode: code, models }]));
      setVendorModels((current) => ({ ...current, [code.toLowerCase()]: models }));
      setPickerVendor('');
    } catch {
      setAllowed((current) => normalizeEntries([...current, { vendorCode: code, models: [] }]));
      setPickerVendor('');
    } finally {
      setAddingVendor(false);
    }
  };

  const addModels = (vendorCode: string, names: readonly string[]): void => {
    setAllowed((current) => normalizeEntries(current.map((entry) => (
      entry.vendorCode.toLowerCase() === vendorCode.toLowerCase()
        ? { ...entry, models: [...entry.models, ...names] }
        : entry
    ))));
    setModelQuery((current) => ({ ...current, [vendorCode.toLowerCase()]: '' }));
  };

  const removeModel = (vendorCode: string, model: string): void => {
    setAllowed((current) => current.map((entry) => (
      entry.vendorCode.toLowerCase() === vendorCode.toLowerCase()
        ? { ...entry, models: entry.models.filter((item) => item.toLowerCase() !== model.toLowerCase()) }
        : entry
    )));
  };

  const setPrice = (row: RateRow, mode: PriceMode | 'inherit'): void => {
    setPricesDirty(true);
    if (mode === 'inherit') {
      setPrices((current) => current.filter((draft) => priceKey(draft) !== row.key));
      return;
    }
    setPrices((current) => {
      const existing = current.find((draft) => priceKey(draft) === row.key);
      const next: PriceDraft = existing === undefined
        ? {
          resourceType: 'model',
          catalogKey: row.catalogKey,
          operationCode: '',
          meterCode: row.meterCode,
          regionCode: row.regionCode,
          providerCode: '',
          currencyCode: row.currencyCode,
          priceMode: mode,
          multiplier: form.saleMultiplier || '1',
          markupAmount: '0',
          unitPriceOverride: row.unitPrice,
          effectiveFrom: new Date().toISOString(),
          effectiveTo: '',
        }
        : { ...existing, priceMode: mode };
      return [...current.filter((draft) => priceKey(draft) !== row.key), next];
    });
  };

  const patchPrice = (row: RateRow, patch: Partial<PriceDraft>): void => {
    setPricesDirty(true);
    setPrices((current) => current.map((draft) => (priceKey(draft) === row.key ? { ...draft, ...patch } : draft)));
  };

  const applyBatch = (): void => {
    const value = numeric(batchMultiplier);
    if (value === null || value <= 0) {
      setPriceError(messages.saleMultiplierRequired);
      return;
    }
    setPriceError(null);
    setPricesDirty(true);
    setPrices((current) => {
      const next = new Map(current.map((draft) => [priceKey(draft), draft]));
      for (const row of rows) {
        const existing = next.get(row.key);
        next.set(row.key, {
          ...(existing ?? {
            resourceType: 'model',
            catalogKey: row.catalogKey,
            operationCode: '',
            meterCode: row.meterCode,
            regionCode: row.regionCode,
            providerCode: '',
            currencyCode: row.currencyCode,
            markupAmount: '0',
            unitPriceOverride: row.unitPrice,
            effectiveFrom: new Date().toISOString(),
            effectiveTo: '',
          }),
          priceMode: 'multiplier',
          multiplier: batchMultiplier.trim(),
        });
      }
      return [...next.values()];
    });
  };

  const submit = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();
    if (busy) return;
    setError(null);
    if (form.groupName.trim() === '') {
      setError(messages.groupNameRequired);
      nameRef.current?.focus();
      return;
    }
    const multiplier = numeric(form.saleMultiplier);
    if (multiplier === null || multiplier <= 0) {
      setError(messages.saleMultiplierRequired);
      return;
    }
    const priority = form.priority.trim() === '' ? 100 : Number(form.priority);
    if (!Number.isSafeInteger(priority) || priority < 0) {
      setError(messages.validationFailed);
      return;
    }
    const normalizedAllowed = normalizeEntries(allowed);
    const normalizedBlocked = normalizeEntries(blocked).filter((entry) => entry.vendorCode.trim() !== '');
    if (normalizedBlocked.some((entry) => entry.models.length === 0 && entry.vendorCode === '')) {
      setError(messages.validationFailed);
      return;
    }
    if (pricesDirty && prices.some((draft) => (
      (draft.priceMode === 'unit_price' && numeric(draft.unitPriceOverride) === null)
      || (draft.priceMode === 'markup' && numeric(draft.markupAmount) === null)
      || (draft.priceMode === 'multiplier' && ((numeric(draft.multiplier) ?? 0) <= 0))
    ))) {
      setError(messages.validationFailed);
      return;
    }
    const command: EnterpriseAdminAccountGroupCommand = {
      groupName: form.groupName.trim(),
      groupType: form.groupType,
      environment: form.environment,
      routingStrategy: form.routingStrategy,
      fallbackMode: form.fallbackMode,
      saleMultiplier: form.saleMultiplier.trim(),
      priority,
      status: form.status,
      description: form.description.trim() === '' ? null : form.description.trim(),
      tags: [...form.tags],
      supportedVendors: normalizedAllowed.map((entry) => entry.vendorCode.toLowerCase()),
      supportedModels: normalizedAllowed,
      modelWhitelist: normalizedAllowed,
      modelBlacklist: normalizedBlocked,
    };
    setBusy(true);
    let saved = persisted;
    try {
      saved = saved === null
        ? await service.createAccountGroup(command)
        : await service.updateAccountGroup(saved.id, saved.version, command);
      setPersisted(saved);
      if (!createdHere && persisted === null) setCreatedHere(true);
      if (pricesDirty) {
        try {
          await service.replaceGroupPrices(saved.id, saved.version, prices.map(draftToInput));
        } catch (reason: unknown) {
          const message = reason instanceof Error ? reason.message : messages.operationFailed;
          setError(interpolate(messages.priceSaveFailed, { message }));
          return;
        }
        setPricesDirty(false);
      }
      onSaved(saved, createdHere || (group === null && !persisted));
    } catch (reason: unknown) {
      setError(reason instanceof Error && reason.message.trim() !== '' ? reason.message : messages.operationFailed);
    } finally {
      setBusy(false);
    }
  };

  const fieldLabel = (text: string, required = false): ReactNode => (
    <span>{text}{required ? <em aria-hidden="true"> *</em> : null}</span>
  );

  const noVendorText = messages.noVendorsAvailable;

  return (
    <EnterpriseAdminModal
      role="dialog"
      labelledBy={titleId.current}
      className="ea-group-editor"
      overlayClassName="ea-group-editor-overlay"
      busy={busy}
      initialFocusRef={nameRef}
      onClose={onClose}
    >
      <header className="ea-group-editor-header">
        <h2 id={titleId.current}>{group === null ? messages.createGroupTitle : messages.editGroupTitle}</h2>
        <button className="ea-icon-button" type="button" aria-label={messages.close} disabled={busy} onClick={onClose}>×</button>
      </header>
      <form className="ea-group-editor-form" onSubmit={(event) => void submit(event)}>
        <div className="ea-group-editor-grid">
          <section className="ea-group-editor-basics" aria-label={messages.groupDescription}>
            <label className="ea-form-field">
              {fieldLabel(messages.groupNameLabel, true)}
              <input ref={nameRef} value={form.groupName} maxLength={128} disabled={busy} required placeholder={messages.groupNamePlaceholder} onChange={(event) => patchForm({ groupName: event.target.value })} />
            </label>
            <label className="ea-form-field">
              {fieldLabel(messages.groupTypeLabel)}
              <select value={form.groupType} disabled={busy} onChange={(event) => patchForm({ groupType: event.target.value as GroupType })}>
                {ENTERPRISE_ADMIN_ACCOUNT_GROUP_TYPES.map((type) => (
                  <option key={type} value={type}>{groupTypeLabel(type, messages)}</option>
                ))}
              </select>
            </label>
            <label className="ea-form-field">
              {fieldLabel(messages.environmentLabel)}
              <select value={form.environment} disabled={busy} onChange={(event) => patchForm({ environment: Number(event.target.value) })}>
                <option value={1}>{messages.environmentProduction}</option>
                <option value={2}>{messages.environmentSandbox}</option>
              </select>
            </label>
            <label className="ea-form-field">
              {fieldLabel(messages.routingStrategyLabel)}
              <select value={form.routingStrategy} disabled={busy} onChange={(event) => patchForm({ routingStrategy: event.target.value as FormState['routingStrategy'] })}>
                {ENTERPRISE_ADMIN_ACCOUNT_GROUP_ROUTING_STRATEGIES.map((strategy) => (
                  <option key={strategy} value={strategy}>{routingStrategyLabel(strategy, messages)}</option>
                ))}
              </select>
            </label>
            <label className="ea-form-field">
              {fieldLabel(messages.fallbackModeLabel)}
              <select value={form.fallbackMode} disabled={busy} onChange={(event) => patchForm({ fallbackMode: event.target.value as FormState['fallbackMode'] })}>
                {ENTERPRISE_ADMIN_ACCOUNT_GROUP_FALLBACK_MODES.map((mode) => (
                  <option key={mode} value={mode}>{fallbackModeLabel(mode, messages)}</option>
                ))}
              </select>
            </label>
            <label className="ea-form-field">
              {fieldLabel(messages.saleMultiplierLabel, true)}
              <input value={form.saleMultiplier} type="number" min="0" step="0.000001" required inputMode="decimal" disabled={busy} onChange={(event) => patchForm({ saleMultiplier: event.target.value })} />
            </label>
            <label className="ea-form-field">
              {fieldLabel(messages.priorityLabel)}
              <input value={form.priority} type="number" min="0" inputMode="numeric" disabled={busy} onChange={(event) => patchForm({ priority: event.target.value })} />
            </label>
            <label className="ea-form-field">
              {fieldLabel(messages.statusLabel)}
              <select value={form.status} disabled={busy} onChange={(event) => patchForm({ status: event.target.value === 'active' ? 'active' : 'inactive' })}>
                <option value="active">{messages.statusActive}</option>
                <option value="inactive">{messages.statusInactive}</option>
              </select>
            </label>
            <div className="ea-form-field ea-group-editor-tags">
              {fieldLabel(messages.tagsLabel)}
              <div className="ea-group-tags" aria-label={messages.tagsLabel}>
                {tags.map((tag) => {
                  const selected = form.tags.includes(tag.code);
                  const disabled = busy || tag.status !== 1 && !selected || !selected && form.tags.length >= 20;
                  return (
                    <button
                      key={tag.code}
                      type="button"
                      className={`ea-group-tag is-${tag.color}${selected ? ' is-selected' : ''}`}
                      aria-pressed={selected}
                      disabled={disabled}
                      title={tagLabel(tag, messages, locale)}
                      onClick={() => patchForm({
                        tags: selected
                          ? form.tags.filter((code) => code !== tag.code)
                          : [...form.tags, tag.code],
                      })}
                    >
                      {tagLabel(tag, messages, locale)}
                    </button>
                  );
                })}
              </div>
              <small>{interpolate(messages.tagsSelectedCount, { count: form.tags.length, max: 20 })}</small>
            </div>
            <label className="ea-form-field ea-group-editor-description">
              {fieldLabel(messages.descriptionLabel)}
              <textarea value={form.description} rows={4} maxLength={2048} disabled={busy} placeholder={messages.descriptionPlaceholder} onChange={(event) => patchForm({ description: event.target.value })} />
            </label>
          </section>
          <section className="ea-group-editor-access" aria-label={messages.modelAccessTitle}>
            <div className="ea-group-editor-access-head">
              <h3>{messages.modelAccessTitle}</h3>
              <div className="ea-group-access-tabs" role="tablist" aria-label={messages.modelAccessTitle}>
                {([
                  ['allowed', messages.accessAllowed, modelCount],
                  ['forbidden', messages.accessForbidden, blocked.reduce((sum, entry) => sum + Math.max(entry.models.length, 1), 0)],
                  ['price', messages.accessPrice, prices.filter((draft) => draft.resourceType === 'model').length],
                ] as const).map(([key, label, count]) => (
                  <button
                    key={key}
                    type="button"
                    role="tab"
                    aria-selected={activeTab === key}
                    className={activeTab === key ? 'is-active' : ''}
                    onClick={() => setActiveTab(key)}
                  >
                    {label}
                    {count > 0 ? <span>{count}</span> : null}
                  </button>
                ))}
              </div>
            </div>
            <div className="ea-group-editor-access-body">
              {error !== null ? <div className="ea-message is-error" role="alert">{error}</div> : null}
              {activeTab === 'allowed' ? (
                <div role="tabpanel" aria-label={messages.accessAllowed} className="ea-group-access-panel">
                  <p className="ea-group-access-hint">{messages.supportedModelsHint}</p>
                  <div className="ea-group-vendor-picker">
                    <SearchableSelect
                      ariaLabel={messages.selectVendor}
                      value={pickerVendor}
                      options={addableVendors.map((vendor) => ({
                        value: vendor.code,
                        label: vendor.label === vendor.code ? vendor.code : `${vendor.label} (${vendor.code})`,
                      }))}
                      onChange={setPickerVendor}
                      disabled={busy || addingVendor || addableVendors.length === 0}
                      placeholder={addableVendors.length === 0 ? noVendorText : messages.selectVendor}
                      searchPlaceholder={messages.vendorSearchPlaceholder}
                      emptyText={noVendorText}
                      noMatchesText={messages.vendorSearchEmpty}
                    />
                    <button className="ea-button is-primary" type="button" disabled={busy || addingVendor || pickerVendor === ''} onClick={() => void addVendor()}>+ {messages.addVendor}</button>
                  </div>
                  <p className="ea-group-access-summary">{interpolate(messages.supportedModelsSummary, { vendors: allowed.length, models: modelCount })}</p>
                  {allowed.length === 0 ? (
                    <div className="ea-group-access-empty">{messages.supportedModelsEmpty}</div>
                  ) : allowed.map((entry) => {
                    const key = entry.vendorCode.toLowerCase();
                    const query = modelQuery[key] ?? '';
                    const candidates = vendorModels[key] ?? [];
                    const available = candidates.filter((model) => !entry.models.some((item) => item.toLowerCase() === model.toLowerCase()) && model.toLowerCase().includes(query.toLowerCase()));
                    const allSelected = entry.models.length > 0 && candidates.length > 0 && available.length === 0;
                    return (
                      <article className="ea-group-model-card" key={entry.vendorCode}>
                        <header>
                          <div>
                            <strong>{entry.vendorCode}</strong>
                            <small>{entry.models.length > 0 ? interpolate(messages.modelCountText, { count: entry.models.length }) : messages.wholeVendor}</small>
                          </div>
                          <button type="button" className="ea-icon-button" aria-label={interpolate(messages.removeVendor, { vendor: entry.vendorCode })} disabled={busy} onClick={() => setAllowed((current) => current.filter((item) => item.vendorCode.toLowerCase() !== key))}>×</button>
                        </header>
                        {entry.models.length === 0 ? (
                          <div className="ea-group-whole-vendor">
                            <strong>{messages.wholeVendor}</strong>
                            <p>{messages.wholeVendorHint}</p>
                            {candidates.length > 0 ? (
                              <button type="button" className="ea-button" disabled={busy} onClick={() => addModels(entry.vendorCode, candidates)}>{messages.customizeModels}</button>
                            ) : <small>{messages.loadingModels}</small>}
                          </div>
                        ) : (
                          <>
                            <div className="ea-group-model-chips">
                              {entry.models.map((model) => (
                                <span key={model} className="ea-group-model-chip">
                                  {model}
                                  <button type="button" aria-label={interpolate(messages.removeModel, { model })} disabled={busy} onClick={() => removeModel(entry.vendorCode, model)}>×</button>
                                </span>
                              ))}
                            </div>
                            <div className="ea-group-model-add">
                              <input
                                value={query}
                                placeholder={messages.addModelPlaceholder}
                                disabled={busy}
                                onChange={(event) => setModelQuery((current) => ({ ...current, [key]: event.target.value }))}
                                onKeyDown={(event: KeyboardEvent<HTMLInputElement>) => {
                                  if (event.key !== 'Enter') return;
                                  event.preventDefault();
                                  const names = parseModelNames(query);
                                  if (names.length > 0) addModels(entry.vendorCode, names);
                                }}
                              />
                              <button className="ea-button" type="button" disabled={busy || query.trim() === ''} onClick={() => addModels(entry.vendorCode, parseModelNames(query))}>{messages.addModel}</button>
                            </div>
                            {query.trim() !== '' && available.length > 0 ? (
                              <div className="ea-group-model-suggestions">
                                {available.slice(0, 12).map((model) => (
                                  <button key={model} type="button" disabled={busy} onClick={() => addModels(entry.vendorCode, [model])}>{model}</button>
                                ))}
                              </div>
                            ) : null}
                            {query.trim() !== '' && available.length === 0 ? <small>{allSelected ? messages.supportedModelsHint : messages.modelSearchEmpty}</small> : null}
                            {candidates.length === 0 ? <small>{messages.catalogModelsUnavailable}</small> : null}
                          </>
                        )}
                      </article>
                    );
                  })}
                </div>
              ) : null}
              {activeTab === 'forbidden' ? (
                <div role="tabpanel" aria-label={messages.accessForbidden} className="ea-group-access-panel">
                  <p className="ea-group-access-hint">{messages.accessForbiddenHint}</p>
                  <div className="ea-group-blacklist">
                    <div className="ea-group-blacklist-head">
                      <strong>{messages.blacklistTitle}</strong>
                      <button type="button" className="ea-button" disabled={busy} onClick={() => setBlocked((current) => [...current, { vendorCode: '', models: [] }])}>+ {messages.accessAdd}</button>
                    </div>
                    <p className="ea-group-access-hint">{messages.blacklistHint}</p>
                    {blocked.length === 0 ? <div className="ea-group-access-empty">{messages.accessEmpty}</div> : null}
                    {blocked.map((entry, index) => (
                      <div className="ea-group-blacklist-row" key={`${entry.vendorCode}-${index}`}>
                        <SearchableSelect
                          ariaLabel={messages.accessVendor}
                          value={entry.vendorCode}
                          options={[...new Set([...availableVendors.map((vendor) => vendor.code), ...(entry.vendorCode ? [entry.vendorCode] : [])])].map((vendor) => ({ value: vendor, label: vendor }))}
                          onChange={(value) => setBlocked((current) => current.map((item, itemIndex) => itemIndex === index ? { vendorCode: value, models: [] } : item))}
                          disabled={busy}
                          placeholder={messages.accessVendor}
                          searchPlaceholder={messages.vendorSearchPlaceholder}
                          emptyText={messages.noVendorsAvailable}
                          noMatchesText={messages.vendorSearchEmpty}
                        />
                        <input
                          aria-label={messages.accessModels}
                          placeholder={messages.accessModelsPlaceholder}
                          value={entry.models.join(', ')}
                          disabled={busy}
                          onChange={(event) => setBlocked((current) => current.map((item, itemIndex) => itemIndex === index ? { ...item, models: parseModelNames(event.target.value) } : item))}
                        />
                        <button type="button" className="ea-button is-danger" disabled={busy} onClick={() => setBlocked((current) => current.filter((_, itemIndex) => itemIndex !== index))}>{messages.delete}</button>
                        {entry.vendorCode !== '' && entry.models.length === 0 ? <small>{messages.accessEmptyMeansAll}</small> : null}
                      </div>
                    ))}
                  </div>
                </div>
              ) : null}
              {activeTab === 'price' ? (
                <div role="tabpanel" aria-label={messages.accessPrice} className="ea-group-access-panel">
                  {allowed.length === 0 ? (
                    <div className="ea-group-access-empty">{messages.priceNoScope}</div>
                  ) : (
                    <>
                      <div className="ea-group-price-head">
                        <div>
                          <strong>{messages.priceTitle}</strong>
                          <p>{messages.priceTabHint}</p>
                        </div>
                        <span>{interpolate(messages.priceSummary, { multiplier: form.saleMultiplier || '1', count: prices.filter((draft) => draft.resourceType === 'model').length })}</span>
                      </div>
                      {priceError !== null ? <div className="ea-message is-error" role="alert">{priceError}</div> : null}
                      <div className="ea-group-price-tools">
                        <input value={priceQuery} placeholder={messages.priceSearchPlaceholder} aria-label={messages.priceSearch} disabled={busy} onChange={(event) => setPriceQuery(event.target.value)} />
                        <input value={batchMultiplier} type="number" min="0" step="0.000001" aria-label={messages.batchMultiplier} placeholder={messages.batchMultiplier} disabled={busy} onChange={(event) => setBatchMultiplier(event.target.value)} />
                        <button type="button" className="ea-button" disabled={busy || rows.length === 0} onClick={applyBatch}>{messages.applyToAll}</button>
                        <button type="button" className="ea-button" disabled={busy || prices.length === 0} onClick={() => { setPrices([]); setPricesDirty(true); }}>{messages.clearAllPrices}</button>
                      </div>
                      {ratesState === 'loading' || pricesState === 'loading' ? <div className="ea-group-access-empty">{messages.priceLoading}</div> : null}
                      {ratesState === 'failed' || pricesState === 'failed' ? <div className="ea-group-access-empty">{messages.priceEmpty}</div> : null}
                      {ratesState === 'ready' && pricesState === 'ready' && rows.length === 0 ? <div className="ea-group-access-empty">{priceQuery.trim() === '' ? messages.priceEmpty : messages.priceSearchEmpty}</div> : null}
                      {rows.map((row) => {
                        const draft = prices.find((item) => priceKey(item) === row.key);
                        return (
                          <div className="ea-group-price-row" key={row.key}>
                            <div>
                              <strong>{row.label}</strong>
                              <small>{row.meterLabel} / {row.regionCode || '—'} · {row.unitSize} {row.unitCode}</small>
                            </div>
                            <div><small>{messages.officialPrice}</small><strong>{amount(numeric(row.unitPrice) ?? 0, row.currencyCode)}</strong></div>
                            <div><small>{messages.salePrice}</small><strong>{salePriceOf(row, draft, form.saleMultiplier)}</strong></div>
                            <label>
                              <span>{messages.priceMode}</span>
                              <select value={draft?.priceMode ?? 'inherit'} disabled={busy} onChange={(event) => setPrice(row, event.target.value as PriceMode | 'inherit')}>
                                <option value="inherit">{messages.inheritPrice}</option>
                                <option value="multiplier">{messages.priceModeMultiplier}</option>
                                <option value="markup">{messages.priceModeMarkup}</option>
                                <option value="unit_price">{messages.priceModeUnit}</option>
                                <option value="free">{messages.priceModeFree}</option>
                              </select>
                            </label>
                            {draft?.priceMode === 'multiplier' ? (
                              <label><span>{messages.priceMultiplier}</span><input type="number" min="0" step="0.000001" value={draft.multiplier} disabled={busy} onChange={(event) => patchPrice(row, { multiplier: event.target.value })} /></label>
                            ) : null}
                            {draft?.priceMode === 'markup' ? (
                              <label><span>{messages.priceMarkup}</span><input type="number" min="0" step="0.000001" value={draft.markupAmount} disabled={busy} onChange={(event) => patchPrice(row, { markupAmount: event.target.value })} /></label>
                            ) : null}
                            {draft?.priceMode === 'unit_price' ? (
                              <label><span>{messages.priceUnit}</span><input type="number" min="0" step="0.000001" value={draft.unitPriceOverride} disabled={busy} onChange={(event) => patchPrice(row, { unitPriceOverride: event.target.value })} /></label>
                            ) : null}
                            {draft === undefined ? <small className="ea-group-price-inherit">{interpolate(messages.inheritPriceHint, { multiplier: form.saleMultiplier || '1' })}</small> : null}
                          </div>
                        );
                      })}
                    </>
                  )}
                </div>
              ) : null}
            </div>
          </section>
        </div>
        <footer className="ea-group-editor-footer">
          <button className="ea-button" type="button" disabled={busy} onClick={onClose}>{messages.cancel}</button>
          <button className="ea-button is-primary" type="submit" disabled={busy}>
            {busy ? messages.saving : group === null ? messages.createGroupAction : messages.save}
          </button>
        </footer>
      </form>
    </EnterpriseAdminModal>
  );
}

function groupTypeLabel(type: GroupType, messages: ModelsPageMessages): string {
  switch (type) {
    case 'mixed': return messages.groupTypeMixed;
    case 'llm': return messages.groupTypeLlm;
    case 'image': return messages.groupTypeImage;
    case 'video': return messages.groupTypeVideo;
    case 'audio': return messages.groupTypeAudio;
    case 'music': return messages.groupTypeMusic;
    case 'other': return messages.groupTypeOther;
  }
}

function routingStrategyLabel(strategy: FormState['routingStrategy'], messages: ModelsPageMessages): string {
  switch (strategy) {
    case 'weighted': return messages.routingWeighted;
    case 'round_robin': return messages.routingRoundRobin;
    case 'least_latency': return messages.routingLeastLatency;
    case 'least_cost': return messages.routingLeastCost;
    case 'quality_first': return messages.routingQualityFirst;
    case 'failover': return messages.routingFailover;
  }
}

function fallbackModeLabel(mode: FormState['fallbackMode'], messages: ModelsPageMessages): string {
  switch (mode) {
    case 'none': return messages.fallbackNone;
    case 'sequential': return messages.fallbackSequential;
    case 'same_supplier': return messages.fallbackSameSupplier;
    case 'cross_supplier': return messages.fallbackCrossSupplier;
  }
}
