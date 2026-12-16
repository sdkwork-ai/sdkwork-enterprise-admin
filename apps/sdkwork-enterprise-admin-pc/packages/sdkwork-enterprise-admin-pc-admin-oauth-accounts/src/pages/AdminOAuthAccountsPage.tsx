import {
  useCallback,
  useEffect,
  useId,
  useState,
  type FormEvent,
} from 'react';
import {
  showErrorToast,
  showSuccessToast,
  type ConsoleLocale,
} from '@sdkwork/enterprise-admin-pc-core';
import { oauthAccountsMessagesFor, type OAuthAccountsMessages } from '../i18n/index.ts';
import { OAuthAccountDialog } from '../components/OAuthAccountDialog.tsx';
import {
  ENTERPRISE_ADMIN_OAUTH_ACCOUNT_KINDS,
  EnterpriseAdminOAuthAccountServiceError,
  EnterpriseAdminOAuthAccountValidationError,
  type EnterpriseAdminOAuthAccount,
  type EnterpriseAdminOAuthAccountCreateInput,
  type EnterpriseAdminOAuthAccountKind,
  type EnterpriseAdminOAuthAccountService,
  type EnterpriseAdminOAuthAccountType,
  type EnterpriseAdminOAuthAccountUpdateInput,
  type EnterpriseAdminOAuthAccountsPage,
  type EnterpriseAdminOAuthAccountsQuery,
} from '../services/enterpriseAdminOAuthAccountService.ts';
import './oauthAccounts.css';

const DEFAULT_PAGE_SIZE = 20;
const PAGE_SIZES = [10, 20, 50, 100] as const;
const SEARCH_DEBOUNCE_MS = 250;
const ORIGINAL_ID_PATTERN = /^gh_[A-Za-z0-9]+$/u;

export interface AdminOAuthAccountsPageProps {
  readonly service: EnterpriseAdminOAuthAccountService;
  readonly locale: ConsoleLocale;
}

/** Fill `{name}`-style placeholders with the values a message declares. */
export function formatOAuthAccountMessage(
  template: string,
  values: Readonly<Record<string, string | number>>,
): string {
  return Object.entries(values).reduce(
    (text, [key, value]) => text.replaceAll(`{${key}}`, String(value)),
    template,
  );
}

/** Maps a typed service/validation failure onto localized copy. */
export function oauthAccountErrorMessage(reason: unknown, messages: OAuthAccountsMessages): string {
  if (reason instanceof EnterpriseAdminOAuthAccountValidationError) return messages.validationFailed;
  if (reason instanceof EnterpriseAdminOAuthAccountServiceError) {
    const byCode: Readonly<Record<EnterpriseAdminOAuthAccountServiceError['code'], string>> = {
      AUTH_REQUIRED: messages.authRequired,
      PERMISSION_DENIED: messages.permissionDenied,
      NOT_FOUND: messages.notFound,
      VALIDATION_FAILED: messages.validationFailed,
      CONFLICT: messages.conflict,
      DUPLICATE_APP_ID: messages.duplicateAppId,
      NETWORK_FAILED: messages.networkFailed,
      TIMEOUT: messages.timeout,
      SERVER_FAILED: messages.serverFailed,
    };
    return byCode[reason.code];
  }
  return messages.operationFailed;
}

function kindLabel(kind: EnterpriseAdminOAuthAccountKind, messages: OAuthAccountsMessages): string {
  return kind === 'official_account' ? messages.kindOfficial : messages.kindMiniProgram;
}

function accountTypeLabel(value: string | null, messages: OAuthAccountsMessages): string {
  if (value === 'service') return messages.accountTypeService;
  if (value === 'subscription') return messages.accountTypeSubscription;
  if (value === null || value.trim().length === 0) return messages.accountTypeUnset;
  return value;
}

function authorizationLabel(value: string | null, messages: OAuthAccountsMessages): string {
  if (value === null || value.trim().length === 0) return '—';
  const normalized = value.trim().toLowerCase();
  if (normalized === 'pending') return messages.authorizationPending;
  if (normalized === 'authorized') return messages.authorizationAuthorized;
  if (normalized === 'revoked') return messages.authorizationRevoked;
  if (normalized === 'failed') return messages.authorizationFailed;
  if (normalized === 'expired') return messages.authorizationExpired;
  return value;
}

