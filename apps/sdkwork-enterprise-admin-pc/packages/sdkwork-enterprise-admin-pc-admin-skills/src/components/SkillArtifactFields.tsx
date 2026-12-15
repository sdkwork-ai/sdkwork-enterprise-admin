import { useId } from 'react';
import type { SkillsMessages } from '../i18n/manifest.ts';
import { formatMessage } from '../i18n/format.ts';
import {
  DRIVE_URI_PATTERN,
  SHA256_PATTERN,
  artifactSourceKindLabel,
  formatByteSize,
  type ArtifactFormValues,
  type ArtifactSourceKind,
} from '../skillsArtifactForm.ts';
import type {
  EnterpriseSkillArtifactStatus,
  EnterpriseSkillInvocationKind,
} from '../services/enterpriseAdminSkillsService.ts';

const INVOCATION_KINDS: readonly EnterpriseSkillInvocationKind[] = [
  'local-workflow',
  'process-adapter',
  'mcp-tool',
  'kernel-provider',
];

const SOURCE_KINDS: readonly ArtifactSourceKind[] = [
  'drive_directory',
  'drive_file',
  'git',
  'upload',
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
}

/**
 * Artifact metadata and source fields shared by the package-create flow and
 * the add-artifact drawer. The source picker renders only the inputs the
 * selected owning-contract source requires, preserving typed values while the
 * operator switches between sources.
 */
export function SkillArtifactFields({ values, update, messages, busy }: SkillArtifactFieldsProps) {
  const id = useId();
  const fieldId = (name: string): string => `${id}-${name}`;
  const hintId = (name: string): string => `${fieldId(name)}-hint`;
  const errorId = (name: string): string => `${fieldId(name)}-error`;
  const driveUriInvalid = values.driveUri.trim().length > 0 && !DRIVE_URI_PATTERN.test(values.driveUri.trim());
  const checksumInvalid = values.checksumSha256.trim().length > 0 && !SHA256_PATTERN.test(values.checksumSha256.trim());
  const repositoryUrlInvalid = values.repositoryUrl.trim().length > 0 && !/^https:\/\/\S+$/u.test(values.repositoryUrl.trim());
  const sizeInvalid = values.sizeBytes.trim().length > 0 && !/^\d+$/u.test(values.sizeBytes.trim());
  const sizeDisplay = formatByteSize(values.sizeBytes, messages.locale);
  const derivedStorageKey = SHA256_PATTERN.test(values.checksumSha256.trim())
    ? `${values.checksumSha256.trim()}.zip`
    : '';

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

      <div className="ea-skills-artifact-subsection">
        <h3 className="ea-form-section-title">{messages.artifactSourceSection}</h3>
        <fieldset className="ea-skills-source-picker">
          <legend>{messages.sourceKind}</legend>
          <p id={hintId('source-kind')} className="ea-skills-field-hint">{messages.sourceKindHint}</p>
          <div className="ea-skills-source-grid" aria-describedby={hintId('source-kind')}>
            {SOURCE_KINDS.map((kind) => (
              <label
                key={kind}
                className={`ea-skills-source-option${values.sourceKind === kind ? ' is-selected' : ''}`}
              >
                <input
                  type="radio"
                  name={fieldId('source-kind')}
                  value={kind}
                  checked={values.sourceKind === kind}
                  disabled={busy}
                  onChange={() => update({ sourceKind: kind })}
                />
                <span className="ea-skills-source-option-copy">
                  <strong>{artifactSourceKindLabel(kind, messages)}</strong>
                  <small>{sourceHint(kind, messages)}</small>
                </span>
              </label>
            ))}
          </div>
        </fieldset>

        {values.sourceKind === 'drive_directory' || values.sourceKind === 'drive_file' ? (
          <label className="ea-form-field" htmlFor={fieldId('drive-uri')}>
            <span>{messages.driveUri} <em aria-hidden="true">*</em></span>
            <input
              id={fieldId('drive-uri')}
              value={values.driveUri}
              disabled={busy}
              placeholder="drive://spaces/{spaceId}/nodes/{nodeId}"
              aria-invalid={driveUriInvalid}
              aria-describedby={describe('drive-uri', driveUriInvalid)}
              onChange={(event) => update({ driveUri: event.target.value })}
            />
            <small id={hintId('drive-uri')}>{messages.driveUriHint}</small>
            {driveUriInvalid ? <small id={errorId('drive-uri')} className="ea-skills-field-error">{messages.invalidDriveUri}</small> : null}
          </label>
        ) : null}

        {values.sourceKind === 'drive_file' || values.sourceKind === 'upload' ? (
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
              <span>{messages.sizeBytes}{values.sourceKind === 'upload' ? <em aria-hidden="true"> *</em> : null}</span>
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
          <div className="ea-form-field">
            <span id={fieldId('derived-key-label')}>{messages.derivedStorageKeyLabel}</span>
            <output
              id={fieldId('derived-key')}
              className="ea-skills-derived-key"
              aria-labelledby={fieldId('derived-key-label')}
              aria-describedby={hintId('derived-key')}
            >
              {derivedStorageKey.length > 0 ? derivedStorageKey : '—'}
            </output>
            <small id={hintId('derived-key')}>{messages.derivedStorageKeyHint}</small>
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
    </div>
  );
}
