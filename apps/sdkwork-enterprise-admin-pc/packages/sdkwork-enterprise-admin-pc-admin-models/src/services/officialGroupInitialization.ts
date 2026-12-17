/**
 * Official account-group initialization is owned by the sdkwork-cloudrouter
 * Rust backend. The console only receives the backend plan through the
 * generated `upstreamAccountGroups.initializeOfficial` operation; this module
 * keeps the former public type names as aliases and contains no planning or
 * persistence logic.
 */
export type {
  EnterpriseAdminOfficialGroupInitialization as OfficialGroupInitializationPlan,
  EnterpriseAdminOfficialGroupPlanItem as OfficialGroupPlanItem,
} from './enterpriseAdminModelGroupsService.ts';
