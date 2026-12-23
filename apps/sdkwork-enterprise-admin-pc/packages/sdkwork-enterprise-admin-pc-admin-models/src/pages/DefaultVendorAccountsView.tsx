import { useCallback, useEffect, useId, useMemo, useRef, useState, type FormEvent } from 'react';
import { EnterpriseAdminModal } from '../components/EnterpriseAdminModal.tsx';
import type { ModelsPageMessages } from '../i18n/index.ts';
import {
  type EnterpriseAdminAccountGroupMember,
  type EnterpriseAdminAccountGroupMemberCommand,
  type EnterpriseAdminAccountGroupType,
  type EnterpriseAdminModelGroupsService,
  type EnterpriseAdminResourceVendor,
  type EnterpriseAdminSupplierAuthMethod,
  type EnterpriseAdminSupplierModelEntry,
  type EnterpriseAdminUpstreamAccount,
  type EnterpriseAdminUpstreamAccountGroup,
  type EnterpriseAdminUpstreamSupplier,
} from '../services/enterpriseAdminModelGroupsService.ts';
import { enterpriseAdminVendorDefaultBaseUrl } from '../services/enterpriseAdminVendorCatalog.ts';
import { formatModelEntryLines } from '../services/modelEntryLines.ts';
import { formatSaleMultiplier } from '../services/saleMultiplierFormat.ts';

/**
 * Default vendor accounts: each vendor's seeded upstream account whose account
 * code ends with `-default`. The list shows the vendor, the default account,
 * the vendor's 1.0x rate groups, the base URL and the membership-level
 * supported models; editing a vendor defaults the group to its 1.0x group.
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

/**
 * Supported-models editor for a default vendor membership, aligned with the
 * sdkwork-cloudrouter ModelSupportEditor (and the enterprise group editor):
 * pick a vendor from the catalog and its models for the group type are filled
 * in automatically; per-vendor cards hold removable model chips plus a
 * search/manual add row. An entry with no models means the whole vendor; an
 * empty entry list inherits the group configuration.
 */
