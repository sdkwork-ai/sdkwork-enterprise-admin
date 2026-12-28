import { useId, useState } from 'react';
import type { DrivePickerPort } from '@sdkwork/enterprise-admin-pc-core';
import { createDriveUriFieldLabels, DriveUriField } from '@sdkwork/enterprise-admin-pc-ui';
import type { PluginsMessages } from '../i18n/manifest.ts';
import { formatMessage } from '../formatMessage.ts';
import {
  SHA256_PATTERN,
  formatByteSize,
  pluginArtifactSourceLabel,
  uploadedPluginArchiveDraft,
  zipFileValidationError,
  type PluginArtifactFormValues,
  type PluginArtifactSourceKind,
} from '../pluginsArtifactForm.ts';
import type { EnterpriseUploadedPluginArchive } from '../services/enterpriseAdminPluginsService.ts';
import { PluginArchiveUploadField } from './PluginArchiveUploadField.tsx';

const SOURCE_KINDS: readonly PluginArtifactSourceKind[] = [
  'upload',
  'drive_file',
  'drive_directory',
  'git',
  'none',
];

function sourceHint(kind: PluginArtifactSourceKind, messages: PluginsMessages): string {
  switch (kind) {
    case 'none':
      return messages.sourceNoneHint;
    case 'drive_file':
      return messages.sourceDriveFileHint;
    case 'drive_directory':
      return messages.sourceDriveDirectoryHint;
    case 'git':
      return messages.sourceGitHint;
    case 'upload':
      return messages.sourceUploadHint;
  }
}

export interface PluginArtifactSourceFieldsProps {
  readonly values: PluginArtifactFormValues;
  readonly update: (patch: Partial<PluginArtifactFormValues>) => void;
  readonly messages: PluginsMessages;
  readonly busy: boolean;
  /** Uploads a picked ZIP through the service port; absent disables the picker. */
  readonly onUploadFile?: (file: File) => Promise<EnterpriseUploadedPluginArchive>;
  /** Notified after a successful upload so the host form can autofill identity fields. */
  readonly onArchiveUploaded?: (uploaded: EnterpriseUploadedPluginArchive) => void;
  /** Drive directory read surface for the locator picker; absent disables picking. */
  readonly drivePickerPort?: DrivePickerPort;
}

/**
 * Single-source artifact picker for the plugin create/edit form. Only the
 * selected source kind's inputs render; switching kinds preserves typed
 * values, and an upload source can only be completed through a real ZIP
 * upload (never a hand-typed checksum).
 */
