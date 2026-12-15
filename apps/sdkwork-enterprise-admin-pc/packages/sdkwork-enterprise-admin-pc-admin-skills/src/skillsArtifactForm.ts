import type {
  EnterpriseSkillArtifactCreateCommand,
  EnterpriseSkillArtifactSourceInput,
  EnterpriseSkillArtifactStatus,
  EnterpriseSkillInvocationKind,
} from './services/enterpriseAdminSkillsService.ts';
import type { SkillsMessages } from './i18n/manifest.ts';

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
}

export const EMPTY_ARTIFACT_VALUES: ArtifactFormValues = {
  versionLabel: '',
  entrypoint: '',
  invocationKind: 'local-workflow',
  status: 'draft',
  capabilityKeys: '',
  sourceKind: 'drive_directory',
  driveUri: '',
  checksumSha256: '',
  sizeBytes: '',
  repositoryUrl: '',
  repositoryPath: '.',
  gitRef: '',
};

export const DRIVE_URI_PATTERN = /^drive:\/\/spaces\/[^/]+\/nodes\/[^/]+$/u;
export const SHA256_PATTERN = /^[0-9a-f]{64}$/u;
const NON_NEGATIVE_INTEGER_PATTERN = /^\d+$/u;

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
    case 'upload':
      if (!SHA256_PATTERN.test(values.checksumSha256.trim())) return messages.invalidChecksum;
      if (values.sizeBytes.trim().length === 0) return messages.requiredSizeBytes;
      break;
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
      return {
        kind: 'upload',
        storageKey: `${checksumSha256}.zip`,
        checksumSha256,
        sizeBytes: values.sizeBytes.trim(),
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
