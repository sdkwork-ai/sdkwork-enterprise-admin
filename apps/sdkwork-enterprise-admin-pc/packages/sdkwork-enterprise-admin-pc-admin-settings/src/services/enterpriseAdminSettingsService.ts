import type {
  EnterpriseAdminPreferenceValues,
  EnterpriseAdminPreferences,
  EnterpriseAdminPreferencesUpdate,
} from '@sdkwork/settings-backend-sdk';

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
  const message = reason instanceof Error ? reason.message : '';
  if (message.includes('requires Access-Token before request dispatch')
    || sdkCode === 'UNAUTHORIZED' || sdkCode === 'TOKEN_EXPIRED' || sdkCode === 'TOKEN_INVALID' || httpStatus === 401) {
    return new EnterpriseAdminSettingsServiceError('AUTH_REQUIRED', 'The session has no valid access token. Sign in again and retry.', reason);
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
    if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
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
