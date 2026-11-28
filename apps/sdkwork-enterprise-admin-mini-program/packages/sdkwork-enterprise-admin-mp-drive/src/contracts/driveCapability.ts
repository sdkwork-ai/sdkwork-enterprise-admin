import type {
  DriveUploadPort,
  DriveUploadResult,
  MpMediaHost,
} from "@sdkwork/enterprise-admin-mp-core";

/** Drive use cases available to page and composition hosts. */
export interface DriveCapability {
  /** Select one image through the injected media host and upload it as an attachment. */
  uploadImage(): Promise<DriveUploadResult>;
}

/** Platform and transport ports supplied by the application composition root. */
export interface DriveCapabilityDependencies {
  readonly media: MpMediaHost;
  readonly uploadPort: DriveUploadPort;
}
