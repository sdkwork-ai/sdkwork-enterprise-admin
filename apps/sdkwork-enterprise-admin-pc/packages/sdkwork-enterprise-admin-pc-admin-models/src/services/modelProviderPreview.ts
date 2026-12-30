import {
  ENTERPRISE_ADMIN_ORGANIZATION_POOL_PROVIDER_KEY,
  type EnterpriseAdminAccountMembership,
  type EnterpriseAdminModelDownloadStrategy,
  type EnterpriseAdminModelProviderGroupName,
  type EnterpriseAdminSupplierModelEntry,
  type EnterpriseAdminUpstreamAccount,
  type EnterpriseAdminUpstreamAccountGroup,
  type EnterpriseAdminUpstreamSupplier,
} from './enterpriseAdminModelGroupsService.ts';

/**
 * Client-side mirror of the Cloud Router client model-provider projection
 * (`sdkwork-cloudrouter` `app_model_provider_config_store.rs`), restricted to
 * models that are actually routable for the organization:
 *
 *   - a supplier is exposed only while it is enabled and has at least one
 *     active account with a configured credential (`hasActiveCredential`) whose
 *     most recent test passed (`testPassed`) and that belongs to an active
 *     account group through an enabled membership;
 *   - a group without any eligible account, or whose accounts have none that
 *     passed the account test, contributes no models even when the group
 *     declares a supported-model list;
 *   - a valid group's models are its membership declaration (when configured),
 *     otherwise the group allow-list (`modelWhitelist`, falling back to the
 *     legacy `supportedModels`); an empty declaration means the group is
 *     unrestricted and inherits the supplier allow-list or the published model
 *     catalog for the supplier's declared vendors;
 *   - the group deny-list, supplier allow-list and supplier deny-list apply as
 *     filters on top of that union;
 *   - every provider is capped at 1,000 models and the document at 64
 *     providers.
 *
 * The preview is computed from the organization-scoped data this console can
 * read; the server additionally layers the tenant-level (`organization_id = 0`)
 * base tier underneath the organization providers for organization logins.
 */

/** Mirrors `MAX_PROVIDERS` in the server projection. */
export const ENTERPRISE_ADMIN_MAX_PREVIEW_PROVIDERS = 64;
/** Mirrors `MAX_PROVIDER_MODELS` in the server projection. */
export const ENTERPRISE_ADMIN_MAX_PREVIEW_PROVIDER_MODELS = 1000;

export interface ModelProviderPreviewModel {
  readonly id: string;
  readonly name: string;
}

export interface ModelProviderPreviewProvider {
  readonly id: string;
  readonly name: string;
  readonly models: readonly ModelProviderPreviewModel[];
}

export interface ModelProviderPreviewCatalogModel {
  readonly vendorCode: string;
  readonly model: string;
  /** Catalog display name; empty falls back to the model id. */
  readonly displayName?: string;
}

export interface ModelProviderPreviewInput {
  readonly strategy: EnterpriseAdminModelDownloadStrategy;
  readonly suppliers: readonly EnterpriseAdminUpstreamSupplier[];
  readonly accounts: readonly EnterpriseAdminUpstreamAccount[];
  readonly groups: readonly EnterpriseAdminUpstreamAccountGroup[];
  readonly catalog: readonly ModelProviderPreviewCatalogModel[];
  /** Provider id used by the organization-level pool (`organizationId`). */
  readonly poolId: string;
  /** Provider display name used by the organization-level pool when no override exists. */
  readonly poolName: string;
  /** Customized per-group display names (base + localized map). */
  readonly groupNames?: readonly EnterpriseAdminModelProviderGroupName[];
  /** Console locale used to pick a localized group name when present. */
  readonly locale?: string;
}

function normalizedProviderKey(value: string): string {
  return value.trim().toLowerCase();
}

function localeCandidates(locale: string | undefined): readonly string[] {
  const trimmed = locale?.trim() ?? '';
  if (trimmed.length === 0) return [];
  const candidates = [trimmed];
  const primary = trimmed.split(/[-_]/u)[0];
  if (primary !== undefined && primary.length > 0 && primary.toLowerCase() !== trimmed.toLowerCase()) {
    candidates.push(primary);
  }
  return candidates;
}

