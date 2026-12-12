export type ConsoleThemeMode = 'light' | 'dark' | 'system';
export type ConsoleBackgroundType = 'solid' | 'gradient' | 'image';

export interface ConsoleAppearance {
  readonly mode: ConsoleThemeMode;
  readonly primaryColor: string;
  readonly backgroundType: ConsoleBackgroundType;
  readonly lightBackgroundColor: string;
  readonly darkBackgroundColor: string;
  readonly gradientStart: string;
  readonly gradientEnd: string;
  readonly imageUrl: string;
}

export interface ConsoleThemePreset {
  readonly id: string;
  readonly color: string;
}

export const CONSOLE_APPEARANCE_STORAGE_KEY = 'sdkwork.enterprise-admin.appearance.v1';
export const LEGACY_CONSOLE_THEME_STORAGE_KEY = 'sdkwork.enterprise-admin.theme';

export const DEFAULT_CONSOLE_APPEARANCE: ConsoleAppearance = {
  mode: 'light',
  primaryColor: '#1677ff',
  backgroundType: 'solid',
  lightBackgroundColor: '#f4f7fc',
  darkBackgroundColor: '#000000',
  gradientStart: '#e8f1ff',
  gradientEnd: '#f7fbff',
  imageUrl: '',
};

/**
 * Theme presets carry stable ids and colors only. The console resolves their
 * user-facing names from `src/i18n/<locale>/enterprise/appearance/page.ts`
 * (`techBlue`, `indigo`, ...), so this module stays locale-neutral.
 */
export const CONSOLE_THEME_PRESETS: readonly ConsoleThemePreset[] = [
  { id: 'tech-blue', color: '#1677ff' },
  { id: 'indigo', color: '#4f46e5' },
  { id: 'cyan', color: '#0891b2' },
  { id: 'emerald', color: '#059669' },
  { id: 'amber', color: '#d97706' },
  { id: 'rose', color: '#e11d48' },
];

interface ConsoleAppearanceStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function normalizeConsoleColor(value: unknown, fallback: string): string {
  if (typeof value !== 'string') return fallback;
  const color = value.trim().toLowerCase();
  if (/^#[0-9a-f]{6}$/u.test(color)) return color;
  if (/^#[0-9a-f]{3}$/u.test(color)) {
    return `#${color[1]}${color[1]}${color[2]}${color[2]}${color[3]}${color[3]}`;
  }
  return fallback;
}

export function normalizeConsoleImageUrl(value: unknown): string {
  if (typeof value !== 'string') return '';
  const url = value.trim();
  if (url.length === 0) return '';
  if (url.startsWith('/') && !url.startsWith('//')) return url;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:' ? url : '';
  } catch {
    return '';
  }
}

const LEGACY_DARK_BACKGROUND_COLOR = '#0b1220';

export function parseConsoleAppearance(value: unknown): ConsoleAppearance {
  if (!isRecord(value)) return DEFAULT_CONSOLE_APPEARANCE;
  const mode = value.mode === 'light' || value.mode === 'dark' || value.mode === 'system' ? value.mode : DEFAULT_CONSOLE_APPEARANCE.mode;
  const backgroundType = value.backgroundType === 'solid' || value.backgroundType === 'gradient' || value.backgroundType === 'image'
    ? value.backgroundType
    : DEFAULT_CONSOLE_APPEARANCE.backgroundType;
  const storedDarkBackground = normalizeConsoleColor(value.darkBackgroundColor, DEFAULT_CONSOLE_APPEARANCE.darkBackgroundColor);
  return {
    mode,
    primaryColor: normalizeConsoleColor(value.primaryColor, DEFAULT_CONSOLE_APPEARANCE.primaryColor),
    backgroundType,
    lightBackgroundColor: normalizeConsoleColor(value.lightBackgroundColor, DEFAULT_CONSOLE_APPEARANCE.lightBackgroundColor),
    // Stored appearances persisted under the previous default keep working but
    // migrate to the pure-black dark background.
    darkBackgroundColor: storedDarkBackground === LEGACY_DARK_BACKGROUND_COLOR ? DEFAULT_CONSOLE_APPEARANCE.darkBackgroundColor : storedDarkBackground,
    gradientStart: normalizeConsoleColor(value.gradientStart, DEFAULT_CONSOLE_APPEARANCE.gradientStart),
    gradientEnd: normalizeConsoleColor(value.gradientEnd, DEFAULT_CONSOLE_APPEARANCE.gradientEnd),
    imageUrl: normalizeConsoleImageUrl(value.imageUrl),
  };
}

export function readConsoleAppearance(storage: ConsoleAppearanceStorage): ConsoleAppearance {
  try {
    const stored = storage.getItem(CONSOLE_APPEARANCE_STORAGE_KEY);
    if (stored !== null) return parseConsoleAppearance(JSON.parse(stored) as unknown);
    const legacyMode = storage.getItem(LEGACY_CONSOLE_THEME_STORAGE_KEY);
    if (legacyMode === 'dark' || legacyMode === 'light') return { ...DEFAULT_CONSOLE_APPEARANCE, mode: legacyMode };
  } catch {
    return DEFAULT_CONSOLE_APPEARANCE;
  }
  return DEFAULT_CONSOLE_APPEARANCE;
}

export function persistConsoleAppearance(storage: ConsoleAppearanceStorage, appearance: ConsoleAppearance): void {
  try {
    storage.setItem(CONSOLE_APPEARANCE_STORAGE_KEY, JSON.stringify(parseConsoleAppearance(appearance)));
  } catch {
    return;
  }
}

export function readSystemDarkMode(): boolean {
  return typeof window !== 'undefined' && typeof window.matchMedia === 'function'
    ? window.matchMedia('(prefers-color-scheme: dark)').matches
    : false;
}

