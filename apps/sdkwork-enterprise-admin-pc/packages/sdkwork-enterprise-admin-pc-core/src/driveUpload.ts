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
}

export function calculateUploadPercent(progress: DriveUploadProgress): number {
  if (progress.totalBytes <= 0) return 0;
  return Math.round(clamp((progress.uploadedBytes / progress.totalBytes) * 100, 0, 100));
}
