import { useEffect, useMemo, useState } from 'react';
import { h5Message } from '@sdkwork/enterprise-admin-h5-commons';
import type {
  DriveFileEntry,
  DriveFilesPort,
  DriveUploadPort,
} from '@sdkwork/enterprise-admin-h5-core';

import { useDriveFiles } from '../hooks/useDriveFiles.js';
import { useDriveUpload } from '../hooks/useDriveUpload.js';

function formatDriveFileSize(size: number | null): string {
  if (size === null) return h5Message('enterprise.admin.h5.files.unknownSize');
  if (size < 1024) return `${size} B`;
  if (size < 1024 * 1024) return `${(size / 1024).toFixed(1)} KB`;
  if (size < 1024 * 1024 * 1024) return `${(size / (1024 * 1024)).toFixed(1)} MB`;
  return `${(size / (1024 * 1024 * 1024)).toFixed(1)} GB`;
}

function formatDriveFileUpdatedAt(updatedAt: string): string {
  const date = new Date(updatedAt);
  return Number.isNaN(date.getTime()) ? updatedAt : date.toLocaleString();
}

function describeDriveFileKind(entry: DriveFileEntry): string {
  if (entry.kind === 'folder') return h5Message('enterprise.admin.h5.files.kindFolder');
  return entry.mimeType ?? h5Message('enterprise.admin.h5.files.kindFile');
}

export function FilesPage({
  uploadPort,
  filesPort,
}: {
  readonly uploadPort: DriveUploadPort;
  readonly filesPort: DriveFilesPort;
}) {
  const [file, setFile] = useState<File | null>(null);
  const input = useMemo(() => file === null ? null : {
    file,
    fileName: file.name,
    contentType: file.type || 'application/octet-stream',
  }, [file]);
  const { state, upload, reset } = useDriveUpload(uploadPort, input);
  const { state: filesState, reload, loadMore } = useDriveFiles(filesPort);

  useEffect(() => {
    if (state.status === 'completed') void reload();
  }, [reload, state.status]);

  return (
    <section className="admin-page" aria-labelledby="files-title">
      <header className="page-heading">
        <p className="eyebrow">Drive</p>
        <h1 id="files-title">{h5Message('enterprise.admin.h5.files.title')}</h1>
        <p>{h5Message('enterprise.admin.h5.files.body')}</p>
      </header>
      <section className="card files-card" aria-labelledby="files-list-title" aria-busy={filesState.status === 'loading'}>
        <h2 id="files-list-title">{h5Message('enterprise.admin.h5.files.listTitle')}</h2>
        {filesState.status === 'loading' && filesState.items.length === 0 ? (
          <p className="empty-copy" role="status">{h5Message('enterprise.admin.h5.files.loading')}</p>
        ) : null}
        {filesState.status === 'error' ? (
          <div className="error-copy" role="alert">
            <p>{filesState.message}</p>
            <button type="button" onClick={() => void reload()}>{h5Message('enterprise.admin.h5.files.retry')}</button>
          </div>
        ) : null}
        {filesState.status === 'empty' ? (
          <p className="empty-copy" role="status">{h5Message('enterprise.admin.h5.files.listEmpty')}</p>
        ) : null}
        {filesState.items.length > 0 ? (
          <ul className="file-list">
            {filesState.items.map((entry) => (
              <li className="file-row" key={entry.id}>
                <span className="file-row-name">{entry.name}</span>
                <span className="file-row-meta">
                  {describeDriveFileKind(entry)} · {formatDriveFileSize(entry.size)} ·{' '}
                  {h5Message('enterprise.admin.h5.files.updated')} {formatDriveFileUpdatedAt(entry.updatedAt)}
                </span>
              </li>
            ))}
          </ul>
        ) : null}
        {filesState.message !== null && filesState.status !== 'error' ? (
          <div className="error-copy" role="alert">
            <p>{filesState.message}</p>
            <button type="button" onClick={() => void loadMore()}>{h5Message('enterprise.admin.h5.files.retry')}</button>
          </div>
        ) : null}
        {filesState.nextPageToken !== null ? (
          <button
            className="secondary-button"
            type="button"
            disabled={filesState.loadingMore}
            onClick={() => void loadMore()}
          >
            {filesState.loadingMore
              ? h5Message('enterprise.admin.h5.files.loadingMore')
              : h5Message('enterprise.admin.h5.files.loadMore')}
          </button>
        ) : null}
      </section>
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
