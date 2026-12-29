import {
  createEnterpriseAdminSubscriptionCommerce,
  type EnterpriseAdminSubscriptionCommerce,
} from '@sdkwork/enterprise-admin-pc-admin-subscription/checkout';
import {
  createEnterpriseAdminTeamSubscriptionPort,
  createEnterpriseAdminTeamSubscriptionService,
  resolveTeamSeatCapabilities,
  type EnterpriseAdminTeamSubscriptionService,
  type TeamSeatCapabilities,
} from '@sdkwork/enterprise-admin-pc-admin-subscription';
import type { SdkworkTeamSubscriptionPort } from '@sdkwork/membership-pc-subscription/team';
import { sessionTokenManager } from '@sdkwork/enterprise-admin-pc-core/session';
import type { EnterpriseAdminAuthClients } from '../enterpriseAdminAuth.js';
import { isOrganizationSession } from './organizationScope.js';

type MembershipAppClient = NonNullable<EnterpriseAdminAuthClients['membershipAppClient']>;
type OrderAppClient = NonNullable<EnterpriseAdminAuthClients['orderAppClient']>;
type IamClient = NonNullable<EnterpriseAdminAuthClients['iamBackendClient']>;

export interface LazySubscriptionBundle {
  readonly teamSeatCapabilities: TeamSeatCapabilities;
  readonly teamSubscriptionService: EnterpriseAdminTeamSubscriptionService | null;
  readonly teamSubscriptionPort: SdkworkTeamSubscriptionPort | null;
  readonly teamSubscriptionCommerce: EnterpriseAdminSubscriptionCommerce | null;
  readonly readTeamSubscriptionPointsBalance: (() => Promise<number | null>) | null;
}

export function createLazySubscriptionBundle(input: {
  readonly membershipAppClient: MembershipAppClient | null;
  readonly orderAppClient: OrderAppClient | null;
  readonly iamClient: IamClient | null;
  readonly organizationId: string;
  readonly organizationName: string | undefined;
  readonly permissionScopes: readonly string[];
}): LazySubscriptionBundle {
  const {
    membershipAppClient,
    orderAppClient,
    iamClient,
    organizationId,
    organizationName,
    permissionScopes,
  } = input;
  const organizationSession = isOrganizationSession(organizationId);
  const teamSeatCapabilities = resolveTeamSeatCapabilities(permissionScopes);
  const teamSubscriptionCommerce = orderAppClient === null
    ? null
    : createEnterpriseAdminSubscriptionCommerce(
      orderAppClient,
      () => sessionTokenManager.getTokens(),
    );
  const readTeamSubscriptionPointsBalance: (() => Promise<number | null>) | null = membershipAppClient === null
    ? null
    : async () => {
      try {
        const balance = await membershipAppClient.memberships.points.balance.retrieve();
        const value = Number(balance?.availablePoints ?? balance?.points);
        return Number.isFinite(value) ? value : null;
      } catch {
        return null;
      }
    };
  const teamSubscriptionService = membershipAppClient === null || teamSubscriptionCommerce === null
    ? null
    : createEnterpriseAdminTeamSubscriptionService({
        memberships: membershipAppClient.memberships,
        checkout: teamSubscriptionCommerce.checkout,
      });
  const teamSubscriptionPort = teamSubscriptionService === null
    || membershipAppClient === null
    || iamClient === null
    || !organizationSession
    ? null
    : createEnterpriseAdminTeamSubscriptionPort({
        service: teamSubscriptionService,
        teamSubscription: membershipAppClient.memberships.teamSubscription,
        organizationId,
        organizationName: organizationName ?? organizationId,
        roster: iamClient.iam.organizationMemberships.roster,
        seatCapabilities: teamSeatCapabilities,
      });
  return {
    teamSeatCapabilities,
    teamSubscriptionService,
    teamSubscriptionPort,
    teamSubscriptionCommerce,
    readTeamSubscriptionPointsBalance,
  };
}