function SupportedModelsEditor({
  service,
  messages,
  entries,
  groupType,
  busy,
  onChange,
}: {
  readonly service: EnterpriseAdminModelGroupsService;
  readonly messages: ModelsPageMessages;
  readonly entries: readonly EnterpriseAdminSupplierModelEntry[];
  readonly groupType: EnterpriseAdminAccountGroupType;
  readonly busy: boolean;
  readonly onChange: (entries: readonly EnterpriseAdminSupplierModelEntry[]) => void;
}) {
  const [resourceVendors, setResourceVendors] = useState<readonly EnterpriseAdminResourceVendor[]>([]);
  const [vendorModels, setVendorModels] = useState<Readonly<Record<string, readonly string[]>>>({});
  const [pickerVendor, setPickerVendor] = useState('');
  const [addingVendor, setAddingVendor] = useState(false);
  const [modelQuery, setModelQuery] = useState<Record<string, string>>({});

  useEffect(() => {
    const controller = new AbortController();
    void service.listResourceVendors(controller.signal).then((items) => {
      if (!controller.signal.aborted) setResourceVendors(items);
    }).catch(() => undefined);
    return () => controller.abort();
  }, [service]);

  const normalizedEntries = useMemo(() => normalizeSupportedEntries(entries), [entries]);
  const entryCodesKey = useMemo(
    () => normalizedEntries.map((entry) => entry.vendorCode).join('\u0000'),
    [normalizedEntries],
  );

  useEffect(() => {
    if (entryCodesKey === '') return undefined;
    let cancelled = false;
    void service.previewGroupModels(groupType, entryCodesKey.split('\u0000')).then((preview) => {
      if (cancelled) return;
      setVendorModels((current) => {
        const next: Record<string, readonly string[]> = { ...current };
        for (const entry of preview) next[entry.vendorCode.toLowerCase()] = entry.models;
        return next;
      });
    }).catch(() => undefined);
    return () => { cancelled = true; };
  }, [entryCodesKey, groupType, service]);

  const availableVendors = useMemo(() => {
    const codes = new Map<string, { code: string; label: string }>();
    for (const vendor of resourceVendors) codes.set(vendor.code.toLowerCase(), vendor);
    for (const entry of normalizedEntries) {
      const code = entry.vendorCode.trim();
      if (code !== '' && !codes.has(code.toLowerCase())) codes.set(code.toLowerCase(), { code, label: code });
    }
    const selected = new Set(normalizedEntries.map((entry) => entry.vendorCode.toLowerCase()));
    return [...codes.values()]
      .sort((left, right) => left.label.localeCompare(right.label))
      .map((vendor) => ({ ...vendor, selected: selected.has(vendor.code.toLowerCase()) }));
  }, [normalizedEntries, resourceVendors]);

  const addableVendors = availableVendors.filter((vendor) => !vendor.selected);
  const modelCount = normalizedEntries.reduce((sum, entry) => sum + (entry.models.length > 0
    ? entry.models.length
    : (vendorModels[entry.vendorCode.toLowerCase()]?.length ?? 1)), 0);

  const commit = (next: readonly EnterpriseAdminSupplierModelEntry[]): void => {
    onChange(normalizeSupportedEntries(next));
  };

  const addVendor = async (): Promise<void> => {
    const code = pickerVendor.trim();
    if (code === '' || addingVendor) return;
    setAddingVendor(true);
    try {
      const preview = await service.previewGroupModels(groupType, [code]);
      const models = preview.find((entry) => entry.vendorCode.toLowerCase() === code.toLowerCase())?.models ?? [];
      setVendorModels((current) => ({ ...current, [code.toLowerCase()]: models }));
      commit([...normalizedEntries, { vendorCode: code, models }]);
    } catch {
      commit([...normalizedEntries, { vendorCode: code, models: [] }]);
    } finally {
      setAddingVendor(false);
      setPickerVendor('');
    }
  };

  const addModels = (vendorCode: string, names: readonly string[]): void => {
    commit(normalizedEntries.map((entry) => (
      entry.vendorCode.toLowerCase() === vendorCode.toLowerCase()
        ? { ...entry, models: [...entry.models, ...names] }
        : entry
    )));
    setModelQuery((current) => ({ ...current, [vendorCode.toLowerCase()]: '' }));
  };

  const removeModel = (vendorCode: string, model: string): void => {
    commit(normalizedEntries.map((entry) => (
      entry.vendorCode.toLowerCase() === vendorCode.toLowerCase()
        ? { ...entry, models: entry.models.filter((item) => item.toLowerCase() !== model.toLowerCase()) }
        : entry
    )));
  };

  return (
    <div className="ea-group-access-panel">
      <p className="ea-group-access-hint">{messages.supportedModelsHint}</p>
      <div className="ea-group-vendor-picker">
        <select aria-label={messages.selectVendor} value={pickerVendor} disabled={busy || addingVendor || addableVendors.length === 0} onChange={(event) => setPickerVendor(event.target.value)}>
          <option value="">{addableVendors.length === 0 ? messages.noVendorsAvailable : messages.selectVendor}</option>
          {addableVendors.map((vendor) => <option key={vendor.code} value={vendor.code}>{vendor.label === vendor.code ? vendor.code : `${vendor.label} (${vendor.code})`}</option>)}
        </select>
        <button className="ea-button is-primary" type="button" disabled={busy || addingVendor || pickerVendor === ''} onClick={() => void addVendor()}>+ {messages.addVendor}</button>
      </div>
      <p className="ea-group-access-summary">{interpolateSupportedModels(messages.supportedModelsSummary, { vendors: normalizedEntries.length, models: modelCount })}</p>
      {normalizedEntries.length === 0 ? (
        <div className="ea-group-access-empty">{messages.supportedModelsEmpty}</div>
      ) : normalizedEntries.map((entry) => {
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
                <small>{entry.models.length > 0 ? interpolateSupportedModels(messages.modelCountText, { count: entry.models.length }) : messages.wholeVendor}</small>
              </div>
              <button type="button" className="ea-icon-button" aria-label={interpolateSupportedModels(messages.removeVendor, { vendor: entry.vendorCode })} disabled={busy} onClick={() => commit(normalizedEntries.filter((item) => item.vendorCode.toLowerCase() !== key))}>×</button>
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
                      <button type="button" aria-label={interpolateSupportedModels(messages.removeModel, { model })} disabled={busy} onClick={() => removeModel(entry.vendorCode, model)}>×</button>
                    </span>
                  ))}
                </div>
                <div className="ea-group-model-add">
                  <input
                    value={query}
                    placeholder={messages.addModelPlaceholder}
                    disabled={busy}
                    onChange={(event) => setModelQuery((current) => ({ ...current, [key]: event.target.value }))}
                    onKeyDown={(event) => {
                      if (event.key !== 'Enter') return;
                      event.preventDefault();
                      const names = parseSupportedModelNames(query);
                      if (names.length > 0) addModels(entry.vendorCode, names);
                    }}
                  />
                  <button className="ea-button" type="button" disabled={busy || query.trim() === ''} onClick={() => addModels(entry.vendorCode, parseSupportedModelNames(query))}>{messages.addModel}</button>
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
  readonly onSaved: (created: boolean) => void;
  readonly onError: (reason: unknown) => void;
}) {
  const [rows, setRows] = useState<readonly DefaultVendorAccountRow[]>([]);
  const [suppliers, setSuppliers] = useState<readonly EnterpriseAdminUpstreamSupplier[]>([]);
  const [state, setState] = useState<'loading' | 'ready' | 'failed'>('loading');
  const [revision, setRevision] = useState(0);
  const [membersByGroup, setMembersByGroup] = useState<Readonly<Record<string, readonly EnterpriseAdminAccountGroupMember[]>>>({});
  const [editorVendor, setEditorVendor] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const refresh = useCallback((): void => setRevision((value) => value + 1), []);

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

  const defaultGroups = useMemo(() => {
    const map: Record<string, EnterpriseAdminUpstreamAccountGroup | undefined> = {};
    for (const row of rows) map[row.vendor] = vendorOnePointZeroGroups(groups, row.vendor)[0];
    return map;
  }, [groups, rows]);

  useEffect(() => {
    if (state !== 'ready' || rows.length === 0) return undefined;
    const ids = [...new Set(rows
      .map((row) => defaultGroups[row.vendor]?.id)
      .filter((id): id is string => id !== undefined))];
    if (ids.length === 0) return undefined;
    let cancelled = false;
    void Promise.all(ids.map(async (id) => [id, await service.listMembers(id)] as const))
      .then((entries) => {
        if (cancelled) return;
        setMembersByGroup((previous) => {
          const next: Record<string, readonly EnterpriseAdminAccountGroupMember[]> = { ...previous };
          for (const [id, items] of entries) next[id] = items;
          return next;
        });
      })
      .catch((reason: unknown) => {
        if (!cancelled) onError(reason);
      });
    return () => { cancelled = true; };
  }, [defaultGroups, onError, rows, service, state]);

  const memberForRow = (row: DefaultVendorAccountRow): EnterpriseAdminAccountGroupMember | undefined => {
    const group = defaultGroups[row.vendor];
    if (group === undefined) return undefined;
    return membersByGroup[group.id]?.find((member) => member.accountId === row.account.id);
  };

  const columns = 6;
  return (
    <section className="ea-panel ea-table-panel">
      <div className="ea-table-toolbar">
        <span>{messages.defaultAccountsDescription}</span>
        <span className="ea-toolbar-spacer" />
        <button className="ea-button" type="button" disabled={state === 'loading'} onClick={refresh}>{messages.refresh}</button>
        <button className="ea-button is-primary" type="button" disabled={state !== 'ready'} onClick={() => setCreating(true)}>+ {messages.defaultAccountsCreate}</button>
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
              const group = defaultGroups[row.vendor];
              const member = memberForRow(row);
              const baseUrl = row.account.defaultBaseUrl ?? row.supplier?.defaultBaseUrl ?? '';
              return (
                <tr key={row.vendor}>
                  <td><strong>{row.vendor}</strong></td>
                  <td>
                    <strong>{row.account.accountName}</strong>
                    <br />
                    <small>{row.account.accountCode}</small>
                  </td>
                  <td>{group?.groupName ?? messages.defaultAccountsNoGroupHint}</td>
                  <td>{baseUrl === '' ? messages.notProvided : baseUrl}</td>
                  <td>
                    {member === undefined || member.supportedModels.length === 0
                      ? <small>{messages.memberSupportedModelsInherited}</small>
                      : <small>{formatModelEntryLines(member.supportedModels)}</small>}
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
            onSaved(false);
          }}
        />
      ) : null}
      {creating ? (
        <CreateDefaultVendorAccountDialog
          service={service}
          rows={rows}
          suppliers={suppliers}
          groups={groups}
          messages={messages}
          onClose={() => setCreating(false)}
          onSaved={() => {
            setCreating(false);
            refresh();
            onSaved(true);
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
  const [candidateGroups, setCandidateGroups] = useState<readonly EnterpriseAdminUpstreamAccountGroup[]>(
    () => vendorOnePointZeroGroups(groups, initialVendor),
  );
  const [groupId, setGroupId] = useState(() => candidateGroups[0]?.id ?? '');
  const [baseUrl, setBaseUrl] = useState(() => row?.account.defaultBaseUrl ?? '');
  const [supportedEntries, setSupportedEntries] = useState<readonly EnterpriseAdminSupplierModelEntry[]>([]);
  const [membersByGroup, setMembersByGroup] = useState<Readonly<Record<string, readonly EnterpriseAdminAccountGroupMember[]>>>({});
  const [modelsDirty, setModelsDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const vendorOptions = useMemo(() => rows.map((entry) => entry.vendor), [rows]);

  useEffect(() => {
    if (groupId === '' || membersByGroup[groupId] !== undefined) return undefined;
    const controller = new AbortController();
    let cancelled = false;
    void service.listMembers(groupId, controller.signal).then((items) => {
      if (cancelled) return;
      setMembersByGroup((previous) => ({ ...previous, [groupId]: items }));
    }).catch(() => undefined);
    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [groupId, membersByGroup, service]);

  const loadedMember = membersByGroup[groupId]?.find((entry) => entry.accountId === row?.account.id);
  const effectiveEntries = modelsDirty ? supportedEntries : (loadedMember?.supportedModels ?? []);
  const selectedGroup = candidateGroups.find((entry) => entry.id === groupId) ?? groups.find((entry) => entry.id === groupId);

  const changeVendor = (nextVendor: string): void => {
    const nextRow = rows.find((entry) => entry.vendor === nextVendor) ?? null;
    const nextGroups = vendorOnePointZeroGroups(groups, nextVendor);
    setVendor(nextVendor);
    setRow(nextRow);
    setCandidateGroups(nextGroups);
    setGroupId(nextGroups[0]?.id ?? '');
    setBaseUrl(nextRow?.account.defaultBaseUrl ?? '');
    setSupportedEntries([]);
    setModelsDirty(false);
    setError(null);
  };

  const changeGroup = (nextGroupId: string): void => {
    setGroupId(nextGroupId);
    setSupportedEntries([]);
    setModelsDirty(false);
    setError(null);
  };

  const submit = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();
    if (busy) return;
    setError(null);
    if (row === null) {
      setError(messages.defaultAccountsAccountMissing);
      return;
    }
    if (groupId === '') {
      setError(messages.defaultAccountsGroupRequired);
      return;
    }
    const parsedModels = normalizeSupportedEntries(effectiveEntries);
    const group = groups.find((entry) => entry.id === groupId);
    if (group === undefined) {
      setError(messages.defaultAccountsGroupRequired);
      return;
    }
    setBusy(true);
    try {
      const trimmedBaseUrl = baseUrl.trim();
      await service.updateAccount(row.account.id, row.account.version, {
        defaultBaseUrl: trimmedBaseUrl.length > 0 ? trimmedBaseUrl : null,
      });
      const members = await service.listMembers(groupId);
      const commands: EnterpriseAdminAccountGroupMemberCommand[] = members.map((member) => ({
        accountId: member.accountId,
        enabled: member.enabled,
        priority: member.priority,
        routingWeight: member.routingWeight,
        supportedModels: member.accountId === row.account.id ? parsedModels : member.supportedModels,
      }));
      if (!members.some((member) => member.accountId === row.account.id)) {
        commands.push({
          accountId: row.account.id,
          enabled: true,
          priority: 100,
          routingWeight: 100,
          supportedModels: parsedModels,
        });
      }
      await service.replaceMembers(groupId, group.version, commands);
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
              <label className="ea-form-field">
                <span>{messages.defaultAccountsGroupLabel}</span>
                <select value={groupId} disabled={busy || candidateGroups.length === 0} onChange={(event) => changeGroup(event.target.value)}>
                  {candidateGroups.length === 0 ? <option value="">{messages.defaultAccountsNoGroupHint}</option> : null}
                  {candidateGroups.map((option) => (
                    <option key={option.id} value={option.id}>{option.groupName} ×{formatSaleMultiplier(option.saleMultiplier)}</option>
                  ))}
                </select>
                {candidateGroups.length === 0 ? <small>{messages.defaultAccountsNoGroupHint}</small> : null}
              </label>
              <label className="ea-form-field">
                <span>{messages.defaultAccountsBaseUrlLabel}</span>
                <input value={baseUrl} disabled={busy} placeholder={messages.defaultAccountsBaseUrlPlaceholder} onChange={(event) => setBaseUrl(event.target.value)} />
              </label>
              <div className="ea-form-field">
                <span>{messages.defaultAccountsModelsLabel}</span>
                <SupportedModelsEditor
                  service={service}
                  messages={messages}
                  entries={effectiveEntries}
                  groupType={selectedGroup?.groupType ?? 'llm'}
                  busy={busy}
                  onChange={(next) => { setSupportedEntries(next); setModelsDirty(true); }}
                />
                <small>{messages.defaultAccountsModelsHint}</small>
              </div>
            </>
          )}
        </div>
        <footer className="ea-drawer-footer">
          <button className="ea-button" type="button" disabled={busy} onClick={onClose}>{messages.cancel}</button>
          <button className="ea-button is-primary" type="submit" disabled={busy || row === null}>{busy ? messages.saving : messages.save}</button>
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

/**
 * Group dropdown multi-select (shell `ea-multi-select` pattern, as in the
 * skills category picker): trigger shows the selected group names, the panel
 * lists every candidate 1.0x group with a checkbox, and selected groups are
 * also shown as removable tags below.
 */
function DefaultVendorGroupMultiSelect({
  options,
  selectedIds,
  busy,
  messages,
  onToggle,
}: {
  readonly options: readonly EnterpriseAdminUpstreamAccountGroup[];
  readonly selectedIds: readonly string[];
  readonly busy: boolean;
  readonly messages: ModelsPageMessages;
  readonly onToggle: (groupId: string, checked: boolean) => void;
}) {
  const labelId = useId();
  const panelId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return undefined;
    const onPointerDown = (event: MouseEvent): void => {
      if (rootRef.current !== null && event.target instanceof Node && !rootRef.current.contains(event.target)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    return () => document.removeEventListener('mousedown', onPointerDown);
  }, [open]);

  const nameById = useMemo(
    () => new Map(options.map((group) => [group.id, `${group.groupName} ×${formatSaleMultiplier(group.saleMultiplier)}`])),
    [options],
  );
  const selectedNames = selectedIds.map((id) => nameById.get(id) ?? id);

  return (
    <>
      <span id={labelId}>{messages.defaultAccountsGroupLabel} <em aria-hidden="true">*</em></span>
      <div
        className="ea-multi-select"
        ref={rootRef}
        onKeyDown={(event) => {
          if (event.key === 'Escape') {
            setOpen(false);
            triggerRef.current?.focus();
          }
        }}
      >
        <button
          ref={triggerRef}
          type="button"
          className={`ea-multi-select-trigger${selectedIds.length === 0 ? ' is-placeholder' : ''}`}
          aria-haspopup="listbox"
          aria-expanded={open}
          aria-controls={panelId}
          aria-labelledby={labelId}
          disabled={busy}
          onClick={() => setOpen((current) => !current)}
        >
          <span className="ea-multi-select-trigger-text">{selectedIds.length > 0 ? selectedNames.join(', ') : messages.defaultAccountsGroupPlaceholder}</span>
          <span className={`ea-multi-select-chevron${open ? ' is-open' : ''}`} aria-hidden="true">▾</span>
        </button>
        {open ? (
          <div id={panelId} className="ea-multi-select-panel" role="listbox" aria-multiselectable="true" aria-labelledby={labelId}>
            {options.length > 0 ? options.map((option) => (
              <label key={option.id} className="ea-multi-select-option" role="option" aria-selected={selectedIds.includes(option.id)}>
                <input type="checkbox" checked={selectedIds.includes(option.id)} disabled={busy} onChange={(event) => onToggle(option.id, event.currentTarget.checked)} />
                <span>{option.groupName} ×{formatSaleMultiplier(option.saleMultiplier)} · {defaultVendorGroupTypeLabel(option.groupType, messages)}</span>
              </label>
            )) : <p className="ea-multi-select-empty">{messages.defaultAccountsNoGroupHint}</p>}
          </div>
        ) : null}
      </div>
      {selectedIds.length > 0 ? (
        <div className="ea-multi-select-tags">
          {selectedIds.map((id) => (
            <span key={id} className="ea-multi-select-tag">
              <span>{nameById.get(id) ?? id}</span>
              <button type="button" aria-label={interpolateSupportedModels(messages.defaultAccountsRemoveGroup, { group: nameById.get(id) ?? id })} disabled={busy} onClick={() => onToggle(id, false)}>×</button>
            </span>
          ))}
        </div>
      ) : null}
    </>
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
                <DefaultVendorGroupMultiSelect
                  options={candidateGroups}
                  selectedIds={selectedGroupIds}
                  busy={busy}
                  messages={messages}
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
                      groupType={group.groupType}
                      busy={busy}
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
