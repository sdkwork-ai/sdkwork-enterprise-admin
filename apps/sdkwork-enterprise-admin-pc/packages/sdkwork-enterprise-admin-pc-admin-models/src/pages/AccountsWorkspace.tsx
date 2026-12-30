import { useCallback, useEffect, useId, useMemo, useRef, useState, type FormEvent } from 'react';
import { createPortal } from 'react-dom';
import { showErrorToast, showSuccessToast } from '@sdkwork/enterprise-admin-pc-core';
import { EnterpriseAdminModal } from '../components/EnterpriseAdminModal.tsx';
import type { ModelsPageMessages } from '../i18n/index.ts';
import {
  type EnterpriseAdminAccountMembership,
  type EnterpriseAdminModelGroupsService,
  type EnterpriseAdminOfficialGroupInitialization,
  type EnterpriseAdminSupplierAuthMethod,
  type EnterpriseAdminUpstreamAccount,
  type EnterpriseAdminUpstreamAccountCommand,
  type EnterpriseAdminUpstreamAccountGroup,
  type EnterpriseAdminUpstreamSupplier,
  isOrganizationScopedAccountOrganization,
} from '../services/enterpriseAdminModelGroupsService.ts';
import { formatCostMultiplier, normalizeCostMultiplierInput } from '../services/costMultiplierFormat.ts';
import { formatSaleMultiplier } from '../services/saleMultiplierFormat.ts';
import { runBulkOperations, runBulkStatusChange } from '../services/bulkOperations.ts';
import { AccountGroupDialog } from './AccountGroupEditor.tsx';
import { AccountGroupMultiSelect } from './AccountGroupMultiSelect.tsx';
import { BulkActionBar, BulkDeleteConfirmDialog } from './BulkActions.tsx';
import { SearchableSelect } from './SearchableSelect.tsx';
import { useFloatingListbox } from './useFloatingListbox.ts';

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

function accountQuota(account: EnterpriseAdminUpstreamAccount): string {
  return account.quotaUsed ?? '0';
}

function statusLabel(account: EnterpriseAdminUpstreamAccount, messages: ModelsPageMessages): string {
  if (account.status === 'active' && account.healthStatus === 1) return messages.healthyStatus;
  return account.status === 'active' ? messages.statusActive : messages.statusInactive;
}

function accountTestPassed(account: EnterpriseAdminUpstreamAccount): boolean {
  return typeof account.testPassed === 'boolean' ? account.testPassed : account.healthStatus === 1;
}

function accountTestLabel(account: EnterpriseAdminUpstreamAccount, messages: ModelsPageMessages): string {
  if (accountTestPassed(account)) return messages.accountTestPassed;
  const tested = account.lastTestedAt !== null && account.lastTestedAt !== undefined && account.lastTestedAt !== '';
  return tested || account.healthStatus === 2 ? messages.accountTestFailed : messages.accountTestNotTested;
}

function formatAccountTestedAt(value: string | null | undefined, locale: string): string {
  if (value === null || value === undefined || value.trim() === '') return '-';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString(locale);
}

function GroupFilterGlyph() {
  return (
    <svg width="15" height="15" viewBox="0 0 16 16" aria-hidden="true">
      <path d="M2.5 3.2h11L9.4 7.9v4.2l-2.8 1.4V7.9L2.5 3.2Z" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" />
    </svg>
  );
}

function GroupSearchGlyph() {
  return (
    <svg width="15" height="15" viewBox="0 0 16 16" aria-hidden="true">
      <circle cx="7" cy="7" r="4.1" fill="none" stroke="currentColor" strokeWidth="1.4" />
      <path d="M10.2 10.2 13.6 13.6" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
    </svg>
  );
}

