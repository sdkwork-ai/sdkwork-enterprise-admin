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
import type { PaymentApp } from '@sdkwork/payment-backend-sdk';
import { appCenterMessagesFor, type AppCenterMessages } from '../i18n/index.ts';
import {
  ENTERPRISE_ADMIN_APP_ENVIRONMENTS,
  EnterpriseAdminAppCenterServiceError,
  EnterpriseAdminAppCenterValidationError,
  type EnterpriseAdminAppCenterMerchantBinding,
  type EnterpriseAdminAppCenterPage as EnterpriseAdminAppCenterListPage,
  type EnterpriseAdminAppCenterPaymentApp,
  type EnterpriseAdminAppCenterPaymentMerchant,
  type EnterpriseAdminAppCenterPaymentMethod,
  type EnterpriseAdminAppCenterQuery,
  type EnterpriseAdminAppCenterService,
} from '../services/enterpriseAdminAppCenterService.ts';
import './appCenter.css';

const DEFAULT_PAGE_SIZE = 20;
const PAGE_SIZES = [10, 20, 50, 100] as const;
const SEARCH_DEBOUNCE_MS = 250;
const PAYMENT_PROVIDERS: readonly string[] = ['wechat_pay', 'alipay', 'stripe', 'sandbox'];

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
  'PAD_APP',
  'DOCKER_APP',
  'API_SERVICE',
  'STATIC_WEB',
  'SPA_WEB',
];

export interface AdminAppCenterPageProps {
  readonly service: EnterpriseAdminAppCenterService;
  readonly locale: ConsoleLocale;
  readonly onOpenPaymentConfig?: () => void;
}

