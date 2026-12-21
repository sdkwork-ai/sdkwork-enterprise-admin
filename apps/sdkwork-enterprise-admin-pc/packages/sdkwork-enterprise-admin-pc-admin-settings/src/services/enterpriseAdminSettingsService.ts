import type {
  EnterpriseAdminPreferenceValues,
  EnterpriseAdminPreferences,
  EnterpriseAdminPreferencesUpdate,
} from '@sdkwork/settings-backend-sdk';

const listPreferenceKeys = new Set([
  'visibleDepartments',
  'visibilityExceptions',
  'hiddenDepartments',
  'featureDepartments',
  'allowedNetworks',
]);

const emailPreferenceKeys = new Set(['contactEmail', 'securityEmail']);
const urlPreferenceKeys = new Set(['companyWebsite', 'privateEndpoint']);

const preferenceKeys = new Set([
  'allowViewAll', 'restrictExternalDepartment', 'visibilityPriority', 'visibleDepartments',
  'visibilityExceptions', 'hideDepartments', 'hiddenDepartments', 'clientName', 'brandColor',
  'welcomeTitle', 'welcomeDescription', 'logoUrl', 'showAssistant', 'showKnowledge', 'showApps',
  'showDrive', 'defaultLanding', 'rememberLastPage', 'newMemberLanding', 'defaultAssistant',
  'assistantWebSearch', 'assistantMemory', 'assistantModel', 'allowExternalShare', 'shareApproval',
  'shareLinkExpiry', 'allowGuestComment', 'windowsVersion', 'macosVersion', 'updatePolicy', 'allowBeta',
  'releaseNotes', 'enableAgents', 'enableConnectors', 'enableVoice', 'enableLocalFiles', 'featureScope',
  'featureDepartments', 'requireSso', 'requireMfa', 'sessionTimeout', 'blockUnknownDevice',
  'securityNotification', 'adminLoginAlert', 'permissionChangeAlert', 'securityEmail', 'desktopWatermark',
  'mobileWatermark', 'screenshotWatermark', 'watermarkContent', 'clipboardRestriction', 'blockDownload',
  'disableCache', 'companyName', 'companyDomain', 'companyIndustry', 'companyContact', 'contactEmail',
  'companyAddress', 'companyWebsite', 'companyTaxId', 'showCompanyLogo', 'proxyEnabled', 'proxyProtocol',
  'proxyHost', 'proxyPort', 'proxyUsername', 'proxyBypassLocal', 'networkMode', 'allowedNetworks',
  'blockUnknownIp', 'privateEndpoint', 'meteringMode', 'monthlyBudget', 'budgetAlert', 'budgetThreshold',
  'allowOverage', 'emailNotification', 'usageNotification',
]);

export interface EnterpriseAdminPreferencesApi {
  retrieve(): Promise<EnterpriseAdminPreferences>;
  update(body: EnterpriseAdminPreferencesUpdate): Promise<EnterpriseAdminPreferences>;
}

export interface EnterpriseAdminSettingsService {
  retrieve(): Promise<EnterpriseAdminPreferences>;
  save(values: Readonly<Record<string, string | number | boolean | readonly string[]>>): Promise<EnterpriseAdminPreferences>;
}

/**
 * Typed enterprise-settings failures.
 *
 * User-facing copy is resolved from the stable typed `code` by the console error
 * mapping (`consoleErrors.ts` in the shell); the `message` payload is an English
 * developer diagnostic and MUST NOT be rendered to users. Keeping these
 * diagnostics locale-neutral is required by `I18N_SPEC.md` §1/§8 and the shell
 * `i18nParity` gate.
 */
export class EnterpriseAdminSettingsValidationError extends Error {
  readonly code = 'ENTERPRISE_ADMIN_SETTINGS_VALIDATION_ERROR' as const;

  constructor(message: string) {
    super(message);
    this.name = 'EnterpriseAdminSettingsValidationError';
  }
}

export type EnterpriseAdminSettingsServiceErrorCode =
  | 'AUTH_REQUIRED'
  | 'ORGANIZATION_LOGIN_REQUIRED'
  | 'PERMISSION_DENIED'
  | 'NOT_FOUND'
  | 'VALIDATION_FAILED'
  | 'CONFLICT'
  | 'NETWORK_FAILED'
  | 'TIMEOUT'
  | 'SERVER_FAILED';

