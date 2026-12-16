/**
 * Unified role-visibility model for enterprise catalog resources (skills,
 * experts, plugins, connectors, agents). Every owning module publishes the
 * same wire contract: a per-resource `allowedRoleCodes` grant list where an
 * empty list means "visible to every role" and a non-empty list restricts
 * visibility to members holding one of those roles — enforced server-side
 * only while the catalog's tenant-level role-restriction policy is enabled.
 *
 * This module is the framework-neutral half of that contract: mode
 * derivation, command normalization, validation, and the injected role
 * directory port the editor surfaces consume. It never fetches data itself
 * and never fabricates a role list; the composition root adapts the IAM
 * roles service into {@link RoleOptionsPort}.
 */

/** Maximum role grants one resource may carry (mirrors every owning module). */
export const MAX_ROLE_VISIBILITY_CODES = 64;

/** Display scope of one catalog resource. */
export type RoleVisibilityMode = 'all' | 'restricted';

/** One selectable IAM role in a visibility picker. */
export interface RoleVisibilityOption {
  readonly code: string;
  /** Canonical (default-locale) display name from the IAM directory. */
  readonly label: string;
  /**
   * Per-locale display names from the IAM role's localized `labels`
   * (`en-US` / `zh-CN`); absent for roles the directory only names
   * canonically and for stored codes it no longer returns.
   */
  readonly labels?: Readonly<Record<string, string>>;
}

/**
 * Injected role directory for visibility pickers. The composition root
 * adapts the IAM `roles.list` projection (code + display name) onto this
 * port; pages treat a missing or failing port as "manual code entry".
 */
export interface RoleOptionsPort {
  listRoleOptions(signal?: AbortSignal): Promise<readonly RoleVisibilityOption[]>;
}

/** Trims, drops empties, and de-duplicates case-insensitively (first casing wins). */
export function normalizeRoleVisibilityCodes(
  codes: readonly string[] | undefined,
): readonly string[] {
  if (codes === undefined) return [];
  const seen = new Set<string>();
  const normalized: string[] = [];
  for (const entry of codes) {
    const trimmed = entry.trim();
    if (trimmed.length === 0) continue;
    const key = trimmed.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    normalized.push(trimmed);
  }
  return normalized;
}

/** Parses comma/semicolon/newline separated role codes from a text fallback input. */
export function parseRoleVisibilityCodesInput(text: string): readonly string[] {
  return normalizeRoleVisibilityCodes(text.split(/[,;\n]/u));
}

/** The mode a stored grant list represents: empty means every role can see it. */
export function roleVisibilityModeForCodes(
  codes: readonly string[] | undefined,
): RoleVisibilityMode {
  return normalizeRoleVisibilityCodes(codes).length === 0 ? 'all' : 'restricted';
}

/**
 * Wire value for one mode: `all` always sends the explicit empty grant list
 * (which clears any previous restriction on update), `restricted` sends the
 * normalized selection.
 */
export function roleVisibilityCodesForMode(
  mode: RoleVisibilityMode,
  codes: readonly string[] | undefined,
): readonly string[] {
  return mode === 'all' ? [] : normalizeRoleVisibilityCodes(codes);
}

export type RoleVisibilityValidationError = 'SELECTION_REQUIRED' | 'TOO_MANY_CODES';

/**
 * Client-side guard mirroring the owning modules: restricted mode needs at
 * least one role, and no mode may carry more than the grant cap. Pattern
 * validation of individual codes stays in each feature service.
 */
export function validateRoleVisibilitySelection(
  mode: RoleVisibilityMode,
  codes: readonly string[] | undefined,
): RoleVisibilityValidationError | null {
  const normalized = normalizeRoleVisibilityCodes(codes);
  if (mode === 'restricted' && normalized.length === 0) return 'SELECTION_REQUIRED';
  if (normalized.length > MAX_ROLE_VISIBILITY_CODES) return 'TOO_MANY_CODES';
  return null;
}

/**
 * Options for a picker: the directory options plus any stored codes the
 * directory no longer returns (kept visible and checked so an operator can
 * see — and explicitly remove — a legacy grant instead of losing it silently).
 */
export function mergeRoleVisibilityOptions(
  options: readonly RoleVisibilityOption[],
  selectedCodes: readonly string[] | undefined,
): readonly RoleVisibilityOption[] {
  const known = new Set(options.map((option) => option.code.toLowerCase()));
  const extras = normalizeRoleVisibilityCodes(selectedCodes)
    .filter((code) => !known.has(code.toLowerCase()))
    .map((code) => ({ code, label: code }));
  return [...options, ...extras];
}

/**
 * Display name for one option in `locale`: the option's localized label
 * for that locale (or its short `zh`/`en` key), then the `en-US`/`zh-CN`
 * authored labels, then the canonical `label`, then the code. This
 * mirrors the IAM roles service resolution (`localizedRoleName`) so a
 * catalog picker and the roles page name the same role identically in
 * either console locale.
 */
export function roleVisibilityOptionLabel(option: RoleVisibilityOption, locale: string): string {
  const pick = (key: string): string => option.labels?.[key]?.trim() ?? '';
  const short = locale.toLowerCase().startsWith('zh') ? 'zh' : 'en';
  const localized = pick(locale) || pick(short) || pick('en-US') || pick('zh-CN');
  if (localized.length > 0) return localized;
  const canonical = option.label.trim();
  return canonical.length > 0 ? canonical : option.code;
}

function normalizeRoleSearchText(value: string): string {
  return value.toLowerCase().replace(/[_-]+/gu, ' ').replace(/\s+/gu, ' ').trim();
}

/**
 * Narrows picker options by a free-text query matched case-insensitively
 * against each option's code, canonical label, and every localized
 * label — so a Chinese name finds its role in an English console and
 * vice versa. `_`/`-` and spaces are interchangeable separators, so
 * "org admin" finds `org_admin`. An empty query keeps every option.
 * Filtering is display-only: selected codes outside the filtered view
 * stay selected.
 */
export function filterRoleVisibilityOptions(
  options: readonly RoleVisibilityOption[],
  query: string | undefined,
): readonly RoleVisibilityOption[] {
  const needle = normalizeRoleSearchText(query ?? '');
  if (needle.length === 0) return options;
  return options.filter((option) => {
    const names = [option.label, option.code, ...Object.values(option.labels ?? {})];
    return names.some((name) => normalizeRoleSearchText(name).includes(needle));
  });
}
