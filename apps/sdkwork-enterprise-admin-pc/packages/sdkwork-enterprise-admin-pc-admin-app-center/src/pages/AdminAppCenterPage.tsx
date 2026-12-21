import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from 'react';
import { showSuccessToast, type ConsoleLocale } from '@sdkwork/enterprise-admin-pc-core';
import type {
  AppKind,
  AppOwnerType,
  AppPublishEnvironment,
  AppResponse,
  AppStatus,
} from '@sdkwork/deployments-app-sdk';
import { appCenterMessagesFor, type AppCenterMessages } from '../i18n/index.ts';
import {
  ENTERPRISE_ADMIN_APP_ENVIRONMENTS,
  EnterpriseAdminAppCenterServiceError,
  EnterpriseAdminAppCenterValidationError,
  type EnterpriseAdminAppCenterEnvironment,
  type EnterpriseAdminAppCenterLink,
  type EnterpriseAdminAppCenterPage as EnterpriseAdminAppCenterListPage,
  type EnterpriseAdminAppCenterPaymentAccount,
  type EnterpriseAdminAppCenterQuery,
  type EnterpriseAdminAppCenterService,
} from '../services/enterpriseAdminAppCenterService.ts';
import './appCenter.css';

const DEFAULT_PAGE_SIZE = 20;
const PAGE_SIZES = [10, 20, 50, 100] as const;
const SEARCH_DEBOUNCE_MS = 250;

/** Every application kind published by the Deploy app contract. */
const APP_KINDS: readonly AppKind[] = [
  'H5_WEB',
  'PC_WEB',
  'WECHAT_MINIPROGRAM',
  'DOUYIN_MINIPROGRAM',
  'FLUTTER_APP',
  'IOS_APP',
  'ANDROID_APP',
  'HARMONYOS_APP',
  'DESKTOP_APP',
  'API_SERVICE',
  'STATIC_WEB',
  'SPA_WEB',
];

export interface AdminAppCenterPageProps {
  readonly service: EnterpriseAdminAppCenterService;
  readonly locale: ConsoleLocale;
  /** Optional console navigation hook: jumps to the payment configuration page. */
  readonly onOpenPaymentConfig?: () => void;
}

/** Fill `{name}`-style placeholders with the values a message declares. */
export function formatAppCenterMessage(
  template: string,
  values: Readonly<Record<string, string | number>>,
): string {
  return Object.entries(values).reduce(
    (text, [key, value]) => text.replaceAll(`{${key}}`, String(value)),
    template,
  );
}

/** Maps a typed service/validation failure onto localized copy. */
export function appCenterErrorMessage(reason: unknown, messages: AppCenterMessages): string {
  if (reason instanceof EnterpriseAdminAppCenterValidationError) return messages.validationFailed;
  if (reason instanceof EnterpriseAdminAppCenterServiceError) {
    const byCode: Readonly<Record<EnterpriseAdminAppCenterServiceError['code'], string>> = {
      AUTH_REQUIRED: messages.authRequired,
      ORGANIZATION_LOGIN_REQUIRED: messages.organizationLoginRequired,
      PERMISSION_DENIED: messages.permissionDenied,
      NOT_FOUND: messages.notFound,
      VALIDATION_FAILED: messages.validationFailed,
      CONFLICT: messages.conflict,
      NETWORK_FAILED: messages.networkFailed,
      TIMEOUT: messages.timeout,
      SERVER_FAILED: messages.serverFailed,
    };
    return byCode[reason.code];
  }
  return messages.operationFailed;
}

const KIND_LABEL_KEYS: Readonly<Record<AppKind, keyof AppCenterMessages>> = {
  STATIC_WEB: 'kindStaticWeb',
  SPA_WEB: 'kindSpaWeb',
  H5_WEB: 'kindH5Web',
  PC_WEB: 'kindPcWeb',
  API_SERVICE: 'kindApiService',
  WECHAT_MINIPROGRAM: 'kindWechatMiniProgram',
  DOUYIN_MINIPROGRAM: 'kindDouyinMiniProgram',
  IOS_APP: 'kindIosApp',
  ANDROID_APP: 'kindAndroidApp',
  HARMONYOS_APP: 'kindHarmonyosApp',
  FLUTTER_APP: 'kindFlutterApp',
  DESKTOP_APP: 'kindDesktopApp',
};

