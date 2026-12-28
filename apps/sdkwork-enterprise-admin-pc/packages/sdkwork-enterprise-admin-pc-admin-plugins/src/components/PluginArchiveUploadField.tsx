import { useId, useState } from 'react';
import type { PluginsMessages } from '../i18n/manifest.ts';
import { formatMessage } from '../formatMessage.ts';
import { formatByteSize } from '../pluginsArtifactForm.ts';

export interface PluginArchiveUploadFieldProps {
  readonly fileName: string;
  readonly driveUri: string;
  /** Legacy server-stored key, shown only for artifacts created before Drive direct upload. */
  readonly storageKey: string;
  readonly checksumSha256: string;
  readonly sizeBytes: string;
  readonly manifestFilePath: string;
  readonly busy: boolean;
  readonly uploading: boolean;
  readonly error: string | null;
  readonly messages: PluginsMessages;
  readonly onFilePicked: (file: File) => void;
  readonly onRemove: () => void;
}

/**
 * ZIP archive picker for the plugin artifact source. The operator picks (or
 * drops) a `.zip`; the parent uploads it straight to sdkwork-drive through
 * the generated Drive uploader and feeds the verified descriptor back through
 * the props, so checksum and size come from the uploaded bytes.
 */
export function PluginArchiveUploadField({
  fileName,
  driveUri,
  storageKey,
  checksumSha256,
  sizeBytes,
  manifestFilePath,
  busy,
  uploading,
  error,
  messages,
  onFilePicked,
  onRemove,
}: PluginArchiveUploadFieldProps) {
  const id = useId();
  const inputId = `${id}-file`;
  const [dragActive, setDragActive] = useState(false);
  const disabled = busy || uploading;
  const hasFile = fileName.trim().length > 0 || driveUri.trim().length > 0 || storageKey.trim().length > 0;
  const sizeDisplay = formatByteSize(sizeBytes, messages.locale);
  const shortChecksum = checksumSha256.length > 16
    ? `${checksumSha256.slice(0, 12)}…${checksumSha256.slice(-4)}`
    : checksumSha256;

  const pick = (file: File | null | undefined): void => {
    if (file !== null && file !== undefined && !disabled) onFilePicked(file);
  };

  return (
    <div className="ea-plugins-upload-field">
      <div
        className={`ea-plugins-upload-zone${dragActive ? ' is-drag-active' : ''}${driveUri.length > 0 || storageKey.length > 0 ? ' is-stored' : ''}`}
        data-upload-drag-active={dragActive || undefined}
        onDragOver={(event) => {
          event.preventDefault();
          setDragActive(true);
        }}
        onDragLeave={() => setDragActive(false)}
        onDrop={(event) => {
          event.preventDefault();
          setDragActive(false);
          pick(event.dataTransfer.files?.[0]);
        }}
      >
        <div className="ea-plugins-upload-copy">
          <strong>{messages.uploadZoneTitle}</strong>
          <small>{messages.uploadZoneHint}</small>
        </div>
        <label className="ea-button ea-plugins-upload-select" htmlFor={inputId}>
          {hasFile ? messages.uploadReplaceFile : messages.uploadSelectFile}
        </label>
        <input
          id={inputId}
          type="file"
          accept=".zip,application/zip"
          className="ea-plugins-upload-input"
          disabled={disabled}
          aria-label={hasFile ? messages.uploadReplaceFile : messages.uploadSelectFile}
          onChange={(event) => {
            pick(event.target.files?.[0]);
            event.target.value = '';
          }}
        />
      </div>

      {hasFile ? (
        <div className="ea-plugins-upload-file-card">
          <div className="ea-plugins-upload-file-main">
            <span className="ea-plugins-upload-file-name" title={fileName}>{fileName || driveUri || storageKey}</span>
            {sizeDisplay !== null ? (
              <small>{formatMessage(messages.sizeBytesPreview, { size: sizeDisplay.compact })}</small>
            ) : null}
            {uploading ? (
              <small role="status">{messages.uploadingArchive}</small>
            ) : driveUri.length > 0 || storageKey.length > 0 ? (
              <small className="ea-plugins-upload-stored-badge">{messages.uploadStored}</small>
            ) : null}
          </div>
          <dl className="ea-plugins-upload-meta">
            {checksumSha256.length > 0 ? (
              <div>
                <dt>{messages.checksumSha256}</dt>
                <dd><code title={checksumSha256}>{shortChecksum}</code></dd>
              </div>
            ) : null}
            {driveUri.length > 0 ? (
              <div>
                <dt>{messages.driveUri}</dt>
                <dd><code>{driveUri}</code></dd>
              </div>
            ) : storageKey.length > 0 ? (
              <div>
                <dt>{messages.storageKey}</dt>
                <dd><code>{storageKey}</code></dd>
              </div>
            ) : null}
            {manifestFilePath.length > 0 ? (
              <div>
                <dt>{messages.artifactSourceSection}</dt>
                <dd>{formatMessage(messages.detectedManifestFile, { path: manifestFilePath })}</dd>
              </div>
            ) : null}
          </dl>
          <button
            type="button"
            className="ea-plugins-upload-remove"
            aria-label={messages.uploadRemoveFile}
            disabled={disabled}
            onClick={onRemove}
          >
            ×
          </button>
        </div>
      ) : null}

      {error !== null ? (
        <p className="ea-plugins-field-error" role="alert">{error}</p>
      ) : null}
    </div>
  );
}