function authorizationTone(value: string | null): string {
  const normalized = value?.trim().toLowerCase() ?? '';
  if (normalized === 'authorized') return 'is-active';
  if (normalized === 'pending') return 'is-pending';
  if (normalized === 'revoked' || normalized === 'failed' || normalized === 'expired') return 'is-error';
  return 'is-inactive';
}

function displayNameOf(account: EnterpriseAdminOAuthAccount): string {
  return account.displayName.trim().length > 0 ? account.displayName : account.providerAccountId;
}

function formatDateTime(value: string | null, locale: ConsoleLocale): string {
  if (value === null || value.trim().length === 0) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short' }).format(date);
}

interface OAuthAccountFormValues {
  readonly displayName: string;
  readonly appId: string;
  readonly appSecret: string;
  readonly accountType: EnterpriseAdminOAuthAccountType;
  readonly originalId: string;
  readonly redirectUri: string;
  readonly enabled: boolean;
}

function initialFormValues(account: EnterpriseAdminOAuthAccount | null): OAuthAccountFormValues {
  if (account === null) {
    return {
      displayName: '',
      appId: '',
      appSecret: '',
      accountType: 'service',
      originalId: '',
      redirectUri: '',
      enabled: true,
    };
  }
  return {
    displayName: account.displayName,
    appId: account.providerAccountId,
    appSecret: '',
    accountType: account.providerAccountType === 'subscription' ? 'subscription' : 'service',
    originalId: account.providerAccountOriginalId ?? '',
    redirectUri: '',
    enabled: account.enabled,
  };
}

function validateForm(
  values: OAuthAccountFormValues,
  editing: boolean,
  kind: EnterpriseAdminOAuthAccountKind,
  messages: OAuthAccountsMessages,
): Record<string, string> {
  const errors: Record<string, string> = {};
  if (values.displayName.trim().length === 0) errors.displayName = messages.validationDisplayNameRequired;
  if (values.appId.trim().length === 0) errors.appId = messages.validationAppIdRequired;
  if (!editing && values.appSecret.trim().length === 0) errors.appSecret = messages.validationAppSecretRequired;
  if (kind === 'official_account' && values.originalId.trim().length > 0 && !ORIGINAL_ID_PATTERN.test(values.originalId.trim())) {
    errors.originalId = messages.validationOriginalIdFormat;
  }
  return errors;
}

interface OAuthAccountFormDialogProps {
  readonly account: EnterpriseAdminOAuthAccount | null;
  readonly kind: EnterpriseAdminOAuthAccountKind;
  readonly messages: OAuthAccountsMessages;
  readonly onSubmit: (
    account: EnterpriseAdminOAuthAccount | null,
    values: OAuthAccountFormValues,
  ) => Promise<void>;
  readonly onClose: () => void;
}

