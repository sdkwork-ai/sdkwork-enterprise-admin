import { useCallback, useEffect, useId, useMemo, useRef, useState, type FormEvent } from 'react';
import { EnterpriseAdminModal } from '../components/EnterpriseAdminModal.tsx';
import type { ModelsPageMessages } from '../i18n/index.ts';
import {
  ENTERPRISE_ADMIN_MAX_MEMBER_MODELS,
  ENTERPRISE_ADMIN_SUPPLIER_PROTOCOLS,
  EnterpriseAdminModelGroupsServiceError,
  EnterpriseAdminModelGroupsValidationError,
  type EnterpriseAdminAccountGroupMember,
  type EnterpriseAdminAccountGroupType,
  type EnterpriseAdminModelGroupsService,
  type EnterpriseAdminResourceVendor,
  type EnterpriseAdminSupplierAuthMethod,
  type EnterpriseAdminSupplierModelEntry,
  type EnterpriseAdminSupplierProtocolCode,
  type EnterpriseAdminUpstreamAccount,
  type EnterpriseAdminUpstreamAccountGroup,
  type EnterpriseAdminUpstreamSupplier,
} from '../services/enterpriseAdminModelGroupsService.ts';
import { enterpriseAdminVendorDefaultBaseUrl } from '../services/enterpriseAdminVendorCatalog.ts';
import { formatModelEntryLines } from '../services/modelEntryLines.ts';
import { formatSaleMultiplier } from '../services/saleMultiplierFormat.ts';
import { AccountGroupMultiSelect } from './AccountGroupMultiSelect.tsx';

/**
 * Default vendor accounts: each vendor's seeded upstream account whose account
 * code ends with `-default`. The list shows the vendor, the default account,
 * every vendor 1.0x rate group it belongs to, the base URL and each
 * membership's supported models; editing manages several groups together and
 * preserves each retained membership's configuration.
 */
export interface DefaultVendorAccountRow {
  readonly vendor: string;
  readonly account: EnterpriseAdminUpstreamAccount;
  readonly supplier: EnterpriseAdminUpstreamSupplier | undefined;
}

function saleMultiplierIsOne(value: string): boolean {
  const parsed = Number(value.trim());
  return Number.isFinite(parsed) && parsed === 1;
}

/** Groups of the vendor at 1.0x (the vendor's official rate groups). */
export function vendorOnePointZeroGroups(
  groups: readonly EnterpriseAdminUpstreamAccountGroup[],
  vendor: string,
): readonly EnterpriseAdminUpstreamAccountGroup[] {
  const code = vendor.trim().toLowerCase();
  if (code.length === 0) return [];
  return groups.filter((group) => (
    saleMultiplierIsOne(group.saleMultiplier)
    && group.supportedVendors.some((entry) => entry.trim().toLowerCase() === code)
  )).slice().sort((left, right) => {
    // Prefer the vendor's LLM 1.0x group as the default pick when the vendor
    // publishes several modality groups.
    const leftRank = left.groupType === 'llm' ? 0 : 1;
    const rightRank = right.groupType === 'llm' ? 0 : 1;
    return leftRank - rightRank || left.groupName.localeCompare(right.groupName);
  });
}

