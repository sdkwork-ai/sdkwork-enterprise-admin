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
