import type { MpRuntimeEnvironment, MpRouteContribution, MpSessionService } from "@sdkwork/enterprise-admin-mp-core";

declare const require: (moduleId: string) => unknown;

interface EnterpriseAdminMpRuntimeInstance {
  readonly config: { readonly profileId: string };
  createPage(routeId: string): Record<string, unknown>;
  readonly navigation: { reLaunch(pagePath: string): void };
  readonly sessionService: MpSessionService;
}

export interface EnterpriseAdminMpRuntimeModule {
  readonly ENTERPRISE_ADMIN_MP_ROUTES: readonly MpRouteContribution[];
  bootstrapEnterpriseAdminMpRuntime(environment: MpRuntimeEnvironment): EnterpriseAdminMpRuntimeInstance;
  getEnterpriseAdminMpRuntime(): EnterpriseAdminMpRuntimeInstance;
  resolveEnterpriseAdminMpLaunchPagePath(authenticated: boolean): string;
}

let runtimeModule: EnterpriseAdminMpRuntimeModule | undefined;

export function readEnterpriseAdminMpRuntimeModule(): EnterpriseAdminMpRuntimeModule {
  if (!runtimeModule) {
    runtimeModule = require("../runtime/enterprise-admin-app.js") as EnterpriseAdminMpRuntimeModule;
  }
  return runtimeModule;
}
