import { h5Message } from '@sdkwork/enterprise-admin-h5-commons';
import type {
  DriveFileEntry,
  DriveFilesPort,
  DriveFilesQuery,
} from '@sdkwork/enterprise-admin-h5-core';

export type DriveFilesFailureCode = 'PERMISSION_DENIED' | 'LOAD_FAILED';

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

export type DriveFilesOutcome =
  | {
      readonly status: 'loaded';
      readonly items: readonly DriveFileEntry[];
      readonly nextPageToken?: string;
    }
  | {
      readonly status: 'failed';
      readonly code: DriveFilesFailureCode;
      readonly message: string;
    };

export interface DriveFilesService {
  list(query: DriveFilesQuery): Promise<DriveFilesOutcome>;
}

export function createDriveFilesService(filesPort: DriveFilesPort): DriveFilesService {
  return {
    async list(query) {
      try {
        const page = await filesPort.list(query);
        return page.nextPageToken === undefined
          ? { status: 'loaded', items: page.items }
          : { status: 'loaded', items: page.items, nextPageToken: page.nextPageToken };
      } catch (reason) {
        const permissionDenied = isPermissionDenied(reason);
        return {
          status: 'failed',
          code: permissionDenied ? 'PERMISSION_DENIED' : 'LOAD_FAILED',
          message: h5Message(permissionDenied
            ? 'enterprise.admin.h5.files.listPermissionDenied'
            : 'enterprise.admin.h5.files.loadFailed'),
        };
      }
    },
  };
}
