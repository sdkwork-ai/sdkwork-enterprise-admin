import { findZipEntryByBasename, listZipEntryNames, readZipEntryBytes } from '@sdkwork/enterprise-admin-pc-ui/zipArchive';

export { createStoredZipArchive, listZipEntryNames, readZipEntryBytes } from '@sdkwork/enterprise-admin-pc-ui/zipArchive';
export type { ZipEntryInput } from '@sdkwork/enterprise-admin-pc-ui/zipArchive';

/**
 * Finds the skill entrypoint: `SKILL.md` at the archive root, or inside the
 * single top-level folder a folder/zip pick typically wraps it in.
 */
export function findSkillMarkdownEntry(names: readonly string[]): string | null {
  return findZipEntryByBasename(names, 'SKILL.md');
}

export interface SkillMarkdownFrontmatter {
  readonly name?: string;
  readonly description?: string;
}

/**
 * Parses the leading YAML frontmatter block (`---` fences) of a SKILL.md
 * document, extracting the flat `name`/`description` scalars the Agents
 * skill specification requires. Returns an empty object when no complete
 * frontmatter block is present.
 */
export function parseSkillMarkdownFrontmatter(markdown: string): SkillMarkdownFrontmatter {
  const text = markdown.replace(/^\uFEFF/u, '');
  const lines = text.split(/\r?\n/u);
  if (lines[0]?.trim() !== '---') return {};
  const end = lines.findIndex((line, index) => index > 0 && line.trim() === '---');
  if (end < 0) return {};
  const result: { name?: string; description?: string } = {};
  for (const line of lines.slice(1, end)) {
    const match = /^([A-Za-z][\w-]*)\s*:\s*(.*)$/u.exec(line);
    if (match === null) continue;
    const key = match[1] ?? '';
    const raw = (match[2] ?? '').trim().replace(/^(['"])(.*)\1$/u, '$2');
    if (key === 'name' && raw.length > 0) result.name = raw;
    if (key === 'description' && raw.length > 0) result.description = raw;
  }
  return result;
}

export interface SkillArchiveInspection extends SkillMarkdownFrontmatter {
  /** Entry name of the skill document inside the ZIP (`SKILL.md` or `<folder>/SKILL.md`). */
  readonly skillFilePath: string;
}

/**
 * Locates SKILL.md in a ZIP and reads the frontmatter used to prefill the
 * create form. Returns null when the archive has no discoverable SKILL.md.
 * The entry budget (256 KiB) mirrors the owning module's metadata bound.
 */
export async function inspectSkillArchive(data: ArrayBuffer): Promise<SkillArchiveInspection | null> {
  const names = listZipEntryNames(data);
  const skillFilePath = findSkillMarkdownEntry(names);
  if (skillFilePath === null) return null;
  const bytes = await readZipEntryBytes(data, skillFilePath);
  const frontmatter = parseSkillMarkdownFrontmatter(new TextDecoder().decode(bytes));
  return { skillFilePath, ...frontmatter };
}