function resolveGroupDisplayName(
  group: EnterpriseAdminModelProviderGroupName | undefined,
  locale: string | undefined,
  fallback: string,
): string {
  if (group === undefined) return fallback;
  const entries = Object.entries(group.displayNameI18n);
  for (const candidate of localeCandidates(locale)) {
    const exact = entries.find(([key]) => key.toLowerCase() === candidate.toLowerCase());
    const text = exact?.[1].trim();
    if (text !== undefined && text.length > 0) return text;
  }
  const base = group.displayName.trim();
  if (base.length > 0) return base;
  return fallback;
}

interface CanonicalEntry {
  readonly vendorCode: string;
  readonly models: string[];
}

interface ResolvedModel {
  readonly id: string;
  readonly name: string;
  readonly vendorCode: string;
  readonly modelId: string;
}

function normalizeVendorCode(value: string): string {
  return value.trim().toLowerCase();
}

function pushModel(models: string[], model: string): void {
  if (model.length === 0) return;
  if (models.some((existing) => existing.toLowerCase() === model.toLowerCase())) return;
  models.push(model);
}

function mergeEntry(target: CanonicalEntry[], entry: CanonicalEntry): void {
  if (entry.vendorCode.length === 0) return;
  const existing = target.find((candidate) => candidate.vendorCode === entry.vendorCode);
  if (existing === undefined) {
    target.push({ vendorCode: entry.vendorCode, models: [...entry.models] });
    return;
  }
  if (existing.models.length === 0) return;
  if (entry.models.length === 0) {
    existing.models.length = 0;
    return;
  }
  for (const model of entry.models) pushModel(existing.models, model);
}

/** Canonicalizes vendor/model entries like the server's `canonical_entries`. */
function canonicalEntries(entries: readonly EnterpriseAdminSupplierModelEntry[]): CanonicalEntry[] {
  const canonical: CanonicalEntry[] = [];
  for (const entry of entries) {
    const vendorCode = normalizeVendorCode(entry.vendorCode);
    if (vendorCode.length === 0) continue;
    const models: string[] = [];
    for (const rawModel of entry.models) {
      pushModel(models, rawModel.trim());
    }
    mergeEntry(canonical, { vendorCode, models });
  }
  return canonical;
}

function entryExcludesModel(entries: readonly CanonicalEntry[], vendorCode: string, modelId: string): boolean {
  return entries.some((entry) => (
    entry.vendorCode === vendorCode
    && (entry.models.length === 0
      || entry.models.some((candidate) => candidate.toLowerCase() === modelId.toLowerCase()))
  ));
}

function entryAllowsModel(entries: readonly CanonicalEntry[], vendorCode: string, modelId: string): boolean {
  if (entries.length === 0) return true;
  return entries.some((entry) => (
    entry.vendorCode === vendorCode
    && (entry.models.length === 0
      || entry.models.some((candidate) => candidate.toLowerCase() === modelId.toLowerCase()))
  ));
}

function supplierLabel(supplier: EnterpriseAdminUpstreamSupplier): string {
  return supplier.displayName.trim().length > 0
    ? supplier.displayName
    : supplier.supplierName.trim().length > 0
      ? supplier.supplierName
      : supplier.supplierCode;
}

function declaredVendorCodes(supplier: EnterpriseAdminUpstreamSupplier): readonly string[] {
  const codes: string[] = [];
  const add = (value: string | null | undefined): void => {
    const code = normalizeVendorCode(value ?? '');
    if (code.length > 0 && !codes.includes(code)) codes.push(code);
  };
  add(supplier.defaultVendorCode);
  for (const code of supplier.supportedVendorCodes) add(code);
  if (codes.length === 0) {
    const fallback = normalizeVendorCode(supplier.supplierCode);
    if (fallback.length > 0) codes.push(fallback);
  }
  return codes;
}

/**
 * An account is eligible for routing only while it is enabled and has a
 * successfully configured credential. Older/structural responses without the
 * credential flag keep the historical enabled-account behavior, but an empty
 * auth method always disqualifies the account.
 */
function accountPassedTest(account: EnterpriseAdminUpstreamAccount): boolean {
  if (typeof account.testPassed === 'boolean') return account.testPassed;
  return account.healthStatus === 1;
}

