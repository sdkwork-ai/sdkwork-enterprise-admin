import { useId, useState } from 'react';
import type { DrivePickerPort } from '@sdkwork/enterprise-admin-pc-core';
import { createDriveUriFieldLabels, DriveUriField } from '@sdkwork/enterprise-admin-pc-ui';
import type { SkillsMessages } from '../i18n/manifest.ts';
import { formatMessage } from '../formatMessage.ts';
import {
  SHA256_PATTERN,
  artifactSourceKindLabel,
  formatByteSize,
  uploadedArchiveDraft,
  zipFileValidationError,
  type ArtifactFormValues,
  type ArtifactSourceKind,
} from '../skillsArtifactForm.ts';
import type {
  EnterpriseSkillArtifactStatus,
  EnterpriseSkillInvocationKind,
  EnterpriseUploadedSkillArchive,
} from '../services/enterpriseAdminSkillsService.ts';
import { SkillArchiveUploadField } from './SkillArchiveUploadField.tsx';

const INVOCATION_KINDS: readonly EnterpriseSkillInvocationKind[] = [
  'local-workflow',
  'process-adapter',
  'mcp-tool',
  'kernel-provider',
];

const SOURCE_KINDS: readonly ArtifactSourceKind[] = [
  'upload',
  'drive_file',
  'drive_directory',
  'git',
];

function invocationLabel(kind: EnterpriseSkillInvocationKind, messages: SkillsMessages): string {
  switch (kind) {
    case 'local-workflow':
      return messages.invocationLocalWorkflow;
    case 'process-adapter':
      return messages.invocationProcessAdapter;
    case 'mcp-tool':
      return messages.invocationMcpTool;
    case 'kernel-provider':
      return messages.invocationKernelProvider;
  }
}

function artifactStatusLabel(status: EnterpriseSkillArtifactStatus, messages: SkillsMessages): string {
  switch (status) {
    case 'draft':
      return messages.artifactStatusDraft;
    case 'published':
      return messages.artifactStatusPublished;
    case 'yanked':
      return messages.artifactStatusYanked;
  }
}

function sourceHint(kind: ArtifactSourceKind, messages: SkillsMessages): string {
  switch (kind) {
    case 'drive_directory':
      return messages.sourceDriveDirectoryHint;
    case 'drive_file':
      return messages.sourceDriveFileHint;
    case 'git':
      return messages.sourceGitHint;
    case 'upload':
      return messages.sourceUploadHint;
  }
}

export interface SkillArtifactFieldsProps {
  readonly values: ArtifactFormValues;
  readonly update: (patch: Partial<ArtifactFormValues>) => void;
  readonly messages: SkillsMessages;
  readonly busy: boolean;
  /** Render the artifact source picker; false when a tabbed multi-source editor owns the sources. */
  readonly showSource?: boolean;
  /** Uploads a picked ZIP through the service port; required for a completable upload source. */
  readonly onUploadFile?: (file: File) => Promise<EnterpriseUploadedSkillArchive>;
  /** Notified after a successful upload so the host form can autofill from the descriptor. */
  readonly onArchiveUploaded?: (uploaded: EnterpriseUploadedSkillArchive) => void;
  /** Drive directory read surface for the locator picker; absent disables picking. */
  readonly drivePickerPort?: DrivePickerPort;
}

/**
 * Artifact metadata and source fields shared by the package-create flow and
 * the add-artifact drawer. The source picker renders only the inputs the
 * selected owning-contract source requires, preserving typed values while the
 * operator switches between sources.
 */
