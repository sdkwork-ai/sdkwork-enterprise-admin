export type H5RouteTab = 'overview' | 'components' | 'files';

export interface H5RouteContribution {
  readonly id: string;
  readonly path: string;
  readonly titleKey: string;
  readonly permissionHint?: string;
  readonly tab: H5RouteTab;
}

export const ENTERPRISE_ADMIN_H5_ROUTES: readonly H5RouteContribution[] = [
  {
    id: 'h5.enterprise.admin.overview',
    path: '/overview',
    titleKey: 'enterprise.admin.h5.overview.title',
    tab: 'overview',
  },
  {
    id: 'h5.enterprise.admin.components',
    path: '/components',
    titleKey: 'enterprise.admin.h5.components.title',
    tab: 'components',
  },
  {
    id: 'h5.enterprise.admin.files',
    path: '/files',
    titleKey: 'enterprise.admin.h5.files.title',
    tab: 'files',
  },
] as const;

export function resolveH5RouteTab(pathname: string): H5RouteTab {
  return ENTERPRISE_ADMIN_H5_ROUTES.find((route) => route.path === pathname)?.tab ?? 'overview';
}

export function resolveH5RoutePath(tab: H5RouteTab): string {
  const route = ENTERPRISE_ADMIN_H5_ROUTES.find((candidate) => candidate.tab === tab);
  if (route === undefined) throw new Error(`Unsupported enterprise-admin H5 route: ${tab}`);
  return route.path;
}

export interface H5RouteBrowser {
  readonly location: {
    readonly pathname: string;
  };
  readonly history: {
    pushState(data: unknown, unused: string, url?: string | URL | null): void;
    replaceState(data: unknown, unused: string, url?: string | URL | null): void;
  };
  addEventListener(type: 'popstate', listener: () => void): void;
  removeEventListener(type: 'popstate', listener: () => void): void;
}

export interface H5RouteController {
  getSnapshot(): H5RouteTab;
  subscribe(listener: () => void): () => void;
  navigate(tab: H5RouteTab): void;
  connect(): void;
  disconnect(): void;
}

export function createH5RouteController(browser: H5RouteBrowser): H5RouteController {
  let snapshot = resolveH5RouteTab(browser.location.pathname);
  let connected = false;
  const listeners = new Set<() => void>();

  const publish = (next: H5RouteTab): void => {
    if (snapshot === next) return;
    snapshot = next;
    for (const listener of listeners) listener();
  };

  const restoreRoute = (): void => {
    const knownPath = ENTERPRISE_ADMIN_H5_ROUTES.some((route) => route.path === browser.location.pathname);
    if (!knownPath) browser.history.replaceState(null, '', resolveH5RoutePath('overview'));
    publish(resolveH5RouteTab(browser.location.pathname));
  };

  const handlePopState = (): void => restoreRoute();

  return {
    getSnapshot: () => snapshot,
    subscribe: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    navigate: (tab) => {
      const path = resolveH5RoutePath(tab);
      if (tab === snapshot && browser.location.pathname === path) return;
      browser.history.pushState(null, '', path);
      publish(tab);
    },
    connect: () => {
      if (connected) return;
      browser.addEventListener('popstate', handlePopState);
      connected = true;
      restoreRoute();
    },
    disconnect: () => {
      if (!connected) return;
      browser.removeEventListener('popstate', handlePopState);
      connected = false;
    },
  };
}
