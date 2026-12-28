import {
  ENTERPRISE_SKILL_ARCHIVE_MAX_BYTES,
  type EnterpriseSkillArtifact,
  type EnterpriseSkillArtifactCreateCommand,
  type EnterpriseSkillArtifactSourceInput,
  type EnterpriseSkillArtifactStatus,
  type EnterpriseSkillInvocationKind,
  type EnterpriseUploadedSkillArchive,
} from './services/enterpriseAdminSkillsService.ts';
import type { SkillsMessages } from './i18n/manifest.ts';
import { formatMessage } from './formatMessage.ts';

export type ArtifactSourceKind = EnterpriseSkillArtifactSourceInput['kind'];

/** Local form state for one artifact; it is never persisted as business data. */
export interface ArtifactFormValues {
  readonly versionLabel: string;
  readonly entrypoint: string;
  readonly invocationKind: EnterpriseSkillInvocationKind;
  readonly status: EnterpriseSkillArtifactStatus;
  readonly capabilityKeys: string;
  readonly sourceKind: ArtifactSourceKind;
  readonly driveUri: string;
  readonly checksumSha256: string;
  readonly sizeBytes: string;
  readonly repositoryUrl: string;
  readonly repositoryPath: string;
  readonly gitRef: string;
  /** Selected ZIP file name for the upload source; empty until a file is picked. */
  readonly uploadFileName: string;
  /** Drive URI of the uploaded archive; empty means no bytes are stored yet. */
  readonly uploadDriveUri: string;
  /** Detected SKILL.md path returned by the upload, used as entrypoint suggestion. */
  readonly uploadSkillFilePath: string;
  /** SKILL.md frontmatter name returned by the upload, when declared. */
  readonly uploadDetectedName: string;
  /** SKILL.md frontmatter description returned by the upload, when declared. */
  readonly uploadDetectedDescription: string;
  /** Stored archive file name for a legacy `upload` source; empty for other sources. */
  readonly legacyUploadStorageKey: string;
}

export const EMPTY_ARTIFACT_VALUES: ArtifactFormValues = {
  versionLabel: '',
  entrypoint: '',
  invocationKind: 'local-workflow',
  // Admin-created artifacts publish by default so enabling the package does
  // not fail the active-package-requires-published-artifact rule.
  status: 'published',
  capabilityKeys: '',
  sourceKind: 'upload',
  driveUri: '',
  checksumSha256: '',
  sizeBytes: '',
  repositoryUrl: '',
  repositoryPath: '.',
  gitRef: '',
  uploadFileName: '',
  uploadDriveUri: '',
  uploadSkillFilePath: '',
  uploadDetectedName: '',
  uploadDetectedDescription: '',
  legacyUploadStorageKey: '',
};

export const DRIVE_URI_PATTERN = /^drive:\/\/spaces\/[^/]+\/nodes\/[^/]+$/u;
export const SHA256_PATTERN = /^[0-9a-f]{64}$/u;
const NON_NEGATIVE_INTEGER_PATTERN = /^\d+$/u;

/**
 * Per-kind drafts for the multi-source create flow.
 *
 * Each source kind owns independent fields, so a package can be created with
 * several complete sources at once (for example a Drive archive and a Git
 * path). The drafts survive tab switches and never overwrite one another.
 */
/**
 * Upload-tab draft: a picked ZIP file plus the descriptor the server returns
 * after storing it. Checksum and size are never typed by the operator — they
 * are read back from the stored bytes, so an artifact cannot reference a
 * phantom archive.
 */
export interface ArtifactUploadDraft {
  readonly fileName: string;
  readonly driveUri: string;
  readonly checksumSha256: string;
  readonly sizeBytes: string;
  readonly skillFilePath: string;
  readonly detectedName: string;
  readonly detectedDescription: string;
}

export const EMPTY_ARTIFACT_UPLOAD_DRAFT: ArtifactUploadDraft = {
  fileName: '',
  driveUri: '',
  checksumSha256: '',
  sizeBytes: '',
  skillFilePath: '',
  detectedName: '',
  detectedDescription: '',
};

export interface ArtifactSourceDrafts {
  readonly driveFile: {
    readonly driveUri: string;
    readonly checksumSha256: string;
    readonly sizeBytes: string;
  };
  readonly driveDirectory: { readonly driveUri: string };
  readonly git: {
    readonly repositoryUrl: string;
    readonly repositoryPath: string;
    readonly gitRef: string;
  };
  readonly upload: ArtifactUploadDraft;
}

