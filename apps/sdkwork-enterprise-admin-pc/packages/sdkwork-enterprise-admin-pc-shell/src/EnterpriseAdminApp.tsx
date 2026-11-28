import { Suspense, useEffect, useState, type ReactNode } from 'react';
import {
  createConsoleHash,
  parseConsoleRoute,
  type ConsolePageId,
  type ConsolePort,
  type OrganizationPort,
  type DriveUploadPort,
  type EnterpriseAdminRuntimeStatus,
  type ConsoleLocale,
} from '@sdkwork/enterprise-admin-pc-core';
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
  readonly consolePort: ConsolePort;
  readonly organizationPort: OrganizationPort;
  readonly rolesPage?: (locale: ConsoleLocale) => ReactNode;
  readonly seatsPage?: (locale: ConsoleLocale) => ReactNode;
  readonly agentsPage?: (locale: ConsoleLocale) => ReactNode;
  readonly agentEditorPage?: (agentId: string, locale: ConsoleLocale) => ReactNode;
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

function EnterpriseAdminAppContent({ runtime, sessionAuthenticated, consolePort, organizationPort, rolesPage, seatsPage, agentsPage, agentEditorPage }: EnterpriseAdminAppProps) {
  const { locale } = useConsoleLocale();
  const [route, setRoute] = useState(() => parseConsoleRoute(window.location.hash));
  const activePage = route.pageId;
  const backendApiConfigured = runtime.components.some(
    (component) => component.id === 'iam-backend' && component.availability === 'ready',
  );
  useEffect(() => {
    const handleHashChange = (): void => setRoute(parseConsoleRoute(window.location.hash));
    window.addEventListener('hashchange', handleHashChange);
    return () => window.removeEventListener('hashchange', handleHashChange);
  }, []);

  const navigate = (pageId: ConsolePageId): void => {
    const hash = createConsoleHash(pageId);
    if (window.location.hash === hash) {
      setRoute({ pageId });
      return;
    }
    window.location.hash = hash;
  };

  const ActivePage = consolePageRegistry[activePage];
  const agentContent = route.agentId !== undefined && agentEditorPage !== undefined
    ? agentEditorPage(route.agentId, locale)
    : agentsPage?.(locale);

  return (
    <EnterpriseAdminShell
      activePage={activePage}
      onNavigate={navigate}
      backendApiConfigured={backendApiConfigured}
      sessionAuthenticated={sessionAuthenticated}
    >
      <Suspense fallback={<PageLoading />}>
        {activePage === 'agents' && agentContent !== undefined
          ? agentContent
          : activePage === 'roles' && rolesPage !== undefined
            ? rolesPage(locale)
            : activePage === 'seats' && seatsPage !== undefined
              ? seatsPage(locale)
              : <ActivePage pageId={activePage} port={consolePort} organizationPort={organizationPort} onNavigate={navigate} />}
      </Suspense>
    </EnterpriseAdminShell>
  );
}
