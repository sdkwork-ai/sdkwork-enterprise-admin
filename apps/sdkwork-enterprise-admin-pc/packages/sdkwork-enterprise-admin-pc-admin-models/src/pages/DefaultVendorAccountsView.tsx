import { useCallback, useEffect, useId, useMemo, useRef, useState, type FormEvent } from 'react';
import { createPortal } from 'react-dom';
import { showErrorToast, showSuccessToast } from '@sdkwork/enterprise-admin-pc-core';
import { EnterpriseAdminModal } from '../components/EnterpriseAdminModal.tsx';
import type { ModelsPageMessages } from '../i18n/index.ts';
import {
  ENTERPRISE_ADMIN_ACCOUNT_GROUP_MODALITIES,
  ENTERPRISE_ADMIN_MAX_MEMBER_MODELS,
  EnterpriseAdminModelGroupsServiceError,
  EnterpriseAdminModelGroupsValidationError,
  type EnterpriseAdminAccountCredential,
  type EnterpriseAdminAccountGroupMember,
  type EnterpriseAdminAccountGroupModality,
  type EnterpriseAdminAccountGroupType,
  type EnterpriseAdminAccountMembership,
  type EnterpriseAdminAccountResource,
  type EnterpriseAdminAccountResourceInput,
  type EnterpriseAdminModelGroupsService,
  type EnterpriseAdminResourceCatalog,
  type EnterpriseAdminSupplierAuthMethod,
  type EnterpriseAdminSupplierModelEntry,
  type EnterpriseAdminUpstreamAccount,
  type EnterpriseAdminUpstreamAccountGroup,
  type EnterpriseAdminUpstreamSupplier,
  isOrganizationScopedAccountOrganization,
} from '../services/enterpriseAdminModelGroupsService.ts';
import type { EnterpriseAdminModelsService } from '../services/enterpriseAdminModelsService.ts';
import { formatCostMultiplier, normalizeCostMultiplierInput } from '../services/costMultiplierFormat.ts';
import { enterpriseAdminVendorDefaultBaseUrl } from '../services/enterpriseAdminVendorCatalog.ts';
import { formatModelEntryLines } from '../services/modelEntryLines.ts';
import { formatSaleMultiplier } from '../services/saleMultiplierFormat.ts';
import { runBulkOperations, runBulkStatusChange } from '../services/bulkOperations.ts';
import { AccountGroupMultiSelect } from './AccountGroupMultiSelect.tsx';
import { BulkActionBar, BulkDeleteConfirmDialog } from './BulkActions.tsx';
import {
  RelayCouponRedeemDialog,
  RelayRechargeDialog,
  RelaySubscriptionDialog,
} from './RelayAccountCommerceDialogs.tsx';
import { SupplierDialog } from './SupplierDialog.tsx';
import { useFloatingListbox } from './useFloatingListbox.ts';

/**
 * Default vendor accounts: each vendor's seeded upstream account whose account
 * code ends with `-default`. The list shows the vendor, the default account,
 * every vendor 1.0x rate group it belongs to, the base URL and each
 * membership's supported models; editing manages several groups together and
 * preserves each retained membership's configuration.
 */
export interface DefaultVendorAccountRow {
  /** Stable row identity: `official:<vendor>` or `relay:<supplierCode>`. */
  readonly key: string;
  /** Official vendor code, or the relay supplier code for relay rows. */
  readonly vendor: string;
  readonly vendorLabel: string;
  readonly vendorCode: string | null;
  readonly relayBrand: string | null;
  readonly kind: 'official' | 'relay';
  readonly account: EnterpriseAdminUpstreamAccount;
  readonly supplier: EnterpriseAdminUpstreamSupplier | undefined;
}

function saleMultiplierIsOne(value: string): boolean {
  const parsed = Number(value.trim());
  return Number.isFinite(parsed) && parsed === 1;
}

/** Surface vendor aliases that share a catalog vendor's official model groups. */
const CATALOG_VENDOR_FOR_SURFACE: Readonly<Record<string, string>> = {
  kling: 'kuaishou',
  jimeng: 'bytedance',
  volcengine: 'bytedance',
  gemini: 'google',
  nano_banana: 'google',
};

function groupDeclaresVendor(group: EnterpriseAdminUpstreamAccountGroup, code: string): boolean {
  const catalogCode = CATALOG_VENDOR_FOR_SURFACE[code] ?? code;
  const matches = (entry: string): boolean => {
    const normalized = entry.trim().toLowerCase();
    return normalized === code || normalized === catalogCode;
  };
  return group.supportedVendors.some(matches)
    || group.supportedModels.some((entry) => matches(entry.vendorCode))
    || group.modelWhitelist.some((entry) => matches(entry.vendorCode));
}

/** Groups of the vendor at 1.0x (the vendor's official rate groups). */
export function vendorOnePointZeroGroups(
  groups: readonly EnterpriseAdminUpstreamAccountGroup[],
  vendor: string,
): readonly EnterpriseAdminUpstreamAccountGroup[] {
  const code = vendor.trim().toLowerCase();
  if (code.length === 0) return [];
  return groups.filter((group) => (
    group.status === 'active'
    && saleMultiplierIsOne(group.saleMultiplier)
    && groupDeclaresVendor(group, code)
  )).slice().sort((left, right) => {
    // Prefer the vendor's LLM 1.0x group as the default pick when the vendor
    // publishes several modality groups.
    const leftRank = left.groupType === 'llm' ? 0 : 1;
    const rightRank = right.groupType === 'llm' ? 0 : 1;
    return leftRank - rightRank || left.groupName.localeCompare(right.groupName);
  });
}

/** Relay 1.0x groups of one relay brand (`relay.<brand>.*`). */
export function relayOnePointZeroGroups(
  groups: readonly EnterpriseAdminUpstreamAccountGroup[],
  brand: string,
): readonly EnterpriseAdminUpstreamAccountGroup[] {
  const prefix = `relay.${brand.trim().toLowerCase()}.`;
  if (prefix === 'relay..') return [];
  return groups.filter((group) => (
    group.status === 'active'
    && saleMultiplierIsOne(group.saleMultiplier)
    && group.groupCode.trim().toLowerCase().startsWith(prefix)
  )).slice().sort((left, right) => left.groupCode.localeCompare(right.groupCode));
}

function relayBrandForSupplierCode(supplierCode: string): string {
  const normalized = supplierCode.trim().toLowerCase();
  if (normalized.startsWith('birdcoder')) return 'birdcoder';
  if (normalized.startsWith('sdkwork')) return 'sdkwork';
  return normalized.split('-')[0] ?? normalized;
}

/** One row per vendor / relay supplier for its `*-default` upstream account. */
export function buildDefaultVendorAccountRows(
  accounts: readonly EnterpriseAdminUpstreamAccount[],
  suppliers: readonly EnterpriseAdminUpstreamSupplier[],
): readonly DefaultVendorAccountRow[] {
  const byId = new Map(suppliers.map((supplier) => [supplier.id, supplier]));
  const byCode = new Map(suppliers.map((supplier) => [supplier.supplierCode, supplier]));
  const byKey = new Map<string, DefaultVendorAccountRow>();
  for (const account of accounts) {
    const code = account.accountCode.trim();
    if (!code.toLowerCase().endsWith('-default')) continue;
    const supplier = byId.get(account.supplierId) ?? byCode.get(account.supplierCode);
    if (supplier === undefined) continue;
    if (supplier.supplierType === 'relay') {
      const key = `relay:${supplier.supplierCode}`;
      if (byKey.has(key)) continue;
      const vendorLabel = supplier.displayName.trim().length > 0 ? supplier.displayName.trim() : supplier.supplierName;
      byKey.set(key, {
        key,
        vendor: supplier.supplierCode,
        vendorLabel,
        vendorCode: null,
        relayBrand: relayBrandForSupplierCode(supplier.supplierCode),
        kind: 'relay',
        account,
        supplier,
      });
      continue;
    }
    // Only official supplier vendors have a vendor default account.
    const vendor = (supplier.defaultVendorCode ?? '').trim();
    const key = `official:${vendor.toLowerCase()}`;
    if (vendor.length === 0 || byKey.has(key)) continue;
    byKey.set(key, {
      key,
      vendor,
      vendorLabel: vendor,
      vendorCode: vendor,
      relayBrand: null,
      kind: 'official',
      account,
      supplier,
    });
  }
  return [...byKey.values()].sort((left, right) => (
    left.kind !== right.kind
      ? (left.kind === 'official' ? -1 : 1)
      : left.kind === 'official'
        ? left.vendor.localeCompare(right.vendor)
        : left.vendor.localeCompare(right.vendor)
  ));
}

const DEFAULT_VENDOR_GROUP_PREVIEW_LIMIT = 2;

const GROUP_TYPE_MODALITIES: Readonly<Record<EnterpriseAdminAccountGroupType, readonly EnterpriseAdminAccountGroupModality[]>> = {
  mixed: [],
  llm: ['text'],
  image: ['image'],
  video: ['video'],
  audio: ['audio'],
  music: ['music'],
  other: [],
};

/** Modalities declared by a group; legacy rows without modalities fall back to the group type. */
export function defaultVendorGroupModalities(
  group: EnterpriseAdminUpstreamAccountGroup,
): readonly EnterpriseAdminAccountGroupModality[] {
  return group.modalities.length > 0 ? group.modalities : GROUP_TYPE_MODALITIES[group.groupType];
}

function accountModalityLabel(
  modality: EnterpriseAdminAccountGroupModality,
  messages: ModelsPageMessages,
): string {
  switch (modality) {
    case 'text': return messages.modalityText;
    case 'audio': return messages.typeAudio;
    case 'image': return messages.typeImage;
    case 'video': return messages.typeVideo;
    case 'music': return messages.typeMusic;
  }
}

export type DefaultVendorAccountKindFilter = 'all' | 'official' | 'relay';
export type DefaultVendorAccountModelConfigFilter = 'all' | 'configured' | 'unconfigured';
export type DefaultVendorAccountStatusFilter = 'all' | 'active' | 'inactive';

export interface DefaultVendorAccountFilters {
  readonly keyword: string;
  /** Omitted means every status (kept optional for existing filter callers). */
  readonly status?: DefaultVendorAccountStatusFilter;
  readonly kind: DefaultVendorAccountKindFilter;
  readonly groupId: string;
  /** Supported-model declaration state: explicit membership override vs inherited. */
  readonly modelConfig: DefaultVendorAccountModelConfigFilter;
  /** Selected modalities use AND semantics: the account must support every selected modality. */
  readonly modalities: readonly EnterpriseAdminAccountGroupModality[];
}

export function defaultVendorAccountModalities(
  row: DefaultVendorAccountRow,
  groupById: ReadonlyMap<string, EnterpriseAdminUpstreamAccountGroup>,
): ReadonlySet<EnterpriseAdminAccountGroupModality> {
  const modalities = new Set<EnterpriseAdminAccountGroupModality>();
  for (const groupId of row.account.groupIds) {
    const group = groupById.get(groupId);
    if (group === undefined) continue;
    for (const modality of defaultVendorGroupModalities(group)) modalities.add(modality);
  }
  return modalities;
}

/** Filter the fully loaded default vendor accounts locally; no SDK or API contract change is needed. */
export function filterDefaultVendorAccountRows(
  rows: readonly DefaultVendorAccountRow[],
  groups: readonly EnterpriseAdminUpstreamAccountGroup[],
  filters: DefaultVendorAccountFilters,
): readonly DefaultVendorAccountRow[] {
  const keyword = filters.keyword.trim().toLowerCase();
  const groupById = new Map(groups.map((group) => [group.id, group]));
  return rows.filter((row) => {
    if (filters.status !== undefined && filters.status !== 'all' && row.account.status !== filters.status) return false;
    if (filters.kind !== 'all' && row.kind !== filters.kind) return false;
    if (filters.groupId !== '' && !row.account.groupIds.includes(filters.groupId)) return false;
    if (filters.modelConfig !== 'all') {
      const configured = row.account.memberships.some((membership) => membership.supportedModels.length > 0);
      if (filters.modelConfig === 'configured' ? !configured : configured) return false;
    }
    if (keyword !== '') {
      const baseUrl = row.account.defaultBaseUrl ?? row.supplier?.defaultBaseUrl ?? '';
      const haystack = [
        row.vendorLabel,
        row.vendor,
        row.account.accountName,
        row.account.accountCode,
        baseUrl,
      ].join('\n').toLowerCase();
      if (!haystack.includes(keyword)) return false;
    }
    if (filters.modalities.length > 0) {
      const modalities = defaultVendorAccountModalities(row, groupById);
      if (!filters.modalities.every((modality) => modalities.has(modality))) return false;
    }
    return true;
  });
}

/** Active official upstream supplier aligned with the supplier list. */
export interface DefaultVendorCreateCandidate {
  readonly vendor: string;
  readonly supplier: EnterpriseAdminUpstreamSupplier;
  /** Existing `{vendor}-default` account row; selecting it opens the editor. */
  readonly existingRow: DefaultVendorAccountRow | undefined;
}

/**
 * Active official suppliers carrying a default vendor code, aligned with the
 * upstream supplier list. Every initialized official supplier stays visible even
 * when its vendor already has a default account; `existingRow` records that
 * state so the picker can point the operator at the existing account instead of
 * pretending the supplier does not exist.
 */
export function defaultVendorCreateCandidates(
  suppliers: readonly EnterpriseAdminUpstreamSupplier[],
  rows: readonly DefaultVendorAccountRow[],
): readonly DefaultVendorCreateCandidate[] {
  const existingByVendor = new Map<string, DefaultVendorAccountRow>();
  for (const row of rows) {
    if (row.kind !== 'official') continue;
    const key = row.vendor.trim().toLowerCase();
    if (key.length > 0 && !existingByVendor.has(key)) existingByVendor.set(key, row);
  }
  const seen = new Set<string>();
  const candidates: DefaultVendorCreateCandidate[] = [];
  for (const supplier of suppliers) {
    if (supplier.status !== 'active' || supplier.supplierType !== 'official') continue;
    const vendor = (supplier.defaultVendorCode ?? '').trim();
    const key = vendor.toLowerCase();
    if (vendor.length === 0 || seen.has(key)) continue;
    seen.add(key);
    candidates.push({ vendor, supplier, existingRow: existingByVendor.get(key) });
  }
  return candidates.sort((left, right) => left.vendor.localeCompare(right.vendor));
}

const DEFAULT_ACCOUNT_QUERY_KEYWORD = 'default';

async function loadAllAccounts(
  service: EnterpriseAdminModelGroupsService,
  signal: AbortSignal,
): Promise<readonly EnterpriseAdminUpstreamAccount[]> {
  const collected: EnterpriseAdminUpstreamAccount[] = [];
  for (let page = 1; page <= 20; page += 1) {
    // Default accounts are derived from `*-default` account codes; asking the
    // backend for that keyword keeps large tenants from shipping every account.
    const result = await service.listAccounts({
      page,
      pageSize: 200,
      keyword: DEFAULT_ACCOUNT_QUERY_KEYWORD,
      signal,
    });
    collected.push(...result.items);
    if (result.items.length === 0 || collected.length >= result.total) break;
  }
  return collected;
}

async function loadAllSuppliers(
  service: EnterpriseAdminModelGroupsService,
  signal: AbortSignal,
): Promise<readonly EnterpriseAdminUpstreamSupplier[]> {
  const collected: EnterpriseAdminUpstreamSupplier[] = [];
  for (let page = 1; page <= 10; page += 1) {
    const result = await service.listSuppliers({ page, pageSize: 200, signal });
    collected.push(...result.items);
    if (result.items.length === 0 || collected.length >= result.total) break;
  }
  return collected;
}

function TableState({
  title,
  alert = false,
  loading = false,
  description,
  action,
}: {
  readonly title: string;
  readonly alert?: boolean;
  readonly loading?: boolean;
  readonly description?: string;
  readonly action?: React.ReactNode;
}) {
  return (
    <div className="ea-table-state" role={alert ? 'alert' : undefined}>
      {loading ? <span className="ea-loading-dot" /> : null}
      <strong>{title}</strong>
      {description === undefined ? null : <p>{description}</p>}
      {action}
    </div>
  );
}

function interpolateSupportedModels(template: string, values: Readonly<Record<string, string | number>>): string {
  return template.replace(/\{([a-zA-Z0-9_]+)\}/gu, (match, key: string) => {
    const value = values[key];
    return value === undefined ? match : String(value);
  });
}

function normalizeSupportedEntries(
  entries: readonly EnterpriseAdminSupplierModelEntry[],
): EnterpriseAdminSupplierModelEntry[] {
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

function parseSupportedModelNames(value: string): string[] {
  return value.split(/[,，\n]/u).map((model) => model.trim()).filter(Boolean);
}

interface VendorModelDiscoveryContext {
  readonly supplierId?: string | undefined;
  readonly accountId?: string | undefined;
  readonly authMethodCode?: string | undefined;
  readonly baseUrl?: string | undefined;
  readonly apiKey?: string | undefined;
}

function uniqueModelIds(values: readonly string[]): readonly string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const value of values) {
    const id = value.trim();
    if (id.length === 0) continue;
    const key = id.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(id);
  }
  return result;
}