export class EnterpriseAdminSettingsServiceError extends Error {
  readonly code: EnterpriseAdminSettingsServiceErrorCode;

  constructor(code: EnterpriseAdminSettingsServiceErrorCode, message: string, cause: unknown) {
    super(message, { cause });
    this.name = 'EnterpriseAdminSettingsServiceError';
    this.code = code;
  }
}

function errorProperty(reason: unknown, key: string): unknown {
  return typeof reason === 'object' && reason !== null && key in reason
    ? Reflect.get(reason, key)
    : undefined;
}

function toSettingsServiceError(
  reason: unknown,
): EnterpriseAdminSettingsValidationError | EnterpriseAdminSettingsServiceError {
  if (reason instanceof EnterpriseAdminSettingsValidationError) return reason;
  const sdkCode = errorProperty(reason, 'code');
  const httpStatus = errorProperty(reason, 'httpStatus')
    ?? errorProperty(errorProperty(reason, 'problem'), 'status');
  const problemCode = errorProperty(errorProperty(reason, 'problem'), 'code');
  const message = reason instanceof Error ? reason.message : '';
  if (message.includes('requires Access-Token before request dispatch')
    || sdkCode === 'UNAUTHORIZED' || sdkCode === 'TOKEN_EXPIRED' || sdkCode === 'TOKEN_INVALID' || httpStatus === 401) {
    return new EnterpriseAdminSettingsServiceError('AUTH_REQUIRED', 'The session has no valid access token. Sign in again and retry.', reason);
  }
  if (
    sdkCode === 40304
    || sdkCode === 'organization_context_required'
    || problemCode === 40304
    || problemCode === 'organization_context_required'
    || problemCode === 'iam_organization_login_required'
  ) {
    return new EnterpriseAdminSettingsServiceError('ORGANIZATION_LOGIN_REQUIRED', 'Enterprise settings require an organization login.', reason);
  }
  if (sdkCode === 'FORBIDDEN' || httpStatus === 403) {
    return new EnterpriseAdminSettingsServiceError('PERMISSION_DENIED', 'The current account is not allowed to manage enterprise settings.', reason);
  }
  if (sdkCode === 'NOT_FOUND' || httpStatus === 404) {
    return new EnterpriseAdminSettingsServiceError('NOT_FOUND', 'The enterprise settings do not exist or have been removed.', reason);
  }
  if (sdkCode === 'VALIDATION_ERROR' || httpStatus === 400) {
    return new EnterpriseAdminSettingsServiceError('VALIDATION_FAILED', 'The enterprise settings are invalid. Check the input and retry.', reason);
  }
  if (sdkCode === 'CONFLICT' || httpStatus === 409) {
    return new EnterpriseAdminSettingsServiceError('CONFLICT', 'The enterprise settings were updated by another administrator. Refresh and retry.', reason);
  }
  if (sdkCode === 'NETWORK_ERROR') {
    return new EnterpriseAdminSettingsServiceError('NETWORK_FAILED', 'Could not reach the enterprise settings service. Check the network and retry.', reason);
  }
  if (sdkCode === 'TIMEOUT') {
    return new EnterpriseAdminSettingsServiceError('TIMEOUT', 'The enterprise settings service timed out. Retry later.', reason);
  }
  return new EnterpriseAdminSettingsServiceError('SERVER_FAILED', 'The enterprise settings service is temporarily unavailable. Retry later.', reason);
}

async function requestSettings<T>(operation: () => Promise<T>): Promise<T> {
  try {
    return await operation();
  } catch (reason) {
    throw toSettingsServiceError(reason);
  }
}

export function createEnterpriseAdminSettingsService(
  preferencesApi: EnterpriseAdminPreferencesApi,
): EnterpriseAdminSettingsService {
  let version: string | undefined;

  return {
    async retrieve() {
      return requestSettings(async () => {
        const preferences = await preferencesApi.retrieve();
        version = preferences.version;
        return preferences;
      });
    },
    async save(values) {
      return requestSettings(async () => {
        const expectedVersion = version ?? (await preferencesApi.retrieve()).version;
        const preferences = await preferencesApi.update({
          values: toSdkPreferenceValues(values),
          expectedVersion,
        });
        version = preferences.version;
        return preferences;
      });
    },
  };
}

