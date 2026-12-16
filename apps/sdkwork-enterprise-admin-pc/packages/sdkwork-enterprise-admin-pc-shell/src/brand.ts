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
   * Build-time OEM logo URL, retained on the identity contract for
   * composition roots. The shell header's primary mark is the organization
   * tile, so the logo is not rendered there; the brand name still renders
   * as the organization block's subtitle.
   */
  readonly logoUrl?: string;
}

/**
 * Generic product name used only when no OEM binding brand was injected.
 * The selected binding's brand (`brand.displayName`) always arrives through
 * the composition root; a fallback must never name one specific OEM brand
 * (`OEM_BRANDING_SPEC.md` section 6).
 */
export const DEFAULT_CONSOLE_BRAND: ConsoleBrandIdentity = { brandName: 'Enterprise Admin' };

export function resolveConsoleBrandName(
  brand: ConsoleBrandIdentity | undefined,
  locale: ConsoleLocale,
): string {
  return brand?.brandNames?.[locale]?.trim()
    || brand?.brandName?.trim()
    || DEFAULT_CONSOLE_BRAND.brandName;
}
