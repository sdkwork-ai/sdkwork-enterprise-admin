import {
  consoleNavigation,
  createConsoleAuthorizationProjection,
  normalizeConsoleMenuVisibilityPolicy,
  permissionMatches,
  resolveConsoleNavigationVisibility,
  type ConsoleMenuVisibilityPolicy,
  type ConsolePageId,
} from '@sdkwork/enterprise-admin-pc-core';
import type { RoleErrorContext } from '../iamErrors.ts';
import type { IamPermission, IamRoleMenuPolicyEntry } from '../services/enterpriseAdminIamService.ts';
import type { RoleNotice } from '../i18n.ts';

export type RolePanelError =
  | { readonly kind: 'service'; readonly reason: unknown; readonly context: RoleErrorContext }
  | { readonly kind: 'message'; readonly notice: RoleNotice };

export const ROLE_WORKSPACE_TABS = ['permissions', 'resources', 'members'] as const;

export type RoleWorkspaceTab = typeof ROLE_WORKSPACE_TABS[number];

export const DEFAULT_ROLE_WORKSPACE_TAB: RoleWorkspaceTab = ROLE_WORKSPACE_TABS[0];

export interface RolePermissionChanges {
  readonly additions: readonly IamPermission[];
  readonly removals: readonly IamPermission[];
}

export interface RoleActionPermissions {
  readonly canCreateRole: boolean;
  readonly canUpdateRole: boolean;
  readonly canDeleteRole: boolean;
  readonly canCreateBinding: boolean;
  readonly canDeleteBinding: boolean;
  readonly canGrantPermission: boolean;
  readonly canRevokePermission: boolean;
  readonly canReadMenuPolicy: boolean;
  readonly canWriteMenuPolicy: boolean;
}

export function resolveRoleActionPermissions(permissionScopes: readonly string[]): RoleActionPermissions {
  const can = (required: string): boolean => permissionScopes.some((scope) => permissionMatches(scope, required));
  return {
    canCreateRole: can('iam.roles.create'),
    canUpdateRole: can('iam.roles.update'),
    canDeleteRole: can('iam.roles.delete'),
    canCreateBinding: can('iam.role_bindings.create'),
    canDeleteBinding: can('iam.role_bindings.delete'),
    canGrantPermission: can('iam.role_permissions.create'),
    canRevokePermission: can('iam.role_permissions.delete'),
    canReadMenuPolicy: can('iam.role_menu_policies.read'),
    canWriteMenuPolicy: can('iam.role_menu_policies.update'),
  };
}

export function nextRoleWorkspaceTab(activeTab: RoleWorkspaceTab, key: string): RoleWorkspaceTab | null {
  if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(key)) return null;
  const current = ROLE_WORKSPACE_TABS.indexOf(activeTab);
  const target = key === 'Home' ? 0 : key === 'End' ? ROLE_WORKSPACE_TABS.length - 1
    : (current + (key === 'ArrowRight' ? 1 : -1) + ROLE_WORKSPACE_TABS.length) % ROLE_WORKSPACE_TABS.length;
  return ROLE_WORKSPACE_TABS[target] ?? null;
}

export function isWildcardPermission(permission: IamPermission): boolean {
  return permission.code.includes('*');
}

const RESOURCE_ACRONYMS: Readonly<Record<string, string>> = {
  ai: 'AI',
  api: 'API',
  iam: 'IAM',
  mcp: 'MCP',
  oauth: 'OAuth',
  oidc: 'OIDC',
  rbac: 'RBAC',
  sso: 'SSO',
  url: 'URL',
};

/**
 * Turns a technical permission resource identifier into a readable label
 * while the original identifier stays visible as the contract reference.
 */
export function formatRoleResourceName(resource: string): string {
  const parts = resource.trim().split(/[._-]+/).filter((part) => part.length > 0);
  return parts
    .map((part) => {
      const lower = part.toLowerCase();
      return RESOURCE_ACRONYMS[lower] ?? `${lower.charAt(0).toUpperCase()}${lower.slice(1)}`;
    })
    .join(' ');
}

