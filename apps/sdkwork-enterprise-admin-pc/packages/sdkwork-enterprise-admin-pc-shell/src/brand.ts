import type { ConsoleLocale } from '@sdkwork/enterprise-admin-pc-core';

/**
 * White-label brand identity resolved at the app composition root from the
 * materialized OEM env (`VITE_SDKWORK_BRAND_NAME`, `VITE_SDKWORK_BRAND_NAME_<LOCALE>`).
 * The shell receives it as a prop so the branding stays a presentation input and
 * the shell keeps no build-system dependency on `import.meta.env`.
 */
export interface ConsoleBrandIdentity {
  readonly brandName: string;
  readonly brandNames?: Readonly<Record<string, string>>;
  /**
   * Build-time OEM logo URL. Absent when the selected binding ships no logo;
   * the shell then keeps its neutral default mark.
   */
  readonly logoUrl?: string;
}

export const DEFAULT_CONSOLE_BRAND: ConsoleBrandIdentity = { brandName: 'SDKWork' };

export function resolveConsoleBrandName(
  brand: ConsoleBrandIdentity | undefined,
  locale: ConsoleLocale,
): string {
  return brand?.brandNames?.[locale]?.trim()
    || brand?.brandName?.trim()
    || DEFAULT_CONSOLE_BRAND.brandName;
}