function toSdkPreferenceValues(
  values: Readonly<Record<string, string | number | boolean | readonly string[]>>,
): EnterpriseAdminPreferenceValues {
  const safeValues: EnterpriseAdminPreferenceValues = {};
  for (const [key, value] of Object.entries(values)) {
    if (!preferenceKeys.has(key)) {
      throw new EnterpriseAdminSettingsValidationError(
        key === 'proxyPassword'
          ? 'Proxy passwords must be managed through deployment secrets and cannot be saved from the enterprise console.'
          : `Unsupported enterprise setting: ${key}`,
      );
    }
    if (typeof value === 'string') {
      const normalized = normalizeStringPreference(key, value);
      safeValues[key as keyof EnterpriseAdminPreferenceValues] = normalized;
      continue;
    }
    if (typeof value === 'number' || typeof value === 'boolean') {
      safeValues[key as keyof EnterpriseAdminPreferenceValues] = value;
      continue;
    }
    if (!Array.isArray(value) || !value.every((entry) => typeof entry === 'string')) {
      throw new EnterpriseAdminSettingsValidationError(`The value format of enterprise setting ${key} is invalid.`);
    }
    safeValues[key as keyof EnterpriseAdminPreferenceValues] = [...value];
  }
  return safeValues;
}

function normalizeStringPreference(key: string, value: string): string | string[] {
  const trimmed = value.trim();
  if (listPreferenceKeys.has(key)) {
    if (!trimmed) return [];
    const entries = trimmed.split(/[,，\n]/u).map((entry) => entry.trim()).filter(Boolean);
    if (entries.length > 100 || entries.some((entry) => entry.length > 512)) {
      throw new EnterpriseAdminSettingsValidationError(`Enterprise setting ${key} exceeds the list size or item length limit.`);
    }
    if (key === 'allowedNetworks') {
      for (const entry of entries) {
        if (!isValidCidr(entry)) {
          throw new EnterpriseAdminSettingsValidationError(`Invalid CIDR in enterprise setting ${key}: ${entry}`);
        }
      }
    }
    return entries;
  }
  if (emailPreferenceKeys.has(key) && trimmed && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/u.test(trimmed)) {
    throw new EnterpriseAdminSettingsValidationError(`Invalid email in enterprise setting ${key}.`);
  }
  if (urlPreferenceKeys.has(key) && trimmed && !isHttpUrl(trimmed)) {
    throw new EnterpriseAdminSettingsValidationError(`Invalid HTTP(S) URL in enterprise setting ${key}.`);
  }
  if (key === 'proxyPort' && trimmed && (!/^\d{1,5}$/u.test(trimmed) || Number(trimmed) < 1 || Number(trimmed) > 65535)) {
    throw new EnterpriseAdminSettingsValidationError('Proxy port must be between 1 and 65535.');
  }
  if ((key === 'monthlyBudget' || key === 'budgetThreshold') && trimmed) {
    const isPercentage = key === 'budgetThreshold' && trimmed.endsWith('%');
    const numeric = Number(isPercentage ? trimmed.slice(0, -1).trim() : trimmed);
    if (!Number.isFinite(numeric) || numeric < 0 || (isPercentage && numeric > 100)) {
      throw new EnterpriseAdminSettingsValidationError(`Invalid numeric value in enterprise setting ${key}.`);
    }
  }
  if (trimmed.length > 4096) {
    throw new EnterpriseAdminSettingsValidationError(`Enterprise setting ${key} exceeds the maximum text length.`);
  }
  return trimmed;
}

export function formatPreferenceForConsole(
  key: string,
  value: string | number | boolean | readonly string[],
): string | number | boolean | string[] {
  if (listPreferenceKeys.has(key) && Array.isArray(value)) return value.join(', ');
  if (typeof value !== 'string' && typeof value !== 'number' && typeof value !== 'boolean') return [...value];
  return value;
}

function isHttpUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' || url.protocol === 'http:';
  } catch {
    return false;
  }
}

function isValidCidr(value: string): boolean {
  const [address, prefix, extra] = value.split('/');
  if (!address || prefix === undefined || extra !== undefined || !/^\d{1,3}$/u.test(prefix)) return false;
  const octets = address.split('.');
  if (octets.length !== 4 || octets.some((octet) => !/^\d{1,3}$/u.test(octet) || Number(octet) > 255)) return false;
  const prefixLength = Number(prefix);
  return prefixLength >= 0 && prefixLength <= 32;
}
