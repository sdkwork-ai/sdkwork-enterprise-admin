import type {
  CreateUpstreamAccountCredentialRequest,
  CreateUpstreamAccountRequest,
  CreateUpstreamAccountGroupRequest,
  CreateUpstreamSupplierRechargeOrderRequest,
  CreateUpstreamSupplierRechargeSubscriptionOrderRequest,
  CreateUpstreamSupplierRequest,
  LlmProtocolConfig,
  OfficialPricingRate,
  RedeemUpstreamSupplierRechargeCouponRequest,
  ReactivateUpstreamAccountCredentialRequest,
  ReplaceUpstreamAccountResourcesRequest,
  SdkworkBackendClient,
  UpdateUpstreamAccountRequest,
  UpdateUpstreamAccountGroupRequest,
  UpdateUpstreamSupplierRequest,
  UpstreamAccountCredential,
  UpstreamAccountGroupModelListEntry,
  UpstreamAccountGroupResourcePrice,
  UpstreamAccountGroupResourcePriceInput,
  UpstreamAccountVerification,
  UpstreamRechargeCouponRedemption,
  UpstreamRechargeOrder,
  UpstreamRechargeSubscriptionOrder,
  UpstreamRechargeSubscriptionPlans,
  UpstreamResourceEntitlement,
  UpstreamResourceEntitlementInput,
  UpstreamSupplierRechargeOverview,
} from '@sdkwork/cloudrouter-backend-sdk';
import type { ConsoleListResult } from '@sdkwork/enterprise-admin-pc-core';

/**
 * Console port over the cloudrouter upstream domain (sdkwork-cloudrouter):
 * suppliers (official / relay), account groups, accounts and the per-group
 * account pool. This package never constructs an SDK client; the
 * composition root injects `Pick` slices of the generated backend client.
 *
 * Optimistic concurrency follows the generated contract: creates carry an
 * `Idempotency-Key`, updates/deletes/member replacements carry `If-Match`
 * with the entity `version` the operator loaded.
 */

export type EnterpriseAdminSupplierType = CreateUpstreamSupplierRequest['supplierType'];
export type EnterpriseAdminSupplierProtocolCode = LlmProtocolConfig['protocolCode'];
export type EnterpriseAdminAccountGroupType = NonNullable<CreateUpstreamAccountGroupRequest['groupType']>;
export type EnterpriseAdminAccountGroupModality = NonNullable<CreateUpstreamAccountGroupRequest['modalities']>[number];
export type EnterpriseAdminAccountGroupRoutingStrategy = NonNullable<CreateUpstreamAccountGroupRequest['routingStrategy']>;
export type EnterpriseAdminAccountGroupFallbackMode = NonNullable<CreateUpstreamAccountGroupRequest['fallbackMode']>;
export type EnterpriseAdminAccountGroupTag = NonNullable<CreateUpstreamAccountGroupRequest['tags']>[number];

export const ENTERPRISE_ADMIN_SUPPLIER_TYPES = ['official', 'relay'] as const satisfies readonly EnterpriseAdminSupplierType[];
/** Upper bound of the supplier-level supported-vendor declaration; mirrors the backend rule. */
export const ENTERPRISE_ADMIN_MAX_SUPPORTED_VENDOR_CODES = 50;
/** Upper bound of batch membership declarations accepted by one account write. */
export const ENTERPRISE_ADMIN_MAX_ACCOUNT_GROUPS = 100;
/**
 * Whether an upstream account organization id scopes the account to one
 * organization (positive id). Organization-scoped accounts serve internal
 * statistics only and never participate in Token Bank billing; only the
 * tenant-global `organization_id = 0` pool can bill.
 */
export function isOrganizationScopedAccountOrganization(organizationId: string | undefined): boolean {
  const trimmed = organizationId?.trim();
  return trimmed !== undefined && trimmed !== '' && trimmed !== '0';
}
/** Upper bound of supported model ids per vendor entry (mirrors the backend rule). */
export const ENTERPRISE_ADMIN_MAX_MEMBER_MODELS = 200;
export const ENTERPRISE_ADMIN_SUPPLIER_PROTOCOLS = [
  'openai_chat_completions',
  'openai_responses',
  'anthropic_messages',
] as const satisfies readonly EnterpriseAdminSupplierProtocolCode[];
export const ENTERPRISE_ADMIN_ACCOUNT_GROUP_TYPES = [
  'mixed', 'llm', 'image', 'video', 'audio', 'music', 'other',
] as const satisfies readonly EnterpriseAdminAccountGroupType[];
export const ENTERPRISE_ADMIN_ACCOUNT_GROUP_MODALITIES = [
  'text', 'audio', 'image', 'video', 'music',
] as const satisfies readonly EnterpriseAdminAccountGroupModality[];
export const ENTERPRISE_ADMIN_ACCOUNT_GROUP_ROUTING_STRATEGIES = [
  'weighted', 'round_robin', 'least_latency', 'least_cost', 'quality_first', 'failover',
] as const satisfies readonly EnterpriseAdminAccountGroupRoutingStrategy[];
export const ENTERPRISE_ADMIN_ACCOUNT_GROUP_FALLBACK_MODES = [
  'none', 'sequential', 'same_supplier', 'cross_supplier',
] as const satisfies readonly EnterpriseAdminAccountGroupFallbackMode[];
export const ENTERPRISE_ADMIN_ACCOUNT_GROUP_TAGS = [
  'stable', 'hot', 'recommended', 'promotion', 'new', 'premium', 'high_value', 'official', 'beta', 'limited',
] as const satisfies readonly EnterpriseAdminAccountGroupTag[];

export type EnterpriseAdminUpstreamStatus = 'active' | 'inactive';

/** Client model-provider download strategy saved for the organization. */
export type EnterpriseAdminModelDownloadStrategy = 'organization_pool' | 'per_upstream';

export const ENTERPRISE_ADMIN_MODEL_DOWNLOAD_STRATEGIES = [
  'organization_pool',
  'per_upstream',
] as const satisfies readonly EnterpriseAdminModelDownloadStrategy[];

/** Reserved provider key that names the organization-level model pool group. */
export const ENTERPRISE_ADMIN_ORGANIZATION_POOL_PROVIDER_KEY = 'organization_pool';
/** Upper bound of model-group display-name overrides accepted by one setting write. */
export const ENTERPRISE_ADMIN_MAX_MODEL_PROVIDER_GROUP_NAMES = 64;
const MAX_PROVIDER_GROUP_KEY_CHARS = 64;
const MAX_PROVIDER_GROUP_NAME_CHARS = 128;
const MAX_PROVIDER_GROUP_LOCALE_CHARS = 35;
const MAX_PROVIDER_GROUP_I18N_LOCALES = 32;

/** Customized display name of one client model group, with optional locale overrides. */
export interface EnterpriseAdminModelProviderGroupName {
  readonly providerKey: string;
  readonly displayName: string;
  readonly displayNameI18n: Readonly<Record<string, string>>;
}

export interface EnterpriseAdminModelProviderSetting {
  readonly downloadStrategy: EnterpriseAdminModelDownloadStrategy;
  readonly groups: readonly EnterpriseAdminModelProviderGroupName[];
}

export interface EnterpriseAdminSupplierProtocol {
  readonly protocolCode: EnterpriseAdminSupplierProtocolCode;
  readonly baseUrl: string;
}

export interface EnterpriseAdminSupplierModelEntry {
  readonly vendorCode: string;
  readonly models: readonly string[];
}

export interface EnterpriseAdminUpstreamSupplier {
  readonly id: string;
  readonly supplierCode: string;
  readonly supplierName: string;
  readonly displayName: string;
  readonly supplierType: EnterpriseAdminSupplierType;
  readonly adapterCode: string;
  readonly defaultBaseUrl: string | null;
  readonly defaultVendorCode: string | null;
  /**
   * Declared vendors this supplier can serve. An official supplier declares
   * exactly its default vendor; a relay supplier declares every vendor it
   * relays for (multi-select). Empty means "not declared" on legacy rows.
   */
  readonly supportedVendorCodes: readonly string[];
  readonly description: string;
  readonly regionCode: string | null;
  readonly websiteUrl: string | null;
  readonly docsUrl: string | null;
  readonly environment: number;
  readonly sortOrder: number;
  readonly status: EnterpriseAdminUpstreamStatus;
  readonly healthStatus: number;
  readonly balanceAmount: string | null;
  readonly balanceCurrency: string | null;
  readonly protocols: readonly EnterpriseAdminSupplierProtocol[];
  readonly modelWhitelist: readonly EnterpriseAdminSupplierModelEntry[];
  readonly modelBlacklist: readonly EnterpriseAdminSupplierModelEntry[];
  readonly version: string;
}

export interface EnterpriseAdminUpstreamAccountGroup {
  readonly id: string;
  readonly groupCode: string;
  readonly groupName: string;
  readonly groupType: EnterpriseAdminAccountGroupType;
  readonly environment: number;
  readonly modalities: readonly EnterpriseAdminAccountGroupModality[];
  readonly supportedVendors: readonly string[];
  readonly supportedModels: readonly EnterpriseAdminSupplierModelEntry[];
  readonly modelWhitelist: readonly EnterpriseAdminSupplierModelEntry[];
  readonly modelBlacklist: readonly EnterpriseAdminSupplierModelEntry[];
  readonly routingStrategy: EnterpriseAdminAccountGroupRoutingStrategy;
  readonly fallbackMode: EnterpriseAdminAccountGroupFallbackMode;
  readonly priority: number;
  /** Server-side count of accounts currently in this group. */
  readonly memberCount: number;
  readonly saleMultiplier: string;
  readonly tags: readonly string[];
  readonly status: EnterpriseAdminUpstreamStatus;
  readonly isDefault: boolean;
  readonly description: string | null;
  readonly version: string;
}

export type EnterpriseAdminAccountCredential = UpstreamAccountCredential;
export type EnterpriseAdminAccountCredentialCommand = CreateUpstreamAccountCredentialRequest;
export type EnterpriseAdminAccountCredentialReactivateCommand = ReactivateUpstreamAccountCredentialRequest;
export type EnterpriseAdminAccountVerification = UpstreamAccountVerification;
export type EnterpriseAdminAccountResource = UpstreamResourceEntitlement;
export type EnterpriseAdminAccountResourceInput = UpstreamResourceEntitlementInput;
export interface EnterpriseAdminResourceCatalogItem {
  readonly resourceCode: string;
  readonly displayName: string;
  readonly resourceType: string;
  readonly vendorCode: string | null;
}
export interface EnterpriseAdminResourceGroupCatalogItem {
  readonly groupCode: string;
  readonly groupName: string;
  readonly groupType: string;
  readonly vendorCodes: readonly string[];
}
export interface EnterpriseAdminResourceCatalog {
  readonly resources: readonly EnterpriseAdminResourceCatalogItem[];
  readonly resourceGroups: readonly EnterpriseAdminResourceGroupCatalogItem[];
}

export interface EnterpriseAdminUpstreamAccount {
  readonly id: string;
  readonly accountCode: string;
  readonly accountName: string;
  readonly supplierCode: string;
  readonly supplierId: string;
  readonly authMethodCode: string;
  readonly accountType: string;
  readonly contractCostMultiplier: string;
  readonly defaultBaseUrl: string | null;
  readonly quotaLimit: string | null;
  readonly quotaUsed: string | null;
  readonly rpmLimit: string | null;
  readonly mockEnabled: boolean;
  /**
   * Whether the account currently owns an active, unexpired credential with a
   * non-empty secret. Older read models without this field keep the historical
   * enabled-account behavior; the backend read model always reports it.
   */
  readonly hasActiveCredential?: boolean;
  /** Whether the most recent account connection test passed. */
  readonly testPassed?: boolean;
  /** Most recent account connection test timestamp (RFC 3339 UTC), null when never tested. */
  readonly lastTestedAt?: string | null;
  /** Whether this account participates in billing / Token Bank deductions (default true). */
  readonly billingEnabled: boolean;
  /** Organization scope that owns this upstream account. */
  readonly organizationId: string;
  readonly timeoutMs: number | null;
  readonly regionCode: string | null;
  readonly status: EnterpriseAdminUpstreamStatus;
  readonly healthStatus: number;
  readonly version: string;
  /** Current group memberships; the account and groups form a many-to-many set. */
  readonly groupIds: readonly string[];
  /**
   * Embedded membership configuration returned with the account list/detail
   * read model. Callers consume this field directly; no per-group member
   * fallback is allowed.
   */
  readonly memberships: readonly EnterpriseAdminAccountMembership[];
}

/** One account-group membership as embedded on the account read model. */
export interface EnterpriseAdminAccountMembership {
  readonly id: string;
  readonly accountGroupId: string;
  readonly enabled: boolean;
  readonly priority: number;
  readonly routingWeight: number;
  readonly status: number;
  readonly supportedModels: readonly EnterpriseAdminSupplierModelEntry[];
}

