import { isBlank } from '@sdkwork/utils/string';

export type RuntimeAvailability = 'ready' | 'unconfigured' | 'unavailable';

export interface RuntimeComponentStatus {
  readonly id: string;
  readonly label: string;
  readonly availability: RuntimeAvailability;
  readonly detail: string;
}

export interface EnterpriseAdminRuntimeStatus {
  readonly profile: string;
  readonly environment: string;
  readonly apiBaseUrl: string | null;
  readonly components: readonly RuntimeComponentStatus[];
}

export function normalizeOptionalText(value: string | null | undefined): string | null {
  if (typeof value !== 'string' || isBlank(value)) return null;
  return value.trim();
}

export function createRuntimeComponentStatus(input: {
  readonly id: string;
  readonly label: string;
  readonly available: boolean;
  readonly configuredDetail: string;
  readonly unconfiguredDetail: string;
}): RuntimeComponentStatus {
  return {
    id: input.id,
    label: input.label,
    availability: input.available ? 'ready' : 'unconfigured',
    detail: input.available ? input.configuredDetail : input.unconfiguredDetail,
  };
}

export function hasReadyRuntime(status: EnterpriseAdminRuntimeStatus): boolean {
  return status.apiBaseUrl !== null && status.components.every((component) => component.availability === 'ready');
}
