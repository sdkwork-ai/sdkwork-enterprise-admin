import type { SdkworkDriveAppClient } from '@sdkwork/drive-app-sdk';
import type {
  DriveUploadInput,
  DriveUploadOptions,
  DriveUploadPort,
  DriveUploadResult,
} from '@sdkwork/enterprise-admin-pc-core';
import { parseDriveUri } from '@sdkwork/enterprise-admin-pc-core';

export function createDriveUploadPort(client: SdkworkDriveAppClient): DriveUploadPort {
  return {
    async uploadAttachment(input: DriveUploadInput, options?: DriveUploadOptions): Promise<DriveUploadResult> {
      const result = await client.uploader.uploadAttachment({
        file: input.file,
        appResourceType: input.appResourceType,
        appResourceId: input.appResourceId,
        originalFileName: input.fileName,
        contentType: input.contentType ?? input.file.type,
        ...(input.scene !== undefined ? { scene: input.scene } : {}),
        ...(input.source !== undefined ? { source: input.source } : {}),
        ...(options?.signal !== undefined ? { signal: options.signal } : {}),
        ...(options?.onProgress !== undefined ? { onProgress: options.onProgress } : {}),
      });

      return {
        uploadItemId: result.uploadItem.id,
        uploadSessionId: result.uploadSession.id,
        nodeId: result.uploadItem.nodeId ?? null,
        spaceId: result.uploadItem.spaceId,
      };
    },
    async resolveDownloadUrl(uri, options) {
      const parsed = parseDriveUri(uri);
      if (parsed === null) throw new Error(`Unsupported Drive locator: ${uri}`);
      const result = await client.drive.nodes.downloadUrls.retrieve(parsed.nodeId, undefined, {
        ...(options?.signal !== undefined ? { signal: options.signal } : {}),
      });
      return result.downloadUrl;
    },
  };
}
