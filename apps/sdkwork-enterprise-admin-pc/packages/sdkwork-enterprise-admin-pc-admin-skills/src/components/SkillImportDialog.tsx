import { useId, useRef, useState } from 'react';
import type { SkillsMessages } from '../i18n/manifest.ts';
import { zipFileValidationError } from '../skillsArtifactForm.ts';
import {
  createStoredZipArchive,
  findSkillMarkdownEntry,
  listZipEntryNames,
  parseSkillMarkdownFrontmatter,
} from '../skillZipArchive.ts';
import type { EnterpriseUploadedSkillArchive } from '../services/enterpriseAdminSkillsService.ts';
import { useDialogFocus } from './useDialogFocus.ts';

export interface SkillImportDialogProps {
  readonly messages: SkillsMessages;
  readonly onClose: () => void;
  /** Opens the create drawer directly, skipping the import-first step. */
  readonly onManualCreate: () => void;
  /** Uploads the picked (or folder-compressed) ZIP through the service port. */
  readonly onUploadFile: (file: File) => Promise<EnterpriseUploadedSkillArchive>;
  /** Called with the verified descriptor once the upload passes inspection. */
  readonly onImported: (uploaded: EnterpriseUploadedSkillArchive) => void;
}

interface CollectedFile {
  readonly file: File;
  readonly path: string;
}

type FileWithRelativePath = File & { readonly webkitRelativePath?: string };

interface DirectoryEntryLike {
  readonly isFile: boolean;
  readonly isDirectory: boolean;
  readonly name: string;
  readonly fullPath: string;
  readonly file?: (success: (file: File) => void, error?: () => void) => void;
  readonly createReader?: () => {
    readonly readEntries: (success: (entries: DirectoryEntryLike[]) => void, error?: () => void) => void;
  };
}

