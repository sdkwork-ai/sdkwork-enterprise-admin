import { useCallback, useState } from 'react';
import { h5Message } from '@sdkwork/enterprise-admin-h5-commons';
import {
  calculateUploadPercent,
  type DriveUploadInput,
  type DriveUploadPort,
  type DriveUploadProgress,
  type DriveUploadResult,
} from '@sdkwork/enterprise-admin-h5-core';

export type DriveUploadState =
  | { readonly status: 'idle' }
  | { readonly status: 'uploading'; readonly progress: DriveUploadProgress; readonly percent: number }
  | { readonly status: 'completed'; readonly result: DriveUploadResult }
  | { readonly status: 'failed'; readonly message: string };

export function useDriveUpload(uploadPort: DriveUploadPort, input: DriveUploadInput | null) {
  const [state, setState] = useState<DriveUploadState>({ status: 'idle' });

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
    try {
      const result = await uploadPort.uploadAttachment(input, {
        onProgress(progress) {
          setState({ status: 'uploading', progress, percent: calculateUploadPercent(progress) });
        },
      });
      setState({ status: 'completed', result });
    } catch {
      setState({
        status: 'failed',
        message: h5Message('enterprise.admin.h5.files.failed'),
      });
    }
  }, [input, uploadPort]);

  return { state, upload, reset: () => setState({ status: 'idle' }) };
}
