import type { SdkworkBackendClient } from '@sdkwork/skills-backend-sdk';

export type EnterpriseSkillPackageStatus = 'draft' | 'active' | 'disabled' | 'archived' | 'deleted';
export type EnterpriseSkillPackageVisibility = 'private' | 'tenant' | 'organization' | 'public';
export type EnterpriseSkillCategoryType = 'skill_market' | 'skills_collection';
export type EnterpriseSkillArtifactStatus = 'draft' | 'published' | 'yanked';
export type EnterpriseSkillInvocationKind = 'local-workflow' | 'process-adapter' | 'mcp-tool' | 'kernel-provider';

/** Console projection of a managed enterprise skill package. */
export interface EnterpriseSkillPackage {
  readonly id: string;
  readonly code: string;
  readonly skillKey: string;
  readonly packageKey: string;
  readonly name: string;
  readonly summary: string;
  readonly description: string;
  readonly categories: readonly string[];
  readonly tags: readonly string[];
  readonly allowedRoleCodes: readonly string[];
  readonly status: EnterpriseSkillPackageStatus;
  readonly visibility: EnterpriseSkillPackageVisibility;
  readonly featured: boolean;
  readonly sortWeight: number;
  readonly version: string;
  readonly ownerUserId: string;
  readonly createdAt: string;
  readonly updatedAt: string;
}

/** Console projection of a skill category used to filter the package list. */
export interface EnterpriseSkillCategory {
  readonly id: string;
  readonly code: string;
  readonly name: string;
  readonly categoryType: EnterpriseSkillCategoryType;
  readonly parentId: string | null;
  readonly sortOrder: number;
  readonly visible: boolean;
  readonly active: boolean;
}

/** Console projection of one published package artifact version. */
export interface EnterpriseSkillArtifact {
  readonly id: string;
  readonly versionLabel: string;
  readonly invocationKind: EnterpriseSkillInvocationKind;
  readonly entrypoint: string;
  readonly status: EnterpriseSkillArtifactStatus;
  readonly capabilityKeys: readonly string[];
  readonly publishedAt: string | null;
  readonly createdAt: string;
}

export interface EnterpriseAdminSkillsListQuery {
  readonly page: number;
  readonly pageSize: number;
  readonly keyword?: string;
  readonly categoryCode?: string;
  readonly signal?: AbortSignal;
}

export interface EnterpriseAdminSkillsPage {
  readonly items: readonly EnterpriseSkillPackage[];
  readonly total: number;
  readonly page: number;
  readonly pageSize: number;
}

/**
 * Structural slice of the generated skills backend client consumed by this package.
 * The composition root supplies the `SdkworkBackendClient.skills` surface.
 */
export interface EnterpriseAdminSkillsApis {
  readonly packages: Pick<
    SdkworkBackendClient['skills']['skillPackages'],
    'list' | 'retrieve' | 'update' | 'delete'
  > & {
    readonly artifacts: Pick<SdkworkBackendClient['skills']['skillPackages']['artifacts'], 'list'>;
  };
  readonly categories: Pick<SdkworkBackendClient['skills']['skillCategories'], 'list'>;
}

export interface EnterpriseAdminSkillsService {
  listPackages(query: EnterpriseAdminSkillsListQuery): Promise<EnterpriseAdminSkillsPage>;
  listCategories(signal?: AbortSignal): Promise<readonly EnterpriseSkillCategory[]>;
  listArtifacts(packageId: string, signal?: AbortSignal): Promise<readonly EnterpriseSkillArtifact[]>;
  updatePackageStatus(packageId: string, status: EnterpriseSkillPackageStatus): Promise<EnterpriseSkillPackage>;
  deletePackage(packageId: string): Promise<void>;
}

export type EnterpriseAdminSkillsServiceErrorCode =
  | 'AUTH_REQUIRED'
  | 'PERMISSION_DENIED'
  | 'NOT_FOUND'
  | 'VALIDATION_FAILED'
  | 'CONFLICT'
  | 'NETWORK_FAILED'
  | 'TIMEOUT'
  | 'SERVER_FAILED';

