export interface MpRouteContribution {
  readonly id: string;
  readonly surface: "app" | "console" | "admin";
  readonly domain: string;
  readonly capability: string;
  readonly screen: string;
  readonly pagePath: string;
  readonly titleKey: string;
  readonly auth: "public" | "required";
  readonly permissionHint?: string;
  readonly miniProgram: {
    readonly rootPackage: boolean;
    readonly pagePath: string;
  };
}

export const ENTERPRISE_ADMIN_MP_ROUTES: readonly MpRouteContribution[] = [
  {
    auth: "public",
    capability: "admin",
    domain: "enterprise",
    id: "app.enterprise.admin.login",
    miniProgram: { pagePath: "pages/login/index", rootPackage: true },
    pagePath: "pages/login/index",
    screen: "login",
    surface: "app",
    titleKey: "enterprise.admin.mp.login.title",
  },
  {
    auth: "required",
    capability: "admin",
    domain: "enterprise",
    id: "app.enterprise.admin.overview",
    miniProgram: { pagePath: "pages/overview/index", rootPackage: true },
    pagePath: "pages/overview/index",
    screen: "overview",
    surface: "app",
    titleKey: "enterprise.admin.mp.overview.title",
  },
  {
    auth: "required",
    capability: "admin",
    domain: "enterprise",
    id: "app.enterprise.admin.components",
    miniProgram: { pagePath: "pages/components/index", rootPackage: true },
    pagePath: "pages/components/index",
    permissionHint: "enterprise:read",
    screen: "components",
    surface: "app",
    titleKey: "enterprise.admin.mp.components.title",
  },
  {
    auth: "required",
    capability: "admin",
    domain: "enterprise",
    id: "app.enterprise.admin.files",
    miniProgram: { pagePath: "pages/files/index", rootPackage: true },
    pagePath: "pages/files/index",
    permissionHint: "drive:write",
    screen: "files",
    surface: "app",
    titleKey: "enterprise.admin.mp.files.title",
  },
] as const;

export const ENTERPRISE_ADMIN_MP_HOME_PAGE_PATH = "pages/overview/index";
export const ENTERPRISE_ADMIN_MP_LOGIN_PAGE_PATH = "pages/login/index";

export function resolveMpRoutePagePath(routeId: string): string {
  const route = ENTERPRISE_ADMIN_MP_ROUTES.find((candidate) => candidate.id === routeId);
  if (!route) {
    throw new Error(`Unknown enterprise admin mini program route: ${routeId}`);
  }
  return route.pagePath;
}
