/**
 * Local-execution expert package reader: the browser half of the
 * `sdkwork.expert-package.v1` archive contract owned by `sdkwork-agents`.
 *
 * The package is a ZIP archived in `sdkwork-drive`; the archive's entrypoint
 * manifest (for example `openclaw/manifest.json`) carries the package version
 * and the agent attributes, and the instructions may live in the manifest or a
 * sibling markdown file (`INSTRUCTIONS.md`, `PROMPT.md`, ...). This module
 * reads the archive without extracting files, maps every authored attribute
 * onto the expert editor config, and leaves the persistence to the expert
 * service.
 *
 * Only the ZIP central directory, the entrypoint manifest and the instruction
 * file are inflated. Every size and path rule is enforced before any content is
 * read, so a malformed or hostile archive fails as a typed validation error.
 */
import type {
  EnterpriseExpertAdvancedConfig,
  EnterpriseExpertEditorConfig,
  EnterpriseExpertExecutionRoute,
} from './enterpriseAdminExpertsService.ts';

/** Archive entry count accepted from one local expert package. */
export const EXPERT_PACKAGE_MAX_FILES = 2_000;
/** Total inflated bytes accepted from one local expert package. */
export const EXPERT_PACKAGE_MAX_UNCOMPRESSED_BYTES = 64 * 1024 * 1024;
/** Single inflated file size accepted from one local expert package. */
export const EXPERT_PACKAGE_MAX_FILE_BYTES = 8 * 1024 * 1024;
/** Instruction text budget mapped into the editor prompt. */
export const EXPERT_PACKAGE_MAX_INSTRUCTIONS_CHARS = 200_000;

