import { driveUriChromeEnUs } from '../i18n/en-US/enterprise/ui/drive-picker.ts';
import { driveUriChromeZhCn } from '../i18n/zh-CN/enterprise/ui/drive-picker.ts';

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


/** Built-in picker chrome for `locale` (`zh-*` resolves to zh-CN, else en-US). */
export function driveUriChromeLabels(locale: string): DriveUriFieldChromeLabels {
  return locale.toLowerCase().startsWith('zh') ? driveUriChromeZhCn : driveUriChromeEnUs;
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