function OAuthAccountFormDialog({ account, kind, messages, onSubmit, onClose }: OAuthAccountFormDialogProps) {
  const titleId = useId();
  const baseId = useId();
  const editing = account !== null;
  const [values, setValues] = useState<OAuthAccountFormValues>(() => initialFormValues(account));
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState('');
  const [busy, setBusy] = useState(false);

  const update = <K extends keyof OAuthAccountFormValues>(field: K, value: OAuthAccountFormValues[K]): void => {
    setValues((current) => ({ ...current, [field]: value }));
    setFieldErrors((current) => {
      if (!(field in current)) return current;
      const next = { ...current };
      delete next[field];
      return next;
    });
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>): void => {
    event.preventDefault();
    if (busy) return;
    const errors = validateForm(values, editing, kind, messages);
    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      return;
    }
    setFieldErrors({});
    setFormError('');
    setBusy(true);
    void onSubmit(account, values)
      .catch((reason: unknown) => setFormError(oauthAccountErrorMessage(reason, messages)))
      .finally(() => setBusy(false));
  };

  const title = editing
    ? kind === 'official_account' ? messages.editTitleOfficial : messages.editTitleMiniProgram
    : kind === 'official_account' ? messages.createTitleOfficial : messages.createTitleMiniProgram;

  return (
    <OAuthAccountDialog
      labelledBy={titleId}
      busy={busy}
      className="ea-modal is-wide ea-oauth-form-modal"
      onClose={onClose}
    >
      <form className="ea-modal-form" onSubmit={handleSubmit} noValidate>
        <div className="ea-modal-header">
          <div className="ea-oauth-dialog-heading">
            <h2 id={titleId}>{title}</h2>
            <p>{editing ? messages.editSubtitle : messages.createSubtitle}</p>
          </div>
          <button className="ea-icon-button" type="button" aria-label={messages.close} disabled={busy} onClick={onClose}>
            ×
          </button>
        </div>
        <div className="ea-modal-body">
          {formError.length > 0 ? (
            <div className="ea-message is-error" role="alert">
              <strong>{messages.operationFailed}</strong>
              <p>{formError}</p>
            </div>
          ) : null}
          <div className="ea-oauth-kind-banner">
            <span className={`ea-oauth-kind-mark is-${kind}`} aria-hidden="true">
              {kind === 'official_account' ? 'A' : 'M'}
            </span>
            <div>
              <strong>{kindLabel(kind, messages)}</strong>
              <p>{messages.integrationHint}</p>
            </div>
          </div>
          {editing ? <p className="ea-oauth-edit-hint">{messages.editCredentialsHint}</p> : null}
          <div className="ea-oauth-form-grid">
            <div className={`ea-form-field${fieldErrors.displayName === undefined ? '' : ' has-error'}`}>
              <label htmlFor={`${baseId}-display-name`}>
                {messages.fieldDisplayName} <span className="ea-oauth-required" aria-hidden="true">*</span>
              </label>
              <input
                id={`${baseId}-display-name`}
                value={values.displayName}
                disabled={busy}
                required
                autoFocus
                aria-invalid={fieldErrors.displayName !== undefined}
                onChange={(event) => update('displayName', event.target.value)}
              />
              {fieldErrors.displayName !== undefined ? (
                <small className="is-error" role="alert">{fieldErrors.displayName}</small>
              ) : (
                <small>{messages.hintDisplayName}</small>
              )}
            </div>
            <div className={`ea-form-field${fieldErrors.appId === undefined ? '' : ' has-error'}`}>
              <label htmlFor={`${baseId}-app-id`}>
                {messages.fieldAppId} <span className="ea-oauth-required" aria-hidden="true">*</span>
              </label>
              <input
                id={`${baseId}-app-id`}
                value={values.appId}
                disabled={busy}
                required
                spellCheck={false}
                placeholder={messages.placeholderAppId}
                aria-invalid={fieldErrors.appId !== undefined}
                onChange={(event) => update('appId', event.target.value)}
              />
              {fieldErrors.appId !== undefined ? (
                <small className="is-error" role="alert">{fieldErrors.appId}</small>
              ) : (
                <small>{kind === 'official_account' ? messages.hintAppIdOfficial : messages.hintAppIdMiniProgram}</small>
              )}
            </div>
            <div className={`ea-form-field ea-oauth-span-two${fieldErrors.appSecret === undefined ? '' : ' has-error'}`}>
              <label htmlFor={`${baseId}-app-secret`}>
                {messages.fieldAppSecret}
                {editing ? null : <span className="ea-oauth-required" aria-hidden="true">*</span>}
              </label>
              <textarea
                id={`${baseId}-app-secret`}
                value={values.appSecret}
                disabled={busy}
                rows={3}
                autoComplete="new-password"
                spellCheck={false}
                required={!editing}
                aria-invalid={fieldErrors.appSecret !== undefined}
                onChange={(event) => update('appSecret', event.target.value)}
              />
              {fieldErrors.appSecret !== undefined ? (
                <small className="is-error" role="alert">{fieldErrors.appSecret}</small>
              ) : (
                <small>{editing ? messages.hintAppSecretEdit : messages.hintAppSecretCreate}</small>
              )}
            </div>
            {kind === 'official_account' ? (
              <>
                <div className="ea-form-field">
                  <label htmlFor={`${baseId}-account-type`}>{messages.fieldAccountType}</label>
                  <select
                    id={`${baseId}-account-type`}
                    value={values.accountType}
                    disabled={busy}
                    onChange={(event) => update('accountType', event.target.value === 'subscription' ? 'subscription' : 'service')}
                  >
                    <option value="service">{messages.accountTypeService}</option>
                    <option value="subscription">{messages.accountTypeSubscription}</option>
                  </select>
                  <small>{messages.hintAccountType}</small>
                </div>
                <div className={`ea-form-field${fieldErrors.originalId === undefined ? '' : ' has-error'}`}>
                  <label htmlFor={`${baseId}-original-id`}>{messages.fieldOriginalId}</label>
                  <input
                    id={`${baseId}-original-id`}
                    value={values.originalId}
                    disabled={busy}
                    spellCheck={false}
                    placeholder={messages.placeholderOriginalId}
                    aria-invalid={fieldErrors.originalId !== undefined}
                    onChange={(event) => update('originalId', event.target.value)}
                  />
                  {fieldErrors.originalId !== undefined ? (
                    <small className="is-error" role="alert">{fieldErrors.originalId}</small>
                  ) : (
                    <small>{messages.hintOriginalId}</small>
                  )}
                </div>
              </>
            ) : null}
            {!editing ? (
              <div className="ea-form-field ea-oauth-span-two">
                <label htmlFor={`${baseId}-redirect-uri`}>{messages.fieldRedirectUri}</label>
                <input
                  id={`${baseId}-redirect-uri`}
                  value={values.redirectUri}
                  disabled={busy}
                  spellCheck={false}
                  placeholder={messages.placeholderRedirectUri}
                  onChange={(event) => update('redirectUri', event.target.value)}
                />
                <small>{messages.hintRedirectUri}</small>
              </div>
            ) : null}
          </div>
          <label className="ea-oauth-checkbox">
            <input
              type="checkbox"
              checked={values.enabled}
              disabled={busy}
              onChange={(event) => update('enabled', event.target.checked)}
            />
            <span>{editing ? messages.fieldEnabledEdit : messages.fieldEnabled}</span>
          </label>
          <p className="ea-oauth-enabled-hint">{messages.hintEnabled}</p>
        </div>
        <div className="ea-modal-footer">
          <button className="ea-button" type="button" disabled={busy} onClick={onClose}>{messages.cancel}</button>
          <button className="ea-button is-primary" type="submit" disabled={busy}>
            {busy ? messages.saving : messages.save}
          </button>
        </div>
      </form>
    </OAuthAccountDialog>
  );
}

