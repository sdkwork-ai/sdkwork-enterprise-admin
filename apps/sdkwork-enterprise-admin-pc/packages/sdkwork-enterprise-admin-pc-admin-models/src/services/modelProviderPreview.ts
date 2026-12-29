import type {
  EnterpriseAdminModelDownloadStrategy,
  EnterpriseAdminSupplierModelEntry,
  EnterpriseAdminUpstreamAccount,
  EnterpriseAdminUpstreamAccountGroup,
  EnterpriseAdminUpstreamSupplier,
} from './enterpriseAdminModelGroupsService.ts';

/**
 * Client-side mirror of the Cloud Router app-api model-provider projection
 * (`sdkwork-cloudrouter` `app_model_provider_config_store.rs`).
 *
 * The server derives the client provider document from the organization's
 * active upstream suppliers:
 *   - a supplier is exposed only while it is enabled and has at least one
 *     enabled upstream account;
 *   - its models come from the supplier allow-list (`modelWhitelist`) when one
 *     is configured, otherwise from the active account-group / membership
 *     declarations (`member.supportedModels` falling back to
 *     `group.supportedModels`), and finally from the published model catalog
 *     for the supplier's declared vendors;
 *   - the supplier deny-list (`modelBlacklist`) applies last;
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
  /** Provider display name used by the organization-level pool. */
  readonly poolName: string;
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

function mergeDeclaredEntries(
  target: CanonicalEntry[],
  entries: readonly EnterpriseAdminSupplierModelEntry[],
): void {
  for (const entry of canonicalEntries(entries)) mergeEntry(target, entry);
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

function groupDeclaredEntries(
  activeAccounts: readonly EnterpriseAdminUpstreamAccount[],
  groupsById: ReadonlyMap<string, EnterpriseAdminUpstreamAccountGroup>,
): CanonicalEntry[] {
  const entries: CanonicalEntry[] = [];
  for (const account of activeAccounts) {
    for (const membership of account.memberships) {
      if (!membership.enabled || membership.status !== 1) continue;
      const group = groupsById.get(membership.accountGroupId);
      if (group === undefined || group.status !== 'active') continue;
      const selected = membership.supportedModels.length > 0
        ? membership.supportedModels
        : group.supportedModels;
      mergeDeclaredEntries(entries, selected);
    }
  }
  return entries;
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
  activeAccounts: readonly EnterpriseAdminUpstreamAccount[],
  groupsById: ReadonlyMap<string, EnterpriseAdminUpstreamAccountGroup>,
  catalog: ReadonlyMap<string, readonly ModelProviderPreviewCatalogModel[]>,
): readonly ModelProviderPreviewModel[] {
  let entries = canonicalEntries(supplier.modelWhitelist);
  if (entries.length === 0) {
    entries = groupDeclaredEntries(activeAccounts, groupsById);
  }
  if (entries.length === 0) {
    entries = declaredVendorCodes(supplier).map((vendorCode) => ({ vendorCode, models: [] }));
  }
  const models = new Map<string, ResolvedModel>();
  const insert = (vendorCode: string, modelId: string, displayName: string | undefined): void => {
    const id = resolvedModelId(vendorCode, modelId);
    if (models.has(id)) return;
    const name = displayName?.trim();
    models.set(id, {
      id,
      name: name !== undefined && name.length > 0 ? name : modelId,
      vendorCode,
      modelId,
    });
  };
  for (const entry of entries) {
    if (entry.models.length === 0) {
      for (const catalogModel of catalog.get(entry.vendorCode) ?? []) {
        insert(entry.vendorCode, catalogModel.model, catalogModel.displayName);
      }
    } else {
      for (const model of entry.models) insert(entry.vendorCode, model, undefined);
    }
  }
  const deny = canonicalEntries(supplier.modelBlacklist);
  const allowed = [...models.values()].filter((model) => !deny.some((entry) => (
    entry.vendorCode === model.vendorCode
    && (entry.models.length === 0
      || entry.models.some((candidate) => candidate.toLowerCase() === model.modelId.toLowerCase()))
  )));
  allowed.sort((left, right) => (left.id < right.id ? -1 : left.id > right.id ? 1 : 0));
  return allowed
    .slice(0, ENTERPRISE_ADMIN_MAX_PREVIEW_PROVIDER_MODELS)
    .map((model) => ({ id: model.id, name: model.name }));
}

/** Projects the organization's enabled upstreams into the previewed model selector. */
export function buildModelProviderPreview(input: ModelProviderPreviewInput): readonly ModelProviderPreviewProvider[] {
  const groupsById = new Map(input.groups.map((group) => [group.id, group]));
  const activeAccountsBySupplier = new Map<string, EnterpriseAdminUpstreamAccount[]>();
  for (const account of input.accounts) {
    if (account.status !== 'active') continue;
    const bucket = activeAccountsBySupplier.get(account.supplierId);
    if (bucket === undefined) activeAccountsBySupplier.set(account.supplierId, [account]);
    else bucket.push(account);
  }
  const catalog = catalogByVendor(input.catalog);
  const providers = input.suppliers
    .filter((supplier) => supplier.status === 'active' && activeAccountsBySupplier.has(supplier.id))
    .sort((left, right) => left.sortOrder - right.sortOrder || (left.id < right.id ? -1 : left.id > right.id ? 1 : 0))
    .slice(0, ENTERPRISE_ADMIN_MAX_PREVIEW_PROVIDERS)
    .map((supplier) => {
      const providerCode = supplier.supplierCode.trim();
      return {
        id: providerCode.length > 0 ? providerCode : `upstream-${supplier.id}`,
        name: supplierLabel(supplier),
        models: resolveSupplierModels(
          supplier,
          activeAccountsBySupplier.get(supplier.id) ?? [],
          groupsById,
          catalog,
        ),
      };
    });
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
    name: input.poolName,
    models: [...merged.values()],
  }];
}
