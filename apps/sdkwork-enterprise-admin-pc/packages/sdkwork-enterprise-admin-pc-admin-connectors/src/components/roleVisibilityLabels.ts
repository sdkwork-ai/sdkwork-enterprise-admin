import { createRoleVisibilityLabels, type RoleVisibilityLabels } from '@sdkwork/enterprise-admin-pc-ui';
import type { ConnectorsMessages } from '../i18n.ts';

/**
 * Maps the connectors catalog copy onto the shared picker's label
 * contract. The picker implementation lives in
 * `@sdkwork/enterprise-admin-pc-ui`; only this host copy mapping stays
 * package-local.
 */
export function connectorsRoleVisibilityLabels(messages: ConnectorsMessages): RoleVisibilityLabels {
  return createRoleVisibilityLabels(messages.locale, {
    groupLabel: messages.allowedRoles,
    allRoles: messages.roleVisibilityAll,
    allRolesHint: messages.roleVisibilityAllHint,
    restrictedRoles: messages.roleVisibilityRestricted,
    restrictedRolesHint: messages.roleVisibilityRestrictedHint,
    rolesLoading: messages.roleVisibilityRolesLoading,
    rolesLoadFailed: messages.roleVisibilityRolesLoadFailed,
    rolesUnavailable: messages.roleVisibilityRolesUnavailable,
  });
}
