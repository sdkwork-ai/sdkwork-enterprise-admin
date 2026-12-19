import { permissionMatches } from '@sdkwork/enterprise-admin-pc-core';

/**
 * Seat-management capabilities resolved from the verified IAM session
 * projection. These are presentation and request guards only: membership
 * re-authorizes every operation from the authenticated principal and its own
 * management scope, so a client can never grant itself a seat operation.
 */
export interface TeamSeatCapabilities {
  readonly read: boolean;
  readonly manage: boolean;
  readonly export: boolean;
  /** Generic membership read, used only to enrich a full-scope summary. */
  readonly subscriptionRead: boolean;
}

export const NO_TEAM_SEAT_CAPABILITIES: Readonly<TeamSeatCapabilities> = Object.freeze({
  read: false,
  manage: false,
  export: false,
  subscriptionRead: false,
});

export function resolveTeamSeatCapabilities(permissionScopes: readonly string[]): TeamSeatCapabilities {
  const grants = (required: string): boolean =>
    permissionScopes.some((granted) => permissionMatches(granted, required));
  return {
    read: grants('commerce.memberships.seats.read'),
    manage: grants('commerce.memberships.seats.manage'),
    export: grants('commerce.memberships.seats.export'),
    subscriptionRead: grants('commerce.memberships.read'),
  };
}

export function hasAnyTeamSeatCapability(capabilities: TeamSeatCapabilities): boolean {
  // Manage modifies seats but every membership read is authorized by the
  // separate read permission. A manage-only session is therefore not admitted
  // to the page: it would only render an honest read-required dead end. Read
  // (directory/policy) and export (server CSV panel) are the page-entry grants.
  return capabilities.read || capabilities.export;
}
