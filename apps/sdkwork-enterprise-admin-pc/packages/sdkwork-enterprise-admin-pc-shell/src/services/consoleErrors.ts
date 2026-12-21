import type { ShellCommonUiMessageKey } from '../i18n/zh-CN/enterprise/shell/common-ui.js';

export type ConsoleErrorFallback = Extract<ShellCommonUiMessageKey,
  | 'loadError'
  | 'deleteError'
  | 'saveError'
  | 'settingsLoadError'
  | 'settingsSaveError'
  | 'operationFailed'
>;

const errorKeys: Readonly<Record<string, ShellCommonUiMessageKey>> = {
  AUTH_REQUIRED: 'authRequired',
  UNAUTHORIZED: 'authRequired',
  TOKEN_EXPIRED: 'authRequired',
  TOKEN_INVALID: 'authRequired',
  PERMISSION_DENIED: 'permissionDenied',
  FORBIDDEN: 'permissionDenied',
  NOT_FOUND: 'recordNotFound',
  VALIDATION_FAILED: 'validationFailed',
  VALIDATION_ERROR: 'validationFailed',
  ENTERPRISE_ADMIN_IAM_VALIDATION_ERROR: 'validationFailed',
  ENTERPRISE_ADMIN_SETTINGS_VALIDATION_ERROR: 'validationFailed',
  CONFLICT: 'conflict',
  NETWORK_FAILED: 'networkFailed',
  NETWORK_ERROR: 'networkFailed',
  TIMEOUT: 'timeout',
  SERVER_FAILED: 'serverFailed',
  ORGANIZATION_LOGIN_REQUIRED: 'organizationLoginRequired',
};

export function consoleErrorKey(reason: unknown, fallback: ConsoleErrorFallback): ShellCommonUiMessageKey {
  if (typeof reason !== 'object' || reason === null || !('code' in reason)) return fallback;
  const code = reason.code;
  return typeof code === 'string' ? errorKeys[code] ?? fallback : fallback;
}