function accountIsRoutable(account: EnterpriseAdminUpstreamAccount): boolean {
  return account.status === 'active'
    && account.authMethodCode.trim().length > 0
    && account.hasActiveCredential !== false
    && accountPassedTest(account);
}

/** Prefer embedded memberships; legacy responses may only carry `groupIds`. */
function accountMemberships(account: EnterpriseAdminUpstreamAccount): readonly EnterpriseAdminAccountMembership[] {
  if (account.memberships.length > 0) return account.memberships;
  const seen = new Set<string>();
  const legacy: EnterpriseAdminAccountMembership[] = [];
  for (const groupId of account.groupIds) {
    if (groupId.trim().length === 0 || seen.has(groupId)) continue;
    seen.add(groupId);
    legacy.push({
      id: `legacy-${account.id}-${groupId}`,
      accountGroupId: groupId,
      enabled: true,
      priority: 0,
      routingWeight: 0,
      status: 1,
      supportedModels: [],
    });
  }
  return legacy;
}

/** Group-level allow-list: the explicit whitelist wins, legacy declarations follow. */
function groupAllowEntries(group: EnterpriseAdminUpstreamAccountGroup): readonly EnterpriseAdminSupplierModelEntry[] {
  return group.modelWhitelist.length > 0 ? group.modelWhitelist : group.supportedModels;
}

function catalogByVendor(
  catalog: readonly ModelProviderPreviewCatalogModel[],
): ReadonlyMap<string, readonly ModelProviderPreviewCatalogModel[]> {
  const map = new Map<string, ModelProviderPreviewCatalogModel[]>();
  for (const model of catalog) {
    const vendorCode = normalizeVendorCode(model.vendorCode);
    const modelId = model.model.trim();
    if (vendorCode.length === 0 || modelId.length === 0) continue;
    const bucket = map.get(vendorCode);
    if (bucket === undefined) map.set(vendorCode, [{ ...model, vendorCode, model: modelId }]);
    else if (!bucket.some((existing) => existing.model.toLowerCase() === modelId.toLowerCase())) {
      bucket.push({ ...model, vendorCode, model: modelId });
    }
  }
  return map;
}

function resolvedModelId(vendorCode: string, modelId: string): string {
  return modelId.includes('/') ? modelId : `${vendorCode}/${modelId}`;
}

function resolveSupplierModels(
  supplier: EnterpriseAdminUpstreamSupplier,
  routableAccounts: readonly EnterpriseAdminUpstreamAccount[],
  groupsById: ReadonlyMap<string, EnterpriseAdminUpstreamAccountGroup>,
  catalog: ReadonlyMap<string, readonly ModelProviderPreviewCatalogModel[]>,
): readonly ModelProviderPreviewModel[] {
  const supplierAllow = canonicalEntries(supplier.modelWhitelist);
  const supplierDeny = canonicalEntries(supplier.modelBlacklist);
  const models = new Map<string, ResolvedModel>();
  const insert = (vendorCode: string, modelId: string, displayName: string | undefined): void => {
    const normalizedVendor = normalizeVendorCode(vendorCode);
    const trimmedModel = modelId.trim();
    if (normalizedVendor.length === 0 || trimmedModel.length === 0) return;
    if (entryExcludesModel(supplierDeny, normalizedVendor, trimmedModel)) return;
    if (!entryAllowsModel(supplierAllow, normalizedVendor, trimmedModel)) return;
    const id = resolvedModelId(normalizedVendor, trimmedModel);
    if (models.has(id)) return;
    const name = displayName?.trim();
    models.set(id, {
      id,
      name: name !== undefined && name.length > 0 ? name : trimmedModel,
      vendorCode: normalizedVendor,
      modelId: trimmedModel,
    });
  };
  const insertCatalogVendor = (vendorCode: string, deny: readonly CanonicalEntry[]): void => {
    for (const catalogModel of catalog.get(vendorCode) ?? []) {
      if (entryExcludesModel(deny, vendorCode, catalogModel.model)) continue;
      insert(vendorCode, catalogModel.model, catalogModel.displayName);
    }
  };
  const insertEntries = (entries: readonly CanonicalEntry[], deny: readonly CanonicalEntry[]): void => {
    for (const entry of entries) {
      if (entry.models.length === 0) insertCatalogVendor(entry.vendorCode, deny);
      else {
        for (const model of entry.models) {
          if (entryExcludesModel(deny, entry.vendorCode, model)) continue;
          insert(entry.vendorCode, model, undefined);
        }
      }
    }
  };

  let hasValidGroup = false;
  const unrestrictedSources: CanonicalEntry[][] = [];
  const restrictedSources: { entries: CanonicalEntry[]; deny: CanonicalEntry[] }[] = [];

  for (const account of routableAccounts) {
    for (const membership of accountMemberships(account)) {
      if (!membership.enabled || membership.status !== 1) continue;
      const group = groupsById.get(membership.accountGroupId);
      if (group === undefined || group.status !== 'active') continue;
      hasValidGroup = true;
      const deny = canonicalEntries(group.modelBlacklist);
      const declared = membership.supportedModels.length > 0
        ? membership.supportedModels
        : groupAllowEntries(group);
      const entries = canonicalEntries(declared);
      if (entries.length === 0) {
        unrestrictedSources.push(deny);
        continue;
      }
      restrictedSources.push({ entries, deny });
    }
  }

  if (!hasValidGroup) return [];

  for (const deny of unrestrictedSources) {
    if (supplierAllow.length > 0) {
      insertEntries(supplierAllow, deny);
    } else {
      for (const vendorCode of declaredVendorCodes(supplier)) insertCatalogVendor(vendorCode, deny);
    }
  }
  for (const source of restrictedSources) {
    insertEntries(source.entries, source.deny);
  }

  const allowed = [...models.values()];
  allowed.sort((left, right) => (left.id < right.id ? -1 : left.id > right.id ? 1 : 0));
  return allowed
    .slice(0, ENTERPRISE_ADMIN_MAX_PREVIEW_PROVIDER_MODELS)
    .map((model) => ({ id: model.id, name: model.name }));
}

