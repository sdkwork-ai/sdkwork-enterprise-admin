import type { UsageMessages } from './i18n/manifest.ts';
import {
  EnterpriseAdminUsageServiceError,
  EnterpriseAdminUsageValidationError,
  type EnterpriseAdminUsageServiceErrorCode,
} from './services/enterpriseAdminUsageService.ts';

/**
 * Maps a typed usage service failure to localized copy. Raw backend messages are never shown: the
 * service error code selects the locale catalog entry.
 */
export function usageErrorMessage(reason: unknown, messages: UsageMessages): string {
  if (reason instanceof EnterpriseAdminUsageValidationError) return messages.validationFailed;
  if (reason instanceof EnterpriseAdminUsageServiceError) {
    const catalog: Readonly<Record<EnterpriseAdminUsageServiceErrorCode, string>> = {
      AUTH_REQUIRED: messages.authRequired,
      PERMISSION_DENIED: messages.permissionDenied,
      NOT_FOUND: messages.notFound,
      VALIDATION_FAILED: messages.validationFailed,
      CONFLICT: messages.conflict,
      NETWORK_FAILED: messages.networkFailed,
      TIMEOUT: messages.timeout,
      SERVER_FAILED: messages.serverFailed,
    };
    return catalog[reason.code];
  }
  return messages.operationFailed;
}
