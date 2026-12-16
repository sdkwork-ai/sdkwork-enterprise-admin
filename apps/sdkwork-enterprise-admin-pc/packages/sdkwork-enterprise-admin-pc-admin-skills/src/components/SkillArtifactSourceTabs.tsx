import { useId, useState } from 'react';
import type { DrivePickerPort } from '@sdkwork/enterprise-admin-pc-core';
import { createDriveUriFieldLabels, DriveUriField } from '@sdkwork/enterprise-admin-pc-ui';
import type { SkillsMessages } from '../i18n/manifest.ts';
import { formatMessage } from '../i18n/format.ts';
import {
  SHA256_PATTERN,
  EMPTY_ARTIFACT_UPLOAD_DRAFT,
  artifactSourceDraftError,
  artifactSourceDraftTouched,
  artifactSourceTabHint,
  artifactSourceTabLabel,
  artifactSourcesFromDrafts,
  uploadedArchiveDraft,
  zipFileValidationError,
  type ArtifactSourceDrafts,
  type ArtifactSourceTabKind,
} from '../skillsArtifactForm.ts';
import type { EnterpriseUploadedSkillArchive } from '../services/enterpriseAdminSkillsService.ts';
import { SkillArchiveUploadField } from './SkillArchiveUploadField.tsx';

const TAB_ORDER: readonly ArtifactSourceTabKind[] = [
  'upload',
  'drive_file',
  'drive_directory',
  'git',
];

export interface SkillArtifactSourceTabsProps {
  readonly drafts: ArtifactSourceDrafts;
  readonly onChange: (drafts: ArtifactSourceDrafts) => void;
  readonly messages: SkillsMessages;
  readonly busy: boolean;
  /** Uploads a picked ZIP through the service port; absent disables the picker. */
  readonly onUploadFile?: (file: File) => Promise<EnterpriseUploadedSkillArchive>;
  /** Notified after a successful upload so the package form can autofill identity fields. */
  readonly onArchiveUploaded?: (uploaded: EnterpriseUploadedSkillArchive) => void;
  /** Drive directory read surface for the locator pickers; absent disables picking. */
  readonly drivePickerPort?: DrivePickerPort;
}

/**
 * Tabbed, non-mutually-exclusive artifact source editor.
 *
 * Each tab owns its own draft fields; completing a tab adds its source to the
 * package, and completing several tabs creates one artifact per source when
 * the package is submitted. Switching tabs never discards another tab's draft.
 */
