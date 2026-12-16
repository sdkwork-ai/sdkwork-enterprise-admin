import { useId, useState } from 'react';
import type { SkillsMessages } from '../i18n/manifest.ts';
import { formatMessage } from '../i18n/format.ts';
import { formatByteSize } from '../skillsArtifactForm.ts';

export interface SkillArchiveUploadFieldProps {
  readonly fileName: string;
  readonly storageKey: string;
  readonly checksumSha256: string;
  readonly sizeBytes: string;
  readonly skillFilePath: string;
  readonly busy: boolean;
  readonly uploading: boolean;
  readonly error: string | null;
  readonly messages: SkillsMessages;
  readonly onFilePicked: (file: File) => void;
  readonly onRemove: () => void;
}

/**
 * ZIP archive picker shared by the multi-source tabs and the single-source
 * artifact form. The operator picks (or drops) a `.zip`; the parent uploads
 * it to `skillPackages.uploadArchive` and feeds the verified descriptor back
 * through the props, so checksum/size/skill-file are always server-derived.
 */
export function SkillArchiveUploadField({
  fileName,
  storageKey,
  checksumSha256,
  sizeBytes,
  skillFilePath,
  busy,
  uploading,
  error,
  messages,
  onFilePicked,
  onRemove,
}: SkillArchiveUploadFieldProps) {
  const id = useId();
  const inputId = `${id}-file`;
  const [dragActive, setDragActive] = useState(false);
  const disabled = busy || uploading;
  const hasFile = fileName.trim().length > 0 || storageKey.trim().length > 0;
  const sizeDisplay = formatByteSize(sizeBytes, messages.locale);
  const shortChecksum = checksumSha256.length > 16
    ? `${checksumSha256.slice(0, 12)}…${checksumSha256.slice(-4)}`
    : checksumSha256;

  const pick = (file: File | null | undefined): void => {
    if (file !== null && file !== undefined && !disabled) onFilePicked(file);
  };

  return (
    <div className="ea-skills-upload-field">
      <div
        className={`ea-skills-upload-zone${dragActive ? ' is-drag-active' : ''}${storageKey.length > 0 ? ' is-stored' : ''}`}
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
        <div className="ea-skills-upload-copy">
          <strong>{messages.uploadZoneTitle}</strong>
          <small>{messages.uploadZoneHint}</small>
        </div>
        <label className="ea-button ea-skills-upload-select" htmlFor={inputId}>
          {hasFile ? messages.uploadReplaceFile : messages.uploadSelectFile}
        </label>
        <input
          id={inputId}
          type="file"
          accept=".zip,application/zip"
          className="ea-skills-upload-input"
          disabled={disabled}
          aria-label={hasFile ? messages.uploadReplaceFile : messages.uploadSelectFile}
          onChange={(event) => {
            pick(event.target.files?.[0]);
            event.target.value = '';
          }}
        />
      </div>

      {hasFile ? (
        <div className="ea-skills-upload-file-card">
          <div className="ea-skills-upload-file-main">
            <span className="ea-skills-upload-file-name" title={fileName}>{fileName || storageKey}</span>
            {sizeDisplay !== null ? (
              <small>{formatMessage(messages.sizeBytesPreview, { size: sizeDisplay.compact })}</small>
            ) : null}
            {uploading ? (
              <small role="status">{messages.uploadingArchive}</small>
            ) : storageKey.length > 0 ? (
              <small className="ea-skills-upload-stored-badge">{messages.uploadStored}</small>
            ) : null}
          </div>
          <dl className="ea-skills-upload-meta">
            {checksumSha256.length > 0 ? (
              <div>
                <dt>{messages.checksumSha256}</dt>
                <dd><code title={checksumSha256}>{shortChecksum}</code></dd>
              </div>
            ) : null}
            {storageKey.length > 0 ? (
              <div>
                <dt>{messages.storageKey}</dt>
                <dd><code>{storageKey}</code></dd>
              </div>
            ) : null}
            {skillFilePath.length > 0 ? (
              <div>
                <dt>{messages.artifactEntrypoint}</dt>
                <dd>{formatMessage(messages.detectedSkillFile, { path: skillFilePath })}</dd>
              </div>
            ) : null}
          </dl>
          <button
            type="button"
            className="ea-skills-upload-remove"
            aria-label={messages.uploadRemoveFile}
            disabled={disabled}
            onClick={onRemove}
          >
            ×
          </button>
        </div>
      ) : null}

      {error !== null ? (
        <p className="ea-skills-field-error" role="alert">{error}</p>
      ) : null}
    </div>
  );
}
