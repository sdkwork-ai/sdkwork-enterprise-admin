import type { OrganizationDepartment } from '@sdkwork/enterprise-admin-pc-core';
import type { IamEnterpriseSeatPolicy, IamSeatAllocationType } from './services/enterpriseAdminIamService.ts';

export function validatePolicySelection(
  departmentId: string,
  allocationType: IamSeatAllocationType,
  editingPolicyId: string | undefined,
  policies: readonly IamEnterpriseSeatPolicy[],
  departments: readonly OrganizationDepartment[],
  conflictMessage: (departmentName: string) => string,
): string {
  if (departmentId.length === 0) return '';
  const byId = new Map(departments.map((department) => [department.id, department]));
  for (const existing of policies) {
    if (existing.id === editingPolicyId) continue;
    if (existing.departmentId === departmentId) return conflictMessage(existing.departmentName);
    if (isAncestor(existing.departmentId, departmentId, byId)) return conflictMessage(existing.departmentName);
    if (existing.allocationType === allocationType && isAncestor(departmentId, existing.departmentId, byId)) return conflictMessage(existing.departmentName);
  }
  return '';
}

export function isAncestorDepartment(ancestorId: string, descendantId: string, departments: readonly OrganizationDepartment[]): boolean {
  return isAncestor(ancestorId, descendantId, new Map(departments.map((department) => [department.id, department])));
}

function isAncestor(ancestorId: string, descendantId: string, byId: ReadonlyMap<string, OrganizationDepartment>): boolean {
  let current = byId.get(descendantId)?.parentId ?? null;
  const visited = new Set<string>();
  while (current !== null && !visited.has(current)) {
    if (current === ancestorId) return true;
    visited.add(current);
    current = byId.get(current)?.parentId ?? null;
  }
  return false;
}
