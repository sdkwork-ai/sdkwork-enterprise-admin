import { industryCategoryTemplateChromeEnUs } from '../i18n/en-US/enterprise/ui/industry-category-template.ts';
import { industryCategoryTemplateChromeZhCn } from '../i18n/zh-CN/enterprise/ui/industry-category-template.ts';

/**
 * Label contract for the industry category template library dialog.
 *
 * Domain copy (library title and subtitle) is supplied by the host feature
 * page; the dialog chrome (filters, states, preview, actions, counts) is
 * localized here in en-US and zh-CN.
 */

export interface IndustryCategoryTemplateHostLabels {
  readonly title: string;
  readonly subtitle: string;
}

export interface IndustryCategoryTemplateChromeLabels {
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
  readonly recommended: string;
  readonly countsSummary: string;
  readonly templateVersion: string;
  readonly catalogVersion: string;
  readonly updatedAt: string;
  readonly existingHint: string;
  readonly apply: string;
  readonly applying: string;
  readonly cancel: string;
  readonly close: string;
  readonly applyFailed: string;
  readonly selectTemplate: string;
}

export interface IndustryCategoryTemplateLabels
  extends IndustryCategoryTemplateHostLabels,
    IndustryCategoryTemplateChromeLabels {
  readonly locale: string;
}


export function industryCategoryTemplateChromeLabels(
  locale: string,
): IndustryCategoryTemplateChromeLabels {
  return locale.toLowerCase().startsWith('zh') ? industryCategoryTemplateChromeZhCn : industryCategoryTemplateChromeEnUs;
}

export function createIndustryCategoryTemplateLabels(
  locale: string,
  host: IndustryCategoryTemplateHostLabels,
  overrides?: Partial<IndustryCategoryTemplateChromeLabels>,
): IndustryCategoryTemplateLabels {
  return {
    locale,
    ...host,
    ...industryCategoryTemplateChromeLabels(locale),
    ...overrides,
  };
}

export function formatIndustryCategoryTemplateMessage(
  template: string,
  values: Readonly<Record<string, string | number>>,
): string {
  return Object.entries(values).reduce(
    (text, [key, value]) => text.replaceAll(`{${key}}`, String(value)),
    template,
  );
}