const STATUS_LABEL_KEYS: Readonly<Record<AppStatus, keyof AppCenterMessages>> = {
  DRAFT: 'appStatusDraft',
  READY: 'appStatusReady',
  ACTIVE: 'appStatusActive',
  PAUSED: 'appStatusPaused',
  ARCHIVED: 'appStatusArchived',
  FAILED: 'appStatusFailed',
};

const STATUS_TONE: Readonly<Record<AppStatus, string>> = {
  DRAFT: 'is-inactive',
  READY: 'is-pending',
  ACTIVE: 'is-active',
  PAUSED: 'is-pending',
  ARCHIVED: 'is-expired',
  FAILED: 'is-error',
};

const OWNER_LABEL_KEYS: Readonly<Record<AppOwnerType, keyof AppCenterMessages>> = {
  ORGANIZATION: 'ownerOrganization',
  TENANT: 'ownerTenant',
  PLATFORM: 'ownerPlatform',
  USER: 'ownerUser',
};

const APP_ENVIRONMENT_LABEL_KEYS: Readonly<Record<AppPublishEnvironment, keyof AppCenterMessages>> = {
  development: 'envDevelopment',
  test: 'envTest',
  staging: 'envStaging',
  demo: 'envDemo',
  production: 'envProduction',
};

const PAYMENT_ENVIRONMENT_LABEL_KEYS: Readonly<Record<string, keyof AppCenterMessages>> = {
  development: 'payEnvDevelopment',
  sandbox: 'payEnvSandbox',
  production: 'payEnvProduction',
};

const PAYMENT_STATUS_LABEL_KEYS: Readonly<Record<string, keyof AppCenterMessages>> = {
  active: 'payStatusActive',
  inactive: 'payStatusInactive',
  suspended: 'payStatusSuspended',
  deprecated: 'payStatusDeprecated',
};

const PROVIDER_LABEL_KEYS: Readonly<Record<string, keyof AppCenterMessages>> = {
  stripe: 'providerStripe',
  alipay: 'providerAlipay',
  wechat_pay: 'providerWechatPay',
  sandbox: 'providerSandbox',
};

function appKindLabel(kind: AppKind, messages: AppCenterMessages): string {
  const key = KIND_LABEL_KEYS[kind];
  return key === undefined ? messages.kindUnknown : messages[key];
}

function appStatusLabel(status: AppStatus, messages: AppCenterMessages): string {
  const key = STATUS_LABEL_KEYS[status];
  return key === undefined ? messages.appStatusUnknown : messages[key];
}

function ownerLabel(owner: AppOwnerType, messages: AppCenterMessages): string {
  const key = OWNER_LABEL_KEYS[owner];
  return key === undefined ? messages.ownerUnknown : messages[key];
}

function appEnvironmentLabel(value: string, messages: AppCenterMessages): string {
  const key = APP_ENVIRONMENT_LABEL_KEYS[value as AppPublishEnvironment];
  return key === undefined ? value : messages[key];
}

function paymentEnvironmentLabel(value: string, messages: AppCenterMessages): string {
  const key = PAYMENT_ENVIRONMENT_LABEL_KEYS[value];
  return key === undefined ? value : messages[key];
}

function paymentStatusLabel(value: string, messages: AppCenterMessages): string {
  const key = PAYMENT_STATUS_LABEL_KEYS[value];
  return key === undefined ? value : messages[key];
}

function providerLabel(value: string | undefined, messages: AppCenterMessages): string {
  if (value === undefined) return messages.providerUnknown;
  const key = PROVIDER_LABEL_KEYS[value];
  return key === undefined ? value : messages[key];
}