interface DeleteDialogProps {
  readonly account: EnterpriseAdminOAuthAccount;
  readonly service: EnterpriseAdminOAuthAccountService;
  readonly messages: OAuthAccountsMessages;
  readonly onDeleted: () => void;
  readonly onClose: () => void;
}

function DeleteDialog({ account, service, messages, onDeleted, onClose }: DeleteDialogProps) {
  const titleId = useId();
  const [busy, setBusy] = useState(false);
  const [errorText, setErrorText] = useState('');

  const handleDelete = (): void => {
    setErrorText('');
    setBusy(true);
    void service.deleteAccount(account.id)
      .then(() => {
        showSuccessToast(messages.deletedSuccess);
        onDeleted();
        onClose();
      })
      .catch((reason: unknown) => setErrorText(oauthAccountErrorMessage(reason, messages)))
      .finally(() => setBusy(false));
  };

  return (
    <OAuthAccountDialog labelledBy={titleId} role="alertdialog" busy={busy} className="ea-confirm-dialog" onClose={onClose}>
      <h2 id={titleId}>{messages.deleteTitle}</h2>
      <p>{formatOAuthAccountMessage(messages.deleteDescription, { name: displayNameOf(account) })}</p>
      {errorText.length > 0 ? (
        <div className="ea-message is-error" role="alert">
          <strong>{messages.operationFailed}</strong>
          <p>{errorText}</p>
        </div>
      ) : null}
      <div className="ea-confirm-actions">
        <button className="ea-button" type="button" disabled={busy} onClick={onClose}>{messages.cancel}</button>
        <button className="ea-button is-primary" type="button" disabled={busy} onClick={handleDelete}>
          {busy ? messages.deleting : messages.deleteConfirm}
        </button>
      </div>
    </OAuthAccountDialog>
  );
}

