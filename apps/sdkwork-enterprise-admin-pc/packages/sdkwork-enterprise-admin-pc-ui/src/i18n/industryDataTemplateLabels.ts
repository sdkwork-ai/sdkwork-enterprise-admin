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

const chromeEnUs: IndustryDataTemplateChromeLabels = {
  allIndustries: 'All industries',
  searchPlaceholder: 'Search data template, item, or industry',
  clearSearch: 'Clear search',
  loading: 'Loading data templates…',
  loadFailed: 'Data templates failed to load.',
  retry: 'Retry',
  noTemplates: 'No data templates are available yet.',
  noMatches: 'No matching templates.',
  noMatchesHint: 'Try another industry or a different keyword.',
  structurePreview: 'Data preview',
  quickStart: 'Quick start',
  countsSummary: '{count} items · {categories} categories',
  templateVersion: 'Template v{version}',
  catalogVersion: 'Catalog v{version}',
  updatedAt: 'Updated {date}',
  prerequisitesTitle: 'Required categories',
  prerequisitesReady: 'All {total} prerequisite categories are configured.',
  prerequisitesMissing: '{missing} of {total} prerequisite categories are missing: {codes}',
  prerequisiteHint: 'Data initializes only after every required category exists; existing records with the same code are reused untouched.',
  missingCategoryHint: 'Initialize the matching industry category template first; nothing is written until every category exists.',
  existingHint: 'Existing records with the same code are reused untouched; nothing is overwritten.',
  itemsPreview: 'Data items',
  apply: 'Import data template',
  applying: 'Importing…',
  initializingCategories: 'Initializing categories…',
  applyingData: 'Importing data…',
  initializeCategoriesAndData: 'Initialize categories & import data',
  cancel: 'Cancel',
  close: 'Close',
  applyFailed: 'The data template could not be applied.',
  selectTemplate: 'Select a template to preview its categories and data.',
};

const chromeZhCn: IndustryDataTemplateChromeLabels = {
  allIndustries: '全部行业',
  searchPlaceholder: '搜索数据模板、条目或行业',
  clearSearch: '清除搜索',
  loading: '正在加载数据模板…',
  loadFailed: '数据模板加载失败。',
  retry: '重试',
  noTemplates: '暂无可用的数据模板。',
  noMatches: '没有匹配的模板',
  noMatchesHint: '请切换行业筛选或更换关键词。',
  structurePreview: '数据预览',
  quickStart: '快速落地',
  countsSummary: '{count} 条数据 · {categories} 个分类',
  templateVersion: '模板版本 {version}',
  catalogVersion: '目录版本 {version}',
  updatedAt: '更新于 {date}',
  prerequisitesTitle: '前置分类',
  prerequisitesReady: '全部 {total} 个前置分类已配置。',
  prerequisitesMissing: '缺少 {missing}/{total} 个前置分类：{codes}',
  prerequisiteHint: '数据初始化要求所有前置分类已存在；同编码的现有记录将直接复用，不会覆盖。',
  missingCategoryHint: '请先初始化对应行业分类模板；分类补齐前不会写入任何数据。',
  existingHint: '同编码的现有记录将直接复用，不会覆盖原有内容。',
  itemsPreview: '数据条目',
  apply: '导入数据模板',
  applying: '导入中…',
  initializingCategories: '正在初始化分类…',
  applyingData: '正在导入数据…',
  initializeCategoriesAndData: '初始化分类并导入数据',
  cancel: '取消',
  close: '关闭',
  applyFailed: '数据模板应用失败。',
  selectTemplate: '请选择一个模板预览其分类与数据。',
};

export function industryDataTemplateChromeLabels(
  locale: string,
): IndustryDataTemplateChromeLabels {
  return locale.toLowerCase().startsWith('zh') ? chromeZhCn : chromeEnUs;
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
