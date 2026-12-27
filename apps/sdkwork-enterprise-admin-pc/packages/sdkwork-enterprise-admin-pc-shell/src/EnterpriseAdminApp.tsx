import { Suspense, useEffect, useMemo, useState, type ReactNode } from 'react';
import {
  canonicalizeConsolePath,
  createAgentEditorPath,
  createConsolePath,
  createExpertEditorPath,
  createMemoryDetailPath,
  parseConsoleRoute,
  type ConsolePageId,
  type ConsolePort,
  type ConsoleRoute,
  type OrganizationPort,
  type DriveUploadPort,
  type EnterpriseAdminRuntimeStatus,
  type ConsoleLocale,
  type ConsoleMenuVisibilityController,
  type ConsoleMenuVisibilityPolicy,
  type WorkspacePreferenceController,
} from '@sdkwork/enterprise-admin-pc-core';
import {
  CONSOLE_MENU_HIDDEN_PAGE_IDS,
  resolveConsoleNavigationVisibility,
  resolveConsolePageAccess,
} from '@sdkwork/enterprise-admin-pc-core';
import type { EnterpriseAdminAccount } from './account.js';
import type { ConsoleBrandIdentity } from './brand.js';
import { EnterpriseAdminShell } from './EnterpriseAdminShell.js';
import { ConsoleThemeProvider } from './components/ConsoleThemeContext.js';
import { ConsoleLocaleProvider, useConsoleLocale } from './components/ConsoleLocaleContext.js';
import { PageLoading } from './components/PageLoading.js';
import { UnavailablePage } from './components/UnavailablePage.js';
import { ConsoleToastViewport } from './components/ConsoleToastViewport.js';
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
  readonly onOpenExpert: (agentId: string) => void;
  readonly onOpenMemory: (spaceId: string, memoryId: string) => void;
  /** Pages the current account may open (`allowed` access only). */
  readonly availablePages: readonly { readonly id: ConsolePageId; readonly label: string }[];
  /** Every menu-visible localized navigation page with its group, for configuration UIs. */
  readonly navigationPages: readonly {
    readonly id: ConsolePageId;
    readonly label: string;
    readonly groupId: string;
    readonly groupLabel: string;
  }[];
  readonly preferences: WorkspacePreferenceController;
  /** Menu-visibility controller when the composition root provides one. */
  readonly menuVisibility?: ConsoleMenuVisibilityController;
}

export type ConsolePageRenderer = (context: ConsolePageRenderContext) => ReactNode;

