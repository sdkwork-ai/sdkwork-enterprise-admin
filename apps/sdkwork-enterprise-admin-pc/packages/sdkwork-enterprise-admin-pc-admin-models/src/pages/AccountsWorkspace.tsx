import { useCallback, useEffect, useId, useMemo, useRef, useState, type FormEvent } from 'react';
import { showErrorToast, showSuccessToast } from '@sdkwork/enterprise-admin-pc-core';
import { EnterpriseAdminModal } from '../components/EnterpriseAdminModal.tsx';
import type { ModelsPageMessages } from '../i18n/index.ts';
import {
  type EnterpriseAdminAccountGroupMember,
  type EnterpriseAdminModelGroupsService,
  type EnterpriseAdminSupplierAuthMethod,
  type EnterpriseAdminUpstreamAccount,
  type EnterpriseAdminUpstreamAccountCommand,
  type EnterpriseAdminUpstreamAccountGroup,
  type EnterpriseAdminUpstreamSupplier,
} from '../services/enterpriseAdminModelGroupsService.ts';
import type { EnterpriseAdminModelsService } from '../services/enterpriseAdminModelsService.ts';
import {
  loadOfficialGroupInitializationPlan,
  type OfficialGroupInitializationPlan,
} from '../services/officialGroupInitialization.ts';
import { AccountGroupDialog } from './AccountGroupEditor.tsx';

type AccountEditorMode = 'create' | 'edit' | 'copy';
type AccountEditorState = { readonly mode: AccountEditorMode; readonly account: EnterpriseAdminUpstreamAccount | null };
type SelectionKey = string;

const ALL_ACCOUNTS = '__all__';
const UNGROUPED_ACCOUNTS = '__ungrouped__';
const ACCOUNT_PAGE_SIZES = [20, 50, 100] as const;

function format(template: string, values: Readonly<Record<string, string | number>>): string {
  return template.replace(/\{([a-zA-Z0-9_]+)\}/gu, (match, key: string) => {
    const value = values[key];
    return value === undefined ? match : String(value);
  });
}

function displayDecimal(value: string | null | undefined, fallback = '1'): string {
  const raw = value?.trim() ?? '';
  if (raw === '') return fallback;
  const parsed = Number(raw);
  if (!Number.isFinite(parsed)) return raw;
  return String(parsed);
}

function accountQuota(account: EnterpriseAdminUpstreamAccount): string {
  return account.quotaUsed ?? '0';
}

function statusLabel(account: EnterpriseAdminUpstreamAccount, messages: ModelsPageMessages): string {
  if (account.status === 'active' && account.healthStatus === 1) return messages.healthyStatus;
  return account.status === 'active' ? messages.statusActive : messages.statusInactive;
}

function commandFromForm(
  form: {
    accountName: string;
    accountCode: string;
    supplierId: string;
    authMethodCode: string;
    contractCostMultiplier: string;
    quotaLimit: string;
    rpmLimit: string;
    timeoutMs: string;
    status: 'active' | 'inactive';
    mockEnabled: boolean;
    defaultBaseUrl: string;
    apiKey: string;
  },
  mode: AccountEditorMode,
  messages: ModelsPageMessages,
): EnterpriseAdminUpstreamAccountCommand | null {
  if (form.accountName.trim() === '') return null;
  if (form.supplierId.trim() === '') return null;
  if (form.authMethodCode.trim() === '') return null;
  const multiplier = Number(form.contractCostMultiplier);
  if (!Number.isFinite(multiplier) || multiplier <= 0) return null;
  const timeout = form.timeoutMs.trim();
  const parsedTimeout = timeout === '' ? undefined : Number(timeout);
  if (parsedTimeout !== undefined && (!Number.isSafeInteger(parsedTimeout) || parsedTimeout < 0)) return null;
  return {
    accountName: form.accountName.trim(),
    ...(mode !== 'edit' && form.accountCode.trim() !== '' ? { accountCode: form.accountCode.trim() } : {}),
    supplierId: form.supplierId,
    authMethodCode: form.authMethodCode,
    contractCostMultiplier: form.contractCostMultiplier.trim(),
    quotaLimit: form.quotaLimit.trim() === '' ? null : form.quotaLimit.trim(),
    rpmLimit: form.rpmLimit.trim() === '' ? null : form.rpmLimit.trim(),
    ...(parsedTimeout !== undefined ? { timeoutMs: parsedTimeout } : {}),
    status: form.status,
    mockEnabled: form.mockEnabled,
    defaultBaseUrl: form.defaultBaseUrl.trim() === '' ? null : form.defaultBaseUrl.trim(),
    ...(form.apiKey.trim() !== '' ? { apiKey: form.apiKey.trim() } : {}),
  };
}

