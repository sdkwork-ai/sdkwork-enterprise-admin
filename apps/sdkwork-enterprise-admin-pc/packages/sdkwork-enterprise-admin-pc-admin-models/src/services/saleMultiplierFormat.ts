/**
 * Group sale-multiplier display: at most 4 decimal places (rounded), trailing
 * zeros removed, but keep at least one decimal place — `1.000000000000` and
 * `1.0000` both render as `1.0`, `1.1000` as `1.1`, `1.234567` as `1.2346`.
 * Display only; the stored/submitted decimal string is never rewritten here.
 */
export function formatSaleMultiplier(value: string | null | undefined): string {
  const raw = value?.trim() ?? '';
  if (raw === '') return '1.0';
  const parsed = Number(raw);
  if (!Number.isFinite(parsed)) return raw;
  const fixed = parsed.toFixed(4);
  if (fixed === '-0.0000') return '0.0';
  if (!fixed.includes('.')) return fixed;
  const [integer, fraction = ''] = fixed.split('.');
  const trimmed = fraction.replace(/0+$/u, '');
  return `${integer}.${trimmed === '' ? '0' : trimmed}`;
}
