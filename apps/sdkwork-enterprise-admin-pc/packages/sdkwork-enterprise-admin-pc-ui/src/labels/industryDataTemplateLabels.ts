import { industryDataTemplateChromeEnUs } from '../i18n/en-US/enterprise/ui/industry-data-template.ts';
import { industryDataTemplateChromeZhCn } from '../i18n/zh-CN/enterprise/ui/industry-data-template.ts';

/**
 * Label contract for the industry data template library dialog.
 *
 * Domain copy (library title and subtitle) is supplied by the host feature
 * page; the dialog chrome (filters, prerequisite state, preview, actions,
 * counts) is localized here in en-US and zh-CN.
 */

export interface IndustryDataTemplateHostLabels {
  readonly title: string;
  readonly subtitle: string;
}

export interface IndustryDataTemplateChromeLabels {
  readonly allIndustries: string;
  readonly searchPlaceholder: string;
  readonly clearSearch: string;
  readonly loading: string;
  readonly loadFailed: string;
  readonly retry: string;
  readonly noTemplates: string;
  readonly noMatches: string;
  readonly noMatchesHint: string;
  readonly structurePreview: string;
  readonly quickStart: string;
  readonly countsSummary: string;
  readonly templateVersion: string;
  readonly catalogVersion: string;
  readonly updatedAt: string;
  readonly prerequisitesTitle: string;
  readonly prerequisitesReady: string;
  readonly prerequisitesMissing: string;
  readonly prerequisiteHint: string;
  readonly missingCategoryHint: string;
  readonly existingHint: string;
  readonly itemsPreview: string;
  readonly apply: string;
  readonly applying: string;
  readonly initializingCategories: string;
  readonly applyingData: string;
  readonly initializeCategoriesAndData: string;
  readonly cancel: string;
  readonly close: string;
  readonly applyFailed: string;
  readonly selectTemplate: string;
}

export interface IndustryDataTemplateLabels
  extends IndustryDataTemplateHostLabels,
    IndustryDataTemplateChromeLabels {
  readonly locale: string;
}


export function industryDataTemplateChromeLabels(
  locale: string,
): IndustryDataTemplateChromeLabels {
  return locale.toLowerCase().startsWith('zh') ? industryDataTemplateChromeZhCn : industryDataTemplateChromeEnUs;
}

export function createIndustryDataTemplateLabels(
  locale: string,
  host: IndustryDataTemplateHostLabels,
  overrides?: Partial<IndustryDataTemplateChromeLabels>,
): IndustryDataTemplateLabels {
  return {
    locale,
    ...host,
    ...industryDataTemplateChromeLabels(locale),
    ...overrides,
  };
}

export function formatIndustryDataTemplateMessage(
  template: string,
  values: Readonly<Record<string, string | number>>,
): string {
  return Object.entries(values).reduce(
    (text, [key, value]) => text.replaceAll(`{${key}}`, String(value)),
    template,
  );
}
