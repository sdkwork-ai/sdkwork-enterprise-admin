import { Suspense, useEffect, useMemo, useState, type ReactNode } from 'react';
import {
  consoleNavigation,
  createAgentEditorPath,
  createConsolePath,
  isConsolePageAuthorized,
  parseConsoleRoute,
  type ConsolePageId,
  type ConsolePort,
  type ConsoleRoute,
  type OrganizationPort,
  type DriveUploadPort,
  type EnterpriseAdminRuntimeStatus,
  type ConsoleLocale,
  type WorkspacePreferenceController,
} from '@sdkwork/enterprise-admin-pc-core';
import type { EnterpriseAdminAccount } from './account.js';
import type { ConsoleBrandIdentity } from './brand.js';
import { EnterpriseAdminShell } from './EnterpriseAdminShell.js';
import { ConsoleThemeProvider } from './components/ConsoleThemeContext.js';
import { ConsoleLocaleProvider, useConsoleLocale } from './components/ConsoleLocaleContext.js';
import { PageLoading } from './components/PageLoading.js';
import { consolePageRegistry } from './pageRegistry.js';
import { localizeConsoleNavigation } from './navigation.js';
import { shellCommonZhCn } from './i18n/zh-CN/enterprise/shell/common.js';
import { shellCommonEnUs } from './i18n/en-US/enterprise/shell/common.js';
import './styles.css';

export interface ConsolePageRenderContext {
  readonly locale: ConsoleLocale;
  readonly route: ConsoleRoute;
  readonly onNavigate: (pageId: ConsolePageId) => void;
  readonly onOpenAgent: (agentId: string) => void;
  readonly availablePages: readonly { readonly id: ConsolePageId; readonly label: string }[];
  readonly preferences: WorkspacePreferenceController;
}

export type ConsolePageRenderer = (context: ConsolePageRenderContext) => ReactNode;

export interface EnterpriseAdminAppProps {
  readonly runtime: EnterpriseAdminRuntimeStatus;
  readonly uploadPort: DriveUploadPort | null;
  readonly sessionAuthenticated: boolean;
  readonly account: EnterpriseAdminAccount;
  readonly preferences: WorkspacePreferenceController;
  readonly brand?: ConsoleBrandIdentity;
  readonly consolePort: ConsolePort;
  readonly organizationPort: OrganizationPort;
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

function EnterpriseAdminAppContent({ runtime, sessionAuthenticated, account, preferences, brand, consolePort, organizationPort, pageRenderers }: EnterpriseAdminAppProps) {
  const { locale } = useConsoleLocale();
  const common = locale === 'zh-CN' ? shellCommonZhCn : shellCommonEnUs;
  const [route, setRoute] = useState<ConsoleRoute>(() => parseConsoleRoute(getCurrentConsolePath()));
  const authorization = account.authorization;
  const authorized = isConsolePageAuthorized(authorization, route.pageId);
  const fallbackPage = consoleNavigation.flatMap((group) => group.children).find((entry) => isConsolePageAuthorized(authorization, entry.id))?.id;
  const activePage = authorized ? route.pageId : fallbackPage;
  const backendApiConfigured = runtime.components.some(
    (component) => component.id === 'iam-backend' && component.availability === 'ready',
  );

  useEffect(() => {
    const handlePopState = (): void => setRoute(parseConsoleRoute(getCurrentConsolePath()));
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  useEffect(() => {
    if (authorized || activePage === undefined) return;
    window.history.replaceState(null, '', createConsolePath(activePage));
    setRoute(parseConsoleRoute(getCurrentConsolePath()));
  }, [activePage, authorized]);

  useEffect(() => {
    if (activePage !== undefined && activePage !== 'workspace') preferences.recordVisit(activePage);
  }, [activePage, preferences.recordVisit, preferences.status]);

  const navigate = (path: string): void => {
    if (getCurrentConsolePath() === path) {
      setRoute(parseConsoleRoute(path));
      return;
    }
    window.history.pushState(null, '', path);
    setRoute(parseConsoleRoute(path));
  };

  const navigateToPage = (pageId: ConsolePageId): void => {
    if (isConsolePageAuthorized(authorization, pageId)) navigate(createConsolePath(pageId));
  };
  const openAgent = (agentId: string): void => {
    if (isConsolePageAuthorized(authorization, 'agents')) navigate(createAgentEditorPath(agentId));
  };
  const density = preferences.status === 'ready' ? preferences.preferences.density : 'comfortable';
  const availablePages = useMemo(() => localizeConsoleNavigation(locale).flatMap((group) => group.children)
    .filter((entry) => isConsolePageAuthorized(authorization, entry.id))
    .map((entry) => ({ id: entry.id, label: entry.label })), [authorization, locale]);

  const ActivePage = activePage === undefined ? undefined : consolePageRegistry[activePage];
  const renderer = activePage === undefined ? undefined : pageRenderers?.[activePage];
  const pageContent = activePage === undefined
    ? <section className="ea-page-stack" role="alert"><h1>{common.noAccess}</h1><p>{common.noAccessHint}</p></section>
    : ActivePage === undefined
      ? <section className="ea-page-stack" role="alert"><h1>{common.noAccess}</h1><p>{common.noAccessHint}</p></section>
      : renderer === undefined
        ? <ActivePage pageId={activePage} port={consolePort} organizationPort={organizationPort} runtime={runtime} onNavigate={navigateToPage} />
        : renderer({ locale, route: authorized ? route : { ...route, pageId: activePage }, onNavigate: navigateToPage, onOpenAgent: openAgent, availablePages, preferences });

  return (
    <EnterpriseAdminShell
      activePage={activePage ?? 'overview'}
      onNavigate={navigateToPage}
      backendApiConfigured={backendApiConfigured}
      sessionAuthenticated={sessionAuthenticated}
      account={account}
      density={density}
      {...(brand === undefined ? {} : { brand })}
    >
      <Suspense fallback={<PageLoading />}>{pageContent}</Suspense>
    </EnterpriseAdminShell>
  );
}
