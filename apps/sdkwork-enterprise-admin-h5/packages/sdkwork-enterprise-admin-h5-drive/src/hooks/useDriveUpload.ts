import { useCallback, useMemo, useState } from 'react';
import {
  calculateUploadPercent,
  type DriveUploadInput,
  type DriveUploadPort,
  type DriveUploadProgress,
  type DriveUploadResult,
} from '@sdkwork/enterprise-admin-h5-core';

import { createDriveUploadService, type DriveUploadFailureCode } from '../services/driveUploadService.js';

export type DriveUploadState =
  | { readonly status: 'idle' }
  | { readonly status: 'uploading'; readonly progress: DriveUploadProgress; readonly percent: number }
  | { readonly status: 'completed'; readonly result: DriveUploadResult }
  | { readonly status: 'failed'; readonly code: DriveUploadFailureCode; readonly message: string };

export function useDriveUpload(uploadPort: DriveUploadPort, input: DriveUploadInput | null) {
  const [state, setState] = useState<DriveUploadState>({ status: 'idle' });
  const uploadService = useMemo(() => createDriveUploadService(uploadPort), [uploadPort]);

  const upload = useCallback(async () => {
    if (!input) return;
    setState({
      status: 'uploading',
      progress: {
        uploadedBytes: 0,
        totalBytes: input.file.size,
        uploadedPartsCount: 0,
        totalParts: 1,
        status: 'prepared',
      },
      percent: 0,
    });
    const outcome = await uploadService.uploadAttachment(input, {
      onProgress(progress) {
        setState({ status: 'uploading', progress, percent: calculateUploadPercent(progress) });
      },
    });
    setState(outcome.status === 'completed'
      ? { status: 'completed', result: outcome.result }
      : { status: 'failed', code: outcome.code, message: outcome.message });
  }, [input, uploadService]);

  const reset = useCallback(() => setState({ status: 'idle' }), []);

  return { state, upload, reset };
}
