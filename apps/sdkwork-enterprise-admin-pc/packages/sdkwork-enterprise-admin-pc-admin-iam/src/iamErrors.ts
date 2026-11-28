import { EnterpriseAdminIamServiceError } from './services/enterpriseAdminIamService.ts';
import type { RolesMessages, SeatsMessages } from './i18n.ts';

export function rolesErrorMessage(reason: unknown, messages: RolesMessages): string {
  if (reason instanceof EnterpriseAdminIamServiceError) {
    if (reason.code === 'PERMISSION_DENIED') return messages.permissionDenied;
    if (reason.code === 'CONFLICT') return messages.bindingConflict;
    if (reason.code === 'AUTH_REQUIRED') return messages.authRequired;
    if (reason.code === 'VALIDATION_FAILED') return messages.validationFailed;
    if (reason.code === 'NOT_FOUND') return messages.notFound;
    if (reason.code === 'NETWORK_FAILED') return messages.networkFailed;
    if (reason.code === 'TIMEOUT') return messages.timeout;
    if (reason.code === 'SERVER_FAILED') return messages.serverFailed;
  }
  return messages.operationFailed;
}

export function seatsErrorMessage(reason: unknown, messages: SeatsMessages): string {
  if (reason instanceof EnterpriseAdminIamServiceError) {
    if (reason.code === 'PERMISSION_DENIED') return messages.permissionDenied;
    if (reason.code === 'CONFLICT') return messages.conflict;
    if (reason.code === 'NOT_FOUND') return messages.notFound;
    if (reason.code === 'VALIDATION_FAILED') return messages.validationFailed;
    if (reason.code === 'AUTH_REQUIRED') return messages.authRequired;
    if (reason.code === 'NETWORK_FAILED') return messages.networkFailed;
    if (reason.code === 'TIMEOUT') return messages.timeout;
    if (reason.code === 'SERVER_FAILED') return messages.serverFailed;
  }
  return messages.operationFailed;
}