export function AdminOAuthAccountsPage({ service, locale }: AdminOAuthAccountsPageProps) {
  const messages = oauthAccountsMessagesFor(locale);
  const [activeKind, setActiveKind] = useState<EnterpriseAdminOAuthAccountKind>('official_account');
  const [keyword, setKeyword] = useState('');
  const [appliedKeyword, setAppliedKeyword] = useState('');
  const [enabledFilter, setEnabledFilter] = useState<'all' | 'enabled' | 'disabled'>('all');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState<number>(DEFAULT_PAGE_SIZE);
  const [reloadToken, setReloadToken] = useState(0);
  const [result, setResult] = useState<EnterpriseAdminOAuthAccountsPage | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<unknown>(null);
  const [formTarget, setFormTarget] = useState<{ readonly kind: EnterpriseAdminOAuthAccountKind; readonly account: EnterpriseAdminOAuthAccount | null } | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<EnterpriseAdminOAuthAccount | null>(null);
  const [togglingId, setTogglingId] = useState<string | null>(null);

  const reload = useCallback((): void => {
    setReloadToken((token) => token + 1);
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => setAppliedKeyword(keyword.trim()), SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [keyword]);

  useEffect(() => {
    setPage(1);
  }, [activeKind, appliedKeyword, enabledFilter, pageSize]);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError(null);
    const query: EnterpriseAdminOAuthAccountsQuery = {
      kind: activeKind,
      page,
      pageSize,
      ...(appliedKeyword.length > 0 ? { q: appliedKeyword } : {}),
      ...(enabledFilter === 'all' ? {} : { enabled: enabledFilter === 'enabled' }),
      signal: controller.signal,
    };
    void service.listAccounts(query)
      .then((next) => {
        if (controller.signal.aborted) return;
        setResult(next);
        setLoading(false);
      })
      .catch((reason: unknown) => {
        if (controller.signal.aborted) return;
        setError(reason);
        setLoading(false);
      });
    return () => controller.abort();
  }, [service, activeKind, page, pageSize, appliedKeyword, enabledFilter, reloadToken]);

  const switchKind = (kind: EnterpriseAdminOAuthAccountKind): void => {
    if (kind === activeKind) return;
    setActiveKind(kind);
    setKeyword('');
    setAppliedKeyword('');
    setEnabledFilter('all');
    setPage(1);
  };

  const submitForm = async (
    values: OAuthAccountFormValues,
    kind: EnterpriseAdminOAuthAccountKind,
    account: EnterpriseAdminOAuthAccount | null,
  ): Promise<void> => {
    if (account === null) {
      const input: EnterpriseAdminOAuthAccountCreateInput = {
        kind,
        displayName: values.displayName.trim(),
        appId: values.appId.trim(),
        appSecret: values.appSecret,
        accountType: kind === 'official_account' ? values.accountType : null,
        originalId: kind === 'official_account' ? values.originalId.trim() || null : null,
        redirectUri: values.redirectUri.trim() || null,
        enabled: values.enabled,
      };
      await service.createAccount(input);
      showSuccessToast(messages.createdSuccess);
    } else {
      const input: EnterpriseAdminOAuthAccountUpdateInput = {
        displayName: values.displayName.trim(),
        appId: values.appId.trim(),
        appSecret: values.appSecret.trim().length > 0 ? values.appSecret : null,
        ...(kind === 'official_account'
          ? { accountType: values.accountType, originalId: values.originalId.trim() }
          : {}),
        enabled: values.enabled,
      };
      await service.updateAccount(account.id, account.integrationId, input);
      showSuccessToast(messages.updatedSuccess);
    }
    setFormTarget(null);
    reload();
  };

  const handleToggle = (account: EnterpriseAdminOAuthAccount): void => {
    if (togglingId !== null) return;
    setTogglingId(account.id);
    const nextEnabled = !account.enabled;
    void service.setAccountEnabled(account, nextEnabled)
      .then(() => {
        showSuccessToast(nextEnabled ? messages.enabledSuccess : messages.disabledSuccess);
        reload();
      })
      .catch((reason: unknown) => {
        showErrorToast(oauthAccountErrorMessage(reason, messages));
      })
      .finally(() => setTogglingId(null));
  };

  const filtersActive = appliedKeyword.length > 0 || enabledFilter !== 'all';
  const resetFilters = (): void => {
    setKeyword('');
    setAppliedKeyword('');
    setEnabledFilter('all');
  };
  const errorText = error === null ? '' : oauthAccountErrorMessage(error, messages);
  const items = result?.items ?? [];
  const canPrevious = page > 1 && !loading;
  const canNext = result?.hasMore === true && !loading;
  const createLabel = activeKind === 'official_account' ? messages.createOfficial : messages.createMiniProgram;
  const emptyTitle = activeKind === 'official_account' ? messages.emptyOfficial : messages.emptyMiniProgram;
  const emptyHint = activeKind === 'official_account' ? messages.emptyHintOfficial : messages.emptyHintMiniProgram;

  return (
    <div className="ea-page-stack ea-oauth-accounts-page">
      <h2 className="ea-sr-only">{messages.title}</h2>
      <p className="ea-oauth-subtitle">{messages.subtitle}</p>
      <div className="ea-tabs" role="tablist" aria-label={messages.tabsLabel}>
        {ENTERPRISE_ADMIN_OAUTH_ACCOUNT_KINDS.map((kind) => (
          <button
            key={kind}
            id={`ea-oauth-tab-${kind}`}
            className={`ea-tab${activeKind === kind ? ' is-active' : ''}`}
            type="button"
            role="tab"
            aria-selected={activeKind === kind}
            aria-controls={`ea-oauth-panel-${kind}`}
            onClick={() => switchKind(kind)}
          >
            {kind === 'official_account' ? messages.tabOfficial : messages.tabMiniProgram}
          </button>
        ))}
      </div>
      <section
        id={`ea-oauth-panel-${activeKind}`}
        className="ea-panel ea-table-panel"
        role="tabpanel"
        aria-labelledby={`ea-oauth-tab-${activeKind}`}
      >
        <div className="ea-table-toolbar">
          <label className="ea-search-field">
            <input
              value={keyword}
              onChange={(event) => setKeyword(event.target.value)}
              placeholder={messages.searchPlaceholder}
              aria-label={messages.search}
            />
            {keyword.length > 0 ? (
              <button type="button" aria-label={messages.resetFilters} onClick={() => setKeyword('')}>×</button>
            ) : null}
          </label>
          <label className="ea-select-field">
            <span>{messages.statusFilter}</span>
            <select
              value={enabledFilter}
              onChange={(event) => setEnabledFilter(event.target.value as 'all' | 'enabled' | 'disabled')}
            >
              <option value="all">{messages.allStatuses}</option>
              <option value="enabled">{messages.statusEnabled}</option>
              <option value="disabled">{messages.statusDisabled}</option>
            </select>
          </label>
          <span className="ea-toolbar-spacer" />
          <button className="ea-button" type="button" disabled={loading} onClick={reload}>{messages.refresh}</button>
          <button
            className="ea-button is-primary"
            type="button"
            onClick={() => setFormTarget({ kind: activeKind, account: null })}
          >
            {createLabel}
          </button>
        </div>
        {result?.truncated === true ? (
          <p className="ea-oauth-truncated" role="status">{messages.truncatedHint}</p>
        ) : null}
        <div className="ea-table-scroll">
          <table className="ea-table ea-oauth-accounts-table">
            <caption className="ea-sr-only">{messages.title}</caption>
            <thead>
              <tr>
                <th>{messages.colAccount}</th>
                <th>{messages.colAppId}</th>
                <th>{messages.colType}</th>
                <th>{messages.colStatus}</th>
                <th>{messages.colAuthorization}</th>
                <th>{messages.colLastVerified}</th>
                <th>{messages.colUpdatedAt}</th>
                <th className="ea-action-cell">{messages.colActions}</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={8}>
                    <div className="ea-table-state" role="status">{messages.loading}</div>
                  </td>
                </tr>
              ) : error !== null ? (
                <tr>
                  <td colSpan={8}>
                    <div className="ea-table-state" role="alert">
                      <strong>{messages.loadFailed}</strong>
                      <p>{errorText}</p>
                      <button className="ea-button" type="button" onClick={reload}>{messages.retry}</button>
                    </div>
                  </td>
                </tr>
              ) : items.length > 0 ? (
                items.map((account) => (
                  <tr key={account.id}>
                    <td>
                      <span className="ea-oauth-account-cell">
                        <strong>{displayNameOf(account)}</strong>
                        <small>
                          {account.resourceAccountKind === 'official_account'
                            ? `${accountTypeLabel(account.providerAccountType, messages)}${account.providerAccountOriginalId !== null ? ` · ${account.providerAccountOriginalId}` : ''}`
                            : messages.kindMiniProgram}
                        </small>
                      </span>
                    </td>
                    <td><span className="ea-oauth-app-id">{account.providerAccountId || '—'}</span></td>
                    <td>
                      {account.resourceAccountKind === 'official_account'
                        ? accountTypeLabel(account.providerAccountType, messages)
                        : messages.kindMiniProgram}
                    </td>
                    <td>
                      <span className={`ea-status-badge ${account.enabled ? 'is-active' : 'is-inactive'}`}>
                        <i />{account.enabled ? messages.statusEnabled : messages.statusDisabled}
                      </span>
                    </td>
                    <td>
                      <span className={`ea-status-badge ${authorizationTone(account.authorizationStatus)}`}>
                        <i />{authorizationLabel(account.authorizationStatus, messages)}
                      </span>
                    </td>
                    <td>
                      {account.lastVerifiedAt === null
                        ? <span>{messages.lastVerifiedNever}</span>
                        : formatDateTime(account.lastVerifiedAt, locale)}
                    </td>
                    <td>{formatDateTime(account.updatedAt, locale)}</td>
                    <td className="ea-action-cell">
                      <div className="ea-oauth-row-actions">
                        <button
                          type="button"
                          onClick={() => setFormTarget({ kind: account.resourceAccountKind, account })}
                        >
                          {messages.actionEdit}
                        </button>
                        <button
                          type="button"
                          disabled={togglingId !== null}
                          onClick={() => handleToggle(account)}
                        >
                          {togglingId === account.id
                            ? messages.updating
                            : account.enabled ? messages.actionDisable : messages.actionEnable}
                        </button>
                        <button type="button" onClick={() => setDeleteTarget(account)}>{messages.actionDelete}</button>
                      </div>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={8}>
                    <div className="ea-table-state">
                      <strong>{filtersActive ? messages.noResults : emptyTitle}</strong>
                      {filtersActive ? (
                        <button className="ea-button" type="button" onClick={resetFilters}>{messages.resetFilters}</button>
                      ) : (
                        <>
                          <p>{emptyHint}</p>
                          <button
                            className="ea-button is-primary"
                            type="button"
                            onClick={() => setFormTarget({ kind: activeKind, account: null })}
                          >
                            {createLabel}
                          </button>
                        </>
                      )}
                    </div>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <div className="ea-pagination">
          <span>
            {result !== null
              ? formatOAuthAccountMessage(messages.totalCount, { count: result.total })
              : formatOAuthAccountMessage(messages.loadedCount, { count: items.length })}
          </span>
          <span className="ea-toolbar-spacer" />
          <label className="ea-select-field">
            <span>{messages.pageSizeLabel}</span>
            <select value={pageSize} onChange={(event) => setPageSize(Number(event.target.value))}>
              {PAGE_SIZES.map((size) => <option key={size} value={size}>{size}</option>)}
            </select>
          </label>
          <button className="ea-button" type="button" disabled={!canPrevious} onClick={() => setPage((value) => Math.max(1, value - 1))}>
            {messages.previousPage}
          </button>
          <span>{page}</span>
          <button className="ea-button" type="button" disabled={!canNext} onClick={() => setPage((value) => value + 1)}>
            {messages.nextPage}
          </button>
        </div>
      </section>

      {formTarget !== null ? (
        <OAuthAccountFormDialog
          key={formTarget.account === null ? `new-${formTarget.kind}` : formTarget.account.id}
          account={formTarget.account}
          kind={formTarget.kind}
          messages={messages}
          onSubmit={(account, values) => submitForm(values, formTarget.kind, account)}
          onClose={() => setFormTarget(null)}
        />
      ) : null}
      {deleteTarget !== null ? (
        <DeleteDialog
          key={deleteTarget.id}
          account={deleteTarget}
          service={service}
          messages={messages}
          onDeleted={reload}
          onClose={() => setDeleteTarget(null)}
        />
      ) : null}
    </div>
  );
}
