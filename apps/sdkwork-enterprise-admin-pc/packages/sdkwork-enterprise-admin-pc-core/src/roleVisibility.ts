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
  readonly label: string;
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