function modelDiscoveryErrorMessage(reason: unknown, messages: ModelsPageMessages): string {
  if (reason instanceof EnterpriseAdminModelGroupsServiceError) {
    switch (reason.code) {
      case 'AUTH_REQUIRED': return messages.authRequired;
      case 'PERMISSION_DENIED': return messages.permissionDenied;
      case 'NOT_FOUND': return messages.notFound;
      case 'CONFLICT': return messages.conflict;
      case 'TIMEOUT': return messages.timeout;
      case 'NETWORK_FAILED': return messages.networkFailed;
      case 'UPSTREAM_FAILED': return messages.upstreamRequestFailed;
      case 'VALIDATION_FAILED': return messages.vendorModelsFetchFailed;
      default: return messages.vendorModelsFetchFailed;
    }
  }
  if (reason instanceof EnterpriseAdminModelGroupsValidationError) return messages.vendorModelsFetchFailed;
  return messages.vendorModelsFetchFailed;
}

/**
 * Supported-models editor for a default vendor membership.
 *
 * The declaration is a `{ vendorCode, models }` entry: no entry inherits the
 * group list, an entry with `models: []` supports every model of the vendor,
 * and an entry with model ids is an explicit list. Operators can type custom
 * model ids or interrogate the provider's live `GET /v1/models` endpoint with
 * the current form values and pick from the discovered catalog; configured
 * models the provider does not list are preserved.
 */
