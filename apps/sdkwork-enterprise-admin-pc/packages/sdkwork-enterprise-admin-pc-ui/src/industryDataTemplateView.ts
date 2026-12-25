/**
 * View contracts shared by the enterprise-admin pages that initialize
 * industry-specific data templates from backend-maintained catalogs.
 *
 * The owning modules return these shapes from their generated SDK template
 * operations; pages project the SDK result into these interfaces without
 * reinterpreting business fields.
 */

import type { IndustryCategoryTemplateIndustry } from './industryCategoryTemplateView.ts';

export interface IndustryDataTemplateItem {
  readonly itemCode: string;
  readonly categoryCode: string;
  readonly name: string;
  readonly nameEn: string;
  readonly description: string;
  readonly descriptionEn: string;
  readonly tags: readonly string[];
  readonly sortOrder: number;
}

export interface IndustryDataTemplate {
  readonly templateCode: string;
  readonly industryCode: string;
  readonly industryName: string;
  readonly industryNameEn: string;
  readonly name: string;
  readonly nameEn: string;
  readonly description: string;
  readonly descriptionEn: string;
  readonly version: string;
  readonly sortOrder: number;
  readonly quickStart: boolean;
  readonly requiredCategoryCodes: readonly string[];
  readonly itemCount: number;
  readonly items: readonly IndustryDataTemplateItem[];
}

export type IndustryDataTemplateIndustry = IndustryCategoryTemplateIndustry;

export interface IndustryDataTemplateCatalog {
  readonly catalogVersion: string;
  readonly updatedAt: string;
  readonly industries: readonly IndustryDataTemplateIndustry[];
  readonly templates: readonly IndustryDataTemplate[];
}

export interface IndustryDataTemplateApplyResult {
  readonly templateCode: string;
  readonly templateVersion: string;
  readonly industryCode: string;
  readonly createdCount: number;
  readonly reusedCount: number;
  readonly totalCount: number;
}

/**
 * Returns the prerequisite category codes of a data template that are not
 * present in the configured category scope, preserving template order.
 */
export function missingDataTemplateCategories(
  template: Pick<IndustryDataTemplate, 'requiredCategoryCodes'>,
  configuredCategoryCodes: readonly string[],
): readonly string[] {
  const configured = new Set(configuredCategoryCodes);
  return template.requiredCategoryCodes.filter((code) => !configured.has(code));
}

/** Stable preview order for the items carried by a data template. */
export function dataTemplateItems(
  items: readonly IndustryDataTemplateItem[],
): readonly IndustryDataTemplateItem[] {
  return items.slice().sort((left, right) => {
    const byOrder = left.sortOrder - right.sortOrder;
    return byOrder !== 0 ? byOrder : left.itemCode.localeCompare(right.itemCode);
  });
}

/** Keeps the shared apply result safe when a generated SDK returns extra fields. */
export function dataTemplateApplyResultSummary(
  result: IndustryDataTemplateApplyResult,
): IndustryDataTemplateApplyResult {
  return {
    templateCode: result.templateCode,
    templateVersion: result.templateVersion,
    industryCode: result.industryCode,
    createdCount: result.createdCount,
    reusedCount: result.reusedCount,
    totalCount: result.totalCount,
  };
}
