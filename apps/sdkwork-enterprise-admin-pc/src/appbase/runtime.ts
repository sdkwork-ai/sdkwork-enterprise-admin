export interface AppRuntimeEnvironment {
  readonly appCode: string;
  readonly architecture: string;
  readonly profile: string;
  readonly environment: string;
  readonly apiBaseUrl: string | null;
  readonly backendApiBaseUrl: string | null;
}

function normalized(value: string | undefined): string {
  return typeof value === 'string' ? value.trim() : '';
}

export function readAppRuntimeEnvironment(
  env: ImportMetaEnv = import.meta.env,
): AppRuntimeEnvironment {
  const apiBaseUrl = normalized(env.VITE_SDKWORK_API_BASE_URL);
  const backendApiBaseUrl = normalized(env.VITE_SDKWORK_BACKEND_API_BASE_URL);
  return {
    appCode: 'sdkwork-enterprise-admin',
    architecture: 'pc',
    profile: normalized(env.VITE_SDKWORK_DEPLOYMENT_PROFILE) || normalized(env.MODE) || 'standalone',
    environment: normalized(env.VITE_SDKWORK_ENVIRONMENT) || normalized(env.MODE) || 'development',
    apiBaseUrl: apiBaseUrl.length > 0 ? apiBaseUrl : null,
    backendApiBaseUrl: backendApiBaseUrl.length > 0 ? backendApiBaseUrl : null,
  };
}

export function describeRuntime(env: AppRuntimeEnvironment): string {
  return [
    env.appCode,
    env.architecture,
    env.profile,
    env.environment,
    env.apiBaseUrl ? 'api-configured' : 'api-unconfigured',
    env.backendApiBaseUrl ? 'backend-api-configured' : 'backend-api-unconfigured',
  ].join(' · ');
}

export function toIamEnvironment(environment: string): 'dev' | 'test' | 'prod' {
  if (environment === 'prod' || environment === 'production') return 'prod';
  if (environment === 'test' || environment === 'staging' || environment === 'demo') return 'test';
  if (environment === 'dev' || environment === 'development') return 'dev';
  throw new Error(`Unsupported enterprise-admin IAM environment: ${environment}`);
}

export interface AppBrandIdentity {
  readonly brandName: string;
  readonly brandNames: Readonly<Record<string, string>>;
}

export function readAppBrandIdentity(
  env: ImportMetaEnv = import.meta.env,
): AppBrandIdentity | undefined {
  const brandName = normalized(env.VITE_SDKWORK_BRAND_NAME);
  const locales = normalized(env.VITE_SDKWORK_OEM_LOCALES)
    .split(';')
    .map((locale) => locale.trim())
    .filter((locale) => locale.length > 0);
  const envRecord = env as unknown as Record<string, string | undefined>;
  const brandNames: Record<string, string> = {};
  for (const locale of locales) {
    const token = locale.toUpperCase().replace(/-/gu, '_');
    const localizedName = normalized(envRecord[`VITE_SDKWORK_BRAND_NAME_${token}`]);
    if (localizedName.length > 0) {
      brandNames[locale] = localizedName;
    }
  }
  const fallbackName = locales.map((locale) => brandNames[locale]).find((name) => name !== undefined);
  const resolvedBrandName = brandName.length > 0 ? brandName : fallbackName;
  if (resolvedBrandName === undefined) {
    return undefined;
  }
  return { brandName: resolvedBrandName, brandNames };
}
