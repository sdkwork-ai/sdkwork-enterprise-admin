import {
  ENTERPRISE_PLUGIN_ARCHIVE_MAX_BYTES,
  type EnterprisePluginArtifactSourceInput,
  type EnterpriseUploadedPluginArchive,
} from './services/enterpriseAdminPluginsService.ts';
import { listZipEntryNames, readZipEntryBytes } from '@sdkwork/enterprise-admin-pc-ui/zipArchive';
import type { PluginsMessages } from './i18n/manifest.ts';
import { formatMessage } from './formatMessage.ts';

/**
 * Local form state for the plugin artifact source picker; it is never
 * persisted as business data. The picker defaults to `upload` (ZIP first,
 * `none` last); `none` keeps the plugin manifest-only, which the owning
 * contract allows for legacy plugins.
 */
export type PluginArtifactSourceKind = 'none' | EnterprisePluginArtifactSourceInput['kind'];

export interface PluginArtifactFormValues {
  readonly sourceKind: PluginArtifactSourceKind;
  readonly driveUri: string;
  readonly checksumSha256: string;
  readonly sizeBytes: string;
  readonly repositoryUrl: string;
  readonly repositoryPath: string;
  readonly gitRef: string;
  /** Selected ZIP file name for the upload source; empty until a file is picked. */
  readonly uploadFileName: string;
  /** Drive URI of an archive uploaded directly to sdkwork-drive; empty until uploaded. */
  readonly uploadDriveUri: string;
  /**
   * Legacy server-stored storage key. Only populated when editing a plugin
   * whose artifact already used the retired `upload` source; new uploads use
   * `uploadDriveUri` and submit a `drive_file` source.
   */
  readonly uploadStorageKey: string;
  /** Detected manifest path returned by the upload, when the archive declares one. */
  readonly uploadManifestFilePath: string;
  /** Manifest name returned by the upload, when declared. */
  readonly uploadDetectedName: string;
  /** Manifest description returned by the upload, when declared. */
  readonly uploadDetectedDescription: string;
  /** Manifest version returned by the upload, when declared. */
  readonly uploadDetectedVersion: string;
}

export const EMPTY_PLUGIN_ARTIFACT_VALUES: PluginArtifactFormValues = {
  sourceKind: 'upload',
  driveUri: '',
  checksumSha256: '',
  sizeBytes: '',
  repositoryUrl: '',
  repositoryPath: '.',
  gitRef: '',
  uploadFileName: '',
  uploadDriveUri: '',
  uploadStorageKey: '',
  uploadManifestFilePath: '',
  uploadDetectedName: '',
  uploadDetectedDescription: '',
  uploadDetectedVersion: '',
};

/** Initializes the picker from a served plugin source (edit form). */
export function pluginArtifactValuesFromSource(
  source: EnterprisePluginArtifactSourceInput | null,
): PluginArtifactFormValues {
  if (source === null) return EMPTY_PLUGIN_ARTIFACT_VALUES;
  switch (source.kind) {
    case 'drive_directory':
      return { ...EMPTY_PLUGIN_ARTIFACT_VALUES, sourceKind: 'drive_directory', driveUri: source.driveUri };
    case 'drive_file':
      return {
        ...EMPTY_PLUGIN_ARTIFACT_VALUES,
        sourceKind: 'drive_file',
        driveUri: source.driveUri,
        checksumSha256: source.checksumSha256,
        sizeBytes: source.sizeBytes ?? '',
      };
    case 'git':
      return {
        ...EMPTY_PLUGIN_ARTIFACT_VALUES,
        sourceKind: 'git',
        repositoryUrl: source.repositoryUrl,
        repositoryPath: source.repositoryPath,
        gitRef: source.gitRef ?? '',
      };
    case 'upload':
      return {
        ...EMPTY_PLUGIN_ARTIFACT_VALUES,
        sourceKind: 'upload',
        checksumSha256: source.checksumSha256,
        sizeBytes: source.sizeBytes,
        uploadStorageKey: source.storageKey,
      };
  }
}

