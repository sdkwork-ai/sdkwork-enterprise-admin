/**
 * View contracts shared by the enterprise-admin pages that initialize
 * industry-specific category templates from backend-maintained catalogs.
 *
 * The owning modules return this shape from their generated SDK template
 * operations; pages project the SDK result into these interfaces without
 * reinterpreting business fields.
 */

export interface IndustryCategoryTemplateNode {
  readonly code: string;
  readonly parentCode: string | null;
  readonly name: string;
  readonly nameEn: string;
  readonly description: string | null;
  readonly descriptionEn: string | null;
  readonly sortOrder: number;
  readonly iconRef: string | null;
  readonly tags: readonly string[];
}

export interface IndustryCategoryTemplate {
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
  readonly nodeCount: number;
  readonly maxDepth: number;
  readonly nodes: readonly IndustryCategoryTemplateNode[];
}

export interface IndustryCategoryTemplateIndustry {
  readonly industryCode: string;
  readonly name: string;
  readonly nameEn: string;
  readonly sortOrder: number;
}

export interface IndustryCategoryTemplateCatalog {
  readonly catalogVersion: string;
  readonly updatedAt: string;
  readonly industries: readonly IndustryCategoryTemplateIndustry[];
  readonly templates: readonly IndustryCategoryTemplate[];
}

export interface IndustryCategoryTemplateApplyResult {
  readonly templateCode: string;
  readonly templateVersion: string;
  readonly industryCode: string;
  readonly createdCount: number;
  readonly reusedCount: number;
  readonly totalCount: number;
}

export interface IndustryCategoryTemplateTreeNode {
  readonly node: IndustryCategoryTemplateNode;
  readonly children: readonly IndustryCategoryTemplateNode[];
}

function isEnglishLocale(locale: string): boolean {
  return locale.toLowerCase().startsWith('en');
}

export function categoryTemplateDisplayName(
  value: { readonly name: string; readonly nameEn: string },
  locale: string,
): string {
  const en = value.nameEn.trim();
  return isEnglishLocale(locale) && en.length > 0 ? en : value.name;
}

export function categoryTemplateDisplayDescription(
  value: {
    readonly description: string;
    readonly descriptionEn: string;
  },
  locale: string,
): string {
  const en = value.descriptionEn.trim();
  return isEnglishLocale(locale) && en.length > 0 ? en : value.description;
}

export function categoryTemplateNodeDisplayName(
  node: IndustryCategoryTemplateNode,
  locale: string,
): string {
  const en = node.nameEn.trim();
  return isEnglishLocale(locale) && en.length > 0 ? en : node.name;
}

/** Builds the rendered root → children tree from the flat parent-first list. */
export function categoryTemplateTree(
  nodes: readonly IndustryCategoryTemplateNode[],
): readonly IndustryCategoryTemplateTreeNode[] {
  const childrenByParent = new Map<string, IndustryCategoryTemplateNode[]>();
  for (const node of nodes) {
    if (node.parentCode === null) continue;
    const list = childrenByParent.get(node.parentCode) ?? [];
    list.push(node);
    childrenByParent.set(node.parentCode, list);
  }
  return nodes
    .filter((node) => node.parentCode === null)
    .sort((left, right) => left.sortOrder - right.sortOrder)
    .map((node) => ({
      node,
      children: (childrenByParent.get(node.code) ?? [])
        .slice()
        .sort((left, right) => left.sortOrder - right.sortOrder),
    }));
}

/** Keeps the projection safe when a generated SDK returns extra record fields. */
export function templateApplyResultSummary(
  result: IndustryCategoryTemplateApplyResult,
): IndustryCategoryTemplateApplyResult {
  return {
    templateCode: result.templateCode,
    templateVersion: result.templateVersion,
    industryCode: result.industryCode,
    createdCount: result.createdCount,
    reusedCount: result.reusedCount,
    totalCount: result.totalCount,
  };
}