/** Projects a group-member list row into the embedded membership shape. */
export function accountMembershipFromGroupMember(
  accountGroupId: string,
  member: EnterpriseAdminAccountGroupMember,
): EnterpriseAdminAccountMembership {
  return {
    id: member.id,
    accountGroupId,
    enabled: member.enabled,
    priority: member.priority,
    routingWeight: member.routingWeight,
    status: member.status,
    supportedModels: member.supportedModels,
  };
}

export interface EnterpriseAdminAccountGroupMember {
  readonly id: string;
  readonly accountId: string;
  readonly accountCode: string;
  readonly accountName: string;
  readonly enabled: boolean;
  readonly priority: number;
  readonly routingWeight: number;
  readonly status: number;
  /**
   * Per-membership supported model lists (same shape as the group's
   * `supportedModels`). Empty means the membership is not configured and the
   * group declaration stays the fallback; when configured it overrides the
   * group list for this account in this group.
   */
  readonly supportedModels: readonly EnterpriseAdminSupplierModelEntry[];
}

export interface EnterpriseAdminUpstreamSuppliersPage extends Omit<ConsoleListResult, 'items'> {
  readonly items: readonly EnterpriseAdminUpstreamSupplier[];
}

export interface EnterpriseAdminAccountGroupsPage extends Omit<ConsoleListResult, 'items'> {
  readonly items: readonly EnterpriseAdminUpstreamAccountGroup[];
}

export type EnterpriseAdminOfficialGroupType = 'llm' | 'image' | 'video' | 'audio' | 'music' | 'other';

export interface EnterpriseAdminOfficialGroupPlanItem {
  readonly groupCode: string;
  readonly groupName: string;
  readonly vendorCode: string;
  readonly vendorName: string;
  readonly groupType: EnterpriseAdminOfficialGroupType;
}

export interface EnterpriseAdminOfficialGroupInitialization {
  readonly dryRun: boolean;
  readonly locale: string;
  readonly planned: readonly EnterpriseAdminOfficialGroupPlanItem[];
  readonly skipped: readonly EnterpriseAdminOfficialGroupPlanItem[];
  readonly created: readonly EnterpriseAdminOfficialGroupPlanItem[];
  readonly createdCount: number;
}

export interface EnterpriseAdminUpstreamAccountsPage extends Omit<ConsoleListResult, 'items'> {
  readonly items: readonly EnterpriseAdminUpstreamAccount[];
}

export interface EnterpriseAdminUpstreamListQuery {
  readonly page: number;
  readonly pageSize: number;
  readonly keyword?: string;
  /** Supplier-list only: official or relay. */
  readonly supplierType?: EnterpriseAdminSupplierType;
  /** Supplier-list only: keep suppliers declaring this vendor code. */
  readonly vendorCode?: string;
  readonly signal?: AbortSignal;
}

export interface EnterpriseAdminDefaultAccountInitializationItem {
  readonly vendorCode: string;
  readonly vendorName: string;
  readonly supplierCode: string;
  readonly supplierType: EnterpriseAdminSupplierType;
  readonly accountCode: string;
  readonly accountName: string;
  readonly groupCodes: readonly string[];
  readonly status: 'created' | 'skipped';
}

export interface EnterpriseAdminDefaultAccountInitialization {
  readonly locale: string;
  readonly suppliersTotal: number;
  readonly suppliersCreated: number;
  readonly suppliersUpdated: number;
  readonly suppliersSkipped: number;
  readonly groupsCreated: number;
  readonly groupsSkipped: number;
  readonly accountsCreated: number;
  readonly accountsSkipped: number;
  readonly items: readonly EnterpriseAdminDefaultAccountInitializationItem[];
}

export interface EnterpriseAdminSupplierInitialization {
  readonly total: number;
  readonly created: number;
  readonly updated: number;
  readonly skipped: number;
}

export interface EnterpriseAdminSupplierCommand {
  readonly supplierName?: string;
  readonly supplierType?: EnterpriseAdminSupplierType;
  readonly adapterCode?: string;
  readonly protocols?: readonly EnterpriseAdminSupplierProtocol[];
  readonly supplierCode?: string;
  readonly displayName?: string;
  readonly defaultBaseUrl?: string | null;
  readonly defaultVendorCode?: string | null;
  /**
   * Declared vendors this supplier can serve. For official suppliers the
   * service derives exactly `[defaultVendorCode]` and rejects a mismatching
   * declaration; for relay suppliers the normalized list is sent as given
   * (an explicit empty list clears the declaration).
   */
  readonly supportedVendorCodes?: readonly string[];
  /** Per-vendor model allow-list loaded from the upstream `/v1/models` catalog. */
  readonly modelWhitelist?: readonly EnterpriseAdminSupplierModelEntry[];
  /** Per-vendor model deny-list. */
  readonly modelBlacklist?: readonly EnterpriseAdminSupplierModelEntry[];
  readonly description?: string | null;
  readonly regionCode?: string | null;
  readonly websiteUrl?: string | null;
  readonly docsUrl?: string | null;
  readonly sortOrder?: number;
  readonly status?: EnterpriseAdminUpstreamStatus;
  readonly environment?: number;
}

export interface EnterpriseAdminAccountGroupCommand {
  readonly groupName?: string;
  readonly groupCode?: string;
  readonly groupType?: EnterpriseAdminAccountGroupType;
  readonly environment?: number;
  readonly modalities?: readonly EnterpriseAdminAccountGroupModality[];
  readonly supportedVendors?: readonly string[];
  readonly supportedModels?: readonly EnterpriseAdminSupplierModelEntry[];
  readonly modelWhitelist?: readonly EnterpriseAdminSupplierModelEntry[];
  readonly modelBlacklist?: readonly EnterpriseAdminSupplierModelEntry[];
  readonly routingStrategy?: EnterpriseAdminAccountGroupRoutingStrategy;
  readonly fallbackMode?: EnterpriseAdminAccountGroupFallbackMode;
  readonly priority?: number;
  readonly saleMultiplier?: string;
  readonly tags?: readonly string[];
  readonly description?: string | null;
  readonly status?: EnterpriseAdminUpstreamStatus;
  readonly isDefault?: boolean;
}

export interface EnterpriseAdminAccountGroupMemberCommand {
  readonly accountId: string;
  readonly enabled?: boolean;
  readonly priority?: number;
  readonly routingWeight?: number;
  readonly supportedModels?: readonly EnterpriseAdminSupplierModelEntry[];
}

export interface EnterpriseAdminSupplierAuthMethod {
  readonly id: string;
  readonly code: string;
  readonly name: string;
  readonly type: 'api_key' | 'bearer_token' | 'custom';
  readonly status: number;
}

/** One initial group membership created atomically with a new upstream account. */
export interface EnterpriseAdminAccountMembershipCommand {
  readonly groupId: string;
  readonly enabled?: boolean;
  readonly priority?: number;
  readonly routingWeight?: number;
  readonly supportedModels?: readonly EnterpriseAdminSupplierModelEntry[];
}

export interface EnterpriseAdminUpstreamAccountCommand {
  readonly accountName?: string;
  readonly accountCode?: string;
  readonly accountType?: string;
  readonly supplierId?: string;
  readonly authMethodCode?: string;
  readonly contractCostMultiplier?: string;
  readonly quotaLimit?: string | null;
  readonly rpmLimit?: string | null;
  readonly timeoutMs?: number | null;
  readonly status?: EnterpriseAdminUpstreamStatus;
  readonly mockEnabled?: boolean;
  /** Whether this account participates in billing / Token Bank deductions; omitted keeps the current value (new accounts default true). */
  readonly billingEnabled?: boolean;
  /** Organization that owns the account (create assertion; immutable on update). */
  readonly organizationId?: string;
  readonly defaultBaseUrl?: string | null;
  readonly apiKey?: string;
  /**
   * Account-group memberships applied in the same backend transaction as the
   * account write. On create this is the initial set; on update it replaces the
   * complete set (an empty array removes the account from every group).
   * Omitted on update keeps the current memberships.
   */
  readonly memberships?: readonly EnterpriseAdminAccountMembershipCommand[];
}

/** One upstream account's live `GET /v1/models` discovery result. */
export interface EnterpriseAdminModelDiscoveryResult {
  readonly supplierId: string;
  readonly supplierCode: string;
  readonly accountId: string | null;
  readonly authMethodCode: string;
  readonly baseUrl: string;
  /** Unique, trimmed model identifiers in upstream order. */
  readonly models: readonly string[];
  readonly statusCode: number;
  readonly latencyMs: string;
  readonly discoveredAt: string;
}

export interface EnterpriseAdminModelDiscoveryCommand {
  readonly supplierId: string;
  /** Present when editing a saved account (reuses its stored active credential). */
  readonly accountId?: string;
  readonly authMethodCode: string;
  readonly baseUrl: string;
  /** Draft credential for an account that is not saved yet; never persisted here. */
  readonly apiKey?: string;
  readonly timeoutMs?: number;
  readonly signal?: AbortSignal;
}

export interface EnterpriseAdminModelGroupsApis {
  readonly suppliers: Pick<SdkworkBackendClient['ai']['upstreamSuppliers'], 'list' | 'create' | 'initialize' | 'update' | 'delete'>;
  readonly accountGroups: Pick<SdkworkBackendClient['ai']['upstreamAccountGroups'], 'list' | 'create' | 'update' | 'delete' | 'initializationPreview' | 'initializeOfficial'>;
  readonly accounts: Pick<SdkworkBackendClient['ai']['upstreamAccounts'], 'list' | 'create' | 'initializeDefaults' | 'update' | 'delete' | 'discoverModels' | 'verify'>;
  readonly members: Pick<SdkworkBackendClient['ai']['upstreamAccountGroups']['members'], 'list' | 'update'>;
  readonly accountCredentials: Pick<SdkworkBackendClient['ai']['upstreamAccounts']['credentials'], 'list' | 'create' | 'delete' | 'reactivate'>;
  readonly accountResources: Pick<SdkworkBackendClient['ai']['upstreamAccounts']['resources'], 'list' | 'update'>;
  readonly supplierAuthMethods: Pick<SdkworkBackendClient['ai']['upstreamSuppliers']['authMethods'], 'list'>;
  readonly prices: Pick<SdkworkBackendClient['ai']['upstreamAccountGroups']['prices'], 'list' | 'update'>;
  readonly groupTags: Pick<SdkworkBackendClient['ai']['upstreamAccountGroupTags'], 'list'>;
  readonly officialRates: Pick<SdkworkBackendClient['pricing']['officialRates'], 'list'>;
  readonly resourceCatalog: Pick<SdkworkBackendClient['ai']['upstreamResourceCatalog'], 'retrieve'>;
  readonly supplierRecharge: SdkworkBackendClient['ai']['upstreamSuppliers']['recharge'];
  /** Optional so older injected test doubles keep working; production injects the generated client slice. */
  readonly providerSettings?: Pick<SdkworkBackendClient['ai']['modelProviderSettings'], 'retrieve' | 'update'>;
}