function AccountEditorDialog({
  service,
  mode,
  account,
  suppliers,
  groups,
  selectedGroupId,
  messages,
  onClose,
  onSubmit,
}: {
  readonly service: EnterpriseAdminModelGroupsService;
  readonly mode: AccountEditorMode;
  readonly account: EnterpriseAdminUpstreamAccount | null;
  readonly suppliers: readonly EnterpriseAdminUpstreamSupplier[];
  readonly groups: readonly EnterpriseAdminUpstreamAccountGroup[];
  readonly selectedGroupId: string | null;
  readonly messages: ModelsPageMessages;
  readonly onClose: () => void;
  readonly onSubmit: (command: EnterpriseAdminUpstreamAccountCommand, groupId: string) => Promise<void>;
}) {
  const titleId = useId();
  const nameRef = useRef<HTMLInputElement>(null);
  const editing = mode === 'edit';
  const [accountName, setAccountName] = useState(() => (
    account === null
      ? ''
      : mode === 'copy'
        ? `${account.accountName}${messages.accountCopyNameSuffix}`
        : account.accountName
  ));
  const [accountCode, setAccountCode] = useState('');
  const [supplierId, setSupplierId] = useState(account?.supplierId ?? suppliers[0]?.id ?? '');
  const [authMethods, setAuthMethods] = useState<readonly EnterpriseAdminSupplierAuthMethod[]>([]);
  const [authMethodCode, setAuthMethodCode] = useState(account?.authMethodCode ?? '');
  const [contractCostMultiplier, setContractCostMultiplier] = useState(() => displayDecimal(account?.contractCostMultiplier));
  const [quotaLimit, setQuotaLimit] = useState(account?.quotaLimit ?? '');
  const [rpmLimit, setRpmLimit] = useState(account?.rpmLimit ?? '');
  const [timeoutMs, setTimeoutMs] = useState(account?.timeoutMs === null || account?.timeoutMs === undefined ? '120000' : String(account.timeoutMs));
  const [status, setStatus] = useState<'active' | 'inactive'>(account?.status ?? 'active');
  const [mockEnabled, setMockEnabled] = useState(account?.mockEnabled ?? false);
  const [defaultBaseUrl, setDefaultBaseUrl] = useState(account?.defaultBaseUrl ?? '');
  const [apiKey, setApiKey] = useState('');
  const [groupId, setGroupId] = useState(selectedGroupId ?? groups[0]?.id ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const selectedAuthMethod = authMethods.find((method) => method.code === authMethodCode);
  const apiKeyApplicable = selectedAuthMethod === undefined || selectedAuthMethod.type === 'api_key';

  useEffect(() => {
    const firstSupplierId = suppliers[0]?.id;
    if (supplierId === '' && firstSupplierId !== undefined) setSupplierId(firstSupplierId);
  }, [supplierId, suppliers]);

  useEffect(() => {
    if (supplierId === '') {
      setAuthMethods([]);
      return undefined;
    }
    let cancelled = false;
    void service.listSupplierAuthMethods(supplierId).then((items) => {
      if (cancelled) return;
      const effective = items.length > 0 ? items : [{ id: 'fallback-api-key', code: 'api_key', name: 'API Key', type: 'api_key' as const, status: 1 }];
      setAuthMethods(effective);
      setAuthMethodCode((current) => (
        effective.some((method) => method.code === current)
          ? current
          : account?.supplierId === supplierId
            ? account.authMethodCode
            : effective.find((method) => method.type === 'api_key')?.code ?? effective[0]?.code ?? ''
      ));
    }).catch(() => {
      if (cancelled) return;
      const fallback = [{ id: 'fallback-api-key', code: 'api_key', name: 'API Key', type: 'api_key' as const, status: 1 }];
      setAuthMethods(fallback);
      setAuthMethodCode((current) => current || 'api_key');
    });
    return () => { cancelled = true; };
  }, [account, service, supplierId]);

  const submit = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();
    if (busy) return;
    setError(null);
    if (!editing && groupId === '') {
      setError(messages.accountGroupRequired);
      return;
    }
    const command = commandFromForm({
      accountName, accountCode, supplierId, authMethodCode, contractCostMultiplier, quotaLimit,
      rpmLimit, timeoutMs, status, mockEnabled, defaultBaseUrl, apiKey,
    }, mode, messages);
    if (command === null) {
      setError(accountName.trim() === ''
        ? messages.accountNameRequired
        : supplierId === ''
          ? messages.accountSupplierRequired
          : authMethodCode === ''
            ? messages.accountAuthRequired
            : messages.accountCostRequired);
      return;
    }
    setBusy(true);
    try {
      await onSubmit(command, groupId);
    } catch (reason: unknown) {
      setError(reason instanceof Error && reason.message.trim() !== '' ? reason.message : messages.operationFailed);
    } finally {
      setBusy(false);
    }
  };

  return (
    <EnterpriseAdminModal
      role="dialog"
      labelledBy={titleId}
      className="ea-account-editor"
      overlayClassName="ea-account-editor-overlay"
      busy={busy}
      initialFocusRef={nameRef}
      onClose={onClose}
    >
      <header className="ea-account-editor-header">
        <h2 id={titleId}>
          {mode === 'copy' ? messages.copyAccountTitle : editing ? messages.editAccountTitle : messages.createAccountTitle}
        </h2>
        <button className="ea-icon-button" type="button" aria-label={messages.close} disabled={busy} onClick={onClose}>×</button>
      </header>
      <form className="ea-account-editor-form" onSubmit={(event) => void submit(event)}>
        <div className="ea-account-editor-body">
          {error !== null ? <div className="ea-message is-error" role="alert">{error}</div> : null}
          <div className="ea-account-editor-grid">
            <label className="ea-form-field">
              <span>{messages.accountNameLabel} <em aria-hidden="true">*</em></span>
              <input ref={nameRef} value={accountName} required disabled={busy} onChange={(event) => setAccountName(event.target.value)} />
            </label>
            {!editing ? (
              <label className="ea-form-field">
                <span>{messages.accountCodeLabel}</span>
                <input value={accountCode} disabled={busy} onChange={(event) => setAccountCode(event.target.value)} />
                <small>{messages.accountCodeHint}</small>
              </label>
            ) : null}
            <label className="ea-form-field">
              <span>{messages.accountSupplierLabel} <em aria-hidden="true">*</em></span>
              <select value={supplierId} required disabled={busy || editing} onChange={(event) => setSupplierId(event.target.value)}>
                <option value="">{messages.selectSupplier}</option>
                {suppliers.map((supplier) => (
                  <option key={supplier.id} value={supplier.id}>{supplier.displayName || supplier.supplierName} ({supplier.supplierCode})</option>
                ))}
              </select>
            </label>
            <label className="ea-form-field">
              <span>{messages.accountAuthMethodLabel} <em aria-hidden="true">*</em></span>
              <select value={authMethodCode} required disabled={busy || authMethods.length === 0} onChange={(event) => setAuthMethodCode(event.target.value)}>
                <option value="">{messages.selectAuthMethod}</option>
                {authMethods.map((method) => <option key={method.id} value={method.code}>{method.name}</option>)}
                {authMethodCode !== '' && !authMethods.some((method) => method.code === authMethodCode) ? <option value={authMethodCode}>{authMethodCode}</option> : null}
              </select>
              {authMethods.length === 0 ? <small>{messages.noAuthMethods}</small> : null}
            </label>
            {apiKeyApplicable ? (
              <label className="ea-form-field">
                <span>{messages.apiKeyLabel} {!editing ? <em aria-hidden="true">*</em> : null}</span>
                <input type="password" value={apiKey} autoComplete="new-password" required={!editing} disabled={busy} placeholder={editing ? messages.apiKeyRotatePlaceholder : messages.apiKeyPlaceholder} onChange={(event) => setApiKey(event.target.value)} />
              </label>
            ) : null}
            {!editing ? (
              <label className="ea-form-field">
                <span>{messages.accountGroupLabel} <em aria-hidden="true">*</em></span>
                <select value={groupId} required disabled={busy} onChange={(event) => setGroupId(event.target.value)}>
                  <option value="">{messages.selectAccountGroup}</option>
                  {groups.map((group) => <option key={group.id} value={group.id}>{group.groupName} ×{displayDecimal(group.saleMultiplier)}</option>)}
                </select>
              </label>
            ) : null}
            <label className="ea-form-field">
              <span>{messages.accountCostMultiplierLabel} <em aria-hidden="true">*</em></span>
              <input type="number" min="0" step="0.000001" value={contractCostMultiplier} required disabled={busy} onChange={(event) => setContractCostMultiplier(event.target.value)} />
            </label>
            <label className="ea-form-field">
              <span>{messages.quotaLimitLabel}</span>
              <input type="number" min="0" step="0.000001" value={quotaLimit} disabled={busy} onChange={(event) => setQuotaLimit(event.target.value)} />
            </label>
            <label className="ea-form-field">
              <span>{messages.rpmLimitLabel}</span>
              <input type="number" min="0" step="1" value={rpmLimit} disabled={busy} onChange={(event) => setRpmLimit(event.target.value)} />
            </label>
            <label className="ea-form-field">
              <span>{messages.timeoutMsLabel}</span>
              <input type="number" min="0" value={timeoutMs} disabled={busy} onChange={(event) => setTimeoutMs(event.target.value)} />
            </label>
            <label className="ea-form-field">
              <span>{messages.statusLabel}</span>
              <select value={status} disabled={busy} onChange={(event) => setStatus(event.target.value === 'inactive' ? 'inactive' : 'active')}>
                <option value="active">{messages.statusActive}</option>
                <option value="inactive">{messages.statusInactive}</option>
              </select>
            </label>
            <label className="ea-form-field ea-account-editor-wide">
              <span>{messages.defaultBaseUrlLabel}</span>
              <input value={defaultBaseUrl} disabled={busy} placeholder={messages.defaultBaseUrlPlaceholder} onChange={(event) => setDefaultBaseUrl(event.target.value)} />
            </label>
            <label className="ea-form-field ea-account-editor-wide">
              <span>{messages.mockEnabledLabel}</span>
              <span className="ea-account-mock-option">
                <input type="checkbox" checked={mockEnabled} disabled={busy} onChange={(event) => setMockEnabled(event.target.checked)} />
                <small>{messages.mockEnabledHint}</small>
              </span>
            </label>
          </div>
        </div>
        <footer className="ea-account-editor-footer">
          <button className="ea-button" type="button" disabled={busy} onClick={onClose}>{messages.cancel}</button>
          <button className="ea-button is-primary" type="submit" disabled={busy}>
            {busy ? messages.saving : editing ? messages.save : messages.createAccountAction}
          </button>
        </footer>
      </form>
    </EnterpriseAdminModal>
  );
}

