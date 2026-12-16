import {
  useId,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent as ReactKeyboardEvent,
} from 'react';
import type {
  CreateProviderAccountCommand,
  UpdateProviderAccountCommand,
} from '@sdkwork/payment-backend-sdk';
import type { PaymentConfigMessages } from '../i18n/index.ts';
import {
  ENTERPRISE_ADMIN_PAYMENT_ACCOUNT_MODES,
  ENTERPRISE_ADMIN_PAYMENT_ACCOUNT_STATUSES,
  ENTERPRISE_ADMIN_PAYMENT_ENVIRONMENTS,
  ENTERPRISE_ADMIN_PAYMENT_PROVIDER_CODES,
  type EnterpriseAdminPaymentAccount,
  type EnterpriseAdminPaymentAccountMode,
  type EnterpriseAdminPaymentAccountStatus,
  type EnterpriseAdminPaymentEnvironment,
  type EnterpriseAdminPaymentProviderCode,
} from '../services/enterpriseAdminPaymentConfigService.ts';
import { paymentConfigErrorMessage } from '../helpers/paymentConfigSupport.ts';
import { PaymentDialog } from './PaymentDialog.tsx';

const FIELD_LIMIT = 128;
const MAX_SECRET_FILE_BYTES = 32_768;
const MAX_CERTIFICATE_FILE_BYTES = 65_536;

const CAPABILITY_KEYS = ['pay', 'refund', 'close', 'query', 'reconcile', 'download'] as const;
type CapabilityKey = (typeof CAPABILITY_KEYS)[number];
type CapabilityState = Readonly<Record<CapabilityKey, boolean>>;
type WizardStep = 'provider' | 'details' | 'credentials';
type MessageKey = keyof PaymentConfigMessages;

const CREATE_STEPS: readonly WizardStep[] = ['provider', 'details', 'credentials'];
const EDIT_STEPS: readonly WizardStep[] = ['details', 'credentials'];

const KNOWN_METADATA_KEYS = [
  'appId',
  'merchantSerialNo',
  'signType',
  'signVerifyMode',
  'wechatpayPublicKeyId',
  'platformCertificateSerialNo',
  'notifyUrl',
  'returnUrl',
] as const;

const PROVIDER_MONOGRAM: Readonly<Record<EnterpriseAdminPaymentProviderCode, string>> = {
  stripe: 'S',
  alipay: 'A',
  wechat_pay: 'W',
  sandbox: 'T',
};

const PROVIDER_DESC_KEYS: Readonly<Record<EnterpriseAdminPaymentProviderCode, MessageKey>> = {
  stripe: 'providerStripeDesc',
  alipay: 'providerAlipayDesc',
  wechat_pay: 'providerWechatPayDesc',
  sandbox: 'providerSandboxDesc',
};

const PROVIDER_TAG_KEYS: Readonly<Record<EnterpriseAdminPaymentProviderCode, MessageKey>> = {
  stripe: 'providerStripeTag',
  alipay: 'providerAlipayTag',
  wechat_pay: 'providerWechatPayTag',
  sandbox: 'providerSandboxTag',
};

const ENVIRONMENT_DESC_KEYS: Readonly<Record<EnterpriseAdminPaymentEnvironment, MessageKey>> = {
  development: 'envDevelopmentDesc',
  sandbox: 'envSandboxDesc',
  production: 'envProductionDesc',
};

const MODE_DESC_KEYS: Readonly<Record<EnterpriseAdminPaymentAccountMode, MessageKey>> = {
  direct: 'modeDirectDesc',
  partner: 'modePartnerDesc',
};

const MERCHANT_HINT_KEYS: Readonly<Record<EnterpriseAdminPaymentProviderCode, MessageKey>> = {
  stripe: 'merchantIdHintStripe',
  alipay: 'merchantIdHintAlipay',
  wechat_pay: 'merchantIdHintWechatPay',
  sandbox: 'merchantIdHintSandbox',
};

const PRIMARY_LABEL_KEYS: Readonly<Record<EnterpriseAdminPaymentProviderCode, MessageKey>> = {
  stripe: 'primarySecretLabelStripe',
  alipay: 'primarySecretLabelAlipay',
  wechat_pay: 'primarySecretLabelWechatPay',
  sandbox: 'primarySecretLabelSandbox',
};

const PRIMARY_HINT_KEYS: Readonly<Record<EnterpriseAdminPaymentProviderCode, MessageKey>> = {
  stripe: 'primarySecretHintStripe',
  alipay: 'primarySecretHintAlipay',
  wechat_pay: 'primarySecretHintWechatPay',
  sandbox: 'primarySecretHintSandbox',
};

const CAPABILITY_LABEL_KEYS: Readonly<Record<CapabilityKey, MessageKey>> = {
  pay: 'capPay',
  refund: 'capRefund',
  close: 'capClose',
  query: 'capQuery',
  reconcile: 'capReconcile',
  download: 'capDownload',
};

interface AccountFormValues {
  readonly providerCode: EnterpriseAdminPaymentProviderCode;
  readonly environment: EnterpriseAdminPaymentEnvironment;
  readonly accountName: string;
  readonly merchantId: string;
  readonly accountMode: EnterpriseAdminPaymentAccountMode;
  readonly partnerProviderAccountId: string;
  readonly countryCode: string;
  readonly settlementCurrency: string;
  readonly primarySecret: string;
  readonly webhookSecret: string;
  readonly certificate: string;
  readonly status: EnterpriseAdminPaymentAccountStatus;
  readonly metadataAppId: string;
  readonly metadataMerchantSerialNo: string;
  readonly metadataSignType: 'RSA2' | 'RSA';
  readonly metadataSignVerifyMode: 'wechatpay_public_key' | 'platform_certificate';
  readonly metadataWechatpayPublicKeyId: string;
  readonly metadataPlatformCertificateSerialNo: string;
  readonly metadataNotifyUrl: string;
  readonly metadataReturnUrl: string;
  readonly metadataExtraText: string;
  readonly capabilities: CapabilityState;
}

const DEFAULT_CAPABILITIES: CapabilityState = {
  pay: true,
  refund: true,
  close: true,
  query: true,
  reconcile: false,
  download: false,
};