export function resolveConsoleThemeMode(mode: ConsoleThemeMode, systemDark: boolean): 'light' | 'dark' {
  return mode === 'system' ? (systemDark ? 'dark' : 'light') : mode;
}

function parseHex(color: string): readonly [number, number, number] {
  const value = Number.parseInt(color.slice(1), 16);
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255];
}

function toHex(channel: number): string {
  return Math.round(channel).toString(16).padStart(2, '0');
}

function mixColors(first: string, second: string, amount: number): string {
  const [firstRed, firstGreen, firstBlue] = parseHex(first);
  const [secondRed, secondGreen, secondBlue] = parseHex(second);
  return `#${[
    toHex(firstRed + (secondRed - firstRed) * amount),
    toHex(firstGreen + (secondGreen - firstGreen) * amount),
    toHex(firstBlue + (secondBlue - firstBlue) * amount),
  ].join('')}`;
}

function linearize(channel: number): number {
  const normalized = channel / 255;
  return normalized <= 0.04045 ? normalized / 12.92 : ((normalized + 0.055) / 1.055) ** 2.4;
}

function luminance(color: string): number {
  const [red, green, blue] = parseHex(color);
  return linearize(red) * 0.2126 + linearize(green) * 0.7152 + linearize(blue) * 0.0722;
}

function contrastRatio(first: string, second: string): number {
  const firstLuminance = luminance(first);
  const secondLuminance = luminance(second);
  return (Math.max(firstLuminance, secondLuminance) + 0.05) / (Math.min(firstLuminance, secondLuminance) + 0.05);
}

function ensureReadableAccent(color: string, mode: 'light' | 'dark'): string {
  const background = mode === 'dark' ? '#000000' : '#ffffff';
  const target = mode === 'dark' ? '#ffffff' : '#000000';
  let next = color;
  for (let step = 0; step < 12 && contrastRatio(next, background) < 4.5; step += 1) {
    next = mixColors(next, target, 0.06);
  }
  return next;
}

/**
 * Filled-control color: the primary color darkened until white label text
 * reaches WCAG AA contrast (4.5:1). Used as the background of primary
 * buttons and other filled controls in both modes, so their text is always
 * white (`--ea-accent-contrast`), including in dark mode where `--ea-accent`
 * itself is lightened for use as a foreground color on dark surfaces.
 */
function ensureWhiteContrast(color: string): string {
  let next = color;
  for (let step = 0; step < 40 && contrastRatio('#ffffff', next) < 4.5; step += 1) {
    next = mixColors(next, '#000000', 0.05);
  }
  return next;
}

export function deriveConsoleThemeColors(primaryColor: string, mode: 'light' | 'dark'): Readonly<Record<string, string>> {
  const normalized = normalizeConsoleColor(primaryColor, DEFAULT_CONSOLE_APPEARANCE.primaryColor);
  const accent = ensureReadableAccent(normalized, mode);
  const solid = ensureWhiteContrast(normalized);
  return {
    '--ea-accent': accent,
    '--ea-accent-strong': mixColors(accent, mode === 'dark' ? '#ffffff' : '#000000', mode === 'dark' ? 0.16 : 0.12),
    '--ea-accent-soft': mixColors(accent, mode === 'dark' ? '#000000' : '#ffffff', mode === 'dark' ? 0.84 : 0.9),
    '--ea-accent-solid': solid,
    '--ea-accent-solid-hover': mixColors(solid, mode === 'dark' ? '#ffffff' : '#000000', 0.05),
    '--ea-accent-contrast': '#ffffff',
  };
}

export function resolveConsoleBackground(appearance: ConsoleAppearance, mode: 'light' | 'dark'): Readonly<Record<string, string>> {
  const backgroundColor = mode === 'dark' ? appearance.darkBackgroundColor : appearance.lightBackgroundColor;
  if (appearance.backgroundType === 'gradient') {
    return {
      '--ea-bg': backgroundColor,
      '--ea-page-background-image': `linear-gradient(135deg, ${appearance.gradientStart}, ${appearance.gradientEnd})`,
    };
  }
  const imageUrl = normalizeConsoleImageUrl(appearance.imageUrl);
  if (appearance.backgroundType === 'image' && imageUrl.length > 0) {
    const overlay = mode === 'dark' ? 'rgba(0, 0, 0, 0.64)' : 'rgba(8, 20, 40, 0.38)';
    return {
      '--ea-bg': backgroundColor,
      '--ea-page-background-image': `linear-gradient(${overlay}, ${overlay}), url(${JSON.stringify(imageUrl)})`,
    };
  }
  return { '--ea-bg': backgroundColor, '--ea-page-background-image': 'none' };
}

export function applyConsoleAppearance(root: HTMLElement, appearance: ConsoleAppearance, systemDark: boolean): 'light' | 'dark' {
  const normalized = parseConsoleAppearance(appearance);
  const mode = resolveConsoleThemeMode(normalized.mode, systemDark);
  root.dataset.sdkColorMode = mode;
  root.classList.toggle('dark', mode === 'dark');
  root.style.colorScheme = mode;
  for (const [name, value] of Object.entries({ ...deriveConsoleThemeColors(normalized.primaryColor, mode), ...resolveConsoleBackground(normalized, mode) })) {
    root.style.setProperty(name, value);
  }
  const themeColor = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
  if (themeColor !== null) themeColor.content = mode === 'dark' ? normalized.darkBackgroundColor : normalized.lightBackgroundColor;
  return mode;
}

export function initializeConsoleAppearance(): void {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  const appearance = readConsoleAppearance(window.localStorage);
  applyConsoleAppearance(document.documentElement, appearance, readSystemDarkMode());
  persistConsoleAppearance(window.localStorage, appearance);
}