export interface EnterpriseAdminAppProps {
  readonly runtime: EnterpriseAdminRuntimeStatus;
  readonly uploadPort: DriveUploadPort | null;
  readonly account: EnterpriseAdminAccount;
  readonly preferences: WorkspacePreferenceController;
  readonly brand?: ConsoleBrandIdentity;
  readonly consolePort: ConsolePort;
  readonly organizationPort: OrganizationPort;
  readonly pageRenderers?: Partial<Record<ConsolePageId, ConsolePageRenderer>>;
  /**
   * Pages whose owning operations are bound to one non-zero organization.
   * A TENANT (personal) session cannot satisfy them; the console renders an
   * honest organization-login-required state instead of an empty success.
   */
  readonly organizationRequiredPages?: readonly ConsolePageId[];
  /** Effective menu-visibility policy; defaults to locked-visible. */
  readonly menuVisibilityPolicy?: ConsoleMenuVisibilityPolicy;
  /** Menu-visibility controller handed to configuration pages. */
  readonly menuVisibilityController?: ConsoleMenuVisibilityController;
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

function EnterpriseAdminAppContent({ runtime, account, preferences, brand, consolePort, organizationPort, pageRenderers, organizationRequiredPages, menuVisibilityPolicy, menuVisibilityController }: EnterpriseAdminAppProps) {
  const { locale } = useConsoleLocale();
  const common = locale === 'zh-CN' ? shellCommonZhCn : shellCommonEnUs;
  const [route, setRoute] = useState<ConsoleRoute>(() => parseConsoleRoute(getCurrentConsolePath()));
  const authorization = account.authorization;
  const pageAccess = resolveConsolePageAccess(
    authorization,
    route.pageId,
    ...(menuVisibilityPolicy === undefined ? [] : [menuVisibilityPolicy] as const),
  );
  const authorized = pageAccess === 'allowed';
  const activePage = route.pageId;

  useEffect(() => {
    const handlePopState = (): void => setRoute(parseConsoleRoute(getCurrentConsolePath()));
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  // Legacy page-id URLs (for example `/buddy-apps`) render their canonical
  // page, so make the address bar agree without adding a history entry.
  useEffect(() => {
    const hash = window.location.hash;
    if (hash.startsWith('#/')) {
      const legacyPath = hash.slice(1);
      const canonicalPath = canonicalizeConsolePath(legacyPath);
      if (canonicalPath !== legacyPath) window.history.replaceState(null, '', `#${canonicalPath}`);
      return;
    }
    const currentPath = `${window.location.pathname}${window.location.search}`;
    const canonicalPath = canonicalizeConsolePath(currentPath);
    if (canonicalPath !== currentPath) window.history.replaceState(null, '', canonicalPath);
  }, [route.pageId]);

  useEffect(() => {
    if (authorized && activePage !== 'workspace') preferences.recordVisit(activePage);
  }, [activePage, authorized, preferences.recordVisit, preferences.status]);

  const navigate = (path: string): void => {
    if (getCurrentConsolePath() === path) {
      setRoute(parseConsoleRoute(path));
      return;
    }
    window.history.pushState(null, '', path);
    setRoute(parseConsoleRoute(path));
  };

  // Navigation stays available for every page: the sidebar always lists the
  // full menu, and an unauthorized target renders the access-denied state in
  // the content pane instead of being hidden or silently redirected away.
  const navigateToPage = (pageId: ConsolePageId): void => {
    navigate(createConsolePath(pageId));
  };
  const openAgent = (agentId: string): void => {
    const agentsAccess = resolveConsolePageAccess(
      authorization,
      'agents',
      ...(menuVisibilityPolicy === undefined ? [] : [menuVisibilityPolicy] as const),
    );
    if (agentsAccess === 'allowed') navigate(createAgentEditorPath(agentId));
  };
  const openExpert = (agentId: string): void => {
    const expertsAccess = resolveConsolePageAccess(
      authorization,
      'experts',
      ...(menuVisibilityPolicy === undefined ? [] : [menuVisibilityPolicy] as const),
    );
    if (expertsAccess === 'allowed') navigate(createExpertEditorPath(agentId));
  };
  const openMemory = (spaceId: string, memoryId: string): void => {
    const memoriesAccess = resolveConsolePageAccess(
      authorization,
      'memories',
      ...(menuVisibilityPolicy === undefined ? [] : [menuVisibilityPolicy] as const),
    );
    if (memoriesAccess === 'allowed') navigate(createMemoryDetailPath(spaceId, memoryId));
  };
  const density = preferences.status === 'ready' ? preferences.preferences.density : 'comfortable';
  const localizedNavigation = useMemo(() => localizeConsoleNavigation(locale), [locale]);
  const availablePages = useMemo(() => resolveConsoleNavigationVisibility(
    localizedNavigation,
    authorization,
    ...(menuVisibilityPolicy === undefined ? [] : [menuVisibilityPolicy] as const),
  ).flatMap((group) => group.entries)
    .filter((entry) => entry.access === 'allowed')
    .map((entry) => ({ id: entry.entry.id, label: entry.entry.label })), [authorization, localizedNavigation, menuVisibilityPolicy]);
  const navigationPages = useMemo(() => localizedNavigation.flatMap((group) => group.children
    .filter((entry) => !CONSOLE_MENU_HIDDEN_PAGE_IDS.has(entry.id))
    .map((entry) => ({
      id: entry.id,
      label: entry.label,
      groupId: group.id,
      groupLabel: group.label,
    }))), [localizedNavigation]);

  const ActivePage = consolePageRegistry[activePage];
  const renderer = pageRenderers?.[activePage];
  const organizationRequired = authorized && organizationRequiredPages?.includes(activePage) === true;
  const activePageLabel = localizedNavigation
    .flatMap((group) => group.children)
    .find((entry) => entry.id === activePage)?.label ?? activePage;
  const pageContent = organizationRequired
    ? <UnavailablePage title={activePageLabel} reason="organization-required" />
    : !authorized
    ? <section className="ea-page-stack" role="alert"><h1>{common.accessDenied}</h1><p>{common.accessDeniedHint}</p></section>
    : ActivePage === undefined
      ? <section className="ea-page-stack" role="alert"><h1>{common.noAccess}</h1><p>{common.noAccessHint}</p></section>
      : renderer === undefined
        ? <ActivePage pageId={activePage} port={consolePort} organizationPort={organizationPort} runtime={runtime} onNavigate={navigateToPage} />
        : renderer({
          locale,
          route,
          onNavigate: navigateToPage,
          onOpenAgent: openAgent,
          onOpenExpert: openExpert,
          onOpenMemory: openMemory,
          availablePages,
          navigationPages,
          preferences,
          ...(menuVisibilityController === undefined ? {} : { menuVisibility: menuVisibilityController }),
        });

  return (
    <EnterpriseAdminShell
      activePage={activePage}
      onNavigate={navigateToPage}
      account={account}
      density={density}
      routeKey={`${route.pageId}:${route.agentId ?? ''}:${route.memorySpaceId ?? ''}:${route.memoryId ?? ''}`}
      {...(brand === undefined ? {} : { brand })}
      {...(menuVisibilityPolicy === undefined ? {} : { menuVisibilityPolicy })}
    >
      <Suspense fallback={<PageLoading />}>{pageContent}</Suspense>
      <ConsoleToastViewport closeLabel={common.close} />
    </EnterpriseAdminShell>
  );
}
