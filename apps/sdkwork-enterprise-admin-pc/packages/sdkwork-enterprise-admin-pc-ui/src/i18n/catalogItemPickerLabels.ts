/**
 * Label contract for the generic catalog-item picker.
 *
 * Ownership is split so every catalog page reuses one picker without
 * forking copy: the host owns the domain copy (search placeholder,
 * catalogue loading / failure / empty lines, and the required-selection
 * message) and maps it once through {@link createCatalogItemPickerLabels};
 * this package owns the picker chrome (confirm/cancel/close/retry,
 * the selected-count summary, and the no-match line) in en-US and zh-CN.
 * A host may override any chrome string through the optional overrides
 * argument — extension by injection, never by editing the component.
 * Every string the component renders comes from this contract, so the
 * visible language always follows the host's active locale.
 */

/** Host-owned copy: the words that name this catalog's items. */
export interface CatalogItemPickerHostLabels {
  readonly searchPlaceholder: string;
  readonly loading: string;
  /** Prefix line shown before the host's localized failure detail. */
  readonly loadFailed: string;
  readonly noCandidates: string;
  readonly requiredSelection: string;
}

/** Picker chrome copy owned by this package, localized en-US/zh-CN. */
export interface CatalogItemPickerChromeLabels {
  readonly confirm: string;
  readonly cancel: string;
  readonly close: string;
  readonly retry: string;
  /** Template carrying `{count}` — the current selection size. */
  readonly selectedCount: string;
  readonly noResults: string;
  readonly clearSearch: string;
}

/** Everything the picker renders, resolved for one locale. */
export interface CatalogItemPickerLabels extends CatalogItemPickerHostLabels, CatalogItemPickerChromeLabels {
  /** BCP-47 locale the labels were resolved for. */
  readonly locale: string;
}

const chromeEnUs: CatalogItemPickerChromeLabels = {
  confirm: 'Confirm',
  cancel: 'Cancel',
  close: 'Close',
  retry: 'Retry',
  selectedCount: '{count} selected',
  noResults: 'No matching options.',
  clearSearch: 'Clear search',
};

const chromeZhCn: CatalogItemPickerChromeLabels = {
  confirm: '确定',
  cancel: '取消',
  close: '关闭',
  retry: '重试',
  selectedCount: '已选 {count} 个',
  noResults: '没有匹配的选项。',
  clearSearch: '清除搜索',
};

/** Built-in picker chrome for `locale` (`zh-*` resolves to zh-CN, else en-US). */
export function catalogItemPickerChromeLabels(locale: string): CatalogItemPickerChromeLabels {
  return locale.toLowerCase().startsWith('zh') ? chromeZhCn : chromeEnUs;
}

/**
 * Merges one host's copy with the built-in chrome for `locale`; host
 * overrides win per key. This is the single adapter every catalog
 * package calls once with its own catalog fields.
 */
export function createCatalogItemPickerLabels(
  locale: string,
  host: CatalogItemPickerHostLabels,
  chromeOverrides?: Partial<CatalogItemPickerChromeLabels>,
): CatalogItemPickerLabels {
  return { locale, ...host, ...catalogItemPickerChromeLabels(locale), ...chromeOverrides };
}

/** Fills `{key}` placeholders in a label template. */
export function formatCatalogItemMessage(
  template: string,
  values: Readonly<Record<string, string | number>>,
): string {
  return Object.entries(values).reduce((text, [key, value]) => text.replaceAll(`{${key}}`, String(value)), template);
}