const EOCD_SIGNATURE = 0x06054b50;
const CENTRAL_SIGNATURE = 0x02014b50;
const LOCAL_SIGNATURE = 0x04034b50;
const VERSION_PATTERN = /^(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?(?:\+[0-9A-Za-z.-]+)?$/u;
const BARE_DIVISION_PATTERN = /^[a-z][a-z0-9-]{0,63}$/u;
const INSTRUCTION_FILE_CANDIDATES = [
  'INSTRUCTIONS.md',
  'instructions.md',
  'SYSTEM_PROMPT.md',
  'system-prompt.md',
  'system_prompt.md',
  'PROMPT.md',
  'prompt.md',
  'AGENTS.md',
  'agent.md',
  'PERSONA.md',
  'persona.md',
] as const;

export interface EnterpriseExpertPackageAttributes {
  readonly name?: string;
  readonly description?: string;
  readonly emoji?: string;
  readonly avatar?: string;
  readonly divisionCode?: string;
  readonly model?: string;
  readonly systemPrompt?: string;
  readonly temperature?: number;
  readonly memoryEnabled?: boolean;
  readonly memorySpaceId?: string;
  readonly knowledgeBaseIds?: readonly string[];
  readonly knowledgeTopK?: number | null;
  readonly knowledgeMinScore?: number | null;
  readonly toolIds?: readonly string[];
  readonly skillIds?: readonly string[];
  readonly mcpServerKeys?: readonly string[];
  readonly voiceIds?: readonly string[];
  readonly welcomeMessage?: string;
  readonly suggestedPrompts?: readonly string[];
  readonly debugMode?: boolean;
  readonly jsonMode?: boolean;
  readonly executionRoute?: EnterpriseExpertExecutionRoute;
  readonly allowedRoleCodes?: readonly string[];
  readonly advanced?: Partial<EnterpriseExpertAdvancedConfig>;
}

/** Parsed projection of one uploaded local expert package. */
export interface EnterpriseExpertPackageParseResult {
  readonly format: 'sdkwork.expert-package.v1';
  readonly version: string;
  /** Resolved path of the entrypoint inside the archive. */
  readonly entrypoint: string;
  readonly entrypointFound: boolean;
  readonly instructionsFile: string | null;
  readonly attributes: EnterpriseExpertPackageAttributes;
  /** Regular file paths carried by the archive (bounded, informational). */
  readonly fileNames: readonly string[];
  readonly warnings: readonly string[];
}

export class EnterpriseExpertPackageValidationError extends Error {
  readonly code = 'ENTERPRISE_EXPERT_PACKAGE_VALIDATION_ERROR' as const;

  constructor(message: string) {
    super(message);
    this.name = 'EnterpriseExpertPackageValidationError';
  }
}

function packageError(message: string): EnterpriseExpertPackageValidationError {
  return new EnterpriseExpertPackageValidationError(message);
}

function isObject(value: unknown): value is Readonly<Record<string, unknown>> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function text(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

function firstText(...values: readonly unknown[]): string {
  for (const value of values) {
    const resolved = text(value);
    if (resolved.length > 0) return resolved;
  }
  return '';
}

function firstStringOrNumber(...values: readonly unknown[]): string {
  for (const value of values) {
    if (typeof value === 'string' && value.trim().length > 0) return value.trim();
    if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  }
  return '';
}

function numberValue(value: unknown): number | undefined {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && value.trim().length > 0) {
    const parsed = Number(value.trim());
    if (Number.isFinite(parsed)) return parsed;
  }
  return undefined;
}

function booleanValue(value: unknown): boolean | undefined {
  return typeof value === 'boolean' ? value : undefined;
}

function stringArray(value: unknown): readonly string[] | undefined {
  if (value === undefined || value === null) return undefined;
  const raw = Array.isArray(value) ? value : [value];
  const result: string[] = [];
  const seen = new Set<string>();
  for (const entry of raw) {
    const candidate = typeof entry === 'string'
      ? entry.trim()
      : isObject(entry) ? firstText(entry.id, entry.key, entry.slug, entry.name) : '';
    if (candidate.length === 0) continue;
    const key = candidate.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(candidate);
  }
  return result;
}

/** True when the value is a semantic package version accepted by the contract. */
export function isValidEnterpriseExpertPackageVersion(value: string): boolean {
  return VERSION_PATTERN.test(value.trim());
}

/** Compare two semantic package versions; non-semver inputs fall back to locale order. */
export function compareEnterpriseExpertPackageVersions(left: string, right: string): number {
  const leftMatch = VERSION_PATTERN.exec(left.trim());
  const rightMatch = VERSION_PATTERN.exec(right.trim());
  if (leftMatch === null || rightMatch === null) return left.localeCompare(right);
  for (let index = 1; index <= 3; index += 1) {
    const delta = Number(leftMatch[index]) - Number(rightMatch[index]);
    if (delta !== 0) return delta;
  }
  const leftPre = leftMatch[4] ?? '';
  const rightPre = rightMatch[4] ?? '';
  if (leftPre === rightPre) return 0;
  if (leftPre === '') return 1;
  if (rightPre === '') return -1;
  return leftPre.localeCompare(rightPre);
}

interface ZipEntry {
  readonly path: string;
  readonly method: number;
  readonly flags: number;
  readonly compressedSize: number;
  readonly uncompressedSize: number;
  readonly localHeaderOffset: number;
}

interface ParsedZipIndex {
  readonly bytes: Uint8Array;
  readonly view: DataView;
  readonly entries: ReadonlyMap<string, ZipEntry>;
}

function normalizeEntryPath(raw: string): string {
  const candidate = raw.replaceAll('\\', '/').replace(/^\.\//u, '');
  if (candidate.length === 0 || candidate.startsWith('/') || candidate.includes('\0')) {
    throw packageError('The package contains an invalid archive path.');
  }
  if (/^[A-Za-z]:\//u.test(candidate)) {
    throw packageError('The package contains an absolute archive path.');
  }
  const segments = candidate.split('/');
  if (segments.some((segment) => segment === '..' || segment === '.' || segment === '')) {
    throw packageError(`The package entry path is not normalized: ${raw}.`);
  }
  return candidate;
}

function parseZipIndex(bytes: Uint8Array): ParsedZipIndex {
  if (bytes.byteLength < 22) throw packageError('The uploaded file is not a valid ZIP archive.');
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const minOffset = Math.max(0, bytes.byteLength - 65_557);
  let eocdOffset = -1;
  for (let offset = bytes.byteLength - 22; offset >= minOffset; offset -= 1) {
    if (view.getUint32(offset, true) === EOCD_SIGNATURE) {
      eocdOffset = offset;
      break;
    }
  }
  if (eocdOffset < 0) throw packageError('The uploaded file is not a valid ZIP archive.');
  const diskNumber = view.getUint16(eocdOffset + 4, true);
  const centralDisk = view.getUint16(eocdOffset + 6, true);
  const diskEntries = view.getUint16(eocdOffset + 8, true);
  const totalEntries = view.getUint16(eocdOffset + 10, true);
  if (diskNumber !== 0 || centralDisk !== 0 || diskEntries !== totalEntries) {
    throw packageError('Multi-disk ZIP archives are not supported.');
  }
  if (totalEntries === 0xffff) throw packageError('ZIP64 archives are not supported.');
  const centralSize = view.getUint32(eocdOffset + 12, true);
  const centralOffset = view.getUint32(eocdOffset + 16, true);
  if (totalEntries > EXPERT_PACKAGE_MAX_FILES) {
    throw packageError(`The package contains more than ${EXPERT_PACKAGE_MAX_FILES} files.`);
  }
  if (centralOffset + centralSize > bytes.byteLength) {
    throw packageError('The ZIP central directory extends past the archive.');
  }
  const decoder = new TextDecoder('utf-8', { fatal: false });
  const entries = new Map<string, ZipEntry>();
  let offset = centralOffset;
  let totalUncompressed = 0;
  for (let index = 0; index < totalEntries; index += 1) {
    if (offset + 46 > bytes.byteLength) throw packageError('The ZIP central directory is truncated.');
    if (view.getUint32(offset, true) !== CENTRAL_SIGNATURE) {
      throw packageError('The ZIP central directory is corrupted.');
    }
    const flags = view.getUint16(offset + 8, true);
    const method = view.getUint16(offset + 10, true);
    const compressedSize = view.getUint32(offset + 20, true);
    const uncompressedSize = view.getUint32(offset + 24, true);
    const nameLength = view.getUint16(offset + 28, true);
    const extraLength = view.getUint16(offset + 30, true);
    const commentLength = view.getUint16(offset + 32, true);
    const localHeaderOffset = view.getUint32(offset + 42, true);
    const nameStart = offset + 46;
    const nameEnd = nameStart + nameLength;
    if (nameEnd + extraLength + commentLength > bytes.byteLength) {
      throw packageError('The ZIP central directory entry is truncated.');
    }
    if ((flags & 0x0001) !== 0) throw packageError('Encrypted ZIP entries are not supported.');
    const rawName = decoder.decode(bytes.subarray(nameStart, nameEnd));
    offset = nameEnd + extraLength + commentLength;
    if (rawName.endsWith('/')) continue;
    const path = normalizeEntryPath(rawName);
    if (method !== 0 && method !== 8) {
      throw packageError(`Unsupported ZIP compression method ${method} for ${path}.`);
    }
    if (compressedSize === 0xffffffff || uncompressedSize === 0xffffffff || localHeaderOffset === 0xffffffff) {
      throw packageError('ZIP64 entries are not supported.');
    }
    if (uncompressedSize > EXPERT_PACKAGE_MAX_FILE_BYTES) {
      throw packageError(`The package entry ${path} exceeds the single-file size limit.`);
    }
    totalUncompressed += uncompressedSize;
    if (totalUncompressed > EXPERT_PACKAGE_MAX_UNCOMPRESSED_BYTES) {
      throw packageError('The package exceeds the uncompressed size limit.');
    }
    if (entries.has(path)) throw packageError(`The package contains a duplicate entry: ${path}.`);
    entries.set(path, { path, method, flags, compressedSize, uncompressedSize, localHeaderOffset });
  }
  return { bytes, view, entries };
}

async function inflateRawCompressed(bytes: Uint8Array): Promise<Uint8Array> {
  const buffer = new ArrayBuffer(bytes.byteLength);
  new Uint8Array(buffer).set(bytes);
  const stream = new Blob([buffer]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
  const inflated = await new Response(stream).arrayBuffer();
  return new Uint8Array(inflated);
}

async function readZipEntry(index: ParsedZipIndex, entry: ZipEntry): Promise<Uint8Array> {
  const { view, bytes } = index;
  const offset = entry.localHeaderOffset;
  if (offset + 30 > bytes.byteLength) throw packageError(`The ZIP entry ${entry.path} is truncated.`);
  if (view.getUint32(offset, true) !== LOCAL_SIGNATURE) {
    throw packageError(`The ZIP local header for ${entry.path} is corrupted.`);
  }
  const nameLength = view.getUint16(offset + 26, true);
  const extraLength = view.getUint16(offset + 28, true);
  const dataStart = offset + 30 + nameLength + extraLength;
  const dataEnd = dataStart + entry.compressedSize;
  if (dataEnd > bytes.byteLength) throw packageError(`The ZIP entry ${entry.path} extends past the archive.`);
  const compressed = bytes.subarray(dataStart, dataEnd);
  let output: Uint8Array;
  if (entry.method === 0) {
    output = compressed;
  } else {
    try {
      output = await inflateRawCompressed(compressed);
    } catch {
      throw packageError(`The ZIP entry ${entry.path} could not be inflated.`);
    }
  }
  if (output.byteLength > EXPERT_PACKAGE_MAX_FILE_BYTES) {
    throw packageError(`The ZIP entry ${entry.path} expands past the single-file size limit.`);
  }
  return output;
}

function decodeUtf8(bytes: Uint8Array): string {
  return new TextDecoder('utf-8', { fatal: false }).decode(bytes);
}

function normalizeEntrypoint(entrypoint: string): string {
  const trimmed = entrypoint.trim().replaceAll('\\', '/').replace(/^\/+|\/+$/gu, '');
  if (trimmed.length === 0) return 'manifest.json';
  return normalizeEntryPath(trimmed);
}

function findArchivePath(paths: readonly string[], wanted: string): string | undefined {
  if (paths.includes(wanted)) return wanted;
  const suffix = `/${wanted}`;
  const matches = paths.filter((path) => path.endsWith(suffix));
  if (matches.length === 1) return matches[0];
  return undefined;
}

function findSiblingPath(
  entrypointPath: string,
  paths: readonly string[],
  candidate: string,
): string | undefined {
  const slash = entrypointPath.lastIndexOf('/');
  const directory = slash >= 0 ? entrypointPath.slice(0, slash + 1) : '';
  const relative = `${directory}${candidate}`;
  if (paths.includes(relative)) return relative;
  const rootCandidate = findArchivePath(paths, candidate);
  if (rootCandidate !== undefined) return rootCandidate;
  const suffix = `/${candidate}`;
  const matches = paths.filter((path) => path.endsWith(suffix) && (
    directory.length === 0 || path.startsWith(directory) || path.split('/').length <= directory.split('/').length + 1
  ));
  return matches.length === 1 ? matches[0] : undefined;
}

function parseExecutionRoute(value: unknown): EnterpriseExpertExecutionRoute | undefined {
  return value === 'in_process' || value === 'cloud' || value === 'host' ? value : undefined;
}

function bareDivision(value: string): string {
  const trimmed = value.trim().toLowerCase();
  const bare = trimmed.startsWith('expert-') ? trimmed.slice('expert-'.length) : trimmed;
  return BARE_DIVISION_PATTERN.test(bare) ? bare : '';
}

function readAdvanced(raw: Record<string, unknown>, memory: Record<string, unknown>): Partial<EnterpriseExpertAdvancedConfig> {
  const advancedSource = isObject(raw.advanced)
    ? raw.advanced
    : isObject(raw.enterprise_admin) ? raw.enterprise_admin : {};
  const source = { ...raw, ...memory, ...advancedSource };
  const advanced: Record<string, boolean | number> = {};
  const webSearch = booleanValue(source.webSearch ?? source.web_search);
  if (webSearch !== undefined) advanced.webSearch = webSearch;
  const vectorMemory = booleanValue(source.vectorMemory ?? source.vector_memory);
  if (vectorMemory !== undefined) advanced.vectorMemory = vectorMemory;
  const longTermMemory = booleanValue(source.longTermMemory ?? source.long_term_memory);
  if (longTermMemory !== undefined) advanced.longTermMemory = longTermMemory;
  const showSuggestedPrompts = booleanValue(source.showSuggestedPrompts ?? source.show_suggested_prompts);
  if (showSuggestedPrompts !== undefined) advanced.showSuggestedPrompts = showSuggestedPrompts;
  const maxTokens = numberValue(source.maxTokens ?? source.max_tokens);
  if (maxTokens !== undefined) advanced.maxTokens = maxTokens;
  return advanced as Partial<EnterpriseExpertAdvancedConfig>;
}

function mapPackageAttributes(
  manifest: Record<string, unknown>,
  instructions: string | undefined,
): EnterpriseExpertPackageAttributes {
  const nested = isObject(manifest.agent)
    ? manifest.agent
    : isObject(manifest.expert) ? manifest.expert : {};
  const raw: Record<string, unknown> = { ...manifest, ...nested };
  const memory = isObject(raw.memory) ? raw.memory : {};
  const knowledge = isObject(raw.knowledge) ? raw.knowledge : {};
  const attributes: Record<string, unknown> = {};

  const name = firstText(raw.name, raw.display_name, raw.displayName);
  if (name.length > 0) attributes.name = name;
  const description = firstText(raw.description, raw.summary);
  if (description.length > 0) attributes.description = description;
  const emoji = firstText(raw.emoji, raw.icon);
  if (emoji.length > 0) attributes.emoji = emoji;
  const avatar = firstText(raw.avatar, raw.avatarUrl, raw.avatar_url);
  if (avatar.length > 0) attributes.avatar = avatar;
  const division = bareDivision(firstText(raw.divisionCode, raw.division_code, raw.division, raw.categoryCode, raw.category_code));
  if (division.length > 0) attributes.divisionCode = division;

  const modelValue = firstStringOrNumber(
    raw.model,
    raw.modelId,
    raw.model_id,
    isObject(raw.model) ? raw.model.id : undefined,
  );
  if (modelValue.length > 0) attributes.model = modelValue;

  const systemPrompt = firstText(
    raw.systemPrompt,
    raw.system_prompt,
    raw.prompt,
    raw.persona,
    raw.instructions,
    instructions,
  );
  if (systemPrompt.length > 0) {
    attributes.systemPrompt = systemPrompt.slice(0, EXPERT_PACKAGE_MAX_INSTRUCTIONS_CHARS);
  }
  const temperature = numberValue(raw.temperature);
  if (temperature !== undefined) attributes.temperature = temperature;

  const memoryEnabled = booleanValue(raw.memoryEnabled ?? raw.memory_enabled ?? raw.longTermMemory ?? memory.enabled);
  if (memoryEnabled !== undefined) attributes.memoryEnabled = memoryEnabled;
  const memorySpaceId = firstText(raw.memorySpaceId, raw.memory_space_id, raw.memorySpace, memory.spaceId, memory.space_id, memory.id);
  if (memorySpaceId.length > 0) attributes.memorySpaceId = memorySpaceId;

  const knowledgeIds = stringArray(
    raw.knowledgeBaseIds ?? raw.knowledge_base_ids ?? raw.knowledgeBases ?? raw.knowledge_bases
      ?? knowledge.baseIds ?? knowledge.base_ids ?? knowledge.ids ?? knowledge.bases,
  );
  if (knowledgeIds !== undefined) attributes.knowledgeBaseIds = knowledgeIds;
  const topK = numberValue(raw.knowledgeTopK ?? raw.knowledge_top_k ?? knowledge.topK ?? knowledge.top_k);
  if (topK !== undefined) attributes.knowledgeTopK = Math.round(topK);
  const minScore = numberValue(raw.knowledgeMinScore ?? raw.knowledge_min_score ?? knowledge.minScore ?? knowledge.min_score);
  if (minScore !== undefined) attributes.knowledgeMinScore = minScore;

  const toolIds = stringArray(raw.toolIds ?? raw.tool_ids ?? raw.tools);
  if (toolIds !== undefined) attributes.toolIds = toolIds;
  const skillIds = stringArray(raw.skillIds ?? raw.skill_ids ?? raw.skills);
  if (skillIds !== undefined) attributes.skillIds = skillIds;
  const mcpServerKeys = stringArray(
    raw.mcpServerKeys ?? raw.mcp_server_keys ?? raw.mcpServers ?? raw.mcp_servers ?? raw.mcp,
  );
  if (mcpServerKeys !== undefined) attributes.mcpServerKeys = mcpServerKeys;
  const voiceIds = stringArray(raw.voiceIds ?? raw.voice_ids ?? raw.voices ?? raw.voice);
  if (voiceIds !== undefined) attributes.voiceIds = voiceIds;

  const welcomeMessage = firstText(raw.welcomeMessage, raw.welcome_message, raw.greeting);
  if (welcomeMessage.length > 0) attributes.welcomeMessage = welcomeMessage;
  const suggestedPrompts = stringArray(
    raw.suggestedPrompts ?? raw.suggested_prompts ?? raw.starterPrompts ?? raw.starter_prompts ?? raw.starters,
  );
  if (suggestedPrompts !== undefined) attributes.suggestedPrompts = suggestedPrompts;
  const debugMode = booleanValue(raw.debugMode ?? raw.debug_mode);
  if (debugMode !== undefined) attributes.debugMode = debugMode;
  const jsonMode = booleanValue(raw.jsonMode ?? raw.json_mode);
  if (jsonMode !== undefined) attributes.jsonMode = jsonMode;
  const executionRoute = parseExecutionRoute(raw.executionRoute ?? raw.execution_route);
  if (executionRoute !== undefined) attributes.executionRoute = executionRoute;
  const allowedRoleCodes = stringArray(raw.allowedRoleCodes ?? raw.allowed_role_codes);
  if (allowedRoleCodes !== undefined) attributes.allowedRoleCodes = allowedRoleCodes;

  const advanced = readAdvanced(raw, memory);
  if (Object.keys(advanced).length > 0) attributes.advanced = advanced;
  return attributes as EnterpriseExpertPackageAttributes;
}

/**
 * Parse one local expert ZIP archive and project its manifest and instructions
 * onto the expert editor attributes.
 *
 * @param file - uploaded ZIP blob.
 * @param entrypoint - distribution entrypoint (for example `openclaw/manifest.json`).
 */
export async function parseEnterpriseExpertPackage(
  file: Blob,
  entrypoint: string,
): Promise<EnterpriseExpertPackageParseResult> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const index = parseZipIndex(bytes);
  const paths = [...index.entries.keys()];
  const wantedEntrypoint = normalizeEntrypoint(entrypoint);
  const resolvedEntrypoint = findArchivePath(paths, wantedEntrypoint);
  const warnings: string[] = [];

  let manifest: Record<string, unknown> = {};
  let instructions: string | undefined;
  let instructionsFile: string | null = null;

  if (resolvedEntrypoint !== undefined) {
    const entry = index.entries.get(resolvedEntrypoint);
    if (entry === undefined) throw packageError(`The package entrypoint is missing: ${wantedEntrypoint}.`);
    const decoded = decodeUtf8(await readZipEntry(index, entry));
    if (/\.json$/iu.test(resolvedEntrypoint)) {
      try {
        const parsed: unknown = JSON.parse(decoded);
        if (isObject(parsed)) manifest = parsed;
        else warnings.push('The package manifest is not a JSON object; only instructions were read.');
      } catch {
        warnings.push('The package manifest is not valid JSON; only instructions were read.');
      }
    } else if (decoded.trim().length > 0) {
      instructions = decoded.trim();
      instructionsFile = resolvedEntrypoint;
      warnings.push('The package entrypoint is not a JSON manifest; it was read as instructions.');
    }
  } else {
    warnings.push(`The package does not contain the declared entrypoint ${wantedEntrypoint}.`);
    const rootManifest = findArchivePath(paths, 'manifest.json') ?? findArchivePath(paths, 'expert.json');
    if (rootManifest !== undefined) {
      const entry = index.entries.get(rootManifest);
      if (entry !== undefined) {
        try {
          const parsed: unknown = JSON.parse(decodeUtf8(await readZipEntry(index, entry)));
          if (isObject(parsed)) manifest = parsed;
        } catch {
          warnings.push('The package root manifest is not valid JSON.');
        }
      }
    }
  }

  const declaredInstructionsFile = firstText(
    manifest.instructionsFile,
    manifest.instructions_file,
    manifest.promptFile,
    manifest.prompt_file,
  );
  if (instructions === undefined && declaredInstructionsFile.length > 0) {
    const candidate = findSiblingPath(resolvedEntrypoint ?? wantedEntrypoint, paths, declaredInstructionsFile);
    if (candidate !== undefined) {
      const entry = index.entries.get(candidate);
      if (entry !== undefined) {
        instructions = decodeUtf8(await readZipEntry(index, entry)).trim();
        if (instructions.length > 0) instructionsFile = candidate;
      }
    }
  }
  if (instructions === undefined) {
    for (const candidate of INSTRUCTION_FILE_CANDIDATES) {
      const found = findSiblingPath(resolvedEntrypoint ?? wantedEntrypoint, paths, candidate);
      if (found === undefined) continue;
      const entry = index.entries.get(found);
      if (entry === undefined) continue;
      const content = decodeUtf8(await readZipEntry(index, entry)).trim();
      if (content.length > 0) {
        instructions = content;
        instructionsFile = found;
        break;
      }
    }
  }

  const manifestVersion = firstText(
    manifest.version,
    manifest.packageVersion,
    manifest.package_version,
    isObject(manifest.agent) ? manifest.agent.version : undefined,
    isObject(manifest.expert) ? manifest.expert.version : undefined,
  );
  let version = manifestVersion.length > 0 && isValidEnterpriseExpertPackageVersion(manifestVersion)
    ? manifestVersion
    : '';
  if (version.length === 0) {
    if (manifestVersion.length > 0) {
      warnings.push(`The package version "${manifestVersion}" is not semantic; version 1.0.0 is recorded.`);
    }
    version = '1.0.0';
  }

  return {
    format: 'sdkwork.expert-package.v1',
    version,
    entrypoint: resolvedEntrypoint ?? wantedEntrypoint,
    entrypointFound: resolvedEntrypoint !== undefined,
    instructionsFile,
    attributes: mapPackageAttributes(manifest, instructions),
    fileNames: paths,
    warnings,
  };
}

function clampNumber(value: number, min: number, max: number, fallback: number): number {
  return Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : fallback;
}

/**
 * Auto-fill the expert editor config with the parsed package attributes.
 * Attributes the package does not declare keep the value already in the draft.
 */
export function mergeEnterpriseExpertPackageIntoConfig(
  base: EnterpriseExpertEditorConfig,
  parsed: EnterpriseExpertPackageParseResult,
): EnterpriseExpertEditorConfig {
  const attributes = parsed.attributes;
  const advanced: EnterpriseExpertAdvancedConfig = {
    webSearch: attributes.advanced?.webSearch ?? base.advanced.webSearch,
    vectorMemory: attributes.advanced?.vectorMemory ?? base.advanced.vectorMemory,
    longTermMemory: attributes.advanced?.longTermMemory ?? base.advanced.longTermMemory,
    showSuggestedPrompts: attributes.advanced?.showSuggestedPrompts ?? base.advanced.showSuggestedPrompts,
    maxTokens: attributes.advanced?.maxTokens === undefined
      ? base.advanced.maxTokens
      : Math.round(clampNumber(attributes.advanced.maxTokens, 256, 32_768, base.advanced.maxTokens)),
  };
  const knowledgeTopK = attributes.knowledgeTopK === undefined
    ? base.knowledgeTopK
    : attributes.knowledgeTopK === null
      ? null
      : Math.round(clampNumber(attributes.knowledgeTopK, 1, 32, base.knowledgeTopK ?? 5));
  const knowledgeMinScore = attributes.knowledgeMinScore === undefined
    ? base.knowledgeMinScore
    : attributes.knowledgeMinScore === null
      ? null
      : clampNumber(attributes.knowledgeMinScore, 0, 1, base.knowledgeMinScore ?? 0);
  return {
    ...base,
    name: attributes.name !== undefined && attributes.name.length > 0 ? attributes.name : base.name,
    description: attributes.description !== undefined ? attributes.description : base.description,
    avatar: attributes.avatar !== undefined && attributes.avatar.length > 0 ? attributes.avatar : base.avatar,
    divisionCode: attributes.divisionCode !== undefined && attributes.divisionCode.length > 0
      ? attributes.divisionCode
      : base.divisionCode,
    model: attributes.model !== undefined && attributes.model.length > 0 ? attributes.model : base.model,
    systemPrompt: attributes.systemPrompt !== undefined && attributes.systemPrompt.length > 0
      ? attributes.systemPrompt
      : base.systemPrompt,
    temperature: attributes.temperature === undefined
      ? base.temperature
      : clampNumber(attributes.temperature, 0, 2, base.temperature),
    memoryEnabled: attributes.memoryEnabled ?? base.memoryEnabled,
    memorySpaceId: attributes.memorySpaceId !== undefined ? attributes.memorySpaceId : base.memorySpaceId,
    knowledgeBaseIds: attributes.knowledgeBaseIds !== undefined
      ? [...attributes.knowledgeBaseIds]
      : base.knowledgeBaseIds,
    knowledgeTopK,
    knowledgeMinScore,
    toolIds: attributes.toolIds !== undefined ? [...attributes.toolIds] : base.toolIds,
    skillIds: attributes.skillIds !== undefined ? [...attributes.skillIds] : base.skillIds,
    mcpServerKeys: attributes.mcpServerKeys !== undefined ? [...attributes.mcpServerKeys] : base.mcpServerKeys,
    voiceIds: attributes.voiceIds !== undefined ? [...attributes.voiceIds] : base.voiceIds,
    welcomeMessage: attributes.welcomeMessage !== undefined ? attributes.welcomeMessage : base.welcomeMessage,
    suggestedPrompts: attributes.suggestedPrompts !== undefined
      ? [...attributes.suggestedPrompts]
      : base.suggestedPrompts,
    debugMode: attributes.debugMode ?? base.debugMode,
    jsonMode: attributes.jsonMode ?? base.jsonMode,
    executionRoute: attributes.executionRoute ?? base.executionRoute,
    allowedRoleCodes: attributes.allowedRoleCodes !== undefined
      ? [...attributes.allowedRoleCodes]
      : base.allowedRoleCodes,
    advanced,
  };
}