export const EMPTY_ARTIFACT_SOURCE_DRAFTS: ArtifactSourceDrafts = {
  driveFile: { driveUri: '', checksumSha256: '', sizeBytes: '' },
  driveDirectory: { driveUri: '' },
  git: { repositoryUrl: '', repositoryPath: '.', gitRef: '' },
  upload: EMPTY_ARTIFACT_UPLOAD_DRAFT,
};

export type ArtifactSourceTabKind = 'drive_file' | 'git' | 'drive_directory' | 'upload';

/** Per-tab validation against the same closed contract the single-source form uses. */
export function artifactSourceDraftError(
  kind: ArtifactSourceTabKind,
  drafts: ArtifactSourceDrafts,
  messages: SkillsMessages,
): string | null {
  switch (kind) {
    case 'drive_directory':
      return DRIVE_URI_PATTERN.test(drafts.driveDirectory.driveUri.trim())
        ? null
        : messages.invalidDriveUri;
    case 'drive_file':
      if (!DRIVE_URI_PATTERN.test(drafts.driveFile.driveUri.trim())) return messages.invalidDriveUri;
      return SHA256_PATTERN.test(drafts.driveFile.checksumSha256.trim())
        ? null
        : messages.invalidChecksum;
    case 'git': {
      const url = drafts.git.repositoryUrl.trim();
      if (url.length === 0 || !/^https:\/\/\S+$/u.test(url)) return messages.invalidRepositoryUrl;
      return drafts.git.repositoryPath.trim().length === 0 ? messages.requiredEntrypoint : null;
    }
    case 'upload':
      if (drafts.upload.driveUri.trim().length === 0) return messages.uploadNotStored;
      if (!DRIVE_URI_PATTERN.test(drafts.upload.driveUri.trim())) return messages.invalidDriveUri;
      if (!SHA256_PATTERN.test(drafts.upload.checksumSha256.trim())) return messages.invalidChecksum;
      return NON_NEGATIVE_INTEGER_PATTERN.test(drafts.upload.sizeBytes.trim())
        && BigInt(drafts.upload.sizeBytes.trim()) >= 1n
        && BigInt(drafts.upload.sizeBytes.trim()) <= BigInt(ENTERPRISE_SKILL_ARCHIVE_MAX_BYTES)
        ? null
        : messages.requiredSizeBytes;
  }
}

/** Whether a tab currently has any operator input worth including. */
export function artifactSourceDraftTouched(
  kind: ArtifactSourceTabKind,
  drafts: ArtifactSourceDrafts,
): boolean {
  switch (kind) {
    case 'drive_directory':
      return drafts.driveDirectory.driveUri.trim().length > 0;
    case 'drive_file':
      return drafts.driveFile.driveUri.trim().length > 0
        || drafts.driveFile.checksumSha256.trim().length > 0
        || drafts.driveFile.sizeBytes.trim().length > 0;
    case 'git':
      return drafts.git.repositoryUrl.trim().length > 0
        || (drafts.git.repositoryPath.trim().length > 0 && drafts.git.repositoryPath.trim() !== '.')
        || drafts.git.gitRef.trim().length > 0;
    case 'upload':
      return drafts.upload.fileName.trim().length > 0
        || drafts.upload.driveUri.trim().length > 0
        || drafts.upload.checksumSha256.trim().length > 0
        || drafts.upload.sizeBytes.trim().length > 0;
  }
}

