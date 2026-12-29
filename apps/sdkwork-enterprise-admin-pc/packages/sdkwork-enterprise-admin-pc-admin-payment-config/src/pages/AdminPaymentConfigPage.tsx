import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type FormEvent,
} from 'react';
import {
  showErrorToast,
  showSuccessToast,
  type ConsoleLocale,
} from '@sdkwork/enterprise-admin-pc-core';
import type {
  CreateProviderAccountCommand,
  CredentialRotateCommand,
  UpdateProviderAccountCommand,
} from '@sdkwork/payment-backend-sdk';
import { paymentConfigMessagesFor, type PaymentConfigMessages } from '../i18n/index.ts';
import {
  formatPaymentConfigMessage,
  paymentConfigErrorMessage,
} from '../helpers/paymentConfigSupport.ts';
import { AccountFormDialog } from '../components/PaymentAccountWizard.tsx';
import { PaymentDialog } from '../components/PaymentDialog.tsx';
import {
  ENTERPRISE_ADMIN_PAYMENT_ACCOUNT_STATUSES,
  ENTERPRISE_ADMIN_PAYMENT_ENVIRONMENTS,
  ENTERPRISE_ADMIN_PAYMENT_PROVIDER_CODES,
  type EnterpriseAdminPaymentAccount,
  type EnterpriseAdminPaymentAccountMode,
  type EnterpriseAdminPaymentAccountStatus,
  type EnterpriseAdminPaymentEnvironment,
  type EnterpriseAdminPaymentProviderCode,
  type EnterpriseAdminPaymentCredentialPreviews,
  type EnterpriseAdminPaymentConfigService,
  type EnterpriseAdminPaymentTestResult,
} from '../services/enterpriseAdminPaymentConfigService.ts';
import './paymentConfig.css';

export { formatPaymentConfigMessage, paymentConfigErrorMessage } from '../helpers/paymentConfigSupport.ts';

const DEFAULT_PAGE_SIZE = 20;
const PAGE_SIZES = [10, 20, 50, 100] as const;
const SEARCH_DEBOUNCE_MS = 250;

export interface AdminPaymentConfigPageProps {
  readonly service: EnterpriseAdminPaymentConfigService;
  readonly locale: ConsoleLocale;
}

const PROVIDER_LABEL_KEYS: Readonly<Record<EnterpriseAdminPaymentProviderCode, keyof PaymentConfigMessages>> = {
  stripe: 'providerStripe',
  alipay: 'providerAlipay',
  wechat_pay: 'providerWechatPay',
  sandbox: 'providerSandbox',
};

const ENVIRONMENT_LABEL_KEYS: Readonly<Record<EnterpriseAdminPaymentEnvironment, keyof PaymentConfigMessages>> = {
  development: 'envDevelopment',
  sandbox: 'envSandbox',
  production: 'envProduction',
};

const MODE_LABEL_KEYS: Readonly<Record<EnterpriseAdminPaymentAccountMode, keyof PaymentConfigMessages>> = {
  direct: 'modeDirect',
  partner: 'modePartner',
};

const STATUS_LABEL_KEYS: Readonly<Record<EnterpriseAdminPaymentAccountStatus, keyof PaymentConfigMessages>> = {
  active: 'statusActive',
  inactive: 'statusInactive',
  suspended: 'statusSuspended',
  deprecated: 'statusDeprecated',
};

const STATUS_TONE: Readonly<Record<EnterpriseAdminPaymentAccountStatus, string>> = {
  active: 'is-active',
  inactive: 'is-inactive',
  suspended: 'is-pending',
  deprecated: 'is-expired',
};

function providerLabel(code: EnterpriseAdminPaymentProviderCode, messages: PaymentConfigMessages): string {
  return messages[PROVIDER_LABEL_KEYS[code] ?? 'providerSandbox'] ?? code;
}

function environmentLabel(value: EnterpriseAdminPaymentEnvironment, messages: PaymentConfigMessages): string {
  return messages[ENVIRONMENT_LABEL_KEYS[value] ?? 'envSandbox'] ?? value;
}

function modeLabel(value: EnterpriseAdminPaymentAccountMode, messages: PaymentConfigMessages): string {
  return messages[MODE_LABEL_KEYS[value] ?? 'modeDirect'] ?? value;
}

function statusLabel(value: EnterpriseAdminPaymentAccountStatus, messages: PaymentConfigMessages): string {
  return messages[STATUS_LABEL_KEYS[value] ?? 'statusInactive'] ?? value;
}

function formatDateTime(value: string | undefined, locale: ConsoleLocale): string {
  if (value === undefined || value.trim().length === 0) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short' }).format(date);
}

