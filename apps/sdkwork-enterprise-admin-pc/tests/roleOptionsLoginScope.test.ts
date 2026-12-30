import { describe, expect, it, vi } from 'vitest';
import type { EnterpriseAdminIamService, IamRole } from '@sdkwork/enterprise-admin-pc-admin-iam';
import { createRoleOptionsPort } from '../src/composition/lazy/iamCore.ts';

function role(code: string, organizationId: string, labels: Record<string, string> = {}): IamRole {
  return {
    id: `${organizationId}-${code}`,
    code,
    name: labels['en-US'] ?? code,
    status: 'active',
    organizationId,
    roleClass: null,
    standard: false,
    labels,
    descriptions: {},
  };
}

describe('role visibility options follow the verified login scope', () => {
  it('requests only current-organization roles for an organization session', async () => {
    const listRoles = vi.fn<EnterpriseAdminIamService['listRoles']>(async () => ({
      items: [role('auditor', 'org-1', { 'zh-CN': '审计员', 'en-US': 'Auditor' })],
      total: 1,
      page: 1,
      pageSize: 100,
    }));
    const port = createRoleOptionsPort({ listRoles }, 'org-1');

    const options = await port.listRoleOptions();

    expect(listRoles).toHaveBeenCalledTimes(1);
    expect(listRoles).toHaveBeenCalledWith({
      page: 1,
      pageSize: 100,
      organizationScope: 'current-organization',
    });
    expect(options.map((option) => option.code)).toEqual(['auditor']);
  });

  it('requests only tenant-level system roles for a tenant session', async () => {
    const listRoles = vi.fn<EnterpriseAdminIamService['listRoles']>(async () => ({
      items: [role('platform_auditor', '0')],
      total: 1,
      page: 1,
      pageSize: 100,
    }));
    const port = createRoleOptionsPort({ listRoles }, '0');

    const options = await port.listRoleOptions();

    expect(listRoles).toHaveBeenCalledTimes(1);
    expect(listRoles).toHaveBeenCalledWith({
      page: 1,
      pageSize: 100,
      organizationScope: 'system',
    });
    expect(options.map((option) => option.code)).toEqual(['platform_auditor']);
  });
});
