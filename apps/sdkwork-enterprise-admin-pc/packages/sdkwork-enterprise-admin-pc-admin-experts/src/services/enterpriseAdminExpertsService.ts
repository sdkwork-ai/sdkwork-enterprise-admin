import type { SdkworkBackendClient } from '@sdkwork/agents-backend-sdk';

/**
 * Console projection of one expert catalog record.
 *
 * These fields are exactly the fields the owning `sdkwork-agents` backend
 * catalog operation returns for an expert. The console never derives,
 * guesses, or fabricates a value the backend did not send.
 */
export interface EnterpriseExpert {
  readonly slug: string;
  readonly agentId: string;
  readonly name: string;
  readonly description: string;
  readonly emoji: string;
  readonly divisionCode: string;
  readonly tags: readonly string[];
  readonly usageCount: number;
  readonly badgeCode: string | null;
  readonly sortOrder: number;
  readonly publishedAt: string | null;
}

/** Console projection of one expert catalog division. */
export interface EnterpriseExpertDivision {
  readonly code: string;
  readonly name: string;
  readonly sortOrder: number;
  readonly expertCount: number;
}

/** Console projection of one ordered expert-team member. */
export interface EnterpriseExpertTeamMember {
  readonly expertSlug: string;
  readonly expertAgentId: string;
  readonly duty: string;
  readonly instructions: string;
}

/** Console projection of one localized expert team. */
export interface EnterpriseExpertTeam {
  readonly teamId: string;
  readonly name: string;
  readonly description: string;
  readonly tags: readonly string[];
  readonly goal: string;
  readonly constraints: string;
  readonly deliveryRequirements: string;
  readonly examples: readonly string[];
  readonly coordinatorMode: 'template' | 'custom';
  readonly coordinatorTemplateId: string;
  readonly coordinatorPrompt: string;
  readonly locale: EnterpriseAdminExpertsLocale;
  readonly members: readonly EnterpriseExpertTeamMember[];
}

/** Console projection of one localized expert persona body. */
export interface EnterpriseExpertPersona {
  readonly expertSlug: string;
  readonly agentId: string;
  readonly locale: EnterpriseAdminExpertsLocale;
  readonly persona: string;
  readonly contentSha256: string;
}

export type EnterpriseAdminExpertsLocale = 'zh-CN' | 'en-US';

export interface EnterpriseAdminExpertsListQuery {
  readonly page: number;
  readonly pageSize: number;
  readonly keyword?: string;
  readonly divisionCode?: string;
  readonly signal?: AbortSignal;
}

export interface EnterpriseAdminExpertsPage {
  readonly items: readonly EnterpriseExpert[];
  readonly total: number;
  readonly page: number;
  readonly pageSize: number;
}

/**
 * Structural slice of the generated agents backend client consumed by this package.
 *
 * The composition root supplies the generated `SdkworkBackendClient.ai.agents`
 * namespace. Every method is a `Pick` of the real generated client, so this
 * package cannot drift from the owning module's contract without failing
 * typechecking at the composition boundary.
 */
export interface EnterpriseAdminExpertsApis {
  readonly experts: Pick<SdkworkBackendClient['ai']['agents']['experts'], 'list' | 'retrieve'> & {
    readonly divisions: Pick<
      SdkworkBackendClient['ai']['agents']['experts']['divisions'],
      'list'
    >;
  };
  readonly expertTeams: Pick<SdkworkBackendClient['ai']['agents']['expertTeams'], 'list'>;
  readonly expertPersonas: Pick<SdkworkBackendClient['ai']['agents']['expertPersonas'], 'list'>;
}

/**
 * Read-only expert catalog service.
 *
 * `listPersonas` is the catalog locale sync read: it returns every persona body
 * for one locale and is intentionally not used by the page (the payload is the
 * whole catalog). The page only consumes the paginated expert list plus the
 * small division/team catalogs.
 */