function paymentAccountName(account: EnterpriseAdminAppCenterPaymentAccount): string {
  const name = account.accountName?.trim() ?? '';
  return name.length > 0 ? name : account.accountNo;
}

function paymentAccountOptionLabel(account: EnterpriseAdminAppCenterPaymentAccount, messages: AppCenterMessages): string {
  return [
    paymentAccountName(account),
    account.accountNo,
    providerLabel(account.providerCode, messages),
    paymentEnvironmentLabel(account.environment, messages),
  ].join(' · ');
}

function formatDateTime(value: string | undefined, locale: ConsoleLocale): string {
  if (value === undefined || value.trim().length === 0) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short' }).format(date);
}

function metadataString(metadata: Record<string, unknown> | undefined, field: string): string | undefined {
  const value = metadata?.[field];
  return typeof value === 'string' && value.trim().length > 0 ? value : undefined;
}

/** Resolve the enterprise payment account a resource link refers to, when it is still configured. */
function resolveLinkedAccount(
  link: EnterpriseAdminAppCenterLink,
  accounts: readonly EnterpriseAdminAppCenterPaymentAccount[],
): EnterpriseAdminAppCenterPaymentAccount | undefined {
  const accountId = metadataString(link.metadata, 'accountId');
  if (accountId !== undefined) {
    const byId = accounts.find((account) => account.id === accountId);
    if (byId !== undefined) return byId;
  }
  return accounts.find((account) => account.accountNo === link.resourceRef
    && (link.providerCode === undefined || account.providerCode === link.providerCode));
}

function linkAlreadyBound(link: EnterpriseAdminAppCenterLink, account: EnterpriseAdminAppCenterPaymentAccount): boolean {
  return link.resourceRef === account.accountNo
    && (link.providerCode === undefined || link.providerCode === account.providerCode);
}

function useDialogFocus(
  onClose: () => void,
  busy: boolean,
  dialogRef: RefObject<HTMLElement | null>,
): void {
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  const busyRef = useRef(busy);
  busyRef.current = busy;

  useEffect(() => {
    const dialog = dialogRef.current;
    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    dialog?.focus();

    const focusableSelector = [
      'button:not(:disabled)',
      'input:not(:disabled):not([tabindex="-1"])',
      'select:not(:disabled)',
      'textarea:not(:disabled)',
      '[tabindex]:not([tabindex="-1"])',
    ].join(', ');

    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') {
        event.preventDefault();
        if (!busyRef.current) closeRef.current();
        return;
      }
      if (event.key !== 'Tab' || dialog === null) return;
      const focusable = [...dialog.querySelectorAll<HTMLElement>(focusableSelector)];
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (first === undefined || last === undefined) return;
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = previousOverflow;
      if (previousFocus?.isConnected) previousFocus.focus();
    };
  }, [dialogRef]);
}

interface DialogProps {
  readonly labelledBy: string;
  readonly busy?: boolean;
  readonly className?: string;
  readonly children: ReactNode;
  readonly onClose: () => void;
}

function Dialog({ labelledBy, busy = false, className = 'ea-modal', children, onClose }: DialogProps) {
  const dialogRef = useRef<HTMLElement | null>(null);
  useDialogFocus(onClose, busy, dialogRef);
  return (
    <div
      className="ea-overlay"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !busy) onClose();
      }}
    >
      <section
        ref={dialogRef}
        className={className}
        role="dialog"
        aria-modal="true"
        aria-labelledby={labelledBy}
        aria-busy={busy}
        tabIndex={-1}
      >
        {children}
      </section>
    </div>
  );
}

interface LoadState<T> {
  readonly status: 'loading' | 'ready' | 'error';
  readonly items: readonly T[];
  readonly error: unknown;
}

const LOADING_ENVIRONMENTS: LoadState<EnterpriseAdminAppCenterEnvironment> = { status: 'loading', items: [], error: null };
const LOADING_LINKS: LoadState<EnterpriseAdminAppCenterLink> = { status: 'loading', items: [], error: null };
const LOADING_ACCOUNTS: LoadState<EnterpriseAdminAppCenterPaymentAccount> = { status: 'loading', items: [], error: null };

