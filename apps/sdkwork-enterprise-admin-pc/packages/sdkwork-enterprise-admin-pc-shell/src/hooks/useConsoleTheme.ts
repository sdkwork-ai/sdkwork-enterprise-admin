import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  applyConsoleAppearance,
  DEFAULT_CONSOLE_APPEARANCE,
  parseConsoleAppearance,
  persistConsoleAppearance,
  readConsoleAppearance,
  readSystemDarkMode,
  resolveConsoleThemeMode,
  type ConsoleAppearance,
  type ConsoleThemeMode,
} from '../appearance.js';

export type { ConsoleThemeMode } from '../appearance.js';

export interface ConsoleThemeController {
  readonly appearance: ConsoleAppearance;
  readonly appliedAppearance: ConsoleAppearance;
  readonly resolvedMode: 'light' | 'dark';
  readonly setMode: (mode: ConsoleThemeMode) => void;
  readonly toggleTheme: () => void;
  readonly previewAppearance: (appearance: ConsoleAppearance) => void;
  readonly saveAppearance: (appearance: ConsoleAppearance) => void;
  readonly discardPreview: () => void;
  readonly resetAppearance: () => void;
}

function readStoredAppearance(): ConsoleAppearance {
  try {
    return readConsoleAppearance(window.localStorage);
  } catch {
    return DEFAULT_CONSOLE_APPEARANCE;
  }
}

export function useConsoleTheme(): ConsoleThemeController {
  const [appearance, setAppearance] = useState<ConsoleAppearance>(readStoredAppearance);
  const [appliedAppearance, setAppliedAppearance] = useState<ConsoleAppearance>(appearance);
  const [systemDark, setSystemDark] = useState(readSystemDarkMode);
  const resolvedMode = resolveConsoleThemeMode(appliedAppearance.mode, systemDark);

  useEffect(() => {
    applyConsoleAppearance(document.documentElement, appliedAppearance, systemDark);
  }, [appliedAppearance, systemDark]);

  useEffect(() => {
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const handleChange = (event: MediaQueryListEvent): void => setSystemDark(event.matches);
    media.addEventListener('change', handleChange);
    return () => media.removeEventListener('change', handleChange);
  }, []);

  const saveAppearance = useCallback((next: ConsoleAppearance): void => {
    const normalized = parseConsoleAppearance(next);
    setAppearance(normalized);
    setAppliedAppearance(normalized);
    try {
      persistConsoleAppearance(window.localStorage, normalized);
    } catch {
      return;
    }
  }, []);

  const previewAppearance = useCallback((next: ConsoleAppearance): void => {
    setAppliedAppearance(parseConsoleAppearance(next));
  }, []);

  const discardPreview = useCallback((): void => {
    setAppliedAppearance(appearance);
  }, [appearance]);

  const setMode = useCallback((mode: ConsoleThemeMode): void => {
    saveAppearance({ ...appearance, mode });
  }, [appearance, saveAppearance]);

  const toggleTheme = useCallback((): void => {
    const currentMode = resolveConsoleThemeMode(appearance.mode, systemDark);
    saveAppearance({ ...appearance, mode: currentMode === 'light' ? 'dark' : 'light' });
  }, [appearance, saveAppearance, systemDark]);

  const resetAppearance = useCallback((): void => {
    saveAppearance(DEFAULT_CONSOLE_APPEARANCE);
  }, [saveAppearance]);

  return useMemo(() => ({
    appearance,
    appliedAppearance,
    resolvedMode,
    setMode,
    toggleTheme,
    previewAppearance,
    saveAppearance,
    discardPreview,
    resetAppearance,
  }), [appearance, appliedAppearance, resolvedMode, setMode, toggleTheme, previewAppearance, saveAppearance, discardPreview, resetAppearance]);
}