function SupportedModelsEditor({
  service,
  messages,
  entries,
  vendor,
  busy,
  discoverContext,
  onChange,
}: {
  readonly service: EnterpriseAdminModelGroupsService;
  readonly messages: ModelsPageMessages;
  readonly entries: readonly EnterpriseAdminSupplierModelEntry[];
  readonly vendor: string;
  readonly busy: boolean;
  readonly discoverContext: VendorModelDiscoveryContext;
  readonly onChange: (entries: readonly EnterpriseAdminSupplierModelEntry[]) => void;
}) {
  const normalizedVendor = vendor.trim();
  const entry = useMemo(
    () => normalizeSupportedEntries(entries).find((item) => item.vendorCode.toLowerCase() === normalizedVendor.toLowerCase()),
    [entries, normalizedVendor],
  );
  const mode: 'inherit' | 'all' | 'explicit' = entry === undefined
    ? 'inherit'
    : entry.models.length === 0 ? 'all' : 'explicit';
  const models = useMemo(
    () => (entry === undefined || entry.models.length === 0 ? [] : entry.models),
    [entry],
  );
  const [addText, setAddText] = useState('');
  const [editorError, setEditorError] = useState<string | null>(null);
  const [discoverBusy, setDiscoverBusy] = useState(false);
  const [discoverError, setDiscoverError] = useState<string | null>(null);
  const [candidates, setCandidates] = useState<readonly string[] | undefined>(undefined);
  const [candidateQuery, setCandidateQuery] = useState('');
  const [flipped, setFlipped] = useState<ReadonlySet<string>>(new Set());
  const pickerTitleId = useId();
  const requestRef = useRef<AbortController | null>(null);

  useEffect(() => () => {
    requestRef.current?.abort();
  }, []);

  const disabled = busy || discoverBusy;
  const supplierId = discoverContext.supplierId?.trim() ?? '';
  const accountId = discoverContext.accountId?.trim() ?? '';
  const authMethodCode = discoverContext.authMethodCode?.trim() ?? '';
  const baseUrl = discoverContext.baseUrl?.trim() ?? '';
  const apiKey = discoverContext.apiKey?.trim() ?? '';
  const fetchBlocked = supplierId.length === 0 || authMethodCode.length === 0
    ? messages.vendorModelsFetchDisabledContext
    : baseUrl.length === 0
      ? messages.vendorModelsFetchDisabledBaseUrl
      : accountId.length === 0 && apiKey.length === 0
        ? messages.vendorModelsFetchDisabledKey
        : null;

  const commit = (records: readonly EnterpriseAdminSupplierModelEntry[]): void => {
    setEditorError(null);
    onChange(normalizeSupportedEntries(records));
  };

  const commitModels = (next: readonly string[]): void => {
    if (normalizedVendor.length === 0) return;
    const normalized = uniqueModelIds(next);
    commit(normalized.length === 0 ? [] : [{ vendorCode: normalizedVendor, models: normalized }]);
  };

  const appendModels = (incoming: readonly string[]): boolean => {
    const ids = uniqueModelIds(incoming);
    if (ids.length === 0) return false;
    const next = [...models];
    let added = false;
    for (const id of ids) {
      if (next.some((existing) => existing.toLowerCase() === id.toLowerCase())) continue;
      if (next.length >= ENTERPRISE_ADMIN_MAX_MEMBER_MODELS) {
        setEditorError(interpolateSupportedModels(messages.vendorModelsTooMany, {
          max: ENTERPRISE_ADMIN_MAX_MEMBER_MODELS,
        }));
        return false;
      }
      next.push(id);
      added = true;
    }
    if (!added) {
      setEditorError(messages.vendorModelsAlreadyAdded);
      return false;
    }
    commitModels(next);
    return true;
  };

  const addFromInput = (): void => {
    if (disabled) return;
    if (appendModels(parseSupportedModelNames(addText))) setAddText('');
  };

  const removeModel = (index: number): void => {
    if (disabled) return;
    commitModels(models.filter((_, at) => at !== index));
  };

  const useAllModels = (): void => {
    if (disabled || normalizedVendor.length === 0) return;
    setAddText('');
    setEditorError(null);
    setDiscoverError(null);
    commit([{ vendorCode: normalizedVendor, models: [] }]);
  };

  const inheritGroupModels = (): void => {
    if (disabled) return;
    setAddText('');
    setEditorError(null);
    setDiscoverError(null);
    commit([]);
  };

  const fetchAvailable = async (): Promise<void> => {
    if (disabled || fetchBlocked !== null) return;
    requestRef.current?.abort();
    const controller = new AbortController();
    requestRef.current = controller;
    setDiscoverBusy(true);
    setDiscoverError(null);
    setEditorError(null);
    try {
      const result = await service.discoverModels({
        supplierId,
        authMethodCode,
        baseUrl,
        ...(accountId.length > 0 ? { accountId } : {}),
        ...(accountId.length === 0 && apiKey.length > 0 ? { apiKey } : {}),
        signal: controller.signal,
      });
      if (controller.signal.aborted) return;
      if (result.models.length === 0) {
        setDiscoverError(messages.vendorModelsFetchEmpty);
        return;
      }
      setCandidates(result.models);
      setCandidateQuery('');
      setFlipped(new Set());
    } catch (reason) {
      if (controller.signal.aborted) return;
      setDiscoverError(modelDiscoveryErrorMessage(reason, messages));
    } finally {
      if (requestRef.current === controller) requestRef.current = null;
      if (!controller.signal.aborted) setDiscoverBusy(false);
    }
  };

  const candidateList = candidates ?? [];
  const candidateLower = useMemo(
    () => new Set(candidateList.map((id) => id.toLowerCase())),
    [candidateList],
  );
  const configuredLower = useMemo(
    () => new Set(models.map((id) => id.toLowerCase())),
    [models],
  );
  const pickedByDefault = (id: string): boolean => models.length === 0 || configuredLower.has(id.toLowerCase());
  const isPicked = (id: string): boolean => pickedByDefault(id) !== flipped.has(id.toLowerCase());
  const normalizedQuery = candidateQuery.trim().toLowerCase();
  const visibleCandidates = candidateList.filter((id) => normalizedQuery.length === 0 || id.toLowerCase().includes(normalizedQuery));
  const allVisiblePicked = visibleCandidates.length > 0 && visibleCandidates.every((id) => isPicked(id));
  const preservedModels = models.filter((model) => !candidateLower.has(model.toLowerCase()));
  const pendingModels = uniqueModelIds([
    ...preservedModels,
    ...candidateList.filter((id) => isPicked(id)),
  ]);
  const pendingEmpty = pendingModels.length === 0;
  const pendingTooMany = pendingModels.length > ENTERPRISE_ADMIN_MAX_MEMBER_MODELS;
  const canConfirm = !disabled && !pendingEmpty && !pendingTooMany;

  const toggleCandidate = (id: string): void => {
    const key = id.toLowerCase();
    setFlipped((current) => {
      const next = new Set(current);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const toggleVisible = (): void => {
    const target = !allVisiblePicked;
    setFlipped((current) => {
      const next = new Set(current);
      for (const id of visibleCandidates) {
        const key = id.toLowerCase();
        if (pickedByDefault(id) === target) next.delete(key);
        else next.add(key);
      }
      return next;
    });
  };

  const closePicker = (): void => {
    setCandidates(undefined);
    setCandidateQuery('');
    setFlipped(new Set());
  };

  const confirmPicker = (): void => {
    if (!canConfirm) return;
    commitModels(pendingModels);
    closePicker();
  };

  const statusText = mode === 'inherit'
    ? messages.vendorModelsInherited
    : mode === 'all'
      ? messages.vendorModelsAll
      : interpolateSupportedModels(messages.vendorModelsCount, { count: models.length });

  return (
    <div className="ea-vendor-models-editor">
      <div className="ea-vendor-models-toolbar">
        <small className="ea-vendor-models-status">{statusText}</small>
        <div className="ea-vendor-models-actions">
          {mode !== 'inherit' ? (
            <button className="ea-button" type="button" disabled={disabled} onClick={inheritGroupModels}>
              {messages.vendorModelsInheritAction}
            </button>
          ) : null}
          {mode === 'explicit' ? (
            <button className="ea-button" type="button" disabled={disabled} onClick={useAllModels}>
              {messages.vendorModelsUseAll}
            </button>
          ) : null}
          <button
            className="ea-button"
            type="button"
            disabled={disabled || fetchBlocked !== null}
            title={fetchBlocked ?? undefined}
            onClick={() => void fetchAvailable()}
          >
            {discoverBusy ? messages.vendorModelsFetching : messages.vendorModelsFetch}
          </button>
        </div>
      </div>

      {discoverError !== null ? <div className="ea-message is-error" role="alert">{discoverError}</div> : null}
      {editorError !== null ? <div className="ea-message is-error" role="alert">{editorError}</div> : null}

      {mode === 'explicit' ? (
        <ul className="ea-vendor-model-list" aria-label={messages.defaultAccountsModelsLabel}>
          {models.map((model, index) => (
            <li key={`${model}-${index}`} className="ea-vendor-model-card">
              <span className="ea-vendor-model-index">{index + 1}</span>
              <code className="ea-vendor-model-id">{model}</code>
              <button
                className="ea-icon-button"
                type="button"
                aria-label={interpolateSupportedModels(messages.vendorModelsRemoveModel, { model })}
                disabled={disabled}
                onClick={() => removeModel(index)}
              >
                ×
              </button>
            </li>
          ))}
        </ul>
      ) : null}

      <div className="ea-vendor-model-add-row">
        <input
          value={addText}
          aria-label={messages.vendorModelsIdLabel}
          placeholder={messages.vendorModelsIdPlaceholder}
          disabled={disabled}
          onChange={(event) => {
            setAddText(event.target.value);
            if (editorError !== null) setEditorError(null);
          }}
          onKeyDown={(event) => {
            if (event.key !== 'Enter') return;
            event.preventDefault();
            addFromInput();
          }}
        />
        <button
          className="ea-button is-primary"
          type="button"
          disabled={disabled || addText.trim() === ''}
          onClick={addFromInput}
        >
          + {messages.vendorModelsAddModel}
        </button>
      </div>

      {candidates !== undefined ? (
        <EnterpriseAdminModal
          role="dialog"
          labelledBy={pickerTitleId}
          className="ea-model-picker-modal"
          overlayClassName="ea-model-picker-overlay"
          busy={disabled}
          onClose={() => { if (!disabled) closePicker(); }}
        >
          <header className="ea-default-vendor-create-header">
            <div>
              <h2 id={pickerTitleId}>{messages.vendorModelsPickerTitle}</h2>
              <p className="ea-default-vendor-create-hint">
                {interpolateSupportedModels(messages.vendorModelsPickerDescription, { count: candidateList.length })}
              </p>
            </div>
            <button className="ea-icon-button" type="button" aria-label={messages.close} disabled={disabled} onClick={closePicker}>×</button>
          </header>
          <div className="ea-model-picker-body">
            <div className="ea-model-picker-toolbar">
              <input
                type="search"
                value={candidateQuery}
                aria-label={messages.vendorModelsPickerSearch}
                placeholder={messages.vendorModelsPickerSearchPlaceholder}
                disabled={disabled}
                onChange={(event) => setCandidateQuery(event.target.value)}
              />
              <button
                className="ea-button"
                type="button"
                disabled={disabled || visibleCandidates.length === 0}
                onClick={toggleVisible}
              >
                {allVisiblePicked ? messages.vendorModelsPickerClearVisible : messages.vendorModelsPickerSelectVisible}
              </button>
            </div>
            {visibleCandidates.length === 0 ? (
              <div className="ea-group-access-empty" role="status">{messages.vendorModelsPickerNoMatches}</div>
            ) : (
              <ul className="ea-model-picker-list">
                {visibleCandidates.map((id) => (
                  <li key={id} className="ea-model-picker-item">
                    <label>
                      <input
                        type="checkbox"
                        checked={isPicked(id)}
                        disabled={disabled}
                        onChange={() => toggleCandidate(id)}
                      />
                      <code title={id}>{id}</code>
                    </label>
                  </li>
                ))}
              </ul>
            )}
            {pendingEmpty ? <small className="ea-model-picker-note" role="alert">{messages.vendorModelsPickerEmptyDisabled}</small> : null}
            {pendingTooMany ? (
              <small className="ea-model-picker-note" role="alert">
                {interpolateSupportedModels(messages.vendorModelsTooMany, { max: ENTERPRISE_ADMIN_MAX_MEMBER_MODELS })}
              </small>
            ) : null}
          </div>
          <footer className="ea-default-vendor-create-footer">
            <button className="ea-button" type="button" disabled={disabled} onClick={closePicker}>{messages.cancel}</button>
            <button className="ea-button is-primary" type="button" disabled={!canConfirm} onClick={confirmPicker}>
              {messages.vendorModelsPickerConfirm}
            </button>
          </footer>
        </EnterpriseAdminModal>
      ) : null}
    </div>
  );
}

function DefaultVendorGroupsCell({
  groups,
  messages,
}: {
  readonly groups: readonly EnterpriseAdminUpstreamAccountGroup[];
  readonly messages: ModelsPageMessages;
}) {
  const [expanded, setExpanded] = useState(false);
  if (groups.length === 0) return <small>{messages.defaultAccountsNoGroupHint}</small>;
  const collapsible = groups.length > DEFAULT_VENDOR_GROUP_PREVIEW_LIMIT;
  const visibleGroups = collapsible && !expanded
    ? groups.slice(0, DEFAULT_VENDOR_GROUP_PREVIEW_LIMIT)
    : groups;
  const hiddenCount = groups.length - visibleGroups.length;
  return (
    <div className="ea-default-vendor-groups-cell">
      <div className="ea-default-vendor-groups">
        {visibleGroups.map((group) => {
          const label = `${group.groupName} ×${formatSaleMultiplier(group.saleMultiplier)}`;
          return (
            <span className="ea-default-vendor-group-chip" key={group.id} title={label}>
              {label}
            </span>
          );
        })}
      </div>
      {collapsible ? (
        <button
          type="button"
          className="ea-default-vendor-groups-toggle"
          aria-expanded={expanded}
          onClick={() => setExpanded((current) => !current)}
        >
          {expanded ? messages.defaultAccountsGroupsCollapse : messages.defaultAccountsGroupsExpand}
          {expanded ? null : (
            <span className="ea-default-vendor-groups-toggle-count" aria-hidden="true">+{hiddenCount}</span>
          )}
        </button>
      ) : null}
    </div>
  );
}

function DefaultVendorModelsCell({
  memberships,
  messages,
}: {
  readonly memberships: readonly {
    readonly group: EnterpriseAdminUpstreamAccountGroup;
    readonly member: Pick<EnterpriseAdminAccountGroupMember, 'supportedModels'>;
  }[];
  readonly messages: ModelsPageMessages;
}) {
  if (memberships.length === 0) return <small>{messages.memberSupportedModelsInherited}</small>;
  return (
    <div className="ea-default-vendor-models-cell">
      {memberships.map(({ group, member }) => {
        const modelsText = member.supportedModels.length === 0
          ? messages.memberSupportedModelsInherited
          : formatModelEntryLines(member.supportedModels);
        return (
          <div
            key={group.id}
            className="ea-default-vendor-membership-models"
            title={`${group.groupName}: ${modelsText}`}
          >
            <span>{group.groupName}</span>
            <small>{modelsText}</small>
          </div>
        );
      })}
    </div>
  );
}

function DefaultVendorAccountActions({
  row,
  busy,
  messages,
  onToggleStatus,
  onEdit,
  onRecharge,
  onCoupon,
  onSubscription,
  onVerify,
  onCredentials,
  onResources,
  onCost,
  onDelete,
}: {
  readonly row: DefaultVendorAccountRow;
  readonly busy: boolean;
  readonly messages: ModelsPageMessages;
  readonly onToggleStatus: () => void;
  readonly onEdit: () => void;
  readonly onRecharge: () => void;
  readonly onCoupon: () => void;
  readonly onSubscription: () => void;
  readonly onVerify: () => void;
  readonly onCredentials: () => void;
  readonly onResources: () => void;
  readonly onCost: () => void;
  readonly onDelete: () => void;
}) {
  const [menuOpen, setMenuOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const closeMenu = useCallback((returnFocus: boolean): void => {
    setMenuOpen(false);
    if (returnFocus) triggerRef.current?.focus();
  }, []);
  const { panelRef, style } = useFloatingListbox({
    open: menuOpen,
    onClose: closeMenu,
    triggerRef,
    rootRef,
  });
  const isRelay = row.kind === 'relay' && row.supplier !== undefined;
  const active = row.account.status === 'active';
  const runMenuAction = (action: () => void): void => {
    closeMenu(false);
    action();
  };
  const runAction = (action: () => void): void => {
    if (menuOpen) closeMenu(false);
    action();
  };

  return (
    <div className="ea-default-vendor-actions" ref={rootRef}>
      <button className="ea-button" type="button" disabled={busy} onClick={() => runAction(onToggleStatus)}>
        {active ? messages.defaultAccountsDisableAction : messages.defaultAccountsEnableAction}
      </button>
      <button className="ea-button" type="button" disabled={busy} onClick={() => runAction(onEdit)}>
        {messages.edit}
      </button>
      {isRelay ? (
        <>
          <button className="ea-button" type="button" disabled={busy} onClick={() => runAction(onRecharge)}>
            {messages.relayRechargeAction}
          </button>
          <button className="ea-button" type="button" disabled={busy} onClick={() => runAction(onSubscription)}>
            {messages.relaySubscriptionAction}
          </button>
        </>
      ) : null}
      <button
        ref={triggerRef}
        className="ea-button ea-default-vendor-actions-more"
        type="button"
        aria-label={messages.defaultAccountsMoreActions}
        title={messages.defaultAccountsMoreActions}
        aria-haspopup="menu"
        aria-expanded={menuOpen}
        disabled={busy}
        onClick={() => setMenuOpen((current) => !current)}
      >
        <span aria-hidden="true">⋯</span>
      </button>
      {menuOpen && style !== null ? createPortal(
        <div
          ref={panelRef}
          className="ea-record-action-menu"
          style={style}
          role="menu"
          aria-label={messages.defaultAccountsMoreActions}
        >
          <button
            className="ea-record-action-menu-item"
            type="button"
            role="menuitem"
            disabled={busy}
            onClick={() => runMenuAction(onVerify)}
          >
            {messages.defaultAccountsVerifyAction}
          </button>
          <button
            className="ea-record-action-menu-item"
            type="button"
            role="menuitem"
            disabled={busy}
            onClick={() => runMenuAction(onCredentials)}
          >
            {messages.defaultAccountsCredentialsAction}
          </button>
          <button
            className="ea-record-action-menu-item"
            type="button"
            role="menuitem"
            disabled={busy}
            onClick={() => runMenuAction(onResources)}
          >
            {messages.defaultAccountsResourcesAction}
          </button>
          <button
            className="ea-record-action-menu-item"
            type="button"
            role="menuitem"
            disabled={busy}
            onClick={() => runMenuAction(onCost)}
          >
            {messages.defaultAccountsCostAction}
          </button>
          {isRelay ? (
            <button
              className="ea-record-action-menu-item"
              type="button"
              role="menuitem"
              disabled={busy}
              onClick={() => runMenuAction(onCoupon)}
            >
              {messages.relayCouponAction}
            </button>
          ) : null}
          <div className="ea-record-action-menu-divider" role="separator" />
          <button
            className="ea-record-action-menu-item is-danger"
            type="button"
            role="menuitem"
            disabled={busy}
            onClick={() => runMenuAction(onDelete)}
          >
            {messages.delete}
          </button>
        </div>,
        document.body,
      ) : null}
    </div>
  );
}

function ConfirmDefaultVendorAccountDelete({
  row,
  busy,
  messages,
  onClose,
  onConfirm,
}: {
  readonly row: DefaultVendorAccountRow;
  readonly busy: boolean;
  readonly messages: ModelsPageMessages;
  readonly onClose: () => void;
  readonly onConfirm: () => void;
}) {
  const titleId = useId();
  return (
    <EnterpriseAdminModal
      role="alertdialog"
      labelledBy={titleId}
      busy={busy}
      onClose={onClose}
    >
      <header className="ea-drawer-header">
        <h2 id={titleId}>{messages.deleteAccountTitle}</h2>
      </header>
      <div className="ea-drawer-body">
        <p>{interpolateSupportedModels(messages.deleteAccountHint, { name: row.account.accountName })}</p>
      </div>
      <footer className="ea-drawer-footer">
        <button className="ea-button" type="button" disabled={busy} onClick={onClose}>{messages.cancel}</button>
        <button className="ea-button is-danger" type="button" disabled={busy} onClick={onConfirm}>
          {busy ? messages.deleting : messages.delete}
        </button>
      </footer>
    </EnterpriseAdminModal>
  );
}

function formatAccountTimestamp(value: string | null, locale: string): string {
  if (value === null || value.trim() === '') return '';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString(locale);
}

const DEFAULT_VENDOR_PAGE_SIZES = [10, 20, 50, 100] as const;
const DEFAULT_VENDOR_PAGE_SIZE = 20;

function DefaultVendorAccountsPagination({
  page,
  pageSize,
  totalPages,
  total,
  from,
  to,
  locale,
  messages,
  onPage,
  onPageSize,
}: {
  readonly page: number;
  readonly pageSize: number;
  readonly totalPages: number;
  readonly total: number;
  readonly from: number;
  readonly to: number;
  readonly locale: 'zh-CN' | 'en-US';
  readonly messages: ModelsPageMessages;
  readonly onPage: (page: number) => void;
  readonly onPageSize: (size: number) => void;
}) {
  const [jump, setJump] = useState('');
  const formatNumber = (value: number): string => new Intl.NumberFormat(locale).format(value);
  const pages = [...new Set([1, page - 1, page, page + 1, totalPages])]
    .filter((value) => value >= 1 && value <= totalPages)
    .sort((left, right) => left - right);
  return (
    <div className="ea-pagination ea-default-vendor-pagination">
      <span className="ea-pagination-summary">
        {interpolateSupportedModels(messages.accountsTotalHint, {
          from: formatNumber(from),
          to: formatNumber(to),
          total: formatNumber(total),
        })}
      </span>
      <div className="ea-pagination-controls">
        <label className="ea-page-size-field">
          <select
            aria-label={messages.perPage}
            value={pageSize}
            onChange={(event) => onPageSize(Number(event.target.value))}
          >
            {DEFAULT_VENDOR_PAGE_SIZES.map((size) => (
              <option key={size} value={size}>{formatNumber(size)} {messages.perPage}</option>
            ))}
          </select>
        </label>
        <button
          className="ea-button"
          type="button"
          aria-label={messages.previousPage}
          disabled={page <= 1}
          onClick={() => onPage(page - 1)}
        >
          ‹
        </button>
        <div className="ea-pagination-pages">
          {pages.map((value, index) => (
            <span className="ea-pagination-page-wrap" key={value}>
              {index > 0 && value - (pages[index - 1] ?? value) > 1
                ? <i className="ea-pagination-ellipsis">…</i>
                : null}
              <button
                className={`ea-page-number${value === page ? ' is-active' : ''}`}
                type="button"
                aria-current={value === page ? 'page' : undefined}
                onClick={() => onPage(value)}
              >
                {formatNumber(value)}
              </button>
            </span>
          ))}
        </div>
        <span>
          {interpolateSupportedModels(messages.pageIndicator, {
            page: formatNumber(page),
            totalPages: formatNumber(totalPages),
          })}
        </span>
        <button
          className="ea-button"
          type="button"
          aria-label={messages.nextPage}
          disabled={page >= totalPages}
          onClick={() => onPage(page + 1)}
        >
          ›
        </button>
        <form
          className="ea-page-jump"
          onSubmit={(event) => {
            event.preventDefault();
            const target = Number(jump);
            if (Number.isSafeInteger(target) && target >= 1 && target <= totalPages) onPage(target);
            setJump('');
          }}
        >
          <input
            aria-label={messages.jumpToPage}
            inputMode="numeric"
            value={jump}
            onChange={(event) => setJump(event.target.value)}
          />
          <button className="ea-button" type="submit" disabled={jump.length === 0}>
            {messages.goToPage}
          </button>
        </form>
      </div>
    </div>
  );
}

function DefaultVendorAccountCostDialog({
  row,
  service,
  messages,
  onClose,
  onSaved,
}: {
  readonly row: DefaultVendorAccountRow;
  readonly service: EnterpriseAdminModelGroupsService;
  readonly messages: ModelsPageMessages;
  readonly onClose: () => void;
  readonly onSaved: () => void;
}) {
  const titleId = useId();
  const [value, setValue] = useState(() => formatCostMultiplier(row.account.contractCostMultiplier));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const submit = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();
    if (busy) return;
    const normalized = normalizeCostMultiplierInput(value);
    if (normalized === null) {
      setError(messages.accountCostRequired);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await service.updateAccount(row.account.id, row.account.version, {
        contractCostMultiplier: normalized,
      });
      onSaved();
    } catch (reason) {
      setError(reason instanceof Error && reason.message.trim() !== ''
        ? reason.message
        : messages.operationFailed);
    } finally {
      setBusy(false);
    }
  };
  return (
    <EnterpriseAdminModal
      role="dialog"
      labelledBy={titleId}
      className="ea-model-edit-modal"
      overlayClassName="ea-default-vendor-edit-overlay"
      busy={busy}
      onClose={onClose}
    >
      <header className="ea-drawer-header">
        <h2 id={titleId}>{messages.accountCostTitle}</h2>
        <button className="ea-icon-button" type="button" aria-label={messages.close} disabled={busy} onClick={onClose}>×</button>
      </header>
      <form className="ea-drawer-form" onSubmit={(event) => void submit(event)}>
        <div className="ea-drawer-body">
          <p className="ea-drawer-hint">{messages.accountCostHint}</p>
          {error !== null ? <div className="ea-message is-error" role="alert">{error}</div> : null}
          <label className="ea-form-field">
            <span>{messages.accountCostMultiplierLabel}</span>
            <input
              type="number"
              min="0"
              step="any"
              inputMode="decimal"
              value={value}
              disabled={busy}
              onChange={(event) => setValue(event.target.value)}
              onBlur={() => {
                if (normalizeCostMultiplierInput(value) !== null) setValue(formatCostMultiplier(value));
              }}
            />
          </label>
        </div>
        <footer className="ea-drawer-footer">
          <button className="ea-button" type="button" disabled={busy} onClick={onClose}>{messages.cancel}</button>
          <button className="ea-button is-primary" type="submit" disabled={busy}>{busy ? messages.saving : messages.save}</button>
        </footer>
      </form>
    </EnterpriseAdminModal>
  );
}

function DefaultVendorAccountCredentialsDialog({
  row,
  service,
  messages,
  onClose,
}: {
  readonly row: DefaultVendorAccountRow;
  readonly service: EnterpriseAdminModelGroupsService;
  readonly messages: ModelsPageMessages;
  readonly onClose: () => void;
}) {
  const titleId = useId();
  const [credentials, setCredentials] = useState<readonly EnterpriseAdminAccountCredential[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [revision, setRevision] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [credentialName, setCredentialName] = useState('');
  const [secret, setSecret] = useState('');
  const [priority, setPriority] = useState('100');
  const [expiresAt, setExpiresAt] = useState('');
  const [pendingAction, setPendingAction] = useState<{
    readonly kind: 'deactivate' | 'reactivate';
    readonly credentialId: string;
  } | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;
    setLoading(true);
    setLoadError(null);
    void service.listAccountCredentials(row.account.id, controller.signal).then((items) => {
      if (!active || controller.signal.aborted) return;
      setCredentials(items);
    }).catch((reason: unknown) => {
      if (!active || controller.signal.aborted) return;
      setLoadError(reason instanceof Error && reason.message.trim() !== ''
        ? reason.message
        : messages.operationFailed);
    }).finally(() => {
      if (active && !controller.signal.aborted) setLoading(false);
    });
    return () => {
      active = false;
      controller.abort();
    };
  }, [messages.operationFailed, revision, row.account.id, service]);

  const resetCreateForm = (): void => {
    setCredentialName('');
    setSecret('');
    setPriority('100');
    setExpiresAt('');
    setCreateOpen(false);
  };

  const createCredential = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();
    if (busy) return;
    const name = credentialName.trim();
    if (name.length === 0) {
      setError(messages.defaultAccountsCredentialNameRequired);
      return;
    }
    const secretValue = secret.trim();
    if (secretValue.length === 0) {
      setError(messages.defaultAccountsCredentialSecretRequired);
      return;
    }
    const priorityValue = Number(priority);
    if (!Number.isSafeInteger(priorityValue) || priorityValue < 0) {
      setError(messages.defaultAccountsCredentialPriorityInvalid);
      return;
    }
    let expiresAtValue: string | undefined;
    if (expiresAt.trim().length > 0) {
      const date = new Date(expiresAt);
      if (Number.isNaN(date.getTime())) {
        setError(messages.defaultAccountsCredentialExpiresInvalid);
        return;
      }
      expiresAtValue = date.toISOString();
    }
    setBusy(true);
    setError(null);
    try {
      await service.createAccountCredential(row.account.id, {
        credentialName: name,
        secret: secretValue,
        priority: priorityValue,
        ...(expiresAtValue === undefined ? {} : { expiresAt: expiresAtValue }),
      });
      resetCreateForm();
      showSuccessToast(messages.defaultAccountsCredentialCreatedSuccess);
      setRevision((current) => current + 1);
    } catch (reason) {
      setError(reason instanceof Error && reason.message.trim() !== ''
        ? reason.message
        : messages.operationFailed);
    } finally {
      setBusy(false);
    }
  };

  const deactivateCredential = async (credential: EnterpriseAdminAccountCredential): Promise<void> => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await service.deleteAccountCredential(row.account.id, credential.id);
      setPendingAction(null);
      showSuccessToast(messages.defaultAccountsCredentialDeactivatedSuccess);
      setRevision((current) => current + 1);
    } catch (reason) {
      setError(reason instanceof Error && reason.message.trim() !== ''
        ? reason.message
        : messages.operationFailed);
    } finally {
      setBusy(false);
    }
  };

  const reactivateCredential = async (credential: EnterpriseAdminAccountCredential): Promise<void> => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await service.reactivateAccountCredential(row.account.id, credential.id, {
        credentialName: messages.defaultAccountsCredentialReactivatedName,
        priority: credential.priority,
      });
      setPendingAction(null);
      showSuccessToast(messages.defaultAccountsCredentialReactivatedSuccess);
      setRevision((current) => current + 1);
    } catch (reason) {
      setError(reason instanceof Error && reason.message.trim() !== ''
        ? reason.message
        : messages.operationFailed);
    } finally {
      setBusy(false);
    }
  };

  const hasActiveCredential = credentials.some((credential) => credential.status === 1 && credential.isActive);

  return (
    <EnterpriseAdminModal
      role="dialog"
      labelledBy={titleId}
      className="ea-default-vendor-edit-modal"
      overlayClassName="ea-default-vendor-edit-overlay"
      busy={busy}
      onClose={onClose}
    >
      <header className="ea-drawer-header">
        <div>
          <h2 id={titleId}>{messages.defaultAccountsCredentialsTitle}</h2>
          <small>{row.account.accountName} ({row.account.accountCode})</small>
        </div>
        <button className="ea-icon-button" type="button" aria-label={messages.close} disabled={busy} onClick={onClose}>×</button>
      </header>
      <div className="ea-drawer-form">
        <div className="ea-drawer-body">
          <p className="ea-drawer-hint">{messages.defaultAccountsCredentialsHint}</p>
          {error !== null ? <div className="ea-message is-error" role="alert">{error}</div> : null}
          {row.account.status === 'active' && !loading && loadError === null && !hasActiveCredential ? (
            <div className="ea-message" role="status">{messages.defaultAccountsCredentialNoActiveWarning}</div>
          ) : null}
          <div className="ea-credentials-section-head">
            <strong>{messages.defaultAccountsCredentialsTitle}</strong>
            <button
              className="ea-button"
              type="button"
              disabled={busy}
              onClick={() => {
                setError(null);
                if (createOpen) resetCreateForm();
                else setCreateOpen(true);
              }}
            >
              {createOpen ? messages.cancel : `+ ${messages.defaultAccountsCredentialAdd}`}
            </button>
          </div>
          {createOpen ? (
            <form className="ea-account-credential-form" onSubmit={(event) => void createCredential(event)}>
              <label className="ea-form-field">
                <span>{messages.defaultAccountsCredentialNameLabel}</span>
                <input
                  value={credentialName}
                  disabled={busy}
                  onChange={(event) => setCredentialName(event.target.value)}
                />
              </label>
              <label className="ea-form-field">
                <span>{messages.defaultAccountsCredentialSecretLabel}</span>
                <input
                  type="password"
                  autoComplete="new-password"
                  value={secret}
                  disabled={busy}
                  placeholder={messages.defaultAccountsCredentialSecretPlaceholder}
                  onChange={(event) => setSecret(event.target.value)}
                />
              </label>
              <div className="ea-account-credential-form-row">
                <label className="ea-form-field">
                  <span>{messages.defaultAccountsCredentialPriorityLabel}</span>
                  <input
                    type="number"
                    min="0"
                    step="1"
                    value={priority}
                    disabled={busy}
                    onChange={(event) => setPriority(event.target.value)}
                  />
                </label>
                <label className="ea-form-field">
                  <span>{messages.defaultAccountsCredentialExpiresLabel}</span>
                  <input
                    type="datetime-local"
                    value={expiresAt}
                    disabled={busy}
                    onChange={(event) => setExpiresAt(event.target.value)}
                  />
                </label>
              </div>
              <div className="ea-account-credential-form-actions">
                <button className="ea-button is-primary" type="submit" disabled={busy}>
                  {messages.defaultAccountsCredentialCreate}
                </button>
              </div>
            </form>
          ) : null}
          {loading ? (
            <div className="ea-table-state" role="status">
              <span className="ea-loading-dot" />
              <strong>{messages.defaultAccountsCredentialsLoading}</strong>
            </div>
          ) : loadError !== null ? (
            <div className="ea-table-state" role="alert">
              <strong>{messages.defaultAccountsCredentialsLoadFailed}</strong>
              <p>{loadError}</p>
              <button className="ea-button" type="button" onClick={() => setRevision((current) => current + 1)}>
                {messages.retry}
              </button>
            </div>
          ) : credentials.length === 0 ? (
            <div className="ea-group-access-empty">{messages.defaultAccountsCredentialsEmpty}</div>
          ) : (
            <ul className="ea-account-credential-list">
              {credentials.map((credential) => {
                const active = credential.status === 1 && credential.isActive;
                const pending = pendingAction?.credentialId === credential.id ? pendingAction.kind : null;
                const expiresText = formatAccountTimestamp(credential.expiresAt, messages.locale);
                return (
                  <li key={credential.id} className="ea-account-credential-item">
                    <div className="ea-account-credential-main">
                      <strong>{credential.credentialName}</strong>
                      <small>
                        {credential.maskedLabel ?? credential.credentialVersion}
                        {` · ${messages.defaultAccountsCredentialPriorityLabel} ${credential.priority}`}
                        {expiresText.length > 0 ? ` · ${expiresText}` : ''}
                      </small>
                    </div>
                    <div className="ea-account-credential-actions">
                      <span className={`ea-status-badge is-${active ? 'active' : 'inactive'}`}>
                        <i />{active ? messages.defaultAccountsCredentialActive : messages.defaultAccountsCredentialInactive}
                      </span>
                      {pending === 'deactivate' ? (
                        <>
                          <button
                            className="ea-button is-danger"
                            type="button"
                            disabled={busy}
                            onClick={() => void deactivateCredential(credential)}
                          >
                            {messages.defaultAccountsCredentialConfirmDeactivate}
                          </button>
                          <button className="ea-button" type="button" disabled={busy} onClick={() => setPendingAction(null)}>
                            {messages.cancel}
                          </button>
                        </>
                      ) : pending === 'reactivate' ? (
                        <>
                          <button
                            className="ea-button is-primary"
                            type="button"
                            disabled={busy}
                            onClick={() => void reactivateCredential(credential)}
                          >
                            {messages.defaultAccountsCredentialConfirmReactivate}
                          </button>
                          <button className="ea-button" type="button" disabled={busy} onClick={() => setPendingAction(null)}>
                            {messages.cancel}
                          </button>
                        </>
                      ) : active ? (
                        <button
                          className="ea-button"
                          type="button"
                          disabled={busy}
                          onClick={() => setPendingAction({ kind: 'deactivate', credentialId: credential.id })}
                        >
                          {messages.defaultAccountsCredentialDeactivate}
                        </button>
                      ) : (
                        <button
                          className="ea-button"
                          type="button"
                          disabled={busy}
                          onClick={() => setPendingAction({ kind: 'reactivate', credentialId: credential.id })}
                        >
                          {messages.defaultAccountsCredentialReactivate}
                        </button>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
        <footer className="ea-drawer-footer">
          <button className="ea-button" type="button" disabled={busy} onClick={onClose}>{messages.close}</button>
        </footer>
      </div>
    </EnterpriseAdminModal>
  );
}

function accountResourceKey(resourceCode: string, resourceGroupCode: string): string | null {
  const resource = resourceCode.trim();
  if (resource.length > 0) return `resource:${resource}`;
  const group = resourceGroupCode.trim();
  if (group.length > 0) return `group:${group}`;
  return null;
}

function DefaultVendorAccountResourcesDialog({
  row,
  service,
  messages,
  onClose,
  onSaved,
}: {
  readonly row: DefaultVendorAccountRow;
  readonly service: EnterpriseAdminModelGroupsService;
  readonly messages: ModelsPageMessages;
  readonly onClose: () => void;
  readonly onSaved: () => void;
}) {
  const titleId = useId();
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [revision, setRevision] = useState(0);
  const [catalog, setCatalog] = useState<EnterpriseAdminResourceCatalog | null>(null);
  const [selectedKeys, setSelectedKeys] = useState<ReadonlySet<string>>(new Set());
  const [existingAllowByKey, setExistingAllowByKey] = useState<ReadonlyMap<string, EnterpriseAdminAccountResource>>(new Map());
  const [denyEntitlements, setDenyEntitlements] = useState<readonly EnterpriseAdminAccountResource[]>([]);
  const [query, setQuery] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;
    setLoading(true);
    setLoadError(null);
    void Promise.all([
      service.getResourceCatalog(controller.signal),
      service.listAccountResources(row.account.id, controller.signal),
    ]).then(([nextCatalog, entitlements]) => {
      if (!active || controller.signal.aborted) return;
      const allowKeys = new Set<string>();
      const allowByKey = new Map<string, EnterpriseAdminAccountResource>();
      const denied: EnterpriseAdminAccountResource[] = [];
      for (const entitlement of entitlements) {
        if (entitlement.grantType === 'deny') {
          denied.push(entitlement);
          continue;
        }
        const key = accountResourceKey(entitlement.resourceCode, entitlement.resourceGroupCode);
        if (key === null) continue;
        allowKeys.add(key);
        allowByKey.set(key, entitlement);
      }
      setCatalog(nextCatalog);
      setSelectedKeys(allowKeys);
      setExistingAllowByKey(allowByKey);
      setDenyEntitlements(denied);
    }).catch((reason: unknown) => {
      if (!active || controller.signal.aborted) return;
      setLoadError(reason instanceof Error && reason.message.trim() !== ''
        ? reason.message
        : messages.operationFailed);
    }).finally(() => {
      if (active && !controller.signal.aborted) setLoading(false);
    });
    return () => {
      active = false;
      controller.abort();
    };
  }, [messages.operationFailed, revision, row.account.id, service]);

  const normalizedQuery = query.trim().toLowerCase();
  const visibleGroups = catalog === null
    ? []
    : catalog.resourceGroups.filter((group) => (
      normalizedQuery.length === 0
      || group.groupName.toLowerCase().includes(normalizedQuery)
      || group.groupCode.toLowerCase().includes(normalizedQuery)
    ));
  const visibleResources = catalog === null
    ? []
    : catalog.resources.filter((resource) => (
      normalizedQuery.length === 0
      || resource.displayName.toLowerCase().includes(normalizedQuery)
      || resource.resourceCode.toLowerCase().includes(normalizedQuery)
      || (resource.vendorCode?.toLowerCase().includes(normalizedQuery) ?? false)
    ));

  const toggleKey = (key: string): void => {
    setSelectedKeys((current) => {
      const next = new Set(current);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const saveResources = async (): Promise<void> => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const items: EnterpriseAdminAccountResourceInput[] = [];
      for (const entitlement of denyEntitlements) {
        items.push({
          resourceCode: entitlement.resourceCode.trim().length > 0 ? entitlement.resourceCode.trim() : null,
          resourceGroupCode: entitlement.resourceGroupCode.trim().length > 0 ? entitlement.resourceGroupCode.trim() : null,
          grantType: 'deny',
          priority: entitlement.priority,
          status: entitlement.status,
        });
      }
      for (const key of selectedKeys) {
        const separator = key.indexOf(':');
        const kind = key.slice(0, separator);
        const code = key.slice(separator + 1);
        const existing = existingAllowByKey.get(key);
        items.push({
          ...(kind === 'resource' ? { resourceCode: code } : { resourceGroupCode: code }),
          grantType: 'allow',
          priority: existing?.priority ?? 100,
          status: existing?.status ?? 1,
        });
      }
      await service.replaceAccountResources(row.account.id, row.account.version, items);
      onSaved();
    } catch (reason) {
      setError(reason instanceof Error && reason.message.trim() !== ''
        ? reason.message
        : messages.operationFailed);
    } finally {
      setBusy(false);
    }
  };

  return (
    <EnterpriseAdminModal
      role="dialog"
      labelledBy={titleId}
      className="ea-default-vendor-edit-modal"
      overlayClassName="ea-default-vendor-edit-overlay"
      busy={busy}
      onClose={onClose}
    >
      <header className="ea-drawer-header">
        <div>
          <h2 id={titleId}>{messages.defaultAccountsResourcesTitle}</h2>
          <small>{row.account.accountName} ({row.account.accountCode})</small>
        </div>
        <button className="ea-icon-button" type="button" aria-label={messages.close} disabled={busy} onClick={onClose}>×</button>
      </header>
      <div className="ea-drawer-form">
        <div className="ea-drawer-body">
          <p className="ea-drawer-hint">{messages.defaultAccountsResourcesHint}</p>
          {error !== null ? <div className="ea-message is-error" role="alert">{error}</div> : null}
          {loading ? (
            <div className="ea-table-state" role="status">
              <span className="ea-loading-dot" />
              <strong>{messages.defaultAccountsResourcesLoading}</strong>
            </div>
          ) : loadError !== null ? (
            <div className="ea-table-state" role="alert">
              <strong>{messages.defaultAccountsResourcesLoadFailed}</strong>
              <p>{loadError}</p>
              <button className="ea-button" type="button" onClick={() => setRevision((current) => current + 1)}>
                {messages.retry}
              </button>
            </div>
          ) : catalog === null || (catalog.resources.length === 0 && catalog.resourceGroups.length === 0) ? (
            <div className="ea-group-access-empty">{messages.defaultAccountsResourcesEmpty}</div>
          ) : (
            <div className="ea-resource-picker">
              <input
                type="search"
                className="ea-resource-picker-search"
                value={query}
                aria-label={messages.defaultAccountsResourcesSearchPlaceholder}
                placeholder={messages.defaultAccountsResourcesSearchPlaceholder}
                onChange={(event) => setQuery(event.target.value)}
              />
              <div className="ea-resource-picker-meta">
                <span>{interpolateSupportedModels(messages.defaultAccountsResourcesSelectedCount, {
                  count: selectedKeys.size,
                })}</span>
                {denyEntitlements.length > 0 ? (
                  <span>{interpolateSupportedModels(messages.defaultAccountsResourcesDenyPreserved, {
                    count: denyEntitlements.length,
                  })}</span>
                ) : null}
              </div>
              {visibleGroups.length === 0 && visibleResources.length === 0 ? (
                <div className="ea-group-access-empty">{messages.defaultAccountsResourcesEmpty}</div>
              ) : (
                <div className="ea-resource-picker-list">
                  {visibleGroups.length > 0 ? (
                    <section className="ea-resource-picker-section">
                      <strong>{messages.defaultAccountsResourcesGroups}</strong>
                      <ul className="ea-resource-picker-options">
                        {visibleGroups.map((group) => {
                          const key = `group:${group.groupCode}`;
                          return (
                            <li key={key}>
                              <label className="ea-resource-picker-option">
                                <input
                                  type="checkbox"
                                  checked={selectedKeys.has(key)}
                                  disabled={busy}
                                  onChange={() => toggleKey(key)}
                                />
                                <span>
                                  <strong>{group.groupName}</strong>
                                  <small>{group.groupCode}</small>
                                </span>
                              </label>
                            </li>
                          );
                        })}
                      </ul>
                    </section>
                  ) : null}
                  {visibleResources.length > 0 ? (
                    <section className="ea-resource-picker-section">
                      <strong>{messages.defaultAccountsResourcesItems}</strong>
                      <ul className="ea-resource-picker-options">
                        {visibleResources.map((resource) => {
                          const key = `resource:${resource.resourceCode}`;
                          return (
                            <li key={key}>
                              <label className="ea-resource-picker-option">
                                <input
                                  type="checkbox"
                                  checked={selectedKeys.has(key)}
                                  disabled={busy}
                                  onChange={() => toggleKey(key)}
                                />
                                <span>
                                  <strong>{resource.displayName}</strong>
                                  <small>
                                    {resource.resourceCode}
                                    {resource.vendorCode !== null && resource.vendorCode.trim().length > 0
                                      ? ` · ${resource.vendorCode}`
                                      : ''}
                                  </small>
                                </span>
                              </label>
                            </li>
                          );
                        })}
                      </ul>
                    </section>
                  ) : null}
                </div>
              )}
            </div>
          )}
        </div>
        <footer className="ea-drawer-footer">
          <button className="ea-button" type="button" disabled={busy} onClick={onClose}>{messages.cancel}</button>
          <button
            className="ea-button is-primary"
            type="button"
            disabled={busy || loading || loadError !== null || catalog === null}
            onClick={() => void saveResources()}
          >
            {busy ? messages.saving : messages.defaultAccountsResourcesSave}
          </button>
        </footer>
      </div>
    </EnterpriseAdminModal>
  );
}

function DefaultVendorModalityFilter({
  selected,
  disabled,
  messages,
  onToggle,
}: {
  readonly selected: readonly EnterpriseAdminAccountGroupModality[];
  readonly disabled: boolean;
  readonly messages: ModelsPageMessages;
  readonly onToggle: (modality: EnterpriseAdminAccountGroupModality, checked: boolean) => void;
}) {
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelId = useId();
  const [open, setOpen] = useState(false);
  const close = useCallback((returnFocus: boolean): void => {
    setOpen(false);
    if (returnFocus) triggerRef.current?.focus();
  }, []);
  const { panelRef, style } = useFloatingListbox({
    open,
    onClose: close,
    triggerRef,
    rootRef,
  });
  const selectionText = selected.length === 0
    ? messages.defaultAccountsFilterModalityAll
    : selected.map((modality) => accountModalityLabel(modality, messages)).join(', ');
  return (
    <div className="ea-default-vendor-filter-dropdown" ref={rootRef}>
      <button
        ref={triggerRef}
        type="button"
        className={`ea-default-vendor-select-trigger${selected.length === 0 ? ' is-placeholder' : ''}`}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={panelId}
        aria-label={messages.defaultAccountsFilterModalityLabel}
        title={messages.defaultAccountsFilterModalityHint}
        disabled={disabled}
        onClick={() => setOpen((current) => !current)}
      >
        <span className="ea-default-vendor-filter-caption">{messages.defaultAccountsFilterModalityLabel}</span>
        <span className="ea-default-vendor-select-value">{selectionText}</span>
        <span className="ea-default-vendor-select-caret" aria-hidden="true">▾</span>
      </button>
      {open && style !== null ? createPortal(
        <div
          ref={panelRef}
          id={panelId}
          className="ea-multi-select-popover ea-default-vendor-filter-popover"
          style={style}
          role="listbox"
          aria-label={messages.defaultAccountsFilterModalityLabel}
          aria-multiselectable="true"
        >
          {ENTERPRISE_ADMIN_ACCOUNT_GROUP_MODALITIES.map((modality) => {
            const checked = selected.includes(modality);
            return (
              <label key={modality} className="ea-multi-select-option" role="option" aria-selected={checked}>
                <input
                  type="checkbox"
                  checked={checked}
                  disabled={disabled}
                  onChange={(event) => onToggle(modality, event.currentTarget.checked)}
                />
                <span>{accountModalityLabel(modality, messages)}</span>
              </label>
            );
          })}
        </div>,
        document.body,
      ) : null}
    </div>
  );
}

export function DefaultVendorAccountsView({
  service,
  modelsService,
  groups,
  messages,
  locale,
  organizationId,
  tabActionsHost,
  onSaved,
  onError,
}: {
  readonly service: EnterpriseAdminModelGroupsService;
  readonly modelsService: EnterpriseAdminModelsService;
  readonly groups: readonly EnterpriseAdminUpstreamAccountGroup[];
  readonly messages: ModelsPageMessages;
  readonly locale: 'zh-CN' | 'en-US';
  readonly organizationId?: string;
  readonly tabActionsHost?: HTMLElement | null;
  readonly onSaved: (outcome: 'updated' | 'created' | 'relayCreated' | 'initialized' | 'enabled' | 'disabled' | 'deleted') => void;
  readonly onError: (reason: unknown) => void;
}) {
  const [rows, setRows] = useState<readonly DefaultVendorAccountRow[]>([]);
  const [suppliers, setSuppliers] = useState<readonly EnterpriseAdminUpstreamSupplier[]>([]);
  const [state, setState] = useState<'loading' | 'ready' | 'failed'>('loading');
  const [revision, setRevision] = useState(0);
  const [editorKey, setEditorKey] = useState<string | null>(null);
  const [commerceTarget, setCommerceTarget] = useState<{ kind: 'recharge' | 'coupon' | 'subscription'; rowKey: string } | null>(null);
  const [creating, setCreating] = useState<'official' | 'relay' | null>(null);
  const [createMenuOpen, setCreateMenuOpen] = useState(false);
  const [initializing, setInitializing] = useState(false);
  const [busyRowKeys, setBusyRowKeys] = useState<ReadonlySet<string>>(new Set());
  const busyRowKeysRef = useRef<Set<string>>(new Set());
  const [deleteTargetKey, setDeleteTargetKey] = useState<string | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const deleteBusyRef = useRef(false);
  const [credentialsTargetKey, setCredentialsTargetKey] = useState<string | null>(null);
  const [costTargetKey, setCostTargetKey] = useState<string | null>(null);
  const [resourcesTargetKey, setResourcesTargetKey] = useState<string | null>(null);
  const [keyword, setKeyword] = useState('');
  const [statusFilter, setStatusFilter] = useState<DefaultVendorAccountStatusFilter>('all');
  const [kindFilter, setKindFilter] = useState<DefaultVendorAccountKindFilter>('all');
  const [groupConfigFilter, setGroupConfigFilter] = useState<DefaultVendorAccountModelConfigFilter>('all');
  const [groupIdFilter, setGroupIdFilter] = useState('');
  const [modalityFilters, setModalityFilters] = useState<readonly EnterpriseAdminAccountGroupModality[]>([]);
  const [selectedKeys, setSelectedKeys] = useState<ReadonlySet<string>>(new Set());
  const [bulkBusy, setBulkBusy] = useState(false);
  const bulkBusyRef = useRef(false);
  const [bulkDeleteOpen, setBulkDeleteOpen] = useState(false);
  const selectAllRef = useRef<HTMLInputElement>(null);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState<number>(DEFAULT_VENDOR_PAGE_SIZE);
  const kindFilterName = useId();
  const createMenuRef = useRef<HTMLDivElement>(null);
  const createTriggerRef = useRef<HTMLButtonElement>(null);
  const refresh = useCallback((): void => setRevision((value) => value + 1), []);
  const runInitialization = async (): Promise<void> => {
    if (initializing) return;
    setInitializing(true);
    try {
      const result = await service.initializeDefaultAccounts(locale);
      showSuccessToast(interpolateSupportedModels(messages.defaultAccountsInitializeSuccess, {
        accounts: result.accountsCreated,
        groups: result.groupsCreated,
      }));
      refresh();
      onSaved('initialized');
    } catch (reason) {
      onError(reason);
    } finally {
      setInitializing(false);
    }
  };
  const registerCreatedSupplier = useCallback((created: EnterpriseAdminUpstreamSupplier): void => {
    setSuppliers((current) => {
      const exists = current.some((item) => item.id === created.id);
      return exists
        ? current.map((item) => (item.id === created.id ? created : item))
        : [...current, created];
    });
    refresh();
  }, [refresh]);
  const runRowAction = async (rowKey: string, action: () => Promise<void>): Promise<void> => {
    if (busyRowKeysRef.current.has(rowKey)) return;
    busyRowKeysRef.current.add(rowKey);
    setBusyRowKeys(new Set(busyRowKeysRef.current));
    try {
      await action();
    } catch (reason) {
      onError(reason);
    } finally {
      busyRowKeysRef.current.delete(rowKey);
      setBusyRowKeys(new Set(busyRowKeysRef.current));
    }
  };
  const toggleRowStatus = (row: DefaultVendorAccountRow): void => {
    void runRowAction(row.key, async () => {
      const nextStatus = row.account.status === 'active' ? 'inactive' : 'active';
      await service.updateAccount(row.account.id, row.account.version, { status: nextStatus });
      refresh();
      onSaved(nextStatus === 'active' ? 'enabled' : 'disabled');
    });
  };
  const runBulkStatusUpdate = async (
    targetRows: readonly DefaultVendorAccountRow[],
    targetStatus: 'active' | 'inactive',
  ): Promise<void> => {
    if (bulkBusyRef.current || targetRows.length === 0) return;
    bulkBusyRef.current = true;
    setBulkBusy(true);
    try {
      const result = await runBulkStatusChange(
        targetRows,
        targetStatus,
        (row) => row.account.status,
        (row) => service.updateAccount(row.account.id, row.account.version, { status: targetStatus }),
      );
      setSelectedKeys(new Set());
      if (result.failed.length > 0) {
        showErrorToast(messages.operationFailed, interpolateSupportedModels(messages.bulkPartialFailure, {
          success: result.succeeded.length,
          failed: result.failed.length,
        }));
      } else {
        showSuccessToast(interpolateSupportedModels(messages.bulkStatusSuccess, { count: result.succeeded.length }));
      }
      refresh();
    } finally {
      bulkBusyRef.current = false;
      setBulkBusy(false);
    }
  };
  const runBulkDelete = async (targetRows: readonly DefaultVendorAccountRow[]): Promise<void> => {
    if (bulkBusyRef.current || targetRows.length === 0) return;
    bulkBusyRef.current = true;
    setBulkBusy(true);
    try {
      const result = await runBulkOperations(
        targetRows,
        (row) => service.deleteAccount(row.account.id, row.account.version),
      );
      setBulkDeleteOpen(false);
      setSelectedKeys(new Set());
      if (result.failed.length > 0) {
        showErrorToast(messages.operationFailed, interpolateSupportedModels(messages.bulkPartialFailure, {
          success: result.succeeded.length,
          failed: result.failed.length,
        }));
      } else {
        showSuccessToast(interpolateSupportedModels(messages.bulkDeleteSuccess, { count: result.succeeded.length }));
      }
      refresh();
    } finally {
      bulkBusyRef.current = false;
      setBulkBusy(false);
    }
  };
  const verifyRow = (row: DefaultVendorAccountRow): void => {
    void runRowAction(row.key, async () => {
      const result = await service.verifyAccount(row.account.id);
      const meta = interpolateSupportedModels(messages.defaultAccountsVerifyMeta, {
        status: result.statusCode ?? '-',
        latency: result.latencyMs.trim().length > 0 ? result.latencyMs : '-',
      });
      const detail = result.message.trim().length > 0
        ? `${meta}${interpolateSupportedModels(messages.defaultAccountsVerifyMessageSuffix, {
          message: result.message.trim(),
        })}`
        : meta;
      if (result.success) showSuccessToast(messages.defaultAccountsVerifySuccess, detail);
      else showErrorToast(messages.defaultAccountsVerifyFailed, detail);
      refresh();
    });
  };
  const confirmDeleteRow = async (row: DefaultVendorAccountRow): Promise<void> => {
    if (deleteBusyRef.current) return;
    deleteBusyRef.current = true;
    setDeleteBusy(true);
    try {
      await service.deleteAccount(row.account.id, row.account.version);
      setDeleteTargetKey(null);
      refresh();
      onSaved('deleted');
    } catch (reason) {
      onError(reason);
    } finally {
      deleteBusyRef.current = false;
      setDeleteBusy(false);
    }
  };

  useEffect(() => {
    if (!createMenuOpen) return undefined;
    const onPointerDown = (event: MouseEvent): void => {
      if (createMenuRef.current !== null && event.target instanceof Node && !createMenuRef.current.contains(event.target)) {
        setCreateMenuOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key !== 'Escape') return;
      setCreateMenuOpen(false);
      createTriggerRef.current?.focus();
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [createMenuOpen]);

  useEffect(() => {
    const controller = new AbortController();
    let current = true;
    setState('loading');
    void (async (): Promise<{
      readonly rows: readonly DefaultVendorAccountRow[];
      readonly suppliers: readonly EnterpriseAdminUpstreamSupplier[];
    }> => {
      const [accounts, supplierList] = await Promise.all([
        loadAllAccounts(service, controller.signal),
        loadAllSuppliers(service, controller.signal),
      ]);
      return { rows: buildDefaultVendorAccountRows(accounts, supplierList), suppliers: supplierList };
    })().then((next) => {
      if (!current || controller.signal.aborted) return;
      setRows(next.rows);
      setSuppliers(next.suppliers);
      setState('ready');
    }).catch(() => {
      if (current && !controller.signal.aborted) setState('failed');
    });
    return () => {
      current = false;
      controller.abort();
    };
  }, [revision, service]);

  const groupById = useMemo(() => new Map(groups.map((group) => [group.id, group])), [groups]);

  const groupsForRow = (row: DefaultVendorAccountRow): readonly EnterpriseAdminUpstreamAccountGroup[] => (
    row.account.groupIds
      .map((id) => groupById.get(id))
      .filter((group): group is EnterpriseAdminUpstreamAccountGroup => group !== undefined)
  );

  const membershipsForRow = (row: DefaultVendorAccountRow): readonly {
    readonly group: EnterpriseAdminUpstreamAccountGroup;
    readonly member: Pick<EnterpriseAdminAccountGroupMember, 'supportedModels'>;
  }[] => {
    // Accounts embed their membership configuration from the owning account
    // list/detail read; never resolve group membership per row.
    const embeddedByGroup = new Map(
      row.account.memberships.map((membership) => [membership.accountGroupId, membership]),
    );
    return groupsForRow(row).flatMap((group) => {
      const embedded = embeddedByGroup.get(group.id);
      return embedded === undefined ? [] : [{ group, member: embedded }];
    });
  };

  const groupOptions = useMemo(() => {
    const referenced = new Map<string, EnterpriseAdminUpstreamAccountGroup>();
    for (const row of rows) {
      for (const id of row.account.groupIds) {
        const group = groupById.get(id);
        if (group !== undefined) referenced.set(group.id, group);
      }
    }
    return [...referenced.values()].sort((left, right) => left.groupName.localeCompare(right.groupName));
  }, [groupById, rows]);

  useEffect(() => {
    if (groupIdFilter !== '' && !groupOptions.some((group) => group.id === groupIdFilter)) {
      setGroupIdFilter('');
    }
  }, [groupIdFilter, groupOptions]);

  const filteredRows = useMemo(
    () => filterDefaultVendorAccountRows(rows, groups, {
      keyword,
      status: statusFilter,
      kind: kindFilter,
      groupId: groupIdFilter,
      modelConfig: groupConfigFilter,
      modalities: modalityFilters,
    }),
    [groupIdFilter, groupConfigFilter, groups, keyword, kindFilter, modalityFilters, rows, statusFilter],
  );

  useEffect(() => {
    setPage(1);
  }, [groupConfigFilter, groupIdFilter, keyword, kindFilter, modalityFilters, statusFilter]);

  useEffect(() => {
    setSelectedKeys((current) => {
      if (current.size === 0) return current;
      const validKeys = new Set(rows.map((row) => row.key));
      const next = new Set([...current].filter((key) => validKeys.has(key)));
      return next.size === current.size ? current : next;
    });
  }, [rows]);

  useEffect(() => {
    setSelectedKeys(new Set());
  }, [groupConfigFilter, groupIdFilter, keyword, kindFilter, modalityFilters, statusFilter]);

  const totalPages = Math.max(1, Math.ceil(filteredRows.length / pageSize));
  const currentPage = Math.min(page, totalPages);
  const pageStartIndex = (currentPage - 1) * pageSize;
  const pagedRows = filteredRows.slice(pageStartIndex, pageStartIndex + pageSize);
  const pageFrom = filteredRows.length === 0 ? 0 : pageStartIndex + 1;
  const pageTo = Math.min(filteredRows.length, pageStartIndex + pagedRows.length);
  const allPageSelected = pagedRows.length > 0 && pagedRows.every((row) => selectedKeys.has(row.key));
  const somePageSelected = pagedRows.some((row) => selectedKeys.has(row.key));
  const selectedRows = rows.filter((row) => selectedKeys.has(row.key));

  useEffect(() => {
    if (selectAllRef.current !== null) {
      selectAllRef.current.indeterminate = somePageSelected && !allPageSelected;
    }
  }, [allPageSelected, somePageSelected]);

  useEffect(() => {
    if (page > totalPages) setPage(totalPages);
  }, [page, totalPages]);
  const resetAccountFilters = (): void => {
    setKeyword('');
    setStatusFilter('all');
    setKindFilter('all');
    setGroupConfigFilter('all');
    setGroupIdFilter('');
    setModalityFilters([]);
  };
  const togglePageSelection = (checked: boolean): void => {
    setSelectedKeys((current) => {
      const next = new Set(current);
      for (const row of pagedRows) {
        if (checked) next.add(row.key);
        else next.delete(row.key);
      }
      return next;
    });
  };
  const toggleRowSelection = (key: string, checked: boolean): void => {
    setSelectedKeys((current) => {
      const next = new Set(current);
      if (checked) next.add(key);
      else next.delete(key);
      return next;
    });
  };
  const toggleModalityFilter = (modality: EnterpriseAdminAccountGroupModality, checked: boolean): void => {
    setModalityFilters((current) => ENTERPRISE_ADMIN_ACCOUNT_GROUP_MODALITIES.filter((entry) => (
      entry === modality ? checked : current.includes(entry)
    )));
  };

  const columns = 8;
  const deleteTargetRow = deleteTargetKey === null
    ? null
    : rows.find((row) => row.key === deleteTargetKey) ?? null;
  const credentialsTargetRow = credentialsTargetKey === null
    ? null
    : rows.find((row) => row.key === credentialsTargetKey) ?? null;
  const costTargetRow = costTargetKey === null
    ? null
    : rows.find((row) => row.key === costTargetKey) ?? null;
  const resourcesTargetRow = resourcesTargetKey === null
    ? null
    : rows.find((row) => row.key === resourcesTargetKey) ?? null;
  const defaultAccountActions = (
    <>
      <button
        className="ea-button"
        type="button"
        disabled={state !== 'ready' || initializing}
        onClick={() => void runInitialization()}
      >
        {initializing ? messages.defaultAccountsInitializing : messages.defaultAccountsInitialize}
      </button>
      <div
        className="ea-split-create"
        ref={createMenuRef}
        onMouseEnter={() => {
          if (state === 'ready') setCreateMenuOpen(true);
        }}
        onMouseLeave={() => setCreateMenuOpen(false)}
      >
        <button
          ref={createTriggerRef}
          className="ea-button is-primary ea-split-create-trigger"
          type="button"
          aria-haspopup="menu"
          aria-expanded={createMenuOpen}
          disabled={state !== 'ready'}
          onClick={() => setCreateMenuOpen(true)}
        >
          + {messages.defaultAccountsCreate}
          <span className="ea-split-create-caret" aria-hidden="true">▾</span>
        </button>
        {createMenuOpen ? (
          <div className="ea-split-create-popover">
            <div className="ea-split-create-menu" role="menu" aria-label={messages.defaultAccountsCreate}>
              <button
                className="ea-split-create-item"
                type="button"
                role="menuitem"
                onClick={() => {
                  setCreateMenuOpen(false);
                  setCreating('official');
                }}
              >
                {messages.defaultAccountsCreateOfficial}
              </button>
              <button
                className="ea-split-create-item"
                type="button"
                role="menuitem"
                onClick={() => {
                  setCreateMenuOpen(false);
                  setCreating('relay');
                }}
              >
                {messages.defaultAccountsCreateRelay}
              </button>
            </div>
          </div>
        ) : null}
      </div>
    </>
  );
  const renderInlineActions = tabActionsHost === undefined || tabActionsHost === null;
  return (
    <section className="ea-panel ea-table-panel">
      {tabActionsHost === undefined || tabActionsHost === null
        ? null
        : createPortal(defaultAccountActions, tabActionsHost)}
      <div className="ea-table-toolbar ea-models-single-row-toolbar ea-default-vendor-toolbar">
        <div
          className="ea-default-vendor-filters"
          role="group"
          aria-label={messages.defaultAccountsFiltersLabel}
        >
          <label className="ea-search-field">
            <input
              value={keyword}
              placeholder={messages.defaultAccountsSearchPlaceholder}
              aria-label={messages.defaultAccountsSearchLabel}
              disabled={state === 'loading'}
              onChange={(event) => setKeyword(event.target.value)}
            />
            {keyword.length > 0 ? (
              <button type="button" aria-label={messages.resetFilters} onClick={() => setKeyword('')}>×</button>
            ) : null}
          </label>
          <label className="ea-select-field ea-default-vendor-filter-select">
            <span>{messages.statusFilterLabel}</span>
            <select
              aria-label={messages.statusFilterLabel}
              value={statusFilter}
              disabled={state === 'loading'}
              onChange={(event) => setStatusFilter(event.target.value as DefaultVendorAccountStatusFilter)}
            >
              <option value="all">{messages.statusFilterAll}</option>
              <option value="active">{messages.statusFilterActive}</option>
              <option value="inactive">{messages.statusFilterInactive}</option>
            </select>
          </label>
          <fieldset className="ea-models-supplier-type-filter" aria-label={messages.defaultAccountsFilterKindLabel}>
            <span className="ea-default-vendor-filter-caption" aria-hidden="true">
              {messages.defaultAccountsFilterKindLabel}
            </span>
            {([
              { value: 'all', label: messages.tabAll },
              { value: 'official', label: messages.supplierOfficial },
              { value: 'relay', label: messages.supplierRelay },
            ] as const).map((option) => (
              <label
                key={option.value}
                className={`ea-models-supplier-type-option${kindFilter === option.value ? ' is-selected' : ''}`}
              >
                <input
                  type="radio"
                  name={kindFilterName}
                  value={option.value}
                  checked={kindFilter === option.value}
                  disabled={state === 'loading'}
                  onChange={() => setKindFilter(option.value)}
                />
                <span>{option.label}</span>
              </label>
            ))}
          </fieldset>
          <label className="ea-select-field ea-default-vendor-filter-select">
            <span>{messages.defaultAccountsFilterConfigLabel}</span>
            <select
              aria-label={messages.defaultAccountsFilterConfigLabel}
              value={groupConfigFilter}
              disabled={state === 'loading'}
              onChange={(event) => setGroupConfigFilter(event.target.value as DefaultVendorAccountModelConfigFilter)}
            >
              <option value="all">{messages.tabAll}</option>
              <option value="configured">{messages.defaultAccountsFilterConfigured}</option>
              <option value="unconfigured">{messages.defaultAccountsFilterUnconfigured}</option>
            </select>
          </label>
          <label className="ea-select-field ea-default-vendor-filter-group">
            <span>{messages.defaultAccountsFilterGroupLabel}</span>
            <select
              aria-label={messages.defaultAccountsFilterGroupLabel}
              value={groupIdFilter}
              disabled={state === 'loading' || groupOptions.length === 0}
              onChange={(event) => setGroupIdFilter(event.target.value)}
            >
              <option value="">{messages.defaultAccountsFilterGroupAll}</option>
              {groupOptions.map((group) => (
                <option key={group.id} value={group.id}>{group.groupName}</option>
              ))}
            </select>
          </label>
          <DefaultVendorModalityFilter
            selected={modalityFilters}
            disabled={state === 'loading'}
            messages={messages}
            onToggle={toggleModalityFilter}
          />
        </div>
        <span className="ea-toolbar-spacer" />
        <button className="ea-button" type="button" disabled={state === 'loading'} onClick={refresh}>{messages.refresh}</button>
        {renderInlineActions ? defaultAccountActions : null}
      </div>
      {state === 'ready' && filteredRows.length > 0 ? (
        <BulkActionBar
          selectedCount={selectedRows.length}
          busy={bulkBusy}
          messages={messages}
          onEnableAll={() => void runBulkStatusUpdate(filteredRows, 'active')}
          onDisableAll={() => void runBulkStatusUpdate(filteredRows, 'inactive')}
          onEnable={() => void runBulkStatusUpdate(selectedRows, 'active')}
          onDisable={() => void runBulkStatusUpdate(selectedRows, 'inactive')}
          onDelete={() => setBulkDeleteOpen(true)}
        />
      ) : null}
      <div className="ea-table-scroll">
        <table className="ea-table ea-models-default-vendor-table">
          <thead>
            <tr>
              <th className="ea-check-cell">
                <input
                  ref={selectAllRef}
                  type="checkbox"
                  aria-label={messages.selectAllRows}
                  checked={allPageSelected}
                  disabled={pagedRows.length === 0 || bulkBusy}
                  onChange={(event) => togglePageSelection(event.currentTarget.checked)}
                />
              </th>
              <th>{messages.vendor}</th>
              <th>{messages.defaultAccountsAccountLabel}</th>
              <th>{messages.defaultAccountsGroupLabel}</th>
              <th>{messages.defaultAccountsBaseUrlLabel}</th>
              <th>{messages.supportedModelsLabel}</th>
              <th>{messages.status}</th>
              <th className="ea-action-cell">{messages.actions}</th>
            </tr>
          </thead>
          <tbody>
            {state === 'loading' ? (
              <tr><td colSpan={columns}><TableState title={messages.defaultAccountsLoading} loading /></td></tr>
            ) : state === 'failed' ? (
              <tr><td colSpan={columns}><TableState alert title={messages.defaultAccountsLoadFailed} action={<button className="ea-button" type="button" onClick={refresh}>{messages.retry}</button>} /></td></tr>
            ) : filteredRows.length === 0 ? (
              <tr>
                <td colSpan={columns}>
                  <TableState
                    title={rows.length === 0 ? messages.defaultAccountsEmpty : messages.defaultAccountsFilterNoResults}
                    description={rows.length === 0 ? messages.defaultAccountsEmptyHint : messages.defaultAccountsFilterNoResultsHint}
                    action={rows.length === 0 ? undefined : (
                      <button className="ea-button" type="button" onClick={resetAccountFilters}>
                        {messages.defaultAccountsFilterReset}
                      </button>
                    )}
                  />
                </td>
              </tr>
            ) : pagedRows.map((row) => {
              const rowGroups = groupsForRow(row);
              const rowMemberships = membershipsForRow(row);
              const baseUrl = row.account.defaultBaseUrl ?? row.supplier?.defaultBaseUrl ?? '';
              return (
                <tr key={row.key}>
                  <td className="ea-check-cell">
                    <input
                      type="checkbox"
                      aria-label={interpolateSupportedModels(messages.selectRow, { name: row.account.accountName })}
                      checked={selectedKeys.has(row.key)}
                      disabled={bulkBusy}
                      onChange={(event) => toggleRowSelection(row.key, event.currentTarget.checked)}
                    />
                  </td>
                  <td>
                    <strong title={row.vendorLabel}>{row.vendorLabel}</strong>
                    {row.kind === 'relay' ? (
                      <>
                        <br />
                        <small>{row.vendor}</small>
                      </>
                    ) : null}
                  </td>
                  <td>
                    <strong title={row.account.accountName}>{row.account.accountName}</strong>
                    <br />
                    <small>{row.account.accountCode}</small>
                  </td>
                  <td>
                    <DefaultVendorGroupsCell groups={rowGroups} messages={messages} />
                  </td>
                  <td className="ea-default-vendor-base-url-cell">
                    {baseUrl === ''
                      ? <small>{messages.notProvided}</small>
                      : <span className="ea-default-vendor-base-url" title={baseUrl}>{baseUrl}</span>}
                  </td>
                  <td>
                    <DefaultVendorModelsCell memberships={rowMemberships} messages={messages} />
                  </td>
                  <td className="ea-default-vendor-status-cell">
                    <span className={`ea-status-badge is-${row.account.status === 'active' ? 'active' : 'inactive'}`}>
                      <i />{row.account.status === 'active' ? messages.statusActive : messages.statusInactive}
                    </span>
                  </td>
                  <td>
                    <DefaultVendorAccountActions
                      row={row}
                      busy={busyRowKeys.has(row.key)}
                      messages={messages}
                      onToggleStatus={() => toggleRowStatus(row)}
                      onEdit={() => setEditorKey(row.key)}
                      onRecharge={() => setCommerceTarget({ kind: 'recharge', rowKey: row.key })}
                      onCoupon={() => setCommerceTarget({ kind: 'coupon', rowKey: row.key })}
                      onSubscription={() => setCommerceTarget({ kind: 'subscription', rowKey: row.key })}
                      onVerify={() => verifyRow(row)}
                      onCredentials={() => setCredentialsTargetKey(row.key)}
                      onResources={() => setResourcesTargetKey(row.key)}
                      onCost={() => setCostTargetKey(row.key)}
                      onDelete={() => setDeleteTargetKey(row.key)}
                    />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {state === 'ready' && filteredRows.length > 0 ? (
        <DefaultVendorAccountsPagination
          page={currentPage}
          pageSize={pageSize}
          totalPages={totalPages}
          total={filteredRows.length}
          from={pageFrom}
          to={pageTo}
          locale={locale}
          messages={messages}
          onPage={setPage}
          onPageSize={(size) => {
            setPageSize(size);
            setPage(1);
          }}
        />
      ) : null}
      {bulkDeleteOpen && selectedRows.length > 0 ? (
        <BulkDeleteConfirmDialog
          count={selectedRows.length}
          busy={bulkBusy}
          messages={messages}
          onClose={() => { if (!bulkBusy) setBulkDeleteOpen(false); }}
          onConfirm={() => void runBulkDelete(selectedRows)}
        />
      ) : null}
      {deleteTargetRow !== null ? (
        <ConfirmDefaultVendorAccountDelete
          row={deleteTargetRow}
          busy={deleteBusy}
          messages={messages}
          onClose={() => { if (!deleteBusy) setDeleteTargetKey(null); }}
          onConfirm={() => void confirmDeleteRow(deleteTargetRow)}
        />
      ) : null}
      {credentialsTargetRow !== null ? (
        <DefaultVendorAccountCredentialsDialog
          key={`credentials:${credentialsTargetRow.key}`}
          row={credentialsTargetRow}
          service={service}
          messages={messages}
          onClose={() => setCredentialsTargetKey(null)}
        />
      ) : null}
      {costTargetRow !== null ? (
        <DefaultVendorAccountCostDialog
          key={`cost:${costTargetRow.key}`}
          row={costTargetRow}
          service={service}
          messages={messages}
          onClose={() => setCostTargetKey(null)}
          onSaved={() => {
            setCostTargetKey(null);
            showSuccessToast(messages.costMultiplierUpdatedSuccess);
            refresh();
          }}
        />
      ) : null}
      {resourcesTargetRow !== null ? (
        <DefaultVendorAccountResourcesDialog
          key={`resources:${resourcesTargetRow.key}`}
          row={resourcesTargetRow}
          service={service}
          messages={messages}
          onClose={() => setResourcesTargetKey(null)}
          onSaved={() => {
            setResourcesTargetKey(null);
            showSuccessToast(messages.defaultAccountsResourcesSavedSuccess);
            refresh();
          }}
        />
      ) : null}
      {editorKey !== null ? (
        <DefaultVendorAccountDialog
          key={editorKey}
          service={service}
          rows={rows}
          groups={groups}
          initialKey={editorKey}
          messages={messages}
          onClose={() => setEditorKey(null)}
          onSaved={() => {
            setEditorKey(null);
            refresh();
            onSaved('updated');
          }}
        />
      ) : null}
      {commerceTarget !== null ? (() => {
        const targetRow = rows.find((row) => row.key === commerceTarget.rowKey);
        const targetSupplier = targetRow?.supplier;
        if (targetRow === undefined || targetSupplier === undefined) return null;
        const accountLabel = `${targetRow.account.accountName} (${targetRow.account.accountCode})`;
        const close = () => setCommerceTarget(null);
        if (commerceTarget.kind === 'recharge') {
          return (
            <RelayRechargeDialog
              key={`${commerceTarget.kind}:${commerceTarget.rowKey}`}
              service={service}
              supplier={targetSupplier}
              accountLabel={accountLabel}
              messages={messages}
              onClose={close}
              onCompleted={refresh}
            />
          );
        }
        if (commerceTarget.kind === 'coupon') {
          return (
            <RelayCouponRedeemDialog
              key={`${commerceTarget.kind}:${commerceTarget.rowKey}`}
              service={service}
              supplier={targetSupplier}
              accountLabel={accountLabel}
              messages={messages}
              onClose={close}
              onCompleted={refresh}
            />
          );
        }
        return (
          <RelaySubscriptionDialog
            key={`${commerceTarget.kind}:${commerceTarget.rowKey}`}
            service={service}
            supplier={targetSupplier}
            accountLabel={accountLabel}
            messages={messages}
            onClose={close}
            onCompleted={refresh}
          />
        );
      })() : null}
      {creating === 'official' ? (
        <CreateDefaultVendorAccountDialog
          service={service}
          modelsService={modelsService}
          rows={rows}
          suppliers={suppliers}
          groups={groups}
          {...(organizationId === undefined ? {} : { organizationId })}
          messages={messages}
          onSupplierCreated={registerCreatedSupplier}
          onOpenExistingRow={(rowKey) => {
            setCreating(null);
            setEditorKey(rowKey);
          }}
          onClose={() => setCreating(null)}
          onSaved={() => {
            setCreating(null);
            refresh();
            onSaved('created');
          }}
        />
      ) : null}
      {creating === 'relay' ? (
        <CreateRelayAccountDialog
          service={service}
          modelsService={modelsService}
          suppliers={suppliers}
          groups={groups}
          {...(organizationId === undefined ? {} : { organizationId })}
          messages={messages}
          onSupplierCreated={registerCreatedSupplier}
          onClose={() => setCreating(null)}
          onSaved={() => {
            setCreating(null);
            refresh();
            onSaved('relayCreated');
          }}
        />
      ) : null}
    </section>
  );
}

function DefaultVendorAccountDialog({
  service,
  rows,
  groups,
  initialKey,
  messages,
  onClose,
  onSaved,
}: {
  readonly service: EnterpriseAdminModelGroupsService;
  readonly rows: readonly DefaultVendorAccountRow[];
  readonly groups: readonly EnterpriseAdminUpstreamAccountGroup[];
  readonly initialKey: string;
  readonly messages: ModelsPageMessages;
  readonly onClose: () => void;
  readonly onSaved: () => void;
}) {
  const titleId = useId();
  const supplierPickerTitleId = useId();
  const [supplierPickerOpen, setSupplierPickerOpen] = useState(false);
  const [row, setRow] = useState<DefaultVendorAccountRow | null>(
    () => rows.find((entry) => entry.key === initialKey) ?? null,
  );
  const [selectedGroupIds, setSelectedGroupIds] = useState<readonly string[]>(() => {
    const initialRow = rows.find((entry) => entry.key === initialKey);
    return initialRow === undefined
      ? []
      : initialSelectedGroupIdsForRow(initialRow, groups);
  });
  const [baseUrl, setBaseUrl] = useState(() => row?.account.defaultBaseUrl ?? '');
  const [supportedByGroup, setSupportedByGroup] = useState<Readonly<Record<string, readonly EnterpriseAdminSupplierModelEntry[]>>>({});
  const [membershipByGroup, setMembershipByGroup] = useState<Readonly<Record<string, EnterpriseAdminAccountMembership>>>({});
  const [membershipsLoading, setMembershipsLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const candidateGroups = useMemo(
    () => (row === null
      ? []
      : row.kind === 'relay'
        ? relayOnePointZeroGroups(groups, row.relayBrand ?? '')
        : vendorOnePointZeroGroups(groups, row.vendor)),
    [groups, row],
  );
  const supplierItems = useMemo<readonly SupplierPickerItem[]>(
    () => rows.flatMap((entry) => (entry.supplier === undefined
      ? []
      : [{ supplier: entry.supplier, vendor: entry.vendorLabel }])),
    [rows],
  );
  const selectedGroups = useMemo(
    () => groups.filter((group) => selectedGroupIds.includes(group.id)),
    [groups, selectedGroupIds],
  );
  const groupOptions = useMemo(() => {
    const selectedOnly = selectedGroups.filter((group) => !candidateGroups.some((candidate) => candidate.id === group.id));
    return [...candidateGroups, ...selectedOnly];
  }, [candidateGroups, selectedGroups]);

  useEffect(() => {
    if (row === null) {
      setMembershipByGroup({});
      setSupportedByGroup({});
      setMembershipsLoading(false);
      return;
    }
    const embeddedByGroup = new Map(
      row.account.memberships.map((membership) => [membership.accountGroupId, membership]),
    );
    const initialMembership: Record<string, EnterpriseAdminAccountMembership> = {};
    const initialSupported: Record<string, readonly EnterpriseAdminSupplierModelEntry[]> = {};
    for (const groupId of row.account.groupIds) {
      const embedded = embeddedByGroup.get(groupId);
      if (embedded === undefined) continue;
      initialMembership[groupId] = embedded;
      initialSupported[groupId] = embedded.supportedModels;
    }
    setMembershipByGroup(initialMembership);
    setSupportedByGroup(initialSupported);
    setMembershipsLoading(false);
  }, [row]);

  const changeRow = (nextKey: string): void => {
    const nextRow = rows.find((entry) => entry.key === nextKey) ?? null;
    setRow(nextRow);
    setSelectedGroupIds(nextRow === null ? [] : initialSelectedGroupIdsForRow(nextRow, groups));
    setBaseUrl(nextRow?.account.defaultBaseUrl ?? '');
    setMembershipByGroup({});
    setSupportedByGroup({});
    setError(null);
  };

  const toggleGroup = (groupId: string, checked: boolean): void => {
    setSelectedGroupIds((current) => (checked
      ? (current.includes(groupId) ? current : [...current, groupId])
      : current.filter((id) => id !== groupId)));
    setError(null);
  };

  const submit = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();
    if (busy || membershipsLoading) return;
    setError(null);
    if (row === null) {
      setError(messages.defaultAccountsAccountMissing);
      return;
    }
    if (selectedGroupIds.length === 0) {
      setError(messages.defaultAccountsGroupRequired);
      return;
    }
    setBusy(true);
    try {
      const trimmedBaseUrl = baseUrl.trim();
      const sameGroupSet = selectedGroupIds.length === row.account.groupIds.length
        && selectedGroupIds.every((groupId) => row.account.groupIds.includes(groupId));
      const modelsChanged = row.kind === 'official' && selectedGroupIds.some((groupId) => (
        JSON.stringify(normalizeSupportedEntries(supportedByGroup[groupId] ?? membershipByGroup[groupId]?.supportedModels ?? []))
        !== JSON.stringify(normalizeSupportedEntries(membershipByGroup[groupId]?.supportedModels ?? []))
      ));
      await service.updateAccount(row.account.id, row.account.version, {
        defaultBaseUrl: trimmedBaseUrl.length > 0 ? trimmedBaseUrl : null,
        ...(!sameGroupSet || modelsChanged ? {
          memberships: selectedGroupIds.map((groupId) => {
            const existing = membershipByGroup[groupId];
            return {
              groupId,
              enabled: existing?.enabled ?? true,
              priority: existing?.priority ?? 100,
              routingWeight: existing?.routingWeight ?? 100,
              supportedModels: row.kind === 'official'
                ? normalizeSupportedEntries(
                  supportedByGroup[groupId] ?? existing?.supportedModels ?? [],
                )
                : [],
            };
          }),
        } : {}),
      });
      onSaved();
    } catch (reason) {
      setError(reason instanceof Error && reason.message.trim() !== ''
        ? reason.message
        : messages.operationFailed);
    } finally {
      setBusy(false);
    }
  };

  return (
    <EnterpriseAdminModal
      role="dialog"
      labelledBy={titleId}
      className="ea-default-vendor-edit-modal"
      overlayClassName="ea-default-vendor-edit-overlay"
      busy={busy}
      onClose={onClose}
    >
      <header className="ea-drawer-header">
        <div>
          <h2 id={titleId}>{messages.defaultAccountsEditTitle}</h2>
        </div>
        <button className="ea-icon-button" type="button" aria-label={messages.close} disabled={busy} onClick={onClose}>×</button>
      </header>
      <form className="ea-drawer-form" onSubmit={(event) => void submit(event)}>
        <div className="ea-drawer-body">
          <p className="ea-drawer-hint">{messages.defaultAccountsDescription}</p>
          {error !== null ? <div className="ea-message is-error" role="alert">{error}</div> : null}
          <SupplierPickerField
            label={messages.defaultAccountsVendorLabel}
            placeholder={messages.supplierPickerPlaceholder}
            supplier={row?.supplier}
            vendor={row?.vendorLabel}
            disabled={busy || rows.length === 0}
            onOpen={() => setSupplierPickerOpen(true)}
          />
          {row === null ? (
            <div className="ea-message is-error" role="alert">{messages.defaultAccountsAccountMissing}</div>
          ) : (
            <>
              <div className="ea-detail-list">
                <div>
                  <span>{messages.defaultAccountsAccountLabel}</span>
                  <strong>{row.account.accountName} ({row.account.accountCode})</strong>
                </div>
              </div>
              <div className="ea-form-field">
                <AccountGroupMultiSelect
                  options={groupOptions}
                  selectedIds={selectedGroupIds}
                  busy={busy || membershipsLoading}
                  messages={messages}
                  label={messages.defaultAccountsGroupLabel}
                  placeholder={messages.defaultAccountsGroupPlaceholder}
                  emptyText={messages.defaultAccountsNoGroupHint}
                  onToggle={toggleGroup}
                />
                {groupOptions.length === 0 ? <small>{messages.defaultAccountsNoGroupHint}</small> : null}
              </div>
              <label className="ea-form-field">
                <span>{messages.defaultAccountsBaseUrlLabel}</span>
                <input value={baseUrl} disabled={busy} placeholder={messages.defaultAccountsBaseUrlPlaceholder} onChange={(event) => setBaseUrl(event.target.value)} />
              </label>
              <div className="ea-form-field">
                <span>{messages.defaultAccountsModelsLabel}</span>
                {membershipsLoading ? <small>{messages.loading}</small> : selectedGroupIds.length === 0
                  ? <small>{messages.defaultAccountsGroupRequired}</small>
                  : selectedGroups.map((group) => (
                    <div className="ea-default-vendor-group-models" key={group.id}>
                      <strong>{group.groupName} · {defaultVendorGroupTypeLabel(group.groupType, messages)}</strong>
                      {row.kind === 'relay' ? (
                        <small>{messages.memberSupportedModelsInherited}</small>
                      ) : (
                        <SupportedModelsEditor
                          service={service}
                          messages={messages}
                          entries={supportedByGroup[group.id] ?? membershipByGroup[group.id]?.supportedModels ?? []}
                          vendor={row.vendorCode ?? row.vendor}
                          busy={busy}
                          discoverContext={{
                            supplierId: row.account.supplierId,
                            accountId: row.account.id,
                            authMethodCode: row.account.authMethodCode,
                            baseUrl: baseUrl.trim().length > 0 ? baseUrl : (row.supplier?.defaultBaseUrl ?? ''),
                          }}
                          onChange={(next) => setSupportedByGroup((previous) => ({ ...previous, [group.id]: next }))}
                        />
                      )}
                    </div>
                  ))}
                <small>{messages.defaultAccountsModelsHint}</small>
              </div>
            </>
          )}
        </div>
        <footer className="ea-drawer-footer">
          <button className="ea-button" type="button" disabled={busy} onClick={onClose}>{messages.cancel}</button>
          <button className="ea-button is-primary" type="submit" disabled={busy || membershipsLoading || row === null}>{busy ? messages.saving : messages.save}</button>
        </footer>
      </form>
      {supplierPickerOpen ? (
        <SupplierPickerDialog
          titleId={supplierPickerTitleId}
          title={messages.supplierPickerTitle}
          items={supplierItems}
          selectedSupplierId={row?.supplier?.id ?? ''}
          messages={messages}
          onSelect={(supplierId) => {
            const next = rows.find((entry) => entry.supplier?.id === supplierId);
            if (next !== undefined) changeRow(next.key);
            setSupplierPickerOpen(false);
          }}
          onClose={() => setSupplierPickerOpen(false)}
        />
      ) : null}
    </EnterpriseAdminModal>
  );
}

interface DefaultVendorCreateDraft {
  readonly vendor: string;
  readonly accountName: string;
  readonly authMethodCode: string;
  readonly baseUrl: string;
}

const EMPTY_CREATE_DRAFT: DefaultVendorCreateDraft = {
  vendor: '',
  accountName: '',
  authMethodCode: '',
  baseUrl: '',
};

function defaultCreateDraft(
  candidate: DefaultVendorCreateCandidate,
): DefaultVendorCreateDraft {
  const { vendor, supplier } = candidate;
  return {
    vendor,
    accountName: supplier.displayName.trim().length > 0 ? supplier.displayName : supplier.supplierName,
    authMethodCode: 'api_key',
    baseUrl: supplier.defaultBaseUrl ?? enterpriseAdminVendorDefaultBaseUrl(vendor, supplier.regionCode) ?? '',
  };
}

function draftFromCandidate(candidate: DefaultVendorCreateCandidate | undefined): DefaultVendorCreateDraft {
  return candidate === undefined ? EMPTY_CREATE_DRAFT : defaultCreateDraft(candidate);
}

/** Default selection for a new default account: the vendor's preferred 1.0x group (LLM first). */
function initialSelectedGroupIds(
  vendor: string,
  groups: readonly EnterpriseAdminUpstreamAccountGroup[],
): readonly string[] {
  const first = vendorOnePointZeroGroups(groups, vendor)[0];
  return first === undefined ? [] : [first.id];
}

function initialSelectedGroupIdsForRow(
  row: DefaultVendorAccountRow,
  groups: readonly EnterpriseAdminUpstreamAccountGroup[],
): readonly string[] {
  if (row.account.groupIds.length > 0) return [...row.account.groupIds];
  if (row.kind === 'relay') {
    return relayOnePointZeroGroups(groups, row.relayBrand ?? '').map((group) => group.id);
  }
  return initialSelectedGroupIds(row.vendor, groups);
}

function defaultVendorGroupTypeLabel(
  type: EnterpriseAdminAccountGroupType,
  messages: ModelsPageMessages,
): string {
  const labels: Readonly<Record<EnterpriseAdminAccountGroupType, string>> = {
    mixed: messages.groupTypeMixed,
    llm: messages.groupTypeLlm,
    image: messages.groupTypeImage,
    video: messages.groupTypeVideo,
    audio: messages.groupTypeAudio,
    music: messages.groupTypeMusic,
    other: messages.groupTypeOther,
  };
  return labels[type];
}

const FALLBACK_AUTH_METHODS: readonly EnterpriseAdminSupplierAuthMethod[] = [
  { id: 'fallback-api-key', code: 'api_key', name: 'API Key', type: 'api_key', status: 1 },
];

interface SupplierPickerItem {
  readonly supplier: EnterpriseAdminUpstreamSupplier;
  readonly vendor?: string;
  readonly existing?: boolean;
}

interface SupplierPickerCreateContext {
  readonly service: EnterpriseAdminModelGroupsService;
  readonly modelsService: EnterpriseAdminModelsService;
  readonly supplierType: EnterpriseAdminUpstreamSupplier['supplierType'];
  readonly label: string;
  readonly onCreated: (supplier: EnterpriseAdminUpstreamSupplier) => void;
}

function supplierDisplayName(supplier: EnterpriseAdminUpstreamSupplier): string {
  return supplier.displayName.trim().length > 0 ? supplier.displayName : supplier.supplierName;
}

function SupplierPickerField({
  label,
  placeholder,
  supplier,
  vendor,
  disabled,
  className,
  hint,
  onOpen,
}: {
  readonly label: string;
  readonly placeholder: string;
  readonly supplier: EnterpriseAdminUpstreamSupplier | undefined;
  readonly vendor?: string | undefined;
  readonly disabled: boolean;
  readonly className?: string | undefined;
  readonly hint?: string | undefined;
  readonly onOpen: () => void;
}) {
  const labelId = useId();
  return (
    <div className={`ea-form-field${className === undefined ? '' : ` ${className}`}`}>
      <span id={labelId}>{label} <em aria-hidden="true">*</em></span>
      <button
        className="ea-picker-trigger"
        type="button"
        aria-haspopup="dialog"
        aria-labelledby={labelId}
        disabled={disabled}
        onClick={onOpen}
      >
        {supplier === undefined ? (
          <span className="is-placeholder">{placeholder}</span>
        ) : (
          <span className="ea-picker-trigger-value">
            <strong>{supplierDisplayName(supplier)}</strong>
            <small>
              {supplier.supplierCode}
              {vendor !== undefined && vendor.length > 0 ? ` · ${vendor}` : ''}
            </small>
          </span>
        )}
        <span className="ea-picker-trigger-caret" aria-hidden="true">▾</span>
      </button>
      {hint === undefined ? null : <small>{hint}</small>}
    </div>
  );
}

function SupplierPickerDialog({
  titleId,
  title,
  items,
  selectedSupplierId,
  messages,
  create,
  onSelect,
  onClose,
}: {
  readonly titleId: string;
  readonly title: string;
  readonly items: readonly SupplierPickerItem[];
  readonly selectedSupplierId: string;
  readonly messages: ModelsPageMessages;
  readonly create?: SupplierPickerCreateContext | undefined;
  readonly onSelect: (supplierId: string) => void;
  readonly onClose: () => void;
}) {
  const searchId = useId();
  const searchRef = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState('');
  const [localSelected, setLocalSelected] = useState(selectedSupplierId);
  const [creatingSupplier, setCreatingSupplier] = useState(false);
  const normalizedQuery = query.trim().toLowerCase();
  const visibleItems = items.filter(({ supplier, vendor }) => (
    normalizedQuery.length === 0
    || [supplier.displayName, supplier.supplierName, supplier.supplierCode, supplier.defaultVendorCode ?? '', vendor ?? '']
      .some((value) => value.toLowerCase().includes(normalizedQuery))
  ));
  return (
    <>
      <EnterpriseAdminModal
        role="dialog"
        labelledBy={titleId}
        className="ea-supplier-picker-modal"
        overlayClassName="ea-supplier-picker-overlay"
        initialFocusRef={searchRef}
        onClose={onClose}
      >
      <header className="ea-default-vendor-create-header">
        <h2 id={titleId}>{title}</h2>
        <button className="ea-icon-button" type="button" aria-label={messages.close} onClick={onClose}>×</button>
      </header>
      <div className="ea-supplier-picker-body">
        <input
          ref={searchRef}
          id={searchId}
          type="search"
          className="ea-supplier-picker-search"
          value={query}
          aria-label={messages.supplierPickerSearchPlaceholder}
          placeholder={messages.supplierPickerSearchPlaceholder}
          onChange={(event) => setQuery(event.target.value)}
        />
        {visibleItems.length === 0 ? (
          <div className="ea-group-access-empty" role="status">
            {items.length === 0 ? messages.supplierPickerEmpty : messages.supplierPickerNoMatches}
          </div>
        ) : (
          <ul className="ea-supplier-picker-list">
            {visibleItems.map(({ supplier, vendor, existing }) => (
              <li key={supplier.id}>
                <label className={`ea-supplier-picker-option${localSelected === supplier.id ? ' is-selected' : ''}`}>
                  <input
                    type="radio"
                    name={`supplier-picker-${titleId}`}
                    checked={localSelected === supplier.id}
                    onChange={() => setLocalSelected(supplier.id)}
                  />
                  <span>
                    <strong>
                      {supplierDisplayName(supplier)}
                      <small>({supplier.supplierCode})</small>
                      {existing === true ? (
                        <span className="ea-supplier-picker-badge">{messages.supplierPickerExistingDefault}</span>
                      ) : null}
                    </strong>
                    <small>
                      {vendor !== undefined && vendor.length > 0 ? `${vendor} · ` : ''}
                      {supplier.defaultBaseUrl ?? messages.notProvided}
                    </small>
                  </span>
                </label>
              </li>
            ))}
          </ul>
        )}
      </div>
      <footer className="ea-default-vendor-create-footer">
        {create === undefined ? null : (
          <button
            className="ea-button ea-supplier-picker-create"
            type="button"
            onClick={() => setCreatingSupplier(true)}
          >
            + {create.label}
          </button>
        )}
        <button className="ea-button" type="button" onClick={onClose}>{messages.cancel}</button>
        <button
          className="ea-button is-primary"
          type="button"
          disabled={localSelected === ''}
          onClick={() => onSelect(localSelected)}
        >
          {messages.supplierPickerConfirm}
        </button>
      </footer>
      </EnterpriseAdminModal>
      {creatingSupplier && create !== undefined ? (
        <SupplierDialog
          key={`picker-create-${create.supplierType}`}
          service={create.service}
          modelsService={create.modelsService}
          request={{ mode: 'create', supplierType: create.supplierType }}
          messages={messages}
          onClose={() => setCreatingSupplier(false)}
          onSaved={(_notice, createdSupplier) => {
            setCreatingSupplier(false);
            setLocalSelected(createdSupplier.id);
            create.onCreated(createdSupplier);
          }}
        />
      ) : null}
    </>
  );
}

function CreateRelayAccountDialog({
  service,
  modelsService,
  suppliers,
  groups,
  organizationId,
  messages,
  onSupplierCreated,
  onClose,
  onSaved,
}: {
  readonly service: EnterpriseAdminModelGroupsService;
  readonly modelsService: EnterpriseAdminModelsService;
  readonly suppliers: readonly EnterpriseAdminUpstreamSupplier[];
  readonly groups: readonly EnterpriseAdminUpstreamAccountGroup[];
  readonly organizationId?: string;
  readonly messages: ModelsPageMessages;
  readonly onSupplierCreated: (supplier: EnterpriseAdminUpstreamSupplier) => void;
  readonly onClose: () => void;
  readonly onSaved: () => void;
}) {
  const titleId = useId();
  const supplierPickerTitleId = useId();
  const accountNameRef = useRef<HTMLInputElement>(null);
  const [selectedSupplierId, setSelectedSupplierId] = useState('');
  const [pickerOpen, setPickerOpen] = useState(false);
  const [accountName, setAccountName] = useState('');
  const [authMethods, setAuthMethods] = useState<readonly EnterpriseAdminSupplierAuthMethod[]>([]);
  const [authMethodCode, setAuthMethodCode] = useState('');
  const [apiKey, setApiKey] = useState('');
  const [selectedGroupIds, setSelectedGroupIds] = useState<readonly string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const relaySuppliers = useMemo(
    () => suppliers.filter((supplier) => supplier.supplierType === 'relay'),
    [suppliers],
  );
  const selectedSupplier = relaySuppliers.find((supplier) => supplier.id === selectedSupplierId);
  const selectedAuthMethod = authMethods.find((method) => method.code === authMethodCode);
  const apiKeyApplicable = selectedAuthMethod === undefined || selectedAuthMethod.type === 'api_key';

  useEffect(() => {
    if (selectedSupplier === undefined) {
      setAuthMethods([]);
      setAuthMethodCode('');
      return undefined;
    }
    let cancelled = false;
    void service.listSupplierAuthMethods(selectedSupplier.id).then((items) => {
      if (cancelled) return;
      const effective = items.length > 0 ? items : FALLBACK_AUTH_METHODS;
      setAuthMethods(effective);
      setAuthMethodCode((current) => (
        effective.some((method) => method.code === current)
          ? current
          : effective.find((method) => method.type === 'api_key')?.code ?? effective[0]?.code ?? ''
      ));
    }).catch(() => {
      if (cancelled) return;
      setAuthMethods(FALLBACK_AUTH_METHODS);
      setAuthMethodCode((current) => (current.length > 0 ? current : 'api_key'));
    });
    return () => { cancelled = true; };
  }, [selectedSupplier, service]);

  const selectSupplier = (supplierId: string): void => {
    const next = relaySuppliers.find((supplier) => supplier.id === supplierId);
    if (next === undefined) return;
    const previousName = selectedSupplier === undefined ? '' : supplierDisplayName(selectedSupplier);
    setAccountName((current) => (
      current.trim().length === 0 || current === previousName ? supplierDisplayName(next) : current
    ));
    setSelectedSupplierId(next.id);
    setPickerOpen(false);
    setAuthMethods([]);
    setAuthMethodCode('');
    setApiKey('');
    setError(null);
  };

  const toggleGroup = (groupId: string, checked: boolean): void => {
    setSelectedGroupIds((current) => (checked
      ? (current.includes(groupId) ? current : [...current, groupId])
      : current.filter((id) => id !== groupId)));
    setError(null);
  };

  const submit = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();
    if (busy) return;
    setError(null);
    if (selectedSupplier === undefined) {
      setError(relaySuppliers.length === 0 ? messages.relayNoSupplierCandidate : messages.supplierPickerRequired);
      return;
    }
    if (accountName.trim().length === 0) {
      setError(messages.accountNameRequired);
      accountNameRef.current?.focus();
      return;
    }
    if (authMethodCode.trim().length === 0) {
      setError(messages.accountAuthRequired);
      return;
    }
    if (apiKeyApplicable && apiKey.trim().length === 0) {
      setError(messages.apiKeyRequired);
      return;
    }
    const selectedGroups = groups.filter((group) => selectedGroupIds.includes(group.id));
    if (selectedGroups.length === 0) {
      setError(messages.defaultAccountsGroupRequired);
      return;
    }
    setBusy(true);
    try {
      await service.createAccount({
        accountName: accountName.trim(),
        supplierId: selectedSupplier.id,
        authMethodCode,
        contractCostMultiplier: '1',
        billingEnabled: !isOrganizationScopedAccountOrganization(organizationId),
        ...(organizationId !== undefined && organizationId.trim() !== '' ? { organizationId: organizationId.trim() } : {}),
        ...(apiKeyApplicable && apiKey.trim().length > 0 ? { apiKey: apiKey.trim() } : {}),
        memberships: selectedGroups.map((group) => ({
          groupId: group.id,
          enabled: true,
          priority: 100,
          routingWeight: 100,
          supportedModels: [],
        })),
      });
      onSaved();
    } catch (reason) {
      setError(reason instanceof Error && reason.message.trim() !== ''
        ? reason.message
        : messages.operationFailed);
    } finally {
      setBusy(false);
    }
  };

  return (
    <EnterpriseAdminModal
      role="dialog"
      labelledBy={titleId}
      className="ea-default-vendor-create-modal ea-relay-account-modal"
      overlayClassName="ea-default-vendor-create-overlay"
      busy={busy}
      initialFocusRef={accountNameRef}
      onClose={onClose}
    >
      <header className="ea-default-vendor-create-header">
        <h2 id={titleId}>{messages.defaultAccountsCreateRelay}</h2>
        <button className="ea-icon-button" type="button" aria-label={messages.close} disabled={busy} onClick={onClose}>×</button>
      </header>
      <form className="ea-default-vendor-create-form" onSubmit={(event) => void submit(event)}>
        <div className="ea-default-vendor-create-body">
          <p className="ea-default-vendor-create-hint">{messages.relayCreateHint}</p>
          {error !== null ? <div className="ea-message is-error" role="alert">{error}</div> : null}
          <SupplierPickerField
            label={messages.supplierPickerLabel}
            placeholder={messages.supplierPickerPlaceholder}
            supplier={selectedSupplier}
            disabled={busy}
            hint={relaySuppliers.length === 0 ? messages.relayNoSupplierCandidate : undefined}
            onOpen={() => setPickerOpen(true)}
          />
          {selectedSupplier === undefined ? null : (
            <div className="ea-default-vendor-create-grid">
              <label className="ea-form-field">
                <span>{messages.accountNameLabel} <em aria-hidden="true">*</em></span>
                <input ref={accountNameRef} value={accountName} disabled={busy} maxLength={128} onChange={(event) => setAccountName(event.target.value)} />
              </label>
              <label className="ea-form-field">
                <span>{messages.accountAuthMethodLabel} <em aria-hidden="true">*</em></span>
                <select
                  value={authMethodCode}
                  disabled={busy || authMethods.length === 0}
                  onChange={(event) => {
                    setAuthMethodCode(event.target.value);
                    setError(null);
                  }}
                >
                  {authMethods.some((method) => method.code === authMethodCode) || authMethodCode.length === 0 ? null : (
                    <option value={authMethodCode}>{authMethodCode}</option>
                  )}
                  {authMethods.map((method) => <option key={method.id} value={method.code}>{method.name}</option>)}
                </select>
              </label>
              {apiKeyApplicable ? (
                <label className="ea-form-field">
                  <span>{messages.apiKeyLabel} <em aria-hidden="true">*</em></span>
                  <input type="password" autoComplete="new-password" value={apiKey} disabled={busy} placeholder={messages.apiKeyPlaceholder} onChange={(event) => setApiKey(event.target.value)} />
                </label>
              ) : null}
              <div className="ea-form-field ea-default-vendor-create-wide">
                <AccountGroupMultiSelect
                  options={groups}
                  selectedIds={selectedGroupIds}
                  busy={busy}
                  messages={messages}
                  label={messages.relayGroupLabel}
                  placeholder={messages.relayGroupPlaceholder}
                  emptyText={messages.groupsEmpty}
                  onToggle={toggleGroup}
                />
                <small>{messages.relayModelsHint}</small>
              </div>
            </div>
          )}
        </div>
        <footer className="ea-default-vendor-create-footer">
          <button className="ea-button" type="button" disabled={busy} onClick={onClose}>{messages.cancel}</button>
          <button className="ea-button is-primary" type="submit" disabled={busy || selectedSupplier === undefined}>{busy ? messages.creating : messages.relayCreateAction}</button>
        </footer>
      </form>
      {pickerOpen ? (
        <SupplierPickerDialog
          titleId={supplierPickerTitleId}
          title={messages.supplierPickerTitle}
          items={relaySuppliers.map((supplier) => ({ supplier }))}
          selectedSupplierId={selectedSupplierId}
          messages={messages}
          create={{
            service,
            modelsService,
            supplierType: 'relay',
            label: messages.createSupplierRelay,
            onCreated: onSupplierCreated,
          }}
          onSelect={selectSupplier}
          onClose={() => setPickerOpen(false)}
        />
      ) : null}
    </EnterpriseAdminModal>
  );
}

function CreateDefaultVendorAccountDialog({
  service,
  modelsService,
  rows,
  suppliers,
  groups,
  organizationId,
  messages,
  onSupplierCreated,
  onOpenExistingRow,
  onClose,
  onSaved,
}: {
  readonly service: EnterpriseAdminModelGroupsService;
  readonly modelsService: EnterpriseAdminModelsService;
  readonly rows: readonly DefaultVendorAccountRow[];
  readonly suppliers: readonly EnterpriseAdminUpstreamSupplier[];
  readonly groups: readonly EnterpriseAdminUpstreamAccountGroup[];
  readonly organizationId?: string;
  readonly messages: ModelsPageMessages;
  readonly onSupplierCreated: (supplier: EnterpriseAdminUpstreamSupplier) => void;
  readonly onOpenExistingRow: (rowKey: string) => void;
  readonly onClose: () => void;
  readonly onSaved: () => void;
}) {
  const titleId = useId();
  const supplierPickerTitleId = useId();
  const accountNameRef = useRef<HTMLInputElement>(null);
  const candidates = useMemo(() => defaultVendorCreateCandidates(suppliers, rows), [rows, suppliers]);
  const creatableCandidates = useMemo(
    () => candidates.filter((entry) => entry.existingRow === undefined),
    [candidates],
  );
  const [supplierPickerOpen, setSupplierPickerOpen] = useState(false);
  const [draft, setDraft] = useState<DefaultVendorCreateDraft>(() => (
    draftFromCandidate(creatableCandidates[0])
  ));
  const [authMethods, setAuthMethods] = useState<readonly EnterpriseAdminSupplierAuthMethod[]>([]);
  const [apiKey, setApiKey] = useState('');
  const [selectedGroupIds, setSelectedGroupIds] = useState<readonly string[]>(() => (
    creatableCandidates[0] === undefined ? [] : initialSelectedGroupIds(creatableCandidates[0].vendor, groups)
  ));
  const [supportedByGroup, setSupportedByGroup] = useState<Readonly<Record<string, readonly EnterpriseAdminSupplierModelEntry[]>>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const candidate = candidates.find((entry) => entry.vendor === draft.vendor && entry.existingRow === undefined);
  const supplier = candidate?.supplier;
  const candidateGroups = useMemo(
    () => vendorOnePointZeroGroups(groups, draft.vendor),
    [draft.vendor, groups],
  );
  const selectedGroups = useMemo(
    () => candidateGroups.filter((group) => selectedGroupIds.includes(group.id)),
    [candidateGroups, selectedGroupIds],
  );
  const selectedAuthMethod = authMethods.find((method) => method.code === draft.authMethodCode);
  const apiKeyApplicable = selectedAuthMethod === undefined || selectedAuthMethod.type === 'api_key';

  useEffect(() => {
    if (supplier === undefined) {
      setAuthMethods([]);
      return undefined;
    }
    let cancelled = false;
    void service.listSupplierAuthMethods(supplier.id).then((items) => {
      if (cancelled) return;
      const effective = items.length > 0 ? items : FALLBACK_AUTH_METHODS;
      setAuthMethods(effective);
      setDraft((previous) => {
        if (effective.some((method) => method.code === previous.authMethodCode)) return previous;
        return {
          ...previous,
          authMethodCode: effective.find((method) => method.type === 'api_key')?.code ?? effective[0]?.code ?? '',
        };
      });
    }).catch(() => {
      if (cancelled) return;
      setAuthMethods(FALLBACK_AUTH_METHODS);
      setDraft((previous) => (
        previous.authMethodCode.length > 0 ? previous : { ...previous, authMethodCode: 'api_key' }
      ));
    });
    return () => { cancelled = true; };
  }, [service, supplier]);

  const changeVendor = (nextVendor: string): void => {
    const next = candidates.find((entry) => entry.vendor === nextVendor && entry.existingRow === undefined);
    if (next === undefined) return;
    setDraft(defaultCreateDraft(next));
    setAuthMethods([]);
    setApiKey('');
    setSelectedGroupIds(initialSelectedGroupIds(next.vendor, groups));
    setSupportedByGroup({});
    setError(null);
  };

  const toggleGroup = (groupId: string, checked: boolean): void => {
    setSelectedGroupIds((current) => (checked
      ? (current.includes(groupId) ? current : [...current, groupId])
      : current.filter((id) => id !== groupId)));
    setError(null);
  };

  const submit = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();
    if (busy) return;
    setError(null);
    if (supplier === undefined) {
      setError(creatableCandidates.length === 0
        ? messages.defaultAccountsNoVendorCandidate
        : messages.supplierPickerRequired);
      return;
    }
    if (draft.accountName.trim() === '') {
      setError(messages.accountNameRequired);
      return;
    }
    if (draft.authMethodCode.trim() === '') {
      setError(messages.accountAuthRequired);
      return;
    }
    if (apiKeyApplicable && apiKey.trim() === '') {
      setError(messages.apiKeyRequired);
      return;
    }
    if (selectedGroups.length === 0) {
      setError(messages.defaultAccountsGroupRequired);
      return;
    }
    setBusy(true);
    try {
      const trimmedBaseUrl = draft.baseUrl.trim();
      // One backend request: the account and every selected modality-group
      // membership (each with its own supported-models declaration) are
      // created atomically by sdkwork-cloudrouter.
      await service.createAccount({
        accountName: draft.accountName.trim(),
        accountCode: `${draft.vendor}-default`,
        supplierId: supplier.id,
        authMethodCode: draft.authMethodCode,
        contractCostMultiplier: '1',
        billingEnabled: !isOrganizationScopedAccountOrganization(organizationId),
        ...(organizationId !== undefined && organizationId.trim() !== '' ? { organizationId: organizationId.trim() } : {}),
        defaultBaseUrl: trimmedBaseUrl.length > 0 ? trimmedBaseUrl : null,
        ...(apiKeyApplicable && apiKey.trim() !== '' ? { apiKey: apiKey.trim() } : {}),
        memberships: selectedGroups.map((group) => ({
          groupId: group.id,
          enabled: true,
          priority: 100,
          routingWeight: 100,
          supportedModels: normalizeSupportedEntries(supportedByGroup[group.id] ?? []),
        })),
      });
      onSaved();
    } catch (reason) {
      setError(reason instanceof Error && reason.message.trim() !== ''
        ? reason.message
        : messages.operationFailed);
    } finally {
      setBusy(false);
    }
  };

  return (
    <EnterpriseAdminModal
      role="dialog"
      labelledBy={titleId}
      className="ea-default-vendor-create-modal"
      overlayClassName="ea-default-vendor-create-overlay"
      busy={busy}
      initialFocusRef={accountNameRef}
      onClose={onClose}
    >
      <header className="ea-default-vendor-create-header">
        <h2 id={titleId}>{messages.defaultAccountsCreateTitle}</h2>
        <button className="ea-icon-button" type="button" aria-label={messages.close} disabled={busy} onClick={onClose}>×</button>
      </header>
      <form className="ea-default-vendor-create-form" onSubmit={(event) => void submit(event)}>
        <div className="ea-default-vendor-create-body">
          <p className="ea-default-vendor-create-hint">{messages.defaultAccountsCreateHint}</p>
          {error !== null ? <div className="ea-message is-error" role="alert">{error}</div> : null}
          <SupplierPickerField
            label={messages.supplierPickerLabel}
            placeholder={messages.supplierPickerPlaceholder}
            supplier={supplier}
            vendor={candidate?.vendor}
            disabled={busy}
            hint={creatableCandidates.length === 0 ? messages.defaultAccountsNoVendorCandidate : undefined}
            onOpen={() => setSupplierPickerOpen(true)}
          />
          {supplier === undefined ? null : (
            <>
              <div className="ea-default-vendor-create-grid">
              <label className="ea-form-field">
                <span>{messages.accountNameLabel} <em aria-hidden="true">*</em></span>
                <input ref={accountNameRef} value={draft.accountName} disabled={busy} maxLength={128} onChange={(event) => setDraft((previous) => ({ ...previous, accountName: event.target.value }))} />
                <small>{messages.defaultAccountsCodeHint.replace('{code}', `${draft.vendor}-default`)}</small>
              </label>
              <label className="ea-form-field">
                <span>{messages.accountAuthMethodLabel} <em aria-hidden="true">*</em></span>
                <select value={draft.authMethodCode} disabled={busy} onChange={(event) => setDraft((previous) => ({ ...previous, authMethodCode: event.target.value }))}>
                  {authMethods.some((method) => method.code === draft.authMethodCode) ? null : (
                    <option value={draft.authMethodCode}>{draft.authMethodCode}</option>
                  )}
                  {authMethods.map((method) => <option key={method.id} value={method.code}>{method.name}</option>)}
                </select>
              </label>
              {apiKeyApplicable ? (
                <label className="ea-form-field">
                  <span>{messages.apiKeyLabel} <em aria-hidden="true">*</em></span>
                  <input type="password" autoComplete="new-password" value={apiKey} disabled={busy} placeholder={messages.apiKeyPlaceholder} onChange={(event) => setApiKey(event.target.value)} />
                </label>
              ) : null}
              <label className="ea-form-field">
                <span>{messages.defaultAccountsBaseUrlLabel}</span>
                <input value={draft.baseUrl} disabled={busy} placeholder={messages.defaultAccountsBaseUrlPlaceholder} onChange={(event) => setDraft((previous) => ({ ...previous, baseUrl: event.target.value }))} />
              </label>
              <div className="ea-form-field ea-default-vendor-create-wide">
                <AccountGroupMultiSelect
                  options={candidateGroups}
                  selectedIds={selectedGroupIds}
                  busy={busy}
                  messages={messages}
                  label={messages.defaultAccountsGroupLabel}
                  placeholder={messages.defaultAccountsGroupPlaceholder}
                  emptyText={messages.defaultAccountsNoGroupHint}
                  onToggle={toggleGroup}
                />
                {candidateGroups.length === 0 ? <small>{messages.defaultAccountsNoGroupHint}</small> : null}
              </div>
              <div className="ea-form-field ea-default-vendor-create-wide">
                <span>{messages.defaultAccountsModelsLabel}</span>
                {selectedGroups.length === 0 ? (
                  <small>{messages.defaultAccountsGroupRequired}</small>
                ) : selectedGroups.map((group) => (
                  <div className="ea-default-vendor-group-models" key={group.id}>
                    <strong>{group.groupName} · {defaultVendorGroupTypeLabel(group.groupType, messages)}</strong>
                    <SupportedModelsEditor
                      service={service}
                      messages={messages}
                      entries={supportedByGroup[group.id] ?? []}
                      vendor={draft.vendor}
                      busy={busy}
                      discoverContext={{
                        supplierId: supplier?.id,
                        authMethodCode: draft.authMethodCode,
                        baseUrl: draft.baseUrl,
                        apiKey,
                      }}
                      onChange={(next) => setSupportedByGroup((previous) => ({ ...previous, [group.id]: next }))}
                    />
                  </div>
                ))}
                <small>{messages.defaultAccountsModelsHint}</small>
              </div>
              </div>
            </>
          )}
        </div>
        <footer className="ea-default-vendor-create-footer">
          <button className="ea-button" type="button" disabled={busy} onClick={onClose}>{messages.cancel}</button>
          <button className="ea-button is-primary" type="submit" disabled={busy || supplier === undefined}>{busy ? messages.saving : messages.createAccountAction}</button>
        </footer>
      </form>
      {supplierPickerOpen ? (
        <SupplierPickerDialog
          titleId={supplierPickerTitleId}
          title={messages.supplierPickerTitle}
          items={candidates.map((entry) => ({
            supplier: entry.supplier,
            vendor: entry.vendor,
            existing: entry.existingRow !== undefined,
          }))}
          selectedSupplierId={supplier?.id ?? ''}
          messages={messages}
          create={{
            service,
            modelsService,
            supplierType: 'official',
            label: messages.createSupplierOfficial,
            onCreated: onSupplierCreated,
          }}
          onSelect={(supplierId) => {
            const next = candidates.find((entry) => entry.supplier.id === supplierId);
            setSupplierPickerOpen(false);
            if (next === undefined) return;
            if (next.existingRow !== undefined) {
              onOpenExistingRow(next.existingRow.key);
              return;
            }
            changeVendor(next.vendor);
          }}
          onClose={() => setSupplierPickerOpen(false)}
        />
      ) : null}
    </EnterpriseAdminModal>
  );
}