export const DRIVE_URI_PATTERN = /^drive:\/\/spaces\/[^/]+\/nodes\/[^/]+$/u;
export const SHA256_PATTERN = /^[0-9a-f]{64}$/u;
const NON_NEGATIVE_INTEGER_PATTERN = /^\d+$/u;

/** Validation against the same closed contract the service enforces. `none` is always valid. */
export function pluginArtifactValidationError(
  values: PluginArtifactFormValues,
  messages: PluginsMessages,
): string | null {
  switch (values.sourceKind) {
    case 'none':
      return null;
    case 'drive_directory':
      return DRIVE_URI_PATTERN.test(values.driveUri.trim()) ? null : messages.invalidDriveUri;
    case 'drive_file':
      if (!DRIVE_URI_PATTERN.test(values.driveUri.trim())) return messages.invalidDriveUri;
      if (!SHA256_PATTERN.test(values.checksumSha256.trim())) return messages.invalidChecksum;
      return values.sizeBytes.trim().length === 0 || NON_NEGATIVE_INTEGER_PATTERN.test(values.sizeBytes.trim())
        ? null
        : messages.sizeBytesInvalid;
    case 'git': {
      const url = values.repositoryUrl.trim();
      if (url.length === 0 || !/^https:\/\/\S+$/u.test(url)) return messages.invalidRepositoryUrl;
      return values.repositoryPath.trim().length === 0 ? messages.requiredRepositoryPath : null;
    }
    case 'upload': {
      const driveUri = values.uploadDriveUri.trim();
      if (driveUri.length > 0) {
        if (!DRIVE_URI_PATTERN.test(driveUri)) return messages.invalidDriveUri;
        if (!SHA256_PATTERN.test(values.checksumSha256.trim())) return messages.invalidChecksum;
        return NON_NEGATIVE_INTEGER_PATTERN.test(values.sizeBytes.trim())
          && BigInt(values.sizeBytes.trim()) >= 1n
          && BigInt(values.sizeBytes.trim()) <= BigInt(ENTERPRISE_PLUGIN_ARCHIVE_MAX_BYTES)
          ? null
          : messages.requiredSizeBytes;
      }
      const storageKey = values.uploadStorageKey.trim().length > 0
        ? values.uploadStorageKey.trim()
        : values.checksumSha256.trim().length > 0
          ? `${values.checksumSha256.trim()}.zip`
          : '';
      if (storageKey.length === 0) return messages.uploadNotStored;
      if (!SHA256_PATTERN.test(values.checksumSha256.trim())
        || storageKey !== `${values.checksumSha256.trim()}.zip`) {
        return messages.invalidStorageKey;
      }
      return NON_NEGATIVE_INTEGER_PATTERN.test(values.sizeBytes.trim())
        && BigInt(values.sizeBytes.trim()) >= 1n
        && BigInt(values.sizeBytes.trim()) <= BigInt(ENTERPRISE_PLUGIN_ARCHIVE_MAX_BYTES)
        ? null
        : messages.requiredSizeBytes;
    }
  }
}

