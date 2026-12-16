import type { PaymentConfigMessages } from '../i18n/index.ts';
import {
  EnterpriseAdminPaymentConfigServiceError,
  EnterpriseAdminPaymentConfigValidationError,
} from '../services/enterpriseAdminPaymentConfigService.ts';

/** Fill `{name}`-style placeholders with the values a message declares. */
export function formatPaymentConfigMessage(
  template: string,
  values: Readonly<Record<string, string | number>>,
): string {
  return Object.entries(values).reduce(
    (text, [key, value]) => text.replaceAll(`{${key}}`, String(value)),
    template,
  );
}

/** Maps a typed service/validation failure onto localized copy. */
export function paymentConfigErrorMessage(
  reason: unknown,
  messages: PaymentConfigMessages,
): string {
  if (reason instanceof EnterpriseAdminPaymentConfigValidationError) return messages.validationFailed;
  if (reason instanceof EnterpriseAdminPaymentConfigServiceError) {
    const byCode: Readonly<Record<EnterpriseAdminPaymentConfigServiceError['code'], string>> = {
      AUTH_REQUIRED: messages.authRequired,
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