export interface RoleNavigationLabels {
  readonly pages?: Readonly<Partial<Record<ConsolePageId, string>>>;
  readonly groups?: Readonly<Partial<Record<string, string>>>;
}

export interface RoleMenuAccessGroupSummary {
  readonly groupId: string;
  readonly allowedPageIds: readonly ConsolePageId[];
  readonly lockedCount: number;
  readonly total: number;
}

export interface RoleMenuAccessSummary {
  readonly total: number;
  readonly allowed: number;
  readonly locked: number;
  readonly groups: readonly RoleMenuAccessGroupSummary[];
}

/**
 * Derives the console menu access a member with exactly these permission
 * codes would see, using the same default locked-visible policy as the
 * shell. Pure: the preview recomputes from the role's granted codes.
 */
export function summarizeRoleMenuAccess(
  permissionCodes: readonly string[],
  policy?: ConsoleMenuVisibilityPolicy,
): RoleMenuAccessSummary {
  const projection = createConsoleAuthorizationProjection('role-menu-preview', permissionCodes);
  const groups = resolveConsoleNavigationVisibility(
    consoleNavigation,
    projection,
    ...(policy === undefined ? [] : [policy] as const),
  ).map(({ group, entries }) => ({
    groupId: group.id,
    allowedPageIds: entries.filter(({ access }) => access === 'allowed').map(({ entry }) => entry.id),
    lockedCount: entries.filter(({ access }) => access === 'locked').length,
    total: entries.length,
  }));
  const allowed = groups.reduce((sum, group) => sum + group.allowedPageIds.length, 0);
  const total = groups.reduce((sum, group) => sum + group.total, 0);
  return { total, allowed, locked: total - allowed, groups };
}

/** Converts stored IAM role menu-policy entries into the console policy shape. */
export function roleMenuEntriesToPolicy(entries: readonly IamRoleMenuPolicyEntry[]): ConsoleMenuVisibilityPolicy {
  const pages: Partial<Record<ConsolePageId, 'locked' | 'hidden'>> = {};
  const groups: Partial<Record<string, 'locked' | 'hidden'>> = {};
  let defaultVisibility: 'locked' | 'hidden' = 'locked';
  for (const entry of entries) {
    if (entry.targetKind === 'default') defaultVisibility = entry.visibility;
    else if (entry.targetKind === 'group') groups[entry.targetId] = entry.visibility;
    else pages[entry.targetId as ConsolePageId] = entry.visibility;
  }
  return normalizeConsoleMenuVisibilityPolicy({ defaultVisibility, pages, groups });
}

/** Converts an editor draft policy into replace-all IAM entries. */
export function roleMenuPolicyToEntries(policy: ConsoleMenuVisibilityPolicy): IamRoleMenuPolicyEntry[] {
  const entries: IamRoleMenuPolicyEntry[] = [
    { targetKind: 'default', targetId: '*', visibility: policy.defaultVisibility },
  ];
  for (const [groupId, visibility] of Object.entries(policy.groups ?? {})) {
    if (visibility !== undefined) entries.push({ targetKind: 'group', targetId: groupId, visibility });
  }
  for (const [pageId, visibility] of Object.entries(policy.pages ?? {})) {
    if (visibility !== undefined) entries.push({ targetKind: 'page', targetId: pageId, visibility });
  }
  return entries;
}

export function rolePermissionChanges(
  permissions: readonly IamPermission[],
  assignedIds: ReadonlySet<string>,
  selectedIds: ReadonlySet<string>,
): RolePermissionChanges {
  return {
    additions: permissions.filter((permission) => selectedIds.has(permission.id) && !assignedIds.has(permission.id)),
    removals: permissions.filter((permission) => !selectedIds.has(permission.id) && assignedIds.has(permission.id)),
  };
}