function GroupBulkActionsGlyph() {
  return (
    <svg width="15" height="15" viewBox="0 0 16 16" aria-hidden="true">
      <path d="M2.6 4.4l1.1 1.1 2-2M7.4 4.5h6M2.6 8.9l1.1 1.1 2-2M7.4 9h6M7.4 13h6" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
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
    billingEnabled: boolean;
    organizationId?: string;
    defaultBaseUrl: string;
    apiKey: string;
  },
  mode: AccountEditorMode,
  _messages: ModelsPageMessages,
): EnterpriseAdminUpstreamAccountCommand | null {
  if (form.accountName.trim() === '') return null;
  if (form.supplierId.trim() === '') return null;
  if (form.authMethodCode.trim() === '') return null;
  const contractCostMultiplier = normalizeCostMultiplierInput(form.contractCostMultiplier);
  if (contractCostMultiplier === null) return null;
  const timeout = form.timeoutMs.trim();
  const parsedTimeout = timeout === '' ? undefined : Number(timeout);
  if (parsedTimeout !== undefined && (!Number.isSafeInteger(parsedTimeout) || parsedTimeout < 0)) return null;
  return {
    accountName: form.accountName.trim(),
    ...(mode !== 'edit' && form.accountCode.trim() !== '' ? { accountCode: form.accountCode.trim() } : {}),
    supplierId: form.supplierId,
    authMethodCode: form.authMethodCode,
    contractCostMultiplier,
    quotaLimit: form.quotaLimit.trim() === '' ? null : form.quotaLimit.trim(),
    rpmLimit: form.rpmLimit.trim() === '' ? null : form.rpmLimit.trim(),
    ...(parsedTimeout !== undefined ? { timeoutMs: parsedTimeout } : {}),
    status: form.status,
    mockEnabled: form.mockEnabled,
    billingEnabled: form.billingEnabled,
    ...(form.organizationId !== undefined && form.organizationId.trim() !== ''
      ? { organizationId: form.organizationId.trim() }
      : {}),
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
  organizationId,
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
  readonly organizationId?: string;
  readonly messages: ModelsPageMessages;
  readonly onClose: () => void;
  readonly onSubmit: (command: EnterpriseAdminUpstreamAccountCommand) => Promise<void>;
}) {
  const titleId = useId();
  const supplierFieldLabelId = useId();
  const nameRef = useRef<HTMLInputElement>(null);
  const editing = mode === 'edit';
  const [accountName, setAccountName] = useState(() => (
    account === null
      ? ''
      : mode === 'copy'
        ? `${account.accountName}${messages.accountCopyNameSuffix}`
        : account.accountName
  ));
  const [supplierId, setSupplierId] = useState(account?.supplierId ?? suppliers[0]?.id ?? '');
  const [authMethods, setAuthMethods] = useState<readonly EnterpriseAdminSupplierAuthMethod[]>([]);
  const [authMethodCode, setAuthMethodCode] = useState(account?.authMethodCode ?? '');
  const [contractCostMultiplier, setContractCostMultiplier] = useState(() => formatCostMultiplier(account?.contractCostMultiplier));
  const [quotaLimit, setQuotaLimit] = useState(account?.quotaLimit ?? '');
  const [rpmLimit, setRpmLimit] = useState(account?.rpmLimit ?? '');
  const [timeoutMs, setTimeoutMs] = useState(account?.timeoutMs === null || account?.timeoutMs === undefined ? '120000' : String(account.timeoutMs));
  const [status, setStatus] = useState<'active' | 'inactive'>(account?.status ?? 'active');
  const [mockEnabled, setMockEnabled] = useState(account?.mockEnabled ?? false);
  const resolvedOrganizationId = organizationId ?? account?.organizationId;
  const billingLockedByOrganization = isOrganizationScopedAccountOrganization(resolvedOrganizationId);
  const [billingEnabled, setBillingEnabled] = useState(
    () => !billingLockedByOrganization && (account?.billingEnabled ?? true),
  );
  const [defaultBaseUrl, setDefaultBaseUrl] = useState(account?.defaultBaseUrl ?? '');
  const [apiKey, setApiKey] = useState('');
  const [selectedGroupIds, setSelectedGroupIds] = useState<readonly string[]>(() => {
    if (editing && account !== null) return [...account.groupIds];
    if (account !== null && account.groupIds.length > 0) return [...account.groupIds];
    if (selectedGroupId !== null) return [selectedGroupId];
    const defaults = groups.filter((group) => group.isDefault).map((group) => group.id);
    return defaults.length > 0 ? defaults : (groups[0] === undefined ? [] : [groups[0].id]);
  });
  const [membershipByGroup, setMembershipByGroup] = useState<Readonly<Record<string, EnterpriseAdminAccountMembership>>>({});
  const [membershipsLoading, setMembershipsLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const selectedAuthMethod = authMethods.find((method) => method.code === authMethodCode);
  const apiKeyApplicable = selectedAuthMethod === undefined || selectedAuthMethod.type === 'api_key';
  const groupOptions = groups;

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

  useEffect(() => {
    if (account === null || account.groupIds.length === 0) {
      setMembershipByGroup({});
      setMembershipsLoading(false);
      return;
    }
    // Account list/detail reads embed membership configuration, so the editor
    // never fans out one group-member request per group.
    const embeddedByGroup = new Map(
      account.memberships.map((membership) => [membership.accountGroupId, membership]),
    );
    const loaded: Record<string, EnterpriseAdminAccountMembership> = {};
    for (const groupId of account.groupIds) {
      const membership = embeddedByGroup.get(groupId);
      if (membership !== undefined) loaded[groupId] = membership;
    }
    setMembershipByGroup(loaded);
    setMembershipsLoading(false);
  }, [account]);

  const submit = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();
    if (busy || membershipsLoading) return;
    setError(null);
    if (!editing && selectedGroupIds.length === 0) {
      setError(messages.accountGroupRequired);
      return;
    }
    const effectiveOrganizationId = resolvedOrganizationId;
    const organizationScoped = isOrganizationScopedAccountOrganization(effectiveOrganizationId);
    const command = commandFromForm({
      accountName, accountCode: '', supplierId, authMethodCode, contractCostMultiplier, quotaLimit,
      rpmLimit, timeoutMs, status, mockEnabled,
      billingEnabled: organizationScoped ? false : billingEnabled,
      ...(effectiveOrganizationId !== undefined && effectiveOrganizationId.trim() !== '' ? { organizationId: effectiveOrganizationId } : {}),
      defaultBaseUrl, apiKey,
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
      const sameGroupSet = account !== null
        && selectedGroupIds.length === account.groupIds.length
        && selectedGroupIds.every((groupId) => account.groupIds.includes(groupId));
      const memberships = (account === null || !editing || !sameGroupSet) ? selectedGroupIds.map((groupId) => {
        const existing = membershipByGroup[groupId];
        return {
          groupId,
          enabled: existing?.enabled ?? true,
          priority: existing?.priority ?? 100,
          routingWeight: existing?.routingWeight ?? 100,
          supportedModels: existing?.supportedModels ?? [],
        };
      }) : undefined;
      await onSubmit(memberships === undefined ? command : { ...command, memberships });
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
            <div className="ea-form-field">
              <span id={supplierFieldLabelId}>{messages.accountSupplierLabel} <em aria-hidden="true">*</em></span>
              <SearchableSelect
                ariaLabelledBy={supplierFieldLabelId}
                value={supplierId}
                options={suppliers.map((supplier) => ({
                  value: supplier.id,
                  label: `${supplier.displayName || supplier.supplierName} (${supplier.supplierCode})`,
                }))}
                disabled={busy || editing}
                placeholder={messages.selectSupplier}
                searchPlaceholder={messages.supplierSearchPlaceholder}
                emptyText={messages.suppliersEmpty}
                noMatchesText={messages.supplierSearchEmpty}
                onChange={setSupplierId}
              />
            </div>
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
            <div className="ea-form-field ea-account-editor-wide">
              <AccountGroupMultiSelect
                options={groupOptions}
                selectedIds={selectedGroupIds}
                busy={busy || membershipsLoading}
                messages={messages}
                label={messages.accountGroupLabel}
                placeholder={messages.selectAccountGroup}
                emptyText={messages.groupsEmpty}
                required={!editing}
                onToggle={(groupId, checked) => {
                  setSelectedGroupIds((current) => (checked
                    ? (current.includes(groupId) ? current : [...current, groupId])
                    : current.filter((id) => id !== groupId)));
                  setError(null);
                }}
              />
            </div>
            <label className="ea-form-field">
              <span>{messages.accountCostMultiplierLabel} <em aria-hidden="true">*</em></span>
              <input
                type="number"
                min="0"
                step="any"
                inputMode="decimal"
                value={contractCostMultiplier}
                required
                disabled={busy}
                onChange={(event) => setContractCostMultiplier(event.target.value)}
                onBlur={() => {
                  if (normalizeCostMultiplierInput(contractCostMultiplier) !== null) {
                    setContractCostMultiplier(formatCostMultiplier(contractCostMultiplier));
                  }
                }}
              />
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
            <label className="ea-form-field">
              <span>{messages.organizationIdLabel}</span>
              <input value={resolvedOrganizationId ?? ''} readOnly disabled />
            </label>
            <label className="ea-form-field">
              <span>{messages.billingEnabledLabel}</span>
              <span className="ea-account-mock-option">
                <input
                  type="checkbox"
                  aria-label={messages.billingEnabledLabel}
                  checked={billingLockedByOrganization ? false : billingEnabled}
                  disabled={busy || billingLockedByOrganization}
                  onChange={(event) => setBillingEnabled(event.target.checked)}
                />
                <small>{billingLockedByOrganization ? messages.billingEnabledOrganizationHint : messages.billingEnabledHint}</small>
              </span>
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
  const [value, setValue] = useState(() => formatCostMultiplier(account.contractCostMultiplier));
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
      await service.updateAccount(account.id, account.version, { contractCostMultiplier: normalized });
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
  groups,
  groupsState,
  messages,
  locale,
  organizationId,
  tabActionsHost,
  onRetryGroups,
  onGroupChanged,
}: {
  readonly service: EnterpriseAdminModelGroupsService;
  readonly groups: readonly EnterpriseAdminUpstreamAccountGroup[];
  readonly groupsState: 'loading' | 'ready' | 'failed';
  readonly messages: ModelsPageMessages;
  readonly locale: 'zh-CN' | 'en-US';
  readonly organizationId?: string;
  readonly tabActionsHost?: HTMLElement | null;
  readonly onRetryGroups: () => void;
  readonly onGroupChanged: () => void;
}) {
  const [accounts, setAccounts] = useState<readonly EnterpriseAdminUpstreamAccount[]>([]);
  const [total, setTotal] = useState(0);
  const [suppliers, setSuppliers] = useState<readonly EnterpriseAdminUpstreamSupplier[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [appliedQuery, setAppliedQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'inactive'>('all');
  const statusFilterName = useId();
  const [selectedAccountIds, setSelectedAccountIds] = useState<ReadonlySet<string>>(new Set());
  const [bulkBusy, setBulkBusy] = useState(false);
  const bulkBusyRef = useRef(false);
  const [bulkDeleteOpen, setBulkDeleteOpen] = useState(false);
  const selectAllRef = useRef<HTMLInputElement>(null);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState<number>(20);
  const [selectedKey, setSelectedKey] = useState<SelectionKey>(ALL_ACCOUNTS);
  const [groupQuery, setGroupQuery] = useState('');
  const [groupStatusFilter, setGroupStatusFilter] = useState<'all' | 'active' | 'inactive'>('all');
  const groupStatusFilterName = useId();
  const [selectedGroupIds, setSelectedGroupIds] = useState<ReadonlySet<string>>(new Set());
  const [groupBulkBusy, setGroupBulkBusy] = useState(false);
  const groupBulkBusyRef = useRef(false);
  const [groupBulkDeleteOpen, setGroupBulkDeleteOpen] = useState(false);
  const groupSelectAllRef = useRef<HTMLInputElement>(null);
  const [groupFilterOpen, setGroupFilterOpen] = useState(false);
  const [groupBulkActionsOpen, setGroupBulkActionsOpen] = useState(false);
  const groupFilterRootRef = useRef<HTMLDivElement>(null);
  const groupFilterTriggerRef = useRef<HTMLButtonElement>(null);
  const groupFilterPanelId = useId();
  const groupBulkRootRef = useRef<HTMLDivElement>(null);
  const groupBulkTriggerRef = useRef<HTMLButtonElement>(null);
  const groupBulkPanelId = useId();
  const [groupSearchOpen, setGroupSearchOpen] = useState(false);
  const groupSearchInputRef = useRef<HTMLInputElement>(null);
  const groupSearchTriggerRef = useRef<HTMLButtonElement>(null);
  const restoreGroupSearchFocusRef = useRef(false);
  const closeGroupFilter = useCallback((returnFocus: boolean): void => {
    setGroupFilterOpen(false);
    if (returnFocus) groupFilterTriggerRef.current?.focus();
  }, []);
  const closeGroupBulkActions = useCallback((returnFocus: boolean): void => {
    setGroupBulkActionsOpen(false);
    if (returnFocus) groupBulkTriggerRef.current?.focus();
  }, []);
  const groupFilterPopover = useFloatingListbox({
    open: groupFilterOpen,
    onClose: closeGroupFilter,
    triggerRef: groupFilterTriggerRef,
    rootRef: groupFilterRootRef,
  });
  const groupBulkPopover = useFloatingListbox({
    open: groupBulkActionsOpen,
    onClose: closeGroupBulkActions,
    triggerRef: groupBulkTriggerRef,
    rootRef: groupBulkRootRef,
  });
  const [revision, setRevision] = useState(0);
  const [editor, setEditor] = useState<AccountEditorState | null>(null);
  const [groupEditor, setGroupEditor] = useState<EnterpriseAdminUpstreamAccountGroup | null | undefined>(undefined);
  const [deleteTarget, setDeleteTarget] = useState<EnterpriseAdminUpstreamAccount | null>(null);
  const [costTarget, setCostTarget] = useState<EnterpriseAdminUpstreamAccount | null>(null);
  const [busy, setBusy] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const statusScanCache = useRef<{ readonly key: string; readonly items: readonly EnterpriseAdminUpstreamAccount[] } | null>(null);
  const suppliersLoadedRevision = useRef<number | null>(null);
  const [initOpen, setInitOpen] = useState(false);
  const [initLoading, setInitLoading] = useState(false);
  const [initPlan, setInitPlan] = useState<EnterpriseAdminOfficialGroupInitialization | null>(null);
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
    const scanKey = `${revision}|${statusFilter}|${appliedQuery.trim()}`;
    const loadAccounts = async (): Promise<Awaited<ReturnType<EnterpriseAdminModelGroupsService['listAccounts']>>> => {
      if (statusFilter === 'all') {
        return service.listAccounts({
          page,
          pageSize,
          ...(appliedQuery.trim() === '' ? {} : { keyword: appliedQuery.trim() }),
          signal: controller.signal,
        });
      }
      // The accounts list contract has no status query parameter, so a status
      // filter reads the bounded account set once per filter/revision and
      // paginates the cached result locally on page changes.
      let collected: readonly EnterpriseAdminUpstreamAccount[];
      if (statusScanCache.current !== null && statusScanCache.current.key === scanKey) {
        collected = statusScanCache.current.items;
      } else {
        const scanned: EnterpriseAdminUpstreamAccount[] = [];
        for (let sourcePage = 1; sourcePage <= 20; sourcePage += 1) {
          const source = await service.listAccounts({
            page: sourcePage,
            pageSize: 200,
            ...(appliedQuery.trim() === '' ? {} : { keyword: appliedQuery.trim() }),
            signal: controller.signal,
          });
          scanned.push(...source.items);
          if (source.items.length === 0 || scanned.length >= source.total) break;
        }
        collected = scanned;
        statusScanCache.current = { key: scanKey, items: scanned };
      }
      const matching = collected.filter((account) => account.status === statusFilter);
      const lastPage = Math.max(1, Math.ceil(matching.length / pageSize));
      const effectivePage = Math.min(page, lastPage);
      if (effectivePage !== page) setPage(effectivePage);
      const offset = (effectivePage - 1) * pageSize;
      return {
        items: matching.slice(offset, offset + pageSize),
        total: matching.length,
        page: effectivePage,
        pageSize,
      };
    };
    const loadSuppliers = suppliersLoadedRevision.current === revision
      ? Promise.resolve(null)
      : service.listSuppliers({ page: 1, pageSize: 200 }).then((supplierPage) => {
          suppliersLoadedRevision.current = revision;
          return supplierPage;
        });
    void Promise.all([
      loadAccounts(),
      loadSuppliers,
    ]).then(([accountPage, supplierPage]) => {
      if (!current || controller.signal.aborted) return;
      setAccounts(accountPage.items);
      setTotal(accountPage.total);
      if (supplierPage !== null) setSuppliers(supplierPage.items);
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
  }, [appliedQuery, messages.operationFailed, page, pageSize, revision, service, statusFilter]);

  useEffect(() => {
    setPage(1);
  }, [selectedKey, appliedQuery]);

  const ungroupedAccountCount = useMemo(
    () => accounts.filter((account) => account.groupIds.length === 0).length,
    [accounts],
  );

  const visibleAccounts = useMemo(() => {
    const statusFiltered = statusFilter === 'all'
      ? accounts
      : accounts.filter((account) => account.status === statusFilter);
    if (selectedKey === ALL_ACCOUNTS) return statusFiltered;
    if (selectedKey === UNGROUPED_ACCOUNTS) return statusFiltered.filter((account) => account.groupIds.length === 0);
    return statusFiltered.filter((account) => account.groupIds.includes(selectedKey));
  }, [accounts, selectedKey, statusFilter]);

  const allPageSelected = visibleAccounts.length > 0 && visibleAccounts.every((account) => selectedAccountIds.has(account.id));
  const somePageSelected = visibleAccounts.some((account) => selectedAccountIds.has(account.id));
  const selectedAccounts = visibleAccounts.filter((account) => selectedAccountIds.has(account.id));

  useEffect(() => {
    setSelectedAccountIds(new Set());
  }, [appliedQuery, page, pageSize, selectedKey, statusFilter]);

  useEffect(() => {
    if (selectAllRef.current !== null) {
      selectAllRef.current.indeterminate = somePageSelected && !allPageSelected;
    }
  }, [allPageSelected, somePageSelected]);

  const filteredGroups = useMemo(() => {
    const keyword = groupQuery.trim().toLowerCase();
    const statusFiltered = groupStatusFilter === 'all'
      ? groups
      : groups.filter((group) => group.status === groupStatusFilter);
    if (keyword === '') return statusFiltered;
    return statusFiltered.filter((group) => group.groupName.toLowerCase().includes(keyword) || group.groupCode.toLowerCase().includes(keyword));
  }, [groupQuery, groupStatusFilter, groups]);

  const selectedGroups = filteredGroups.filter((group) => selectedGroupIds.has(group.id));
  const allGroupsSelected = filteredGroups.length > 0 && filteredGroups.every((group) => selectedGroupIds.has(group.id));
  const someGroupsSelected = filteredGroups.some((group) => selectedGroupIds.has(group.id));

  useEffect(() => {
    setSelectedGroupIds(new Set());
  }, [groupQuery, groupStatusFilter, groups]);

  useEffect(() => {
    if (groupSelectAllRef.current !== null) {
      groupSelectAllRef.current.indeterminate = someGroupsSelected && !allGroupsSelected;
    }
  }, [allGroupsSelected, groupBulkActionsOpen, someGroupsSelected]);

  useEffect(() => {
    if (groupSearchOpen) {
      groupSearchInputRef.current?.focus();
      return;
    }
    if (restoreGroupSearchFocusRef.current) {
      restoreGroupSearchFocusRef.current = false;
      groupSearchTriggerRef.current?.focus();
    }
  }, [groupSearchOpen]);

  const selectedGroup = selectedKey !== ALL_ACCOUNTS && selectedKey !== UNGROUPED_ACCOUNTS
    ? groups.find((group) => group.id === selectedKey) ?? null
    : null;
  const selectedLabel = selectedKey === ALL_ACCOUNTS
    ? messages.allAccounts
    : selectedKey === UNGROUPED_ACCOUNTS
      ? messages.ungroupedAccounts
      : selectedGroup?.groupName ?? messages.allAccounts;
  const visibleCount = selectedKey === ALL_ACCOUNTS && statusFilter === 'all' ? total : visibleAccounts.length;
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
    if (busyId !== null || bulkBusyRef.current) return;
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

  const toggleAccountSelection = (id: string, checked: boolean): void => {
    setSelectedAccountIds((current) => {
      const next = new Set(current);
      if (checked) next.add(id);
      else next.delete(id);
      return next;
    });
  };

  const togglePageSelection = (checked: boolean): void => {
    setSelectedAccountIds((current) => {
      const next = new Set(current);
      for (const account of visibleAccounts) {
        if (checked) next.add(account.id);
        else next.delete(account.id);
      }
      return next;
    });
  };

  const runBulkStatus = async (
    targets: readonly EnterpriseAdminUpstreamAccount[],
    targetStatus: 'active' | 'inactive',
  ): Promise<void> => {
    if (bulkBusyRef.current || targets.length === 0) return;
    bulkBusyRef.current = true;
    setBulkBusy(true);
    try {
      const result = await runBulkStatusChange(
        targets,
        targetStatus,
        (account) => account.status,
        (account) => service.updateAccount(account.id, account.version, { status: targetStatus }),
      );
      setSelectedAccountIds(new Set());
      if (result.failed.length > 0) {
        showErrorToast(messages.operationFailed, format(messages.bulkPartialFailure, {
          success: result.succeeded.length,
          failed: result.failed.length,
        }));
      } else {
        notify(format(messages.bulkStatusSuccess, { count: result.succeeded.length }));
      }
      refreshAll();
    } finally {
      bulkBusyRef.current = false;
      setBulkBusy(false);
    }
  };

  const runBulkDelete = async (targets: readonly EnterpriseAdminUpstreamAccount[]): Promise<void> => {
    if (bulkBusyRef.current || targets.length === 0) return;
    bulkBusyRef.current = true;
    setBulkBusy(true);
    try {
      const result = await runBulkOperations(targets, async (account) => {
        const current = account.groupIds.length > 0
          ? await service.updateAccount(account.id, account.version, { memberships: [] })
          : account;
        await service.deleteAccount(current.id, current.version);
      });
      setBulkDeleteOpen(false);
      setSelectedAccountIds(new Set());
      if (result.failed.length > 0) {
        showErrorToast(messages.operationFailed, format(messages.bulkPartialFailure, {
          success: result.succeeded.length,
          failed: result.failed.length,
        }));
      } else {
        notify(format(messages.bulkDeleteSuccess, { count: result.succeeded.length }));
      }
      refreshAll();
    } finally {
      bulkBusyRef.current = false;
      setBulkBusy(false);
    }
  };

  const loadTargetAccountsForAll = async (): Promise<readonly EnterpriseAdminUpstreamAccount[]> => {
    const collected: EnterpriseAdminUpstreamAccount[] = [];
    for (let sourcePage = 1; sourcePage <= 20; sourcePage += 1) {
      const source = await service.listAccounts({
        page: sourcePage,
        pageSize: 200,
        ...(appliedQuery.trim() === '' ? {} : { keyword: appliedQuery.trim() }),
      });
      collected.push(...source.items);
      if (source.items.length === 0 || collected.length >= source.total) break;
    }
    return collected.filter((account) => {
      if (statusFilter !== 'all' && account.status !== statusFilter) return false;
      if (selectedKey === UNGROUPED_ACCOUNTS) return account.groupIds.length === 0;
      if (selectedKey !== ALL_ACCOUNTS) return account.groupIds.includes(selectedKey);
      return true;
    });
  };

  const runAllStatus = async (targetStatus: 'active' | 'inactive'): Promise<void> => {
    if (bulkBusyRef.current) return;
    bulkBusyRef.current = true;
    setBulkBusy(true);
    try {
      const targets = await loadTargetAccountsForAll();
      const result = await runBulkStatusChange(
        targets,
        targetStatus,
        (account) => account.status,
        (account) => service.updateAccount(account.id, account.version, { status: targetStatus }),
      );
      setSelectedAccountIds(new Set());
      if (result.failed.length > 0) {
        showErrorToast(messages.operationFailed, format(messages.bulkPartialFailure, {
          success: result.succeeded.length,
          failed: result.failed.length,
        }));
      } else {
        notify(format(messages.bulkStatusSuccess, { count: result.succeeded.length }));
      }
      refreshAll();
    } catch (reason) {
      notifyError(reason);
    } finally {
      bulkBusyRef.current = false;
      setBulkBusy(false);
    }
  };

  const submitAccount = async (command: EnterpriseAdminUpstreamAccountCommand): Promise<void> => {
    if (editor === null) return;
    if (editor.mode === 'edit' && editor.account !== null) {
      await service.updateAccount(editor.account.id, editor.account.version, command);
      notify(messages.accountUpdatedSuccess);
      setEditor(null);
      refreshAll();
      return;
    }
    await service.createAccount(command);
    notify(messages.accountCreatedSuccess);
    setEditor(null);
    refreshAll();
  };

  const confirmDelete = async (): Promise<void> => {
    if (deleteTarget === null || busy) return;
    setBusy(true);
    try {
      const current = deleteTarget.groupIds.length > 0
        ? await service.updateAccount(deleteTarget.id, deleteTarget.version, { memberships: [] })
        : deleteTarget;
      await service.deleteAccount(current.id, current.version);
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

  const toggleGroupSelection = (id: string, checked: boolean): void => {
    setSelectedGroupIds((current) => {
      const next = new Set(current);
      if (checked) next.add(id);
      else next.delete(id);
      return next;
    });
  };

  const togglePageGroupSelection = (checked: boolean): void => {
    setSelectedGroupIds((current) => {
      const next = new Set(current);
      for (const group of filteredGroups) {
        if (checked) next.add(group.id);
        else next.delete(group.id);
      }
      return next;
    });
  };

  const runGroupBulkStatus = async (
    targets: readonly EnterpriseAdminUpstreamAccountGroup[],
    targetStatus: 'active' | 'inactive',
  ): Promise<void> => {
    if (groupBulkBusyRef.current || targets.length === 0) return;
    groupBulkBusyRef.current = true;
    setGroupBulkBusy(true);
    try {
      const result = await runBulkStatusChange(
        targets,
        targetStatus,
        (group) => group.status,
        (group) => service.updateAccountGroup(group.id, group.version, { status: targetStatus }),
      );
      setSelectedGroupIds(new Set());
      if (result.failed.length > 0) {
        showErrorToast(messages.operationFailed, format(messages.bulkPartialFailure, {
          success: result.succeeded.length,
          failed: result.failed.length,
        }));
      } else {
        notify(format(messages.bulkStatusSuccess, { count: result.succeeded.length }));
      }
      refreshAll();
    } finally {
      groupBulkBusyRef.current = false;
      setGroupBulkBusy(false);
    }
  };

  const runGroupBulkDelete = async (targets: readonly EnterpriseAdminUpstreamAccountGroup[]): Promise<void> => {
    if (groupBulkBusyRef.current || targets.length === 0) return;
    groupBulkBusyRef.current = true;
    setGroupBulkBusy(true);
    try {
      const result = await runBulkOperations(
        targets,
        (group) => service.deleteAccountGroup(group.id, group.version),
      );
      setGroupBulkDeleteOpen(false);
      setSelectedGroupIds(new Set());
      if (result.failed.length > 0) {
        showErrorToast(messages.operationFailed, format(messages.bulkPartialFailure, {
          success: result.succeeded.length,
          failed: result.failed.length,
        }));
      } else {
        notify(format(messages.bulkDeleteSuccess, { count: result.succeeded.length }));
      }
      refreshAll();
    } finally {
      groupBulkBusyRef.current = false;
      setGroupBulkBusy(false);
    }
  };

  const prepareInitialization = async (): Promise<void> => {
    setInitLoading(true);
    setInitError(null);
    setInitPlan(null);
    setInitResult(null);
    setInitProgress({ done: 0, total: 0 });
    try {
      const plan = await service.previewOfficialGroups(locale);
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
    try {
      const applied = await service.initializeOfficialGroups(locale);
      const created = applied.createdCount;
      setInitProgress({ done: created, total: created });
      setInitResult({ created, failures: [] });
      notify(format(messages.initializeGroupsSuccess, { count: created }));
      refreshAll();
    } catch (reason) {
      setInitError(reason instanceof Error && reason.message.trim() !== '' ? reason.message : messages.operationFailed);
      refreshAll();
    } finally {
      setInitRunning(false);
    }
  };

  const accountTabActions = (
    <>
      <button type="button" className="ea-button" disabled={groupsState !== 'ready' || initRunning} onClick={openInitialization}>{messages.initializeGroups}</button>
      <button
        type="button"
        className="ea-button"
        aria-label={messages.createGroup}
        title={messages.createGroup}
        disabled={groupsState === 'loading'}
        onClick={() => setGroupEditor(null)}
      >
        + {messages.createGroup}
      </button>
      <button
        type="button"
        className="ea-button is-primary"
        disabled={groups.length === 0 || groupsState === 'loading' || suppliers.length === 0}
        onClick={() => setEditor({ mode: 'create', account: null })}
      >
        + {messages.createAccount}
      </button>
    </>
  );
  const renderInlineActions = tabActionsHost === undefined || tabActionsHost === null;
  const openGroupSearch = (): void => {
    setGroupFilterOpen(false);
    setGroupBulkActionsOpen(false);
    setGroupSearchOpen(true);
  };
  const closeGroupSearch = (): void => {
    restoreGroupSearchFocusRef.current = true;
    setGroupQuery('');
    setGroupSearchOpen(false);
  };

  return (
    <div className="ea-accounts-workspace">
      {tabActionsHost === undefined || tabActionsHost === null
        ? null
        : createPortal(accountTabActions, tabActionsHost)}
      <aside className="ea-panel ea-accounts-sidebar">
        <div className="ea-accounts-sidebar-head">
          {groupSearchOpen ? (
            <div className="ea-account-group-search-row">
              <label className="ea-account-group-search-field">
                <GroupSearchGlyph />
                <input
                  ref={groupSearchInputRef}
                  type="search"
                  value={groupQuery}
                  aria-label={messages.groupSearchTitle}
                  placeholder={messages.groupSearchTitle}
                  onChange={(event) => setGroupQuery(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === 'Escape') {
                      event.preventDefault();
                      closeGroupSearch();
                    }
                  }}
                />
              </label>
              <button type="button" className="ea-account-group-search-cancel" onClick={closeGroupSearch}>
                {messages.cancel}
              </button>
            </div>
          ) : (
            <>
              <strong>{messages.accountsPanelTitle}</strong>
              <div className="ea-accounts-sidebar-actions">
                {renderInlineActions ? (
                  <>
                    <button
                      type="button"
                      className="ea-button"
                      disabled={groupsState !== 'ready' || initRunning}
                      onClick={openInitialization}
                    >
                      {messages.initializeGroups}
                    </button>
                    <button
                      type="button"
                      className="ea-button"
                      aria-label={messages.createGroup}
                      title={messages.createGroup}
                      disabled={groupsState === 'loading'}
                      onClick={() => setGroupEditor(null)}
                    >
                      + {messages.createGroup}
                    </button>
                  </>
                ) : null}
                <button
                  ref={groupSearchTriggerRef}
                  type="button"
                  className="ea-icon-button ea-account-group-icon-button"
                  aria-label={messages.groupSearchTitle}
                  title={messages.groupSearchTitle}
                  onClick={openGroupSearch}
                >
                  <GroupSearchGlyph />
                </button>
                <div className="ea-account-group-popover-host" ref={groupFilterRootRef}>
            <button
              ref={groupFilterTriggerRef}
              type="button"
              className={`ea-icon-button ea-account-group-icon-button${groupStatusFilter !== 'all' ? ' has-active' : ''}`}
              aria-label={messages.groupFilterLabel}
              title={messages.groupFilterLabel}
              aria-haspopup="dialog"
              aria-expanded={groupFilterOpen}
              aria-controls={groupFilterOpen ? groupFilterPanelId : undefined}
              onClick={() => {
                setGroupBulkActionsOpen(false);
                setGroupFilterOpen((current) => !current);
              }}
            >
              <GroupFilterGlyph />
            </button>
            {groupFilterOpen && groupFilterPopover.style !== null ? createPortal(
              <div
                ref={groupFilterPopover.panelRef}
                id={groupFilterPanelId}
                className="ea-account-group-popover"
                style={groupFilterPopover.style}
                role="dialog"
                aria-label={messages.groupFilterLabel}
              >
                <fieldset
                  className="ea-account-group-popover-fieldset"
                  aria-label={`${messages.accountsPanelTitle} ${messages.statusFilterLabel}`}
                >
                  <legend>{messages.statusFilterLabel}</legend>
                  {([
                    { value: 'all', label: messages.statusFilterAll, ariaLabel: messages.tabAll },
                    { value: 'active', label: messages.statusFilterActive, ariaLabel: messages.statusActive },
                    { value: 'inactive', label: messages.statusFilterInactive, ariaLabel: messages.statusInactive },
                  ] as const).map((option) => (
                    <label
                      key={option.value}
                      className={`ea-account-group-filter-option${groupStatusFilter === option.value ? ' is-selected' : ''}`}
                    >
                      <input
                        type="radio"
                        name={groupStatusFilterName}
                        value={option.value}
                        aria-label={option.ariaLabel}
                        checked={groupStatusFilter === option.value}
                        disabled={groupsState === 'loading'}
                        onChange={() => {
                          setGroupStatusFilter(option.value);
                          setSelectedGroupIds(new Set());
                        }}
                      />
                      <span>{option.label}</span>
                    </label>
                  ))}
                </fieldset>
                <div className="ea-account-group-popover-actions">
                  <button
                    type="button"
                    className="ea-button is-ghost ea-account-group-popover-reset"
                    disabled={groupStatusFilter === 'all'}
                    onClick={() => {
                      setGroupStatusFilter('all');
                      setSelectedGroupIds(new Set());
                    }}
                  >
                    {messages.groupFilterReset}
                  </button>
                </div>
              </div>,
              document.body,
            ) : null}
          </div>
          <div className="ea-account-group-popover-host" ref={groupBulkRootRef}>
            <button
              ref={groupBulkTriggerRef}
              type="button"
              className={`ea-icon-button ea-account-group-icon-button${selectedGroups.length > 0 ? ' has-active' : ''}`}
              aria-label={messages.groupBulkActionsLabel}
              title={messages.groupBulkActionsLabel}
              aria-haspopup="dialog"
              aria-expanded={groupBulkActionsOpen}
              aria-controls={groupBulkActionsOpen ? groupBulkPanelId : undefined}
              onClick={() => {
                setGroupFilterOpen(false);
                setGroupBulkActionsOpen((current) => !current);
              }}
            >
              <GroupBulkActionsGlyph />
            </button>
            {groupBulkActionsOpen && groupBulkPopover.style !== null ? createPortal(
              <div
                ref={groupBulkPopover.panelRef}
                id={groupBulkPanelId}
                className="ea-account-group-popover ea-account-group-bulk-popover"
                style={groupBulkPopover.style}
                role="dialog"
                aria-label={messages.groupBulkActionsLabel}
              >
                <label className="ea-account-group-select-all">
                  <input
                    ref={groupSelectAllRef}
                    type="checkbox"
                    aria-label={`${messages.accountsPanelTitle} ${messages.selectAllRows}`}
                    checked={allGroupsSelected}
                    disabled={groupsState !== 'ready' || filteredGroups.length === 0 || groupBulkBusy}
                    onChange={(event) => togglePageGroupSelection(event.currentTarget.checked)}
                  />
                  <span>{messages.selectAllRows}</span>
                </label>
                <div className="ea-account-group-popover-row ea-account-group-bulk-summary-row">
                  <span className="ea-bulk-action-count">{format(messages.bulkSelectedCount, { count: selectedGroups.length })}</span>
                  <button
                    type="button"
                    className="ea-button"
                    disabled={groupsState !== 'ready' || groupBulkBusy || filteredGroups.length === 0}
                    onClick={() => {
                      setGroupBulkActionsOpen(false);
                      void runGroupBulkStatus(filteredGroups, 'active');
                    }}
                  >
                    {messages.enableAll}
                  </button>
                  <button
                    type="button"
                    className="ea-button"
                    disabled={groupsState !== 'ready' || groupBulkBusy || filteredGroups.length === 0}
                    onClick={() => {
                      setGroupBulkActionsOpen(false);
                      void runGroupBulkStatus(filteredGroups, 'inactive');
                    }}
                  >
                    {messages.disableAll}
                  </button>
                </div>
                <div className="ea-account-group-popover-divider" role="presentation" />
                <div className="ea-account-group-popover-row">
                  <button
                    type="button"
                    className="ea-button"
                    disabled={groupBulkBusy || selectedGroups.length === 0}
                    onClick={() => {
                      setGroupBulkActionsOpen(false);
                      void runGroupBulkStatus(selectedGroups, 'active');
                    }}
                  >
                    {messages.bulkEnable}
                  </button>
                  <button
                    type="button"
                    className="ea-button"
                    disabled={groupBulkBusy || selectedGroups.length === 0}
                    onClick={() => {
                      setGroupBulkActionsOpen(false);
                      void runGroupBulkStatus(selectedGroups, 'inactive');
                    }}
                  >
                    {messages.bulkDisable}
                  </button>
                  <button
                    type="button"
                    className="ea-button is-danger"
                    disabled={groupBulkBusy || selectedGroups.length === 0}
                    onClick={() => {
                      setGroupBulkActionsOpen(false);
                      setGroupBulkDeleteOpen(true);
                    }}
                  >
                    {messages.bulkDelete}
                  </button>
                </div>
              </div>,
              document.body,
            ) : null}
              </div>
              </div>
            </>
          )}
        </div>
        <div className="ea-account-group-list">
          <button type="button" className={`ea-account-group-item${selectedKey === ALL_ACCOUNTS ? ' is-active' : ''}`} aria-pressed={selectedKey === ALL_ACCOUNTS} onClick={() => setSelectedKey(ALL_ACCOUNTS)}>
            <strong>{messages.allAccounts}</strong>
            <span>{format(messages.accountCount, { count: total })}</span>
          </button>
          <button type="button" className={`ea-account-group-item${selectedKey === UNGROUPED_ACCOUNTS ? ' is-active' : ''}`} aria-pressed={selectedKey === UNGROUPED_ACCOUNTS} onClick={() => setSelectedKey(UNGROUPED_ACCOUNTS)}>
            <strong>{messages.ungroupedAccounts}</strong>
            <span>{format(messages.accountCount, { count: ungroupedAccountCount })}</span>
          </button>
          {groupsState === 'loading' ? (
            <div className="ea-table-state is-loading"><strong>{messages.groupsLoading}</strong></div>
          ) : groupsState === 'failed' ? (
            <div className="ea-table-state" role="alert"><strong>{messages.groupsLoadFailed}</strong><button className="ea-button" type="button" onClick={onRetryGroups}>{messages.retry}</button></div>
          ) : filteredGroups.length === 0 ? (
            <div className="ea-table-state"><strong>{groupQuery.trim() === '' && groupStatusFilter === 'all' ? messages.groupsEmpty : messages.noResults}</strong></div>
          ) : filteredGroups.map((group) => (
            <div className="ea-account-group-card-wrap" key={group.id}>
              <label className="ea-account-group-check">
                <input
                  type="checkbox"
                  aria-label={format(messages.selectRow, { name: group.groupCode })}
                  checked={selectedGroupIds.has(group.id)}
                  disabled={groupBulkBusy}
                  onChange={(event) => toggleGroupSelection(group.id, event.currentTarget.checked)}
                />
              </label>
              <button type="button" className={`ea-account-group-item is-card${selectedKey === group.id ? ' is-active' : ''}`} aria-pressed={selectedKey === group.id} onClick={() => setSelectedKey(group.id)}>
                <span className="ea-account-group-card-main">
                  <strong>{group.groupName}</strong>
                  <small>{group.groupCode}</small>
                </span>
                <span className="ea-account-group-card-meta">
                  <small>{messages.saleMultiplierLabel} ×{formatSaleMultiplier(group.saleMultiplier)}</small>
                  <span>{format(messages.accountCount, { count: group.memberCount })}</span>
                </span>
              </button>
              <button
                type="button"
                className="ea-account-group-edit-button"
                title={messages.editGroupAction}
                aria-label={`${messages.editGroupAction} ${group.groupName}`}
                disabled={groupBulkBusy}
                onClick={() => setGroupEditor(group)}
              >
                ✎
              </button>
            </div>
          ))}
        </div>
      </aside>
      <section className="ea-panel ea-accounts-main">
        <div className="ea-accounts-toolbar ea-models-single-row-toolbar">
          <form className="ea-accounts-search" onSubmit={(event) => { event.preventDefault(); setAppliedQuery(query); setPage(1); }}>
            <input value={query} aria-label={messages.accountSearchPlaceholder} placeholder={messages.accountSearchPlaceholder} onChange={(event) => setQuery(event.target.value)} />
            <button type="submit" className="ea-button is-primary" aria-label={messages.search}>{messages.search}</button>
          </form>
          <fieldset className="ea-models-supplier-type-filter" aria-label={messages.statusFilterLabel}>
            {([
              { value: 'all', label: messages.statusFilterAll, ariaLabel: messages.tabAll },
              { value: 'active', label: messages.statusFilterActive, ariaLabel: messages.statusActive },
              { value: 'inactive', label: messages.statusFilterInactive, ariaLabel: messages.statusInactive },
            ] as const).map((option) => (
              <label
                key={option.value}
                className={`ea-models-supplier-type-option${statusFilter === option.value ? ' is-selected' : ''}`}
              >
                <input
                  type="radio"
                  name={statusFilterName}
                  value={option.value}
                  aria-label={option.ariaLabel}
                  checked={statusFilter === option.value}
                  disabled={loading}
                  onChange={() => {
                    setStatusFilter(option.value);
                    setSelectedAccountIds(new Set());
                    setPage(1);
                  }}
                />
                <span>{option.label}</span>
              </label>
            ))}
          </fieldset>
          <span className="ea-toolbar-spacer" />
          <button type="button" className="ea-button" disabled={loading} onClick={refreshAll}>{loading ? messages.loading : messages.refresh}</button>
          {renderInlineActions ? (
            <button
              type="button"
              className="ea-button is-primary"
              disabled={groups.length === 0 || groupsState === 'loading' || suppliers.length === 0}
              onClick={() => setEditor({ mode: 'create', account: null })}
            >
              + {messages.createAccount}
            </button>
          ) : null}
        </div>
        <div className="ea-accounts-breadcrumb">
          <span>{messages.accountsPanelTitle}</span>
          <i aria-hidden="true">›</i>
          <strong>{selectedLabel}</strong>
          <span>{format(messages.accountCount, { count: visibleCount })}</span>
        </div>
        {!loading && loadError === null && visibleAccounts.length > 0 ? (
          <BulkActionBar
            selectedCount={selectedAccounts.length}
            busy={bulkBusy}
            messages={messages}
            onEnableAll={() => void runAllStatus('active')}
            onDisableAll={() => void runAllStatus('inactive')}
            onEnable={() => void runBulkStatus(selectedAccounts, 'active')}
            onDisable={() => void runBulkStatus(selectedAccounts, 'inactive')}
            onDelete={() => setBulkDeleteOpen(true)}
          />
        ) : null}
        {loadError !== null ? <div className="ea-message is-error" role="alert">{loadError}</div> : null}
        <div className="ea-table-scroll ea-accounts-table-wrap">
          <table className="ea-table ea-accounts-table">
            <thead>
              <tr>
                <th className="ea-check-cell">
                  <input
                    ref={selectAllRef}
                    type="checkbox"
                    aria-label={messages.selectAllRows}
                    checked={allPageSelected}
                    disabled={loading || visibleAccounts.length === 0 || bulkBusy}
                    onChange={(event) => togglePageSelection(event.currentTarget.checked)}
                  />
                </th>
                <th>{messages.accountColumn}</th>
                <th>{messages.supplierColumn}</th>
                <th>{messages.authMethodColumn}</th>
                <th>{messages.costMultiplierColumn}</th>
                <th>{messages.quotaColumn}</th>
                <th>{messages.accountTestColumn}</th>
                <th>{messages.accountLastTestedColumn}</th>
                <th>{messages.status}</th>
                <th>{messages.actions}</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={10}><div className="ea-table-state is-loading"><strong>{messages.accountsLoading}</strong></div></td></tr>
              ) : loadError !== null ? (
                <tr><td colSpan={10}><div className="ea-table-state" role="alert"><strong>{messages.accountsLoadFailed}</strong><button type="button" className="ea-button" onClick={reload}>{messages.retry}</button></div></td></tr>
              ) : visibleAccounts.length === 0 ? (
                <tr><td colSpan={10}><div className="ea-table-state"><strong>{appliedQuery === '' && selectedKey === ALL_ACCOUNTS && statusFilter === 'all' ? messages.accountsEmptyTitle : messages.accountNoMatch}</strong><p>{appliedQuery === '' && selectedKey === ALL_ACCOUNTS && statusFilter === 'all' ? messages.accountsEmptyHint : messages.accountNoMatchHint}</p></div></td></tr>
              ) : visibleAccounts.map((account) => {
                const supplier = suppliers.find((item) => item.id === account.supplierId);
                const rowBusy = busy || bulkBusy || busyId === account.id;
                return (
                  <tr key={account.id}>
                    <td className="ea-check-cell">
                      <input
                        type="checkbox"
                        aria-label={format(messages.selectRow, { name: account.accountName })}
                        checked={selectedAccountIds.has(account.id)}
                        disabled={bulkBusy}
                        onChange={(event) => toggleAccountSelection(account.id, event.currentTarget.checked)}
                      />
                    </td>
                    <td>
                      <button type="button" className="ea-account-name" disabled={rowBusy} onClick={() => setEditor({ mode: 'edit', account })}>
                        <strong>{account.accountName}</strong>
                        <small>{account.accountCode}</small>
                        {account.mockEnabled ? <span className="ea-account-mock-badge">{messages.mockBadge}</span> : null}
                        {!account.billingEnabled || isOrganizationScopedAccountOrganization(account.organizationId) ? <span className="ea-account-billing-off-badge">{messages.billingDisabledBadge}</span> : null}
                      </button>
                    </td>
                    <td><strong>{supplier?.displayName || supplier?.supplierName || account.supplierCode}</strong><small>{account.supplierCode}</small></td>
                    <td>{account.authMethodCode}</td>
                    <td>{formatCostMultiplier(account.contractCostMultiplier)}</td>
                    <td><strong>{format(messages.accountQuotaValue, { used: accountQuota(account), limit: account.quotaLimit ?? '-' })}</strong><small>{format(messages.rpmValue, { rpm: account.rpmLimit ?? '-' })}</small></td>
                    <td>
                      <span className={`ea-status-badge is-${accountTestPassed(account) ? 'active' : 'inactive'}`}>
                        <i />{accountTestLabel(account, messages)}
                      </span>
                    </td>
                    <td>{formatAccountTestedAt(account.lastTestedAt, messages.locale)}</td>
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
          {...(organizationId === undefined ? {} : { organizationId })}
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
      {groupBulkDeleteOpen && selectedGroups.length > 0 ? (
        <BulkDeleteConfirmDialog
          count={selectedGroups.length}
          busy={groupBulkBusy}
          messages={messages}
          onClose={() => { if (!groupBulkBusy) setGroupBulkDeleteOpen(false); }}
          onConfirm={() => void runGroupBulkDelete(selectedGroups)}
        />
      ) : null}
      {bulkDeleteOpen && selectedAccounts.length > 0 ? (
        <BulkDeleteConfirmDialog
          count={selectedAccounts.length}
          busy={bulkBusy}
          messages={messages}
          onClose={() => { if (!bulkBusy) setBulkDeleteOpen(false); }}
          onConfirm={() => void runBulkDelete(selectedAccounts)}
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
                        <li key={item.groupCode}>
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
