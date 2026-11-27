export interface H5SdkRegistryEntry {
  readonly name: string;
  readonly packageName: string;
  readonly surface: 'app-api';
  readonly credentialMode: 'authenticated-app-api';
}

export interface H5ModuleRegistryEntry {
  readonly id: string;
  readonly titleKey: string;
}

export interface H5HostRegistryEntry {
  readonly name: string;
  readonly available: boolean;
}

export function createH5SdkRegistry(entries: readonly H5SdkRegistryEntry[]): ReadonlyMap<string, H5SdkRegistryEntry> {
  return new Map(entries.map((entry) => [entry.name, entry]));
}

export function createH5ModuleRegistry(entries: readonly H5ModuleRegistryEntry[]): ReadonlyMap<string, H5ModuleRegistryEntry> {
  return new Map(entries.map((entry) => [entry.id, entry]));
}

export function createH5HostRegistry(entries: readonly H5HostRegistryEntry[]): ReadonlyMap<string, H5HostRegistryEntry> {
  return new Map(entries.map((entry) => [entry.name, entry]));
}
