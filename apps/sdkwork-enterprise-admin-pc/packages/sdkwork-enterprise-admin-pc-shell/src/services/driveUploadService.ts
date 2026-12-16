import type { SdkworkDriveAppClient } from '@sdkwork/drive-app-sdk';
import type {
  DrivePickerNode,
  DrivePickerPort,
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

function toPickerNode(node: {
  readonly id: string;
  readonly spaceId: string;
  readonly parentNodeId?: string;
  readonly nodeType: DrivePickerNode['kind'];
  readonly nodeName: string;
  readonly contentLength?: string;
}): DrivePickerNode {
  return {
    id: node.id,
    spaceId: node.spaceId,
    parentNodeId: node.parentNodeId ?? null,
    name: node.nodeName,
    kind: node.nodeType,
    ...(node.contentLength !== undefined ? { sizeBytes: node.contentLength } : {}),
  };
}

/**
 * Adapts the generated Drive app client (`drive.spaces.list`,
 * `drive.nodes.list/retrieve`, `drive.versions.list`) onto the core
 * picker port: bounded space/node listings for the popup selector and
 * latest-version checksum reads so a picked file can prefill its
 * checksum/size without hand entry.
 */
export function createDrivePickerPort(client: SdkworkDriveAppClient): DrivePickerPort {
  return {
    async listSpaces(options) {
      const result = await client.drive.spaces.list(
        { pageSize: 100 },
        { ...(options?.signal !== undefined ? { signal: options.signal } : {}) },
      );
      return result.items
        .filter((space) => space.id.trim().length > 0)
        .map((space) => ({ id: space.id, displayName: space.displayName.trim().length > 0 ? space.displayName : space.id }));
    },
    async listNodes(spaceId, parentNodeId, options) {
      const result = await client.drive.nodes.list(
        spaceId,
        {
          pageSize: '100',
          sortBy: 'name',
          sortOrder: 'asc',
          ...(parentNodeId !== null ? { parentNodeId } : {}),
        },
        { ...(options?.signal !== undefined ? { signal: options.signal } : {}) },
      );
      return result.items.map(toPickerNode);
    },
    async readNode(nodeId, options) {
      const node = await client.drive.nodes.retrieve(nodeId, {
        ...(options?.signal !== undefined ? { signal: options.signal } : {}),
      });
      return toPickerNode(node);
    },
    async readNodeChecksum(nodeId, options) {
      const result = await client.drive.versions.list(nodeId, { pageSize: '1' }, {
        ...(options?.signal !== undefined ? { signal: options.signal } : {}),
      });
      const latest = result.items[0];
      if (latest === undefined) return null;
      return {
        ...(latest.checksumSha256Hex.length > 0 ? { checksumSha256: latest.checksumSha256Hex } : {}),
        ...(latest.contentLength.length > 0 ? { sizeBytes: latest.contentLength } : {}),
      };
    },
  };
}
