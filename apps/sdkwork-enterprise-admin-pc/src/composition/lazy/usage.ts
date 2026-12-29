import {
  createEnterpriseAdminUsageService,
  type EnterpriseAdminUsageService,
} from '@sdkwork/enterprise-admin-pc-admin-usage';
import type { EnterpriseAdminAuthClients } from '../enterpriseAdminAuth.js';

type AgentsClient = NonNullable<EnterpriseAdminAuthClients['agentsBackendClient']>;
type IamClient = EnterpriseAdminAuthClients['iamBackendClient'];

/**
 * Adapts the generated agents backend usage namespace to the console usage port.
 * The generated query parameter for the window start is `from_` (OpenAPI `from`),
 * which would otherwise be silently dropped.
 */
export function createLazyUsageService(
  agentsClient: AgentsClient | null,
  iamClient: IamClient,
  organizationId: string,
): EnterpriseAdminUsageService | null {
  if (agentsClient === null) return null;
  const filters = (query: {
    readonly from?: string;
    readonly to?: string;
    readonly agentId?: string;
    readonly modelId?: string;
    readonly userId?: string;
    readonly departmentId?: string;
    readonly applicationId?: string;
    readonly groupBy?: 'user' | 'department' | 'application';
  }) => ({
    ...(query.agentId === undefined ? {} : { agentId: query.agentId }),
    ...(query.modelId === undefined ? {} : { modelId: query.modelId }),
    ...(query.userId === undefined ? {} : { userId: query.userId }),
    ...(query.departmentId === undefined ? {} : { departmentId: query.departmentId }),
    ...(query.applicationId === undefined ? {} : { applicationId: query.applicationId }),
    ...(query.from === undefined ? {} : { from_: query.from }),
    ...(query.to === undefined ? {} : { to: query.to }),
    ...(query.groupBy === undefined ? {} : { groupBy: query.groupBy }),
  });
  return createEnterpriseAdminUsageService({
    usage: {
      summary: (query) => agentsClient.ai.agents.usage.summary.retrieve(filters(query)),
      records: (query) => agentsClient.ai.agents.usage.records.list({
        ...filters(query),
        ...(query.cursor === undefined ? {} : { cursor: query.cursor }),
        ...(query.pageSize === undefined ? {} : { pageSize: query.pageSize }),
      }),
      exports: (query) => agentsClient.ai.agents.usage.exports.create(filters(query)),
    },
    ...(iamClient === null ? {} : {
      directory: {
        members: iamClient.iam.organizationMemberships.roster,
        departments: iamClient.iam.departments,
      },
    }),
  }, { organizationId });
}
