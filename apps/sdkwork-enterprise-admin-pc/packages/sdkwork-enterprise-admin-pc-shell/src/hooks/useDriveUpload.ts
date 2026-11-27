import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  DriveUploadPort,
  DriveUploadProgress,
  DriveUploadResult,
} from '@sdkwork/enterprise-admin-pc-core';

export interface DriveUploadError {
  readonly kind: 'validation' | 'upload';
  readonly message: string;
}

const uploadResourceType = 'enterprise_admin_attachment';
const uploadResourceId = 'sdkwork-enterprise-admin-pc';

export function useDriveUpload(uploadPort: DriveUploadPort | null) {
  const [file, setFile] = useState<File | null>(null);
  const [progress, setProgress] = useState<DriveUploadProgress | null>(null);
  const [result, setResult] = useState<DriveUploadResult | null>(null);
  const [error, setError] = useState<DriveUploadError | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const controllerRef = useRef<AbortController | null>(null);

  useEffect(() => () => controllerRef.current?.abort(), []);

  const selectFile = useCallback((nextFile: File | null) => {
    setResult(null);
    setProgress(null);
    setError(null);
    if (nextFile !== null && nextFile.size === 0) {
      setFile(null);
      setError({ kind: 'validation', message: 'Choose a file whose size is greater than zero.' });
      return;
    }
    setFile(nextFile);
  }, []);

  const upload = useCallback(async () => {
    if (uploadPort === null) {
      setError({ kind: 'validation', message: 'Drive upload is unavailable until the API base URL is configured.' });
      return;
    }
    if (file === null) {
      setError({ kind: 'validation', message: 'Choose a file before starting the upload.' });
      return;
    }

    const controller = new AbortController();
    controllerRef.current = controller;
    setIsUploading(true);
    setError(null);
    setResult(null);
    setProgress({
      uploadedBytes: 0,
      totalBytes: file.size,
      uploadedPartsCount: 0,
      totalParts: 0,
      status: 'prepared',
    });

    try {
      const uploadResult = await uploadPort.uploadAttachment({
        file,
        fileName: file.name,
        contentType: file.type,
        appResourceType: uploadResourceType,
        appResourceId: uploadResourceId,
        scene: 'enterprise_admin_file_center',
        source: 'sdkwork-enterprise-admin-pc',
      }, {
        signal: controller.signal,
        onProgress: setProgress,
      });
      setResult(uploadResult);
    } catch (cause) {
      if (controller.signal.aborted || (cause instanceof DOMException && cause.name === 'AbortError')) {
        setError({ kind: 'upload', message: 'Upload cancelled. You can retry when ready.' });
      } else {
        setError({
          kind: 'upload',
          message: cause instanceof Error ? cause.message : 'The upload failed because of an unknown error.',
        });
      }
    } finally {
      setIsUploading(false);
      controllerRef.current = null;
    }
  }, [file, uploadPort]);

  const cancel = useCallback(() => controllerRef.current?.abort(), []);

  const reset = useCallback(() => {
    controllerRef.current?.abort();
    setFile(null);
    setProgress(null);
    setResult(null);
    setError(null);
    setIsUploading(false);
  }, []);

  return {
    file,
    progress,
    result,
    error,
    isUploading,
    selectFile,
    upload,
    cancel,
    reset,
  };
}