export interface EnterpriseAdminModelGroupsService {
  listSuppliers(query: EnterpriseAdminUpstreamListQuery): Promise<EnterpriseAdminUpstreamSuppliersPage>;
  createSupplier(command: EnterpriseAdminSupplierCommand): Promise<EnterpriseAdminUpstreamSupplier>;
  /**
   * Dispatch the backend-owned idempotent supplier bootstrap. The official and
   * third-party catalog definitions, tenant/organization scope, backfill and
   * persistence live in sdkwork-cloudrouter's Rust backend; this console only
   * calls the single generated `upstreamSuppliers.initialize` operation and
   * renders the returned counts.
   */
  initializeSuppliers(): Promise<EnterpriseAdminSupplierInitialization>;
  updateSupplier(id: string, version: string, command: EnterpriseAdminSupplierCommand): Promise<EnterpriseAdminUpstreamSupplier>;
  deleteSupplier(id: string, version: string): Promise<void>;
  listAccountGroups(query: EnterpriseAdminUpstreamListQuery): Promise<EnterpriseAdminAccountGroupsPage>;
  previewOfficialGroups(locale: string, signal?: AbortSignal): Promise<EnterpriseAdminOfficialGroupInitialization>;
  initializeOfficialGroups(locale: string): Promise<EnterpriseAdminOfficialGroupInitialization>;
  createAccountGroup(command: EnterpriseAdminAccountGroupCommand): Promise<EnterpriseAdminUpstreamAccountGroup>;
  updateAccountGroup(id: string, version: string, command: EnterpriseAdminAccountGroupCommand): Promise<EnterpriseAdminUpstreamAccountGroup>;
  deleteAccountGroup(id: string, version: string): Promise<void>;
  listAccounts(query: EnterpriseAdminUpstreamListQuery): Promise<EnterpriseAdminUpstreamAccountsPage>;
  createAccount(command: EnterpriseAdminUpstreamAccountCommand): Promise<EnterpriseAdminUpstreamAccount>;
  /**
   * Dispatch the backend-owned one-click default configuration bootstrap: it
   * seeds the bundled official and tenant relay suppliers, creates
   * the official and relay 1.0x modality groups, and creates the missing
   * default accounts bound to those groups.
   */
  initializeDefaultAccounts(locale: string): Promise<EnterpriseAdminDefaultAccountInitialization>;
  updateAccount(id: string, version: string, command: EnterpriseAdminUpstreamAccountCommand): Promise<EnterpriseAdminUpstreamAccount>;
  deleteAccount(id: string, version: string): Promise<void>;
  verifyAccount(accountId: string, signal?: AbortSignal): Promise<EnterpriseAdminAccountVerification>;
  listAccountCredentials(accountId: string, signal?: AbortSignal): Promise<readonly EnterpriseAdminAccountCredential[]>;
  createAccountCredential(accountId: string, command: EnterpriseAdminAccountCredentialCommand): Promise<EnterpriseAdminAccountCredential>;
  deleteAccountCredential(accountId: string, credentialId: string): Promise<void>;
  reactivateAccountCredential(accountId: string, credentialId: string, command: EnterpriseAdminAccountCredentialReactivateCommand): Promise<EnterpriseAdminAccountCredential>;
  listAccountResources(accountId: string, signal?: AbortSignal): Promise<readonly EnterpriseAdminAccountResource[]>;
  replaceAccountResources(accountId: string, version: string, items: readonly EnterpriseAdminAccountResourceInput[]): Promise<readonly EnterpriseAdminAccountResource[]>;
  getResourceCatalog(signal?: AbortSignal): Promise<EnterpriseAdminResourceCatalog>;
  listSupplierAuthMethods(supplierId: string): Promise<readonly EnterpriseAdminSupplierAuthMethod[]>;
  /** Probe the upstream provider's `GET /v1/models` using the form draft or stored account credential. */
  discoverModels(command: EnterpriseAdminModelDiscoveryCommand): Promise<EnterpriseAdminModelDiscoveryResult>;
  listMembers(groupId: string, signal?: AbortSignal): Promise<readonly EnterpriseAdminAccountGroupMember[]>;
  replaceMembers(groupId: string, version: string, members: readonly EnterpriseAdminAccountGroupMemberCommand[]): Promise<readonly EnterpriseAdminAccountGroupMember[]>;
  previewGroupModels(groupType: EnterpriseAdminAccountGroupType, vendorCodes: readonly string[]): Promise<readonly EnterpriseAdminSupplierModelEntry[]>;
  listGroupPrices(groupId: string, signal?: AbortSignal): Promise<readonly EnterpriseAdminGroupPrice[]>;
  replaceGroupPrices(groupId: string, version: string, items: readonly EnterpriseAdminGroupPriceInput[]): Promise<void>;
  listGroupTags(signal?: AbortSignal): Promise<readonly EnterpriseAdminAccountGroupTagOption[]>;
  listOfficialRates(signal?: AbortSignal): Promise<readonly EnterpriseAdminGroupOfficialRate[]>;
  listResourceVendors(signal?: AbortSignal): Promise<readonly EnterpriseAdminResourceVendor[]>;
  /** Reads a relay account's live Token Bank balance and recharge catalog through the backend API key relay. */
  /** Read the organization's client model-provider download strategy and group names. */
  getModelProviderSettings(signal?: AbortSignal): Promise<EnterpriseAdminModelProviderSetting>;
  /**
   * Save the organization's client model-provider download strategy. When
   * `groups` is provided it replaces the stored model-group display-name
   * overrides; omit it (or pass undefined) to keep the current group names.
   */
  updateModelProviderSettings(
    strategy: EnterpriseAdminModelDownloadStrategy,
    groups?: readonly EnterpriseAdminModelProviderGroupName[],
    signal?: AbortSignal,
  ): Promise<EnterpriseAdminModelProviderSetting>;
  getRelayRechargeOverview(supplierId: string, signal?: AbortSignal): Promise<EnterpriseAdminRelayRechargeOverview>;
  createRelayRechargeOrder(supplierId: string, input: CreateUpstreamSupplierRechargeOrderRequest): Promise<EnterpriseAdminRelayRechargeOrder>;
  getRelayRechargeOrder(supplierId: string, orderId: string): Promise<EnterpriseAdminRelayRechargeOrder>;
  redeemRelayCoupon(supplierId: string, command: EnterpriseAdminRelayCouponRedeemCommand): Promise<EnterpriseAdminRelayCouponRedemption>;
  listRelaySubscriptionPlans(supplierId: string, signal?: AbortSignal): Promise<EnterpriseAdminRelaySubscriptionPlans>;
  createRelaySubscriptionOrder(supplierId: string, command: EnterpriseAdminRelaySubscriptionOrderCommand): Promise<EnterpriseAdminRelaySubscriptionOrder>;
  getRelaySubscriptionOrder(supplierId: string, orderId: string): Promise<EnterpriseAdminRelaySubscriptionOrder>;
}

export type EnterpriseAdminGroupPrice = UpstreamAccountGroupResourcePrice;
export type EnterpriseAdminGroupPriceInput = UpstreamAccountGroupResourcePriceInput;
export type EnterpriseAdminGroupOfficialRate = OfficialPricingRate;
export type EnterpriseAdminRelayRechargeOverview = UpstreamSupplierRechargeOverview;
export type EnterpriseAdminRelayRechargeOrder = UpstreamRechargeOrder;
export type EnterpriseAdminRelayCouponRedemption = UpstreamRechargeCouponRedemption;
export type EnterpriseAdminRelaySubscriptionPlans = UpstreamRechargeSubscriptionPlans;
export type EnterpriseAdminRelaySubscriptionOrder = UpstreamRechargeSubscriptionOrder;
export type EnterpriseAdminRelaySubscriptionPlan = UpstreamRechargeSubscriptionPlans['items'][number];

export interface EnterpriseAdminRelayCouponRedeemCommand {
  readonly couponCode: string;
  readonly cityCode?: string;
}

export interface EnterpriseAdminRelaySubscriptionOrderCommand {
  readonly packageId: string;
  readonly action?: 'purchase' | 'renew' | 'upgrade';
  readonly quantity?: string;
  readonly paymentMethod?: string;
  readonly paymentProduct?: string;
}

export interface EnterpriseAdminAccountGroupTagOption {
  readonly code: string;
  readonly labels: Readonly<Record<string, string>>;
  readonly color: string;
  readonly status: number;
  readonly system: boolean;
}

export interface EnterpriseAdminResourceVendor {
  readonly code: string;
  readonly label: string;
}

export type EnterpriseAdminModelGroupsServiceErrorCode =
  | 'AUTH_REQUIRED'
  | 'PERMISSION_DENIED'
  | 'NOT_FOUND'
  | 'VALIDATION_FAILED'
  | 'CONFLICT'
  | 'UPSTREAM_FAILED'
  | 'NETWORK_FAILED'
  | 'TIMEOUT'
  | 'SERVER_FAILED';

export class EnterpriseAdminModelGroupsValidationError extends Error {
  readonly code = 'ENTERPRISE_ADMIN_MODEL_GROUPS_VALIDATION_ERROR' as const;

  constructor(message: string) {
    super(message);
    this.name = 'EnterpriseAdminModelGroupsValidationError';
  }
}

export class EnterpriseAdminModelGroupsServiceError extends Error {
  readonly code: EnterpriseAdminModelGroupsServiceErrorCode;

  constructor(code: EnterpriseAdminModelGroupsServiceErrorCode, message: string, cause: unknown) {
    super(message, { cause });
    this.name = 'EnterpriseAdminModelGroupsServiceError';
    this.code = code;
  }
}

function isObject(value: unknown): value is Readonly<Record<string, unknown>> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function errorProperty(reason: unknown, key: string): unknown {
  return typeof reason === 'object' && reason !== null && key in reason
    ? Reflect.get(reason, key)
    : undefined;
}

function toGroupsServiceError(reason: unknown): EnterpriseAdminModelGroupsValidationError | EnterpriseAdminModelGroupsServiceError {
  if (reason instanceof EnterpriseAdminModelGroupsValidationError || reason instanceof EnterpriseAdminModelGroupsServiceError) return reason;
  const sdkCode = errorProperty(reason, 'code');
  const httpStatus = errorProperty(reason, 'httpStatus') ?? errorProperty(errorProperty(reason, 'problem'), 'status');
  const message = reason instanceof Error ? reason.message : '';
  if (message.includes('requires Access-Token before request dispatch')
    || sdkCode === 'UNAUTHORIZED' || sdkCode === 'TOKEN_EXPIRED' || sdkCode === 'TOKEN_INVALID' || httpStatus === 401) {
    return new EnterpriseAdminModelGroupsServiceError('AUTH_REQUIRED', 'The current session has no valid access token.', reason);
  }
  if (sdkCode === 'FORBIDDEN' || httpStatus === 403) {
    return new EnterpriseAdminModelGroupsServiceError('PERMISSION_DENIED', 'The current account cannot manage model groups and suppliers.', reason);
  }
  if (sdkCode === 'NOT_FOUND' || httpStatus === 404) {
    return new EnterpriseAdminModelGroupsServiceError('NOT_FOUND', 'The supplier, account group, or account no longer exists.', reason);
  }
  if (sdkCode === 'VALIDATION_ERROR' || httpStatus === 400 || httpStatus === 412 || httpStatus === 422) {
    return new EnterpriseAdminModelGroupsServiceError('VALIDATION_FAILED', 'The supplier or account group request is invalid.', reason);
  }
  if (sdkCode === 'CONFLICT' || httpStatus === 409) {
    return new EnterpriseAdminModelGroupsServiceError('CONFLICT', 'The record changed since it was loaded. Reload and retry.', reason);
  }
  if (sdkCode === 'BAD_GATEWAY' || sdkCode === 'SERVICE_UNAVAILABLE' || httpStatus === 502 || httpStatus === 503) {
    return new EnterpriseAdminModelGroupsServiceError('UPSTREAM_FAILED', 'The upstream provider request failed.', reason);
  }
  if (sdkCode === 'NETWORK_ERROR') {
    return new EnterpriseAdminModelGroupsServiceError('NETWORK_FAILED', 'The upstream service could not be reached.', reason);
  }
  if (sdkCode === 'TIMEOUT') {
    return new EnterpriseAdminModelGroupsServiceError('TIMEOUT', 'The upstream service timed out.', reason);
  }
  return new EnterpriseAdminModelGroupsServiceError('SERVER_FAILED', 'The upstream service is temporarily unavailable.', reason);
}

async function requestGroups<T>(operation: () => Promise<T>): Promise<T> {
  try {
    return await operation();
  } catch (reason) {
    throw toGroupsServiceError(reason);
  }
}

function requiredText(value: unknown, field: string): string {
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new EnterpriseAdminModelGroupsValidationError(`The upstream response is missing the field: ${field}.`);
  }
  return value;
}