export interface EnterpriseAdminExpertsService {
  listExperts(query: EnterpriseAdminExpertsListQuery): Promise<EnterpriseAdminExpertsPage>;
  listDivisions(signal?: AbortSignal): Promise<readonly EnterpriseExpertDivision[]>;
  listTeams(locale: EnterpriseAdminExpertsLocale, signal?: AbortSignal): Promise<readonly EnterpriseExpertTeam[]>;
  listPersonas(locale: EnterpriseAdminExpertsLocale, signal?: AbortSignal): Promise<readonly EnterpriseExpertPersona[]>;
}

export type EnterpriseAdminExpertsServiceErrorCode =
  | 'AUTH_REQUIRED'
  | 'PERMISSION_DENIED'
  | 'NOT_FOUND'
  | 'VALIDATION_FAILED'
  | 'CONFLICT'
  | 'NETWORK_FAILED'
  | 'TIMEOUT'
  | 'SERVER_FAILED';

export class EnterpriseAdminExpertsValidationError extends Error {
  readonly code = 'ENTERPRISE_ADMIN_EXPERTS_VALIDATION_ERROR' as const;

  constructor(message: string) {
    super(message);
    this.name = 'EnterpriseAdminExpertsValidationError';
  }
}

export class EnterpriseAdminExpertsServiceError extends Error {
  readonly code: EnterpriseAdminExpertsServiceErrorCode;

  constructor(code: EnterpriseAdminExpertsServiceErrorCode, message: string, cause: unknown) {
    super(message, { cause });
    this.name = 'EnterpriseAdminExpertsServiceError';
    this.code = code;
  }
}

function isObject(value: unknown): value is Readonly<Record<string, unknown>> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function requiredText(value: unknown, field: string): string {
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new EnterpriseAdminExpertsValidationError(`The expert catalog response is missing the required field: ${field}.`);
  }
  return value;
}

