export type H5DeploymentProfile = 'standalone' | 'cloud';
export type H5Environment = 'development' | 'test' | 'staging' | 'demo' | 'production';
export type H5RuntimeTarget = 'browser';
export type H5BrowserOriginMode = 'same-origin' | 'cross-origin';

export interface H5RuntimeConfig {
  readonly apiBaseUrl: string;
  readonly deploymentProfile: H5DeploymentProfile;
  readonly environment: H5Environment;
  readonly profileId: string;
  readonly runtimeTarget: H5RuntimeTarget;
  readonly browserOriginMode: H5BrowserOriginMode;
  readonly brandName?: string;
  readonly brandNames?: Readonly<Record<string, string>>;
}

export interface H5BrandIdentity {
  readonly brandName?: string;
  readonly brandNames?: Readonly<Record<string, string>>;
}

export const H5_DEFAULT_BRAND_NAME = 'Enterprise Admin';

function findLocalizedH5BrandName(
  brand: H5BrandIdentity | undefined,
  locale: string | undefined,
): string | null {
  const normalized = locale?.trim().toLowerCase() ?? '';
  if (normalized.length === 0) return null;
  const entries = Object.entries(brand?.brandNames ?? {});
  const exact = entries.find(([key]) => key.toLowerCase() === normalized);
  if (exact !== undefined && exact[1].trim().length > 0) {
    return exact[1].trim();
  }
  const language = normalized.split('-')[0];
  const languageMatch = entries.find(
    ([key, value]) => key.toLowerCase().split('-')[0] === language && value.trim().length > 0,
  );
  return languageMatch !== undefined ? languageMatch[1].trim() : null;
}

export function resolveH5BrandName(
  brand: H5BrandIdentity | undefined,
  locale: string | undefined,
): string {
  return findLocalizedH5BrandName(brand, locale)
    ?? (brand?.brandName?.trim() || H5_DEFAULT_BRAND_NAME);
}

/**
 * Resolves the localized brand name from a browser/OS language preference
 * list (`navigator.languages`): the first entry with a localized brand wins;
 * otherwise the base brand name (or the default) applies.
 */
export function resolveH5BrandNameForLanguages(
  brand: H5BrandIdentity | undefined,
  languages: readonly (string | null | undefined)[] | null | undefined,
): string {
  for (const locale of languages ?? []) {
    const resolved = findLocalizedH5BrandName(brand, locale ?? undefined);
    if (resolved !== null) return resolved;
  }
  return brand?.brandName?.trim() || H5_DEFAULT_BRAND_NAME;
}

export interface H5RuntimeEnvironment {
  readonly VITE_SDKWORK_API_BASE_URL?: string | undefined;
  readonly VITE_SDKWORK_DEPLOYMENT_PROFILE?: string | undefined;
  readonly VITE_SDKWORK_ENVIRONMENT?: string | undefined;
  readonly VITE_SDKWORK_PROFILE_ID?: string | undefined;
  readonly VITE_SDKWORK_RUNTIME_TARGET?: string | undefined;
  readonly VITE_SDKWORK_OEM?: string | undefined;
  readonly VITE_SDKWORK_BRAND_NAME?: string | undefined;
  readonly VITE_SDKWORK_OEM_LOCALES?: string | undefined;
}

export type H5ConfigurationErrorCode =
  | 'missing-runtime-value'
  | 'invalid-runtime-value'
  | 'profile-mismatch';

export class H5ConfigurationError extends Error {
  readonly code: H5ConfigurationErrorCode;

  constructor(code: H5ConfigurationErrorCode, message: string) {
    super(message);
    this.name = 'H5ConfigurationError';
    this.code = code;
  }
}

function requiredValue(
  environment: H5RuntimeEnvironment,
  key: keyof H5RuntimeEnvironment,
): string {
  const value = environment[key]?.trim();
  if (!value) {
    throw new H5ConfigurationError('missing-runtime-value', `Enterprise Admin H5 requires ${key}.`);
  }
  return value;
}

function parseDeploymentProfile(value: string): H5DeploymentProfile {
  switch (value) {
    case 'standalone':
    case 'cloud':
      return value;
    default:
      throw new H5ConfigurationError('invalid-runtime-value', `Unsupported H5 deployment profile: ${value}.`);
  }
}

function parseEnvironment(value: string): H5Environment {
  switch (value) {
    case 'development':
    case 'test':
    case 'staging':
    case 'demo':
    case 'production':
      return value;
    default:
      throw new H5ConfigurationError('invalid-runtime-value', `Unsupported H5 environment: ${value}.`);
  }
}

function validateApiBaseUrl(value: string, deploymentProfile: H5DeploymentProfile): string {
  if (deploymentProfile === 'standalone') {
    if (!value.startsWith('/') || value.startsWith('//')) {
      throw new H5ConfigurationError(
        'invalid-runtime-value',
        'Standalone H5 SDK traffic must use a same-origin root-relative base URL.',
      );
    }
    return value;
  }

  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new H5ConfigurationError('invalid-runtime-value', 'Cloud H5 SDK traffic requires an absolute HTTP(S) base URL.');
  }
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) {
    throw new H5ConfigurationError('invalid-runtime-value', 'Cloud H5 SDK traffic requires an HTTP(S) URL without credentials.');
  }
  return value;
}

export function readH5RuntimeConfig(environment: H5RuntimeEnvironment): H5RuntimeConfig {
  const deploymentProfile = parseDeploymentProfile(
    requiredValue(environment, 'VITE_SDKWORK_DEPLOYMENT_PROFILE'),
  );
  const runtimeEnvironment = parseEnvironment(requiredValue(environment, 'VITE_SDKWORK_ENVIRONMENT'));
  const profileId = requiredValue(environment, 'VITE_SDKWORK_PROFILE_ID');
  const expectedProfileId = `${deploymentProfile}.${runtimeEnvironment}`;
  if (profileId !== expectedProfileId) {
    throw new H5ConfigurationError('profile-mismatch', `H5 profile identity must be ${expectedProfileId}.`);
  }

  const runtimeTarget = requiredValue(environment, 'VITE_SDKWORK_RUNTIME_TARGET');
  if (runtimeTarget !== 'browser') {
    throw new H5ConfigurationError('invalid-runtime-value', 'This H5 surface supports only the browser runtime target.');
  }

  const apiBaseUrl = validateApiBaseUrl(
    requiredValue(environment, 'VITE_SDKWORK_API_BASE_URL'),
    deploymentProfile,
  );

  const brandName = environment.VITE_SDKWORK_BRAND_NAME?.trim() || undefined;
  const brandNames: Record<string, string> = {};
  const envRecord = environment as unknown as Record<string, string | undefined>;
  for (const locale of (environment.VITE_SDKWORK_OEM_LOCALES ?? '')
    .split(';')
    .map((value) => value.trim())
    .filter((value) => value.length > 0)) {
    const token = locale.toUpperCase().replace(/-/gu, '_');
    const localizedName = envRecord[`VITE_SDKWORK_BRAND_NAME_${token}`]?.trim();
    if (localizedName) {
      brandNames[locale] = localizedName;
    }
  }

  return {
    apiBaseUrl,
    deploymentProfile,
    environment: runtimeEnvironment,
    profileId,
    runtimeTarget,
    browserOriginMode: deploymentProfile === 'standalone' ? 'same-origin' : 'cross-origin',
    ...(brandName === undefined ? {} : { brandName }),
    ...(Object.keys(brandNames).length === 0 ? {} : { brandNames }),
  };
}