async function collectEntry(entry: DirectoryEntryLike, out: CollectedFile[]): Promise<void> {
  if (entry.isFile && entry.file !== undefined) {
    const file = await new Promise<File | null>((resolve) => {
      entry.file?.(resolve, () => resolve(null));
    });
    if (file !== null) out.push({ file, path: entry.fullPath.replace(/^\//u, '') });
    return;
  }
  if (!entry.isDirectory || entry.createReader === undefined) return;
  const reader = entry.createReader();
  for (;;) {
    const batch = await new Promise<DirectoryEntryLike[]>((resolve) => {
      reader.readEntries(resolve, () => resolve([]));
    });
    if (batch.length === 0) break;
    for (const child of batch) await collectEntry(child, out);
  }
}

async function collectDroppedFiles(dataTransfer: DataTransfer): Promise<CollectedFile[]> {
  const entries: DirectoryEntryLike[] = [];
  for (const item of [...dataTransfer.items]) {
    const entry = item.webkitGetAsEntry?.() as DirectoryEntryLike | null;
    if (entry !== null && entry !== undefined) entries.push(entry);
  }
  if (entries.length > 0) {
    const out: CollectedFile[] = [];
    for (const entry of entries) await collectEntry(entry, out);
    return out;
  }
  return [...dataTransfer.files].map((file) => ({ file, path: (file as FileWithRelativePath).webkitRelativePath || file.name }));
}

function stripRootSegment(path: string): string {
  const segments = path.split('/').filter((segment) => segment.length > 0);
  return segments.length > 1 ? segments.slice(1).join('/') : path;
}

/**
 * Import-first step of skill creation, mirroring the reference layout: a
 * dashed dropzone for a skill folder (compressed client-side into a ZIP)
 * or a picked `.zip`, the Agents skill file requirements, then the create
 * drawer with identity fields autofilled from the inspected archive.
 * Validation runs before upload (SKILL.md presence, ZIP readability,
 * frontmatter name/description for folders) and again on the upload
 * descriptor (server-detected entrypoint/name/description); failures
 * surface inline instead of opening the form.
 */
export function SkillImportDialog({ messages, onClose, onManualCreate, onUploadFile, onImported }: SkillImportDialogProps) {
  const titleId = useId();
  const dialogRef = useRef<HTMLElement>(null);
  const zoneRef = useRef<HTMLButtonElement>(null);
  const folderInputRef = useRef<HTMLInputElement>(null);
  const zipInputRef = useRef<HTMLInputElement>(null);
  const [dragActive, setDragActive] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [pickedName, setPickedName] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  useDialogFocus(true, onClose, dialogRef, zoneRef);

  const upload = async (file: File): Promise<void> => {
    setError(null);
    setUploading(true);
    setPickedName(file.name);
    try {
      const uploaded = await onUploadFile(file);
      if (uploaded.skillFilePath.trim().length === 0 || uploaded.name === null || uploaded.description === null) {
        setError(messages.importInvalidFrontmatter);
        return;
      }
      onImported(uploaded);
    } catch {
      setError(messages.uploadFailed);
    } finally {
      setUploading(false);
    }
  };

  const handleFolderFiles = async (collected: readonly CollectedFile[]): Promise<void> => {
    const entries = collected
      .map((entry) => ({ ...entry, path: stripRootSegment(entry.path) }))
      .filter((entry) => entry.path.length > 0 && !entry.path.endsWith('/'));
    const skillEntry = entries.find((entry) => entry.path.toLowerCase() === 'skill.md');
    if (skillEntry === undefined) {
      setError(messages.importMissingSkillMd);
      return;
    }
    const frontmatter = parseSkillMarkdownFrontmatter(await skillEntry.file.text());
    if (frontmatter.name === undefined || frontmatter.description === undefined) {
      setError(messages.importInvalidFrontmatter);
      return;
    }
    const rootName = collected[0]?.path.split('/')[0] ?? 'skill';
    const zipEntries = await Promise.all(entries.map(async (entry) => ({
      name: entry.path,
      data: await entry.file.arrayBuffer(),
      modifiedAt: entry.file.lastModified,
    })));
    const blob = createStoredZipArchive(zipEntries);
    await upload(new File([blob], `${rootName}.zip`, { type: 'application/zip' }));
  };

  const handleZipFile = async (file: File): Promise<void> => {
    const invalid = zipFileValidationError(file.name, file.size, messages);
    if (invalid !== null) {
      setError(invalid);
      return;
    }
    let names: readonly string[];
    try {
      names = listZipEntryNames(await file.arrayBuffer());
    } catch {
      setError(messages.importInvalidZip);
      return;
    }
    if (findSkillMarkdownEntry(names) === null) {
      setError(messages.importMissingSkillMd);
      return;
    }
    await upload(file);
  };

  const busy = uploading;
  return (
    <div className="ea-overlay" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !busy) onClose(); }}>
      <section ref={dialogRef} className="ea-modal ea-skills-import-dialog" role="dialog" aria-modal="true" aria-labelledby={titleId}>
        <header className="ea-modal-header">
          <h2 id={titleId}>{messages.importSkillTitle}</h2>
          <button className="ea-icon-button" type="button" aria-label={messages.close} disabled={busy} onClick={onClose}>×</button>
        </header>
        <div className="ea-skills-import-body">
          <button
            ref={zoneRef}
            className={`ea-skills-import-zone${dragActive ? ' is-drag-active' : ''}`}
            type="button"
            data-upload-drag-active={dragActive || undefined}
            disabled={busy}
            onClick={() => zipInputRef.current?.click()}
            onDragOver={(event) => {
              event.preventDefault();
              setDragActive(true);
            }}
            onDragLeave={() => setDragActive(false)}
            onDrop={(event) => {
              event.preventDefault();
              setDragActive(false);
              if (busy) return;
              void (async () => {
                const collected = await collectDroppedFiles(event.dataTransfer);
                const first = collected[0];
                if (first === undefined) return;
                if (collected.length === 1 && first.file.name.toLowerCase().endsWith('.zip')
                  && !first.path.includes('/')) {
                  await handleZipFile(first.file);
                } else {
                  await handleFolderFiles(collected);
                }
              })();
            }}
          >
            <span className="ea-skills-import-icon" aria-hidden="true">⇧</span>
            <strong>{uploading ? messages.uploadingArchive : messages.importDropHint}</strong>
            {pickedName !== null ? <small>{pickedName}</small> : null}
          </button>
          <input
            ref={(element) => {
              folderInputRef.current = element;
              element?.setAttribute('webkitdirectory', '');
            }}
            className="ea-skills-visually-hidden"
            type="file"
            multiple
            aria-label={messages.importSelectFolder}
            onChange={(event) => {
              const files = [...(event.target.files ?? [])];
              event.target.value = '';
              void handleFolderFiles(files.map((file) => ({
                file,
                path: (file as FileWithRelativePath).webkitRelativePath || file.name,
              })));
            }}
          />
          <input
            ref={zipInputRef}
            className="ea-skills-visually-hidden"
            type="file"
            accept=".zip,application/zip"
            aria-label={messages.importSelectZip}
            onChange={(event) => {
              const file = event.target.files?.[0];
              event.target.value = '';
              if (file !== undefined && file !== null) void handleZipFile(file);
            }}
          />
          {error !== null ? <div className="ea-message is-error" role="alert"><p>{error}</p></div> : null}
          <div className="ea-skills-import-requirements">
            <h3>{messages.importRequirementsTitle}</h3>
            <p>{messages.importRequirementSkillMd}</p>
            <p>{messages.importRequirementFrontmatter}</p>
          </div>
        </div>
        <footer className="ea-drawer-footer ea-skills-import-footer">
          <button
            className="ea-text-button ea-skills-import-link"
            type="button"
            disabled={busy}
            onClick={() => folderInputRef.current?.click()}
          >{messages.importSelectFolder}</button>
          <button
            className="ea-text-button ea-skills-import-link"
            type="button"
            disabled={busy}
            onClick={() => zipInputRef.current?.click()}
          >{messages.importSelectZip}</button>
          <span className="ea-toolbar-spacer" />
          <button className="ea-button" type="button" disabled={busy} onClick={onManualCreate}>{messages.importManualCreate}</button>
        </footer>
      </section>
    </div>
  );
}