export function SkillArtifactFields({
  values,
  update,
  messages,
  busy,
  showSource = true,
  onUploadFile,
  onArchiveUploaded,
  drivePickerPort,
}: SkillArtifactFieldsProps) {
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
      uploadSkillFilePath: '',
      uploadDetectedName: '',
      uploadDetectedDescription: '',
      legacyUploadStorageKey: '',
      checksumSha256: '',
      sizeBytes: '',
    });
    try {
      const uploaded = await onUploadFile(file);
      const draft = uploadedArchiveDraft(file.name, uploaded);
      update({
        uploadFileName: draft.fileName,
        uploadDriveUri: draft.driveUri,
        uploadSkillFilePath: draft.skillFilePath,
        uploadDetectedName: draft.detectedName,
        uploadDetectedDescription: draft.detectedDescription,
        checksumSha256: draft.checksumSha256,
        sizeBytes: draft.sizeBytes,
        // Adopt the detected entrypoint only when the operator has not typed
        // a custom one (or the field still holds the previous suggestion).
        ...(values.entrypoint.trim().length === 0 || values.entrypoint.trim() === values.uploadSkillFilePath
          ? { entrypoint: draft.skillFilePath }
          : {}),
      });
      onArchiveUploaded?.(uploaded);
    } catch {
      setUploadError(messages.uploadFailed);
    } finally {
      setUploading(false);
    }
  };

  const describe = (name: string, invalid: boolean): string => {
    const ids = [hintId(name)];
    if (invalid) ids.push(errorId(name));
    return ids.join(' ');
  };

  return (
    <div className="ea-skills-artifact-form">
      <div className="ea-skills-artifact-subsection">
        <h3 className="ea-form-section-title">{messages.artifactBasicsSection}</h3>
        <div className="ea-form-grid">
          <label className="ea-form-field" htmlFor={fieldId('version')}>
            <span>{messages.artifactVersion} <em aria-hidden="true">*</em></span>
            <input
              id={fieldId('version')}
              value={values.versionLabel}
              disabled={busy}
              maxLength={128}
              placeholder="1.0.0"
              required
              onChange={(event) => update({ versionLabel: event.target.value })}
            />
          </label>
          <label className="ea-form-field" htmlFor={fieldId('entrypoint')}>
            <span>{messages.artifactEntrypoint} <em aria-hidden="true">*</em></span>
            <input
              id={fieldId('entrypoint')}
              value={values.entrypoint}
              disabled={busy}
              maxLength={255}
              placeholder="main.skill.md"
              aria-describedby={hintId('entrypoint')}
              required
              onChange={(event) => update({ entrypoint: event.target.value })}
            />
            <small id={hintId('entrypoint')}>{messages.entrypointHint}</small>
          </label>
        </div>

        <fieldset className="ea-skills-choice-field">
          <legend>{messages.artifactInvocation}</legend>
          <div className="ea-skills-choice-grid">
            {INVOCATION_KINDS.map((kind) => (
              <label
                key={kind}
                className={`ea-skills-choice-card${values.invocationKind === kind ? ' is-selected' : ''}`}
              >
                <input
                  type="radio"
                  name={fieldId('invocation-kind')}
                  value={kind}
                  checked={values.invocationKind === kind}
                  disabled={busy}
                  onChange={() => update({ invocationKind: kind })}
                />
                <span>{invocationLabel(kind, messages)}</span>
              </label>
            ))}
          </div>
          <small>{messages.invocationKindHint}</small>
        </fieldset>

        <div className="ea-form-grid">
          <label className="ea-form-field" htmlFor={fieldId('artifact-status')}>
            <span>{messages.artifactStatus}</span>
            <select
              id={fieldId('artifact-status')}
              value={values.status}
              disabled={busy}
              onChange={(event) => {
                const next = event.target.value;
                if (next === 'draft' || next === 'published' || next === 'yanked') update({ status: next });
              }}
            >
              {(['draft', 'published', 'yanked'] as const).map((status) => (
                <option key={status} value={status}>{artifactStatusLabel(status, messages)}</option>
              ))}
            </select>
          </label>
          <label className="ea-form-field" htmlFor={fieldId('capabilities')}>
            <span>{messages.capabilityKeysField}</span>
            <input
              id={fieldId('capabilities')}
              value={values.capabilityKeys}
              disabled={busy}
              aria-describedby={hintId('capabilities')}
              onChange={(event) => update({ capabilityKeys: event.target.value })}
            />
            <small id={hintId('capabilities')}>{messages.capabilityKeysHint}</small>
          </label>
        </div>
      </div>

      {showSource ? (
      <div className="ea-skills-artifact-subsection">
        <h3 className="ea-form-section-title">{messages.artifactSourceSection}</h3>
        <fieldset className="ea-skills-source-picker">
          <legend>{messages.sourceKind}</legend>
          <p id={hintId('source-kind')} className="ea-skills-field-hint">{messages.sourceKindHint}</p>
          <div
            className="ea-skills-source-tabs"
            role="radiogroup"
            aria-label={messages.sourceKind}
            aria-describedby={`${hintId('source-kind')} ${hintId('selected-kind')}`}
          >
            {SOURCE_KINDS.map((kind) => (
              <label
                key={kind}
                className={`ea-skills-source-tab${values.sourceKind === kind ? ' is-selected' : ''}`}
              >
                <input
                  type="radio"
                  name={fieldId('source-kind')}
                  value={kind}
                  checked={values.sourceKind === kind}
                  disabled={busy}
                  onChange={() => update({ sourceKind: kind })}
                />
                <span>{artifactSourceKindLabel(kind, messages)}</span>
              </label>
            ))}
          </div>
          <p id={hintId('selected-kind')} className="ea-skills-source-description">{sourceHint(values.sourceKind, messages)}</p>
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
              {checksumInvalid ? <small id={errorId('checksum')} className="ea-skills-field-error">{messages.invalidChecksum}</small> : null}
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
              {sizeDisplay !== null && values.sourceKind === 'drive_file' ? (
                <small className="ea-skills-size-preview">
                  {formatMessage(messages.sizeBytesPreview, { size: sizeDisplay.compact })}
                  {sizeDisplay.exact !== sizeDisplay.compact ? ` · ${sizeDisplay.exact} B` : ''}
                </small>
              ) : null}
              {sizeInvalid ? <small id={errorId('size')} className="ea-skills-field-error">{messages.sizeBytesInvalid}</small> : null}
            </label>
          </div>
        ) : null}

        {values.sourceKind === 'upload' ? (
          <SkillArchiveUploadField
            fileName={values.uploadFileName}
            driveUri={values.uploadDriveUri}
            checksumSha256={values.checksumSha256}
            sizeBytes={values.sizeBytes}
            skillFilePath={values.uploadSkillFilePath}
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
                uploadSkillFilePath: '',
                uploadDetectedName: '',
                uploadDetectedDescription: '',
                legacyUploadStorageKey: '',
                checksumSha256: '',
                sizeBytes: '',
              });
            }}
          />
        ) : null}

        {values.sourceKind === 'git' ? (
          <>
            <label className="ea-form-field" htmlFor={fieldId('repository-url')}>
              <span>{messages.repositoryUrl} <em aria-hidden="true">*</em></span>
              <input
                id={fieldId('repository-url')}
                value={values.repositoryUrl}
                disabled={busy}
                placeholder="https://git.example.com/team/skills.git"
                aria-invalid={repositoryUrlInvalid}
                aria-describedby={describe('repository-url', repositoryUrlInvalid)}
                onChange={(event) => update({ repositoryUrl: event.target.value })}
              />
              <small id={hintId('repository-url')}>{messages.repositoryUrlHint}</small>
              {repositoryUrlInvalid ? <small id={errorId('repository-url')} className="ea-skills-field-error">{messages.invalidRepositoryUrl}</small> : null}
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
      </div>
      ) : null}
    </div>
  );
}
