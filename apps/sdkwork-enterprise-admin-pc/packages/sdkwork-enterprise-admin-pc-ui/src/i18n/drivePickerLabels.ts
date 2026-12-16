/**
 * Label contract for the shared Drive locator picker. Hosts own the
 * field label/hint (domain copy); this package owns the picker chrome
 * in en-US/zh-CN, overridable per host through
 * {@link createDriveUriFieldLabels}.
 */

/** Host-owned copy: the field's own label and hint. */
export interface DriveUriFieldHostLabels {
  readonly label: string;
  readonly hint?: string;
}

/** Picker chrome copy owned by this package, localized en-US/zh-CN. */
export interface DriveUriFieldChromeLabels {
  readonly selectFile: string;
  readonly selectFolder: string;
  readonly changeSelection: string;
  readonly clearSelection: string;
  readonly pickerTitleFile: string;
  readonly pickerTitleFolder: string;
  readonly spacesLabel: string;
  readonly searchPlaceholder: string;
  readonly loading: string;
  readonly loadFailed: string;
  readonly retry: string;
  readonly emptyFolder: string;
  readonly noSpaces: string;
  readonly unavailable: string;
  readonly useCurrentFolder: string;
  readonly rootCrumb: string;
  readonly confirmSelection: string;
  readonly cancel: string;
  readonly close: string;
}

/** Everything the Drive field and picker dialog render, resolved for one locale. */
export interface DriveUriFieldLabels extends DriveUriFieldChromeLabels {
  readonly locale: string;
  readonly label: string;
  readonly hint?: string;
}

const chromeEnUs: DriveUriFieldChromeLabels = {
  selectFile: 'Select file',
  selectFolder: 'Select folder',
  changeSelection: 'Change',
  clearSelection: 'Clear selection',
  pickerTitleFile: 'Select a Drive file',
  pickerTitleFolder: 'Select a Drive folder',
  spacesLabel: 'Space',
  searchPlaceholder: 'Search in this folder',
  loading: 'Loading Drive…',
  loadFailed: 'Drive contents failed to load.',
  retry: 'Retry',
  emptyFolder: 'This folder is empty.',
  noSpaces: 'No Drive spaces are available.',
  unavailable: 'No Drive directory is available in this composition.',
  useCurrentFolder: 'Use this folder',
  rootCrumb: 'All files',
  confirmSelection: 'Confirm',
  cancel: 'Cancel',
  close: 'Close',
};

const chromeZhCn: DriveUriFieldChromeLabels = {
  selectFile: '选择文件',
  selectFolder: '选择文件夹',
  changeSelection: '更换',
  clearSelection: '清除选择',
  pickerTitleFile: '选择云盘文件',
  pickerTitleFolder: '选择云盘文件夹',
  spacesLabel: '云盘空间',
  searchPlaceholder: '在此文件夹内搜索',
  loading: '正在加载云盘…',
  loadFailed: '云盘内容加载失败。',
  retry: '重试',
  emptyFolder: '此文件夹为空。',
  noSpaces: '暂无可用云盘空间。',
  unavailable: '当前组合未提供云盘目录。',
  useCurrentFolder: '使用此文件夹',
  rootCrumb: '全部文件',
  confirmSelection: '确定',
  cancel: '取消',
  close: '关闭',
};

/** Built-in picker chrome for `locale` (`zh-*` resolves to zh-CN, else en-US). */
export function driveUriChromeLabels(locale: string): DriveUriFieldChromeLabels {
  return locale.toLowerCase().startsWith('zh') ? chromeZhCn : chromeEnUs;
}

/**
 * Merges one host's field copy with the built-in chrome for `locale`;
 * host overrides win per key.
 */
export function createDriveUriFieldLabels(
  locale: string,
  host: DriveUriFieldHostLabels,
  chromeOverrides?: Partial<DriveUriFieldChromeLabels>,
): DriveUriFieldLabels {
  return { locale, ...host, ...driveUriChromeLabels(locale), ...chromeOverrides };
}