/** Projects the organization's enabled upstreams into the previewed model selector. */
export function buildModelProviderPreview(input: ModelProviderPreviewInput): readonly ModelProviderPreviewProvider[] {
  const groupNamesByKey = new Map(
    (input.groupNames ?? []).map((group) => [normalizedProviderKey(group.providerKey), group]),
  );
  const groupsById = new Map(input.groups.map((group) => [group.id, group]));
  const routableAccountsBySupplier = new Map<string, EnterpriseAdminUpstreamAccount[]>();
  for (const account of input.accounts) {
    if (!accountIsRoutable(account)) continue;
    const bucket = routableAccountsBySupplier.get(account.supplierId);
    if (bucket === undefined) routableAccountsBySupplier.set(account.supplierId, [account]);
    else bucket.push(account);
  }
  const catalog = catalogByVendor(input.catalog);
  const providers = input.suppliers
    .filter((supplier) => supplier.status === 'active' && routableAccountsBySupplier.has(supplier.id))
    .sort((left, right) => left.sortOrder - right.sortOrder || (left.id < right.id ? -1 : left.id > right.id ? 1 : 0))
    .slice(0, ENTERPRISE_ADMIN_MAX_PREVIEW_PROVIDERS)
    .map((supplier) => {
      const providerCode = supplier.supplierCode.trim();
      const fallbackLabel = supplierLabel(supplier);
      return {
        id: providerCode.length > 0 ? providerCode : `upstream-${supplier.id}`,
        name: resolveGroupDisplayName(
          groupNamesByKey.get(normalizedProviderKey(providerCode)),
          input.locale,
          fallbackLabel,
        ),
        models: resolveSupplierModels(
          supplier,
          routableAccountsBySupplier.get(supplier.id) ?? [],
          groupsById,
          catalog,
        ),
      };
    })
    .filter((provider) => provider.models.length > 0);
  if (input.strategy === 'per_upstream') return providers;
  if (providers.length === 0) return [];
  const merged = new Map<string, ModelProviderPreviewModel>();
  for (const provider of providers) {
    for (const model of provider.models) {
      if (!merged.has(model.id)) merged.set(model.id, model);
    }
  }
  return [{
    id: input.poolId.trim().length > 0 ? input.poolId.trim() : 'organization',
    name: resolveGroupDisplayName(
      groupNamesByKey.get(ENTERPRISE_ADMIN_ORGANIZATION_POOL_PROVIDER_KEY),
      input.locale,
      input.poolName,
    ),
    models: [...merged.values()],
  }];
}
