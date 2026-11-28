import { createContext, useContext, type ReactNode } from 'react';
import { useConsoleTheme, type ConsoleThemeController } from '../hooks/useConsoleTheme.js';

const ConsoleThemeContext = createContext<ConsoleThemeController | null>(null);

export function ConsoleThemeProvider({ children }: { readonly children: ReactNode }) {
  const theme = useConsoleTheme();
  return <ConsoleThemeContext.Provider value={theme}>{children}</ConsoleThemeContext.Provider>;
}

export function useConsoleThemeContext(): ConsoleThemeController {
  const theme = useContext(ConsoleThemeContext);
  if (theme === null) throw new Error('useConsoleThemeContext must be used within ConsoleThemeProvider.');
  return theme;
}
