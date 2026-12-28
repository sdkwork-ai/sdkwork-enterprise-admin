import { useCallback, useEffect, useId, useMemo, useRef, useState, type FormEvent } from 'react';
import { EnterpriseAdminModal } from '../components/EnterpriseAdminModal.tsx';
import type { ModelsPageMessages } from '../i18n/index.ts';
import {
  ENTERPRISE_ADMIN_MAX_MEMBER_MODELS,
  EnterpriseAdminModelGroupsServiceError,
  EnterpriseAdminModelGroupsValidationError,
  type EnterpriseAdminAccountGroupMember,
  type EnterpriseAdminAccountGroupType,
  type EnterpriseAdminModelGroupsService,
  type EnterpriseAdminSupplierAuthMethod,
  type EnterpriseAdminSupplierModelEntry,
  type EnterpriseAdminUpstreamAccount,
  type EnterpriseAdminUpstreamAccountGroup,
  type EnterpriseAdminUpstreamSupplier,
} from '../services/enterpriseAdminModelGroupsService.ts';
import type { EnterpriseAdminModelsService } from '../services/enterpriseAdminModelsService.ts';
import { enterpriseAdminVendorDefaultBaseUrl } from '../services/enterpriseAdminVendorCatalog.ts';
import { formatModelEntryLines } from '../services/modelEntryLines.ts';
import { formatSaleMultiplier } from '../services/saleMultiplierFormat.ts';
import { AccountGroupMultiSelect } from './AccountGroupMultiSelect.tsx';
import {
  RelayCouponRedeemDialog,
  RelayRechargeDialog,
  RelaySubscriptionDialog,
} from './RelayAccountCommerceDialogs.tsx';
import { SupplierDialog } from './SupplierDialog.tsx';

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

/** Official vendor supplier that does not have a default account yet. */
export interface DefaultVendorCreateCandidate {
  readonly vendor: string;
  readonly supplier: EnterpriseAdminUpstreamSupplier;
}

/**
 * Vendors that can receive a new default account: official suppliers carrying
 * a default vendor code, excluding vendors that already have a default row.
 */
export function defaultVendorCreateCandidates(
  suppliers: readonly EnterpriseAdminUpstreamSupplier[],
  rows: readonly DefaultVendorAccountRow[],
): readonly DefaultVendorCreateCandidate[] {
  const existing = new Set(rows.map((row) => row.vendor.trim().toLowerCase()));
  const seen = new Set<string>();
  const candidates: DefaultVendorCreateCandidate[] = [];
  for (const supplier of suppliers) {
    if (supplier.status !== 'active' || supplier.supplierType !== 'official') continue;
    const vendor = (supplier.defaultVendorCode ?? '').trim();
    const key = vendor.toLowerCase();
    if (vendor.length === 0 || existing.has(key) || seen.has(key)) continue;
    seen.add(key);
    candidates.push({ vendor, supplier });
  }
  return candidates.sort((left, right) => left.vendor.localeCompare(right.vendor));
}