/** One row per vendor for its `{vendor}-default` upstream account. */
export function buildDefaultVendorAccountRows(
  accounts: readonly EnterpriseAdminUpstreamAccount[],
  suppliers: readonly EnterpriseAdminUpstreamSupplier[],
): readonly DefaultVendorAccountRow[] {
  const byId = new Map(suppliers.map((supplier) => [supplier.id, supplier]));
  const byCode = new Map(suppliers.map((supplier) => [supplier.supplierCode, supplier]));
  const byVendor = new Map<string, DefaultVendorAccountRow>();
  for (const account of accounts) {
    const code = account.accountCode.trim();
    if (!code.toLowerCase().endsWith('-default')) continue;
    const supplier = byId.get(account.supplierId) ?? byCode.get(account.supplierCode);
    // Only official supplier vendors have a default vendor account; relay
    // default accounts (no defaultVendorCode) stay out of this list.
    const vendor = (supplier?.defaultVendorCode ?? '').trim();
    if (vendor.length === 0 || byVendor.has(vendor)) continue;
    byVendor.set(vendor, { vendor, account, supplier });
  }
  return [...byVendor.values()].sort((left, right) => (
    left.vendor.localeCompare(right.vendor) || left.account.accountCode.localeCompare(right.account.accountCode)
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
    if (supplier.supplierType !== 'official') continue;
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
  groups,
  messages,
  onSaved,
  onError,
}: {
  readonly service: EnterpriseAdminModelGroupsService;
  readonly groups: readonly EnterpriseAdminUpstreamAccountGroup[];
  readonly messages: ModelsPageMessages;
  readonly onSaved: (outcome: 'updated' | 'created' | 'relayCreated') => void;
  readonly onError: (reason: unknown) => void;
}) {
  const [rows, setRows] = useState<readonly DefaultVendorAccountRow[]>([]);
  const [suppliers, setSuppliers] = useState<readonly EnterpriseAdminUpstreamSupplier[]>([]);
  const [state, setState] = useState<'loading' | 'ready' | 'failed'>('loading');
  const [revision, setRevision] = useState(0);
  const [membersByGroup, setMembersByGroup] = useState<Readonly<Record<string, readonly EnterpriseAdminAccountGroupMember[]>>>({});
  const [editorVendor, setEditorVendor] = useState<string | null>(null);
  const [creating, setCreating] = useState<'official' | 'relay' | null>(null);
  const [createMenuOpen, setCreateMenuOpen] = useState(false);
  const createMenuRef = useRef<HTMLDivElement>(null);
  const createTriggerRef = useRef<HTMLButtonElement>(null);
  const refresh = useCallback((): void => setRevision((value) => value + 1), []);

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
        <div className="ea-split-create" ref={createMenuRef}>
          <button
            ref={createTriggerRef}
            className="ea-button is-primary ea-split-create-trigger"
            type="button"
            aria-haspopup="menu"
            aria-expanded={createMenuOpen}
            disabled={state !== 'ready'}
            onClick={() => setCreateMenuOpen((current) => !current)}
          >
            + {messages.defaultAccountsCreate}
            <span className="ea-split-create-caret" aria-hidden="true">▾</span>
          </button>
          {createMenuOpen ? (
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
          ) : null}
        </div>
      </div>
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
                <tr key={row.vendor}>
                  <td><strong>{row.vendor}</strong></td>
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
                    <button className="ea-button" type="button" onClick={() => setEditorVendor(row.vendor)}>{messages.edit}</button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {editorVendor !== null ? (
        <DefaultVendorAccountDialog
          key={editorVendor}
          service={service}
          rows={rows}
          groups={groups}
          initialVendor={editorVendor}
          messages={messages}
          onClose={() => setEditorVendor(null)}
          onSaved={() => {
            setEditorVendor(null);
            refresh();
            onSaved('updated');
          }}
        />
      ) : null}
      {creating === 'official' ? (
        <CreateDefaultVendorAccountDialog
          service={service}
          rows={rows}
          suppliers={suppliers}
          groups={groups}
          messages={messages}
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
          groups={groups}
          messages={messages}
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
  initialVendor,
  messages,
  onClose,
  onSaved,
}: {
  readonly service: EnterpriseAdminModelGroupsService;
  readonly rows: readonly DefaultVendorAccountRow[];
  readonly groups: readonly EnterpriseAdminUpstreamAccountGroup[];
  readonly initialVendor: string;
  readonly messages: ModelsPageMessages;
  readonly onClose: () => void;
  readonly onSaved: () => void;
}) {
  const titleId = useId();
  const [vendor, setVendor] = useState(initialVendor);
  const [row, setRow] = useState<DefaultVendorAccountRow | null>(
    () => rows.find((entry) => entry.vendor === initialVendor) ?? null,
  );
  const [selectedGroupIds, setSelectedGroupIds] = useState<readonly string[]>(() => {
    const initialRow = rows.find((entry) => entry.vendor === initialVendor);
    return initialRow !== undefined && initialRow.account.groupIds.length > 0
      ? [...initialRow.account.groupIds]
      : initialSelectedGroupIds(initialVendor, groups);
  });
  const [baseUrl, setBaseUrl] = useState(() => row?.account.defaultBaseUrl ?? '');
  const [supportedByGroup, setSupportedByGroup] = useState<Readonly<Record<string, readonly EnterpriseAdminSupplierModelEntry[]>>>({});
  const [membershipByGroup, setMembershipByGroup] = useState<Readonly<Record<string, EnterpriseAdminAccountGroupMember>>>({});
  const [membershipsLoading, setMembershipsLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const vendorOptions = useMemo(() => rows.map((entry) => entry.vendor), [rows]);
  const candidateGroups = useMemo(() => vendorOnePointZeroGroups(groups, vendor), [groups, vendor]);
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

  const changeVendor = (nextVendor: string): void => {
    const nextRow = rows.find((entry) => entry.vendor === nextVendor) ?? null;
    const nextGroupIds = nextRow !== null && nextRow.account.groupIds.length > 0
      ? [...nextRow.account.groupIds]
      : initialSelectedGroupIds(nextVendor, groups);
    setVendor(nextVendor);
    setRow(nextRow);
    setSelectedGroupIds(nextGroupIds);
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
      const modelsChanged = selectedGroupIds.some((groupId) => (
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
              supportedModels: normalizeSupportedEntries(
                supportedByGroup[groupId] ?? existing?.supportedModels ?? [],
              ),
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
          <label className="ea-form-field">
            <span>{messages.defaultAccountsVendorLabel}</span>
            <select value={vendor} disabled={busy} onChange={(event) => changeVendor(event.target.value)}>
              {vendorOptions.map((option) => <option key={option} value={option}>{option}</option>)}
            </select>
          </label>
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
                      <SupportedModelsEditor
                        service={service}
                        messages={messages}
                        entries={supportedByGroup[group.id] ?? membershipByGroup[group.id]?.supportedModels ?? []}
                        vendor={vendor}
                        busy={busy}
                        discoverContext={{
                          supplierId: row.account.supplierId,
                          accountId: row.account.id,
                          authMethodCode: row.account.authMethodCode,
                          baseUrl: baseUrl.trim().length > 0 ? baseUrl : (row.supplier?.defaultBaseUrl ?? ''),
                        }}
                        onChange={(next) => setSupportedByGroup((previous) => ({ ...previous, [group.id]: next }))}
                      />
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

function relayProtocolLabel(protocolCode: EnterpriseAdminSupplierProtocolCode, messages: ModelsPageMessages): string {
  const labels: Readonly<Record<EnterpriseAdminSupplierProtocolCode, string>> = {
    openai_chat_completions: messages.protocolOpenaiChat,
    openai_responses: messages.protocolOpenaiResponses,
    anthropic_messages: messages.protocolAnthropicMessages,
  };
  return labels[protocolCode];
}

function relayProtocolBaseUrl(protocolCode: EnterpriseAdminSupplierProtocolCode, value: string): string {
  const trimmed = value.trim();
  if (trimmed.length === 0) return '';
  return protocolCode === 'anthropic_messages' ? trimmed.replace(/\/v1\/?$/u, '') : trimmed;
}

function CreateRelayAccountDialog({
  service,
  groups,
  messages,
  onClose,
  onSaved,
}: {
  readonly service: EnterpriseAdminModelGroupsService;
  readonly groups: readonly EnterpriseAdminUpstreamAccountGroup[];
  readonly messages: ModelsPageMessages;
  readonly onClose: () => void;
  readonly onSaved: () => void;
}) {
  const titleId = useId();
  const supplierNameRef = useRef<HTMLInputElement>(null);
  const [supplierName, setSupplierName] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [adapterCode, setAdapterCode] = useState('openai');
  const [baseUrl, setBaseUrl] = useState('');
  const [protocols, setProtocols] = useState<readonly { readonly protocolCode: EnterpriseAdminSupplierProtocolCode; readonly baseUrl: string }[]>(
    () => ENTERPRISE_ADMIN_SUPPLIER_PROTOCOLS.map((protocolCode) => ({ protocolCode, baseUrl: '' })),
  );
  const [vendorOptions, setVendorOptions] = useState<readonly EnterpriseAdminResourceVendor[]>([]);
  const [vendorsState, setVendorsState] = useState<'loading' | 'ready' | 'failed'>('loading');
  const [vendorRevision, setVendorRevision] = useState(0);
  const [supportedVendorCodes, setSupportedVendorCodes] = useState<readonly string[]>([]);
  const [accountName, setAccountName] = useState('');
  const [apiKey, setApiKey] = useState('');
  const [selectedGroupIds, setSelectedGroupIds] = useState<readonly string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    let current = true;
    setVendorsState('loading');
    void service.listResourceVendors(controller.signal).then((items) => {
      if (!current || controller.signal.aborted) return;
      setVendorOptions(items);
      setSupportedVendorCodes((currentCodes) => (currentCodes.length > 0 ? currentCodes : items.map((item) => item.code)));
      setVendorsState('ready');
    }).catch(() => {
      if (current && !controller.signal.aborted) setVendorsState('failed');
    });
    return () => {
      current = false;
      controller.abort();
    };
  }, [service, vendorRevision]);

  const sortedProtocols = useMemo(
    () => [...protocols].sort((left, right) => (
      ENTERPRISE_ADMIN_SUPPLIER_PROTOCOLS.indexOf(left.protocolCode)
      - ENTERPRISE_ADMIN_SUPPLIER_PROTOCOLS.indexOf(right.protocolCode)
    )),
    [protocols],
  );

  const changeBaseUrl = (nextValue: string): void => {
    const previousValue = baseUrl;
    setProtocols((current) => current.map((row) => {
      const previousDerived = relayProtocolBaseUrl(row.protocolCode, previousValue);
      if (row.baseUrl.length > 0 && row.baseUrl !== previousDerived) return row;
      return { ...row, baseUrl: relayProtocolBaseUrl(row.protocolCode, nextValue) };
    }));
    setBaseUrl(nextValue);
    setError(null);
  };

  const toggleProtocol = (protocolCode: EnterpriseAdminSupplierProtocolCode, checked: boolean): void => {
    setProtocols((current) => {
      if (!checked) return current.filter((row) => row.protocolCode !== protocolCode);
      if (current.some((row) => row.protocolCode === protocolCode)) return current;
      return [...current, { protocolCode, baseUrl: relayProtocolBaseUrl(protocolCode, baseUrl) }];
    });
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
    if (supplierName.trim().length === 0) {
      setError(messages.supplierNameRequired);
      supplierNameRef.current?.focus();
      return;
    }
    if (adapterCode.trim().length === 0) {
      setError(messages.adapterCodeRequired);
      return;
    }
    if (baseUrl.trim().length === 0) {
      setError(messages.defaultBaseUrlRequired);
      return;
    }
    if (protocols.length === 0) {
      setError(messages.protocolRequired);
      return;
    }
    if (protocols.some((protocol) => protocol.baseUrl.trim().length === 0)) {
      setError(messages.protocolBaseUrlRequired);
      return;
    }
    if (supportedVendorCodes.length === 0) {
      setError(messages.relayVendorRequired);
      return;
    }
    if (accountName.trim().length === 0) {
      setError(messages.accountNameRequired);
      return;
    }
    if (apiKey.trim().length === 0) {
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
      await service.createRelayAccount({
        supplierName: supplierName.trim(),
        ...(displayName.trim().length > 0 ? { displayName: displayName.trim() } : {}),
        adapterCode: adapterCode.trim(),
        defaultBaseUrl: baseUrl.trim(),
        protocols: sortedProtocols.map((protocol) => ({
          protocolCode: protocol.protocolCode,
          baseUrl: protocol.baseUrl.trim(),
        })),
        supportedVendorCodes: [...supportedVendorCodes],
        accountName: accountName.trim(),
        apiKey: apiKey.trim(),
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
      className="ea-default-vendor-create-modal"
      overlayClassName="ea-default-vendor-create-overlay"
      busy={busy}
      initialFocusRef={supplierNameRef}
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
          <div className="ea-default-vendor-create-grid">
            <label className="ea-form-field">
              <span>{messages.supplierNameLabel} <em aria-hidden="true">*</em></span>
              <input
                ref={supplierNameRef}
                value={supplierName}
                disabled={busy}
                maxLength={128}
                onChange={(event) => {
                  const next = event.target.value;
                  setAccountName((current) => (current.length === 0 || current === supplierName ? next : current));
                  setSupplierName(next);
                }}
              />
            </label>
            <label className="ea-form-field">
              <span>{messages.displayNameLabel}</span>
              <input value={displayName} disabled={busy} maxLength={128} onChange={(event) => setDisplayName(event.target.value)} />
            </label>
            <label className="ea-form-field">
              <span>{messages.adapterCodeLabel} <em aria-hidden="true">*</em></span>
              <input value={adapterCode} disabled={busy} maxLength={64} placeholder="openai" onChange={(event) => setAdapterCode(event.target.value)} />
            </label>
            <label className="ea-form-field">
              <span>{messages.defaultBaseUrlLabel} <em aria-hidden="true">*</em></span>
              <input
                value={baseUrl}
                disabled={busy}
                maxLength={512}
                placeholder="https://relay.example/v1"
                onChange={(event) => changeBaseUrl(event.target.value)}
              />
            </label>
            <fieldset className="ea-form-field ea-protocol-field ea-default-vendor-create-wide">
              <legend className="ea-form-label">{messages.protocolsLabel} <em aria-hidden="true">*</em></legend>
              <div className="ea-protocol-options">
                {ENTERPRISE_ADMIN_SUPPLIER_PROTOCOLS.map((protocolCode) => {
                  const checked = protocols.some((row) => row.protocolCode === protocolCode);
                  return (
                    <label key={protocolCode} className={`ea-protocol-option${checked ? ' is-checked' : ''}`}>
                      <input type="checkbox" checked={checked} disabled={busy} onChange={(event) => toggleProtocol(protocolCode, event.target.checked)} />
                      <span>{relayProtocolLabel(protocolCode, messages)}</span>
                    </label>
                  );
                })}
              </div>
              {sortedProtocols.map((protocol) => (
                <div className="ea-protocol-row" key={protocol.protocolCode}>
                  <span>{relayProtocolLabel(protocol.protocolCode, messages)}</span>
                  <input
                    aria-label={messages.protocolBaseUrlFor.replace('{protocol}', relayProtocolLabel(protocol.protocolCode, messages))}
                    value={protocol.baseUrl}
                    maxLength={512}
                    disabled={busy}
                    placeholder="https://api.example.com/v1"
                    onChange={(event) => {
                      const next = event.target.value;
                      setProtocols((rows) => rows.map((row) => row.protocolCode === protocol.protocolCode ? { ...row, baseUrl: next } : row));
                    }}
                  />
                </div>
              ))}
            </fieldset>
            <fieldset className="ea-form-field ea-protocol-field ea-default-vendor-create-wide">
              <legend className="ea-form-label">{messages.supportedVendorsSelectLabel} <em aria-hidden="true">*</em></legend>
              {vendorsState === 'loading' ? <small>{messages.vendorLoading}</small> : null}
              {vendorsState === 'failed' ? (
                <div className="ea-inline-state">
                  <small>{messages.vendorLoadFailed}</small>
                  <button className="ea-button" type="button" disabled={busy} onClick={() => setVendorRevision((value) => value + 1)}>{messages.retry}</button>
                </div>
              ) : null}
              {vendorsState === 'ready' && vendorOptions.length === 0 ? <small>{messages.vendorEmpty}</small> : null}
              {vendorsState === 'ready' && vendorOptions.length > 0 ? (
                <div className="ea-protocol-options ea-relay-vendor-options">
                  {vendorOptions.map((vendor) => {
                    const checked = supportedVendorCodes.includes(vendor.code);
                    return (
                      <label key={vendor.code} className={`ea-protocol-option${checked ? ' is-checked' : ''}`}>
                        <input
                          type="checkbox"
                          checked={checked}
                          disabled={busy}
                          onChange={(event) => {
                            setSupportedVendorCodes((current) => (
                              event.target.checked
                                ? [...current, vendor.code]
                                : current.filter((code) => code !== vendor.code)
                            ));
                            setError(null);
                          }}
                        />
                        <span>{vendor.label === vendor.code ? vendor.code : `${vendor.label} (${vendor.code})`}</span>
                      </label>
                    );
                  })}
                </div>
              ) : null}
            </fieldset>
            <label className="ea-form-field">
              <span>{messages.accountNameLabel} <em aria-hidden="true">*</em></span>
              <input value={accountName} disabled={busy} maxLength={128} onChange={(event) => setAccountName(event.target.value)} />
            </label>
            <label className="ea-form-field">
              <span>{messages.apiKeyLabel} <em aria-hidden="true">*</em></span>
              <input type="password" autoComplete="new-password" value={apiKey} disabled={busy} placeholder={messages.apiKeyPlaceholder} onChange={(event) => setApiKey(event.target.value)} />
            </label>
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
        </div>
        <footer className="ea-default-vendor-create-footer">
          <button className="ea-button" type="button" disabled={busy} onClick={onClose}>{messages.cancel}</button>
          <button className="ea-button is-primary" type="submit" disabled={busy}>{busy ? messages.creating : messages.relayCreateAction}</button>
        </footer>
      </form>
    </EnterpriseAdminModal>
  );
}

function CreateDefaultVendorAccountDialog({
  service,
  rows,
  suppliers,
  groups,
  messages,
  onClose,
  onSaved,
}: {
  readonly service: EnterpriseAdminModelGroupsService;
  readonly rows: readonly DefaultVendorAccountRow[];
  readonly suppliers: readonly EnterpriseAdminUpstreamSupplier[];
  readonly groups: readonly EnterpriseAdminUpstreamAccountGroup[];
  readonly messages: ModelsPageMessages;
  readonly onClose: () => void;
  readonly onSaved: () => void;
}) {
  const titleId = useId();
  const accountNameRef = useRef<HTMLInputElement>(null);
  const candidates = useMemo(() => defaultVendorCreateCandidates(suppliers, rows), [rows, suppliers]);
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
        : messages.defaultAccountsVendorRequired);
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
          <label className="ea-form-field">
            <span>{messages.defaultAccountsVendorLabel}</span>
            <select value={draft.vendor} disabled={busy || candidates.length === 0} onChange={(event) => changeVendor(event.target.value)}>
              {candidates.map((option) => (
                <option key={option.vendor} value={option.vendor}>
                  {option.supplier.displayName.trim().length > 0 ? option.supplier.displayName : option.supplier.supplierName} ({option.vendor})
                </option>
              ))}
            </select>
            {candidates.length === 0 ? <small>{messages.defaultAccountsNoVendorCandidate}</small> : null}
          </label>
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
    </EnterpriseAdminModal>
  );
}
