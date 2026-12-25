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

const chromeEnUs: IndustryCategoryTemplateChromeLabels = {
  allIndustries: 'All industries',
  searchPlaceholder: 'Search template or industry',
  clearSearch: 'Clear search',
  loading: 'Loading category templates…',
  loadFailed: 'Category templates failed to load.',
  retry: 'Retry',
  noTemplates: 'No category templates are available yet.',
  noMatches: 'No matching templates.',
  noMatchesHint: 'Try another industry or a different keyword.',
  structurePreview: 'Structure preview',
  quickStart: 'Quick start',
  recommended: 'Recommended',
  countsSummary: '{count} categories · {depth} levels',
  templateVersion: 'Template v{version}',
  catalogVersion: 'Catalog v{version}',
  updatedAt: 'Updated {date}',
  existingHint: 'Existing categories with the same code are reused untouched; nothing is overwritten.',
  apply: 'Apply template',
  applying: 'Applying…',
  cancel: 'Cancel',
  close: 'Close',
  applyFailed: 'The template could not be applied.',
  selectTemplate: 'Select a template to preview its structure.',
};

const chromeZhCn: IndustryCategoryTemplateChromeLabels = {
  allIndustries: '全部行业',
  searchPlaceholder: '搜索模板名称或行业',
  clearSearch: '清除搜索',
  loading: '正在加载分类模板…',
  loadFailed: '分类模板加载失败。',
  retry: '重试',
  noTemplates: '暂无可用分类模板。',
  noMatches: '没有匹配的模板',
  noMatchesHint: '请调整行业筛选或搜索关键词。',
  structurePreview: '结构预览',
  quickStart: '快速落地',
  recommended: '推荐',
  countsSummary: '{count} 个分类 · {depth} 层',
  templateVersion: '模板版本 {version}',
  catalogVersion: '模板库版本 {version}',
  updatedAt: '更新于 {date}',
  existingHint: '已存在的同名分类会自动复用，不会覆盖原有名称与配置。',
  apply: '应用模板',
  applying: '正在应用…',
  cancel: '取消',
  close: '关闭',
  applyFailed: '模板应用失败。',
  selectTemplate: '请选择一个模板预览分类结构。',
};

export function industryCategoryTemplateChromeLabels(
  locale: string,
): IndustryCategoryTemplateChromeLabels {
  return locale.toLowerCase().startsWith('zh') ? chromeZhCn : chromeEnUs;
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
