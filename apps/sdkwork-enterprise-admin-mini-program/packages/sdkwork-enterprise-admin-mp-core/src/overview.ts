import type { MpRuntimeConfig } from "./config";
import type { MpAppContext } from "./session";

export interface MpOverviewModel {
  readonly authenticated: boolean;
  readonly tenantId: string;
  readonly organizationId: string;
  readonly userId: string;
  readonly sessionId: string;
  readonly profileId: string;
  readonly environment: string;
}

function text(value: string | undefined): string {
  const normalized = value?.trim();
  return normalized === undefined ? "" : normalized;
}

/**
 * Projects the canonical mini-program IAM session context into the overview
 * model. Missing session facts stay empty; nothing is fabricated.
 */
export function createMpOverviewModel(
  config: MpRuntimeConfig,
  context: MpAppContext | undefined,
): MpOverviewModel {
  return {
    authenticated: context !== undefined,
    tenantId: text(context?.tenantId),
    organizationId: text(context?.organizationId),
    userId: text(context?.userId),
    sessionId: text(context?.sessionId),
    profileId: text(config.profileId),
    environment: text(config.environment),
  };
}