/** Builds the submitted source, or null while the picker is `none`/incomplete. */
export function pluginArtifactSourceFromValues(
  values: PluginArtifactFormValues,
): EnterprisePluginArtifactSourceInput | null {
  switch (values.sourceKind) {
    case 'none':
      return null;
    case 'drive_directory':
      return DRIVE_URI_PATTERN.test(values.driveUri.trim())
        ? { kind: 'drive_directory', driveUri: values.driveUri.trim() }
        : null;
    case 'drive_file': {
      const driveUri = values.driveUri.trim();
      const checksumSha256 = values.checksumSha256.trim();
      if (!DRIVE_URI_PATTERN.test(driveUri) || !SHA256_PATTERN.test(checksumSha256)) return null;
      const sizeBytes = values.sizeBytes.trim();
      return {
        kind: 'drive_file',
        driveUri,
        checksumSha256,
        ...(sizeBytes.length > 0 ? { sizeBytes } : {}),
      };
    }
    case 'git': {
      const repositoryUrl = values.repositoryUrl.trim();
      const repositoryPath = values.repositoryPath.trim();
      if (repositoryUrl.length === 0 || !/^https:\/\/\S+$/u.test(repositoryUrl) || repositoryPath.length === 0) {
        return null;
      }
      const gitRef = values.gitRef.trim();
      return {
        kind: 'git',
        repositoryUrl,
        repositoryPath,
        ...(gitRef.length > 0 ? { gitRef } : {}),
      };
    }
    case 'upload': {
      const uploadDriveUri = values.uploadDriveUri.trim();
      if (uploadDriveUri.length > 0) {
        const checksumSha256 = values.checksumSha256.trim();
        const sizeBytes = values.sizeBytes.trim();
        if (!DRIVE_URI_PATTERN.test(uploadDriveUri)
          || !SHA256_PATTERN.test(checksumSha256)
          || !NON_NEGATIVE_INTEGER_PATTERN.test(sizeBytes)
          || BigInt(sizeBytes) < 1n
          || BigInt(sizeBytes) > BigInt(ENTERPRISE_PLUGIN_ARCHIVE_MAX_BYTES)) {
          return null;
        }
        return { kind: 'drive_file', driveUri: uploadDriveUri, checksumSha256, sizeBytes };
      }
      const storageKey = values.uploadStorageKey.trim();
      const checksumSha256 = values.checksumSha256.trim();
      const sizeBytes = values.sizeBytes.trim();
      if (!SHA256_PATTERN.test(checksumSha256)
        || storageKey !== `${checksumSha256}.zip`
        || !NON_NEGATIVE_INTEGER_PATTERN.test(sizeBytes)
        || BigInt(sizeBytes) < 1n
        || BigInt(sizeBytes) > BigInt(ENTERPRISE_PLUGIN_ARCHIVE_MAX_BYTES)) {
        return null;
      }
      return { kind: 'upload', storageKey, checksumSha256, sizeBytes };
    }
  }
}

export function pluginArtifactSourceLabel(
  kind: Exclude<PluginArtifactSourceKind, 'none'>,
  messages: PluginsMessages,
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
  messages: PluginsMessages,
): string | null {
  if (!isZipFileName(fileName)) return messages.invalidZipFileName;
  if (!Number.isSafeInteger(sizeBytes) || sizeBytes < 1) return messages.requiredSizeBytes;
  if (sizeBytes > ENTERPRISE_PLUGIN_ARCHIVE_MAX_BYTES) {
    const limit = formatByteSize(String(ENTERPRISE_PLUGIN_ARCHIVE_MAX_BYTES), messages.locale);
    return formatMessage(messages.archiveTooLarge, { limit: limit?.compact ?? String(ENTERPRISE_PLUGIN_ARCHIVE_MAX_BYTES) });
  }
  return null;
}

/**
 * Manifest file names recognized by the owning plugins module
 * (`sdkwork-plugins` backend archive inspection): `plugin.json` or
 * `manifest.json` at the ZIP root or inside one top-level folder.
 */
export const PLUGIN_MANIFEST_FILE_NAMES: readonly string[] = ['plugin.json', 'manifest.json'];

/**
 * Mirrors the backend detection exactly: a root manifest wins (last one
 * when several root manifests exist); otherwise a manifest inside a
 * single top-level folder is used, and anything else carries no detected
 * manifest.
 */
export function findPluginManifestEntry(names: readonly string[]): string | null {
  let root: string | null = null;
  const nestedByFolder = new Map<string, string>();
  for (const name of names) {
    const normalized = name.replaceAll('\\', '/');
    const segments = normalized.split('/').filter((segment) => segment.length > 0);
    const last = segments[segments.length - 1] ?? '';
    if (!PLUGIN_MANIFEST_FILE_NAMES.includes(last.toLowerCase())) continue;
    if (segments.length === 1) {
      root = name;
    } else if (segments.length === 2) {
      const folder = segments[0] ?? '';
      if (!nestedByFolder.has(folder)) nestedByFolder.set(folder, name);
    }
  }
  if (root !== null) return root;
  if (nestedByFolder.size === 1) {
    const only = [...nestedByFolder.values()][0];
    return only ?? null;
  }
  return null;
}