/** Build the complete source for one tab, or null while the tab is incomplete/invalid. */
export function artifactSourceFromDraft(
  kind: ArtifactSourceTabKind,
  drafts: ArtifactSourceDrafts,
): EnterpriseSkillArtifactSourceInput | null {
  switch (kind) {
    case 'drive_directory':
      return DRIVE_URI_PATTERN.test(drafts.driveDirectory.driveUri.trim())
        ? { kind: 'drive_directory', driveUri: drafts.driveDirectory.driveUri.trim() }
        : null;
    case 'drive_file': {
      const driveUri = drafts.driveFile.driveUri.trim();
      const checksumSha256 = drafts.driveFile.checksumSha256.trim();
      if (!DRIVE_URI_PATTERN.test(driveUri) || !SHA256_PATTERN.test(checksumSha256)) return null;
      const sizeBytes = drafts.driveFile.sizeBytes.trim();
      return {
        kind: 'drive_file',
        driveUri,
        checksumSha256,
        ...(sizeBytes.length > 0 ? { sizeBytes } : {}),
      };
    }
    case 'git': {
      const repositoryUrl = drafts.git.repositoryUrl.trim();
      const repositoryPath = drafts.git.repositoryPath.trim();
      if (repositoryUrl.length === 0 || !/^https:\/\/\S+$/u.test(repositoryUrl) || repositoryPath.length === 0) {
        return null;
      }
      const gitRef = drafts.git.gitRef.trim();
      return {
        kind: 'git',
        repositoryUrl,
        repositoryPath,
        ...(gitRef.length > 0 ? { gitRef } : {}),
      };
    }
    case 'upload': {
      const driveUri = drafts.upload.driveUri.trim();
      const checksumSha256 = drafts.upload.checksumSha256.trim();
      const sizeBytes = drafts.upload.sizeBytes.trim();
      if (!DRIVE_URI_PATTERN.test(driveUri)
        || !SHA256_PATTERN.test(checksumSha256)
        || !NON_NEGATIVE_INTEGER_PATTERN.test(sizeBytes)
        || BigInt(sizeBytes) < 1n
        || BigInt(sizeBytes) > BigInt(ENTERPRISE_SKILL_ARCHIVE_MAX_BYTES)) {
        return null;
      }
      // The archive bytes live in sdkwork-drive after the direct client
      // upload, so the artifact carries the canonical Drive reference.
      return { kind: 'drive_file', driveUri, checksumSha256, sizeBytes };
    }
  }
}

export interface ArtifactSourceEntry {
  /** The tab that produced this source; both `upload` and `drive_file` submit a Drive file source. */
  readonly tab: ArtifactSourceTabKind;
  readonly source: EnterpriseSkillArtifactSourceInput;
}

/**
 * Every complete source across the tabs, with the tab that produced it, in
 * artifact-priority order: ZIP-backed sources first (Drive archive, uploaded
 * archive), then Git, then a Drive folder. The caller creates the package
 * with the first source and attaches the rest.
 */
export function artifactSourceEntriesFromDrafts(
  drafts: ArtifactSourceDrafts,
): readonly ArtifactSourceEntry[] {
  const order: readonly ArtifactSourceTabKind[] = [
    'drive_file', 'upload', 'git', 'drive_directory',
  ];
  const entries: ArtifactSourceEntry[] = [];
  for (const kind of order) {
    const source = artifactSourceFromDraft(kind, drafts);
    if (source !== null) entries.push({ tab: kind, source });
  }
  return entries;
}

/** Every complete source across the tabs; see `artifactSourceEntriesFromDrafts`. */
export function artifactSourcesFromDrafts(
  drafts: ArtifactSourceDrafts,
): readonly EnterpriseSkillArtifactSourceInput[] {
  return artifactSourceEntriesFromDrafts(drafts).map((entry) => entry.source);
}

export function artifactSourceTabLabel(
  kind: ArtifactSourceTabKind,
  messages: SkillsMessages,
): string {
  switch (kind) {
    case 'drive_directory':
      return messages.sourceDriveDirectory;
    case 'drive_file':
      return messages.sourceDriveFile;
    case 'git':
      return messages.sourceGit;
    case 'upload':
      return messages.sourceUpload;
  }
}

