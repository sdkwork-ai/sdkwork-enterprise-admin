import {
  createEnterpriseAdminSkillsService,
  type EnterpriseAdminSkillsService,
} from '@sdkwork/enterprise-admin-pc-admin-skills';
import type { EnterpriseAdminAuthClients } from '../enterpriseAdminAuth.js';

type SkillsClient = NonNullable<EnterpriseAdminAuthClients['skillsBackendClient']>;

export function createLazySkillsService(
  skillsClient: SkillsClient | null,
  tenantId: string | null,
  organizationId: string,
): EnterpriseAdminSkillsService | null {
  if (skillsClient === null) return null;
  return createEnterpriseAdminSkillsService(
    {
      marketplace: skillsClient.skills.marketplace,
      packages: skillsClient.skills.skillPackages,
      categories: skillsClient.skills.skillCategories,
      capabilities: skillsClient.skills.skillCapabilities,
      featuredShelves: skillsClient.skills.featuredShelves,
      visibilityPolicy: skillsClient.skills.visibilityPolicy,
    },
    { tenantId, organizationId },
  );
}
