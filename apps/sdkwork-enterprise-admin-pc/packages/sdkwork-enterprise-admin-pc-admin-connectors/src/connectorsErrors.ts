import {
  EnterpriseAdminConnectorsServiceError,
  EnterpriseAdminConnectorsValidationError,
} from './services/enterpriseAdminConnectorsService.ts';
import type { ConnectorsMessages } from './i18n.ts';

/** Maps typed connectors failures to localized copy; raw transport messages never reach the UI. */
export function connectorsErrorMessage(reason: unknown, messages: ConnectorsMessages): string {
  if (reason instanceof EnterpriseAdminConnectorsValidationError) return messages.validationFailed;
  if (reason instanceof EnterpriseAdminConnectorsServiceError) {
    if (reason.code === 'AUTH_REQUIRED') return messages.authRequired;
    if (reason.code === 'ORGANIZATION_LOGIN_REQUIRED') return messages.organizationLoginRequired;
    if (reason.code === 'PERMISSION_DENIED') return messages.permissionDenied;
    if (reason.code === 'NOT_FOUND') return messages.notFound;
    if (reason.code === 'VALIDATION_FAILED') return messages.validationFailed;
    if (reason.code === 'CONFLICT') return messages.conflict;
    if (reason.code === 'NETWORK_FAILED') return messages.networkFailed;
    if (reason.code === 'TIMEOUT') return messages.timeout;
    if (reason.code === 'SERVER_FAILED') return messages.serverFailed;
  }
  return messages.operationFailed;
}
