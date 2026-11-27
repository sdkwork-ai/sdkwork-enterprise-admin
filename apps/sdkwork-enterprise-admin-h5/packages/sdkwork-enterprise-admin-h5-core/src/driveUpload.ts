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
}

export interface DriveUploadResult {
  readonly uploadItemId: string;
  readonly uploadSessionId: string;
  readonly nodeId: string | null;
}

export interface DriveUploadOptions {
  readonly signal?: AbortSignal;
  readonly onProgress?: (progress: DriveUploadProgress) => void;
}

export interface DriveUploadPort {
  uploadAttachment(input: DriveUploadInput, options?: DriveUploadOptions): Promise<DriveUploadResult>;
}

export interface DriveUploadAttribution {
  readonly appResourceType: string;
  readonly appResourceId: string;
  readonly scene: string;
  readonly source: string;
}

export interface DriveUploaderRequest {
  readonly file: Blob;
  readonly appResourceType: string;
  readonly appResourceId: string;
  readonly originalFileName: string;
  readonly contentType?: string;
  readonly scene: string;
  readonly source: string;
  readonly signal?: AbortSignal;
  readonly onProgress?: (progress: DriveUploadProgress) => void;
}

export interface DriveUploaderResult {
  readonly uploadItem: {
    readonly id: string;
    readonly nodeId?: string | null;
  };
  readonly uploadSession: {
    readonly id: string;
  };
}

export interface DriveUploaderClient {
  readonly uploader: {
    uploadAttachment(request: DriveUploaderRequest): Promise<DriveUploaderResult>;
  };
}

export class DriveUploadConfigurationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'DriveUploadConfigurationError';
  }
}

export function createDriveUploadPort(
  client: DriveUploaderClient,
  attribution: DriveUploadAttribution,
): DriveUploadPort {
  for (const [key, value] of Object.entries(attribution)) {
    if (!value.trim()) {
      throw new DriveUploadConfigurationError(`Drive upload attribution requires ${key}.`);
    }
  }

  return {
    async uploadAttachment(input, options) {
      const contentType = input.contentType?.trim() || input.file.type;
      const result = await client.uploader.uploadAttachment({
        file: input.file,
        appResourceType: attribution.appResourceType,
        appResourceId: attribution.appResourceId,
        originalFileName: input.fileName,
        ...(contentType ? { contentType } : {}),
        scene: attribution.scene,
        source: attribution.source,
        ...(options?.signal !== undefined ? { signal: options.signal } : {}),
        ...(options?.onProgress !== undefined ? { onProgress: options.onProgress } : {}),
      });
      return {
        uploadItemId: result.uploadItem.id,
        uploadSessionId: result.uploadSession.id,
        nodeId: result.uploadItem.nodeId ?? null,
      };
    },
  };
}

export function calculateUploadPercent(progress: DriveUploadProgress): number {
  if (progress.totalBytes <= 0) return 0;
  const percent = (progress.uploadedBytes / progress.totalBytes) * 100;
  return Math.round(Math.min(100, Math.max(0, percent)));
}