export interface PluginManifestFacts {
  readonly name?: string;
  readonly description?: string;
  readonly version?: string;
}

/** Reads `name` / `description` / `version` string fields from a manifest JSON document. */
export function parsePluginManifest(text: string): PluginManifestFacts {
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    return {};
  }
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return {};
  const record = value as Readonly<Record<string, unknown>>;
  const fact = (key: string): string | undefined => {
    const entry = record[key];
    return typeof entry === 'string' && entry.trim().length > 0 ? entry.trim() : undefined;
  };
  const name = fact('name');
  const description = fact('description');
  const version = fact('version');
  return {
    ...(name !== undefined ? { name } : {}),
    ...(description !== undefined ? { description } : {}),
    ...(version !== undefined ? { version } : {}),
  };
}

export interface PluginArchiveInspection extends PluginManifestFacts {
  /** Entry name of the manifest inside the ZIP, or null when none is discoverable. */
  readonly manifestFilePath: string | null;
}

/**
 * Locates the plugin manifest inside a ZIP and reads its name/description/
 * version facts in the browser (the upload no longer passes bytes through
 * the plugins backend). The 256 KiB entry budget mirrors the owning module's
 * metadata bound.
 */
export async function inspectPluginArchive(data: ArrayBuffer): Promise<PluginArchiveInspection> {
  const names = listZipEntryNames(data);
  const manifestFilePath = findPluginManifestEntry(names);
  if (manifestFilePath === null) return { manifestFilePath: null };
  const bytes = await readZipEntryBytes(data, manifestFilePath);
  const facts = parsePluginManifest(new TextDecoder().decode(bytes));
  return { manifestFilePath, ...facts };
}

/** Maps a stored-archive descriptor onto upload draft fields. */
export function uploadedPluginArchiveDraft(
  fileName: string,
  uploaded: EnterpriseUploadedPluginArchive,
): Pick<PluginArtifactFormValues, 'uploadFileName' | 'uploadDriveUri' | 'uploadStorageKey' | 'uploadManifestFilePath' | 'uploadDetectedName' | 'uploadDetectedDescription' | 'uploadDetectedVersion' | 'checksumSha256' | 'sizeBytes'> {
  return {
    uploadFileName: fileName,
    uploadDriveUri: uploaded.driveUri,
    uploadStorageKey: '',
    uploadManifestFilePath: uploaded.manifestFilePath ?? '',
    uploadDetectedName: uploaded.name ?? '',
    uploadDetectedDescription: uploaded.description ?? '',
    uploadDetectedVersion: uploaded.version ?? '',
    checksumSha256: uploaded.checksumSha256,
    sizeBytes: uploaded.sizeBytes,
  };
}

/** Base name of an uploaded file without directories or the `.zip` suffix. */
export function archiveFileStem(fileName: string): string {
  const normalized = fileName.trim().replace(/\\/gu, '/');
  const base = normalized.split('/').pop()?.trim() ?? '';
  return /\.zip$/iu.test(base) ? base.slice(0, -4).trim() : base;
}

/**
 * Plugin-key suggestion mirroring the owning contract pattern
 * (`^[a-z0-9][a-z0-9_-]{1,127}$`): lowercase, keep `[a-z0-9_-]`, collapse
 * whitespace runs to one `-`, strip leading non-alphanumerics, truncate at
 * 128 characters. Returns '' when fewer than two valid characters remain.
 */
export function suggestPluginKey(name: string): string {
  const raw = name
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/gu, (match) => (/\s/u.test(match) ? '-' : ''));
  const collapsed = raw
    .replace(/-+/gu, '-')
    .replace(/^[^a-z0-9]+/u, '')
    .replace(/-+$/u, '')
    .slice(0, 128)
    .replace(/-+$/u, '');
  return collapsed.length >= 2 ? collapsed : '';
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
