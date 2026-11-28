import { Suspense, useEffect, useState, type ReactNode } from 'react';
import {
  createAgentEditorPath,
  createConsolePath,
  parseConsoleRoute,
  type ConsolePageId,
  type ConsolePort,
  type OrganizationPort,
  type DriveUploadPort,
  type EnterpriseAdminRuntimeStatus,
  type ConsoleLocale,
} from '@sdkwork/enterprise-admin-pc-core';
import type { EnterpriseAdminAccount } from './account.js';
import { EnterpriseAdminShell } from './EnterpriseAdminShell.js';
import { ConsoleThemeProvider } from './components/ConsoleThemeContext.js';
import { ConsoleLocaleProvider, useConsoleLocale } from './components/ConsoleLocaleContext.js';
import { PageLoading } from './components/PageLoading.js';
import { consolePageRegistry } from './pageRegistry.js';
import './styles.css';

export interface EnterpriseAdminAppProps {
  readonly runtime: EnterpriseAdminRuntimeStatus;
  readonly uploadPort: DriveUploadPort | null;
  readonly sessionAuthenticated: boolean;
  readonly account: EnterpriseAdminAccount;
  readonly consolePort: ConsolePort;
  readonly organizationPort: OrganizationPort;
  readonly rolesPage?: (locale: ConsoleLocale) => ReactNode;
  readonly seatsPage?: (locale: ConsoleLocale) => ReactNode;
  readonly agentsPage?: (locale: ConsoleLocale, onOpenEditor: (agentId: string) => void) => ReactNode;
  readonly agentEditorPage?: (agentId: string, locale: ConsoleLocale, onBack: () => void) => ReactNode;
}

function getCurrentConsolePath(): string {
  const hashPath = window.location.hash.startsWith('#/') ? window.location.hash.slice(1) : '';
  return hashPath || `${window.location.pathname}${window.location.search}`;
}

export function EnterpriseAdminApp(props: EnterpriseAdminAppProps) {
  return (
    <ConsoleLocaleProvider>
      <ConsoleThemeProvider>
        <EnterpriseAdminAppContent {...props} />
      </ConsoleThemeProvider>
    </ConsoleLocaleProvider>
  );
}

function EnterpriseAdminAppContent({ runtime, sessionAuthenticated, account, consolePort, organizationPort, rolesPage, seatsPage, agentsPage, agentEditorPage }: EnterpriseAdminAppProps) {
  const { locale } = useConsoleLocale();
  const [route, setRoute] = useState(() => parseConsoleRoute(getCurrentConsolePath()));
  const activePage = route.pageId;
  const backendApiConfigured = runtime.components.some(
    (component) => component.id === 'iam-backend' && component.availability === 'ready',
  );
  useEffect(() => {
    const handlePopState = (): void => setRoute(parseConsoleRoute(getCurrentConsolePath()));
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  const navigate = (path: string): void => {
    if (getCurrentConsolePath() === path) {
      setRoute(parseConsoleRoute(path));
      return;
    }
    window.history.pushState(null, '', path);
    setRoute(parseConsoleRoute(path));
  };

  const navigateToPage = (pageId: ConsolePageId): void => navigate(createConsolePath(pageId));

  const ActivePage = consolePageRegistry[activePage];
  const agentContent = route.agentId !== undefined && agentEditorPage !== undefined
    ? agentEditorPage(route.agentId, locale, () => navigate(createConsolePath('agents')))
    : agentsPage?.(locale, (agentId) => navigate(createAgentEditorPath(agentId)));

  return (
    <EnterpriseAdminShell
      activePage={activePage}
      onNavigate={navigateToPage}
      backendApiConfigured={backendApiConfigured}
      sessionAuthenticated={sessionAuthenticated}
      account={account}
    >
      <Suspense fallback={<PageLoading />}>
        {activePage === 'agents' && agentContent !== undefined
          ? agentContent
          : activePage === 'roles' && rolesPage !== undefined
            ? rolesPage(locale)
            : activePage === 'seats' && seatsPage !== undefined
              ? seatsPage(locale)
              : <ActivePage pageId={activePage} port={consolePort} organizationPort={organizationPort} onNavigate={navigateToPage} />}
      </Suspense>
    </EnterpriseAdminShell>
  );
}