interface AppDetailDialogProps {
  readonly app: AppResponse;
  readonly service: EnterpriseAdminAppCenterService;
  readonly messages: AppCenterMessages;
  readonly locale: ConsoleLocale;
  readonly onOpenPaymentConfig?: () => void;
  readonly onClose: () => void;
}

function AppDetailDialog({ app, service, messages, locale, onOpenPaymentConfig, onClose }: AppDetailDialogProps) {
  const titleId = useId();
  const [environments, setEnvironments] = useState<LoadState<EnterpriseAdminAppCenterEnvironment>>(LOADING_ENVIRONMENTS);
  const [links, setLinks] = useState<LoadState<EnterpriseAdminAppCenterLink>>(LOADING_LINKS);
  const [accounts, setAccounts] = useState<LoadState<EnterpriseAdminAppCenterPaymentAccount>>(LOADING_ACCOUNTS);
  const [accountsTruncated, setAccountsTruncated] = useState(false);
  const [environmentReload, setEnvironmentReload] = useState(0);
  const [linkReload, setLinkReload] = useState(0);
  const [accountReload, setAccountReload] = useState(0);
  const [selectedEnvironment, setSelectedEnvironment] = useState<AppPublishEnvironment | ''>('');
  const [selectedAccountId, setSelectedAccountId] = useState('');
  const [makeDefault, setMakeDefault] = useState(false);
  const [binding, setBinding] = useState(false);
  const [bindError, setBindError] = useState('');
  const [unbindingId, setUnbindingId] = useState<string | null>(null);
  const [linkError, setLinkError] = useState('');

  useEffect(() => {
    let active = true;
    setEnvironments(LOADING_ENVIRONMENTS);
    void service.listEnvironments(app.id, app.defaultEnvironment)
      .then((items) => {
        if (!active) return;
        setEnvironments({ status: 'ready', items, error: null });
        const fallback = app.defaultEnvironment.trim().toLowerCase();
        setSelectedEnvironment((current) => (
          current !== '' && items.some((entry) => entry.key === current)
            ? current
            : items.find((entry) => entry.key === fallback)?.key ?? items[0]?.key ?? ''
        ));
      })
      .catch((reason: unknown) => {
        if (active) setEnvironments({ status: 'error', items: [], error: reason });
      });
    return () => {
      active = false;
    };
  }, [app.id, app.defaultEnvironment, service, environmentReload]);

  useEffect(() => {
    let active = true;
    setLinks(LOADING_LINKS);
    void service.listPaymentLinks(app.id)
      .then((items) => {
        if (active) setLinks({ status: 'ready', items, error: null });
      })
      .catch((reason: unknown) => {
        if (active) setLinks({ status: 'error', items: [], error: reason });
      });
    return () => {
      active = false;
    };
  }, [app.id, service, linkReload]);

  useEffect(() => {
    let active = true;
    setAccounts(LOADING_ACCOUNTS);
    void service.listPaymentAccounts()
      .then((result) => {
        if (!active) return;
        setAccounts({ status: 'ready', items: result.items, error: null });
        setAccountsTruncated(result.truncated);
      })
      .catch((reason: unknown) => {
        if (active) setAccounts({ status: 'error', items: [], error: reason });
      });
    return () => {
      active = false;
    };
  }, [service, accountReload]);

  const boundLinks = useMemo(
    () => links.items.filter((link) => link.environment === selectedEnvironment),
    [links.items, selectedEnvironment],
  );
  const activeAccounts = useMemo(
    () => accounts.items.filter((account) => account.status === 'active'),
    [accounts.items],
  );
  const availableAccounts = useMemo(
    () => activeAccounts.filter((account) => !boundLinks.some((link) => linkAlreadyBound(link, account))),
    [activeAccounts, boundLinks],
  );
  const selectedAccount = availableAccounts.find((account) => account.id === selectedAccountId) ?? null;

  const handleBind = (): void => {
    if (selectedEnvironment === '' || binding) return;
    if (selectedAccount === null) {
      setBindError(messages.bindRequiresAccount);
      return;
    }
    setBindError('');
    setBinding(true);
    void service.bindPaymentAccount(app.id, selectedEnvironment, selectedAccount, makeDefault)
      .then(() => {
        showSuccessToast(messages.bindSuccess);
        setSelectedAccountId('');
        setMakeDefault(false);
        setLinkReload((value) => value + 1);
      })
      .catch((reason: unknown) => setBindError(appCenterErrorMessage(reason, messages)))
      .finally(() => setBinding(false));
  };

  const handleUnbind = (link: EnterpriseAdminAppCenterLink): void => {
    if (unbindingId !== null || binding) return;
    setLinkError('');
    setUnbindingId(link.id);
    void service.unbindPaymentAccount(app.id, link.id)
      .then(() => {
        showSuccessToast(messages.unbindSuccess);
        setLinkReload((value) => value + 1);
      })
      .catch((reason: unknown) => setLinkError(appCenterErrorMessage(reason, messages)))
      .finally(() => setUnbindingId(null));
  };

  const busy = binding || unbindingId !== null;
  const environmentOptions = environments.items;

  return (
    <Dialog labelledBy={titleId} busy={busy} className="ea-modal is-wide" onClose={onClose}>
      <div className="ea-modal-header">
        <div>
          <h2 id={titleId}>{app.name}</h2>
          <p className="ea-drawer-hint">{app.slug} · {app.id}</p>
        </div>
        <button className="ea-icon-button" type="button" aria-label={messages.close} disabled={busy} onClick={onClose}>
          ×
        </button>
      </div>
      <div className="ea-modal-body ea-app-center-detail">
        <p className="ea-app-center-description">
          {app.description !== undefined && app.description.trim().length > 0 ? app.description : messages.detailDescriptionEmpty}
        </p>
        <dl className="ea-app-center-detail-grid">
          <div><dt>{messages.detailKind}</dt><dd>{appKindLabel(app.appKind, messages)}</dd></div>
          <div>
            <dt>{messages.detailStatus}</dt>
            <dd>
              <span className={`ea-status-badge ${STATUS_TONE[app.appStatus] ?? 'is-inactive'}`}>
                <i />{appStatusLabel(app.appStatus, messages)}
              </span>
            </dd>
          </div>
          <div><dt>{messages.detailOwner}</dt><dd>{ownerLabel(app.ownershipScope, messages)}</dd></div>
          <div><dt>{messages.detailEnvironment}</dt><dd>{appEnvironmentLabel(app.defaultEnvironment, messages)}</dd></div>
          <div>
            <dt>{messages.detailDomain}</dt>
            <dd>
              {app.appDomainLabel !== undefined && app.appDomainLabel.length > 0 ? app.appDomainLabel : '—'}
              {app.appDomainSuffixes !== undefined && app.appDomainSuffixes.length > 0 ? (
                <small> · {app.appDomainSuffixes.join(', ')}</small>
              ) : null}
            </dd>
          </div>
          <div><dt>{messages.detailSlug}</dt><dd>{app.slug}</dd></div>
          <div><dt>{messages.detailUpdatedAt}</dt><dd>{formatDateTime(app.updatedAt, locale)}</dd></div>
        </dl>

        <section className="ea-app-center-bindings-section" aria-label={messages.bindingsTitle}>
          <h3>{messages.bindingsTitle}</h3>
          <p className="ea-drawer-hint">{messages.bindingsIntro}</p>
          {environments.status === 'loading' ? (
            <p role="status">{messages.bindingsLoading}</p>
          ) : environments.status === 'error' ? (
            <div className="ea-message is-error" role="alert">
              <strong>{messages.bindingsLoadFailed}</strong>
              <p>{appCenterErrorMessage(environments.error, messages)}</p>
              <button className="ea-button" type="button" onClick={() => setEnvironmentReload((value) => value + 1)}>
                {messages.retry}
              </button>
            </div>
          ) : environmentOptions.length === 0 ? (
            <p>{messages.noLifecycleEnvironment}</p>
          ) : (
            <>
              <label className="ea-form-field">
                <span>{messages.environmentSelectLabel}</span>
                <select
                  value={selectedEnvironment}
                  disabled={busy}
                  onChange={(event) => setSelectedEnvironment(event.target.value as AppPublishEnvironment)}
                >
                  {environmentOptions.map((entry) => (
                    <option key={entry.key} value={entry.key}>{appEnvironmentLabel(entry.key, messages)}</option>
                  ))}
                </select>
              </label>

              <h4>{messages.boundTitle}</h4>
              {links.status === 'loading' ? (
                <p role="status">{messages.bindingsLoading}</p>
              ) : links.status === 'error' ? (
                <div className="ea-message is-error" role="alert">
                  <strong>{messages.bindingsLoadFailed}</strong>
                  <p>{appCenterErrorMessage(links.error, messages)}</p>
                  <button className="ea-button" type="button" onClick={() => setLinkReload((value) => value + 1)}>
                    {messages.retry}
                  </button>
                </div>
              ) : boundLinks.length === 0 ? (
                <p>{messages.boundEmpty}</p>
              ) : (
                <ul className="ea-app-center-binding-list">
                  {boundLinks.map((link) => {
                    const account = resolveLinkedAccount(link, accounts.items);
                    const metadataName = metadataString(link.metadata, 'accountName');
                    return (
                      <li key={link.id}>
                        <div className="ea-app-center-binding-identity">
                          <strong>
                            {account !== undefined
                              ? paymentAccountName(account)
                              : metadataName ?? link.resourceRef}
                          </strong>
                          <small>
                            {link.resourceRef} · {providerLabel(link.providerCode ?? account?.providerCode, messages)}
                            {account !== undefined ? ` · ${paymentEnvironmentLabel(account.environment, messages)}` : ''}
                          </small>
                          {account !== undefined ? (
                            <small>{paymentStatusLabel(account.status, messages)}</small>
                          ) : accounts.status === 'ready' ? (
                            <small>{messages.linkedAccountUnknown}</small>
                          ) : null}
                        </div>
                        <div className="ea-app-center-binding-actions">
                          {link.isDefault ? (
                            <span className="ea-status-badge is-active"><i />{messages.defaultBadge}</span>
                          ) : null}
                          <button
                            className="ea-button"
                            type="button"
                            disabled={busy}
                            onClick={() => handleUnbind(link)}
                          >
                            {unbindingId === link.id ? messages.unbinding : messages.unbindAction}
                          </button>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
              {linkError.length > 0 ? (
                <div className="ea-message is-error" role="alert">
                  <strong>{messages.operationFailed}</strong>
                  <p>{linkError}</p>
                </div>
              ) : null}

              <h4>{messages.availableTitle}</h4>
              {accounts.status === 'loading' ? (
                <p role="status">{messages.paymentAccountsLoading}</p>
              ) : accounts.status === 'error' ? (
                <div className="ea-message is-error" role="alert">
                  <strong>{messages.paymentAccountsLoadFailed}</strong>
                  <p>{appCenterErrorMessage(accounts.error, messages)}</p>
                  <button className="ea-button" type="button" onClick={() => setAccountReload((value) => value + 1)}>
                    {messages.retry}
                  </button>
                </div>
              ) : accounts.items.length === 0 ? (
                <div className="ea-message is-warning" role="status">
                  <strong>{messages.paymentAccountsEmpty}</strong>
                  {onOpenPaymentConfig !== undefined ? (
                    <button className="ea-button" type="button" onClick={onOpenPaymentConfig}>
                      {messages.openPaymentConfig}
                    </button>
                  ) : null}
                </div>
              ) : activeAccounts.length === 0 ? (
                <div className="ea-message is-warning" role="status">
                  <strong>{messages.availableNoActive}</strong>
                  {onOpenPaymentConfig !== undefined ? (
                    <button className="ea-button" type="button" onClick={onOpenPaymentConfig}>
                      {messages.openPaymentConfig}
                    </button>
                  ) : null}
                </div>
              ) : availableAccounts.length === 0 ? (
                <p>{messages.availableEmpty}</p>
              ) : (
                <>
                  {accountsTruncated ? <p className="ea-drawer-hint">{messages.paymentAccountsTruncated}</p> : null}
                  <label className="ea-form-field">
                    <span>{messages.bindAccountLabel}</span>
                    <select
                      value={selectedAccountId}
                      disabled={binding}
                      onChange={(event) => setSelectedAccountId(event.target.value)}
                    >
                      <option value="">{messages.bindAccountPlaceholder}</option>
                      {availableAccounts.map((account) => (
                        <option key={account.id} value={account.id}>
                          {paymentAccountOptionLabel(account, messages)}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="ea-app-center-checkbox">
                    <input
                      type="checkbox"
                      checked={makeDefault}
                      disabled={binding}
                      onChange={(event) => setMakeDefault(event.target.checked)}
                    />
                    <span>{messages.bindDefaultLabel}</span>
                  </label>
                  {bindError.length > 0 ? (
                    <div className="ea-message is-error" role="alert">
                      <strong>{messages.operationFailed}</strong>
                      <p>{bindError}</p>
                    </div>
                  ) : null}
                  <button className="ea-button is-primary" type="button" disabled={binding} onClick={handleBind}>
                    {binding ? messages.binding : messages.bindAction}
                  </button>
                </>
              )}
            </>
          )}
        </section>
      </div>
      <div className="ea-modal-footer">
        <button className="ea-button" type="button" disabled={busy} onClick={onClose}>{messages.close}</button>
      </div>
    </Dialog>
  );
}

export function AdminAppCenterPage({ service, locale, onOpenPaymentConfig }: AdminAppCenterPageProps) {
  const messages = appCenterMessagesFor(locale);
  const [keyword, setKeyword] = useState('');
  const [appliedKeyword, setAppliedKeyword] = useState('');
  const [appKind, setAppKind] = useState<AppKind | 'all'>('all');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState<number>(DEFAULT_PAGE_SIZE);
  const [reloadToken, setReloadToken] = useState(0);
  const [result, setResult] = useState<EnterpriseAdminAppCenterListPage | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<unknown>(null);
  const [detailTarget, setDetailTarget] = useState<AppResponse | null>(null);

  const reload = useCallback((): void => {
    setReloadToken((token) => token + 1);
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => setAppliedKeyword(keyword.trim()), SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [keyword]);

  useEffect(() => {
    setPage(1);
  }, [appliedKeyword, appKind, pageSize]);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError(null);
    const query: EnterpriseAdminAppCenterQuery = {
      page,
      pageSize,
      ...(appliedKeyword.length > 0 ? { keyword: appliedKeyword } : {}),
      ...(appKind === 'all' ? {} : { appKind }),
      signal: controller.signal,
    };
    void service.listApps(query)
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
  }, [service, page, pageSize, appliedKeyword, appKind, reloadToken]);

  const filtersActive = appliedKeyword.length > 0 || appKind !== 'all';
  const resetFilters = (): void => {
    setKeyword('');
    setAppliedKeyword('');
    setAppKind('all');
  };
  const errorText = error === null ? '' : appCenterErrorMessage(error, messages);
  const items = result?.items ?? [];
  const canPrevious = page > 1 && !loading;
  const canNext = result?.hasMore === true && !loading;

  return (
    <div className="ea-page-stack ea-app-center-page">
      <h2 className="ea-sr-only">{messages.title}</h2>
      <p className="ea-app-center-subtitle">{messages.subtitle}</p>
      <section className="ea-panel ea-table-panel" aria-label={messages.title}>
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
            <span>{messages.kindFilter}</span>
            <select value={appKind} onChange={(event) => setAppKind(event.target.value as AppKind | 'all')}>
              <option value="all">{messages.allKinds}</option>
              {APP_KINDS.map((kind) => (
                <option key={kind} value={kind}>{appKindLabel(kind, messages)}</option>
              ))}
            </select>
          </label>
          <span className="ea-toolbar-spacer" />
          <button className="ea-button" type="button" disabled={loading} onClick={reload}>{messages.refresh}</button>
        </div>
        <div className="ea-table-scroll">
          <table className="ea-table ea-app-center-table">
            <caption className="ea-sr-only">{messages.title}</caption>
            <thead>
              <tr>
                <th>{messages.colApplication}</th>
                <th>{messages.colKind}</th>
                <th>{messages.colStatus}</th>
                <th>{messages.colEnvironment}</th>
                <th>{messages.colDomain}</th>
                <th>{messages.colUpdatedAt}</th>
                <th className="ea-action-cell">{messages.colActions}</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={7}>
                    <div className="ea-table-state" role="status">{messages.loading}</div>
                  </td>
                </tr>
              ) : error !== null ? (
                <tr>
                  <td colSpan={7}>
                    <div className="ea-table-state" role="alert">
                      <strong>{messages.loadFailed}</strong>
                      <p>{errorText}</p>
                      <button className="ea-button" type="button" onClick={reload}>{messages.retry}</button>
                    </div>
                  </td>
                </tr>
              ) : items.length > 0 ? (
                items.map((app) => (
                  <tr key={app.id}>
                    <td>
                      <span className="ea-app-center-identity">
                        <button className="ea-text-button" type="button" onClick={() => setDetailTarget(app)}>
                          <strong>{app.name}</strong>
                        </button>
                        <small>{app.slug}</small>
                      </span>
                    </td>
                    <td>{appKindLabel(app.appKind, messages)}</td>
                    <td>
                      <span className={`ea-status-badge ${STATUS_TONE[app.appStatus] ?? 'is-inactive'}`}>
                        <i />{appStatusLabel(app.appStatus, messages)}
                      </span>
                    </td>
                    <td>{appEnvironmentLabel(app.defaultEnvironment, messages)}</td>
                    <td>
                      <span className="ea-app-center-identity">
                        <strong>{app.appDomainLabel !== undefined && app.appDomainLabel.length > 0 ? app.appDomainLabel : '—'}</strong>
                        {app.appDomainSuffixes !== undefined && app.appDomainSuffixes.length > 0 ? (
                          <small>{app.appDomainSuffixes.join(', ')}</small>
                        ) : null}
                      </span>
                    </td>
                    <td>{formatDateTime(app.updatedAt, locale)}</td>
                    <td className="ea-action-cell">
                      <div className="ea-app-center-row-actions">
                        <button type="button" onClick={() => setDetailTarget(app)}>{messages.actionManage}</button>
                      </div>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={7}>
                    <div className="ea-table-state">
                      <strong>{filtersActive ? messages.noResults : messages.empty}</strong>
                      {filtersActive ? (
                        <button className="ea-button" type="button" onClick={resetFilters}>{messages.resetFilters}</button>
                      ) : (
                        <p>{messages.emptyHint}</p>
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
            {result?.totalItems != null
              ? formatAppCenterMessage(messages.totalCount, { count: result.totalItems })
              : formatAppCenterMessage(messages.loadedCount, { count: items.length })}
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

      {detailTarget !== null ? (
        <AppDetailDialog
          key={detailTarget.id}
          app={detailTarget}
          service={service}
          messages={messages}
          locale={locale}
          {...(onOpenPaymentConfig === undefined ? {} : { onOpenPaymentConfig })}
          onClose={() => setDetailTarget(null)}
        />
      ) : null}
    </div>
  );
}

/** Exposed for the page test to enumerate the published kind filter values. */
export { APP_KINDS, ENTERPRISE_ADMIN_APP_ENVIRONMENTS };