function username(account: EnterpriseAdminPaymentAccount): string {
  const name = account.accountName?.trim() ?? '';
  return name.length > 0 ? name : account.accountNo;
}

function newIdempotencyKey(): string {
  return globalThis.crypto.randomUUID();
}

interface CredentialsDialogProps {
  readonly account: EnterpriseAdminPaymentAccount;
  readonly service: EnterpriseAdminPaymentConfigService;
  readonly messages: PaymentConfigMessages;
  readonly onRotated: () => void;
  readonly onClose: () => void;
}

function CredentialsDialog({ account, service, messages, onRotated, onClose }: CredentialsDialogProps) {
  const titleId = useId();
  const [previews, setPreviews] = useState<EnterpriseAdminPaymentCredentialPreviews | null>(null);
  const [previewLoading, setPreviewLoading] = useState(true);
  const [previewError, setPreviewError] = useState<unknown>(null);
  const [previewToken, setPreviewToken] = useState(0);
  const [primarySecret, setPrimarySecret] = useState('');
  const [webhookSecret, setWebhookSecret] = useState('');
  const [certificate, setCertificate] = useState('');
  const [invalidatePrevious, setInvalidatePrevious] = useState(false);
  const [busy, setBusy] = useState(false);
  const [errorText, setErrorText] = useState('');

  useEffect(() => {
    let active = true;
    setPreviewLoading(true);
    setPreviewError(null);
    void service.readCredentialPreviews(account.id)
      .then((result) => {
        if (!active) return;
        setPreviews(result);
        setPreviewLoading(false);
      })
      .catch((reason: unknown) => {
        if (!active) return;
        setPreviewError(reason);
        setPreviewLoading(false);
      });
    return () => {
      active = false;
    };
  }, [account.id, service, previewToken]);

  const handleSubmit = (event: FormEvent<HTMLFormElement>): void => {
    event.preventDefault();
    if (primarySecret.trim().length === 0) {
      setErrorText(messages.validationRotatePrimaryRequired);
      return;
    }
    const command: CredentialRotateCommand = {
      primarySecret,
      invalidatePrevious,
      ...(webhookSecret.trim().length > 0 ? { webhookSecret } : {}),
      ...(certificate.trim().length > 0 ? { certificate } : {}),
    };
    setErrorText('');
    setBusy(true);
    void service.rotateCredentials(account.id, command, newIdempotencyKey())
      .then(() => {
        showSuccessToast(messages.credentialsRotatedSuccess);
        onRotated();
        onClose();
      })
      .catch((reason: unknown) => setErrorText(paymentConfigErrorMessage(reason, messages)))
      .finally(() => setBusy(false));
  };

  const previewValue = (value: string | undefined): string => (
    value !== undefined && value.length > 0 ? value : messages.credentialNotSet
  );

  return (
    <PaymentDialog labelledBy={titleId} busy={busy} onClose={onClose}>
      <form className="ea-modal-form" onSubmit={handleSubmit} noValidate>
        <div className="ea-modal-header">
          <div>
            <h2 id={titleId}>{messages.credentialsTitle} · {username(account)}</h2>
          </div>
          <button className="ea-icon-button" type="button" aria-label={messages.close} disabled={busy} onClick={onClose}>
            ×
          </button>
        </div>
        <div className="ea-modal-body">
          <p className="ea-drawer-hint">{messages.credentialsDescription}</p>
          {errorText.length > 0 ? (
            <div className="ea-message is-error" role="alert">
              <strong>{messages.operationFailed}</strong>
              <p>{errorText}</p>
            </div>
          ) : null}
          {previewLoading ? (
            <p role="status">{messages.credentialsLoading}</p>
          ) : previewError !== null ? (
            <div className="ea-message is-error" role="alert">
              <strong>{messages.credentialsLoadFailed}</strong>
              <p>{paymentConfigErrorMessage(previewError, messages)}</p>
              <button className="ea-button" type="button" onClick={() => setPreviewToken((token) => token + 1)}>
                {messages.retry}
              </button>
            </div>
          ) : previews !== null ? (
            <div className="ea-form-section">
              <dl className="ea-payment-credential-list">
                <div>
                  <dt>{messages.credentialPrimary}</dt>
                  <dd>{previewValue(previews.primarySecretPreview)}</dd>
                </div>
                <div>
                  <dt>{messages.credentialWebhook}</dt>
                  <dd>{previewValue(previews.webhookSecretPreview)}</dd>
                </div>
                <div>
                  <dt>{messages.credentialCertificate}</dt>
                  <dd>{previewValue(previews.certificatePreview)}</dd>
                </div>
              </dl>
            </div>
          ) : null}
          <div className="ea-form-section">
            <h3 className="ea-form-section-title">{messages.rotateTitle}</h3>
            <p className="ea-drawer-hint">{messages.hintRotateSecrets}</p>
            <label className="ea-form-field">
              <span>{messages.fieldNewPrimarySecret}</span>
              <textarea
                value={primarySecret}
                disabled={busy}
                rows={3}
                autoComplete="off"
                spellCheck={false}
                onChange={(event) => setPrimarySecret(event.target.value)}
              />
            </label>
            <label className="ea-form-field">
              <span>{messages.fieldNewWebhookSecret}</span>
              <textarea
                value={webhookSecret}
                disabled={busy}
                rows={2}
                autoComplete="off"
                spellCheck={false}
                onChange={(event) => setWebhookSecret(event.target.value)}
              />
            </label>
            <label className="ea-form-field">
              <span>{messages.fieldNewCertificate}</span>
              <textarea
                value={certificate}
                disabled={busy}
                rows={3}
                autoComplete="off"
                spellCheck={false}
                onChange={(event) => setCertificate(event.target.value)}
              />
            </label>
            <label className="ea-payment-checkbox">
              <input
                type="checkbox"
                checked={invalidatePrevious}
                disabled={busy}
                onChange={(event) => setInvalidatePrevious(event.target.checked)}
              />
              <span>{messages.fieldInvalidatePrevious}</span>
            </label>
          </div>
        </div>
        <div className="ea-modal-footer">
          <button className="ea-button" type="button" disabled={busy} onClick={onClose}>{messages.cancel}</button>
          <button
            className="ea-button is-primary"
            type="submit"
            disabled={busy || previewLoading}
          >
            {busy ? messages.rotating : messages.rotateSubmit}
          </button>
        </div>
      </form>
    </PaymentDialog>
  );
}

