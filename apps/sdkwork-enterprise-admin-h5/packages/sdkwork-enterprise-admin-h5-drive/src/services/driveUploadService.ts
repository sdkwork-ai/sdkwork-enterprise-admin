import { h5Message } from '@sdkwork/enterprise-admin-h5-commons';
import type {
  DriveUploadInput,
  DriveUploadOptions,
  DriveUploadResult,
  DriveUploadPort,
} from '@sdkwork/enterprise-admin-h5-core';

export type DriveUploadOutcome =
  | { readonly status: 'completed'; readonly result: DriveUploadResult }
  | { readonly status: 'failed'; readonly message: string };

export interface DriveUploadService {
  uploadAttachment(input: DriveUploadInput, options?: DriveUploadOptions): Promise<DriveUploadOutcome>;
}

export function createDriveUploadService(uploadPort: DriveUploadPort): DriveUploadService {
  return {
    async uploadAttachment(input, options) {
      try {
        const result = await uploadPort.uploadAttachment(input, options);
        return { status: 'completed', result };
      } catch {
        return {
          status: 'failed',
          message: h5Message('enterprise.admin.h5.files.failed'),
        };
      }
    },
  };
}