export function artifactSourceTabHint(
  kind: ArtifactSourceTabKind,
  messages: SkillsMessages,
): string {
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

export function artifactValidationError(values: ArtifactFormValues, messages: SkillsMessages): string | null {
  if (values.versionLabel.trim().length === 0) return messages.requiredVersionLabel;
  if (values.entrypoint.trim().length === 0) return messages.requiredEntrypoint;
  if (values.sizeBytes.trim().length > 0 && !NON_NEGATIVE_INTEGER_PATTERN.test(values.sizeBytes.trim())) {
    return messages.sizeBytesInvalid;
  }
  switch (values.sourceKind) {
    case 'drive_directory':
      if (!DRIVE_URI_PATTERN.test(values.driveUri.trim())) return messages.invalidDriveUri;
      break;
    case 'drive_file':
      if (!DRIVE_URI_PATTERN.test(values.driveUri.trim())) return messages.invalidDriveUri;
      if (!SHA256_PATTERN.test(values.checksumSha256.trim())) return messages.invalidChecksum;
      break;
    case 'git': {
      const url = values.repositoryUrl.trim();
      if (url.length === 0 || !/^https:\/\/\S+$/u.test(url)) return messages.invalidRepositoryUrl;
      if (values.repositoryPath.trim().length === 0) return messages.requiredEntrypoint;
      break;
    }
    case 'upload': {
      if (values.legacyUploadStorageKey.trim().length > 0
        && values.uploadDriveUri.trim().length === 0) {
        if (!/^[0-9a-f]{64}\.zip$/u.test(values.legacyUploadStorageKey.trim())) return messages.invalidStorageKey;
        if (!SHA256_PATTERN.test(values.checksumSha256.trim())) return messages.invalidChecksum;
        const size = values.sizeBytes.trim();
        if (!NON_NEGATIVE_INTEGER_PATTERN.test(size)
          || BigInt(size) < 1n
          || BigInt(size) > BigInt(ENTERPRISE_SKILL_ARCHIVE_MAX_BYTES)) {
          return messages.requiredSizeBytes;
        }
        break;
      }
      if (values.uploadDriveUri.trim().length === 0) return messages.uploadNotStored;
      if (!DRIVE_URI_PATTERN.test(values.uploadDriveUri.trim())) return messages.invalidDriveUri;
      if (!SHA256_PATTERN.test(values.checksumSha256.trim())) return messages.invalidChecksum;
      break;
    }
  }
  return null;
}

export function artifactSourceFromValues(values: ArtifactFormValues): EnterpriseSkillArtifactSourceInput {
  switch (values.sourceKind) {
    case 'drive_file':
      return {
        kind: 'drive_file',
        driveUri: values.driveUri.trim(),
        checksumSha256: values.checksumSha256.trim(),
        ...(values.sizeBytes.trim().length > 0 ? { sizeBytes: values.sizeBytes.trim() } : {}),
      };
    case 'git':
      return {
        kind: 'git',
        repositoryUrl: values.repositoryUrl.trim(),
        repositoryPath: values.repositoryPath.trim(),
        ...(values.gitRef.trim().length > 0 ? { gitRef: values.gitRef.trim() } : {}),
      };
    case 'upload': {
      const checksumSha256 = values.checksumSha256.trim();
      const legacyStorageKey = values.legacyUploadStorageKey.trim();
      if (values.uploadDriveUri.trim().length === 0 && legacyStorageKey.length > 0) {
        return {
          kind: 'upload',
          storageKey: legacyStorageKey,
          checksumSha256,
          sizeBytes: values.sizeBytes.trim(),
        };
      }
      return {
        kind: 'drive_file',
        driveUri: values.uploadDriveUri.trim(),
        checksumSha256,
        ...(values.sizeBytes.trim().length > 0 ? { sizeBytes: values.sizeBytes.trim() } : {}),
      };
    }
    case 'drive_directory':
      return { kind: 'drive_directory', driveUri: values.driveUri.trim() };
  }
}

export function artifactCommandFromValues(values: ArtifactFormValues): EnterpriseSkillArtifactCreateCommand {
  const capabilityKeys = values.capabilityKeys
    .split(/[,;\n]/u)
    .map((entry) => entry.trim())
    .filter((entry) => entry.length > 0);
  return {
    versionLabel: values.versionLabel.trim(),
    entrypoint: values.entrypoint.trim(),
    invocationKind: values.invocationKind,
    status: values.status,
    capabilityKeys,
    source: artifactSourceFromValues(values),
  };
}

/** Build the editable form values from one served artifact version. */
export function artifactFormValuesFromArtifact(artifact: EnterpriseSkillArtifact): ArtifactFormValues {
  const source = artifact.source;
  const base: ArtifactFormValues = {
    ...EMPTY_ARTIFACT_VALUES,
    versionLabel: artifact.versionLabel,
    entrypoint: artifact.entrypoint,
    invocationKind: artifact.invocationKind,
    status: artifact.status,
    capabilityKeys: artifact.capabilityKeys.join(', '),
  };
  switch (source.kind) {
    case 'drive_file':
      return {
        ...base,
        sourceKind: 'drive_file',
        driveUri: source.driveUri,
        checksumSha256: source.checksumSha256,
        sizeBytes: source.sizeBytes ?? '',
      };
    case 'drive_directory':
      return {
        ...base,
        sourceKind: 'drive_directory',
        driveUri: source.driveUri,
      };
    case 'git':
      return {
        ...base,
        sourceKind: 'git',
        repositoryUrl: source.repositoryUrl,
        repositoryPath: source.repositoryPath,
        gitRef: source.gitRef ?? '',
      };
    case 'upload':
      return {
        ...base,
        sourceKind: 'upload',
        checksumSha256: source.checksumSha256,
        sizeBytes: source.sizeBytes,
        uploadFileName: source.storageKey,
        uploadSkillFilePath: artifact.entrypoint,
        legacyUploadStorageKey: source.storageKey,
      };
  }
}

export function artifactSourceKindLabel(kind: ArtifactSourceKind, messages: SkillsMessages): string {
  switch (kind) {
    case 'drive_directory':
      return messages.sourceDriveDirectory;
    case 'drive_file':
      return messages.sourceDriveFile;
    case 'git':
      return messages.sourceGit;
    case 'upload':
      return messages.sourceUpload;
  }
}

/** ZIP file name check shared by the file picker and drag-and-drop paths. */
export function isZipFileName(fileName: string): boolean {
  return /\.zip$/iu.test(fileName.trim());
}

/**
 * Immediate picker validation: the name must end in `.zip` and the decoded
 * size must sit inside the server bound. Returns the localized error or null.
 */
export function zipFileValidationError(
  fileName: string,
  sizeBytes: number,
  messages: SkillsMessages,
): string | null {
  if (!isZipFileName(fileName)) return messages.invalidZipFileName;
  if (!Number.isSafeInteger(sizeBytes) || sizeBytes < 1) return messages.requiredSizeBytes;
  if (sizeBytes > ENTERPRISE_SKILL_ARCHIVE_MAX_BYTES) {
    const limit = formatByteSize(String(ENTERPRISE_SKILL_ARCHIVE_MAX_BYTES), messages.locale);
    return formatMessage(messages.archiveTooLarge, { limit: limit?.compact ?? String(ENTERPRISE_SKILL_ARCHIVE_MAX_BYTES) });
  }
  return null;
}

/** Maps an uploaded-archive descriptor onto the upload draft fields. */
export function uploadedArchiveDraft(fileName: string, uploaded: EnterpriseUploadedSkillArchive): ArtifactUploadDraft {
  return {
    fileName,
    driveUri: uploaded.driveUri,
    checksumSha256: uploaded.checksumSha256,
    sizeBytes: uploaded.sizeBytes,
    skillFilePath: uploaded.skillFilePath,
    detectedName: uploaded.name ?? '',
    detectedDescription: uploaded.description ?? '',
  };
}

/** Base name of an uploaded file without directories or the `.zip` suffix. */
export function archiveFileStem(fileName: string): string {
  const normalized = fileName.trim().replace(/\\/gu, '/');
  const base = normalized.split('/').pop()?.trim() ?? '';
  return /\.zip$/iu.test(base) ? base.slice(0, -4).trim() : base;
}

/**
 * Server-mirroring slug suggestion: lowercase, keep `[a-z0-9_-]`, collapse
 * whitespace runs to one `-`, truncate at 100 characters. Returns '' when the
 * name carries no slug characters (for example a purely CJK display name).
 */
export function suggestSkillSlug(name: string): string {
  const raw = name
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/gu, (match) => (/\s/u.test(match) ? '-' : ''));
  const collapsed = raw.replace(/-+/gu, '-').replace(/^-+|-+$/gu, '');
  return collapsed.slice(0, 100).replace(/-+$/u, '');
}

