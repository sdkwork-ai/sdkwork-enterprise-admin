import assert from 'node:assert/strict';
import test from 'node:test';

import {
  CONSOLE_APPEARANCE_STORAGE_KEY,
  CONSOLE_THEME_PRESETS,
  DEFAULT_CONSOLE_APPEARANCE,
  LEGACY_CONSOLE_THEME_STORAGE_KEY,
  deriveConsoleThemeColors,
  normalizeConsoleColor,
  normalizeConsoleImageUrl,
  parseConsoleAppearance,
  persistConsoleAppearance,
  readConsoleAppearance,
  resolveConsoleBackground,
  resolveConsoleThemeMode,
} from '../src/appearance.ts';

function createStorage(initial = {}) {
  const values = new Map(Object.entries(initial));
  return {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
  };
}

function linearize(channel) {
  const normalized = channel / 255;
  return normalized <= 0.04045 ? normalized / 12.92 : ((normalized + 0.055) / 1.055) ** 2.4;
}

function contrastRatio(first, second) {
  const luminance = (hex) => {
    const value = Number.parseInt(hex.slice(1), 16);
    return linearize((value >> 16) & 255) * 0.2126 + linearize((value >> 8) & 255) * 0.7152 + linearize(value & 255) * 0.0722;
  };
  const firstLuminance = luminance(first);
  const secondLuminance = luminance(second);
  return (Math.max(firstLuminance, secondLuminance) + 0.05) / (Math.min(firstLuminance, secondLuminance) + 0.05);
}

test('default appearance uses a technology blue theme', () => {
  assert.equal(DEFAULT_CONSOLE_APPEARANCE.primaryColor, '#1677ff');
  assert.equal(DEFAULT_CONSOLE_APPEARANCE.mode, 'light');
  assert.equal(DEFAULT_CONSOLE_APPEARANCE.backgroundType, 'solid');
  assert.match(deriveConsoleThemeColors(DEFAULT_CONSOLE_APPEARANCE.primaryColor, 'light')['--ea-accent'], /^#[0-9a-f]{6}$/u);
});

test('legacy theme storage migrates without losing other appearance defaults', () => {
  const storage = createStorage({ [LEGACY_CONSOLE_THEME_STORAGE_KEY]: 'dark' });
  const appearance = readConsoleAppearance(storage);
  assert.equal(appearance.mode, 'dark');
  assert.equal(appearance.primaryColor, '#1677ff');
  persistConsoleAppearance(storage, appearance);
  assert.equal(JSON.parse(storage.getItem(CONSOLE_APPEARANCE_STORAGE_KEY)).mode, 'dark');
});

test('saved appearance takes precedence and invalid storage falls back safely', () => {
  const storage = createStorage({
    [LEGACY_CONSOLE_THEME_STORAGE_KEY]: 'dark',
    [CONSOLE_APPEARANCE_STORAGE_KEY]: JSON.stringify({ mode: 'system', primaryColor: '#abc' }),
  });
  assert.equal(readConsoleAppearance(storage).mode, 'system');
  assert.equal(readConsoleAppearance(storage).primaryColor, '#aabbcc');
  storage.setItem(CONSOLE_APPEARANCE_STORAGE_KEY, '{invalid');
  assert.deepEqual(readConsoleAppearance(storage), DEFAULT_CONSOLE_APPEARANCE);
});

test('appearance parsing rejects unsupported values', () => {
  const appearance = parseConsoleAppearance({
    mode: 'neon',
    primaryColor: 'red',
    backgroundType: 'video',
    lightBackgroundColor: '#123456',
    imageUrl: 'javascript:alert(1)',
  });
  assert.equal(appearance.mode, 'light');
  assert.equal(appearance.primaryColor, '#1677ff');
  assert.equal(appearance.backgroundType, 'solid');
  assert.equal(appearance.lightBackgroundColor, '#123456');
  assert.equal(appearance.imageUrl, '');
  assert.equal(normalizeConsoleColor('#ABC', '#000000'), '#aabbcc');
});

test('background image URLs only allow web and site-root paths', () => {
  assert.equal(normalizeConsoleImageUrl('https://example.com/bg.jpg'), 'https://example.com/bg.jpg');
  assert.equal(normalizeConsoleImageUrl('http://example.com/bg.jpg'), 'http://example.com/bg.jpg');
  assert.equal(normalizeConsoleImageUrl('/images/bg.jpg'), '/images/bg.jpg');
  assert.equal(normalizeConsoleImageUrl('//example.com/bg.jpg'), '');
  assert.equal(normalizeConsoleImageUrl('data:image/svg+xml,<svg/>'), '');
  assert.equal(normalizeConsoleImageUrl('javascript:alert(1)'), '');
});

test('theme colors and backgrounds adapt to the resolved mode', () => {
  assert.equal(resolveConsoleThemeMode('system', true), 'dark');
  assert.equal(resolveConsoleThemeMode('system', false), 'light');
  assert.equal(resolveConsoleThemeMode('light', true), 'light');
  const light = deriveConsoleThemeColors('#1677ff', 'light');
  const dark = deriveConsoleThemeColors('#1677ff', 'dark');
  assert.notEqual(light['--ea-accent'], dark['--ea-accent']);
  assert.notEqual(light['--ea-accent-soft'], dark['--ea-accent-soft']);
  assert.match(light['--ea-accent'], /^#[0-9a-f]{6}$/u);

  // Filled controls (primary buttons) use white text on the solid accent in
  // both modes; the solid accent is darkened until white reaches AA contrast.
  assert.equal(light['--ea-accent-contrast'], '#ffffff');
  assert.equal(dark['--ea-accent-contrast'], '#ffffff');
  assert.equal(light['--ea-accent-solid'], '#146be6');
  assert.equal(dark['--ea-accent-solid'], '#146be6');
  assert.match(dark['--ea-accent-solid-hover'], /^#[0-9a-f]{6}$/u);
  assert.match(light['--ea-accent-solid-hover'], /^#[0-9a-f]{6}$/u);
  for (const preset of CONSOLE_THEME_PRESETS) {
    for (const mode of ['light', 'dark']) {
      const colors = deriveConsoleThemeColors(preset.color, mode);
      assert.ok(contrastRatio('#ffffff', colors['--ea-accent-solid']) >= 4.5, `${preset.id} ${mode} solid accent must keep white text at AA contrast`);
    }
  }

  const gradient = resolveConsoleBackground({ ...DEFAULT_CONSOLE_APPEARANCE, backgroundType: 'gradient' }, 'light');
  assert.match(gradient['--ea-page-background-image'], /^linear-gradient\(135deg, #e8f1ff, #f7fbff\)$/u);
  const image = resolveConsoleBackground({ ...DEFAULT_CONSOLE_APPEARANCE, backgroundType: 'image', imageUrl: 'https://example.com/bg.jpg' }, 'dark');
  assert.match(image['--ea-page-background-image'], /url\("https:\/\/example\.com\/bg\.jpg"\)$/u);
  assert.equal(image['--ea-bg'], '#000000');
  assert.equal(DEFAULT_CONSOLE_APPEARANCE.darkBackgroundColor, '#000000');
  assert.equal(parseConsoleAppearance({ darkBackgroundColor: '#0b1220' }).darkBackgroundColor, '#000000');
});
