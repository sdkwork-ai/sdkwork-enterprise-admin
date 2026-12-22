import { useCallback, useEffect, useId, useMemo, useState, type FormEvent } from 'react';
import { EnterpriseAdminModal } from '../components/EnterpriseAdminModal.tsx';
import type { ModelsPageMessages } from '../i18n/index.ts';
import {
  type EnterpriseAdminAccountGroupMember,
  type EnterpriseAdminAccountGroupMemberCommand,
  type EnterpriseAdminModelGroupsService,
  type EnterpriseAdminUpstreamAccount,
  type EnterpriseAdminUpstreamAccountGroup,
  type EnterpriseAdminUpstreamSupplier,
} from '../services/enterpriseAdminModelGroupsService.ts';
import { formatModelEntryLines, parseModelEntryLines } from '../services/modelEntryLines.ts';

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
  readonly onSaved: () => void;
  readonly onError: (reason: unknown) => void;
}) {
  const [rows, setRows] = useState<readonly DefaultVendorAccountRow[]>([]);
  const [state, setState] = useState<'loading' | 'ready' | 'failed'>('loading');
  const [revision, setRevision] = useState(0);
  const [membersByGroup, setMembersByGroup] = useState<Readonly<Record<string, readonly EnterpriseAdminAccountGroupMember[]>>>({});
  const [editorVendor, setEditorVendor] = useState<string | null>(null);
  const refresh = useCallback((): void => setRevision((value) => value + 1), []);

  useEffect(() => {
    const controller = new AbortController();
    let current = true;
    setState('loading');
    void (async (): Promise<readonly DefaultVendorAccountRow[]> => {
      const [accounts, suppliers] = await Promise.all([
        loadAllAccounts(service, controller.signal),
        loadAllSuppliers(service, controller.signal),
      ]);
      return buildDefaultVendorAccountRows(accounts, suppliers);
    })().then((next) => {
      if (!current || controller.signal.aborted) return;
      setRows(next);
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
            onSaved();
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
  const [modelsText, setModelsText] = useState('');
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
  const inheritedModelsText = loadedMember === undefined ? '' : formatModelEntryLines(loadedMember.supportedModels);
  const effectiveModelsText = modelsDirty ? modelsText : inheritedModelsText;

  const changeVendor = (nextVendor: string): void => {
    const nextRow = rows.find((entry) => entry.vendor === nextVendor) ?? null;
    const nextGroups = vendorOnePointZeroGroups(groups, nextVendor);
    setVendor(nextVendor);
    setRow(nextRow);
    setCandidateGroups(nextGroups);
    setGroupId(nextGroups[0]?.id ?? '');
    setBaseUrl(nextRow?.account.defaultBaseUrl ?? '');
    setModelsText('');
    setModelsDirty(false);
    setError(null);
  };

  const changeGroup = (nextGroupId: string): void => {
    setGroupId(nextGroupId);
    setModelsText('');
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
    const parsedModels = parseModelEntryLines(effectiveModelsText);
    if (parsedModels === null) {
      setError(messages.validationFailed);
      return;
    }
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
      className="ea-drawer"
      overlayClassName="ea-drawer-overlay"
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
                    <option key={option.id} value={option.id}>{option.groupName} ×{option.saleMultiplier || '1'}</option>
                  ))}
                </select>
                {candidateGroups.length === 0 ? <small>{messages.defaultAccountsNoGroupHint}</small> : null}
              </label>
              <label className="ea-form-field">
                <span>{messages.defaultAccountsBaseUrlLabel}</span>
                <input value={baseUrl} disabled={busy} placeholder={messages.defaultAccountsBaseUrlPlaceholder} onChange={(event) => setBaseUrl(event.target.value)} />
              </label>
              <label className="ea-form-field">
                <span>{messages.defaultAccountsModelsLabel}</span>
                <textarea value={effectiveModelsText} rows={4} disabled={busy} placeholder="openai=gpt-4o,gpt-4o-mini" onChange={(event) => { setModelsText(event.target.value); setModelsDirty(true); }} />
                <small>{messages.defaultAccountsModelsHint}</small>
              </label>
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
