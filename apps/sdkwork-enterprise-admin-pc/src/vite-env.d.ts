/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_SDKWORK_API_BASE_URL?: string;
  readonly VITE_SDKWORK_DEPLOYMENT_PROFILE?: string;
  readonly VITE_SDKWORK_ENVIRONMENT?: string;
  readonly VITE_SDKWORK_PROFILE_ID?: string;
  readonly VITE_SDKWORK_RUNTIME_TARGET?: string;
  readonly VITE_SDKWORK_OEM?: string;
  readonly VITE_SDKWORK_BRAND_NAME?: string;
  readonly VITE_SDKWORK_VENDOR_NAME?: string;
  readonly VITE_SDKWORK_PRIMARY_DOMAIN?: string;
  readonly VITE_SDKWORK_OEM_LOCALES?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}

declare module '*vite-runtime-profile.mjs' {
  export function resolveViteRuntimeProfile(
    mode: string | undefined,
    processEnv?: NodeJS.ProcessEnv,
  ): {
    deploymentProfile: 'standalone' | 'cloud';
    environment: 'development' | 'test' | 'staging' | 'demo' | 'production';
    profileId: string;
  };
}

declare module '*browser-dist-layout.mjs' {
  export function resolveBrowserDistOutDir(
    environment: string,
    deploymentProfile: string,
    processEnv?: NodeJS.ProcessEnv,
  ): string;
}

declare module 'virtual:oem-branding' {
  export const brandLogoUrl: string | undefined;
  export const brandLogoOem: string | undefined;
}

declare module '*oem-branding.mjs' {
  export const OEM_BRAND_LOGO_URL: string;
  export function resolveOemBranding(
    rootDir: string,
    oemKey: string,
  ): { oem: string; logoSource: string; logoBytes: Buffer; logoUrl: string } | null;
  export function createOemBrandingVitePlugin(options: {
    readonly rootDir: string;
    readonly oemKey?: string;
  }): import('vite').Plugin;
}

declare module '*vite-performance.mjs' {
  export function precompressStaticOutput(outDir: string): number;
  export function createStaticChunkCycleGuardPlugin(): import('vite').Plugin;
  export function createHtmlBootPlugin(options?: {
    readonly runtimeEnvPath?: string;
  }): import('vite').Plugin;
  export function createPerformanceDeliveryGatePlugin(options: {
    readonly outDir: string;
    readonly html?: string;
    readonly pageClass: string;
  }): import('vite').Plugin;
}