function textValue(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

function optionalNumber(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function optionalNonNegativeInteger(value: unknown, field: string): number {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 0) {
    throw new EnterpriseAdminExpertsValidationError(`The expert catalog field is not a non-negative integer: ${field}.`);
  }
  return value;
}

function stringList(value: unknown): readonly string[] {
  return Array.isArray(value)
    ? value.filter((entry): entry is string => typeof entry === 'string' && entry.trim().length > 0)
    : [];
}

function nullableText(value: unknown): string | null {
  return typeof value === 'string' ? value : null;
}

function localeValue(value: unknown): EnterpriseAdminExpertsLocale {
  if (value === 'zh-CN' || value === 'en-US') return value;
  throw new EnterpriseAdminExpertsValidationError('The expert catalog locale is not supported.');
}

function coordinatorModeValue(value: unknown): 'template' | 'custom' {
  if (value === 'template' || value === 'custom') return value;
  throw new EnterpriseAdminExpertsValidationError('The expert team coordinator mode is not supported.');
}

function errorProperty(reason: unknown, key: string): unknown {
  return typeof reason === 'object' && reason !== null && key in reason
    ? Reflect.get(reason, key)
    : undefined;
}

function toServiceError(reason: unknown): EnterpriseAdminExpertsValidationError | EnterpriseAdminExpertsServiceError {
  if (reason instanceof EnterpriseAdminExpertsValidationError || reason instanceof EnterpriseAdminExpertsServiceError) {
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
    return new EnterpriseAdminExpertsServiceError(
      'AUTH_REQUIRED',
      'The current session has no valid access token. Sign in again and retry.',
      reason,
    );
  }
  if (sdkCode === 'FORBIDDEN' || httpStatus === 403) {
    return new EnterpriseAdminExpertsServiceError(
      'PERMISSION_DENIED',
      'This account does not have permission to read the expert catalog.',
      reason,
    );
  }
  if (sdkCode === 'NOT_FOUND' || httpStatus === 404) {
    return new EnterpriseAdminExpertsServiceError(
      'NOT_FOUND',
      'The expert does not exist or has been removed.',
      reason,
    );
  }
  if (sdkCode === 'VALIDATION_ERROR' || httpStatus === 400 || httpStatus === 422) {
    return new EnterpriseAdminExpertsServiceError(
      'VALIDATION_FAILED',
      'The expert catalog request is invalid.',
      reason,
    );
  }
  if (sdkCode === 'CONFLICT' || httpStatus === 409) {
    return new EnterpriseAdminExpertsServiceError(
      'CONFLICT',
      'The expert catalog was updated by another operation. Refresh and retry.',
      reason,
    );
  }
  if (sdkCode === 'NETWORK_ERROR') {
    return new EnterpriseAdminExpertsServiceError(
      'NETWORK_FAILED',
      'The Agents service is unreachable. Check the network and retry.',
      reason,
    );
  }
  if (sdkCode === 'TIMEOUT' || sdkCode === 'GATEWAY_TIMEOUT') {
    return new EnterpriseAdminExpertsServiceError(
      'TIMEOUT',
      'The Agents service timed out. Retry later.',
      reason,
    );
  }
  return new EnterpriseAdminExpertsServiceError(
    'SERVER_FAILED',
    'The Agents service is temporarily unavailable. Retry later.',
    reason,
  );
}

async function requestExperts<T>(operation: () => Promise<T>): Promise<T> {
  try {
    return await operation();
  } catch (reason) {
    throw toServiceError(reason);
  }
}

export function parseEnterpriseExpert(value: unknown): EnterpriseExpert {
  if (!isObject(value)) {
    throw new EnterpriseAdminExpertsValidationError('The expert catalog record is not an object.');
  }
  return {
    slug: requiredText(value.slug, 'slug'),
    agentId: requiredText(value.agentId, 'agentId'),
    name: requiredText(value.name, 'name'),
    description: textValue(value.description),
    emoji: textValue(value.emoji),
    divisionCode: requiredText(value.divisionCode, 'divisionCode'),
    tags: stringList(value.tags),
    usageCount: optionalNonNegativeInteger(value.usageCount, 'usageCount'),
    badgeCode: nullableText(value.badgeCode),
    sortOrder: optionalNonNegativeInteger(value.sortOrder, 'sortOrder'),
    publishedAt: nullableText(value.publishedAt),
  };
}

export function parseEnterpriseExpertDivision(value: unknown): EnterpriseExpertDivision {
  if (!isObject(value)) {
    throw new EnterpriseAdminExpertsValidationError('The expert division record is not an object.');
  }
  return {
    code: requiredText(value.code, 'code'),
    name: requiredText(value.name, 'name'),
    sortOrder: optionalNumber(value.sortOrder, 0),
    expertCount: optionalNumber(value.expertCount, 0),
  };
}

function parseEnterpriseExpertTeamMember(value: unknown): EnterpriseExpertTeamMember {
  if (!isObject(value)) {
    throw new EnterpriseAdminExpertsValidationError('The expert team member record is not an object.');
  }
  return {
    expertSlug: requiredText(value.expertSlug, 'expertSlug'),
    expertAgentId: requiredText(value.expertAgentId, 'expertAgentId'),
    duty: textValue(value.duty),
    instructions: textValue(value.instructions),
  };
}

export function parseEnterpriseExpertTeam(value: unknown): EnterpriseExpertTeam {
  if (!isObject(value)) {
    throw new EnterpriseAdminExpertsValidationError('The expert team record is not an object.');
  }
  return {
    teamId: requiredText(value.teamId, 'teamId'),
    name: requiredText(value.name, 'name'),
    description: textValue(value.description),
    tags: stringList(value.tags),
    goal: textValue(value.goal),
    constraints: textValue(value.constraints),
    deliveryRequirements: textValue(value.deliveryRequirements),
    examples: stringList(value.examples),
    coordinatorMode: coordinatorModeValue(value.coordinatorMode),
    coordinatorTemplateId: textValue(value.coordinatorTemplateId),
    coordinatorPrompt: textValue(value.coordinatorPrompt),
    locale: localeValue(value.locale),
    members: Array.isArray(value.members) ? value.members.map(parseEnterpriseExpertTeamMember) : [],
  };
}

export function parseEnterpriseExpertPersona(value: unknown): EnterpriseExpertPersona {
  if (!isObject(value)) {
    throw new EnterpriseAdminExpertsValidationError('The expert persona record is not an object.');
  }
  return {
    expertSlug: requiredText(value.expertSlug, 'expertSlug'),
    agentId: requiredText(value.agentId, 'agentId'),
    locale: localeValue(value.locale),
    persona: textValue(value.persona),
    contentSha256: requiredText(value.contentSha256, 'contentSha256'),
  };
}

/** The largest page the catalog list operations accept (`page_size` maximum). */
const CATALOG_PAGE_SIZE = 200;
/** Bounded catalog walk: the shipped catalog is far below this ceiling. */
const CATALOG_PAGE_LIMIT = 100;

interface CatalogPage<Item> {
  readonly items: readonly Item[];
  readonly pageInfo: {
    readonly totalItems?: string;
    readonly page?: number;
  };
}

/**
 * Reads one bounded page-walk over an offset-paginated catalog list.
 *
 * The walk is bounded so a backend that keeps reporting `hasMore` cannot make
 * the console page loop forever; exceeding the bound is a typed validation
 * failure rather than a silent partial list.
 */
async function readCatalogPages<Item>(
  label: string,
  readPage: (page: number, pageSize: number) => Promise<CatalogPage<Item>>,
): Promise<readonly Item[]> {
  const items: Item[] = [];
  for (let page = 1; page <= CATALOG_PAGE_LIMIT; page += 1) {
    const result = await readPage(page, CATALOG_PAGE_SIZE);
    items.push(...result.items);
    const total = Number(result.pageInfo.totalItems ?? result.items.length);
    if (!Number.isSafeInteger(total) || total < 0) {
      throw new EnterpriseAdminExpertsValidationError(`The ${label} pagination total is invalid.`);
    }
    if (page >= Math.max(1, Math.ceil(total / CATALOG_PAGE_SIZE))) {
      return items;
    }
  }
  throw new EnterpriseAdminExpertsValidationError(`The ${label} response exceeds the supported page limit.`);
}

function requestOptions(signal?: AbortSignal): { readonly signal: AbortSignal } | undefined {
  return signal === undefined ? undefined : { signal };
}

function pageNumbers(
  value: CatalogPage<unknown>,
  query: EnterpriseAdminExpertsListQuery,
): { total: number; page: number; pageSize: number } {
  const total = Number(value.pageInfo.totalItems ?? value.items.length);
  if (!Number.isSafeInteger(total) || total < 0) {
    throw new EnterpriseAdminExpertsValidationError('The expert catalog pagination total is invalid.');
  }
  return {
    total,
    page: value.pageInfo.page ?? query.page,
    pageSize: query.pageSize,
  };
}

export function createEnterpriseAdminExpertsService(
  apis: EnterpriseAdminExpertsApis,
): EnterpriseAdminExpertsService {
  return {
    async listExperts(query) {
      return requestExperts(async () => {
        const keyword = query.keyword?.trim() ?? '';
        const divisionCode = query.divisionCode?.trim() ?? '';
        const result = await apis.experts.list(
          {
            page: query.page,
            pageSize: query.pageSize,
            ...(keyword.length > 0 ? { q: keyword } : {}),
            ...(divisionCode.length > 0 ? { division: divisionCode } : {}),
          },
          requestOptions(query.signal),
        );
        const numbers = pageNumbers(result, query);
        return {
          items: result.items.map(parseEnterpriseExpert),
          total: numbers.total,
          page: numbers.page,
          pageSize: numbers.pageSize,
        };
      });
    },

    async listDivisions(signal) {
      return requestExperts(async () => {
        const divisions = await readCatalogPages('expert division', (page, pageSize) => (
          apis.experts.divisions.list({ page, pageSize }, requestOptions(signal))
        ));
        return divisions.map(parseEnterpriseExpertDivision);
      });
    },

    async listTeams(locale, signal) {
      return requestExperts(async () => {
        const teams = await readCatalogPages('expert team', (page, pageSize) => (
          apis.expertTeams.list({ page, pageSize, locale }, requestOptions(signal))
        ));
        return teams.map(parseEnterpriseExpertTeam);
      });
    },

    async listPersonas(locale, signal) {
      return requestExperts(async () => {
        const personas = await readCatalogPages('expert persona', (page, pageSize) => (
          apis.expertPersonas.list({ page, pageSize, locale }, requestOptions(signal))
        ));
        return personas.map(parseEnterpriseExpertPersona);
      });
    },
  };
}
