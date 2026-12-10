import type { SdkworkAuthController } from '@sdkwork/auth-pc-react';

export type OrganizationReader = (organizationId: string) => Promise<unknown>;

/**
 * Resolve the signed-in organization for the console account projection.
 *
 * The account header only needs a display name, and app-api exposes the
 * current user's organizations through the canonical auth controller
 * (`listCurrentUserOrganizations`, backed by `iam.organizations.list`). The
 * backend-only `iam.organizations.retrieve` is not available on this host's
 * auth runtime (it carries no backend IAM client), so it must not gate the
 * console. A missing entry falls back to the session organization id, which is
 * exactly what `EnterpriseAdminAccountOrganization` allows.
 */
export function createEnterpriseAdminOrganizationReader(
  controller: Pick<SdkworkAuthController, 'service'> | null,
): OrganizationReader {
  return async (organizationId: string): Promise<unknown> => {
    if (controller === null) {
      return { id: organizationId };
    }
    const organizations = await controller.service.listCurrentUserOrganizations();
    return organizations.find((organization) => organization.organizationId === organizationId)
      ?? { id: organizationId };
  };
}