export function formatAppCenterMessage(template: string, values: Readonly<Record<string, string | number>>): string {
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
  PAD_APP: 'kindPadApp',
  DOCKER_APP: 'kindDockerApp',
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

function providerLabel(value: string | undefined, messages: AppCenterMessages): string {
  if (value === undefined) return messages.providerUnknown;
  const key = PROVIDER_LABEL_KEYS[value];
  return key === undefined ? value : messages[key];
}

function formatDateTime(value: string | undefined, locale: ConsoleLocale): string {
  if (value === undefined || value.trim().length === 0) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short' }).format(date);
}

function newIdempotencyKey(prefix: string): string {
  return `${prefix}-${globalThis.crypto.randomUUID()}`;
}

function payKindForApp(appKind: AppKind): PaymentApp['appKind'] {
  const kind = appKind.toLowerCase();
  if (
    kind.includes('ios')
    || kind.includes('android')
    || kind.includes('harmony')
    || kind.includes('flutter')
    || kind.includes('mobile')
  ) {
    return 'mobile_app';
  }
  if (kind.includes('pc') || kind.includes('desktop')) return 'desktop_app';
  return 'web_app';
}

function providerAppIdPlaceholder(provider: string, messages: AppCenterMessages): string {
  if (provider === 'alipay') return messages.identityAppIdPlaceholderAlipay;
  if (provider === 'wechat_pay') return messages.identityAppIdPlaceholderWechat;
  return messages.identityAppIdPlaceholderGeneric;
}

function paymentMethodLabel(method: EnterpriseAdminAppCenterPaymentMethod): string {
  if (method.displayName !== undefined && method.displayName.trim().length > 0) return method.displayName;
  if (method.methodKey !== undefined && method.methodKey.trim().length > 0) return method.methodKey;
  return method.id ?? '';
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
  const [appsState, setAppsState] = useState<LoadState<EnterpriseAdminAppCenterPaymentApp>>({
    status: 'loading',
    items: [],
    error: null,
  });
  const [merchantsState, setMerchantsState] = useState<LoadState<EnterpriseAdminAppCenterPaymentMerchant>>({
    status: 'loading',
    items: [],
    error: null,
  });
  const [methodsState, setMethodsState] = useState<LoadState<EnterpriseAdminAppCenterPaymentMethod>>({
    status: 'loading',
    items: [],
    error: null,
  });
  const [bindingsState, setBindingsState] = useState<LoadState<EnterpriseAdminAppCenterMerchantBinding>>({
    status: 'loading',
    items: [],
    error: null,
  });
  const [provider, setProvider] = useState<string>('wechat_pay');
  const [appsReload, setAppsReload] = useState(0);
  const [providerReload, setProviderReload] = useState(0);
  const [bindingsReload, setBindingsReload] = useState(0);
  const [providerAppId, setProviderAppId] = useState('');
  const [identityError, setIdentityError] = useState('');
  const [actionError, setActionError] = useState('');
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [merchantId, setMerchantId] = useState('');
  const [products, setProducts] = useState<readonly string[]>([]);
  const [confirmed, setConfirmed] = useState(false);

  useEffect(() => {
    let active = true;
    setAppsState({ status: 'loading', items: [], error: null });
    void service.listPaymentApps(app.deployApplicationId)
      .then((items) => {
        if (active) setAppsState({ status: 'ready', items, error: null });
      })
      .catch((reason: unknown) => {
        if (active) setAppsState({ status: 'error', items: [], error: reason });
      });
    return () => {
      active = false;
    };
  }, [app.deployApplicationId, service, appsReload]);

  useEffect(() => {
    let active = true;
    setMerchantsState({ status: 'loading', items: [], error: null });
    void service.listPaymentMerchants(provider)
      .then((merchants) => {
        if (active) setMerchantsState({ status: 'ready', items: merchants, error: null });
      })
      .catch((reason: unknown) => {
        if (active) setMerchantsState({ status: 'error', items: [], error: reason });
      });
    return () => {
      active = false;
    };
  }, [provider, providerReload, service]);

  // Payment methods carry every provider and are filtered client-side by the
  // selected provider; load them once per service/retry, not on provider switch.
  useEffect(() => {
    let active = true;
    setMethodsState({ status: 'loading', items: [], error: null });
    void service.listPaymentMethods()
      .then((methods) => {
        if (active) setMethodsState({ status: 'ready', items: methods, error: null });
      })
      .catch((reason: unknown) => {
        if (active) setMethodsState({ status: 'error', items: [], error: reason });
      });
    return () => {
      active = false;
    };
  }, [providerReload, service]);

  const current = useMemo(
    () => appsState.items.find((item) => item.providerCode === provider && item.status === 'active') ?? null,
    [appsState.items, provider],
  );
  const currentId = current?.id ?? null;

  useEffect(() => {
    if (currentId === null) {
      setBindingsState({ status: 'ready', items: [], error: null });
      return;
    }
    let active = true;
    setBindingsState({ status: 'loading', items: [], error: null });
    void service.listMerchantBindings(currentId)
      .then((items) => {
        if (active) setBindingsState({ status: 'ready', items, error: null });
      })
      .catch((reason: unknown) => {
        if (active) setBindingsState({ status: 'error', items: [], error: reason });
      });
    return () => {
      active = false;
    };
  }, [bindingsReload, currentId, service]);

  const availableMerchants = useMemo(
    () => merchantsState.items.filter((merchant) => merchant.providerCode === provider && merchant.status === 'active'),
    [merchantsState.items, provider],
  );
  const availableMethods = useMemo(
    () => methodsState.items.filter((method) => (
      method.methodKey !== undefined
      && method.methodKey.trim().length > 0
      && method.status === 'active'
      && method.providerCode === provider
    )),
    [methodsState.items, provider],
  );

  const busy = busyAction !== null;

  const handleProviderChange = (next: string): void => {
    setProvider(next);
    setAdding(false);
    setActionError('');
    setIdentityError('');
  };

  const handleCreateIdentity = (): void => {
    const value = providerAppId.trim();
    if (value.length === 0) {
      setIdentityError(messages.identityRequired);
      return;
    }
    setIdentityError('');
    setActionError('');
    setBusyAction('identity');
    void service.createPaymentApp({
      providerCode: provider,
      providerAppId: value,
      appKind: payKindForApp(app.appKind),
      sourceKind: 'deploy_application',
      sourceId: app.deployApplicationId,
      displayName: app.name,
    }, newIdempotencyKey('ea-app-payment-identity'))
      .then(() => {
        showSuccessToast(messages.identityRegisterSuccess);
        setProviderAppId('');
        setAppsReload((valueCount) => valueCount + 1);
      })
      .catch((reason: unknown) => setIdentityError(appCenterErrorMessage(reason, messages)))
      .finally(() => setBusyAction(null));
  };

  const openAddBinding = (): void => {
    setAdding(true);
    setActionError('');
    setMerchantId(availableMerchants[0]?.id ?? '');
    const firstMethod = availableMethods[0]?.methodKey;
    setProducts(firstMethod === undefined ? [] : [firstMethod]);
    setConfirmed(false);
  };

  const handleAddBinding = (): void => {
    if (current === null) return;
    if (merchantId.length === 0 || products.length === 0) {
      setActionError(
        merchantId.length === 0 ? messages.bindMerchantRequires : messages.bindProductsRequired,
      );
      return;
    }
    setActionError('');
    setBusyAction('bind');
    void service.createMerchantBinding({
      paymentAppId: current.id,
      merchantId,
      productCodes: [...products],
      confirmed,
    }, newIdempotencyKey('ea-app-merchant-binding'))
      .then(() => {
        showSuccessToast(confirmed ? messages.bindConfirmedSuccess : messages.bindPendingSuccess);
        setAdding(false);
        setBindingsReload((value) => value + 1);
      })
      .catch((reason: unknown) => setActionError(appCenterErrorMessage(reason, messages)))
      .finally(() => setBusyAction(null));
  };

  const handleUpdateBinding = (
    binding: EnterpriseAdminAppCenterMerchantBinding,
    body: { readonly confirmed?: boolean; readonly status?: 'active' | 'inactive' },
    successMessage: string,
  ): void => {
    setActionError('');
    setBusyAction(`binding:${binding.id}`);
    void service.updateMerchantBinding(
      binding.id,
      body,
      newIdempotencyKey('ea-app-merchant-binding-update'),
    )
      .then(() => {
        showSuccessToast(successMessage);
        setBindingsReload((value) => value + 1);
      })
      .catch((reason: unknown) => setActionError(appCenterErrorMessage(reason, messages)))
      .finally(() => setBusyAction(null));
  };

  const handleDeleteBinding = (binding: EnterpriseAdminAppCenterMerchantBinding): void => {
    setActionError('');
    setBusyAction(`binding:${binding.id}`);
    void service.deleteMerchantBinding(binding.id)
      .then(() => {
        showSuccessToast(messages.bindingDeletedSuccess);
        setBindingsReload((value) => value + 1);
      })
      .catch((reason: unknown) => setActionError(appCenterErrorMessage(reason, messages)))
      .finally(() => setBusyAction(null));
  };

  const appsLoading = appsState.status === 'loading';
  const bindingsLoading = bindingsState.status === 'loading';
  const providerDataLoading = merchantsState.status === 'loading' || methodsState.status === 'loading';
  const providerDataError = merchantsState.status === 'error'
    ? merchantsState.error
    : methodsState.status === 'error'
      ? methodsState.error
      : null;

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
          <label className="ea-form-field">
            <span>{messages.providerSelectLabel}</span>
            <select
              value={provider}
              disabled={busy}
              onChange={(event) => handleProviderChange(event.target.value)}
            >
              {PAYMENT_PROVIDERS.map((code) => (
                <option key={code} value={code}>{providerLabel(code, messages)}</option>
              ))}
            </select>
          </label>

          {appsLoading ? (
            <p role="status">{messages.bindingsLoading}</p>
          ) : appsState.status === 'error' ? (
            <div className="ea-message is-error" role="alert">
              <strong>{messages.bindingsLoadFailed}</strong>
              <p>{appCenterErrorMessage(appsState.error, messages)}</p>
              <button className="ea-button" type="button" onClick={() => setAppsReload((value) => value + 1)}>
                {messages.retry}
              </button>
            </div>
          ) : current === null ? (
            <section className="ea-app-center-identity-card" aria-label={messages.identityRegisterTitle}>
              <h4>{messages.identityRegisterTitle}</h4>
              <p>{messages.identityRegisterHint}</p>
              <label className="ea-form-field">
                <span>{messages.identityAppIdInputLabel}</span>
                <input
                  value={providerAppId}
                  disabled={busy}
                  placeholder={providerAppIdPlaceholder(provider, messages)}
                  onChange={(event) => {
                    setProviderAppId(event.target.value);
                    setIdentityError('');
                  }}
                />
              </label>
              {identityError.length > 0 ? (
                <div className="ea-message is-error" role="alert">
                  <strong>{messages.operationFailed}</strong>
                  <p>{identityError}</p>
                </div>
              ) : null}
              <div className="ea-app-center-binding-actions">
                <button className="ea-button is-primary" type="button" disabled={busy} onClick={handleCreateIdentity}>
                  {busyAction === 'identity' ? messages.identityRegistering : messages.identityRegisterAction}
                </button>
                {onOpenPaymentConfig !== undefined ? (
                  <button className="ea-button" type="button" disabled={busy} onClick={onOpenPaymentConfig}>
                    {messages.openPaymentConfig}
                  </button>
                ) : null}
              </div>
            </section>
          ) : (
            <>
              <section className="ea-app-center-identity-card" aria-label={messages.identityTitle}>
                <h4>{messages.identityTitle}</h4>
                <dl className="ea-app-center-detail-grid">
                  <div>
                    <dt>{messages.identityAppIdLabel}</dt>
                    <dd><code>{current.providerAppId}</code></dd>
                  </div>
                  <div>
                    <dt>{messages.providerSelectLabel}</dt>
                    <dd>{providerLabel(current.providerCode, messages)}</dd>
                  </div>
                </dl>
                <p className="ea-drawer-hint">
                  {formatAppCenterMessage(messages.identityIdHint, { id: current.id })}
                </p>
              </section>

              <h4>{messages.boundTitle}</h4>
              {bindingsLoading ? (
                <p role="status">{messages.bindingLoading}</p>
              ) : bindingsState.status === 'error' ? (
                <div className="ea-message is-error" role="alert">
                  <strong>{messages.bindingLoadFailed}</strong>
                  <p>{appCenterErrorMessage(bindingsState.error, messages)}</p>
                  <button className="ea-button" type="button" onClick={() => setBindingsReload((value) => value + 1)}>
                    {messages.retry}
                  </button>
                </div>
              ) : bindingsState.items.length === 0 ? (
                <p>{messages.boundEmpty}</p>
              ) : (
                <ul className="ea-app-center-binding-list">
                  {bindingsState.items.map((binding) => {
                    const bindingBusy = busyAction === `binding:${binding.id}`;
                    const isConfirmed = binding.confirmationStatus === 'confirmed';
                    const isActive = binding.status === 'active';
                    return (
                      <li key={binding.id}>
                        <div className="ea-app-center-binding-identity">
                          <strong>{binding.merchantName ?? binding.merchantNo}</strong>
                          <small>
                            {formatAppCenterMessage(messages.merchantNoLine, {
                              merchantNo: binding.merchantNo,
                              environment: paymentEnvironmentLabel(binding.environment, messages),
                            })}
                          </small>
                          <small>
                            {formatAppCenterMessage(messages.bindingProductsLine, {
                              products: binding.products.map((product) => product.productCode).join(' / '),
                            })}
                          </small>
                          <small>
                            {isConfirmed ? messages.bindingConfirmedBadge : messages.bindingPendingBadge}
                            {' · '}
                            {isActive ? messages.bindingStatusActive : messages.bindingStatusInactive}
                          </small>
                        </div>
                        <div className="ea-app-center-binding-actions">
                          {!isConfirmed ? (
                            <>
                              <button
                                className="ea-button"
                                type="button"
                                disabled={busy}
                                onClick={() => handleUpdateBinding(
                                  binding,
                                  { confirmed: true, status: 'active' },
                                  messages.bindingConfirmedSuccess,
                                )}
                              >
                                {messages.confirmEnableAction}
                              </button>
                              <button
                                className="ea-button"
                                type="button"
                                disabled={busy}
                                onClick={() => handleDeleteBinding(binding)}
                              >
                                {bindingBusy ? messages.savingBinding : messages.deleteAction}
                              </button>
                            </>
                          ) : isActive ? (
                            <button
                              className="ea-button"
                              type="button"
                              disabled={busy}
                              onClick={() => handleUpdateBinding(
                                binding,
                                { status: 'inactive' },
                                messages.bindingDisabledSuccess,
                              )}
                            >
                              {messages.disableAction}
                            </button>
                          ) : (
                            <button
                              className="ea-button"
                              type="button"
                              disabled={busy}
                              onClick={() => handleUpdateBinding(
                                binding,
                                { status: 'active' },
                                messages.bindingEnabledSuccess,
                              )}
                            >
                              {messages.enableAction}
                            </button>
                          )}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}

              {providerDataError !== null ? (
                <div className="ea-message is-error" role="alert">
                  <strong>{messages.operationFailed}</strong>
                  <p>{appCenterErrorMessage(providerDataError, messages)}</p>
                  <button className="ea-button" type="button" onClick={() => setProviderReload((value) => value + 1)}>
                    {messages.retry}
                  </button>
                </div>
              ) : null}

              {actionError.length > 0 ? (
                <div className="ea-message is-error" role="alert">
                  <strong>{messages.operationFailed}</strong>
                  <p>{actionError}</p>
                </div>
              ) : null}

              {adding ? (
                <section className="ea-app-center-identity-card" aria-label={messages.bindMerchantAction}>
                  <h4>{messages.bindMerchantAction}</h4>
                  <label className="ea-form-field">
                    <span>{messages.bindMerchantLabel}</span>
                    <select
                      value={merchantId}
                      disabled={busy}
                      onChange={(event) => setMerchantId(event.target.value)}
                    >
                      <option value="">{messages.bindMerchantPlaceholder}</option>
                      {availableMerchants.map((merchant) => (
                        <option key={merchant.id} value={merchant.id}>
                          {[
                            merchant.displayName ?? merchant.merchantNo,
                            merchant.merchantNo,
                            paymentEnvironmentLabel(merchant.environment, messages),
                          ].join(' · ')}
                        </option>
                      ))}
                    </select>
                  </label>
                  <fieldset className="ea-app-center-products">
                    <legend>{messages.bindProductsLabel}</legend>
                    {availableMethods.map((method) => {
                      const code = method.methodKey as string;
                      return (
                        <label className="ea-app-center-checkbox" key={code}>
                          <input
                            type="checkbox"
                            checked={products.includes(code)}
                            disabled={busy}
                            onChange={() => setProducts((list) => (
                              list.includes(code) ? list.filter((item) => item !== code) : [...list, code]
                            ))}
                          />
                          <span>{paymentMethodLabel(method)}</span>
                        </label>
                      );
                    })}
                  </fieldset>
                  <label className="ea-app-center-checkbox">
                    <input
                      type="checkbox"
                      checked={confirmed}
                      disabled={busy}
                      onChange={(event) => setConfirmed(event.target.checked)}
                    />
                    <span>{messages.bindConfirmedLabel}</span>
                  </label>
                  <div className="ea-app-center-binding-actions">
                    <button className="ea-button is-primary" type="button" disabled={busy} onClick={handleAddBinding}>
                      {busyAction === 'bind' ? messages.savingBinding : messages.saveBindingAction}
                    </button>
                    <button className="ea-button" type="button" disabled={busy} onClick={() => setAdding(false)}>
                      {messages.cancel}
                    </button>
                  </div>
                </section>
              ) : (
                <>
                  {providerDataLoading ? (
                    <p role="status">{messages.bindingsLoading}</p>
                  ) : availableMerchants.length === 0 ? (
                    <>
                      <p>{messages.noAvailableMerchants}</p>
                      {onOpenPaymentConfig !== undefined ? (
                        <button className="ea-button" type="button" disabled={busy} onClick={onOpenPaymentConfig}>
                          {messages.openPaymentConfig}
                        </button>
                      ) : null}
                    </>
                  ) : availableMethods.length === 0 ? (
                    <p>{messages.noPaymentMethods}</p>
                  ) : (
                    <div className="ea-app-center-binding-actions">
                      <button className="ea-button is-primary" type="button" disabled={busy} onClick={openAddBinding}>
                        {messages.bindMerchantAction}
                      </button>
                      {onOpenPaymentConfig !== undefined ? (
                        <button className="ea-button" type="button" disabled={busy} onClick={onOpenPaymentConfig}>
                          {messages.openPaymentConfig}
                        </button>
                      ) : null}
                    </div>
                  )}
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

  const appliedKeywordRef = useRef(appliedKeyword);
  useEffect(() => {
    const timer = setTimeout(() => {
      const next = keyword.trim();
      if (next === appliedKeywordRef.current) return;
      appliedKeywordRef.current = next;
      setAppliedKeyword(next);
      setPage(1);
    }, SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [keyword]);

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
    appliedKeywordRef.current = '';
    setKeyword('');
    setAppliedKeyword('');
    setAppKind('all');
    setPage(1);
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
              <button type="button" aria-label={messages.resetFilters} onClick={() => { appliedKeywordRef.current = ''; setKeyword(''); setAppliedKeyword(''); setPage(1); }}>×</button>
            ) : null}
          </label>
          <label className="ea-select-field">
            <span>{messages.kindFilter}</span>
            <select value={appKind} onChange={(event) => { setAppKind(event.target.value as AppKind | 'all'); setPage(1); }}>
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
            <select value={pageSize} onChange={(event) => { setPageSize(Number(event.target.value)); setPage(1); }}>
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
