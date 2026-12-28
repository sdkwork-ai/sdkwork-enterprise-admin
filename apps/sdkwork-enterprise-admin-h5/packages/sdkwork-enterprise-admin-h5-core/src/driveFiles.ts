import type { SdkworkDriveAppClient } from '@sdkwork/drive-app-sdk';

/** The Drive SDK surface consumed by the framework-neutral files port. */
export type DriveFilesClient = Pick<SdkworkDriveAppClient, 'drive'>;

type DriveSdkApi = DriveFilesClient['drive'];
type DriveNodePage = Awaited<ReturnType<DriveSdkApi['nodes']['list']>>;
type DriveNode = DriveNodePage['items'][number];
type DriveSpacePage = Awaited<ReturnType<DriveSdkApi['spaces']['list']>>;

export type DriveFileKind = 'file' | 'folder';

/** A Drive row mapped strictly from SDK-returned `DriveNode` fields. */
export interface DriveFileEntry {
  readonly id: string;
  readonly name: string;
  readonly kind: DriveFileKind;
  readonly mimeType: string | null;
  readonly size: number | null;
  readonly updatedAt: string;
  readonly parentId: string | null;
}

export interface DriveFilesQuery {
  readonly pageSize: number;
  readonly pageToken?: string;
}

export interface DriveFilesPage {
  readonly items: readonly DriveFileEntry[];
  readonly nextPageToken?: string;
}

export interface DriveFilesPort {
  list(query: DriveFilesQuery): Promise<DriveFilesPage>;
}

export interface DriveFilesPortOptions {
  /** Overrides personal-space discovery when the composition root already owns a space id. */
  readonly spaceId?: string;
}

export const DRIVE_FILES_MAX_PAGE_SIZE = 100;

export class DriveFilesConfigurationError extends Error {
  readonly code = 'invalid-query';

  constructor(message: string) {
    super(message);
    this.name = 'DriveFilesConfigurationError';
  }
}

export class DriveFilesSpaceUnavailableError extends Error {
  readonly code = 'space-unavailable';

  constructor() {
    super('The current account has no personal Drive space.');
    this.name = 'DriveFilesSpaceUnavailableError';
  }
}

export class DriveFilesResponseError extends Error {
  readonly code = 'invalid-response';

  constructor(message: string) {
    super(message);
    this.name = 'DriveFilesResponseError';
  }
}

function requirePageSize(value: number): number {
  if (!Number.isInteger(value) || value < 1 || value > DRIVE_FILES_MAX_PAGE_SIZE) {
    throw new DriveFilesConfigurationError(
      `Drive files pageSize must be an integer between 1 and ${DRIVE_FILES_MAX_PAGE_SIZE}.`,
    );
  }
  return value;
}

function requiredText(value: unknown, field: string): string {
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new DriveFilesResponseError(`Drive files response is missing ${field}.`);
  }
  return value;
}

function optionalText(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  return value.trim().length === 0 ? null : value;
}

function optionalSize(value: unknown): number | null {
  if (value === undefined || value === null || value === '') return null;
  if (typeof value !== 'string' && typeof value !== 'number') {
    throw new DriveFilesResponseError('Drive files response contains an invalid size.');
  }
  const size = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(size) || size < 0) {
    throw new DriveFilesResponseError('Drive files response contains an invalid size.');
  }
  return size;
}

function mapDriveNode(node: DriveNode): DriveFileEntry {
  const nodeType: unknown = node.nodeType;
  const kind: DriveFileKind = nodeType === 'folder' ? 'folder' : 'file';
  return {
    id: requiredText(node.id, 'id'),
    name: requiredText(node.nodeName, 'nodeName'),
    kind,
    mimeType: optionalText(node.contentType),
    size: kind === 'folder' ? null : optionalSize(node.contentLength),
    updatedAt: requiredText(node.updatedAt, 'updatedAt'),
    parentId: optionalText(node.parentNodeId),
  };
}

function readPageToken(page: DriveNodePage): string | undefined {
  const nextCursor = page.pageInfo?.nextCursor;
  if (typeof nextCursor !== 'string') return undefined;
  const token = nextCursor.trim();
  return token.length === 0 ? undefined : token;
}

function mapDriveFilesPage(page: DriveNodePage): DriveFilesPage {
  if (!Array.isArray(page.items)) {
    throw new DriveFilesResponseError('Drive files response is missing items.');
  }
  const items = page.items.map(mapDriveNode);
  const nextPageToken = readPageToken(page);
  return nextPageToken === undefined ? { items } : { items, nextPageToken };
}

function readSpaceId(spacePage: DriveSpacePage): string {
  const spaceId = optionalText(spacePage.items[0]?.id);
  if (spaceId === null) {
    throw new DriveFilesSpaceUnavailableError();
  }
  return spaceId;
}

/**
 * Creates the files port over the generated Drive app client.
 *
 * Personal-space discovery runs once and is retried after a failure. A page token is forwarded to
 * the SDK `cursor` query parameter and the returned `pageInfo.nextCursor` becomes the next token.
 */
export function createDriveFilesPort(
  client: DriveFilesClient,
  options: DriveFilesPortOptions = {},
): DriveFilesPort {
  const configuredSpaceId = options.spaceId === undefined ? undefined : options.spaceId.trim();
  if (options.spaceId !== undefined && (configuredSpaceId === undefined || configuredSpaceId.length === 0)) {
    throw new DriveFilesConfigurationError('Drive files spaceId must not be blank.');
  }

  let spaceId = configuredSpaceId;

  async function resolveSpaceId(): Promise<string> {
    if (spaceId !== undefined) return spaceId;
    const resolved = readSpaceId(await client.drive.spaces.list({ spaceType: 'personal', pageSize: 1 }));
    spaceId = resolved;
    return resolved;
  }

  return {
    async list(query) {
      const pageSize = requirePageSize(query.pageSize);
      const pageToken = query.pageToken?.trim();
      const resolvedSpaceId = await resolveSpaceId();
      const page = await client.drive.nodes.list(resolvedSpaceId, {
        pageSize: String(pageSize),
        sortBy: 'lastModified',
        sortOrder: 'desc',
        ...(pageToken !== undefined && pageToken.length > 0 ? { cursor: pageToken } : {}),
      });
      return mapDriveFilesPage(page);
    },
  };
}
