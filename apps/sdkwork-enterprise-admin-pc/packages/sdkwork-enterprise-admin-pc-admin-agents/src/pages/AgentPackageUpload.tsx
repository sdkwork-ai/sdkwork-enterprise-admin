import { useCallback, useRef, useState, type DragEvent } from 'react';
import {
  ENTERPRISE_AGENT_ARCHIVE_ACCEPT,
  formatEnterpriseAgentArchiveSize,
  isEnterpriseAgentArchiveFile,
  type EnterpriseAgentLocalPackage,
} from '../services/enterpriseAdminAgentsService.ts';
import type { AgentsMessages } from '../i18n/manifest.ts';

function formatMessage(template: string, values: Readonly<Record<string, string | number>>): string {
  return Object.entries(values).reduce((text, [key, value]) => text.replaceAll(`{${key}}`, String(value)), template);
}

/**
 * Archive step shared by the creation flow and the local-agent editor.
 *
 * The component owns file selection (drag-drop or picker), the shared
 * 1 byte–512 MiB zip rule, upload progress, and the current-package summary.
 * The host owns persistence through two ports: `onUploadFile` stores the
 * archive in Drive and `onRegister` writes its descriptor onto the agent, so
 * a registration failure retries without re-uploading the same bytes.
 */
export interface AgentPackageUploadProps {
  readonly messages: AgentsMessages;
  readonly currentPackage: EnterpriseAgentLocalPackage | null;
  readonly resolveDownloadUrl?: (uri: string) => Promise<string>;
  readonly disabled?: boolean;
  readonly submitLabel: string;
  onUploadFile(file: File, onProgress: (ratio: number) => void): Promise<EnterpriseAgentLocalPackage>;
  onRegister(uploaded: EnterpriseAgentLocalPackage): Promise<void>;
  onUploaded(): void;
}

type PackageStage = 'upload' | 'register' | null;

export function AgentPackageUpload({
  messages,
  currentPackage,
  resolveDownloadUrl,
  disabled = false,
  submitLabel,
  onUploadFile,
  onRegister,
  onUploaded,
}: AgentPackageUploadProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [progress, setProgress] = useState(0);
  const [stage, setStage] = useState<PackageStage>(null);
  const [errorKey, setErrorKey] = useState<'packageInvalid' | 'packageUploadFailed' | 'packageRegisterFailed' | 'packageDownloadFailed' | null>(null);
  const [uploadedPackage, setUploadedPackage] = useState<EnterpriseAgentLocalPackage | null>(null);
  const [dragActive, setDragActive] = useState(false);
  const busy = stage !== null || disabled;

  const pick = useCallback((next: File | undefined) => {
    if (next === undefined || busy) return;
    if (!isEnterpriseAgentArchiveFile(next)) {
      setErrorKey('packageInvalid');
      setFile(null);
      setUploadedPackage(null);
      return;
    }
    setErrorKey(null);
    setProgress(0);
    setUploadedPackage(null);
    setFile(next);
  }, [busy]);

  const onDrop = (event: DragEvent<HTMLDivElement>): void => {
    event.preventDefault();
    setDragActive(false);
    pick(event.dataTransfer.files?.[0]);
  };

  const register = async (uploaded: EnterpriseAgentLocalPackage): Promise<void> => {
    setStage('register');
    setErrorKey(null);
    try {
      await onRegister(uploaded);
      onUploaded();
    } catch {
      setUploadedPackage(uploaded);
      setErrorKey('packageRegisterFailed');
    } finally {
      setStage(null);
    }
  };

  const start = async (): Promise<void> => {
    if (busy) return;
    if (uploadedPackage !== null) {
      await register(uploadedPackage);
      return;
    }
    if (file === null) return;
    setStage('upload');
    setErrorKey(null);
    setProgress(0);
    let uploaded: EnterpriseAgentLocalPackage;
    try {
      uploaded = await onUploadFile(file, (ratio) => setProgress(Math.min(1, Math.max(0, ratio))));
    } catch {
      setErrorKey('packageUploadFailed');
      setStage(null);
      return;
    }
    await register(uploaded);
  };

  const download = async (): Promise<void> => {
    const driveUri = currentPackage?.driveUri ?? '';
    if (resolveDownloadUrl === undefined || driveUri.length === 0) return;
    setErrorKey(null);
    try {
      const url = await resolveDownloadUrl(driveUri);
      window.open(url, '_blank', 'noopener,noreferrer');
    } catch {
      setErrorKey('packageDownloadFailed');
    }
  };

  const sizeLabel = formatEnterpriseAgentArchiveSize(currentPackage?.sizeBytes);
  const packageLabel = currentPackage?.fileName || currentPackage?.archiveRef || messages.packageCurrent;
  const percent = Math.round(progress * 100);

  return (
    <div className="ea-agents-package-upload">
      {currentPackage !== null ? (
        <div className="ea-agents-package-current-summary">
          <strong>{messages.packageCurrent}</strong>
          <span>
            {packageLabel}
            {sizeLabel !== null ? ` · ${sizeLabel}` : ''}
            {currentPackage.driveUri.length > 0 ? ` · ${messages.packageUploadedBadge}` : ` · ${messages.packageCatalogRef}`}
          </span>
          {currentPackage.checksum !== null && currentPackage.checksum.length > 0 ? (
            <small>sha256:{currentPackage.checksum}</small>
          ) : null}
          {currentPackage.driveUri.length > 0 && resolveDownloadUrl !== undefined ? (
            <button className="ea-text-button ea-agents-package-download" type="button" disabled={busy} onClick={() => void download()}>
              {messages.packageDownload}
            </button>
          ) : null}
        </div>
      ) : null}
      <div
        className={`ea-agents-package-dropzone${dragActive ? ' is-drag-active' : ''}`}
        data-upload-drag-active={dragActive || undefined}
        onDragOver={(event) => {
          event.preventDefault();
          setDragActive(true);
        }}
        onDragLeave={() => setDragActive(false)}
        onDrop={onDrop}
      >
        <div className="ea-agents-package-dropzone-title">{file !== null ? file.name : messages.packageDropHint}</div>
        {file !== null ? (
          <div className="ea-agents-package-dropzone-hint">
            {formatEnterpriseAgentArchiveSize(file.size) ?? ''} · 512 MiB
          </div>
        ) : null}
        <button
          className="ea-button"
          type="button"
          disabled={busy}
          onClick={() => inputRef.current?.click()}
        >
          {file !== null ? messages.packageReselect : messages.packageChoose}
        </button>
        <input
          ref={inputRef}
          className="ea-agents-visually-hidden"
          type="file"
          accept={ENTERPRISE_AGENT_ARCHIVE_ACCEPT}
          tabIndex={-1}
          onChange={(event) => { pick(event.target.files?.[0]); event.target.value = ''; }}
        />
      </div>
      {stage === 'upload' || progress > 0 ? (
        <div className="ea-agents-package-progress" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent} aria-label={formatMessage(messages.packageUploadingPercent, { percent })}>
          <span style={{ width: `${Math.max(4, percent)}%` }} />
        </div>
      ) : null}
      {errorKey !== null ? (
        <div className="ea-message is-error ea-agents-package-error" role="alert">{messages[errorKey]}</div>
      ) : null}
      <button
        className="ea-button is-primary ea-agents-package-submit"
        type="button"
        disabled={busy || (file === null && uploadedPackage === null)}
        onClick={() => void start()}
      >
        {stage !== null ? formatMessage(messages.packageUploadingPercent, { percent }) : submitLabel}
      </button>
    </div>
  );
}
