import type { H5RuntimeConfig } from './config.js';
import type { H5Session, H5SessionRecord } from './session/session.js';

export interface H5OverviewMember {
  readonly displayName: string;
  readonly account: string;
}

export interface H5OverviewModel {
  readonly signedIn: boolean;
  readonly member: H5OverviewMember | null;
  readonly organizationId: string | null;
  readonly tenantId: string | null;
  readonly sessionExpiresAt: string | null;
  readonly profileId: string;
  readonly deploymentProfile: string;
  readonly environment: string;
}

const MEMBER_NAME_KEYS = ['displayName', 'display_name', 'name', 'nickname', 'username'] as const;
const MEMBER_ACCOUNT_KEYS = ['email', 'username', 'account', 'phone'] as const;

function recordText(record: H5SessionRecord, keys: readonly string[]): string | null {
  for (const key of keys) {
    const value = record[key];
    if (typeof value === 'string' && value.trim().length > 0) return value.trim();
  }
  return null;
}

function optionalIdentifier(value: string | undefined): string | null {
  const normalized = value?.trim();
  return normalized === undefined || normalized.length === 0 ? null : normalized;
}

/**
 * Projects the authenticated H5 session into the overview view model.
 * Only facts present in the canonical IAM session are surfaced; nothing is
 * fabricated when the session omits a field.
 */
export function createH5OverviewModel(config: H5RuntimeConfig, session: H5Session | null): H5OverviewModel {
  const base = {
    signedIn: session !== null,
    organizationId: session === null ? null : optionalIdentifier(session.organizationId),
    tenantId: session === null ? null : optionalIdentifier(session.tenantId),
    sessionExpiresAt: session === null ? null : optionalIdentifier(session.expiresAt),
    profileId: config.profileId,
    deploymentProfile: config.deploymentProfile,
    environment: config.environment,
  } as const;
  if (session === null) return { ...base, member: null };
  const user = session.user;
  if (user === undefined) return { ...base, member: null };
  const displayName = recordText(user, MEMBER_NAME_KEYS);
  const account = recordText(user, MEMBER_ACCOUNT_KEYS);
  return {
    ...base,
    member: displayName === null && account === null
      ? null
      : { displayName: displayName ?? account ?? '', account: account ?? displayName ?? '' },
  };
}
