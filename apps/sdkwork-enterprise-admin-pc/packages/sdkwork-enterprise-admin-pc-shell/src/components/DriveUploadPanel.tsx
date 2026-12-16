import { useState } from 'react';
import { formatBytes } from '@sdkwork/utils/bytes';
import { calculateUploadPercent, type DriveUploadPort } from '@sdkwork/enterprise-admin-pc-core';
import { useDriveUpload } from '../hooks/useDriveUpload';
import { useConsoleLocale } from './ConsoleLocaleContext.js';
import { filesUploadEnUs } from '../i18n/en-US/enterprise/files/upload.js';
import { filesUploadZhCn } from '../i18n/zh-CN/enterprise/files/upload.js';

function formatMessage(template: string, values: Readonly<Record<string, string>>): string {
  return Object.entries(values).reduce((text, [name, value]) => text.replaceAll(`{${name}}`, value), template);
}

export function DriveUploadPanel({ uploadPort }: { readonly uploadPort: DriveUploadPort | null }) {
  const upload = useDriveUpload(uploadPort);
  const { locale, formatNumber } = useConsoleLocale();
  const messages = locale === 'zh-CN' ? filesUploadZhCn : filesUploadEnUs;
  const percent = upload.progress === null ? 0 : calculateUploadPercent(upload.progress);
  const [dragActive, setDragActive] = useState(false);

  return (
    <section className="ea-upload-panel" aria-labelledby="drive-upload-title">
      <div className="ea-upload-heading">
        <div>
          <p className="ea-eyebrow">{messages.uploadEyebrow}</p>
          <h3 id="drive-upload-title">{messages.uploadTitle}</h3>
          <p>{messages.uploadDescription}</p>
        </div>
        <span className="ea-upload-profile">{messages.attachment}</span>
      </div>

      <label
        className={`ea-file-drop${dragActive ? ' is-drag-active' : ''}`}
        data-upload-drag-active={dragActive || undefined}
        onDragOver={(event) => {
          event.preventDefault();
          setDragActive(true);
        }}
        onDragLeave={() => setDragActive(false)}
        onDrop={(event) => {
          event.preventDefault();
          setDragActive(false);
          if (!upload.isUploading) upload.selectFile(event.dataTransfer.files?.[0] ?? null);
        }}
      >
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
          <strong>{upload.file?.name ?? messages.chooseFile}</strong>
          <small>{upload.file === null ? messages.supportedFiles : formatBytes(upload.file.size)}</small>
        </span>
      </label>

      {upload.progress !== null && (
        <div className="ea-progress-block" role="status" aria-live="polite">
          <div className="ea-progress-copy">
            <span>{messages.phases[upload.progress.status]}</span>
            <strong>{formatNumber(percent)}%</strong>
          </div>
          <progress max={100} value={percent} aria-label={messages.uploadProgress}>{formatNumber(percent)}%</progress>
          <p>
            {formatMessage(messages.bytesProgress, { uploaded: formatBytes(upload.progress.uploadedBytes), total: formatBytes(upload.progress.totalBytes) })}
            {upload.progress.totalParts > 0 ? formatMessage(messages.partsProgress, { uploaded: formatNumber(upload.progress.uploadedPartsCount), total: formatNumber(upload.progress.totalParts) }) : ''}
          </p>
        </div>
      )}

      {upload.error !== null && (
        <div className="ea-message is-error" role="alert">
          <strong>{upload.error.kind === 'validation' ? messages.checkInput : messages.uploadFailed}</strong>
          <p>{messages[upload.error.code]}</p>
        </div>
      )}

      {upload.result !== null && (
        <div className="ea-message is-success" role="status">
          <strong>{messages.uploadCompleted}</strong>
          <p>{messages.uploadCompletedDescription}</p>
          <dl>
            <div><dt>{messages.uploadItem}</dt><dd><code>{upload.result.uploadItemId}</code></dd></div>
            <div><dt>{messages.session}</dt><dd><code>{upload.result.uploadSessionId}</code></dd></div>
            {upload.result.nodeId !== null && <div><dt>{messages.node}</dt><dd><code>{upload.result.nodeId}</code></dd></div>}
          </dl>
        </div>
      )}

      {uploadPort === null && upload.error === null && (
        <div className="ea-message is-warning" role="status">
          <strong>{messages.notConfigured}</strong>
          <p>{messages.notConfiguredDescription}</p>
        </div>
      )}

      <div className="ea-upload-actions">
        <button
          type="button"
          className="ea-button is-primary"
          onClick={() => void upload.upload()}
          disabled={upload.isUploading || upload.file === null || uploadPort === null}
        >
          {upload.isUploading ? messages.uploading : messages.uploadToDrive}
        </button>
        {upload.isUploading && (
          <button type="button" className="ea-button" onClick={upload.cancel}>{messages.cancel}</button>
        )}
        {(upload.file !== null || upload.result !== null || upload.error !== null) && !upload.isUploading && (
          <button type="button" className="ea-button is-ghost" onClick={upload.reset}>{messages.reset}</button>
        )}
      </div>
    </section>
  );
}
