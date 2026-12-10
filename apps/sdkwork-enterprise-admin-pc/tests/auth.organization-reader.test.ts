import { describe, expect, it, vi } from 'vitest';
import { createSdkworkAuthController } from '@sdkwork/auth-pc-react';
import { createEnterpriseAdminOrganizationReader } from '../src/composition/authOrganization';

describe('enterprise admin organization reader', () => {
  it('projects the display name of the session organization from the current user organization list', async () => {
    const listCurrentUserOrganizations = vi.fn().mockResolvedValue([
      { organizationId: 'org-2', name: 'Other Org' },
      { organizationId: 'org-1', displayName: 'Analytical Engines Ltd' },
    ]);
    const controller = createSdkworkAuthController({ service: { listCurrentUserOrganizations } });
    const reader = createEnterpriseAdminOrganizationReader(controller);

    await expect(reader('org-1')).resolves.toMatchObject({ displayName: 'Analytical Engines Ltd' });
    expect(listCurrentUserOrganizations).toHaveBeenCalledTimes(1);
  });

  it('falls back to the session organization id when the directory does not list it', async () => {
    const listCurrentUserOrganizations = vi.fn().mockResolvedValue([]);
    const controller = createSdkworkAuthController({ service: { listCurrentUserOrganizations } });
    const reader = createEnterpriseAdminOrganizationReader(controller);

    await expect(reader('org-9')).resolves.toEqual({ id: 'org-9' });
  });

  it('returns only the id when no auth controller is available', async () => {
    const reader = createEnterpriseAdminOrganizationReader(null);

    await expect(reader('org-1')).resolves.toEqual({ id: 'org-1' });
  });
});