function optionalText(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

function nullableText(value: unknown): string | null {
  return typeof value === 'string' && value.trim().length > 0 ? value : null;
}

function textList(value: unknown): readonly string[] {
  return Array.isArray(value)
    ? value.filter((entry): entry is string => typeof entry === 'string' && entry.trim().length > 0)
    : [];
}

function optionalInteger(value: unknown): number | null {
  if (typeof value === 'number' && Number.isSafeInteger(value)) return value;
  if (typeof value === 'string' && /^-?[0-9]+$/u.test(value.trim())) {
    const parsed = Number(value.trim());
    return Number.isSafeInteger(parsed) ? parsed : null;
  }
  return null;
}

function nonNegativeInteger(value: unknown, field: string): number {
  const parsed = optionalInteger(value);
  if (parsed === null || parsed < 0) {
    throw new EnterpriseAdminModelGroupsValidationError(`The upstream response has an invalid field: ${field}.`);
  }
  return parsed;
}

function upstreamStatus(value: unknown): EnterpriseAdminUpstreamStatus {
  return optionalInteger(value) === 1 ? 'active' : 'inactive';
}

function statusCode(status: EnterpriseAdminUpstreamStatus): number {
  return status === 'active' ? 1 : 0;
}

function parseModelEntry(value: unknown): EnterpriseAdminSupplierModelEntry {
  if (!isObject(value)) {
    throw new EnterpriseAdminModelGroupsValidationError('The upstream response contains an invalid vendor/model entry.');
  }
  return {
    vendorCode: requiredText(value.vendorCode, 'modelEntry.vendorCode'),
    models: textList(value.models),
  };
}

function parseModelEntries(value: unknown): readonly EnterpriseAdminSupplierModelEntry[] {
  if (!Array.isArray(value)) return [];
  return value.map(parseModelEntry);
}

function parseProtocols(value: unknown): readonly EnterpriseAdminSupplierProtocol[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((entry) => {
    if (!isObject(entry)) return [];
    const protocolCode = entry.protocolCode;
    const baseUrl = entry.baseUrl;
    if (typeof protocolCode !== 'string' || typeof baseUrl !== 'string') return [];
    if (!(ENTERPRISE_ADMIN_SUPPLIER_PROTOCOLS as readonly string[]).includes(protocolCode)) return [];
    return [{ protocolCode: protocolCode as EnterpriseAdminSupplierProtocolCode, baseUrl }];
  });
}

function supplierType(value: unknown): EnterpriseAdminSupplierType {
  if (value === 'official' || value === 'relay') return value;
  throw new EnterpriseAdminModelGroupsValidationError('The upstream response contains an unsupported supplier type.');
}

export function parseEnterpriseAdminUpstreamSupplier(value: unknown): EnterpriseAdminUpstreamSupplier {
  if (!isObject(value)) {
    throw new EnterpriseAdminModelGroupsValidationError('The upstream response has an invalid supplier entry.');
  }
  return {
    id: requiredText(value.id, 'id'),
    supplierCode: requiredText(value.supplierCode, 'supplierCode'),
    supplierName: requiredText(value.supplierName, 'supplierName'),
    displayName: optionalText(value.displayName),
    supplierType: supplierType(value.supplierType),
    adapterCode: requiredText(value.adapterCode, 'adapterCode'),
    defaultBaseUrl: nullableText(value.defaultBaseUrl),
    defaultVendorCode: nullableText(value.defaultVendorCode),
    supportedVendorCodes: textList(value.supportedVendorCodes),
    description: optionalText(value.description),
    regionCode: nullableText(value.regionCode),
    websiteUrl: nullableText(value.websiteUrl),
    docsUrl: nullableText(value.docsUrl),
    environment: optionalInteger(value.environment) ?? 0,
    sortOrder: optionalInteger(value.sortOrder) ?? 0,
    status: upstreamStatus(value.status),
    healthStatus: optionalInteger(value.healthStatus) ?? 0,
    balanceAmount: nullableText(value.balanceAmount),
    balanceCurrency: nullableText(value.balanceCurrency),
    protocols: parseProtocols(value.protocols),
    modelWhitelist: parseModelEntries(value.modelWhitelist),
    modelBlacklist: parseModelEntries(value.modelBlacklist),
    version: requiredText(value.version, 'version'),
  };
}

function groupType(value: unknown): EnterpriseAdminAccountGroupType {
  if (typeof value === 'string' && (ENTERPRISE_ADMIN_ACCOUNT_GROUP_TYPES as readonly string[]).includes(value)) {
    return value as EnterpriseAdminAccountGroupType;
  }
  throw new EnterpriseAdminModelGroupsValidationError('The upstream response contains an unsupported account group type.');
}

function groupModalities(value: unknown): readonly EnterpriseAdminAccountGroupModality[] {
  return textList(value).filter((entry): entry is EnterpriseAdminAccountGroupModality =>
    (ENTERPRISE_ADMIN_ACCOUNT_GROUP_MODALITIES as readonly string[]).includes(entry));
}

function routingStrategy(value: unknown): EnterpriseAdminAccountGroupRoutingStrategy {
  if (typeof value === 'string' && (ENTERPRISE_ADMIN_ACCOUNT_GROUP_ROUTING_STRATEGIES as readonly string[]).includes(value)) {
    return value as EnterpriseAdminAccountGroupRoutingStrategy;
  }
  return 'weighted';
}

function fallbackMode(value: unknown): EnterpriseAdminAccountGroupFallbackMode {
  if (typeof value === 'string' && (ENTERPRISE_ADMIN_ACCOUNT_GROUP_FALLBACK_MODES as readonly string[]).includes(value)) {
    return value as EnterpriseAdminAccountGroupFallbackMode;
  }
  return 'none';
}

export function parseEnterpriseAdminAccountGroup(value: unknown): EnterpriseAdminUpstreamAccountGroup {
  if (!isObject(value)) {
    throw new EnterpriseAdminModelGroupsValidationError('The upstream response has an invalid account group entry.');
  }
  return {
    id: requiredText(value.id, 'id'),
    groupCode: requiredText(value.groupCode, 'groupCode'),
    groupName: requiredText(value.groupName, 'groupName'),
    groupType: groupType(value.groupType),
    environment: optionalInteger(value.environment) ?? 1,
    modalities: groupModalities(value.modalities),
    supportedVendors: textList(value.supportedVendors),
    supportedModels: parseModelEntries(value.supportedModels),
    modelWhitelist: parseModelEntries(value.modelWhitelist),
    modelBlacklist: parseModelEntries(value.modelBlacklist),
    routingStrategy: routingStrategy(value.routingStrategy),
    fallbackMode: fallbackMode(value.fallbackMode),
    priority: optionalInteger(value.priority) ?? 0,
    memberCount: optionalInteger(value.memberCount) ?? 0,
    saleMultiplier: optionalText(value.saleMultiplier),
    tags: textList(value.tags),
    status: upstreamStatus(value.status),
    isDefault: value.isDefault === true,
    description: nullableText(value.description),
    version: requiredText(value.version, 'version'),
  };
}

const OFFICIAL_GROUP_TYPES: readonly EnterpriseAdminOfficialGroupType[] = ['llm', 'image', 'video', 'audio', 'music', 'other'];

function parseOfficialGroupPlanItem(value: unknown): EnterpriseAdminOfficialGroupPlanItem {
  if (!isObject(value)) {
    throw new EnterpriseAdminModelGroupsValidationError('The official group initialization response contains an invalid plan item.');
  }
  if (typeof value.groupType !== 'string' || !(OFFICIAL_GROUP_TYPES as readonly string[]).includes(value.groupType)) {
    throw new EnterpriseAdminModelGroupsValidationError('The official group initialization response contains an unsupported group type.');
  }
  return {
    groupCode: requiredText(value.groupCode, 'groupCode'),
    groupName: requiredText(value.groupName, 'groupName'),
    vendorCode: requiredText(value.vendorCode, 'vendorCode'),
    vendorName: requiredText(value.vendorName, 'vendorName'),
    groupType: value.groupType as EnterpriseAdminOfficialGroupType,
  };
}

function parseOfficialGroupPlanList(value: unknown, field: string): readonly EnterpriseAdminOfficialGroupPlanItem[] {
  if (!Array.isArray(value)) {
    throw new EnterpriseAdminModelGroupsValidationError(`The official group initialization response is missing ${field}.`);
  }
  return value.map(parseOfficialGroupPlanItem);
}

export function parseEnterpriseAdminDefaultAccountInitialization(
  value: unknown,
): EnterpriseAdminDefaultAccountInitialization {
  if (!isObject(value)) {
    throw new EnterpriseAdminModelGroupsValidationError('The default account initialization response is invalid.');
  }
  if (!Array.isArray(value.items)) {
    throw new EnterpriseAdminModelGroupsValidationError('The default account initialization response is missing items.');
  }
  const items = value.items.map((entry): EnterpriseAdminDefaultAccountInitializationItem => {
    if (!isObject(entry)) {
      throw new EnterpriseAdminModelGroupsValidationError('The default account initialization response contains an invalid item.');
    }
    if (entry.supplierType !== 'official' && entry.supplierType !== 'relay') {
      throw new EnterpriseAdminModelGroupsValidationError('The default account initialization response contains an unsupported supplier type.');
    }
    if (entry.status !== 'created' && entry.status !== 'skipped') {
      throw new EnterpriseAdminModelGroupsValidationError('The default account initialization response contains an unsupported status.');
    }
    return {
      vendorCode: requiredText(entry.vendorCode, 'defaultAccountInitialization.item.vendorCode'),
      vendorName: requiredText(entry.vendorName, 'defaultAccountInitialization.item.vendorName'),
      supplierCode: requiredText(entry.supplierCode, 'defaultAccountInitialization.item.supplierCode'),
      supplierType: entry.supplierType,
      accountCode: requiredText(entry.accountCode, 'defaultAccountInitialization.item.accountCode'),
      accountName: requiredText(entry.accountName, 'defaultAccountInitialization.item.accountName'),
      groupCodes: textList(entry.groupCodes),
      status: entry.status,
    };
  });
  return {
    locale: requiredText(value.locale, 'defaultAccountInitialization.locale'),
    suppliersTotal: nonNegativeInteger(value.suppliersTotal, 'defaultAccountInitialization.suppliersTotal'),
    suppliersCreated: nonNegativeInteger(value.suppliersCreated, 'defaultAccountInitialization.suppliersCreated'),
    suppliersUpdated: nonNegativeInteger(value.suppliersUpdated, 'defaultAccountInitialization.suppliersUpdated'),
    suppliersSkipped: nonNegativeInteger(value.suppliersSkipped, 'defaultAccountInitialization.suppliersSkipped'),
    groupsCreated: nonNegativeInteger(value.groupsCreated, 'defaultAccountInitialization.groupsCreated'),
    groupsSkipped: nonNegativeInteger(value.groupsSkipped, 'defaultAccountInitialization.groupsSkipped'),
    accountsCreated: nonNegativeInteger(value.accountsCreated, 'defaultAccountInitialization.accountsCreated'),
    accountsSkipped: nonNegativeInteger(value.accountsSkipped, 'defaultAccountInitialization.accountsSkipped'),
    items,
  };
}

export function parseEnterpriseAdminOfficialGroupInitialization(value: unknown): EnterpriseAdminOfficialGroupInitialization {
  if (!isObject(value)) {
    throw new EnterpriseAdminModelGroupsValidationError('The official group initialization response is invalid.');
  }
  if (typeof value.dryRun !== 'boolean') {
    throw new EnterpriseAdminModelGroupsValidationError('The official group initialization response is missing dryRun.');
  }
  return {
    dryRun: value.dryRun,
    locale: requiredText(value.locale, 'locale'),
    planned: parseOfficialGroupPlanList(value.planned, 'planned'),
    skipped: parseOfficialGroupPlanList(value.skipped, 'skipped'),
    created: parseOfficialGroupPlanList(value.created, 'created'),
    createdCount: nonNegativeInteger(value.createdCount, 'officialGroupInitialization.createdCount'),
  };
}

function parseAccountMemberships(value: unknown): readonly EnterpriseAdminAccountMembership[] {
  if (value === undefined || value === null) return [];
  if (!Array.isArray(value)) {
    throw new EnterpriseAdminModelGroupsValidationError('The upstream response has invalid account memberships.');
  }
  return value.map((entry) => {
    if (!isObject(entry)) {
      throw new EnterpriseAdminModelGroupsValidationError('The upstream response contains an invalid account membership entry.');
    }
    return {
      id: requiredText(entry.id, 'accountMembership.id'),
      accountGroupId: requiredText(entry.accountGroupId, 'accountMembership.accountGroupId'),
      enabled: entry.enabled === true,
      priority: optionalInteger(entry.priority) ?? 0,
      routingWeight: optionalInteger(entry.routingWeight) ?? 0,
      status: optionalInteger(entry.status) ?? 0,
      supportedModels: parseModelEntries(entry.supportedModels),
    };
  });
}

function parseAccountCredential(value: unknown): EnterpriseAdminAccountCredential {
  if (!isObject(value)) {
    throw new EnterpriseAdminModelGroupsValidationError('The upstream response contains an invalid account credential entry.');
  }
  return {
    id: requiredText(value.id, 'credential.id'),
    credentialName: requiredText(value.credentialName, 'credential.credentialName'),
    authMethodCode: optionalText(value.authMethodCode),
    credentialVersion: optionalText(value.credentialVersion),
    maskedLabel: nullableText(value.maskedLabel),
    priority: optionalInteger(value.priority) ?? 0,
    isActive: value.isActive === true,
    status: optionalInteger(value.status) ?? 0,
    expiresAt: nullableText(value.expiresAt),
    lastRotatedAt: nullableText(value.lastRotatedAt),
    lastVerifiedAt: nullableText(value.lastVerifiedAt),
    lastUsedAt: nullableText(value.lastUsedAt),
  };
}

function parseAccountVerification(value: unknown): EnterpriseAdminAccountVerification {
  if (!isObject(value)) {
    throw new EnterpriseAdminModelGroupsValidationError('The upstream response contains an invalid account verification entry.');
  }
  return {
    id: requiredText(value.id, 'verification.id'),
    accountId: requiredText(value.accountId, 'verification.accountId'),
    supplierCode: requiredText(value.supplierCode, 'verification.supplierCode'),
    endpointId: optionalText(value.endpointId),
    credentialId: optionalText(value.credentialId),
    success: value.success === true,
    statusCode: optionalInteger(value.statusCode),
    latencyMs: optionalText(value.latencyMs),
    message: optionalText(value.message),
    verifiedAt: requiredText(value.verifiedAt, 'verification.verifiedAt'),
  };
}

function parseAccountResources(value: unknown): readonly EnterpriseAdminAccountResource[] {
  if (!Array.isArray(value)) {
    throw new EnterpriseAdminModelGroupsValidationError('The upstream response contains invalid account resources.');
  }
  return value.map((entry) => {
    if (!isObject(entry)) {
      throw new EnterpriseAdminModelGroupsValidationError('The upstream response contains an invalid account resource entry.');
    }
    return {
      id: requiredText(entry.id, 'accountResource.id'),
      resourceCode: optionalText(entry.resourceCode),
      resourceGroupCode: optionalText(entry.resourceGroupCode),
      grantType: entry.grantType === 'deny' ? 'deny' : 'allow',
      priority: optionalInteger(entry.priority) ?? 0,
      status: optionalInteger(entry.status) ?? 0,
    };
  });
}

function parseResourceCatalog(response: unknown): EnterpriseAdminResourceCatalog {
  if (!isObject(response) || !Array.isArray(response.resources) || !Array.isArray(response.resourceGroups)) {
    throw new EnterpriseAdminModelGroupsValidationError('The upstream resource catalog response is invalid.');
  }
  return {
    resources: response.resources.map((entry) => {
      if (!isObject(entry)) {
        throw new EnterpriseAdminModelGroupsValidationError('The upstream resource catalog contains an invalid resource entry.');
      }
      return {
        resourceCode: requiredText(entry.resourceCode, 'resource.resourceCode'),
        displayName: optionalText(entry.displayName) || requiredText(entry.resourceCode, 'resource.resourceCode'),
        resourceType: optionalText(entry.resourceType),
        vendorCode: nullableText(entry.vendorCode),
      };
    }),
    resourceGroups: response.resourceGroups.map((entry) => {
      if (!isObject(entry)) {
        throw new EnterpriseAdminModelGroupsValidationError('The upstream resource catalog contains an invalid resource group entry.');
      }
      return {
        groupCode: requiredText(entry.groupCode, 'resourceGroup.groupCode'),
        groupName: optionalText(entry.groupName) || requiredText(entry.groupCode, 'resourceGroup.groupCode'),
        groupType: optionalText(entry.groupType),
        vendorCodes: textList(entry.vendorCodes),
      };
    }),
  };
}

export function parseEnterpriseAdminUpstreamAccount(value: unknown): EnterpriseAdminUpstreamAccount {
  if (!isObject(value)) {
    throw new EnterpriseAdminModelGroupsValidationError('The upstream response has an invalid account entry.');
  }
  const memberships = parseAccountMemberships(value.memberships);
  const declaredGroupIds = textList(value.groupIds);
  const organizationId = optionalText(value.organizationId);
  const hasActiveCredential = typeof value.hasActiveCredential === 'boolean'
    ? value.hasActiveCredential
    : value.credentialConfigured === false
      ? false
      : true;
  const healthStatus = optionalInteger(value.healthStatus) ?? 0;
  const testPassed = typeof value.testPassed === 'boolean'
    ? value.testPassed
    : healthStatus === 1;
  const lastTestedAt = nullableText(value.lastTestedAt) ?? nullableText(value.lastVerifiedAt);
  return {
    id: requiredText(value.id, 'id'),
    accountCode: requiredText(value.accountCode, 'accountCode'),
    accountName: requiredText(value.accountName, 'accountName'),
    supplierCode: requiredText(value.supplierCode, 'supplierCode'),
    supplierId: requiredText(value.supplierId, 'supplierId'),
    authMethodCode: optionalText(value.authMethodCode),
    accountType: optionalText(value.accountType) || 'api_key',
    contractCostMultiplier: optionalText(value.contractCostMultiplier) || '1',
    defaultBaseUrl: nullableText(value.defaultBaseUrl),
    quotaLimit: nullableText(value.quotaLimit),
    quotaUsed: nullableText(value.quotaUsed),
    rpmLimit: nullableText(value.rpmLimit),
    mockEnabled: value.mockEnabled === true,
    hasActiveCredential,
    testPassed,
    lastTestedAt,
    billingEnabled: !isOrganizationScopedAccountOrganization(organizationId) && value.billingEnabled !== false,
    organizationId,
    timeoutMs: optionalInteger(value.timeoutMs),
    regionCode: nullableText(value.regionCode),
    status: upstreamStatus(value.status),
    healthStatus,
    version: requiredText(value.version, 'version'),
    groupIds: declaredGroupIds.length > 0
      ? declaredGroupIds
      : memberships.map((membership) => membership.accountGroupId),
    memberships,
  };
}

export function parseEnterpriseAdminAccountGroupMember(value: unknown): EnterpriseAdminAccountGroupMember {
  if (!isObject(value)) {
    throw new EnterpriseAdminModelGroupsValidationError('The upstream response has an invalid account group member entry.');
  }
  return {
    id: requiredText(value.id, 'id'),
    accountId: requiredText(value.accountId, 'accountId'),
    accountCode: requiredText(value.accountCode, 'accountCode'),
    accountName: requiredText(value.accountName, 'accountName'),
    enabled: value.enabled === true,
    priority: optionalInteger(value.priority) ?? 0,
    routingWeight: optionalInteger(value.routingWeight) ?? 0,
    status: optionalInteger(value.status) ?? 0,
    supportedModels: parseModelEntries(value.supportedModels),
  };
}

function parseTagLabels(value: unknown): Readonly<Record<string, string>> {
  if (typeof value !== 'string' || value.trim().length === 0) return {};
  try {
    const parsed: unknown = JSON.parse(value);
    if (!isObject(parsed)) return {};
    return Object.fromEntries(
      Object.entries(parsed).filter((entry): entry is [string, string] => typeof entry[1] === 'string'),
    );
  } catch {
    // A malformed label dictionary degrades to the raw tag code.
    return {};
  }
}

export function parseEnterpriseAdminAccountGroupTagOption(value: unknown): EnterpriseAdminAccountGroupTagOption {
  if (!isObject(value)) {
    throw new EnterpriseAdminModelGroupsValidationError('The upstream response has an invalid account group tag.');
  }
  return {
    code: requiredText(value.tagCode, 'tagCode'),
    labels: parseTagLabels(value.labelI18n),
    color: optionalText(value.colorToken) || 'slate',
    status: optionalInteger(value.status) ?? 1,
    system: value.system === true,
  };
}

interface ParsedPageInfo {
  readonly total: number;
  readonly page: number;
  readonly pageSize: number;
}

function parsePageInfo(value: unknown, query: EnterpriseAdminUpstreamListQuery): ParsedPageInfo {
  if (!isObject(value)) {
    throw new EnterpriseAdminModelGroupsValidationError('The upstream response is missing pagination metadata.');
  }
  if (value.mode !== undefined && value.mode !== 'offset') {
    throw new EnterpriseAdminModelGroupsValidationError('The upstream response uses an unsupported pagination mode.');
  }
  const totalRaw = optionalInteger(value.totalItems);
  const total = totalRaw === null || totalRaw < 0
    ? (() => { throw new EnterpriseAdminModelGroupsValidationError('The upstream response has an invalid pagination total.'); })()
    : totalRaw;
  const page = typeof value.page === 'number' && Number.isSafeInteger(value.page) && value.page >= 1
    ? value.page
    : query.page;
  const pageSize = typeof value.pageSize === 'number' && Number.isSafeInteger(value.pageSize) && value.pageSize >= 1
    ? Math.min(200, value.pageSize)
    : query.pageSize;
  return { total, page, pageSize };
}

function requiredCommandText(value: string | undefined, field: string): string {
  if (value === undefined || value.trim().length === 0) {
    throw new EnterpriseAdminModelGroupsValidationError(`Enter the ${field}.`);
  }
  return value.trim();
}

function optionalCommandText(value: string | null | undefined): string | null | undefined {
  if (value === undefined) return undefined;
  if (value === null) return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function nonNegativeCommandInteger(value: number | undefined, field: string): number | undefined {
  if (value === undefined) return undefined;
  if (!Number.isSafeInteger(value) || value < 0) {
    throw new EnterpriseAdminModelGroupsValidationError(`Enter a non-negative integer for the ${field}.`);
  }
  return value;
}

function decimalText(value: string | undefined, field: string): string | undefined {
  if (value === undefined) return undefined;
  const trimmed = value.trim();
  if (!/^(?:[0-9]+(?:\.[0-9]+)?|\.[0-9]+)$/u.test(trimmed)) {
    throw new EnterpriseAdminModelGroupsValidationError(`Enter a valid decimal number for the ${field}.`);
  }
  return trimmed;
}

function modelEntriesBody(entries: readonly EnterpriseAdminSupplierModelEntry[] | undefined): UpstreamAccountGroupModelListEntry[] | undefined {
  if (entries === undefined) return undefined;
  return entries.map((entry) => ({
    vendorCode: requiredCommandText(entry.vendorCode, 'vendor code'),
    models: entry.models.map((model) => model.trim()).filter((model) => model.length > 0),
  }));
}

/**
 * Normalizes a supported-vendor declaration the way the backend resolves
 * it: trimmed, lowercased, deduplicated, and bounded. Blank entries are
 * rejected instead of silently dropped so a broken multi-select cannot
 * submit a declaration that differs from what the operator picked.
 */
function supportedVendorCodesBody(
  values: readonly string[] | undefined,
): readonly string[] | undefined {
  if (values === undefined) return undefined;
  if (values.length > ENTERPRISE_ADMIN_MAX_SUPPORTED_VENDOR_CODES) {
    throw new EnterpriseAdminModelGroupsValidationError(
      `Choose at most ${ENTERPRISE_ADMIN_MAX_SUPPORTED_VENDOR_CODES} supported vendors.`,
    );
  }
  const normalized: string[] = [];
  for (const value of values) {
    const code = value.trim().toLowerCase();
    if (code.length === 0) {
      throw new EnterpriseAdminModelGroupsValidationError('Supported vendor codes must not be blank.');
    }
    if (!normalized.includes(code)) normalized.push(code);
  }
  return normalized;
}

function supplierBody(command: EnterpriseAdminSupplierCommand, partial: boolean): CreateUpstreamSupplierRequest | UpdateUpstreamSupplierRequest {
  const body: Record<string, unknown> = {};
  const supplierName = command.supplierName === undefined ? undefined : requiredCommandText(command.supplierName, 'supplier name');
  if (supplierName !== undefined) body.supplierName = supplierName;
  else if (!partial) throw new EnterpriseAdminModelGroupsValidationError('Enter the supplier name.');
  if (command.supplierType !== undefined) {
    if (!(ENTERPRISE_ADMIN_SUPPLIER_TYPES as readonly string[]).includes(command.supplierType)) {
      throw new EnterpriseAdminModelGroupsValidationError('Choose a supported supplier type.');
    }
    body.supplierType = command.supplierType;
  } else if (!partial) throw new EnterpriseAdminModelGroupsValidationError('Choose a supplier type.');
  const adapterCode = command.adapterCode === undefined ? undefined : requiredCommandText(command.adapterCode, 'adapter code');
  if (adapterCode !== undefined) body.adapterCode = adapterCode;
  else if (!partial) throw new EnterpriseAdminModelGroupsValidationError('Enter the adapter code.');
  if (command.protocols !== undefined) {
    if (command.protocols.length === 0) {
      throw new EnterpriseAdminModelGroupsValidationError('Configure at least one protocol.');
    }
    body.protocols = command.protocols.map((protocol) => ({
      protocolCode: protocol.protocolCode,
      baseUrl: requiredCommandText(protocol.baseUrl, 'protocol base URL'),
    }));
  } else if (!partial) throw new EnterpriseAdminModelGroupsValidationError('Configure at least one protocol.');
  if (!partial) {
    const supplierCode = optionalCommandText(command.supplierCode);
    if (supplierCode !== undefined && supplierCode !== null) body.supplierCode = supplierCode;
  }
  const displayName = optionalCommandText(command.displayName);
  if (displayName !== undefined) body.displayName = displayName;
  const defaultBaseUrl = optionalCommandText(command.defaultBaseUrl);
  if (defaultBaseUrl !== undefined) body.defaultBaseUrl = defaultBaseUrl;
  const defaultVendorCode = optionalCommandText(command.defaultVendorCode);
  if (defaultVendorCode !== undefined) body.defaultVendorCode = defaultVendorCode;
  // The cloudrouter backend requires the official vendor on official suppliers;
  // reject here so the dialog can correct the selection before dispatch.
  if (!partial && command.supplierType === 'official' && (defaultVendorCode === undefined || defaultVendorCode === null)) {
    throw new EnterpriseAdminModelGroupsValidationError('Select an official vendor for an official supplier.');
  }
  const modelWhitelist = modelEntriesBody(command.modelWhitelist);
  if (modelWhitelist !== undefined) body.modelWhitelist = modelWhitelist;
  const modelBlacklist = modelEntriesBody(command.modelBlacklist);
  if (modelBlacklist !== undefined) body.modelBlacklist = modelBlacklist;
  const supportedVendorCodes = supportedVendorCodesBody(command.supportedVendorCodes);
  if (command.supplierType === 'official' && defaultVendorCode !== undefined && defaultVendorCode !== null) {
    // An official supplier serves exactly its own vendor; derive the
    // declaration and reject a mismatching one before dispatch.
    const expected = [defaultVendorCode.toLowerCase()];
    if (supportedVendorCodes !== undefined
      && (supportedVendorCodes.length !== expected.length || supportedVendorCodes[0] !== expected[0])) {
      throw new EnterpriseAdminModelGroupsValidationError(
        'An official supplier can only declare its default vendor as supported.',
      );
    }
    body.supportedVendorCodes = expected;
  } else if (supportedVendorCodes !== undefined) {
    body.supportedVendorCodes = supportedVendorCodes;
  }
  const description = optionalCommandText(command.description);
  if (description !== undefined) body.description = description;
  const regionCode = optionalCommandText(command.regionCode);
  if (regionCode !== undefined) body.regionCode = regionCode;
  const websiteUrl = optionalCommandText(command.websiteUrl);
  if (websiteUrl !== undefined) body.websiteUrl = websiteUrl;
  const docsUrl = optionalCommandText(command.docsUrl);
  if (docsUrl !== undefined) body.docsUrl = docsUrl;
  const sortOrder = nonNegativeCommandInteger(command.sortOrder, 'sort order');
  if (sortOrder !== undefined) body.sortOrder = sortOrder;
  if (command.status !== undefined) body.status = statusCode(command.status);
  const environment = nonNegativeCommandInteger(command.environment, 'environment');
  if (environment !== undefined) body.environment = environment;
  return body as unknown as CreateUpstreamSupplierRequest;
}

function accountGroupBody(command: EnterpriseAdminAccountGroupCommand, partial: boolean): CreateUpstreamAccountGroupRequest | UpdateUpstreamAccountGroupRequest {
  const body: Record<string, unknown> = {};
  const groupName = command.groupName === undefined ? undefined : requiredCommandText(command.groupName, 'group name');
  if (groupName !== undefined) body.groupName = groupName;
  else if (!partial) throw new EnterpriseAdminModelGroupsValidationError('Enter the group name.');
  if (!partial) {
    const groupCode = optionalCommandText(command.groupCode);
    if (groupCode !== undefined && groupCode !== null) body.groupCode = groupCode;
  }
  if (command.groupType !== undefined) {
    if (!(ENTERPRISE_ADMIN_ACCOUNT_GROUP_TYPES as readonly string[]).includes(command.groupType)) {
      throw new EnterpriseAdminModelGroupsValidationError('Choose a supported group type.');
    }
    body.groupType = command.groupType;
  }
  const environment = nonNegativeCommandInteger(command.environment, 'environment');
  if (environment !== undefined) body.environment = environment;
  if (command.modalities !== undefined) {
    for (const modality of command.modalities) {
      if (!(ENTERPRISE_ADMIN_ACCOUNT_GROUP_MODALITIES as readonly string[]).includes(modality)) {
        throw new EnterpriseAdminModelGroupsValidationError('Choose a supported modality.');
      }
    }
    body.modalities = [...command.modalities];
  }
  if (command.supportedVendors !== undefined) {
    const seen = new Set<string>();
    body.supportedVendors = command.supportedVendors.flatMap((vendor) => {
      const normalized = vendor.trim().toLowerCase();
      if (normalized.length === 0 || seen.has(normalized)) return [];
      seen.add(normalized);
      return [normalized];
    });
  }
  const supportedModels = modelEntriesBody(command.supportedModels);
  if (supportedModels !== undefined) body.supportedModels = supportedModels;
  const modelWhitelist = modelEntriesBody(command.modelWhitelist);
  if (modelWhitelist !== undefined) body.modelWhitelist = modelWhitelist;
  const modelBlacklist = modelEntriesBody(command.modelBlacklist);
  if (modelBlacklist !== undefined) body.modelBlacklist = modelBlacklist;
  if (command.routingStrategy !== undefined) {
    if (!(ENTERPRISE_ADMIN_ACCOUNT_GROUP_ROUTING_STRATEGIES as readonly string[]).includes(command.routingStrategy)) {
      throw new EnterpriseAdminModelGroupsValidationError('Choose a supported routing strategy.');
    }
    body.routingStrategy = command.routingStrategy;
  }
  if (command.fallbackMode !== undefined) {
    if (!(ENTERPRISE_ADMIN_ACCOUNT_GROUP_FALLBACK_MODES as readonly string[]).includes(command.fallbackMode)) {
      throw new EnterpriseAdminModelGroupsValidationError('Choose a supported fallback mode.');
    }
    body.fallbackMode = command.fallbackMode;
  }
  const priority = nonNegativeCommandInteger(command.priority, 'priority');
  if (priority !== undefined) body.priority = priority;
  const saleMultiplier = decimalText(command.saleMultiplier, 'sale multiplier');
  if (saleMultiplier !== undefined) body.saleMultiplier = saleMultiplier;
  if (command.tags !== undefined) {
    for (const tag of command.tags) {
      if (!(ENTERPRISE_ADMIN_ACCOUNT_GROUP_TAGS as readonly string[]).includes(tag)) {
        throw new EnterpriseAdminModelGroupsValidationError('Choose a supported tag.');
      }
    }
    body.tags = [...command.tags];
  }
  const description = optionalCommandText(command.description);
  if (description !== undefined) body.description = description;
  if (command.status !== undefined) body.status = statusCode(command.status);
  if (partial && command.isDefault !== undefined) body.isDefault = command.isDefault;
  return body as unknown as CreateUpstreamAccountGroupRequest;
}

function accountBody(command: EnterpriseAdminUpstreamAccountCommand, partial: boolean): CreateUpstreamAccountRequest | UpdateUpstreamAccountRequest {
  const body: Record<string, unknown> = {};
  const accountName = command.accountName === undefined ? undefined : requiredCommandText(command.accountName, 'account name');
  if (accountName !== undefined) body.accountName = accountName;
  else if (!partial) throw new EnterpriseAdminModelGroupsValidationError('Enter the account name.');
  if (!partial) {
    const accountCode = optionalCommandText(command.accountCode);
    if (accountCode !== undefined && accountCode !== null) body.accountCode = accountCode;
  }
  const supplierId = command.supplierId === undefined ? undefined : requiredCommandText(command.supplierId, 'supplier');
  if (supplierId !== undefined) body.supplierId = supplierId;
  else if (!partial) throw new EnterpriseAdminModelGroupsValidationError('Select a supplier.');
  const authMethodCode = command.authMethodCode === undefined ? undefined : requiredCommandText(command.authMethodCode, 'authentication method');
  if (authMethodCode !== undefined) body.authMethodCode = authMethodCode;
  else if (!partial) throw new EnterpriseAdminModelGroupsValidationError('Select an authentication method.');
  if (command.accountType !== undefined) body.accountType = requiredCommandText(command.accountType, 'account type');
  if (command.contractCostMultiplier !== undefined) {
    const multiplier = decimalText(command.contractCostMultiplier, 'cost multiplier');
    if (multiplier !== undefined) body.contractCostMultiplier = multiplier;
  } else if (!partial) {
    body.contractCostMultiplier = '1';
  }
  const quotaLimit = optionalCommandText(command.quotaLimit);
  if (quotaLimit !== undefined) body.quotaLimit = quotaLimit;
  const rpmLimit = optionalCommandText(command.rpmLimit);
  if (rpmLimit !== undefined) body.rpmLimit = rpmLimit;
  if (command.timeoutMs !== undefined) {
    body.timeoutMs = command.timeoutMs === null ? null : nonNegativeCommandInteger(command.timeoutMs, 'timeout');
  }
  if (command.status !== undefined) body.status = statusCode(command.status);
  if (command.mockEnabled !== undefined) body.mockEnabled = command.mockEnabled;
  if (command.billingEnabled !== undefined) body.billingEnabled = command.billingEnabled;
  if (command.organizationId !== undefined) {
    const organizationId = requiredCommandText(command.organizationId, 'organization id');
    if (!/^[1-9][0-9]*$/u.test(organizationId)) {
      throw new EnterpriseAdminModelGroupsValidationError('Enter a positive numeric organization id.');
    }
    body.organizationId = organizationId;
  }
  const defaultBaseUrl = optionalCommandText(command.defaultBaseUrl);
  if (defaultBaseUrl !== undefined) body.defaultBaseUrl = defaultBaseUrl;
  if (!partial && command.apiKey !== undefined && command.apiKey.trim() !== '') body.apiKey = command.apiKey.trim();
  if (command.memberships !== undefined) {
    if (command.memberships.length > ENTERPRISE_ADMIN_MAX_ACCOUNT_GROUPS) {
      throw new EnterpriseAdminModelGroupsValidationError(
        `An account can belong to at most ${ENTERPRISE_ADMIN_MAX_ACCOUNT_GROUPS} account groups.`,
      );
    }
    const seenGroupIds = new Set<string>();
    body.memberships = command.memberships.map((membership) => {
      const groupId = requiredCommandText(membership.groupId, 'account group');
      if (seenGroupIds.has(groupId)) {
        throw new EnterpriseAdminModelGroupsValidationError('An account group can be selected only once.');
      }
      seenGroupIds.add(groupId);
      const priority = nonNegativeCommandInteger(membership.priority, 'membership priority');
      const routingWeight = nonNegativeCommandInteger(membership.routingWeight, 'membership routing weight');
      return {
        groupId,
        ...(membership.enabled !== undefined ? { enabled: membership.enabled } : {}),
        ...(priority !== undefined ? { priority } : {}),
        ...(routingWeight !== undefined ? { routingWeight } : {}),
        ...(membership.supportedModels !== undefined
          ? { supportedModels: modelEntriesBody(membership.supportedModels) ?? [] }
          : {}),
      };
    });
  }
  return body as unknown as CreateUpstreamAccountRequest;
}

function parseModelDiscovery(value: unknown): EnterpriseAdminModelDiscoveryResult {
  if (!isObject(value) || !Array.isArray(value.models)) {
    throw new EnterpriseAdminModelGroupsValidationError('The upstream model discovery response is invalid.');
  }
  const models: string[] = [];
  const seen = new Set<string>();
  for (const entry of value.models) {
    if (typeof entry !== 'string') continue;
    const id = entry.trim();
    if (id.length === 0 || seen.has(id.toLowerCase())) continue;
    seen.add(id.toLowerCase());
    models.push(id);
  }
  if (models.length > 1_000) {
    throw new EnterpriseAdminModelGroupsValidationError('The upstream model discovery response contains too many models.');
  }
  return {
    supplierId: requiredText(value.supplierId, 'discovery.supplierId'),
    supplierCode: requiredText(value.supplierCode, 'discovery.supplierCode'),
    accountId: nullableText(value.accountId),
    authMethodCode: requiredText(value.authMethodCode, 'discovery.authMethodCode'),
    baseUrl: requiredText(value.baseUrl, 'discovery.baseUrl'),
    models,
    statusCode: nonNegativeInteger(value.statusCode, 'discovery.statusCode'),
    latencyMs: requiredText(value.latencyMs, 'discovery.latencyMs'),
    discoveredAt: requiredText(value.discoveredAt, 'discovery.discoveredAt'),
  };
}

function createIdempotencyKey(scope: string): string {
  return `${scope}-${globalThis.crypto.randomUUID()}`;
}

function listParams(query: EnterpriseAdminUpstreamListQuery): { page: number; pageSize: number; q?: string } {
  const keyword = query.keyword?.trim();
  return {
    page: query.page,
    pageSize: query.pageSize,
    ...(keyword !== undefined && keyword.length > 0 ? { q: keyword } : {}),
  };
}

function parseListPage<T>(
  page: unknown,
  query: EnterpriseAdminUpstreamListQuery,
  parseItem: (value: unknown) => T,
): { readonly items: readonly T[]; readonly total: number; readonly page: number; readonly pageSize: number } {
  if (!isObject(page) || !Array.isArray(page.items)) {
    throw new EnterpriseAdminModelGroupsValidationError('The upstream list response is invalid.');
  }
  const pageInfo = parsePageInfo(page.pageInfo, query);
  return {
    items: page.items.map(parseItem),
    total: pageInfo.total,
    page: pageInfo.page,
    pageSize: pageInfo.pageSize,
  };
}

function parseModelProviderGroupI18n(value: unknown): Readonly<Record<string, string>> {
  if (value === undefined || value === null) return {};
  if (!isObject(value)) {
    throw new EnterpriseAdminModelGroupsValidationError('The model provider group localized names are invalid.');
  }
  const entries = Object.entries(value);
  if (entries.length > MAX_PROVIDER_GROUP_I18N_LOCALES) {
    throw new EnterpriseAdminModelGroupsValidationError('The model provider group localized names response is invalid.');
  }
  const result: Record<string, string> = {};
  for (const [locale, text] of entries) {
    if (typeof text !== 'string' || text.trim().length === 0) {
      throw new EnterpriseAdminModelGroupsValidationError('The model provider group localized names response is invalid.');
    }
    result[locale] = text.trim();
  }
  return result;
}

function parseModelProviderGroupName(value: unknown): EnterpriseAdminModelProviderGroupName {
  if (!isObject(value)) {
    throw new EnterpriseAdminModelGroupsValidationError('The model provider group names response is invalid.');
  }
  return {
    providerKey: requiredText(value.providerKey, 'group.providerKey').trim().toLowerCase(),
    displayName: requiredText(value.displayName, 'group.displayName').trim(),
    displayNameI18n: parseModelProviderGroupI18n(value.displayNameI18n),
  };
}

export function parseEnterpriseAdminModelProviderSetting(value: unknown): EnterpriseAdminModelProviderSetting {
  const source = isObject(value) && isObject(value.item) ? value.item : value;
  if (!isObject(source)) {
    throw new EnterpriseAdminModelGroupsValidationError('The model provider settings response is invalid.');
  }
  const strategy = source.downloadStrategy;
  if (strategy !== 'organization_pool' && strategy !== 'per_upstream') {
    throw new EnterpriseAdminModelGroupsValidationError('The model provider download strategy response is invalid.');
  }
  if (source.groups !== undefined && source.groups !== null && !Array.isArray(source.groups)) {
    throw new EnterpriseAdminModelGroupsValidationError('The model provider group names response is invalid.');
  }
  const groups = Array.isArray(source.groups)
    ? source.groups.map(parseModelProviderGroupName)
    : [];
  return { downloadStrategy: strategy, groups };
}

function validateModelProviderGroupCommand(
  groups: readonly EnterpriseAdminModelProviderGroupName[],
): { providerKey: string; displayName: string; displayNameI18n: Record<string, string> }[] {
  if (groups.length > ENTERPRISE_ADMIN_MAX_MODEL_PROVIDER_GROUP_NAMES) {
    throw new EnterpriseAdminModelGroupsValidationError(`Model provider settings support at most ${ENTERPRISE_ADMIN_MAX_MODEL_PROVIDER_GROUP_NAMES} group names.`);
  }
  const seen = new Set<string>();
  return groups.map((group) => {
    const providerKey = requiredCommandText(group.providerKey, 'group providerKey').trim().toLowerCase();
    if (providerKey.length > MAX_PROVIDER_GROUP_KEY_CHARS || !/^[a-z0-9][a-z0-9_-]*$/u.test(providerKey)) {
      throw new EnterpriseAdminModelGroupsValidationError('The model provider group key is invalid.');
    }
    if (seen.has(providerKey)) {
      throw new EnterpriseAdminModelGroupsValidationError(`Duplicate model provider group key: ${providerKey}.`);
    }
    seen.add(providerKey);
    const displayName = requiredCommandText(group.displayName, 'group displayName').trim();
    if (displayName.length > MAX_PROVIDER_GROUP_NAME_CHARS) {
      throw new EnterpriseAdminModelGroupsValidationError('The model provider group display name is too long.');
    }
    const i18nEntries = Object.entries(group.displayNameI18n ?? {});
    if (i18nEntries.length > MAX_PROVIDER_GROUP_I18N_LOCALES) {
      throw new EnterpriseAdminModelGroupsValidationError('Too many localized model provider group names.');
    }
    const displayNameI18n: Record<string, string> = {};
    for (const [rawLocale, rawText] of i18nEntries) {
      const locale = rawLocale.trim();
      if (locale.length === 0
        || locale.length > MAX_PROVIDER_GROUP_LOCALE_CHARS
        || !/^[A-Za-z0-9_-]+$/u.test(locale)) {
        throw new EnterpriseAdminModelGroupsValidationError('The model provider group locale key is invalid.');
      }
      const text = typeof rawText === 'string' ? rawText.trim() : '';
      if (text.length === 0 || text.length > MAX_PROVIDER_GROUP_NAME_CHARS) {
        throw new EnterpriseAdminModelGroupsValidationError('The localized model provider group name is invalid.');
      }
      displayNameI18n[locale] = text;
    }
    return { providerKey, displayName, displayNameI18n };
  });
}

export function createEnterpriseAdminModelGroupsService(apis: EnterpriseAdminModelGroupsApis): EnterpriseAdminModelGroupsService {
  return {
    async listSuppliers(query) {
      return requestGroups(async () => {
        const keyword = query.keyword?.trim();
        const params = {
          ...(keyword !== undefined && keyword.length > 0 ? { q: keyword } : {}),
          page: query.page,
          pageSize: query.pageSize,
          ...(query.supplierType !== undefined ? { supplierType: query.supplierType } : {}),
          ...(query.vendorCode !== undefined && query.vendorCode.trim().length > 0 ? { vendorCode: query.vendorCode.trim() } : {}),
        };
        const page = await apis.suppliers.list(params, query.signal === undefined ? undefined : { signal: query.signal });
        return parseListPage(page, query, parseEnterpriseAdminUpstreamSupplier);
      });
    },

    async createSupplier(command) {
      return requestGroups(async () => {
        const body = supplierBody(command, false) as CreateUpstreamSupplierRequest;
        return parseEnterpriseAdminUpstreamSupplier(await apis.suppliers.create(body, { idempotencyKey: createIdempotencyKey('create-upstream-supplier') }));
      });
    },

    async initializeSuppliers() {
      return requestGroups(async () => {
        const result = await apis.suppliers.initialize();
        if (!isObject(result)) {
          throw new EnterpriseAdminModelGroupsValidationError('The supplier initialization response is invalid.');
        }
        return {
          total: nonNegativeInteger(result.total, 'supplierInitialization.total'),
          created: nonNegativeInteger(result.created, 'supplierInitialization.created'),
          updated: nonNegativeInteger(result.updated, 'supplierInitialization.updated'),
          skipped: nonNegativeInteger(result.skipped, 'supplierInitialization.skipped'),
        };
      });
    },

    async updateSupplier(id, version, command) {
      return requestGroups(async () => {
        const supplierId = requiredCommandText(id, 'supplier id');
        const ifMatch = requiredCommandText(version, 'supplier version');
        const body = supplierBody(command, true) as UpdateUpstreamSupplierRequest;
        if (Object.keys(body).length === 0) {
          throw new EnterpriseAdminModelGroupsValidationError('There are no supplier fields to save.');
        }
        return parseEnterpriseAdminUpstreamSupplier(await apis.suppliers.update(supplierId, body, { ifMatch }));
      });
    },

    async deleteSupplier(id, version) {
      await requestGroups(async () => {
        const supplierId = requiredCommandText(id, 'supplier id');
        const ifMatch = requiredCommandText(version, 'supplier version');
        await apis.suppliers.delete(supplierId, { ifMatch });
      });
    },

    async listAccountGroups(query) {
      return requestGroups(async () => {
        const page = await apis.accountGroups.list(listParams(query), query.signal === undefined ? undefined : { signal: query.signal });
        return parseListPage(page, query, parseEnterpriseAdminAccountGroup);
      });
    },

    async previewOfficialGroups(locale, signal) {
      return requestGroups(async () => {
        const response = await apis.accountGroups.initializeOfficial(
          { dryRun: true, locale: locale.trim().length > 0 ? locale.trim() : 'en-US' },
          signal === undefined ? undefined : { signal },
        );
        return parseEnterpriseAdminOfficialGroupInitialization(response);
      });
    },

    async initializeOfficialGroups(locale) {
      return requestGroups(async () => {
        const response = await apis.accountGroups.initializeOfficial({
          dryRun: false,
          locale: locale.trim().length > 0 ? locale.trim() : 'en-US',
        });
        return parseEnterpriseAdminOfficialGroupInitialization(response);
      });
    },

    async createAccountGroup(command) {
      return requestGroups(async () => {
        const body = accountGroupBody(command, false) as CreateUpstreamAccountGroupRequest;
        return parseEnterpriseAdminAccountGroup(await apis.accountGroups.create(body, { idempotencyKey: createIdempotencyKey('create-upstream-account-group') }));
      });
    },

    async updateAccountGroup(id, version, command) {
      return requestGroups(async () => {
        const groupId = requiredCommandText(id, 'account group id');
        const ifMatch = requiredCommandText(version, 'account group version');
        const body = accountGroupBody(command, true) as UpdateUpstreamAccountGroupRequest;
        if (Object.keys(body).length === 0) {
          throw new EnterpriseAdminModelGroupsValidationError('There are no account group fields to save.');
        }
        return parseEnterpriseAdminAccountGroup(await apis.accountGroups.update(groupId, body, { ifMatch }));
      });
    },

    async deleteAccountGroup(id, version) {
      await requestGroups(async () => {
        const groupId = requiredCommandText(id, 'account group id');
        const ifMatch = requiredCommandText(version, 'account group version');
        await apis.accountGroups.delete(groupId, { ifMatch });
      });
    },

    async listAccounts(query) {
      return requestGroups(async () => {
        const page = await apis.accounts.list(listParams(query), query.signal === undefined ? undefined : { signal: query.signal });
        return parseListPage(page, query, parseEnterpriseAdminUpstreamAccount);
      });
    },

    async createAccount(command) {
      return requestGroups(async () => {
        const body = accountBody(command, false) as CreateUpstreamAccountRequest;
        return parseEnterpriseAdminUpstreamAccount(await apis.accounts.create(body, { idempotencyKey: createIdempotencyKey('create-upstream-account') }));
      });
    },

    async initializeDefaultAccounts(locale) {
      return requestGroups(async () => {
        const response: unknown = await apis.accounts.initializeDefaults({
          locale: locale.trim().length > 0 ? locale.trim() : 'en-US',
        });
        return parseEnterpriseAdminDefaultAccountInitialization(response);
      });
    },

    async updateAccount(id, version, command) {
      return requestGroups(async () => {
        const accountId = requiredCommandText(id, 'account id');
        const ifMatch = requiredCommandText(version, 'account version');
        const body = accountBody(command, true) as UpdateUpstreamAccountRequest;
        if (Object.keys(body).length === 0 && (command.apiKey === undefined || command.apiKey.trim() === '')) {
          throw new EnterpriseAdminModelGroupsValidationError('There are no account fields to save.');
        }
        const updated = parseEnterpriseAdminUpstreamAccount(await apis.accounts.update(accountId, body, { ifMatch }));
        const apiKey = command.apiKey?.trim();
        if (apiKey !== undefined && apiKey !== '') {
          const credential: CreateUpstreamAccountCredentialRequest = {
            credentialName: 'primary',
            secret: apiKey,
            priority: 100,
          };
          await apis.accountCredentials.create(updated.id, credential, { idempotencyKey: createIdempotencyKey('create-upstream-account-credential') });
        }
        return updated;
      });
    },

    async deleteAccount(id, version) {
      await requestGroups(async () => {
        const accountId = requiredCommandText(id, 'account id');
        const ifMatch = requiredCommandText(version, 'account version');
        await apis.accounts.delete(accountId, { ifMatch });
      });
    },

    async verifyAccount(accountId, signal) {
      return requestGroups(async () => {
        const id = requiredCommandText(accountId, 'account id');
        const response: unknown = await apis.accounts.verify(id, {}, signal === undefined ? undefined : { signal });
        return parseAccountVerification(response);
      });
    },

    async listAccountCredentials(accountId, signal) {
      return requestGroups(async () => {
        const id = requiredCommandText(accountId, 'account id');
        const response: unknown = await apis.accountCredentials.list(
          id,
          { page: 1, pageSize: 200 },
          signal === undefined ? undefined : { signal },
        );
        if (!isObject(response) || !Array.isArray(response.items)) {
          throw new EnterpriseAdminModelGroupsValidationError('The upstream account credential list response is invalid.');
        }
        return response.items.map(parseAccountCredential);
      });
    },

    async createAccountCredential(accountId, command) {
      return requestGroups(async () => {
        const id = requiredCommandText(accountId, 'account id');
        const credentialName = requiredCommandText(command.credentialName, 'credential name');
        const secret = requiredCommandText(command.secret, 'credential secret');
        const priority = nonNegativeCommandInteger(command.priority ?? undefined, 'credential priority') ?? 100;
        const expiresAt = command.expiresAt?.trim();
        const body: CreateUpstreamAccountCredentialRequest = {
          credentialName,
          secret,
          priority,
          ...(expiresAt !== undefined && expiresAt.length > 0 ? { expiresAt } : {}),
        };
        const response = await apis.accountCredentials.create(id, body, {
          idempotencyKey: createIdempotencyKey('create-upstream-account-credential'),
        });
        return parseAccountCredential(response);
      });
    },

    async deleteAccountCredential(accountId, credentialId) {
      await requestGroups(async () => {
        const id = requiredCommandText(accountId, 'account id');
        const credential = requiredCommandText(credentialId, 'credential id');
        await apis.accountCredentials.delete(id, credential);
      });
    },

    async reactivateAccountCredential(accountId, credentialId, command) {
      return requestGroups(async () => {
        const id = requiredCommandText(accountId, 'account id');
        const credential = requiredCommandText(credentialId, 'credential id');
        const credentialName = requiredCommandText(command.credentialName, 'credential name');
        const priority = nonNegativeCommandInteger(command.priority ?? undefined, 'credential priority') ?? 100;
        const response = await apis.accountCredentials.reactivate(id, credential, {
          credentialName,
          priority,
        }, {
          idempotencyKey: createIdempotencyKey('reactivate-upstream-account-credential'),
        });
        return parseAccountCredential(response);
      });
    },

    async listAccountResources(accountId, signal) {
      return requestGroups(async () => {
        const id = requiredCommandText(accountId, 'account id');
        const response: unknown = await apis.accountResources.list(
          id,
          signal === undefined ? undefined : { signal },
        );
        if (!isObject(response) || !Array.isArray(response.items)) {
          throw new EnterpriseAdminModelGroupsValidationError('The upstream account resource list response is invalid.');
        }
        return parseAccountResources(response.items);
      });
    },

    async replaceAccountResources(accountId, version, items) {
      return requestGroups(async () => {
        const id = requiredCommandText(accountId, 'account id');
        const ifMatch = requiredCommandText(version, 'account version');
        const body: ReplaceUpstreamAccountResourcesRequest = {
          items: items.map((item) => ({ ...item })),
        };
        const response: unknown = await apis.accountResources.update(id, body, { ifMatch });
        if (!isObject(response) || !Array.isArray(response.items)) {
          throw new EnterpriseAdminModelGroupsValidationError('The upstream account resource update response is invalid.');
        }
        return parseAccountResources(response.items);
      });
    },

    async getResourceCatalog(signal) {
      return requestGroups(async () => {
        const response: unknown = await apis.resourceCatalog.retrieve(
          signal === undefined ? undefined : { signal },
        );
        return parseResourceCatalog(response);
      });
    },

    async listSupplierAuthMethods(supplierId) {
      return requestGroups(async () => {
        const id = requiredCommandText(supplierId, 'supplier id');
        const response: unknown = await apis.supplierAuthMethods.list(id);
        if (!isObject(response) || !Array.isArray(response.items)) {
          throw new EnterpriseAdminModelGroupsValidationError('The supplier authentication method response is invalid.');
        }
        return response.items.map((value): EnterpriseAdminSupplierAuthMethod => {
          if (!isObject(value)) {
            throw new EnterpriseAdminModelGroupsValidationError('The supplier authentication method entry is invalid.');
          }
          const method = value;
          const authType = method.authType === 'bearer_token' || method.authType === 'custom' ? method.authType : 'api_key';
          return {
            id: requiredText(method.id, 'authMethod.id'),
            code: requiredText(method.authMethodCode, 'authMethod.code'),
            name: requiredText(method.authMethodName, 'authMethod.name'),
            type: authType,
            status: optionalInteger(method.status) ?? 1,
          };
        });
      });
    },

    async discoverModels(command) {
      return requestGroups(async () => {
        const supplierId = requiredCommandText(command.supplierId, 'supplier id');
        const authMethodCode = requiredCommandText(command.authMethodCode, 'authentication method');
        const baseUrl = requiredCommandText(command.baseUrl, 'base URL');
        const accountId = command.accountId?.trim();
        const apiKey = command.apiKey?.trim();
        if ((accountId === undefined || accountId.length === 0) && (apiKey === undefined || apiKey.length === 0)) {
          throw new EnterpriseAdminModelGroupsValidationError('Enter the API key before fetching available models.');
        }
        if (command.timeoutMs !== undefined && (!Number.isSafeInteger(command.timeoutMs) || command.timeoutMs < 100 || command.timeoutMs > 30_000)) {
          throw new EnterpriseAdminModelGroupsValidationError('Enter a timeout between 100 and 30000 milliseconds.');
        }
        const response: unknown = await apis.accounts.discoverModels({
          supplierId,
          authMethodCode,
          baseUrl,
          ...(accountId !== undefined && accountId.length > 0 ? { accountId } : {}),
          ...(apiKey !== undefined && apiKey.length > 0 ? { apiKey } : {}),
          ...(command.timeoutMs !== undefined ? { timeoutMs: command.timeoutMs } : {}),
        }, command.signal === undefined ? undefined : { signal: command.signal });
        return parseModelDiscovery(response);
      });
    },

    async listMembers(groupId, signal) {
      return requestGroups(async () => {
        const id = requiredCommandText(groupId, 'account group id');
        const response: unknown = await apis.members.list(id, signal === undefined ? undefined : { signal });
        if (!isObject(response) || !Array.isArray(response.items)) {
          throw new EnterpriseAdminModelGroupsValidationError('The upstream member list response is invalid.');
        }
        return response.items.map(parseEnterpriseAdminAccountGroupMember);
      });
    },

    async replaceMembers(groupId, version, members) {
      return requestGroups(async () => {
        const id = requiredCommandText(groupId, 'account group id');
        const ifMatch = requiredCommandText(version, 'account group version');
        const items = members.map((member) => ({
          accountId: requiredCommandText(member.accountId, 'account id'),
          ...(member.enabled !== undefined ? { enabled: member.enabled } : {}),
          ...(nonNegativeCommandInteger(member.priority, 'member priority') !== undefined
            ? { priority: member.priority }
            : {}),
          ...(nonNegativeCommandInteger(member.routingWeight, 'routing weight') !== undefined
            ? { routingWeight: member.routingWeight }
            : {}),
          ...(member.supportedModels !== undefined
            ? { supportedModels: modelEntriesBody(member.supportedModels) ?? [] }
            : {}),
        }));
        const response: unknown = await apis.members.update(id, { items }, { ifMatch });
        if (!isObject(response) || !Array.isArray(response.items)) {
          throw new EnterpriseAdminModelGroupsValidationError('The upstream member update response is invalid.');
        }
        return response.items.map(parseEnterpriseAdminAccountGroupMember);
      });
    },

    async previewGroupModels(groupType, vendorCodes) {
      return requestGroups(async () => {
        const response = await apis.accountGroups.initializationPreview({
          groupType,
          vendorCodes: [...new Set(vendorCodes.map((code) => code.trim().toLowerCase()).filter(Boolean))],
        });
        if (!isObject(response) || !Array.isArray(response.models)) {
          throw new EnterpriseAdminModelGroupsValidationError('The upstream model preview response is invalid.');
        }
        return parseModelEntries(response.models);
      });
    },

    async listGroupPrices(groupId, signal) {
      return requestGroups(async () => {
        const id = requiredCommandText(groupId, 'account group id');
        const response: unknown = await apis.prices.list(id, signal === undefined ? undefined : { signal });
        if (!isObject(response) || !Array.isArray(response.items)) {
          throw new EnterpriseAdminModelGroupsValidationError('The upstream group price list response is invalid.');
        }
        return response.items as readonly UpstreamAccountGroupResourcePrice[];
      });
    },

    async replaceGroupPrices(groupId, version, items) {
      await requestGroups(async () => {
        const id = requiredCommandText(groupId, 'account group id');
        const ifMatch = requiredCommandText(version, 'account group version');
        await apis.prices.update(id, { items: [...items] }, { ifMatch });
      });
    },

    async listGroupTags(signal) {
      return requestGroups(async () => {
        const response: unknown = await apis.groupTags.list({ includeDisabled: true }, signal === undefined ? undefined : { signal });
        if (!isObject(response) || !Array.isArray(response.items)) {
          throw new EnterpriseAdminModelGroupsValidationError('The upstream group tag list response is invalid.');
        }
        return response.items.map(parseEnterpriseAdminAccountGroupTagOption);
      });
    },

    async listOfficialRates(signal) {
      return requestGroups(async () => {
        const response: unknown = await apis.officialRates.list({ page: 1, pageSize: 200 }, signal === undefined ? undefined : { signal });
        if (!isObject(response) || !Array.isArray(response.items)) {
          throw new EnterpriseAdminModelGroupsValidationError('The upstream official rate list response is invalid.');
        }
        return response.items as readonly OfficialPricingRate[];
      });
    },

    async listResourceVendors(signal) {
      return requestGroups(async () => {
        const response: unknown = await apis.resourceCatalog.retrieve(signal === undefined ? undefined : { signal });
        if (!isObject(response) || !Array.isArray(response.resources)) {
          throw new EnterpriseAdminModelGroupsValidationError('The upstream resource catalog response is invalid.');
        }
        const vendors = new Map<string, EnterpriseAdminResourceVendor>();
        for (const resource of response.resources) {
          if (!isObject(resource) || resource.resourceType !== 'vendor') continue;
          const code = typeof resource.vendorCode === 'string' ? resource.vendorCode.trim() : '';
          if (code === '') continue;
          const label = typeof resource.displayName === 'string' && resource.displayName.trim() !== ''
            ? resource.displayName.trim()
            : code;
          vendors.set(code.toLowerCase(), { code, label });
        }
        return [...vendors.values()].sort((left, right) => left.label.localeCompare(right.label));
      });
    },

    async getModelProviderSettings(signal) {
      return requestGroups(async () => {
        const settings = apis.providerSettings;
        if (settings === undefined) {
          throw new EnterpriseAdminModelGroupsValidationError('The model provider settings service is unavailable.');
        }
        const result: unknown = await settings.retrieve(signal === undefined ? undefined : { signal });
        return parseEnterpriseAdminModelProviderSetting(result);
      });
    },

    async updateModelProviderSettings(strategy, groups, signal) {
      return requestGroups(async () => {
        const settings = apis.providerSettings;
        if (settings === undefined) {
          throw new EnterpriseAdminModelGroupsValidationError('The model provider settings service is unavailable.');
        }
        if (!ENTERPRISE_ADMIN_MODEL_DOWNLOAD_STRATEGIES.includes(strategy)) {
          throw new EnterpriseAdminModelGroupsValidationError('The model provider download strategy is invalid.');
        }
        const result: unknown = await settings.update(
          {
            downloadStrategy: strategy,
            ...(groups === undefined ? {} : { groups: validateModelProviderGroupCommand(groups) }),
          },
          signal === undefined ? undefined : { signal },
        );
        return parseEnterpriseAdminModelProviderSetting(result);
      });
    },

    async getRelayRechargeOverview(supplierId, signal) {
      return requestGroups(async () => {
        const id = requiredCommandText(supplierId, 'supplier id');
        return apis.supplierRecharge.retrieve(id, signal === undefined ? undefined : { signal });
      });
    },

    async createRelayRechargeOrder(supplierId, input) {
      return requestGroups(async () => {
        const id = requiredCommandText(supplierId, 'supplier id');
        return apis.supplierRecharge.orders.create(id, input, {
          idempotencyKey: createIdempotencyKey('relay-recharge-order'),
        });
      });
    },

    async getRelayRechargeOrder(supplierId, orderId) {
      return requestGroups(async () => {
        const id = requiredCommandText(supplierId, 'supplier id');
        const order = requiredCommandText(orderId, 'recharge order id');
        return apis.supplierRecharge.orders.retrieve(id, order);
      });
    },

    async redeemRelayCoupon(supplierId, command) {
      return requestGroups(async () => {
        const id = requiredCommandText(supplierId, 'supplier id');
        const couponCode = requiredCommandText(command.couponCode, 'coupon code');
        const cityCode = command.cityCode?.trim();
        const body: RedeemUpstreamSupplierRechargeCouponRequest = {
          couponCode,
          ...(cityCode !== undefined && cityCode.length > 0 ? { cityCode } : {}),
        };
        return apis.supplierRecharge.coupons.redeem(id, body, {
          idempotencyKey: createIdempotencyKey('relay-recharge-coupon'),
        });
      });
    },

    async listRelaySubscriptionPlans(supplierId, signal) {
      return requestGroups(async () => {
        const id = requiredCommandText(supplierId, 'supplier id');
        return apis.supplierRecharge.subscriptions.plans.retrieve(
          id,
          signal === undefined ? undefined : { signal },
        );
      });
    },

    async createRelaySubscriptionOrder(supplierId, command) {
      return requestGroups(async () => {
        const id = requiredCommandText(supplierId, 'supplier id');
        const packageId = requiredCommandText(command.packageId, 'subscription package id');
        const quantity = command.quantity?.trim();
        const paymentMethod = command.paymentMethod?.trim();
        const paymentProduct = command.paymentProduct?.trim();
        const body: CreateUpstreamSupplierRechargeSubscriptionOrderRequest = {
          packageId,
          ...(command.action === undefined ? {} : { action: command.action }),
          ...(quantity !== undefined && quantity.length > 0 ? { quantity } : {}),
          ...(paymentMethod !== undefined && paymentMethod.length > 0 ? { paymentMethod } : {}),
          ...(paymentProduct !== undefined && paymentProduct.length > 0 ? { paymentProduct } : {}),
        };
        return apis.supplierRecharge.subscriptions.orders.create(id, body, {
          idempotencyKey: createIdempotencyKey('relay-recharge-subscription'),
        });
      });
    },

    async getRelaySubscriptionOrder(supplierId, orderId) {
      return requestGroups(async () => {
        const id = requiredCommandText(supplierId, 'supplier id');
        const order = requiredCommandText(orderId, 'subscription order id');
        return apis.supplierRecharge.subscriptions.orders.retrieve(id, order);
      });
    },
  };
}