export function SkillArtifactSourceTabs({
  drafts,
  onChange,
  messages,
  busy,
  onUploadFile,
  onArchiveUploaded,
  drivePickerPort,
}: SkillArtifactSourceTabsProps) {
  const id = useId();
  const [activeTab, setActiveTab] = useState<ArtifactSourceTabKind>('upload');
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const fieldId = (name: string): string => `${id}-${name}`;
  const errorId = (name: string): string => `${fieldId(name)}-error`;
  const sources = artifactSourcesFromDrafts(drafts);
  const included = new Set(sources.map((source) => source.kind));

  const tabIncluded = (kind: ArtifactSourceTabKind): boolean => included.has(kind);
  const tabTouched = (kind: ArtifactSourceTabKind): boolean => artifactSourceDraftTouched(kind, drafts);
  const tabError = (kind: ArtifactSourceTabKind): string | null =>
    tabTouched(kind) ? artifactSourceDraftError(kind, drafts, messages) : null;

  const updateDriveFile = (patch: Partial<ArtifactSourceDrafts['driveFile']>): void => {
    onChange({ ...drafts, driveFile: { ...drafts.driveFile, ...patch } });
  };
  const updateDriveDirectory = (driveUri: string): void => {
    onChange({ ...drafts, driveDirectory: { ...drafts.driveDirectory, driveUri } });
  };
  const updateGit = (patch: Partial<ArtifactSourceDrafts['git']>): void => {
    onChange({ ...drafts, git: { ...drafts.git, ...patch } });
  };
  const updateUpload = (patch: Partial<ArtifactSourceDrafts['upload']>): void => {
    onChange({ ...drafts, upload: { ...drafts.upload, ...patch } });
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
    updateUpload({ ...EMPTY_ARTIFACT_UPLOAD_DRAFT, fileName: file.name });
    try {
      const uploaded = await onUploadFile(file);
      onChange({ ...drafts, upload: uploadedArchiveDraft(file.name, uploaded) });
      onArchiveUploaded?.(uploaded);
    } catch {
      setUploadError(messages.uploadFailed);
    } finally {
      setUploading(false);
    }
  };

  const checksumInvalid = (value: string): boolean =>
    value.trim().length > 0 && !SHA256_PATTERN.test(value.trim());
  return (
    <div className="ea-skills-artifact-source-tabs">
      <p className="ea-skills-field-hint">{messages.sourceKindHint}</p>
      <div
        className="ea-skills-source-tablist"
        role="tablist"
        aria-label={messages.artifactSourceSection}
      >
        {TAB_ORDER.map((kind) => (
          <button
            key={kind}
            id={`${id}-tab-${kind}`}
            type="button"
            role="tab"
            aria-selected={activeTab === kind}
            aria-controls={`${id}-panel-${kind}`}
            className={`ea-skills-source-tab${activeTab === kind ? ' is-active' : ''}${tabIncluded(kind) ? ' is-included' : ''}`}
            disabled={busy}
            onClick={() => setActiveTab(kind)}
          >
            <span>{artifactSourceTabLabel(kind, messages)}</span>
            <span className="ea-skills-source-tab-state">
              {tabIncluded(kind)
                ? messages.sourceTabIncluded
                : tabTouched(kind)
                  ? messages.sourceTabIncomplete
                  : messages.sourceTabEmpty}
            </span>
          </button>
        ))}
      </div>

      {TAB_ORDER.map((kind) => (
        <section
          key={kind}
          id={`${id}-panel-${kind}`}
          role="tabpanel"
          aria-labelledby={`${id}-tab-${kind}`}
          hidden={activeTab !== kind}
          className="ea-skills-source-tabpanel"
        >
          <p className="ea-skills-field-hint">{artifactSourceTabHint(kind, messages)}</p>
          {kind === 'drive_file' ? (
            <>
              <div className="ea-form-grid">
                <DriveUriField
                  labels={createDriveUriFieldLabels(messages.locale, { label: messages.driveUri, hint: messages.driveUriHint })}
                  kind="file"
                  value={drafts.driveFile.driveUri}
                  required
                  disabled={busy}
                  {...(drivePickerPort === undefined ? {} : { pickerPort: drivePickerPort })}
                  onChange={(selection) => updateDriveFile(selection === null
                    ? { driveUri: '', checksumSha256: '', sizeBytes: '' }
                    : {
                        driveUri: selection.uri,
                        ...(selection.checksumSha256 !== undefined ? { checksumSha256: selection.checksumSha256 } : {}),
                        ...(selection.sizeBytes !== undefined ? { sizeBytes: selection.sizeBytes } : {}),
                      })}
                />
                <label className="ea-form-field" htmlFor={fieldId('drive-file-checksum')}>
                  <span>{messages.checksumSha256} <em aria-hidden="true">*</em></span>
                  <input
                    id={fieldId('drive-file-checksum')}
                    value={drafts.driveFile.checksumSha256}
                    disabled={busy}
                    spellCheck={false}
                    autoComplete="off"
                    placeholder="64-character lowercase hex"
                    aria-invalid={checksumInvalid(drafts.driveFile.checksumSha256)}
                    onChange={(event) => updateDriveFile({ checksumSha256: event.target.value })}
                  />
                  <small>{messages.checksumHint}</small>
                </label>
              </div>
              <label className="ea-form-field" htmlFor={fieldId('drive-file-size')}>
                <span>{messages.sizeBytes}</span>
                <input
                  id={fieldId('drive-file-size')}
                  value={drafts.driveFile.sizeBytes}
                  disabled={busy}
                  inputMode="numeric"
                  placeholder="1048576"
                  onChange={(event) => updateDriveFile({ sizeBytes: event.target.value })}
                />
                <small>{messages.sizeBytesHint}</small>
              </label>
            </>
          ) : null}

          {kind === 'git' ? (
            <>
              <label className="ea-form-field" htmlFor={fieldId('git-url')}>
                <span>{messages.repositoryUrl} <em aria-hidden="true">*</em></span>
                <input
                  id={fieldId('git-url')}
                  value={drafts.git.repositoryUrl}
                  disabled={busy}
                  placeholder="https://github.com/org/repo.git"
                  spellCheck={false}
                  autoComplete="off"
                  aria-invalid={drafts.git.repositoryUrl.trim().length > 0
                    && !/^https:\/\/\S+$/u.test(drafts.git.repositoryUrl.trim())}
                  onChange={(event) => updateGit({ repositoryUrl: event.target.value })}
                />
                <small>{messages.repositoryUrlHint}</small>
              </label>
              <div className="ea-form-grid">
                <label className="ea-form-field" htmlFor={fieldId('git-path')}>
                  <span>{messages.repositoryPath} <em aria-hidden="true">*</em></span>
                  <input
                    id={fieldId('git-path')}
                    value={drafts.git.repositoryPath}
                    disabled={busy}
                    placeholder="skills/my-skill"
                    onChange={(event) => updateGit({ repositoryPath: event.target.value })}
                  />
                  <small>{messages.repositoryPathHint}</small>
                </label>
                <label className="ea-form-field" htmlFor={fieldId('git-ref')}>
                  <span>{messages.gitRef}</span>
                  <input
                    id={fieldId('git-ref')}
                    value={drafts.git.gitRef}
                    disabled={busy}
                    placeholder="main"
                    onChange={(event) => updateGit({ gitRef: event.target.value })}
                  />
                  <small>{messages.gitRefHint}</small>
                </label>
              </div>
            </>
          ) : null}

          {kind === 'drive_directory' ? (
            <DriveUriField
              labels={createDriveUriFieldLabels(messages.locale, { label: messages.driveUri, hint: messages.driveUriHint })}
              kind="folder"
              value={drafts.driveDirectory.driveUri}
              required
              disabled={busy}
              {...(drivePickerPort === undefined ? {} : { pickerPort: drivePickerPort })}
              onChange={(selection) => updateDriveDirectory(selection?.uri ?? '')}
            />
          ) : null}

          {kind === 'upload' ? (
            <SkillArchiveUploadField
              fileName={drafts.upload.fileName}
              storageKey={drafts.upload.storageKey}
              checksumSha256={drafts.upload.checksumSha256}
              sizeBytes={drafts.upload.sizeBytes}
              skillFilePath={drafts.upload.skillFilePath}
              busy={busy}
              uploading={uploading}
              error={uploadError}
              messages={messages}
              onFilePicked={(file) => { void handleUploadFile(file); }}
              onRemove={() => {
                setUploadError(null);
                onChange({ ...drafts, upload: EMPTY_ARTIFACT_UPLOAD_DRAFT });
              }}
            />
          ) : null}

          {tabError(kind) !== null ? (
            <p id={errorId(kind)} className="ea-skills-field-error" role="alert">
              {tabError(kind)}
            </p>
          ) : null}
        </section>
      ))}

      <div className="ea-skills-source-summary" aria-live="polite">
        <div className="ea-skills-source-summary-head">
          <strong>{messages.sourceSummaryTitle}</strong>
          <span data-artifact-source-count={sources.length}>
            {formatMessage(messages.sourceSummaryCount, { count: String(sources.length) })}
          </span>
        </div>
        {sources.length === 0 ? (
          <p className="ea-skills-field-hint">{messages.sourceSummaryEmpty}</p>
        ) : (
          <ul className="ea-skills-source-summary-list">
            {sources.map((source) => (
              <li key={source.kind}>
                <span>{artifactSourceTabLabel(source.kind as ArtifactSourceTabKind, messages)}</span>
                <button
                  type="button"
                  disabled={busy}
                  aria-label={formatMessage(messages.sourceRemoveLabel, {
                    source: artifactSourceTabLabel(source.kind as ArtifactSourceTabKind, messages),
                  })}
                  onClick={() => {
                    if (source.kind === 'drive_file') updateDriveFile({ driveUri: '', checksumSha256: '', sizeBytes: '' });
                    else if (source.kind === 'git') updateGit({ repositoryUrl: '', repositoryPath: '.', gitRef: '' });
                    else if (source.kind === 'drive_directory') updateDriveDirectory('');
                    else { setUploadError(null); onChange({ ...drafts, upload: EMPTY_ARTIFACT_UPLOAD_DRAFT }); }
                  }}
                >
                  ×
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
