import type { RoleErrorContext } from '../iamErrors.ts';
import type { IamPermission } from '../services/enterpriseAdminIamService.ts';
import type { RoleNotice } from '../i18n.ts';

export type RolePanelError =
  | { readonly kind: 'service'; readonly reason: unknown; readonly context: RoleErrorContext }
  | { readonly kind: 'message'; readonly notice: RoleNotice };

export const ROLE_WORKSPACE_TABS = ['members', 'resources', 'permissions'] as const;

export type RoleWorkspaceTab = typeof ROLE_WORKSPACE_TABS[number];

export interface RolePermissionChanges {
  readonly additions: readonly IamPermission[];
  readonly removals: readonly IamPermission[];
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
