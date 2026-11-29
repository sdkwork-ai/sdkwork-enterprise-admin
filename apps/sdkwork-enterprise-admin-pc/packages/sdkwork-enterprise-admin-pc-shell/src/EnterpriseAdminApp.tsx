import { Suspense, useEffect, useState, type ReactNode } from 'react';
import {
  createAgentEditorPath,
  createConsolePath,
  parseConsoleRoute,
  type ConsolePageId,
  type ConsolePort,
  type ConsoleRoute,
  type OrganizationPort,
  type DriveUploadPort,
  type EnterpriseAdminRuntimeStatus,
  type ConsoleLocale,
} from '@sdkwork/enterprise-admin-pc-core';
import type { EnterpriseAdminAccount } from './account.js';
import type { ConsoleBrandIdentity } from './brand.js';
import { EnterpriseAdminShell } from './EnterpriseAdminShell.js';
import { ConsoleThemeProvider } from './components/ConsoleThemeContext.js';
import { ConsoleLocaleProvider, useConsoleLocale } from './components/ConsoleLocaleContext.js';
import { PageLoading } from './components/PageLoading.js';
import { consolePageRegistry } from './pageRegistry.js';
import './styles.css';

export interface ConsolePageRenderContext {
  readonly locale: ConsoleLocale;
  readonly route: ConsoleRoute;
  readonly onNavigate: (pageId: ConsolePageId) => void;
  readonly onOpenAgent: (agentId: string) => void;
}

export type ConsolePageRenderer = (context: ConsolePageRenderContext) => ReactNode;

export interface EnterpriseAdminAppProps {
  readonly runtime: EnterpriseAdminRuntimeStatus;
  readonly uploadPort: DriveUploadPort | null;
  readonly sessionAuthenticated: boolean;
  readonly account: EnterpriseAdminAccount;
  readonly brand?: ConsoleBrandIdentity;
  readonly consolePort: ConsolePort;
  readonly organizationPort: OrganizationPort;
  /**
   * Injected renderers for pages whose business logic lives in a client admin
   * package. Unmapped pages fall back to the generic console page registry.
   */
  readonly pageRenderers?: Partial<Record<ConsolePageId, ConsolePageRenderer>>;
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

function EnterpriseAdminAppContent({ runtime, sessionAuthenticated, account, brand, consolePort, organizationPort, pageRenderers }: EnterpriseAdminAppProps) {
  const { locale } = useConsoleLocale();
  const [route, setRoute] = useState<ConsoleRoute>(() => parseConsoleRoute(getCurrentConsolePath()));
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
  const openAgent = (agentId: string): void => navigate(createAgentEditorPath(agentId));

  const ActivePage = consolePageRegistry[activePage];
  const renderer = pageRenderers?.[activePage];
  const pageContent = renderer === undefined
    ? <ActivePage pageId={activePage} port={consolePort} organizationPort={organizationPort} runtime={runtime} onNavigate={navigateToPage} />
    : renderer({ locale, route, onNavigate: navigateToPage, onOpenAgent: openAgent });

  return (
    <EnterpriseAdminShell
      activePage={activePage}
      onNavigate={navigateToPage}
      backendApiConfigured={backendApiConfigured}
      sessionAuthenticated={sessionAuthenticated}
      account={account}
      {...(brand === undefined ? {} : { brand })}
    >
      <Suspense fallback={<PageLoading />}>
        {pageContent}
      </Suspense>
    </EnterpriseAdminShell>
  );
}