function text(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

function deriveExtraMetadata(metadata: Record<string, unknown>): string {
  const extra: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(metadata)) {
    if (!(KNOWN_METADATA_KEYS as readonly string[]).includes(key)) extra[key] = value;
  }
  return Object.keys(extra).length === 0 ? '' : JSON.stringify(extra, null, 2);
}

function initialFormValues(account: EnterpriseAdminPaymentAccount | null): AccountFormValues {
  if (account === null) {
    return {
      providerCode: 'stripe',
      environment: 'sandbox',
      accountName: '',
      merchantId: '',
      accountMode: 'direct',
      partnerProviderAccountId: '',
      countryCode: 'CN',
      settlementCurrency: 'CNY',
      primarySecret: '',
      webhookSecret: '',
      certificate: '',
      status: 'active',
      metadataAppId: '',
      metadataMerchantSerialNo: '',
      metadataSignType: 'RSA2',
      metadataSignVerifyMode: 'wechatpay_public_key',
      metadataWechatpayPublicKeyId: '',
      metadataPlatformCertificateSerialNo: '',
      metadataNotifyUrl: '',
      metadataReturnUrl: '',
      metadataExtraText: '',
      capabilities: DEFAULT_CAPABILITIES,
    };
  }
  const metadata = account.metadata ?? {};
  const capabilities: Record<CapabilityKey, boolean> = {
    pay: account.capabilities?.pay !== false,
    refund: account.capabilities?.refund !== false,
    close: account.capabilities?.close !== false,
    query: account.capabilities?.query !== false,
    reconcile: account.capabilities?.reconcile === true,
    download: account.capabilities?.download === true,
  };
  return {
    providerCode: account.providerCode,
    environment: account.environment,
    accountName: account.accountName ?? '',
    merchantId: account.merchantId ?? '',
    accountMode: account.accountMode,
    partnerProviderAccountId: account.partnerProviderAccountId ?? '',
    countryCode: account.countryCode ?? '',
    settlementCurrency: account.settlementCurrency,
    primarySecret: '',
    webhookSecret: '',
    certificate: '',
    status: account.status,
    metadataAppId: text(metadata.appId),
    metadataMerchantSerialNo: text(metadata.merchantSerialNo),
    metadataSignType: metadata.signType === 'RSA' ? 'RSA' : 'RSA2',
    metadataSignVerifyMode: metadata.signVerifyMode === 'platform_certificate' ? 'platform_certificate' : 'wechatpay_public_key',
    metadataWechatpayPublicKeyId: text(metadata.wechatpayPublicKeyId),
    metadataPlatformCertificateSerialNo: text(metadata.platformCertificateSerialNo),
    metadataNotifyUrl: text(metadata.notifyUrl),
    metadataReturnUrl: text(metadata.returnUrl),
    metadataExtraText: deriveExtraMetadata(metadata),
    capabilities,
  };
}

function parseExtraMetadata(value: string): { readonly ok: true; readonly value: Record<string, unknown> } | { readonly ok: false } {
  const trimmed = value.trim();
  if (trimmed.length === 0) return { ok: true, value: {} };
  try {
    const parsed: unknown = JSON.parse(trimmed);
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) return { ok: false };
    return { ok: true, value: { ...(parsed as Record<string, unknown>) } };
  } catch {
    return { ok: false };
  }
}

function buildMetadata(values: AccountFormValues): { readonly ok: true; readonly value: Record<string, unknown> } | { readonly ok: false } {
  const extra = parseExtraMetadata(values.metadataExtraText);
  if (!extra.ok) return extra;
  const metadata: Record<string, unknown> = { ...extra.value };
  for (const key of KNOWN_METADATA_KEYS) delete metadata[key];
  const alipay = values.providerCode === 'alipay';
  const wechatPay = values.providerCode === 'wechat_pay';
  if (alipay || wechatPay) {
    if (values.metadataAppId.trim().length > 0) metadata.appId = values.metadataAppId.trim();
  }
  if (alipay) {
    metadata.signType = values.metadataSignType;
  }
  if (wechatPay) {
    if (values.metadataMerchantSerialNo.trim().length > 0) metadata.merchantSerialNo = values.metadataMerchantSerialNo.trim();
    metadata.signVerifyMode = values.metadataSignVerifyMode;
    if (values.metadataSignVerifyMode === 'wechatpay_public_key') {
      if (values.metadataWechatpayPublicKeyId.trim().length > 0) metadata.wechatpayPublicKeyId = values.metadataWechatpayPublicKeyId.trim();
    } else if (values.metadataPlatformCertificateSerialNo.trim().length > 0) {
      metadata.platformCertificateSerialNo = values.metadataPlatformCertificateSerialNo.trim();
    }
  }
  if (values.metadataNotifyUrl.trim().length > 0) metadata.notifyUrl = values.metadataNotifyUrl.trim();
  if (values.metadataReturnUrl.trim().length > 0) metadata.returnUrl = values.metadataReturnUrl.trim();
  return { ok: true, value: metadata };
}

function buildCapabilities(values: AccountFormValues): Record<string, boolean> {
  const capabilities: Record<string, boolean> = {};
  for (const key of CAPABILITY_KEYS) capabilities[key] = values.capabilities[key];
  return capabilities;
}

function validateBasics(values: AccountFormValues, messages: PaymentConfigMessages): Record<string, string> {
  const errors: Record<string, string> = {};
  if (values.merchantId.trim().length === 0) errors.merchantId = messages.validationMerchantIdRequired;
  if (values.accountName.trim().length > FIELD_LIMIT) errors.accountName = messages.validationAccountNameTooLong;
  if (values.accountMode === 'partner' && values.partnerProviderAccountId.trim().length === 0) {
    errors.partnerProviderAccountId = messages.validationPartnerRequired;
  }
  const countryCode = values.countryCode.trim();
  if (countryCode.length === 0) errors.countryCode = messages.validationCountryRequired;
  else if (!/^[A-Z]{2}$/u.test(countryCode)) errors.countryCode = messages.validationCountryFormat;
  const settlementCurrency = values.settlementCurrency.trim();
  if (settlementCurrency.length === 0) errors.settlementCurrency = messages.validationCurrencyRequired;
  else if (!/^[A-Z]{3}$/u.test(settlementCurrency)) errors.settlementCurrency = messages.validationCurrencyFormat;
  return errors;
}

