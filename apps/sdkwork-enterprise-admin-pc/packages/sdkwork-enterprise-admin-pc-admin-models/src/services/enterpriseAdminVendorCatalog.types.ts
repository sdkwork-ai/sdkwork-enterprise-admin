/**
 * Shape of the generated vendor catalog matrix.
 *
 * Kept in its own module with no imports so the generated data file can import
 * the type without creating a runtime cycle with the accessors.
 */

/** The three LLM API protocol codes the supplier form can declare. */
export type EnterpriseAdminVendorCatalogProtocolCode =
  | 'openai_chat_completions'
  | 'openai_responses'
  | 'anthropic_messages';

/** The supplier form's region selector: the two market halves the catalog publishes. */
export type EnterpriseAdminVendorCatalogRegionCode = 'cn' | 'global';

export interface EnterpriseAdminVendorCatalogRegionEntry {
  /** Official default Base URL per protocol, derived from the catalog's `protocolBaseUrls`. */
  protocols: Partial<Record<EnterpriseAdminVendorCatalogProtocolCode, string>>;
  /**
   * Official default Base URL of the vendor's own native API surface, derived
   * from the catalog's `nativeApiBaseUrl`. Present for vendors that publish no
   * OpenAI/Anthropic-compatible face (the media-only vendors), and used to
   * prefill the supplier's non-LLM default Base URL.
   */
  nativeBaseUrl?: string;
  /** Official website URL the catalog records for this vendor/region. */
  websiteUrl?: string;
  /** Official documentation URL the catalog records for this vendor/region. */
  docsUrl?: string;
}

export interface EnterpriseAdminVendorCatalogEntry {
  /** Entries are omitted for regions the catalog does not publish. */
  regions: Partial<Record<EnterpriseAdminVendorCatalogRegionCode, EnterpriseAdminVendorCatalogRegionEntry>>;
}

/** Keyed by the sdkwork-models catalog vendor code (e.g. `openai`, `deepseek`). */
export type EnterpriseAdminVendorCatalogMatrix = Record<string, EnterpriseAdminVendorCatalogEntry>;
