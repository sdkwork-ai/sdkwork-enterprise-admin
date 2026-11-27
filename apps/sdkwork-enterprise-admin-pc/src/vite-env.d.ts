/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_SDKWORK_API_BASE_URL?: string;
  readonly VITE_SDKWORK_DEPLOYMENT_PROFILE?: string;
  readonly VITE_SDKWORK_ENVIRONMENT?: string;
  readonly VITE_SDKWORK_PROFILE_ID?: string;
  readonly VITE_SDKWORK_RUNTIME_TARGET?: string;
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
