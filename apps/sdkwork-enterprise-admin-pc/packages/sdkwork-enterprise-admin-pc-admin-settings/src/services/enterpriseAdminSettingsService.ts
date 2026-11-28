import type {
  EnterpriseAdminPreferenceValues,
  EnterpriseAdminPreferences,
  EnterpriseAdminPreferencesUpdate,
} from '@sdkwork/enterprise-admin-backend-sdk';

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
    return new EnterpriseAdminSettingsServiceError('AUTH_REQUIRED', '当前会话缺少有效访问令牌，请重新登录后重试。', reason);
  }
  if (sdkCode === 'FORBIDDEN' || httpStatus === 403) {
    return new EnterpriseAdminSettingsServiceError('PERMISSION_DENIED', '当前账号没有管理企业设置的权限。', reason);
  }
  if (sdkCode === 'NOT_FOUND' || httpStatus === 404) {
    return new EnterpriseAdminSettingsServiceError('NOT_FOUND', '企业设置不存在或已被移除。', reason);
  }
  if (sdkCode === 'VALIDATION_ERROR' || httpStatus === 400) {
    return new EnterpriseAdminSettingsServiceError('VALIDATION_FAILED', '企业设置内容无效，请检查后重试。', reason);
  }
  if (sdkCode === 'CONFLICT' || httpStatus === 409) {
    return new EnterpriseAdminSettingsServiceError('CONFLICT', '企业设置已被其他管理员更新，请刷新后重试。', reason);
  }
  if (sdkCode === 'NETWORK_ERROR') {
    return new EnterpriseAdminSettingsServiceError('NETWORK_FAILED', '无法连接企业设置服务，请检查网络后重试。', reason);
  }
  if (sdkCode === 'TIMEOUT') {
    return new EnterpriseAdminSettingsServiceError('TIMEOUT', '企业设置服务响应超时，请稍后重试。', reason);
  }
  return new EnterpriseAdminSettingsServiceError('SERVER_FAILED', '企业设置服务暂时不可用，请稍后重试。', reason);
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
  let version: number | undefined;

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
          ? '代理密码必须通过部署密钥管理，不能通过企业控制台保存。'
          : `不支持的企业设置项：${key}`,
      );
    }
    if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
      safeValues[key as keyof EnterpriseAdminPreferenceValues] = value;
      continue;
    }
    if (!Array.isArray(value) || !value.every((entry) => typeof entry === 'string')) {
      throw new EnterpriseAdminSettingsValidationError(`企业设置项 ${key} 的值格式无效。`);
    }
    safeValues[key as keyof EnterpriseAdminPreferenceValues] = [...value];
  }
  return safeValues;
}
