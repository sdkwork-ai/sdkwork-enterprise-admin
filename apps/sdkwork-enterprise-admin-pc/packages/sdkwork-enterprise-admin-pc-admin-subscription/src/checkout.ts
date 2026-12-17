import type { SdkworkAppClient as OrderAppClient } from '@sdkwork/order-app-sdk';
import {
  configureSdkworkOrderSessionTokenProvider,
  createSdkworkMembershipCheckoutService,
  createSdkworkOrderAppService,
  type SdkworkOrderSessionTokenProvider,
} from '@sdkwork/order-service';
import type { TeamCheckoutGateway } from './services/teamSubscriptionService.ts';

/**
 * Builds the order-owned membership checkout against the console's order app
 * SDK client. The generated client already carries the session tokens; the
 * order service additionally checks that a session exists before dispatch.
 */
export function createEnterpriseAdminTeamCheckout(
  orderClient: OrderAppClient,
  readSessionTokens: SdkworkOrderSessionTokenProvider,
): TeamCheckoutGateway {
  configureSdkworkOrderSessionTokenProvider(readSessionTokens);
  return createSdkworkMembershipCheckoutService({
    appService: createSdkworkOrderAppService({ appClient: orderClient }),
  });
}