/** Suggested immutable skill key for a display or detected name, or '' when none can be derived. */
export function suggestSkillKey(name: string): string {
  const slug = suggestSkillSlug(name);
  return slug.length > 0 ? `skill.${slug}` : '';
}

const BYTE_UNITS = ['B', 'KiB', 'MiB', 'GiB', 'TiB'] as const;

/**
 * Formats an int64 decimal-string byte count without rounding its stored
 * value. The exact count stays in the returned localized string; the compact
 * approximation is display-only.
 */
export function formatByteSize(value: string, locale: string): { readonly exact: string; readonly compact: string } | null {
  const trimmed = value.trim();
  if (!NON_NEGATIVE_INTEGER_PATTERN.test(trimmed)) return null;
  try {
    const bytes = BigInt(trimmed);
    const exact = new Intl.NumberFormat(locale).format(bytes);
    let scaled = bytes;
    let unitIndex = 0;
    while (scaled >= 1024n && unitIndex < BYTE_UNITS.length - 1) {
      scaled /= 1024n;
      unitIndex += 1;
    }
    const compact = unitIndex === 0
      ? exact
      : `${new Intl.NumberFormat(locale, { maximumFractionDigits: 1 }).format(Number(scaled))} ${BYTE_UNITS[unitIndex]}`;
    return { exact, compact };
  } catch {
    return null;
  }
}
