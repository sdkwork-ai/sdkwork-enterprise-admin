import {
  createEnterpriseAdminOverviewService,
  type EnterpriseAdminOverviewApis,
  type EnterpriseAdminOverviewService,
} from '@sdkwork/enterprise-admin-pc-admin-overview';
import type { EnterpriseAdminAuthClients } from '../enterpriseAdminAuth.js';

type IamClient = NonNullable<EnterpriseAdminAuthClients['iamBackendClient']>;
type AgentsClient = NonNullable<EnterpriseAdminAuthClients['agentsBackendClient']>;

export interface LazyOverviewInputs {
  readonly iamClient: IamClient | null;
  readonly agentsClient: AgentsClient | null;
  readonly organizationId: string;
  readonly tenantId: string | null;
  readonly optionalPorts: Pick<
    EnterpriseAdminOverviewApis,
    'usage' | 'requests' | 'skills' | 'plugins' | 'connectors' | 'models' | 'commerce'
  >;
}

export function createLazyOverviewService(inputs: LazyOverviewInputs): EnterpriseAdminOverviewService | null {
  const { iamClient, agentsClient, organizationId, tenantId } = inputs;
  if (iamClient === null || agentsClient === null) return null;
  return createEnterpriseAdminOverviewService({
    organization: iamClient.iam.organizations,
    members: iamClient.iam.organizationMemberships.roster,
    seats: iamClient.iam.enterpriseSeats,
    grants: iamClient.iam.enterpriseGrants,
    publisherOrders: iamClient.iam.publisherEnterpriseOrders,
    agents: agentsClient.ai.agents,
    auditEvents: iamClient.iam.auditEvents,
    ...inputs.optionalPorts,
  }, { organizationId, tenantId, auditEventLimit: 8 });
}
