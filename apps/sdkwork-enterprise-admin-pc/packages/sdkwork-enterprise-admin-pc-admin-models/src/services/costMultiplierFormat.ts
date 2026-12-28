/** Cost multiplier precision shown and submitted by the console: 4 decimal places. */
export const COST_MULTIPLIER_DECIMAL_PLACES = 4;

/**
 * Formats a cost multiplier for display/input with exactly four decimal places
 * (rounded). `1.000000000000` becomes `1.0000`, `1.234567` becomes `1.2346`.
 */
export function formatCostMultiplier(value: string | null | undefined, fallback = '1.0000'): string {
  const raw = value?.trim() ?? '';
  if (raw === '') return fallback;
  const parsed = Number(raw);
  if (!Number.isFinite(parsed)) return raw;
  const fixed = parsed.toFixed(COST_MULTIPLIER_DECIMAL_PLACES);
  return fixed === '-0.0000' ? '0.0000' : fixed;
}

/**
 * Rounds a positive cost multiplier input to four decimal places and trims
 * trailing zeros before submission (`1.2500` -> `1.25`, `1.23456` -> `1.2346`).
 * Returns null when the value is not a positive decimal after rounding.
 */
export function normalizeCostMultiplierInput(value: string): string | null {
  const trimmed = value.trim();
  if (trimmed === '') return null;
  const parsed = Number(trimmed);
  if (!Number.isFinite(parsed) || parsed <= 0) return null;
  const rounded = Number(parsed.toFixed(COST_MULTIPLIER_DECIMAL_PLACES));
  if (!Number.isFinite(rounded) || rounded <= 0) return null;
  const fixed = rounded.toFixed(COST_MULTIPLIER_DECIMAL_PLACES);
  const normalized = fixed.replace(/\.?0+$/u, '');
  return normalized === '' ? '0' : normalized;
}
