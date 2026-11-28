import { useCallback, useEffect, useState } from 'react';

export type ConsoleThemeMode = 'light' | 'dark';
const THEME_KEY = 'sdkwork.enterprise-admin.theme';

function readInitialTheme(): ConsoleThemeMode {
  try {
    return localStorage.getItem(THEME_KEY) === 'dark' ? 'dark' : 'light';
  } catch {
    return 'light';
  }
}

function applyTheme(mode: ConsoleThemeMode): void {
  const root = document.documentElement;
  root.dataset.sdkColorMode = mode;
  root.classList.toggle('dark', mode === 'dark');
  root.style.colorScheme = mode;
}

export function useConsoleTheme(): { readonly mode: ConsoleThemeMode; readonly toggleTheme: () => void } {
  const [mode, setMode] = useState<ConsoleThemeMode>(readInitialTheme);

  useEffect(() => {
    applyTheme(mode);
    try {
      localStorage.setItem(THEME_KEY, mode);
    } catch {
      // Theme still applies when storage is unavailable.
    }
  }, [mode]);

  const toggleTheme = useCallback(() => {
    setMode((current) => current === 'light' ? 'dark' : 'light');
  }, []);

  return { mode, toggleTheme };
}
