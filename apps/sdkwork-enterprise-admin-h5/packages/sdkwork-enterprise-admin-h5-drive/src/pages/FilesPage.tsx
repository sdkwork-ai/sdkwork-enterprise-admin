import { useMemo, useState } from 'react';
import { h5Message } from '@sdkwork/enterprise-admin-h5-commons';
import type { DriveUploadPort } from '@sdkwork/enterprise-admin-h5-core';

import { useDriveUpload } from '../hooks/useDriveUpload.js';

export function FilesPage({ uploadPort }: { readonly uploadPort: DriveUploadPort }) {
  const [file, setFile] = useState<File | null>(null);
  const input = useMemo(() => file === null ? null : {
    file,
    fileName: file.name,
    contentType: file.type || 'application/octet-stream',
  }, [file]);
  const { state, upload, reset } = useDriveUpload(uploadPort, input);

  return (
    <section className="admin-page" aria-labelledby="files-title">
      <header className="page-heading">
        <p className="eyebrow">Drive</p>
        <h1 id="files-title">{h5Message('enterprise.admin.h5.files.title')}</h1>
        <p>{h5Message('enterprise.admin.h5.files.body')}</p>
      </header>
      <div className="card upload-card">
        <label className="file-picker">
          <span>{h5Message('enterprise.admin.h5.files.choose')}</span>
          <input
            type="file"
            accept="*/*"
            onChange={(event) => {
              setFile(event.currentTarget.files?.[0] ?? null);
              reset();
            }}
          />
        </label>
        {file ? <p className="file-name">{file.name} · {file.size} bytes</p> : (
          <p className="empty-copy" role="status">{h5Message('enterprise.admin.h5.files.empty')}</p>
        )}
        <button className="primary-button" type="button" disabled={!file || state.status === 'uploading'} onClick={() => void upload()}>
          {state.status === 'uploading'
            ? `${h5Message('enterprise.admin.h5.files.uploading')} ${state.percent}%`
            : h5Message('enterprise.admin.h5.files.upload')}
        </button>
        {state.status === 'uploading' ? (
          <div className="progress-track" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={state.percent}>
            <span style={{ width: `${state.percent}%` }} />
          </div>
        ) : null}
        {state.status === 'completed' ? (
          <p className="success-copy" role="status">
            {h5Message('enterprise.admin.h5.files.complete')}: {state.result.nodeId ?? state.result.uploadItemId}
          </p>
        ) : null}
        {state.status === 'failed' ? (
          <div className="error-copy" role="alert">
            <p>{state.message}</p>
            {state.code === 'UPLOAD_FAILED' ? (
              <button type="button" onClick={() => void upload()}>{h5Message('enterprise.admin.h5.files.retry')}</button>
            ) : null}
          </div>
        ) : null}
      </div>
    </section>
  );
}
