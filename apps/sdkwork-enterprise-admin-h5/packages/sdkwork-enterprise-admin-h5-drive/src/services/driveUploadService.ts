import { h5Message } from '@sdkwork/enterprise-admin-h5-commons';
import type {
  DriveUploadInput,
  DriveUploadOptions,
  DriveUploadResult,
  DriveUploadPort,
} from '@sdkwork/enterprise-admin-h5-core';

export type DriveUploadFailureCode = 'PERMISSION_DENIED' | 'UPLOAD_FAILED';

export type DriveUploadOutcome =
  | { readonly status: 'completed'; readonly result: DriveUploadResult }
  | { readonly status: 'failed'; readonly code: DriveUploadFailureCode; readonly message: string };

export interface DriveUploadService {
  uploadAttachment(input: DriveUploadInput, options?: DriveUploadOptions): Promise<DriveUploadOutcome>;
}

function isPermissionDenied(reason: unknown): boolean {
  if (typeof reason !== 'object' || reason === null) return false;
  const code = Reflect.get(reason, 'code');
  const httpStatus = Reflect.get(reason, 'httpStatus');
  const problem = Reflect.get(reason, 'problem');
  const problemStatus = typeof problem === 'object' && problem !== null
    ? Reflect.get(problem, 'status')
    : undefined;
  return code === 'FORBIDDEN' || httpStatus === 403 || problemStatus === 403;
}

export function createDriveUploadService(uploadPort: DriveUploadPort): DriveUploadService {
  return {
    async uploadAttachment(input, options) {
      try {
        const result = await uploadPort.uploadAttachment(input, options);
        return { status: 'completed', result };
      } catch (reason) {
        const permissionDenied = isPermissionDenied(reason);
        return {
          status: 'failed',
          code: permissionDenied ? 'PERMISSION_DENIED' : 'UPLOAD_FAILED',
          message: h5Message(permissionDenied
            ? 'enterprise.admin.h5.files.permissionDenied'
            : 'enterprise.admin.h5.files.failed'),
        };
      }
    },
  };
}