function validateCredentials(
  values: AccountFormValues,
  editing: boolean,
  messages: PaymentConfigMessages,
): Record<string, string> {
  const errors: Record<string, string> = {};
  if (!editing && values.primarySecret.trim().length === 0) errors.primarySecret = messages.validationPrimarySecretRequired;
  if (!parseExtraMetadata(values.metadataExtraText).ok) errors.metadataExtra = messages.validationMetadataInvalid;
  return errors;
}

function buildCreateCommand(values: AccountFormValues, metadata: Record<string, unknown>): CreateProviderAccountCommand {
  const accountName = values.accountName.trim();
  const partnerId = values.partnerProviderAccountId.trim();
  const supportsWebhookSecret = values.providerCode === 'stripe' || values.providerCode === 'wechat_pay';
  const supportsCertificate = values.providerCode === 'alipay' || values.providerCode === 'wechat_pay';
  return {
    providerCode: values.providerCode,
    merchantId: values.merchantId.trim(),
    environment: values.environment,
    accountMode: values.accountMode,
    countryCode: values.countryCode.trim(),
    settlementCurrency: values.settlementCurrency.trim(),
    status: values.status,
    capabilities: buildCapabilities(values),
    metadata,
    primarySecret: values.primarySecret.trim(),
    ...(accountName.length > 0 ? { accountName } : {}),
    ...(values.accountMode === 'partner' ? { partnerProviderAccountId: partnerId } : {}),
    ...(supportsWebhookSecret && values.webhookSecret.trim().length > 0 ? { webhookSecret: values.webhookSecret.trim() } : {}),
    ...(supportsCertificate && values.certificate.trim().length > 0 ? { certificate: values.certificate.trim() } : {}),
  };
}

function buildUpdateCommand(values: AccountFormValues, metadata: Record<string, unknown>): UpdateProviderAccountCommand {
  const accountName = values.accountName.trim();
  const partnerId = values.partnerProviderAccountId.trim();
  const supportsWebhookSecret = values.providerCode === 'stripe' || values.providerCode === 'wechat_pay';
  const supportsCertificate = values.providerCode === 'alipay' || values.providerCode === 'wechat_pay';
  return {
    merchantId: values.merchantId.trim(),
    environment: values.environment,
    accountMode: values.accountMode,
    countryCode: values.countryCode.trim(),
    settlementCurrency: values.settlementCurrency.trim(),
    status: values.status,
    capabilities: buildCapabilities(values),
    metadata,
    ...(accountName.length > 0 ? { accountName } : {}),
    ...(values.accountMode === 'partner' ? { partnerProviderAccountId: partnerId } : {}),
    ...(values.primarySecret.trim().length > 0 ? { primarySecret: values.primarySecret.trim() } : {}),
    ...(supportsWebhookSecret && values.webhookSecret.trim().length > 0 ? { webhookSecret: values.webhookSecret.trim() } : {}),
    ...(supportsCertificate && values.certificate.trim().length > 0 ? { certificate: values.certificate.trim() } : {}),
  };
}

function providerLabel(code: EnterpriseAdminPaymentProviderCode, messages: PaymentConfigMessages): string {
  const keys: Readonly<Record<EnterpriseAdminPaymentProviderCode, MessageKey>> = {
    stripe: 'providerStripe',
    alipay: 'providerAlipay',
    wechat_pay: 'providerWechatPay',
    sandbox: 'providerSandbox',
  };
  return messages[keys[code]];
}

function environmentLabel(value: EnterpriseAdminPaymentEnvironment, messages: PaymentConfigMessages): string {
  const keys: Readonly<Record<EnterpriseAdminPaymentEnvironment, MessageKey>> = {
    development: 'envDevelopment',
    sandbox: 'envSandbox',
    production: 'envProduction',
  };
  return messages[keys[value]];
}

function modeLabel(value: EnterpriseAdminPaymentAccountMode, messages: PaymentConfigMessages): string {
  return value === 'partner' ? messages.modePartner : messages.modeDirect;
}

function statusLabel(value: EnterpriseAdminPaymentAccountStatus, messages: PaymentConfigMessages): string {
  const keys: Readonly<Record<EnterpriseAdminPaymentAccountStatus, MessageKey>> = {
    active: 'statusActive',
    inactive: 'statusInactive',
    suspended: 'statusSuspended',
    deprecated: 'statusDeprecated',
  };
  return messages[keys[value]];
}

function stepLabel(step: WizardStep, messages: PaymentConfigMessages): string {
  if (step === 'provider') return messages.stepProvider;
  if (step === 'details') return messages.stepDetails;
  return messages.stepCredentials;
}

export interface AccountFormDialogProps {
  readonly account: EnterpriseAdminPaymentAccount | null;
  /** Already-loaded accounts, used to offer the parent partner account picker. */
  readonly existingAccounts: readonly EnterpriseAdminPaymentAccount[];
  readonly messages: PaymentConfigMessages;
  readonly onSubmit: (
    account: EnterpriseAdminPaymentAccount | null,
    command: CreateProviderAccountCommand | UpdateProviderAccountCommand,
  ) => Promise<void>;
  readonly onClose: () => void;
}

/**
 * Create/edit payment account wizard.
 *
 * Create mode walks three steps (provider → merchant & environment →
 * credentials & review). Edit mode keeps the same fields in two steps because
 * the provider and account number are immutable. Step 1 presents providers as
 * radio cards; the credential step is provider-aware (Stripe secret + webhook,
 * Alipay private key + public key, WeChat Pay private key + API v3 key +
 * public key/certificate) and offers structured provider fields instead of a
 * raw metadata JSON box. Credentials remain write-only: edit mode starts them
 * empty and never renders stored values.
 */
