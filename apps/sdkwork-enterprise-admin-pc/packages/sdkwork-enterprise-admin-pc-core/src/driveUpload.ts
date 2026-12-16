import { clamp } from '@sdkwork/utils/number';

export type DriveUploadPhase = 'prepared' | 'uploading' | 'part_uploaded' | 'completing' | 'completed';

export interface DriveUploadProgress {
  readonly uploadedBytes: number;
  readonly totalBytes: number;
  readonly uploadedPartsCount: number;
  readonly totalParts: number;
  readonly status: DriveUploadPhase;
}

export interface DriveUploadInput {
  readonly file: Blob;
  readonly fileName: string;
  readonly contentType?: string;
  readonly appResourceType: string;
  readonly appResourceId: string;
  readonly scene?: string;
  readonly source?: string;
}

export interface DriveUploadResult {
  readonly uploadItemId: string;
  readonly uploadSessionId: string;
  readonly nodeId: string | null;
  readonly spaceId?: string;
}

export interface DriveUploadOptions {
  readonly signal?: AbortSignal;
  readonly onProgress?: (progress: DriveUploadProgress) => void;
}

export interface DriveUploadPort {
  uploadAttachment(input: DriveUploadInput, options?: DriveUploadOptions): Promise<DriveUploadResult>;
  /**
   * Resolves a persisted `drive://spaces/{spaceId}/nodes/{nodeId}` locator to a
   * short-lived download/preview URL. Optional: hosts without a Drive read
   * surface omit it and consumers fall back to non-image placeholders.
   */
  resolveDownloadUrl?(uri: string, options?: { readonly signal?: AbortSignal }): Promise<string>;
}

export type DrivePickerNodeKind = 'file' | 'folder' | 'shortcut' | 'virtual_reference';

export interface DrivePickerSpace {
  readonly id: string;
  readonly displayName: string;
}

export interface DrivePickerNode {
  readonly id: string;
  readonly spaceId: string;
  readonly parentNodeId: string | null;
  readonly name: string;
  readonly kind: DrivePickerNodeKind;
  /** Latest-version byte size as an int64 decimal string, when the node is a file. */
  readonly sizeBytes?: string;
}

/** One completed Drive selection, ready to store as a `drive://` locator. */
export interface DrivePickerSelection {
  readonly uri: string;
  readonly spaceId: string;
  readonly nodeId: string;
  readonly name: string;
  readonly kind: 'file' | 'folder';
  readonly sizeBytes?: string;
  readonly checksumSha256?: string;
}

export interface DrivePickerPortOptions {
  readonly signal?: AbortSignal;
}

/**
 * Directory read surface for Drive locator pickers. Pages never type Drive
 * URIs by hand and never call the Drive SDK directly: the composition root
 * adapts the generated Drive app client onto this port (spaces list,
 * per-folder node listing, node lookup, and file-version checksum reads).
 */
export interface DrivePickerPort {
  listSpaces(options?: DrivePickerPortOptions): Promise<readonly DrivePickerSpace[]>;
  listNodes(spaceId: string, parentNodeId: string | null, options?: DrivePickerPortOptions): Promise<readonly DrivePickerNode[]>;
  readNode?(nodeId: string, options?: DrivePickerPortOptions): Promise<DrivePickerNode | null>;
  readNodeChecksum?(nodeId: string, options?: DrivePickerPortOptions): Promise<{ readonly checksumSha256?: string; readonly sizeBytes?: string } | null>;
}

/** Builds the canonical `drive://spaces/{spaceId}/nodes/{nodeId}` locator for one node. */
export function driveUriForNode(spaceId: string, nodeId: string): string {
  return `drive://spaces/${spaceId}/nodes/${nodeId}`;
}

/** Parses a canonical Drive locator into its space and node identifiers. */
export function parseDriveUri(uri: string): { readonly spaceId: string; readonly nodeId: string } | null {
  const match = /^drive:\/\/spaces\/([^/]+)\/nodes\/([^/]+)$/u.exec(uri.trim());
  if (match === null) return null;
  const spaceId = match[1] ?? '';
  const nodeId = match[2] ?? '';
  return spaceId.length > 0 && nodeId.length > 0 ? { spaceId, nodeId } : null;
}

export function calculateUploadPercent(progress: DriveUploadProgress): number {
  if (progress.totalBytes <= 0) return 0;
  return Math.round(clamp((progress.uploadedBytes / progress.totalBytes) * 100, 0, 100));
}