export function PluginArtifactSourceFields({
  values,
  update,
  messages,
  busy,
  onUploadFile,
  onArchiveUploaded,
  drivePickerPort,
}: PluginArtifactSourceFieldsProps) {
  const id = useId();
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const fieldId = (name: string): string => `${id}-${name}`;
  const hintId = (name: string): string => `${fieldId(name)}-hint`;
  const errorId = (name: string): string => `${fieldId(name)}-error`;
  const checksumInvalid = values.checksumSha256.trim().length > 0 && !SHA256_PATTERN.test(values.checksumSha256.trim());
  const repositoryUrlInvalid = values.repositoryUrl.trim().length > 0 && !/^https:\/\/\S+$/u.test(values.repositoryUrl.trim());
  const sizeInvalid = values.sizeBytes.trim().length > 0 && !/^\d+$/u.test(values.sizeBytes.trim());
  const sizeDisplay = formatByteSize(values.sizeBytes, messages.locale);

  const describe = (name: string, invalid: boolean): string => {
    const ids = [hintId(name)];
    if (invalid) ids.push(errorId(name));
    return ids.join(' ');
  };

  const handleUploadFile = async (file: File): Promise<void> => {
    const invalid = zipFileValidationError(file.name, file.size, messages);
    if (invalid !== null) {
      setUploadError(invalid);
      return;
    }
    if (onUploadFile === undefined) {
      setUploadError(messages.uploadNotStored);
      return;
    }
    setUploadError(null);
    setUploading(true);
    update({
      uploadFileName: file.name,
      uploadDriveUri: '',
      uploadStorageKey: '',
      uploadManifestFilePath: '',
      uploadDetectedName: '',
      uploadDetectedDescription: '',
      uploadDetectedVersion: '',
      checksumSha256: '',
      sizeBytes: '',
    });
    try {
      const uploaded = await onUploadFile(file);
      update(uploadedPluginArchiveDraft(file.name, uploaded));
      onArchiveUploaded?.(uploaded);
    } catch {
      setUploadError(messages.uploadFailed);
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="ea-plugins-artifact-form">
      <fieldset className="ea-plugins-source-picker">
        <legend>{messages.artifactSourceSection}</legend>
        <p id={hintId('source-kind')} className="ea-plugins-field-hint">{messages.artifactSourceHint}</p>
        <div
          className="ea-plugins-source-tabs"
          role="radiogroup"
          aria-label={messages.artifactSourceSection}
          aria-describedby={`${hintId('source-kind')} ${hintId('selected-kind')}`}
        >
          {SOURCE_KINDS.map((kind) => (
            <label
              key={kind}
              className={`ea-plugins-source-tab${values.sourceKind === kind ? ' is-selected' : ''}`}
            >
              <input
                type="radio"
                name={fieldId('source-kind')}
                value={kind}
                checked={values.sourceKind === kind}
                disabled={busy}
                onChange={() => update({ sourceKind: kind })}
              />
              <span>{kind === 'none' ? messages.sourceNone : pluginArtifactSourceLabel(kind, messages)}</span>
            </label>
          ))}
        </div>
        <p id={hintId('selected-kind')} className="ea-plugins-source-description">{sourceHint(values.sourceKind, messages)}</p>
      </fieldset>

      {values.sourceKind === 'drive_directory' || values.sourceKind === 'drive_file' ? (
        <DriveUriField
          labels={createDriveUriFieldLabels(messages.locale, { label: messages.driveUri, hint: messages.driveUriHint })}
          kind={values.sourceKind === 'drive_file' ? 'file' : 'folder'}
          value={values.driveUri}
          required
          disabled={busy}
          {...(drivePickerPort === undefined ? {} : { pickerPort: drivePickerPort })}
          onChange={(selection) => update(selection === null
            ? { driveUri: '', checksumSha256: '', sizeBytes: '' }
            : {
                driveUri: selection.uri,
                ...(selection.checksumSha256 !== undefined ? { checksumSha256: selection.checksumSha256 } : {}),
                ...(selection.sizeBytes !== undefined ? { sizeBytes: selection.sizeBytes } : {}),
              })}
        />
      ) : null}

      {values.sourceKind === 'drive_file' ? (
        <div className="ea-form-grid">
          <label className="ea-form-field" htmlFor={fieldId('checksum')}>
            <span>{messages.checksumSha256} <em aria-hidden="true">*</em></span>
            <input
              id={fieldId('checksum')}
              value={values.checksumSha256}
              disabled={busy}
              spellCheck={false}
              autoComplete="off"
              placeholder="64-character lowercase hex"
              aria-invalid={checksumInvalid}
              aria-describedby={describe('checksum', checksumInvalid)}
              onChange={(event) => update({ checksumSha256: event.target.value })}
            />
            <small id={hintId('checksum')}>{messages.checksumHint}</small>
            {checksumInvalid ? <small id={errorId('checksum')} className="ea-plugins-field-error">{messages.invalidChecksum}</small> : null}
          </label>
          <label className="ea-form-field" htmlFor={fieldId('size')}>
            <span>{messages.sizeBytes}</span>
            <input
              id={fieldId('size')}
              value={values.sizeBytes}
              disabled={busy}
              inputMode="numeric"
              placeholder="1048576"
              aria-invalid={sizeInvalid}
              aria-describedby={describe('size', sizeInvalid)}
              onChange={(event) => update({ sizeBytes: event.target.value })}
            />
            <small id={hintId('size')}>{messages.sizeBytesHint}</small>
            {sizeDisplay !== null ? (
              <small className="ea-plugins-size-preview">
                {formatMessage(messages.sizeBytesPreview, { size: sizeDisplay.compact })}
                {sizeDisplay.exact !== sizeDisplay.compact ? ` · ${sizeDisplay.exact} B` : ''}
              </small>
            ) : null}
            {sizeInvalid ? <small id={errorId('size')} className="ea-plugins-field-error">{messages.sizeBytesInvalid}</small> : null}
          </label>
        </div>
      ) : null}

      {values.sourceKind === 'git' ? (
        <>
          <label className="ea-form-field" htmlFor={fieldId('repository-url')}>
            <span>{messages.repositoryUrl} <em aria-hidden="true">*</em></span>
            <input
              id={fieldId('repository-url')}
              value={values.repositoryUrl}
              disabled={busy}
              placeholder="https://git.example.com/team/plugins.git"
              aria-invalid={repositoryUrlInvalid}
              aria-describedby={describe('repository-url', repositoryUrlInvalid)}
              onChange={(event) => update({ repositoryUrl: event.target.value })}
            />
            <small id={hintId('repository-url')}>{messages.repositoryUrlHint}</small>
            {repositoryUrlInvalid ? <small id={errorId('repository-url')} className="ea-plugins-field-error">{messages.invalidRepositoryUrl}</small> : null}
          </label>
          <div className="ea-form-grid">
            <label className="ea-form-field" htmlFor={fieldId('repository-path')}>
              <span>{messages.repositoryPath} <em aria-hidden="true">*</em></span>
              <input
                id={fieldId('repository-path')}
                value={values.repositoryPath}
                disabled={busy}
                placeholder="."
                aria-describedby={hintId('repository-path')}
                onChange={(event) => update({ repositoryPath: event.target.value })}
              />
              <small id={hintId('repository-path')}>{messages.repositoryPathHint}</small>
            </label>
            <label className="ea-form-field" htmlFor={fieldId('git-ref')}>
              <span>{messages.gitRef}</span>
              <input
                id={fieldId('git-ref')}
                value={values.gitRef}
                disabled={busy}
                placeholder="main"
                aria-describedby={hintId('git-ref')}
                onChange={(event) => update({ gitRef: event.target.value })}
              />
              <small id={hintId('git-ref')}>{messages.gitRefHint}</small>
            </label>
          </div>
        </>
      ) : null}

      {values.sourceKind === 'upload' ? (
        <PluginArchiveUploadField
          fileName={values.uploadFileName}
          driveUri={values.uploadDriveUri}
          storageKey={values.uploadStorageKey}
          checksumSha256={values.checksumSha256}
          sizeBytes={values.sizeBytes}
          manifestFilePath={values.uploadManifestFilePath}
          busy={busy}
          uploading={uploading}
          error={uploadError}
          messages={messages}
          onFilePicked={(file) => { void handleUploadFile(file); }}
          onRemove={() => {
            setUploadError(null);
            update({
              uploadFileName: '',
              uploadDriveUri: '',
              uploadStorageKey: '',
              uploadManifestFilePath: '',
              uploadDetectedName: '',
              uploadDetectedDescription: '',
              uploadDetectedVersion: '',
              checksumSha256: '',
              sizeBytes: '',
            });
          }}
        />
      ) : null}
    </div>
  );
}