async function loadAllAccounts(
  service: EnterpriseAdminModelGroupsService,
  signal: AbortSignal,
): Promise<readonly EnterpriseAdminUpstreamAccount[]> {
  const collected: EnterpriseAdminUpstreamAccount[] = [];
  for (let page = 1; page <= 20; page += 1) {
    const result = await service.listAccounts({ page, pageSize: 100, signal });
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
    const result = await service.listSuppliers({ page, pageSize: 100, signal });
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

export function DefaultVendorAccountsView({
  service,
  modelsService,
  groups,
  messages,
  locale,
  onSaved,
  onError,
}: {
  readonly service: EnterpriseAdminModelGroupsService;
  readonly modelsService: EnterpriseAdminModelsService;
  readonly groups: readonly EnterpriseAdminUpstreamAccountGroup[];
  readonly messages: ModelsPageMessages;
  readonly locale: 'zh-CN' | 'en-US';
  readonly onSaved: (outcome: 'updated' | 'created' | 'relayCreated' | 'initialized') => void;
  readonly onError: (reason: unknown) => void;
}) {
  const [rows, setRows] = useState<readonly DefaultVendorAccountRow[]>([]);
  const [suppliers, setSuppliers] = useState<readonly EnterpriseAdminUpstreamSupplier[]>([]);
  const [state, setState] = useState<'loading' | 'ready' | 'failed'>('loading');
  const [revision, setRevision] = useState(0);
  const [membersByGroup, setMembersByGroup] = useState<Readonly<Record<string, readonly EnterpriseAdminAccountGroupMember[]>>>({});
  const [editorKey, setEditorKey] = useState<string | null>(null);
  const [commerceTarget, setCommerceTarget] = useState<{ kind: 'recharge' | 'coupon' | 'subscription'; rowKey: string } | null>(null);
  const [creating, setCreating] = useState<'official' | 'relay' | null>(null);
  const [createMenuOpen, setCreateMenuOpen] = useState(false);
  const [initializing, setInitializing] = useState(false);
  const [initializeSummary, setInitializeSummary] = useState<string | null>(null);
  const createMenuRef = useRef<HTMLDivElement>(null);
  const createTriggerRef = useRef<HTMLButtonElement>(null);
  const refresh = useCallback((): void => setRevision((value) => value + 1), []);
  const runInitialization = async (): Promise<void> => {
    if (initializing) return;
    setInitializing(true);
    setInitializeSummary(null);
    try {
      const result = await service.initializeDefaultAccounts(locale);
      setInitializeSummary(interpolateSupportedModels(messages.defaultAccountsInitializeSuccess, {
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

  const referencedGroupIds = useMemo(
    () => [...new Set(rows.flatMap((row) => row.account.groupIds))],
    [rows],
  );

  useEffect(() => {
    if (state !== 'ready' || referencedGroupIds.length === 0) {
      setMembersByGroup({});
      return undefined;
    }
    let cancelled = false;
    void Promise.all(referencedGroupIds.map(async (id) => [id, await service.listMembers(id)] as const))
      .then((entries) => {
        if (cancelled) return;
        setMembersByGroup(Object.fromEntries(entries));
      })
      .catch((reason: unknown) => {
        if (!cancelled) onError(reason);
      });
    return () => { cancelled = true; };
  }, [onError, referencedGroupIds, service, state]);

  const groupsForRow = (row: DefaultVendorAccountRow): readonly EnterpriseAdminUpstreamAccountGroup[] => (
    row.account.groupIds
      .map((id) => groups.find((group) => group.id === id))
      .filter((group): group is EnterpriseAdminUpstreamAccountGroup => group !== undefined)
  );

  const membershipsForRow = (row: DefaultVendorAccountRow): readonly {
    readonly group: EnterpriseAdminUpstreamAccountGroup;
    readonly member: EnterpriseAdminAccountGroupMember;
  }[] => groupsForRow(row).flatMap((group) => {
    const member = membersByGroup[group.id]?.find((entry) => entry.accountId === row.account.id);
    return member === undefined ? [] : [{ group, member }];
  });

  const columns = 6;
  return (
    <section className="ea-panel ea-table-panel">
      <div className="ea-table-toolbar">
        <span>{messages.defaultAccountsDescription}</span>
        <span className="ea-toolbar-spacer" />
        <button className="ea-button" type="button" disabled={state === 'loading'} onClick={refresh}>{messages.refresh}</button>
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
      </div>
      {initializeSummary === null ? null : (
        <div className="ea-message is-success" role="status">{initializeSummary}</div>
      )}
      <div className="ea-table-scroll">
        <table className="ea-table ea-models-default-vendor-table">
          <thead>
            <tr>
              <th>{messages.vendor}</th>
              <th>{messages.defaultAccountsAccountLabel}</th>
              <th>{messages.defaultAccountsGroupLabel}</th>
              <th>{messages.defaultAccountsBaseUrlLabel}</th>
              <th>{messages.supportedModelsLabel}</th>
              <th>{messages.actions}</th>
            </tr>
          </thead>
          <tbody>
            {state === 'loading' ? (
              <tr><td colSpan={columns}><TableState title={messages.defaultAccountsLoading} loading /></td></tr>
            ) : state === 'failed' ? (
              <tr><td colSpan={columns}><TableState alert title={messages.defaultAccountsLoadFailed} action={<button className="ea-button" type="button" onClick={refresh}>{messages.retry}</button>} /></td></tr>
            ) : rows.length === 0 ? (
              <tr><td colSpan={columns}><TableState title={messages.defaultAccountsEmpty} description={messages.defaultAccountsEmptyHint} /></td></tr>
            ) : rows.map((row) => {
              const rowGroups = groupsForRow(row);
              const rowMemberships = membershipsForRow(row);
              const baseUrl = row.account.defaultBaseUrl ?? row.supplier?.defaultBaseUrl ?? '';
              return (
                <tr key={row.key}>
                  <td>
                    <strong>{row.vendorLabel}</strong>
                    {row.kind === 'relay' ? (
                      <>
                        <br />
                        <small>{row.vendor}</small>
                      </>
                    ) : null}
                  </td>
                  <td>
                    <strong>{row.account.accountName}</strong>
                    <br />
                    <small>{row.account.accountCode}</small>
                  </td>
                  <td>
                    {rowGroups.length === 0
                      ? <small>{messages.defaultAccountsNoGroupHint}</small>
                      : rowGroups.map((group) => (
                        <span className="ea-default-vendor-group-chip" key={group.id}>
                          {group.groupName} ×{formatSaleMultiplier(group.saleMultiplier)}
                        </span>
                      ))}
                  </td>
                  <td>{baseUrl === '' ? messages.notProvided : baseUrl}</td>
                  <td>
                    {rowMemberships.length === 0 ? <small>{messages.memberSupportedModelsInherited}</small> : rowMemberships.map(({ group, member }) => (
                      <div key={group.id} className="ea-default-vendor-membership-models">
                        <span>{group.groupName}</span>
                        <small>
                          {member.supportedModels.length === 0
                            ? messages.memberSupportedModelsInherited
                            : formatModelEntryLines(member.supportedModels)}
                        </small>
                      </div>
                    ))}
                  </td>
                  <td>
                    <div className="ea-default-vendor-actions">
                      {row.kind === 'relay' && row.supplier !== undefined ? (
                        <>
                          <button className="ea-button" type="button" onClick={() => setCommerceTarget({ kind: 'recharge', rowKey: row.key })}>{messages.relayRechargeAction}</button>
                          <button className="ea-button" type="button" onClick={() => setCommerceTarget({ kind: 'coupon', rowKey: row.key })}>{messages.relayCouponAction}</button>
                          <button className="ea-button" type="button" onClick={() => setCommerceTarget({ kind: 'subscription', rowKey: row.key })}>{messages.relaySubscriptionAction}</button>
                        </>
                      ) : null}
                      <button className="ea-button" type="button" onClick={() => setEditorKey(row.key)}>{messages.edit}</button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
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
          messages={messages}
          onSupplierCreated={registerCreatedSupplier}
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
  const [membershipByGroup, setMembershipByGroup] = useState<Readonly<Record<string, EnterpriseAdminAccountGroupMember>>>({});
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
      return undefined;
    }
    const groupIds = row.account.groupIds;
    if (groupIds.length === 0) {
      setMembershipByGroup({});
      setSupportedByGroup({});
      setMembershipsLoading(false);
      return undefined;
    }
    let cancelled = false;
    setMembershipsLoading(true);
    void Promise.all(groupIds.map((groupId) => service.listMembers(groupId))).then((results) => {
      if (cancelled) return;
      const nextMembership: Record<string, EnterpriseAdminAccountGroupMember> = {};
      const nextSupported: Record<string, readonly EnterpriseAdminSupplierModelEntry[]> = {};
      results.forEach((members, index) => {
        const groupId = groupIds[index];
        if (groupId === undefined) return;
        const member = members.find((entry) => entry.accountId === row.account.id);
        if (member !== undefined) {
          nextMembership[groupId] = member;
          nextSupported[groupId] = member.supportedModels;
        }
      });
      setMembershipByGroup(nextMembership);
      setSupportedByGroup(nextSupported);
    }).catch((reason: unknown) => {
      if (!cancelled) {
        setError(reason instanceof Error && reason.message.trim() !== ''
          ? reason.message
          : messages.operationFailed);
      }
    }).finally(() => {
      if (!cancelled) setMembershipsLoading(false);
    });
    return () => { cancelled = true; };
  }, [messages.operationFailed, row, service]);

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
            {visibleItems.map(({ supplier, vendor }) => (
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
  messages,
  onSupplierCreated,
  onClose,
  onSaved,
}: {
  readonly service: EnterpriseAdminModelGroupsService;
  readonly modelsService: EnterpriseAdminModelsService;
  readonly suppliers: readonly EnterpriseAdminUpstreamSupplier[];
  readonly groups: readonly EnterpriseAdminUpstreamAccountGroup[];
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
  messages,
  onSupplierCreated,
  onClose,
  onSaved,
}: {
  readonly service: EnterpriseAdminModelGroupsService;
  readonly modelsService: EnterpriseAdminModelsService;
  readonly rows: readonly DefaultVendorAccountRow[];
  readonly suppliers: readonly EnterpriseAdminUpstreamSupplier[];
  readonly groups: readonly EnterpriseAdminUpstreamAccountGroup[];
  readonly messages: ModelsPageMessages;
  readonly onSupplierCreated: (supplier: EnterpriseAdminUpstreamSupplier) => void;
  readonly onClose: () => void;
  readonly onSaved: () => void;
}) {
  const titleId = useId();
  const supplierPickerTitleId = useId();
  const accountNameRef = useRef<HTMLInputElement>(null);
  const candidates = useMemo(() => defaultVendorCreateCandidates(suppliers, rows), [rows, suppliers]);
  const [supplierPickerOpen, setSupplierPickerOpen] = useState(false);
  const [draft, setDraft] = useState<DefaultVendorCreateDraft>(() => (
    candidates[0] === undefined ? EMPTY_CREATE_DRAFT : defaultCreateDraft(candidates[0])
  ));
  const [authMethods, setAuthMethods] = useState<readonly EnterpriseAdminSupplierAuthMethod[]>([]);
  const [apiKey, setApiKey] = useState('');
  const [selectedGroupIds, setSelectedGroupIds] = useState<readonly string[]>(() => (
    candidates[0] === undefined ? [] : initialSelectedGroupIds(candidates[0].vendor, groups)
  ));
  const [supportedByGroup, setSupportedByGroup] = useState<Readonly<Record<string, readonly EnterpriseAdminSupplierModelEntry[]>>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const candidate = candidates.find((entry) => entry.vendor === draft.vendor);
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
    const next = candidates.find((entry) => entry.vendor === nextVendor);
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
      setError(candidates.length === 0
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
            hint={candidates.length === 0 ? messages.defaultAccountsNoVendorCandidate : undefined}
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
          items={candidates.map((entry) => ({ supplier: entry.supplier, vendor: entry.vendor }))}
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
            if (next !== undefined) changeVendor(next.vendor);
            setSupplierPickerOpen(false);
          }}
          onClose={() => setSupplierPickerOpen(false)}
        />
      ) : null}
    </EnterpriseAdminModal>
  );
}
