import { Suspense, useEffect, useState } from 'react';
import {
  createConsoleHash,
  parseConsoleHash,
  resolveConsoleNavigation,
  type ConsolePageId,
  type ConsolePort,
  type DriveUploadPort,
  type EnterpriseAdminRuntimeStatus,
} from '@sdkwork/enterprise-admin-pc-core';
import { EnterpriseAdminShell } from './EnterpriseAdminShell.js';
import { PageLoading } from './components/PageLoading.js';
import { useConsoleTheme } from './hooks/useConsoleTheme.js';
import { consolePageRegistry } from './pageRegistry.js';
import './styles.css';

export interface EnterpriseAdminAppProps {
  readonly runtime: EnterpriseAdminRuntimeStatus;
  readonly uploadPort: DriveUploadPort | null;
  readonly sessionAuthenticated: boolean;
  readonly consolePort: ConsolePort;
}

export function EnterpriseAdminApp({ consolePort }: EnterpriseAdminAppProps) {
  const [activePage, setActivePage] = useState<ConsolePageId>(() => parseConsoleHash(window.location.hash));
  const theme = useConsoleTheme();

  useEffect(() => {
    const handleHashChange = (): void => setActivePage(parseConsoleHash(window.location.hash));
    window.addEventListener('hashchange', handleHashChange);
    return () => window.removeEventListener('hashchange', handleHashChange);
  }, []);

  const navigate = (pageId: ConsolePageId): void => {
    if (parseConsoleHash(window.location.hash) === pageId) {
      setActivePage(pageId);
      return;
    }
    window.location.hash = createConsoleHash(pageId);
  };

  const ActivePage = consolePageRegistry[activePage];

  return (
    <EnterpriseAdminShell
      activePage={activePage}
      navigation={resolveConsoleNavigation(activePage)}
      onNavigate={navigate}
      themeMode={theme.mode}
      onToggleTheme={theme.toggleTheme}
    >
      <Suspense fallback={<PageLoading />}>
        <ActivePage pageId={activePage} port={consolePort} onNavigate={navigate} />
      </Suspense>
    </EnterpriseAdminShell>
  );
}