export function AccountFormDialog({
  account,
  existingAccounts,
  messages,
  onSubmit,
  onClose,
}: AccountFormDialogProps) {
  const titleId = useId();
  const baseId = useId();
  const editing = account !== null;
  const steps = editing ? EDIT_STEPS : CREATE_STEPS;
  const [stepIndex, setStepIndex] = useState(0);
  const [values, setValues] = useState<AccountFormValues>(() => initialFormValues(account));
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState('');
  const [busy, setBusy] = useState(false);
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const providerRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const currentStep = steps[stepIndex] ?? 'credentials';

  const update = <K extends keyof AccountFormValues>(field: K, value: AccountFormValues[K]): void => {
    setValues((current) => ({ ...current, [field]: value }));
    setFieldErrors((current) => {
      if (!(field in current)) return current;
      const next = { ...current };
      delete next[field];
      return next;
    });
  };

  const updateCapability = (key: CapabilityKey, checked: boolean): void => {
    setValues((current) => ({
      ...current,
      capabilities: { ...current.capabilities, [key]: checked },
    }));
  };

  const handleProviderKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>): void => {
    const codes = ENTERPRISE_ADMIN_PAYMENT_PROVIDER_CODES;
    const currentIndex = codes.indexOf(values.providerCode);
    let nextIndex = -1;
    if (event.key === 'ArrowRight' || event.key === 'ArrowDown') nextIndex = (currentIndex + 1) % codes.length;
    else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') nextIndex = (currentIndex - 1 + codes.length) % codes.length;
    else if (event.key === 'Home') nextIndex = 0;
    else if (event.key === 'End') nextIndex = codes.length - 1;
    if (nextIndex < 0) return;
    const nextCode = codes[nextIndex];
    if (nextCode === undefined) return;
    event.preventDefault();
    update('providerCode', nextCode);
    providerRefs.current[nextIndex]?.focus();
  };

  const validateStep = (step: WizardStep): Record<string, string> => {
    if (step === 'details') return validateBasics(values, messages);
    if (step === 'credentials') {
      return { ...validateBasics(values, messages), ...validateCredentials(values, editing, messages) };
    }
    return {};
  };

  const applyValidation = (errors: Record<string, string>): void => {
    setFieldErrors(errors);
    if (errors.metadataExtra !== undefined) setAdvancedOpen(true);
  };

  const goNext = (): void => {
    const errors = validateStep(currentStep);
    if (Object.keys(errors).length > 0) {
      applyValidation(errors);
      return;
    }
    setFieldErrors({});
    setStepIndex((index) => Math.min(steps.length - 1, index + 1));
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>): void => {
    event.preventDefault();
    if (busy) return;
    if (currentStep !== 'credentials') {
      goNext();
      return;
    }
    const basics = validateBasics(values, messages);
    const credentials = validateCredentials(values, editing, messages);
    const errors = { ...basics, ...credentials };
    if (Object.keys(errors).length > 0) {
      applyValidation(errors);
      if (Object.keys(basics).length > 0) {
        const detailsIndex = steps.indexOf('details');
        if (detailsIndex >= 0) setStepIndex(detailsIndex);
      }
      return;
    }
    const metadata = buildMetadata(values);
    if (!metadata.ok) {
      applyValidation({ metadataExtra: messages.validationMetadataInvalid });
      return;
    }
    const command = editing ? buildUpdateCommand(values, metadata.value) : buildCreateCommand(values, metadata.value);
    setFormError('');
    setBusy(true);
    void onSubmit(account, command)
      .catch((reason: unknown) => setFormError(paymentConfigErrorMessage(reason, messages)))
      .finally(() => setBusy(false));
  };

  const handleCredentialFile = (
    field: 'primarySecret' | 'webhookSecret' | 'certificate',
    file: File | undefined,
    maxBytes: number,
  ): void => {
    if (file === undefined) return;
    if (file.size > maxBytes) {
      setFieldErrors((current) => ({ ...current, [field]: messages.fileTooLarge }));
      return;
    }
    void file.text()
      .then((content) => {
        update(field, content);
      })
      .catch(() => {
        setFieldErrors((current) => ({ ...current, [field]: messages.fileReadFailed }));
      });
  };

  const alipay = values.providerCode === 'alipay';
  const wechatPay = values.providerCode === 'wechat_pay';
  const showProviderMetadata = alipay || wechatPay;
  const showWebhookSecret = values.providerCode === 'stripe' || wechatPay;
  const showCertificate = alipay || wechatPay;
  const certificateLabel = alipay
    ? messages.certificateLabelAlipay
    : values.metadataSignVerifyMode === 'platform_certificate'
      ? messages.certificateLabelWechatPayPlatform
      : messages.certificateLabelWechatPay;
  const certificateHint = alipay
    ? messages.certificateHintAlipay
    : values.metadataSignVerifyMode === 'platform_certificate'
      ? messages.certificateHintWechatPayPlatform
      : messages.certificateHintWechatPay;

  const partnerOptions = existingAccounts.filter((candidate) => (
    candidate.accountMode === 'partner'
    && candidate.providerCode === values.providerCode
    && candidate.id !== account?.id
  ));
  const partnerValueInOptions = partnerOptions.some((candidate) => candidate.id === values.partnerProviderAccountId);

  const fieldError = (field: string): string | undefined => fieldErrors[field];

  return (
    <PaymentDialog labelledBy={titleId} busy={busy} className="ea-modal is-wide ea-pay-wizard-modal" onClose={onClose}>
      <form className="ea-modal-form ea-pay-wizard" onSubmit={handleSubmit} noValidate>
        <div className="ea-modal-header">
          <div className="ea-pay-dialog-heading">
            <h2 id={titleId}>{editing ? messages.editTitle : messages.createTitle}</h2>
            <p>{editing ? messages.editSubtitle : messages.createSubtitle}</p>
          </div>
          <button className="ea-icon-button" type="button" aria-label={messages.close} disabled={busy} onClick={onClose}>
            ×
          </button>
        </div>
        <div className="ea-modal-body ea-pay-wizard-body">
          <ol className="ea-pay-steps" aria-label={messages.stepNavLabel}>
            {steps.map((step, index) => (
              <li key={step} className="ea-pay-step-item">
                <button
                  type="button"
                  className={[
                    'ea-pay-step',
                    index === stepIndex ? 'is-current' : '',
                    index < stepIndex ? 'is-done' : '',
                  ].filter(Boolean).join(' ')}
                  aria-current={index === stepIndex ? 'step' : undefined}
                  disabled={busy || index > stepIndex}
                  onClick={() => {
                    if (index < stepIndex) setStepIndex(index);
                  }}
                >
                  <span className="ea-pay-step-index" aria-hidden="true">
                    {index < stepIndex ? '✓' : String(index + 1)}
                  </span>
                  <span className="ea-pay-step-label">{stepLabel(step, messages)}</span>
                </button>
              </li>
            ))}
          </ol>

          {formError.length > 0 ? (
            <div className="ea-message is-error" role="alert">
              <strong>{messages.operationFailed}</strong>
              <p>{formError}</p>
            </div>
          ) : null}

          {currentStep === 'provider' ? (
            <div className="ea-pay-step-panel">
              <p className="ea-pay-step-hint">{messages.stepProviderHint}</p>
              <div
                className="ea-pay-provider-grid"
                role="radiogroup"
                aria-label={messages.fieldProvider}
                onKeyDown={handleProviderKeyDown}
              >
                {ENTERPRISE_ADMIN_PAYMENT_PROVIDER_CODES.map((code, index) => {
                  const selected = values.providerCode === code;
                  return (
                    <button
                      key={code}
                      ref={(element) => {
                        providerRefs.current[index] = element;
                      }}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      className={`ea-pay-provider-card${selected ? ' is-selected' : ''}`}
                      onClick={() => update('providerCode', code)}
                    >
                      <span className={`ea-pay-provider-mark is-${code}`} aria-hidden="true">
                        {PROVIDER_MONOGRAM[code]}
                      </span>
                      <span className="ea-pay-provider-copy">
                        <strong>{providerLabel(code, messages)}</strong>
                        <span>{messages[PROVIDER_DESC_KEYS[code]]}</span>
                        <small>{messages[PROVIDER_TAG_KEYS[code]]}</small>
                      </span>
                      <span className="ea-pay-provider-check" aria-hidden="true">{selected ? '✓' : ''}</span>
                    </button>
                  );
                })}
              </div>
              <div className="ea-pay-callout" role="note">
                <strong>{messages.securityNoteTitle}</strong>
                <p>{messages.providerWriteOnlyNote}</p>
              </div>
            </div>
          ) : null}

          {currentStep === 'details' ? (
            <div className="ea-pay-step-panel">
              <p className="ea-pay-step-hint">{messages.stepDetailsHint}</p>
              {editing ? (
                <div className="ea-pay-readonly-provider">
                  <span className={`ea-pay-provider-mark is-${values.providerCode}`} aria-hidden="true">
                    {PROVIDER_MONOGRAM[values.providerCode]}
                  </span>
                  <span>
                    <strong>{providerLabel(values.providerCode, messages)}</strong>
                    <small>{messages.hintProviderImmutable}</small>
                  </span>
                </div>
              ) : null}
              <fieldset className="ea-pay-fieldset">
                <legend>{messages.fieldEnvironment}</legend>
                <div className="ea-pay-segmented ea-pay-segmented-three" role="radiogroup" aria-label={messages.fieldEnvironment}>
                  {ENTERPRISE_ADMIN_PAYMENT_ENVIRONMENTS.map((value) => {
                    const selected = values.environment === value;
                    return (
                      <button
                        key={value}
                        type="button"
                        role="radio"
                        aria-checked={selected}
                        className={`ea-pay-segment${selected ? ' is-selected' : ''}`}
                        disabled={busy}
                        onClick={() => update('environment', value)}
                      >
                        <strong>{environmentLabel(value, messages)}</strong>
                        <small>{messages[ENVIRONMENT_DESC_KEYS[value]]}</small>
                      </button>
                    );
                  })}
                </div>
              </fieldset>

              <div className="ea-pay-grid">
                <div className={`ea-form-field${fieldError('merchantId') === undefined ? '' : ' has-error'}`}>
                  <label htmlFor={`${baseId}-merchant-id`}>
                    {messages.fieldMerchantId} <span className="ea-pay-required" aria-hidden="true">*</span>
                  </label>
                  <input
                    id={`${baseId}-merchant-id`}
                    value={values.merchantId}
                    required
                    disabled={busy}
                    aria-invalid={fieldError('merchantId') !== undefined}
                    onChange={(event) => update('merchantId', event.target.value)}
                  />
                  {fieldError('merchantId') !== undefined ? (
                    <small className="is-error" role="alert">{fieldError('merchantId')}</small>
                  ) : (
                    <small>{messages[MERCHANT_HINT_KEYS[values.providerCode]]}</small>
                  )}
                </div>
                <div className="ea-form-field">
                  <label htmlFor={`${baseId}-account-name`}>{messages.fieldAccountName}</label>
                  <input
                    id={`${baseId}-account-name`}
                    value={values.accountName}
                    disabled={busy}
                    maxLength={FIELD_LIMIT}
                    placeholder={messages.accountNamePlaceholder}
                    onChange={(event) => update('accountName', event.target.value)}
                  />
                  {fieldError('accountName') !== undefined ? (
                    <small className="is-error" role="alert">{fieldError('accountName')}</small>
                  ) : (
                    <small>{messages.hintAccountName}</small>
                  )}
                </div>
              </div>

              <fieldset className="ea-pay-fieldset">
                <legend>{messages.fieldAccountMode}</legend>
                <div className="ea-pay-segmented ea-pay-segmented-two" role="radiogroup" aria-label={messages.fieldAccountMode}>
                  {ENTERPRISE_ADMIN_PAYMENT_ACCOUNT_MODES.map((value) => {
                    const selected = values.accountMode === value;
                    return (
                      <button
                        key={value}
                        type="button"
                        role="radio"
                        aria-checked={selected}
                        className={`ea-pay-segment${selected ? ' is-selected' : ''}`}
                        disabled={busy}
                        onClick={() => update('accountMode', value)}
                      >
                        <strong>{modeLabel(value, messages)}</strong>
                        <small>{messages[MODE_DESC_KEYS[value]]}</small>
                      </button>
                    );
                  })}
                </div>
              </fieldset>

              {values.accountMode === 'partner' ? (
                <div className={`ea-form-field${fieldError('partnerProviderAccountId') === undefined ? '' : ' has-error'}`}>
                  <label htmlFor={`${baseId}-partner-id`}>
                    {messages.fieldPartnerAccountId} <span className="ea-pay-required" aria-hidden="true">*</span>
                  </label>
                  {partnerOptions.length > 0 || partnerValueInOptions ? (
                    <select
                      id={`${baseId}-partner-id`}
                      value={values.partnerProviderAccountId}
                      disabled={busy}
                      aria-invalid={fieldError('partnerProviderAccountId') !== undefined}
                      onChange={(event) => update('partnerProviderAccountId', event.target.value)}
                    >
                      <option value="">{messages.partnerAccountSelectPlaceholder}</option>
                      {values.partnerProviderAccountId.trim().length > 0 && !partnerValueInOptions ? (
                        <option value={values.partnerProviderAccountId}>{values.partnerProviderAccountId}</option>
                      ) : null}
                      {partnerOptions.map((candidate) => (
                        <option key={candidate.id} value={candidate.id}>
                          {candidate.accountName?.trim() || candidate.accountNo} · {candidate.accountNo}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <input
                      id={`${baseId}-partner-id`}
                      value={values.partnerProviderAccountId}
                      disabled={busy}
                      aria-invalid={fieldError('partnerProviderAccountId') !== undefined}
                      onChange={(event) => update('partnerProviderAccountId', event.target.value)}
                    />
                  )}
                  {fieldError('partnerProviderAccountId') !== undefined ? (
                    <small className="is-error" role="alert">{fieldError('partnerProviderAccountId')}</small>
                  ) : (
                    <small>{partnerOptions.length === 0 ? messages.partnerAccountEmpty : messages.hintPartnerAccountId}</small>
                  )}
                </div>
              ) : null}

              <div className="ea-pay-grid">
                <div className={`ea-form-field${fieldError('countryCode') === undefined ? '' : ' has-error'}`}>
                  <label htmlFor={`${baseId}-country-code`}>
                    {messages.fieldCountryCode} <span className="ea-pay-required" aria-hidden="true">*</span>
                  </label>
                  <input
                    id={`${baseId}-country-code`}
                    value={values.countryCode}
                    disabled={busy}
                    maxLength={2}
                    required
                    aria-invalid={fieldError('countryCode') !== undefined}
                    onChange={(event) => update('countryCode', event.target.value.toUpperCase())}
                  />
                  {fieldError('countryCode') !== undefined ? (
                    <small className="is-error" role="alert">{fieldError('countryCode')}</small>
                  ) : (
                    <small>{messages.hintCountryCode}</small>
                  )}
                </div>
                <div className={`ea-form-field${fieldError('settlementCurrency') === undefined ? '' : ' has-error'}`}>
                  <label htmlFor={`${baseId}-currency`}>
                    {messages.fieldCurrency} <span className="ea-pay-required" aria-hidden="true">*</span>
                  </label>
                  <input
                    id={`${baseId}-currency`}
                    value={values.settlementCurrency}
                    disabled={busy}
                    maxLength={3}
                    required
                    aria-invalid={fieldError('settlementCurrency') !== undefined}
                    onChange={(event) => update('settlementCurrency', event.target.value.toUpperCase())}
                  />
                  {fieldError('settlementCurrency') !== undefined ? (
                    <small className="is-error" role="alert">{fieldError('settlementCurrency')}</small>
                  ) : (
                    <small>{messages.hintCurrency}</small>
                  )}
                </div>
              </div>
            </div>
          ) : null}

          {currentStep === 'credentials' ? (
            <div className="ea-pay-step-panel">
              <p className="ea-pay-step-hint">{messages.stepCredentialsHint}</p>
              <section className="ea-pay-summary" aria-label={messages.summaryTitle}>
                <div className="ea-pay-summary-head">
                  <strong>{messages.summaryTitle}</strong>
                  <button
                    className="ea-text-button"
                    type="button"
                    disabled={busy}
                    onClick={() => {
                      const detailsIndex = steps.indexOf('details');
                      if (detailsIndex >= 0) setStepIndex(detailsIndex);
                    }}
                  >
                    {messages.summaryEdit}
                  </button>
                </div>
                <dl className="ea-pay-summary-grid">
                  <div>
                    <dt>{messages.fieldProvider}</dt>
                    <dd>
                      <span className={`ea-pay-provider-mark is-${values.providerCode} is-small`} aria-hidden="true">
                        {PROVIDER_MONOGRAM[values.providerCode]}
                      </span>
                      {providerLabel(values.providerCode, messages)}
                    </dd>
                  </div>
                  <div>
                    <dt>{messages.fieldEnvironment}</dt>
                    <dd>{environmentLabel(values.environment, messages)}</dd>
                  </div>
                  <div>
                    <dt>{messages.fieldAccountName}</dt>
                    <dd>{values.accountName.trim().length > 0 ? values.accountName.trim() : '—'}</dd>
                  </div>
                  <div>
                    <dt>{messages.fieldMerchantId}</dt>
                    <dd>{values.merchantId.trim().length > 0 ? values.merchantId.trim() : '—'}</dd>
                  </div>
                  <div>
                    <dt>{messages.fieldAccountMode}</dt>
                    <dd>{modeLabel(values.accountMode, messages)}</dd>
                  </div>
                  <div>
                    <dt>{messages.fieldCountryCode} / {messages.fieldCurrency}</dt>
                    <dd>{values.countryCode.trim() || '—'} / {values.settlementCurrency.trim() || '—'}</dd>
                  </div>
                </dl>
                <p>{messages.summaryHint}</p>
              </section>

              <section className="ea-pay-section">
                <h3>{messages.credentialsSectionTitle}</h3>
                <p>{messages.credentialsSectionHint}</p>
                <div className={`ea-form-field${fieldError('primarySecret') === undefined ? '' : ' has-error'}`}>
                  <label htmlFor={`${baseId}-primary-secret`}>
                    {messages[PRIMARY_LABEL_KEYS[values.providerCode]]}
                    {editing ? null : <span className="ea-pay-required" aria-hidden="true">*</span>}
                  </label>
                  <textarea
                    id={`${baseId}-primary-secret`}
                    value={values.primarySecret}
                    disabled={busy}
                    rows={4}
                    autoComplete="new-password"
                    spellCheck={false}
                    required={!editing}
                    placeholder={messages.primarySecretPlaceholder}
                    aria-invalid={fieldError('primarySecret') !== undefined}
                    onChange={(event) => update('primarySecret', event.target.value)}
                  />
                  {fieldError('primarySecret') !== undefined ? (
                    <small className="is-error" role="alert">{fieldError('primarySecret')}</small>
                  ) : (
                    <small>{editing ? messages.hintPrimarySecretEdit : messages[PRIMARY_HINT_KEYS[values.providerCode]]}</small>
                  )}
                  <div className="ea-pay-credential-tools">
                    <label className="ea-pay-file-input">
                      <span>{messages.readFromFile}</span>
                      <input
                        type="file"
                        className="ea-sr-only"
                        accept=".pem,.key,.txt,.cer,.crt"
                        disabled={busy}
                        onChange={(event) => {
                          const file = event.target.files?.[0];
                          handleCredentialFile('primarySecret', file, MAX_SECRET_FILE_BYTES);
                          event.target.value = '';
                        }}
                      />
                    </label>
                  </div>
                </div>
                {showWebhookSecret ? (
                  <div className={`ea-form-field${fieldError('webhookSecret') === undefined ? '' : ' has-error'}`}>
                    <label htmlFor={`${baseId}-webhook-secret`}>
                      {wechatPay ? messages.webhookSecretLabelWechatPay : messages.webhookSecretLabelStripe}
                    </label>
                    <textarea
                      id={`${baseId}-webhook-secret`}
                      value={values.webhookSecret}
                      disabled={busy}
                      rows={2}
                      autoComplete="new-password"
                      spellCheck={false}
                      aria-invalid={fieldError('webhookSecret') !== undefined}
                      onChange={(event) => update('webhookSecret', event.target.value)}
                    />
                    {fieldError('webhookSecret') !== undefined ? (
                      <small className="is-error" role="alert">{fieldError('webhookSecret')}</small>
                    ) : (
                      <small>{wechatPay ? messages.webhookSecretHintWechatPay : messages.webhookSecretHintStripe}</small>
                    )}
                    <div className="ea-pay-credential-tools">
                      <label className="ea-pay-file-input">
                        <span>{messages.readFromFile}</span>
                        <input
                          type="file"
                          className="ea-sr-only"
                          accept=".pem,.key,.txt,.cer,.crt"
                          disabled={busy}
                          onChange={(event) => {
                            const file = event.target.files?.[0];
                            handleCredentialFile('webhookSecret', file, MAX_SECRET_FILE_BYTES);
                            event.target.value = '';
                          }}
                        />
                      </label>
                    </div>
                  </div>
                ) : null}
                {showCertificate ? (
                  <div className={`ea-form-field${fieldError('certificate') === undefined ? '' : ' has-error'}`}>
                    <label htmlFor={`${baseId}-certificate`}>{certificateLabel}</label>
                    <textarea
                      id={`${baseId}-certificate`}
                      value={values.certificate}
                      disabled={busy}
                      rows={4}
                      autoComplete="new-password"
                      spellCheck={false}
                      aria-invalid={fieldError('certificate') !== undefined}
                      onChange={(event) => update('certificate', event.target.value)}
                    />
                    {fieldError('certificate') !== undefined ? (
                      <small className="is-error" role="alert">{fieldError('certificate')}</small>
                    ) : (
                      <small>{certificateHint}</small>
                    )}
                    <div className="ea-pay-credential-tools">
                      <label className="ea-pay-file-input">
                        <span>{messages.readFromFile}</span>
                        <input
                          type="file"
                          className="ea-sr-only"
                          accept=".pem,.key,.txt,.cer,.crt"
                          disabled={busy}
                          onChange={(event) => {
                            const file = event.target.files?.[0];
                            handleCredentialFile('certificate', file, MAX_CERTIFICATE_FILE_BYTES);
                            event.target.value = '';
                          }}
                        />
                      </label>
                    </div>
                  </div>
                ) : null}
                <div className="ea-pay-callout" role="note">
                  <strong>{messages.securityNoteTitle}</strong>
                  <p>{messages.providerWriteOnlyNote}</p>
                </div>
              </section>

              {showProviderMetadata ? (
                <section className="ea-pay-section">
                  <h3>{messages.metadataSectionTitle}</h3>
                  <p>{messages.metadataSectionHint}</p>
                  <div className="ea-pay-grid">
                    <div className="ea-form-field">
                      <label htmlFor={`${baseId}-app-id`}>{messages.fieldAppId}</label>
                      <input
                        id={`${baseId}-app-id`}
                        value={values.metadataAppId}
                        disabled={busy}
                        onChange={(event) => update('metadataAppId', event.target.value)}
                      />
                      <small>{alipay ? messages.hintAppIdAlipay : messages.hintAppIdWechatPay}</small>
                    </div>
                    {alipay ? (
                      <div className="ea-form-field">
                        <label htmlFor={`${baseId}-sign-type`}>{messages.fieldSignType}</label>
                        <select
                          id={`${baseId}-sign-type`}
                          value={values.metadataSignType}
                          disabled={busy}
                          onChange={(event) => update('metadataSignType', event.target.value === 'RSA' ? 'RSA' : 'RSA2')}
                        >
                          <option value="RSA2">RSA2</option>
                          <option value="RSA">RSA</option>
                        </select>
                        <small>{messages.hintSignType}</small>
                      </div>
                    ) : (
                      <>
                        <div className="ea-form-field">
                          <label htmlFor={`${baseId}-merchant-serial`}>{messages.fieldMerchantSerialNo}</label>
                          <input
                            id={`${baseId}-merchant-serial`}
                            value={values.metadataMerchantSerialNo}
                            disabled={busy}
                            onChange={(event) => update('metadataMerchantSerialNo', event.target.value)}
                          />
                          <small>{messages.hintMerchantSerialNo}</small>
                        </div>
                        <div className="ea-form-field">
                          <label htmlFor={`${baseId}-verify-mode`}>{messages.fieldSignVerifyMode}</label>
                          <select
                            id={`${baseId}-verify-mode`}
                            value={values.metadataSignVerifyMode}
                            disabled={busy}
                            onChange={(event) => update(
                              'metadataSignVerifyMode',
                              event.target.value === 'platform_certificate' ? 'platform_certificate' : 'wechatpay_public_key',
                            )}
                          >
                            <option value="wechatpay_public_key">{messages.signVerifyModeWechatPayPublicKey}</option>
                            <option value="platform_certificate">{messages.signVerifyModePlatformCertificate}</option>
                          </select>
                          <small>{messages.hintSignVerifyMode}</small>
                        </div>
                        {values.metadataSignVerifyMode === 'wechatpay_public_key' ? (
                          <div className="ea-form-field">
                            <label htmlFor={`${baseId}-public-key-id`}>{messages.fieldWechatPayPublicKeyId}</label>
                            <input
                              id={`${baseId}-public-key-id`}
                              value={values.metadataWechatpayPublicKeyId}
                              disabled={busy}
                              onChange={(event) => update('metadataWechatpayPublicKeyId', event.target.value)}
                            />
                            <small>{messages.hintWechatPayPublicKeyId}</small>
                          </div>
                        ) : (
                          <div className="ea-form-field">
                            <label htmlFor={`${baseId}-platform-serial`}>{messages.fieldPlatformCertificateSerialNo}</label>
                            <input
                              id={`${baseId}-platform-serial`}
                              value={values.metadataPlatformCertificateSerialNo}
                              disabled={busy}
                              onChange={(event) => update('metadataPlatformCertificateSerialNo', event.target.value)}
                            />
                            <small>{messages.hintPlatformCertificateSerialNo}</small>
                          </div>
                        )}
                      </>
                    )}
                    <div className="ea-form-field">
                      <label htmlFor={`${baseId}-notify-url`}>{messages.fieldNotifyUrl}</label>
                      <input
                        id={`${baseId}-notify-url`}
                        value={values.metadataNotifyUrl}
                        disabled={busy}
                        onChange={(event) => update('metadataNotifyUrl', event.target.value)}
                      />
                      <small>{messages.hintNotifyUrl}</small>
                    </div>
                    <div className="ea-form-field">
                      <label htmlFor={`${baseId}-return-url`}>{messages.fieldReturnUrl}</label>
                      <input
                        id={`${baseId}-return-url`}
                        value={values.metadataReturnUrl}
                        disabled={busy}
                        onChange={(event) => update('metadataReturnUrl', event.target.value)}
                      />
                      <small>{messages.hintReturnUrl}</small>
                    </div>
                  </div>
                </section>
              ) : null}

              <section className="ea-pay-advanced">
                <button
                  type="button"
                  className="ea-pay-advanced-toggle"
                  aria-expanded={advancedOpen}
                  disabled={busy}
                  onClick={() => setAdvancedOpen((open) => !open)}
                >
                  <span className="ea-pay-advanced-title">{messages.advancedTitle}</span>
                  <small>{messages.advancedHint}</small>
                  <span className="ea-pay-advanced-chevron" aria-hidden="true">{advancedOpen ? '−' : '+'}</span>
                </button>
                {advancedOpen ? (
                  <div className="ea-pay-advanced-body">
                    <fieldset className="ea-pay-fieldset">
                      <legend>{messages.fieldCapabilities}</legend>
                      <div className="ea-pay-capability-grid">
                        {CAPABILITY_KEYS.map((key) => (
                          <label key={key} className="ea-pay-capability">
                            <input
                              type="checkbox"
                              checked={values.capabilities[key]}
                              disabled={busy}
                              onChange={(event) => updateCapability(key, event.target.checked)}
                            />
                            <span>{messages[CAPABILITY_LABEL_KEYS[key]]}</span>
                          </label>
                        ))}
                      </div>
                      <small>{messages.hintCapabilities}</small>
                    </fieldset>
                    <div className="ea-form-field">
                      <label htmlFor={`${baseId}-status`}>{messages.fieldStatus}</label>
                      <select
                        id={`${baseId}-status`}
                        value={values.status}
                        disabled={busy}
                        onChange={(event) => update('status', event.target.value as EnterpriseAdminPaymentAccountStatus)}
                      >
                        {ENTERPRISE_ADMIN_PAYMENT_ACCOUNT_STATUSES.map((value) => (
                          <option key={value} value={value}>{statusLabel(value, messages)}</option>
                        ))}
                      </select>
                      <small>{messages.statusHint}</small>
                    </div>
                    <div className={`ea-form-field${fieldError('metadataExtra') === undefined ? '' : ' has-error'}`}>
                      <label htmlFor={`${baseId}-extra-metadata`}>{messages.fieldExtraMetadata}</label>
                      <textarea
                        id={`${baseId}-extra-metadata`}
                        value={values.metadataExtraText}
                        disabled={busy}
                        rows={3}
                        spellCheck={false}
                        aria-invalid={fieldError('metadataExtra') !== undefined}
                        onChange={(event) => update('metadataExtraText', event.target.value)}
                      />
                      {fieldError('metadataExtra') !== undefined ? (
                        <small className="is-error" role="alert">{fieldError('metadataExtra')}</small>
                      ) : (
                        <small>{messages.hintExtraMetadata}</small>
                      )}
                    </div>
                  </div>
                ) : null}
              </section>
            </div>
          ) : null}
        </div>
        <div className="ea-modal-footer ea-pay-footer">
          <button className="ea-button" type="button" onClick={onClose} disabled={busy}>{messages.cancel}</button>
          <span className="ea-pay-footer-spacer" />
          {stepIndex > 0 ? (
            <button
              className="ea-button"
              type="button"
              disabled={busy}
              onClick={() => setStepIndex((index) => Math.max(0, index - 1))}
            >
              {messages.previousStep}
            </button>
          ) : null}
          <button className="ea-button is-primary" type="submit" disabled={busy}>
            {busy
              ? editing ? messages.saving : messages.submitting
              : currentStep === 'credentials' ? (editing ? messages.save : messages.submitCreate) : messages.nextStep}
          </button>
        </div>
      </form>
    </PaymentDialog>
  );
}