export class EnterpriseAdminSkillsValidationError extends Error {
  readonly code = 'ENTERPRISE_ADMIN_SKILLS_VALIDATION_ERROR' as const;

  constructor(message: string) {
    super(message);
    this.name = 'EnterpriseAdminSkillsValidationError';
  }
}

export class EnterpriseAdminSkillsServiceError extends Error {
  readonly code: EnterpriseAdminSkillsServiceErrorCode;

  constructor(code: EnterpriseAdminSkillsServiceErrorCode, message: string, cause: unknown) {
    super(message, { cause });
    this.name = 'EnterpriseAdminSkillsServiceError';
    this.code = code;
  }
}

function isObject(value: unknown): value is Readonly<Record<string, unknown>> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function requiredText(value: unknown, field: string): string {
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new EnterpriseAdminSkillsValidationError(`The skill service response is missing the required field: ${field}.`);
  }
  return value;
}

function optionalText(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

function optionalBoolean(value: unknown, fallback = false): boolean {
  return typeof value === 'boolean' ? value : fallback;
}

function optionalNumber(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function stringList(value: unknown): readonly string[] {
  return Array.isArray(value)
    ? value.filter((entry): entry is string => typeof entry === 'string' && entry.trim().length > 0)
    : [];
}

function errorProperty(reason: unknown, key: string): unknown {
  return typeof reason === 'object' && reason !== null && key in reason
    ? Reflect.get(reason, key)
    : undefined;
}

function toServiceError(reason: unknown): EnterpriseAdminSkillsValidationError | EnterpriseAdminSkillsServiceError {
  if (reason instanceof EnterpriseAdminSkillsValidationError || reason instanceof EnterpriseAdminSkillsServiceError) {
    return reason;
  }
  const sdkCode = errorProperty(reason, 'code');
  const httpStatus = errorProperty(reason, 'httpStatus') ?? errorProperty(errorProperty(reason, 'problem'), 'status');
  const message = reason instanceof Error ? reason.message : '';
  if (
    message.includes('requires Access-Token before request dispatch')
    || sdkCode === 'UNAUTHORIZED'
    || sdkCode === 'TOKEN_EXPIRED'
    || sdkCode === 'TOKEN_INVALID'
    || httpStatus === 401
  ) {
    return new EnterpriseAdminSkillsServiceError(
      'AUTH_REQUIRED',
      'The current session has no valid access token. Sign in again and retry.',
      reason,
    );
  }
  if (sdkCode === 'FORBIDDEN' || httpStatus === 403) {
    return new EnterpriseAdminSkillsServiceError(
      'PERMISSION_DENIED',
      'This account does not have permission to manage skill packages.',
      reason,
    );
  }
  if (sdkCode === 'NOT_FOUND' || httpStatus === 404) {
    return new EnterpriseAdminSkillsServiceError(
      'NOT_FOUND',
      'The skill package does not exist or has been removed.',
      reason,
    );
  }
  if (sdkCode === 'VALIDATION_ERROR' || httpStatus === 400 || httpStatus === 422) {
    return new EnterpriseAdminSkillsServiceError(
      'VALIDATION_FAILED',
      'The skill package configuration is invalid.',
      reason,
    );
  }
  if (sdkCode === 'CONFLICT' || httpStatus === 409) {
    return new EnterpriseAdminSkillsServiceError(
      'CONFLICT',
      'The skill package was updated by another operation. Refresh and retry.',
      reason,
    );
  }
  if (sdkCode === 'NETWORK_ERROR') {
    return new EnterpriseAdminSkillsServiceError(
      'NETWORK_FAILED',
      'The skill service is unreachable. Check the network and retry.',
      reason,
    );
  }
  if (sdkCode === 'TIMEOUT' || sdkCode === 'GATEWAY_TIMEOUT') {
    return new EnterpriseAdminSkillsServiceError(
      'TIMEOUT',
      'The skill service timed out. Retry later.',
      reason,
    );
  }
  return new EnterpriseAdminSkillsServiceError(
    'SERVER_FAILED',
    'The skill service is temporarily unavailable. Retry later.',
    reason,
  );
}

async function requestSkills<T>(operation: () => Promise<T>): Promise<T> {
  try {
    return await operation();
  } catch (reason) {
    throw toServiceError(reason);
  }
}

function packageStatusValue(value: unknown): EnterpriseSkillPackageStatus {
  if (value === 'draft' || value === 'active' || value === 'disabled' || value === 'archived' || value === 'deleted') {
    return value;
  }
  throw new EnterpriseAdminSkillsValidationError('The skill package status is not supported.');
}

function packageVisibilityValue(value: unknown): EnterpriseSkillPackageVisibility {
  if (value === 'private' || value === 'tenant' || value === 'organization' || value === 'public') {
    return value;
  }
  throw new EnterpriseAdminSkillsValidationError('The skill package visibility is not supported.');
}

function categoryTypeValue(value: unknown): EnterpriseSkillCategoryType {
  if (value === 'skill_market' || value === 'skills_collection') {
    return value;
  }
  throw new EnterpriseAdminSkillsValidationError('The skill category type is not supported.');
}

function invocationKindValue(value: unknown): EnterpriseSkillInvocationKind {
  if (value === 'local-workflow' || value === 'process-adapter' || value === 'mcp-tool' || value === 'kernel-provider') {
    return value;
  }
  throw new EnterpriseAdminSkillsValidationError('The skill artifact invocation kind is not supported.');
}

function artifactStatusValue(value: unknown): EnterpriseSkillArtifactStatus {
  if (value === 'draft' || value === 'published' || value === 'yanked') {
    return value;
  }
  throw new EnterpriseAdminSkillsValidationError('The skill artifact status is not supported.');
}

export function parseEnterpriseSkillPackage(value: unknown): EnterpriseSkillPackage {
  if (!isObject(value)) {
    throw new EnterpriseAdminSkillsValidationError('The skill package response is not an object.');
  }
  return {
    id: requiredText(value.id, 'id'),
    code: requiredText(value.code, 'code'),
    skillKey: optionalText(value.skillKey),
    packageKey: optionalText(value.packageKey),
    name: requiredText(value.displayName, 'displayName'),
    summary: optionalText(value.summary),
    description: optionalText(value.description),
    categories: stringList(value.categories),
    tags: stringList(value.tags),
    allowedRoleCodes: stringList(value.allowedRoleCodes),
    status: packageStatusValue(value.status),
    visibility: packageVisibilityValue(value.visibility),
    featured: optionalBoolean(value.featured),
    sortWeight: optionalNumber(value.sortWeight, 0),
    version: requiredText(value.version, 'version'),
    ownerUserId: optionalText(value.ownerUserId),
    createdAt: requiredText(value.createdAt, 'createdAt'),
    updatedAt: requiredText(value.updatedAt, 'updatedAt'),
  };
}

function parseEnterpriseSkillCategory(value: unknown): EnterpriseSkillCategory {
  if (!isObject(value)) {
    throw new EnterpriseAdminSkillsValidationError('The skill category response is not an object.');
  }
  return {
    id: requiredText(value.id, 'id'),
    code: requiredText(value.code, 'code'),
    name: requiredText(value.name, 'name'),
    categoryType: categoryTypeValue(value.categoryType),
    parentId: typeof value.parentId === 'string' ? value.parentId : null,
    sortOrder: optionalNumber(value.sortWeight, 0),
    visible: optionalBoolean(value.visible, true),
    active: value.status === 1,
  };
}

function parseEnterpriseSkillArtifact(value: unknown): EnterpriseSkillArtifact {
  if (!isObject(value)) {
    throw new EnterpriseAdminSkillsValidationError('The skill artifact response is not an object.');
  }
  return {
    id: requiredText(value.id, 'id'),
    versionLabel: requiredText(value.versionLabel, 'versionLabel'),
    invocationKind: invocationKindValue(value.invocationKind),
    entrypoint: requiredText(value.entrypoint, 'entrypoint'),
    status: artifactStatusValue(value.status),
    capabilityKeys: stringList(value.capabilityKeys),
    publishedAt: typeof value.publishedAt === 'string' ? value.publishedAt : null,
    createdAt: requiredText(value.createdAt, 'createdAt'),
  };
}

interface PageContainer {
  readonly items: readonly unknown[];
  readonly pageInfo: {
    readonly page?: number;
    readonly pageSize?: number;
    readonly totalItems?: string;
  };
}

function pageNumbers(value: PageContainer, query: EnterpriseAdminSkillsListQuery): { total: number; page: number; pageSize: number } {
  const total = Number(value.pageInfo.totalItems ?? value.items.length);
  if (!Number.isSafeInteger(total) || total < 0) {
    throw new EnterpriseAdminSkillsValidationError('The skill package pagination total is invalid.');
  }
  return {
    total,
    page: value.pageInfo.page ?? query.page,
    pageSize: value.pageInfo.pageSize ?? query.pageSize,
  };
}

function requestOptions(signal?: AbortSignal): { readonly signal: AbortSignal } | undefined {
  return signal === undefined ? undefined : { signal };
}

export function createEnterpriseAdminSkillsService(
  apis: EnterpriseAdminSkillsApis,
): EnterpriseAdminSkillsService {
  return {
    async listPackages(query) {
      return requestSkills(async () => {
        const keyword = query.keyword?.trim() ?? '';
        const result = await apis.packages.list({
          page: query.page,
          pageSize: query.pageSize,
          ...(keyword.length > 0 ? { q: keyword } : {}),
          ...(query.categoryCode ? { categoryCode: query.categoryCode } : {}),
        }, requestOptions(query.signal));
        const numbers = pageNumbers(result, query);
        return {
          items: result.items.map(parseEnterpriseSkillPackage),
          total: numbers.total,
          page: numbers.page,
          pageSize: numbers.pageSize,
        };
      });
    },

    async listCategories(signal) {
      return requestSkills(async () => {
        const categories: EnterpriseSkillCategory[] = [];
        for (let page = 1; page <= 100; page += 1) {
          const result = await apis.categories.list({ page, pageSize: 200 }, requestOptions(signal));
          categories.push(...result.items.map(parseEnterpriseSkillCategory));
          const total = Number(result.pageInfo.totalItems ?? result.items.length);
          if (!Number.isSafeInteger(total) || total < 0) {
            throw new EnterpriseAdminSkillsValidationError('The skill category pagination total is invalid.');
          }
          if (page >= Math.max(1, Math.ceil(total / 200))) {
            return categories;
          }
        }
        throw new EnterpriseAdminSkillsValidationError('The skill category response exceeds the supported page limit.');
      });
    },

    async listArtifacts(packageId, signal) {
      return requestSkills(async () => {
        const id = requiredText(packageId, 'packageId').trim();
        const artifacts: EnterpriseSkillArtifact[] = [];
        for (let page = 1; page <= 50; page += 1) {
          const result = await apis.packages.artifacts.list(id, { page, pageSize: 100 }, requestOptions(signal));
          artifacts.push(...result.items.map(parseEnterpriseSkillArtifact));
          const total = Number(result.pageInfo.totalItems ?? result.items.length);
          if (!Number.isSafeInteger(total) || total < 0) {
            throw new EnterpriseAdminSkillsValidationError('The skill artifact pagination total is invalid.');
          }
          if (page >= Math.max(1, Math.ceil(total / 100))) {
            return artifacts;
          }
        }
        throw new EnterpriseAdminSkillsValidationError('The skill artifact response exceeds the supported page limit.');
      });
    },

    async updatePackageStatus(packageId, status) {
      return requestSkills(async () => {
        const id = requiredText(packageId, 'packageId').trim();
        const current = parseEnterpriseSkillPackage(await apis.packages.retrieve(id));
        const updated = await apis.packages.update(id, {
          version: current.version,
          status: packageStatusValue(status),
        });
        return parseEnterpriseSkillPackage(updated);
      });
    },

    async deletePackage(packageId) {
      await requestSkills(async () => {
        await apis.packages.delete(requiredText(packageId, 'packageId').trim());
      });
    },
  };
}
