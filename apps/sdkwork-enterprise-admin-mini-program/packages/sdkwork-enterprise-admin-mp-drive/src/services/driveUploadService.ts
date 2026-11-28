import type {
  DriveUploadAttribution,
  DriveUploadInput,
  DriveUploadPort,
  DriveUploadResult,
  MpSdkClients,
} from "@sdkwork/enterprise-admin-mp-core";

/** Adapts the core-owned SDK client boundary to the Drive upload port. */
export function createDriveUploadPort(
  client: MpSdkClients["drive"],
  attribution: DriveUploadAttribution,
): DriveUploadPort {
  return {
    async uploadAttachment(input: DriveUploadInput): Promise<DriveUploadResult> {
      const result = await client.uploader.uploadAttachment({
        file: input.file,
        appResourceType: attribution.appResourceType,
        appResourceId: attribution.appResourceId,
        originalFileName: input.originalFileName ?? input.file.name,
        ...(input.file.type === undefined ? {} : { contentType: input.file.type }),
        scene: attribution.scene,
        source: attribution.source,
      });
      return {
        nodeId: result.uploadItem.nodeId ?? null,
        uploadItemId: result.uploadItem.id,
        uploadSessionId: result.uploadSession.id,
      };
    },
  };
}
