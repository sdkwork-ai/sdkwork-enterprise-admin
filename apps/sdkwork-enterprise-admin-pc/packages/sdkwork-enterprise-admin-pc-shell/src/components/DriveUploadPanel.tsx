import { formatBytes } from '@sdkwork/utils/bytes';
import { calculateUploadPercent, type DriveUploadPort } from '@sdkwork/enterprise-admin-pc-core';
import { useDriveUpload } from '../hooks/useDriveUpload';
export function DriveUploadPanel({ uploadPort }: { readonly uploadPort: DriveUploadPort | null }) {
  const upload = useDriveUpload(uploadPort);
  const percent = upload.progress === null ? 0 : calculateUploadPercent(upload.progress);

  return (
    <section className="ea-upload-panel" aria-labelledby="drive-upload-title">
      <div className="ea-upload-heading">
        <div>
          <p className="ea-eyebrow">Drive uploader</p>
          <h3 id="drive-upload-title">Upload an attachment</h3>
          <p>Files are uploaded through the Drive app SDK uploader with progress and cancellation.</p>
        </div>
        <span className="ea-upload-profile">attachment</span>
      </div>

      <label className="ea-file-drop">
        <input
          type="file"
          onChange={(event) => {
            upload.selectFile(event.currentTarget.files?.[0] ?? null);
            event.currentTarget.value = '';
          }}
          disabled={upload.isUploading}
        />
        <span className="ea-file-drop-icon" aria-hidden="true">⇧</span>
        <span>
          <strong>{upload.file?.name ?? 'Choose a file'}</strong>
          <small>{upload.file === null ? 'Any file type supported by Drive' : formatBytes(upload.file.size)}</small>
        </span>
      </label>

      {upload.progress !== null && (
        <div className="ea-progress-block" role="status" aria-live="polite">
          <div className="ea-progress-copy">
            <span>{upload.progress.status.replaceAll('_', ' ')}</span>
            <strong>{percent}%</strong>
          </div>
          <progress max={100} value={percent} aria-label="Upload progress">{percent}%</progress>
          <p>
            {formatBytes(upload.progress.uploadedBytes)} of {formatBytes(upload.progress.totalBytes)}
            {upload.progress.totalParts > 0 ? ` · ${upload.progress.uploadedPartsCount}/${upload.progress.totalParts} parts` : ''}
          </p>
        </div>
      )}

      {upload.error !== null && (
        <div className="ea-message is-error" role="alert">
          <strong>{upload.error.kind === 'validation' ? 'Check the upload input' : 'Upload failed'}</strong>
          <p>{upload.error.message}</p>
        </div>
      )}

      {upload.result !== null && (
        <div className="ea-message is-success" role="status">
          <strong>Upload completed</strong>
          <p>Drive created the attachment and completed the upload session.</p>
          <dl>
            <div><dt>Upload item</dt><dd><code>{upload.result.uploadItemId}</code></dd></div>
            <div><dt>Session</dt><dd><code>{upload.result.uploadSessionId}</code></dd></div>
            {upload.result.nodeId !== null && <div><dt>Node</dt><dd><code>{upload.result.nodeId}</code></dd></div>}
          </dl>
        </div>
      )}

      {uploadPort === null && upload.error === null && (
        <div className="ea-message is-warning" role="status">
          <strong>Drive is not configured</strong>
          <p>Set VITE_SDKWORK_API_BASE_URL to enable the uploader.</p>
        </div>
      )}

      <div className="ea-upload-actions">
        <button
          type="button"
          className="ea-button is-primary"
          onClick={() => void upload.upload()}
          disabled={upload.isUploading || upload.file === null || uploadPort === null}
        >
          {upload.isUploading ? 'Uploading…' : 'Upload to Drive'}
        </button>
        {upload.isUploading && (
          <button type="button" className="ea-button" onClick={upload.cancel}>Cancel</button>
        )}
        {(upload.file !== null || upload.result !== null || upload.error !== null) && !upload.isUploading && (
          <button type="button" className="ea-button is-ghost" onClick={upload.reset}>Reset</button>
        )}
      </div>
    </section>
  );
}