function CostMultiplierDialog({
  service,
  account,
  messages,
  onClose,
  onSaved,
}: {
  readonly service: EnterpriseAdminModelGroupsService;
  readonly account: EnterpriseAdminUpstreamAccount;
  readonly messages: ModelsPageMessages;
  readonly onClose: () => void;
  readonly onSaved: () => void;
}) {
  const titleId = useId();
  const [value, setValue] = useState(() => displayDecimal(account.contractCostMultiplier));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const submit = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();
    if (busy) return;
    const parsed = Number(value);
    if (!Number.isFinite(parsed) || parsed <= 0) {
      setError(messages.accountCostRequired);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await service.updateAccount(account.id, account.version, { contractCostMultiplier: value.trim() });
      onSaved();
    } catch (reason: unknown) {
      setError(reason instanceof Error && reason.message.trim() !== '' ? reason.message : messages.operationFailed);
    } finally {
      setBusy(false);
    }
  };
  return (
    <EnterpriseAdminModal role="dialog" labelledBy={titleId} busy={busy} onClose={onClose}>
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
            <input type="number" min="0" step="0.000001" value={value} disabled={busy} onChange={(event) => setValue(event.target.value)} />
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

function ConfirmAccountDelete({
  account,
  busy,
  messages,
  onClose,
  onConfirm,
}: {
  readonly account: EnterpriseAdminUpstreamAccount;
  readonly busy: boolean;
  readonly messages: ModelsPageMessages;
  readonly onClose: () => void;
  readonly onConfirm: () => void;
}) {
  const titleId = useId();
  return (
    <EnterpriseAdminModal role="alertdialog" labelledBy={titleId} busy={busy} onClose={onClose}>
      <header className="ea-drawer-header">
        <h2 id={titleId}>{messages.deleteAccountTitle}</h2>
      </header>
      <div className="ea-drawer-body">
        <p>{format(messages.deleteAccountHint, { name: account.accountName })}</p>
      </div>
      <footer className="ea-drawer-footer">
        <button className="ea-button" type="button" disabled={busy} onClick={onClose}>{messages.cancel}</button>
        <button className="ea-button is-danger" type="button" disabled={busy} onClick={onConfirm}>{busy ? messages.deleting : messages.delete}</button>
      </footer>
    </EnterpriseAdminModal>
  );
}

export function AccountsWorkspace({
  service,
  modelsService,
  groups,
  groupsState,
  messages,
  onRetryGroups,
  onGroupChanged,
}: {
  readonly service: EnterpriseAdminModelGroupsService;
  readonly modelsService: EnterpriseAdminModelsService;
  readonly groups: readonly EnterpriseAdminUpstreamAccountGroup[];
  readonly groupsState: 'loading' | 'ready' | 'failed';
  readonly messages: ModelsPageMessages;
  readonly onRetryGroups: () => void;
  readonly onGroupChanged: () => void;
}) {
  const [accounts, setAccounts] = useState<readonly EnterpriseAdminUpstreamAccount[]>([]);
  const [total, setTotal] = useState(0);
  const [memberships, setMemberships] = useState<Readonly<Record<string, readonly EnterpriseAdminAccountGroupMember[]>>>({});
  const [suppliers, setSuppliers] = useState<readonly EnterpriseAdminUpstreamSupplier[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [appliedQuery, setAppliedQuery] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState<number>(20);
  const [selectedKey, setSelectedKey] = useState<SelectionKey>(ALL_ACCOUNTS);
  const [groupQuery, setGroupQuery] = useState('');
  const [revision, setRevision] = useState(0);
  const [editor, setEditor] = useState<AccountEditorState | null>(null);
  const [groupEditor, setGroupEditor] = useState<EnterpriseAdminUpstreamAccountGroup | null | undefined>(undefined);
  const [deleteTarget, setDeleteTarget] = useState<EnterpriseAdminUpstreamAccount | null>(null);
  const [costTarget, setCostTarget] = useState<EnterpriseAdminUpstreamAccount | null>(null);
  const [busy, setBusy] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [initOpen, setInitOpen] = useState(false);
  const [initLoading, setInitLoading] = useState(false);
  const [initPlan, setInitPlan] = useState<OfficialGroupInitializationPlan | null>(null);
  const [initError, setInitError] = useState<string | null>(null);
  const [initRunning, setInitRunning] = useState(false);
  const [initProgress, setInitProgress] = useState({ done: 0, total: 0 });
  const [initResult, setInitResult] = useState<{ readonly created: number; readonly failures: readonly { readonly name: string; readonly message: string }[] } | null>(null);

  const reload = useCallback((): void => setRevision((value) => value + 1), []);

  useEffect(() => {
    const controller = new AbortController();
    let current = true;
    setLoading(true);
    setLoadError(null);
    void Promise.all([
      service.listAccounts({
        page,
        pageSize,
        ...(appliedQuery.trim() === '' ? {} : { keyword: appliedQuery.trim() }),
        signal: controller.signal,
      }),
      service.listSuppliers({ page: 1, pageSize: 200 }),
      Promise.all(groups.map((group) => service.listMembers(group.id, controller.signal).then((items) => [group.id, items] as const))),
    ]).then(([accountPage, supplierPage, membershipEntries]) => {
      if (!current || controller.signal.aborted) return;
      setAccounts(accountPage.items);
      setTotal(accountPage.total);
      setSuppliers(supplierPage.items);
      setMemberships(Object.fromEntries(membershipEntries));
    }).catch((reason: unknown) => {
      if (!current || controller.signal.aborted) return;
      setLoadError(reason instanceof Error && reason.message.trim() !== '' ? reason.message : messages.operationFailed);
    }).finally(() => {
      if (current && !controller.signal.aborted) setLoading(false);
    });
    return () => {
      current = false;
      controller.abort();
    };
  }, [appliedQuery, groups, messages.operationFailed, page, pageSize, revision, service]);

  useEffect(() => {
    setPage(1);
  }, [selectedKey, appliedQuery]);

  const groupedAccountIds = useMemo(() => {
    const ids = new Set<string>();
    for (const items of Object.values(memberships)) {
      for (const member of items) ids.add(member.accountId);
    }
    return ids;
  }, [memberships]);

  const visibleAccounts = useMemo(() => {
    if (selectedKey === ALL_ACCOUNTS) return accounts;
    if (selectedKey === UNGROUPED_ACCOUNTS) return accounts.filter((account) => !groupedAccountIds.has(account.id));
    const ids = new Set((memberships[selectedKey] ?? []).map((member) => member.accountId));
    return accounts.filter((account) => ids.has(account.id));
  }, [accounts, groupedAccountIds, memberships, selectedKey]);

  const filteredGroups = useMemo(() => {
    const keyword = groupQuery.trim().toLowerCase();
    if (keyword === '') return groups;
    return groups.filter((group) => group.groupName.toLowerCase().includes(keyword) || group.groupCode.toLowerCase().includes(keyword));
  }, [groupQuery, groups]);

  const selectedGroup = selectedKey !== ALL_ACCOUNTS && selectedKey !== UNGROUPED_ACCOUNTS
    ? groups.find((group) => group.id === selectedKey) ?? null
    : null;
  const selectedLabel = selectedKey === ALL_ACCOUNTS
    ? messages.allAccounts
    : selectedKey === UNGROUPED_ACCOUNTS
      ? messages.ungroupedAccounts
      : selectedGroup?.groupName ?? messages.allAccounts;
  const selectedCount = selectedKey === ALL_ACCOUNTS
    ? total
    : selectedKey === UNGROUPED_ACCOUNTS
      ? Math.max(0, total - groupedAccountIds.size)
      : selectedGroup === null
        ? 0
        : memberships[selectedGroup.id]?.length ?? 0;
  const visibleCount = selectedKey === ALL_ACCOUNTS ? total : visibleAccounts.length;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const pageStart = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const pageEnd = total === 0 ? 0 : Math.min(total, page * pageSize);

  const notify = (message: string): void => { showSuccessToast(message); };
  const notifyError = (reason: unknown): void => {
    showErrorToast(messages.operationFailed, reason instanceof Error && reason.message.trim() !== '' ? reason.message : messages.operationFailed);
  };
  const refreshAll = (): void => {
    reload();
    onGroupChanged();
  };

  const toggleStatus = async (account: EnterpriseAdminUpstreamAccount): Promise<void> => {
    if (busyId !== null) return;
    setBusyId(account.id);
    try {
      await service.updateAccount(account.id, account.version, { status: account.status === 'active' ? 'inactive' : 'active' });
      notify(messages.accountStatusSuccess);
      refreshAll();
    } catch (reason) {
      notifyError(reason);
    } finally {
      setBusyId(null);
    }
  };

  const submitAccount = async (command: EnterpriseAdminUpstreamAccountCommand, groupId: string): Promise<void> => {
    if (editor === null) return;
    if (editor.mode === 'edit' && editor.account !== null) {
      await service.updateAccount(editor.account.id, editor.account.version, command);
      notify(messages.accountUpdatedSuccess);
      setEditor(null);
      refreshAll();
      return;
    }
    const created = await service.createAccount(command);
    const group = groups.find((item) => item.id === groupId);
    if (group !== undefined) {
      try {
        const members = await service.listMembers(group.id);
        const items = members.map((member) => ({
          accountId: member.accountId,
          enabled: member.enabled,
          priority: member.priority,
          routingWeight: member.routingWeight,
        }));
        if (!items.some((member) => member.accountId === created.id)) {
          items.push({ accountId: created.id, enabled: true, priority: 100, routingWeight: 100 });
        }
        await service.replaceMembers(group.id, group.version, items);
      } catch (reason) {
        setEditor(null);
        refreshAll();
        throw reason;
      }
    }
    notify(editor.mode === 'copy' ? messages.accountCreatedSuccess : messages.accountCreatedSuccess);
    setEditor(null);
    refreshAll();
  };

  const confirmDelete = async (): Promise<void> => {
    if (deleteTarget === null || busy) return;
    setBusy(true);
    try {
      for (const group of groups) {
        if (!(memberships[group.id] ?? []).some((member) => member.accountId === deleteTarget.id)) continue;
        const members = await service.listMembers(group.id);
        const remaining = members.filter((member) => member.accountId !== deleteTarget.id).map((member) => ({
          accountId: member.accountId,
          enabled: member.enabled,
          priority: member.priority,
          routingWeight: member.routingWeight,
        }));
        await service.replaceMembers(group.id, group.version, remaining);
      }
      await service.deleteAccount(deleteTarget.id, deleteTarget.version);
      setDeleteTarget(null);
      notify(messages.accountDeletedSuccess);
      refreshAll();
    } catch (reason) {
      notifyError(reason);
      setDeleteTarget(null);
    } finally {
      setBusy(false);
    }
  };

  const prepareInitialization = async (): Promise<void> => {
    setInitLoading(true);
    setInitError(null);
    setInitPlan(null);
    setInitResult(null);
    setInitProgress({ done: 0, total: 0 });
    try {
      const plan = await loadOfficialGroupInitializationPlan({
        modelsService,
        existingGroups: groups,
        copy: {
          modalityLabels: {
            llm: messages.officialModalityLlm,
            image: messages.officialModalityImage,
            video: messages.officialModalityVideo,
            audio: messages.officialModalityAudio,
            music: messages.officialModalityMusic,
            other: messages.officialModalityOther,
          },
          groupNameTemplate: messages.officialGroupName,
          descriptionTemplate: messages.officialGroupDescription,
        },
      });
      setInitPlan(plan);
    } catch (reason) {
      setInitError(reason instanceof Error && reason.message.trim() !== '' ? reason.message : messages.initializeGroupsLoadFailed);
    } finally {
      setInitLoading(false);
    }
  };

  const openInitialization = (): void => {
    setInitOpen(true);
    void prepareInitialization();
  };

  const runInitialization = async (): Promise<void> => {
    if (initPlan === null || initRunning) return;
    const items = initPlan.planned;
    if (items.length === 0) return;
    setInitRunning(true);
    setInitError(null);
    setInitResult(null);
    setInitProgress({ done: 0, total: items.length });
    let nextIndex = 0;
    let done = 0;
    let created = 0;
    const failures: { readonly name: string; readonly message: string }[] = [];
    const worker = async (): Promise<void> => {
      for (;;) {
        const index = nextIndex;
        nextIndex += 1;
        const item = items[index];
        if (item === undefined) return;
        try {
          await service.createAccountGroup(item.command);
          created += 1;
        } catch (reason: unknown) {
          failures.push({
            name: item.groupName,
            message: reason instanceof Error && reason.message.trim() !== '' ? reason.message : messages.operationFailed,
          });
        }
        done += 1;
        setInitProgress({ done, total: items.length });
      }
    };
    await Promise.all(Array.from({ length: Math.min(4, items.length) }, () => worker()));
    setInitRunning(false);
    setInitResult({ created, failures });
    refreshAll();
    if (failures.length === 0) {
      notify(format(messages.initializeGroupsSuccess, { count: created }));
    } else {
      showErrorToast(messages.operationFailed, format(messages.initializeGroupsPartial, { created, failed: failures.length }));
    }
  };

  return (
    <div className="ea-accounts-workspace">
      <aside className="ea-panel ea-accounts-sidebar">
        <div className="ea-accounts-sidebar-head">
          <strong>{messages.accountsPanelTitle}</strong>
          <div className="ea-accounts-sidebar-actions">
            <button type="button" className="ea-button ea-init-groups-button" disabled={groupsState !== 'ready' || initRunning} onClick={openInitialization}>{messages.initializeGroups}</button>
            <button type="button" className="ea-icon-button" aria-label={messages.createGroup} title={messages.createGroup} disabled={groupsState === 'loading'} onClick={() => setGroupEditor(null)}>＋</button>
          </div>
        </div>
        <label className="ea-search-field">
          <input value={groupQuery} aria-label={messages.groupSearchTitle} placeholder={messages.groupSearchTitle} onChange={(event) => setGroupQuery(event.target.value)} />
        </label>
        <div className="ea-account-group-list">
          <button type="button" className={`ea-account-group-item${selectedKey === ALL_ACCOUNTS ? ' is-active' : ''}`} aria-pressed={selectedKey === ALL_ACCOUNTS} onClick={() => setSelectedKey(ALL_ACCOUNTS)}>
            <strong>{messages.allAccounts}</strong>
            <span>{format(messages.accountCount, { count: total })}</span>
          </button>
          <button type="button" className={`ea-account-group-item${selectedKey === UNGROUPED_ACCOUNTS ? ' is-active' : ''}`} aria-pressed={selectedKey === UNGROUPED_ACCOUNTS} onClick={() => setSelectedKey(UNGROUPED_ACCOUNTS)}>
            <strong>{messages.ungroupedAccounts}</strong>
            <span>{format(messages.accountCount, { count: Math.max(0, total - groupedAccountIds.size) })}</span>
          </button>
          {groupsState === 'loading' ? (
            <div className="ea-table-state is-loading"><strong>{messages.groupsLoading}</strong></div>
          ) : groupsState === 'failed' ? (
            <div className="ea-table-state" role="alert"><strong>{messages.groupsLoadFailed}</strong><button className="ea-button" type="button" onClick={onRetryGroups}>{messages.retry}</button></div>
          ) : filteredGroups.length === 0 ? (
            <div className="ea-table-state"><strong>{groupQuery.trim() === '' ? messages.groupsEmpty : messages.noResults}</strong></div>
          ) : filteredGroups.map((group) => (
            <div className="ea-account-group-card-wrap" key={group.id}>
              <button type="button" className={`ea-account-group-item is-card${selectedKey === group.id ? ' is-active' : ''}`} aria-pressed={selectedKey === group.id} onClick={() => setSelectedKey(group.id)}>
                <span className="ea-account-group-card-main">
                  <strong>{group.groupName}</strong>
                  <small>{group.groupCode}</small>
                </span>
                <span className="ea-account-group-card-meta">
                  <small>{messages.saleMultiplierLabel} ×{displayDecimal(group.saleMultiplier)}</small>
                  <span>{format(messages.accountCount, { count: memberships[group.id]?.length ?? 0 })}</span>
                </span>
              </button>
              <button
                type="button"
                className="ea-account-group-edit-button"
                title={messages.editGroupAction}
                aria-label={`${messages.editGroupAction} ${group.groupName}`}
                onClick={() => setGroupEditor(group)}
              >
                ✎
              </button>
            </div>
          ))}
        </div>
      </aside>
      <section className="ea-panel ea-accounts-main">
        <div className="ea-accounts-toolbar">
          <form className="ea-accounts-search" onSubmit={(event) => { event.preventDefault(); setAppliedQuery(query); setPage(1); }}>
            <input value={query} aria-label={messages.accountSearchPlaceholder} placeholder={messages.accountSearchPlaceholder} onChange={(event) => setQuery(event.target.value)} />
            <button type="submit" className="ea-button is-primary" aria-label={messages.search}>{messages.search}</button>
          </form>
          <span className="ea-toolbar-spacer" />
          <button type="button" className="ea-button" disabled={loading} onClick={refreshAll}>{loading ? messages.loading : messages.refresh}</button>
          <button type="button" className="ea-button is-primary" disabled={groups.length === 0 || groupsState === 'loading' || suppliers.length === 0} onClick={() => setEditor({ mode: 'create', account: null })}>+ {messages.createAccount}</button>
        </div>
        <div className="ea-accounts-breadcrumb">
          <span>{messages.accountsPanelTitle}</span>
          <i aria-hidden="true">›</i>
          <strong>{selectedLabel}</strong>
          <span>{format(messages.accountCount, { count: visibleCount })}</span>
        </div>
        {loadError !== null ? <div className="ea-message is-error" role="alert">{loadError}</div> : null}
        <div className="ea-table-scroll ea-accounts-table-wrap">
          <table className="ea-table ea-accounts-table">
            <thead>
              <tr>
                <th>{messages.accountColumn}</th>
                <th>{messages.supplierColumn}</th>
                <th>{messages.authMethodColumn}</th>
                <th>{messages.costMultiplierColumn}</th>
                <th>{messages.quotaColumn}</th>
                <th>{messages.status}</th>
                <th>{messages.actions}</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={7}><div className="ea-table-state is-loading"><strong>{messages.accountsLoading}</strong></div></td></tr>
              ) : loadError !== null ? (
                <tr><td colSpan={7}><div className="ea-table-state" role="alert"><strong>{messages.accountsLoadFailed}</strong><button type="button" className="ea-button" onClick={reload}>{messages.retry}</button></div></td></tr>
              ) : visibleAccounts.length === 0 ? (
                <tr><td colSpan={7}><div className="ea-table-state"><strong>{appliedQuery === '' && selectedKey === ALL_ACCOUNTS ? messages.accountsEmptyTitle : messages.accountNoMatch}</strong><p>{appliedQuery === '' && selectedKey === ALL_ACCOUNTS ? messages.accountsEmptyHint : messages.accountNoMatchHint}</p></div></td></tr>
              ) : visibleAccounts.map((account) => {
                const supplier = suppliers.find((item) => item.id === account.supplierId);
                const rowBusy = busy || busyId === account.id;
                return (
                  <tr key={account.id}>
                    <td>
                      <button type="button" className="ea-account-name" disabled={rowBusy} onClick={() => setEditor({ mode: 'edit', account })}>
                        <strong>{account.accountName}</strong>
                        <small>{account.accountCode}</small>
                        {account.mockEnabled ? <span className="ea-account-mock-badge">{messages.mockBadge}</span> : null}
                      </button>
                    </td>
                    <td><strong>{supplier?.displayName || supplier?.supplierName || account.supplierCode}</strong><small>{account.supplierCode}</small></td>
                    <td>{account.authMethodCode}</td>
                    <td>{displayDecimal(account.contractCostMultiplier)}</td>
                    <td><strong>{format(messages.accountQuotaValue, { used: accountQuota(account), limit: account.quotaLimit ?? '-' })}</strong><small>{format(messages.rpmValue, { rpm: account.rpmLimit ?? '-' })}</small></td>
                    <td>
                      <span className={`ea-status-badge is-${account.status === 'active' ? 'active' : 'inactive'}${account.status === 'active' && account.healthStatus === 1 ? ' is-healthy' : ''}`}>
                        <i />{statusLabel(account, messages)}
                      </span>
                    </td>
                    <td>
                      <div className="ea-account-row-actions">
                        <button type="button" className="ea-button" disabled={rowBusy} title={account.status === 'active' ? messages.disableAccount : messages.enableAccount} aria-label={account.status === 'active' ? messages.disableAccount : messages.enableAccount} onClick={() => void toggleStatus(account)}>{account.status === 'active' ? '⊘' : '⏻'}</button>
                        <button type="button" className="ea-button" disabled={rowBusy} title={messages.editCostMultiplier} aria-label={messages.editCostMultiplier} onClick={() => setCostTarget(account)}>⚙</button>
                        <button type="button" className="ea-button" disabled={rowBusy} title={messages.editAccount} aria-label={messages.editAccount} onClick={() => setEditor({ mode: 'edit', account })}>✎</button>
                        <button type="button" className="ea-button" disabled={rowBusy} title={messages.copyAccount} aria-label={messages.copyAccount} onClick={() => setEditor({ mode: 'copy', account })}>⧉</button>
                        <button type="button" className="ea-button is-danger" disabled={rowBusy} title={messages.delete} aria-label={messages.delete} onClick={() => setDeleteTarget(account)}>🗑</button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <footer className="ea-accounts-pagination">
          <span>{format(messages.accountsTotalHint, { from: pageStart, to: pageEnd, total })}</span>
          <label>
            {messages.perPage}
            <select value={pageSize} onChange={(event) => { setPageSize(Number(event.target.value)); setPage(1); }}>
              {ACCOUNT_PAGE_SIZES.map((size) => <option key={size} value={size}>{size}</option>)}
            </select>
          </label>
          <button type="button" className="ea-button" disabled={page <= 1 || loading} onClick={() => setPage((value) => Math.max(1, value - 1))}>{messages.previousPage}</button>
          <span>{format(messages.pageIndicator, { page, totalPages })}</span>
          <button type="button" className="ea-button" disabled={page >= totalPages || loading} onClick={() => setPage((value) => value + 1)}>{messages.nextPage}</button>
        </footer>
      </section>
      {editor !== null ? (
        <AccountEditorDialog
          key={`${editor.mode}-${editor.account?.id ?? 'new'}`}
          service={service}
          mode={editor.mode}
          account={editor.account}
          suppliers={suppliers}
          groups={groups}
          selectedGroupId={selectedGroup?.id ?? null}
          messages={messages}
          onClose={() => setEditor(null)}
          onSubmit={submitAccount}
        />
      ) : null}
      {costTarget !== null ? (
        <CostMultiplierDialog
          service={service}
          account={costTarget}
          messages={messages}
          onClose={() => setCostTarget(null)}
          onSaved={() => {
            setCostTarget(null);
            notify(messages.costMultiplierUpdatedSuccess);
            refreshAll();
          }}
        />
      ) : null}
      {deleteTarget !== null ? (
        <ConfirmAccountDelete
          account={deleteTarget}
          busy={busy}
          messages={messages}
          onClose={() => { if (!busy) setDeleteTarget(null); }}
          onConfirm={() => void confirmDelete()}
        />
      ) : null}
      {groupEditor !== undefined ? (
        <AccountGroupDialog
          key={groupEditor?.id ?? 'new-group'}
          service={service}
          group={groupEditor}
          messages={messages}
          locale={messages.locale === 'en-US' ? 'en-US' : 'zh-CN'}
          onClose={() => setGroupEditor(undefined)}
          onSaved={(group, created) => {
            setGroupEditor(undefined);
            notify(created ? messages.groupCreatedSuccess : messages.groupUpdatedSuccess);
            setSelectedKey(group.id);
            refreshAll();
          }}
        />
      ) : null}
      {initOpen ? (
        <EnterpriseAdminModal
          role="dialog"
          labelledBy="ea-init-groups-title"
          className="ea-confirm-dialog ea-init-groups-dialog"
          busy={initRunning}
          onClose={() => { if (!initRunning) setInitOpen(false); }}
        >
          <header className="ea-drawer-header">
            <h2 id="ea-init-groups-title">{messages.initializeGroupsTitle}</h2>
            <button type="button" className="ea-icon-button" aria-label={messages.close} disabled={initRunning} onClick={() => setInitOpen(false)}>×</button>
          </header>
          <div className="ea-drawer-body ea-init-groups-body">
            <p className="ea-drawer-hint">{messages.initializeGroupsHint}</p>
            {initLoading ? <div className="ea-table-state is-loading"><strong>{messages.initializeGroupsLoading}</strong></div> : null}
            {initError !== null && !initLoading ? (
              <div className="ea-message is-error" role="alert">
                <span>{format(messages.initializeGroupsLoadFailed, {})} {initError}</span>
                <button type="button" className="ea-button" onClick={() => void prepareInitialization()}>{messages.initializeGroupsRetry}</button>
              </div>
            ) : null}
            {initPlan !== null && !initRunning && initResult === null ? (
              <>
                <div className="ea-init-groups-summary">
                  <strong>{format(messages.initializeGroupsSummary, { count: initPlan.planned.length })}</strong>
                  {initPlan.skipped.length > 0 ? <span>{format(messages.initializeGroupsExisting, { count: initPlan.skipped.length })}</span> : null}
                </div>
                {initPlan.planned.length === 0 ? (
                  <div className="ea-table-state"><strong>{messages.initializeGroupsNothing}</strong></div>
                ) : (
                  <>
                    <strong className="ea-init-groups-list-title">{messages.initializeGroupsPlanTitle}</strong>
                    <ul className="ea-init-groups-list">
                      {initPlan.planned.map((item) => (
                        <li key={item.key}>
                          <span>{item.groupName}</span>
                          <small>{item.vendorCode} · {item.groupCode}</small>
                        </li>
                      ))}
                    </ul>
                  </>
                )}
              </>
            ) : null}
            {initRunning ? (
              <div className="ea-init-groups-progress" role="status">
                <strong>{format(messages.initializeGroupsRunning, initProgress)}</strong>
                <div aria-hidden="true"><span style={{ width: initProgress.total === 0 ? '0%' : `${(initProgress.done / initProgress.total) * 100}%` }} /></div>
              </div>
            ) : null}
            {initResult !== null ? (
              <div className={`ea-init-groups-result${initResult.failures.length > 0 ? ' has-failures' : ''}`} role={initResult.failures.length > 0 ? 'alert' : 'status'}>
                <strong>
                  {initResult.failures.length === 0
                    ? format(messages.initializeGroupsSuccess, { count: initResult.created })
                    : format(messages.initializeGroupsPartial, { created: initResult.created, failed: initResult.failures.length })}
                </strong>
                {initResult.failures.length > 0 ? (
                  <ul>
                    {initResult.failures.map((failure) => (
                      <li key={failure.name}>{format(messages.initializeGroupsFailure, { name: failure.name, message: failure.message })}</li>
                    ))}
                  </ul>
                ) : null}
              </div>
            ) : null}
          </div>
          <footer className="ea-drawer-footer">
            {initResult !== null && initResult.failures.length > 0 ? (
              <button type="button" className="ea-button" disabled={initRunning} onClick={() => void prepareInitialization()}>{messages.initializeGroupsRetry}</button>
            ) : null}
            <button type="button" className="ea-button" disabled={initRunning} onClick={() => setInitOpen(false)}>{messages.initializeGroupsClose}</button>
            {initPlan !== null && initPlan.planned.length > 0 && initResult === null ? (
              <button type="button" className="ea-button is-primary" disabled={initLoading || initRunning} onClick={() => void runInitialization()}>
                {initRunning ? format(messages.initializeGroupsRunning, initProgress) : messages.initializeGroupsStart}
              </button>
            ) : null}
          </footer>
        </EnterpriseAdminModal>
      ) : null}
    </div>
  );
}
