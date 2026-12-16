/**
 * Label contract for the shared role-visibility picker.
 *
 * Ownership is split so every host catalog page reuses one component
 * without forking copy: the host owns the domain copy (legend, the
 * all/specific-roles mode labels and hints, directory status lines) and
 * maps it once through {@link createRoleVisibilityLabels}; this package
 * owns the picker chrome (select/confirm/search/remove) in en-US and
 * zh-CN. A host may override any chrome string through the optional
 * overrides argument — extension by injection, never by editing the
 * component.
 */

/** Host-owned copy: mode labels, hints, and directory status lines. */
export interface RoleVisibilityHostLabels {
  readonly groupLabel: string;
  readonly allRoles: string;
  readonly allRolesHint: string;
  readonly restrictedRoles: string;
  readonly restrictedRolesHint: string;
  readonly rolesLoading: string;
  readonly rolesLoadFailed: string;
  readonly rolesUnavailable: string;
}

/** Picker chrome copy owned by this package, localized en-US/zh-CN. */
export interface RoleVisibilityChromeLabels {
  readonly selectRoles: string;
  readonly confirmSelection: string;
  readonly cancel: string;
  readonly close: string;
  readonly noRolesSelected: string;
  /** Template carrying `{name}` — the removed role's tag text. */
  readonly removeRole: string;
  readonly searchRoles: string;
  readonly searchNoResults: string;
  /** Template carrying `{count}` — the current selection size. */
  readonly selectedCount: string;
}

/** Everything the picker renders, resolved for one locale. */
export interface RoleVisibilityLabels extends RoleVisibilityHostLabels, RoleVisibilityChromeLabels {
  /** BCP-47 locale used to resolve localized role display names. */
  readonly locale: string;
}

const chromeEnUs: RoleVisibilityChromeLabels = {
  selectRoles: 'Select roles',
  confirmSelection: 'Confirm',
  cancel: 'Cancel',
  close: 'Close',
  noRolesSelected: 'No roles selected yet.',
  removeRole: 'Remove {name}',
  searchRoles: 'Search roles by name or code',
  searchNoResults: 'No roles match the search.',
  selectedCount: '{count} selected',
};

const chromeZhCn: RoleVisibilityChromeLabels = {
  selectRoles: '选择角色',
  confirmSelection: '确定',
  cancel: '取消',
  close: '关闭',
  noRolesSelected: '尚未选择角色。',
  removeRole: '移除{name}',
  searchRoles: '搜索角色名称或编码',
  searchNoResults: '没有匹配搜索的角色。',
  selectedCount: '已选 {count} 个',
};

/** Built-in picker chrome for `locale` (`zh-*` resolves to zh-CN, else en-US). */
export function roleVisibilityChromeLabels(locale: string): RoleVisibilityChromeLabels {
  return locale.toLowerCase().startsWith('zh') ? chromeZhCn : chromeEnUs;
}

/**
 * Merges one host's copy with the built-in chrome for `locale`; host
 * overrides win per key. This is the single adapter every catalog
 * package calls once with its own catalog fields.
 */
export function createRoleVisibilityLabels(
  locale: string,
  host: RoleVisibilityHostLabels,
  chromeOverrides?: Partial<RoleVisibilityChromeLabels>,
): RoleVisibilityLabels {
  return { locale, ...host, ...roleVisibilityChromeLabels(locale), ...chromeOverrides };
}

/** Fills `{key}` placeholders in a label template. */
export function formatRoleVisibilityMessage(
  template: string,
  values: Readonly<Record<string, string | number>>,
): string {
  return Object.entries(values).reduce((text, [key, value]) => text.replaceAll(`{${key}}`, String(value)), template);
}
