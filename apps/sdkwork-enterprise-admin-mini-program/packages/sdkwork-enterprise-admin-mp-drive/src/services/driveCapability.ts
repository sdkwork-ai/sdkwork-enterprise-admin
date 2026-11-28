import type {
  DriveCapability,
  DriveCapabilityDependencies,
} from "../contracts/driveCapability.ts";

/** Creates Drive use cases without depending on a platform or transport implementation. */
export function createDriveCapability(
  dependencies: DriveCapabilityDependencies,
): DriveCapability {
  return {
    async uploadImage() {
      const file = await dependencies.media.chooseImage();
      return dependencies.uploadPort.uploadAttachment({
        file,
        originalFileName: file.name,
      });
    },
  };
}