interface DeleteDialogProps {
  readonly account: EnterpriseAdminPaymentAccount;
  readonly service: EnterpriseAdminPaymentConfigService;
  readonly messages: PaymentConfigMessages;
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
      .catch((reason: unknown) => setErrorText(paymentConfigErrorMessage(reason, messages)))
      .finally(() => setBusy(false));
  };

  return (
    <PaymentDialog labelledBy={titleId} role="alertdialog" busy={busy} className="ea-confirm-dialog" onClose={onClose}>
      <h2 id={titleId}>{messages.deleteTitle}</h2>
      <p>
        {formatPaymentConfigMessage(messages.deleteDescription, { name: username(account) })}
      </p>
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
    </PaymentDialog>
  );
}

interface TestOutcome {
  readonly accountName: string;
  readonly result: EnterpriseAdminPaymentTestResult;
}

export function AdminPaymentConfigPage({ service, locale }: AdminPaymentConfigPageProps) {
  const messages = paymentConfigMessagesFor(locale);
  const [keyword, setKeyword] = useState('');
  const [appliedKeyword, setAppliedKeyword] = useState('');
  const [providerCode, setProviderCode] = useState<EnterpriseAdminPaymentProviderCode | 'all'>('all');
  const [environment, setEnvironment] = useState<EnterpriseAdminPaymentEnvironment | 'all'>('all');
  const [status, setStatus] = useState<EnterpriseAdminPaymentAccountStatus | 'all'>('all');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState<number>(DEFAULT_PAGE_SIZE);
  const [reloadToken, setReloadToken] = useState(0);
  const [result, setResult] = useState<{ readonly items: readonly EnterpriseAdminPaymentAccount[]; readonly page: number; readonly pageSize: number; readonly totalItems: string | null; readonly hasMore: boolean } | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<unknown>(null);
  const [formAccount, setFormAccount] = useState<EnterpriseAdminPaymentAccount | 'new' | null>(null);
  const [credentialsTarget, setCredentialsTarget] = useState<EnterpriseAdminPaymentAccount | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<EnterpriseAdminPaymentAccount | null>(null);
  const [testingId, setTestingId] = useState<string | null>(null);
  const [testOutcome, setTestOutcome] = useState<TestOutcome | null>(null);
  const [highlightedId, setHighlightedId] = useState<string | null>(null);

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
    void service.listAccounts({
      page,
      pageSize,
      ...(appliedKeyword.length > 0 ? { q: appliedKeyword } : {}),
      ...(providerCode === 'all' ? {} : { providerCode }),
      ...(environment === 'all' ? {} : { environment }),
      ...(status === 'all' ? {} : { status }),
      signal: controller.signal,
    })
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
  }, [service, page, pageSize, appliedKeyword, providerCode, environment, status, reloadToken]);

  const submitAccount = async (
    account: EnterpriseAdminPaymentAccount | null,
    command: CreateProviderAccountCommand | UpdateProviderAccountCommand,
  ): Promise<void> => {
    if (account === null) {
      const created = await service.createAccount(command as CreateProviderAccountCommand, newIdempotencyKey());
      setHighlightedId(created.id);
      showSuccessToast(formatPaymentConfigMessage(messages.createdSuccessWithNumber, { accountNo: created.accountNo }));
    } else {
      await service.updateAccount(account.id, command as UpdateProviderAccountCommand, newIdempotencyKey());
      setHighlightedId(account.id);
      showSuccessToast(messages.updatedSuccess);
    }
    setFormAccount(null);
    reload();
  };

  const handleTest = (account: EnterpriseAdminPaymentAccount): void => {
    if (testingId !== null) return;
    setTestingId(account.id);
    setTestOutcome(null);
    void service.testAccount(account.id, newIdempotencyKey())
      .then((next) => {
        setTestOutcome({ accountName: username(account), result: next });
        if (next.ok) showSuccessToast(messages.testedSuccess);
        else showErrorToast(messages.testedFailure);
        reload();
      })
      .catch((reason: unknown) => {
        showErrorToast(paymentConfigErrorMessage(reason, messages));
      })
      .finally(() => setTestingId(null));
  };

  const filtersActive = appliedKeyword.length > 0 || providerCode !== 'all' || environment !== 'all' || status !== 'all';
  const resetFilters = (): void => {
    appliedKeywordRef.current = '';
    setKeyword('');
    setAppliedKeyword('');
    setProviderCode('all');
    setEnvironment('all');
    setStatus('all');
    setPage(1);
  };
  const errorText = error === null ? '' : paymentConfigErrorMessage(error, messages);
  const items = result?.items ?? [];
  const canPrevious = page > 1 && !loading;
  const canNext = result?.hasMore === true && !loading;

  return (
    <div className="ea-page-stack ea-payment-config-page">
      <h2 className="ea-sr-only">{messages.title}</h2>
      <p className="ea-payment-config-subtitle">{messages.subtitle}</p>
      {testOutcome !== null ? (
        <div
          className={`ea-message ${testOutcome.result.ok ? 'is-success' : 'is-error'}`}
          role={testOutcome.result.ok ? 'status' : 'alert'}
        >
          <strong>{messages.testResultTitle} · {testOutcome.accountName}</strong>
          <p>
            {testOutcome.result.ok ? messages.testSuccess : messages.testFailure}
            {testOutcome.result.pspResponseCode !== undefined ? ` · ${testOutcome.result.pspResponseCode}` : ''}
          </p>
          <p>
            {messages.testDiagnostic}: {testOutcome.result.diagnostic ?? messages.testNoDiagnostic}
          </p>
          <button className="ea-text-button" type="button" onClick={() => setTestOutcome(null)}>
            {messages.close}
          </button>
        </div>
      ) : null}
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
            <span>{messages.providerFilter}</span>
            <select
              value={providerCode}
              onChange={(event) => {
                setProviderCode(event.target.value as EnterpriseAdminPaymentProviderCode | 'all');
                setPage(1);
              }}
            >
              <option value="all">{messages.allProviders}</option>
              {ENTERPRISE_ADMIN_PAYMENT_PROVIDER_CODES.map((code) => (
                <option key={code} value={code}>{providerLabel(code, messages)}</option>
              ))}
            </select>
          </label>
          <label className="ea-select-field">
            <span>{messages.environmentFilter}</span>
            <select
              value={environment}
              onChange={(event) => {
                setEnvironment(event.target.value as EnterpriseAdminPaymentEnvironment | 'all');
                setPage(1);
              }}
            >
              <option value="all">{messages.allEnvironments}</option>
              {ENTERPRISE_ADMIN_PAYMENT_ENVIRONMENTS.map((value) => (
                <option key={value} value={value}>{environmentLabel(value, messages)}</option>
              ))}
            </select>
          </label>
          <label className="ea-select-field">
            <span>{messages.statusFilter}</span>
            <select
              value={status}
              onChange={(event) => {
                setStatus(event.target.value as EnterpriseAdminPaymentAccountStatus | 'all');
                setPage(1);
              }}
            >
              <option value="all">{messages.allStatuses}</option>
              {ENTERPRISE_ADMIN_PAYMENT_ACCOUNT_STATUSES.map((value) => (
                <option key={value} value={value}>{statusLabel(value, messages)}</option>
              ))}
            </select>
          </label>
          <span className="ea-toolbar-spacer" />
          <button className="ea-button" type="button" disabled={loading} onClick={reload}>{messages.refresh}</button>
          <button className="ea-button is-primary" type="button" onClick={() => setFormAccount('new')}>
            {messages.createAccount}
          </button>
        </div>
        <div className="ea-table-scroll">
          <table className="ea-table ea-payment-config-table">
            <caption className="ea-sr-only">{messages.title}</caption>
            <thead>
              <tr>
                <th>{messages.colAccount}</th>
                <th>{messages.colProvider}</th>
                <th>{messages.colEnvironment}</th>
                <th>{messages.colMode}</th>
                <th>{messages.colMerchant}</th>
                <th>{messages.colStatus}</th>
                <th>{messages.colLastTest}</th>
                <th>{messages.colUpdatedAt}</th>
                <th className="ea-action-cell">{messages.colActions}</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={9}>
                    <div className="ea-table-state" role="status">{messages.loading}</div>
                  </td>
                </tr>
              ) : error !== null ? (
                <tr>
                  <td colSpan={9}>
                    <div className="ea-table-state" role="alert">
                      <strong>{messages.loadFailed}</strong>
                      <p>{errorText}</p>
                      <button className="ea-button" type="button" onClick={reload}>{messages.retry}</button>
                    </div>
                  </td>
                </tr>
              ) : items.length > 0 ? (
                items.map((account) => (
                  <tr key={account.id} className={highlightedId === account.id ? 'is-selected' : undefined}>
                    <td>
                      <span className="ea-payment-account-cell">
                        <strong>{username(account)}</strong>
                        <small>{account.accountNo}</small>
                      </span>
                    </td>
                    <td>{providerLabel(account.providerCode, messages)}</td>
                    <td>{environmentLabel(account.environment, messages)}</td>
                    <td>{modeLabel(account.accountMode, messages)}</td>
                    <td>{account.merchantId ?? '—'}</td>
                    <td>
                      <span className={`ea-status-badge ${STATUS_TONE[account.status] ?? 'is-inactive'}`}>
                        <i />{statusLabel(account.status, messages)}
                      </span>
                    </td>
                    <td>
                      {account.lastTestedAt === undefined ? (
                        <span>{messages.testNever}</span>
                      ) : (
                        <span className="ea-payment-account-cell">
                          <small>{formatDateTime(account.lastTestedAt, locale)}</small>
                          <strong>
                            {account.lastTestStatus === 'success'
                              ? messages.testSuccess
                              : account.lastTestStatus === 'failure'
                                ? messages.testFailure
                                : messages.testUnknown}
                          </strong>
                        </span>
                      )}
                    </td>
                    <td>{formatDateTime(account.updatedAt, locale)}</td>
                    <td className="ea-action-cell">
                      <div className="ea-payment-row-actions">
                        <button type="button" onClick={() => setFormAccount(account)}>{messages.actionEdit}</button>
                        <button
                          type="button"
                          disabled={testingId !== null}
                          onClick={() => handleTest(account)}
                        >
                          {testingId === account.id ? messages.testing : messages.actionTest}
                        </button>
                        <button type="button" onClick={() => setCredentialsTarget(account)}>{messages.actionCredentials}</button>
                        <button type="button" onClick={() => setDeleteTarget(account)}>{messages.actionDelete}</button>
                      </div>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={9}>
                    <div className="ea-table-state">
                      <strong>{filtersActive ? messages.noResults : messages.empty}</strong>
                      {filtersActive ? (
                        <button className="ea-button" type="button" onClick={resetFilters}>{messages.resetFilters}</button>
                      ) : (
                        <>
                          <p>{messages.emptyHint}</p>
                          <button className="ea-button is-primary" type="button" onClick={() => setFormAccount('new')}>
                            {messages.createAccount}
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
            {result?.totalItems != null
              ? formatPaymentConfigMessage(messages.totalCount, { count: result.totalItems })
              : formatPaymentConfigMessage(messages.loadedCount, { count: items.length })}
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

      {formAccount !== null ? (
        <AccountFormDialog
          key={formAccount === 'new' ? 'new' : formAccount.id}
          account={formAccount === 'new' ? null : formAccount}
          existingAccounts={items}
          messages={messages}
          onSubmit={submitAccount}
          onClose={() => setFormAccount(null)}
        />
      ) : null}
      {credentialsTarget !== null ? (
        <CredentialsDialog
          key={credentialsTarget.id}
          account={credentialsTarget}
          service={service}
          messages={messages}
          onRotated={reload}
          onClose={() => setCredentialsTarget(null)}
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
