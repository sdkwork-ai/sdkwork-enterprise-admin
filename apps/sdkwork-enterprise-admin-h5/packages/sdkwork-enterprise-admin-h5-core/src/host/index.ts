export interface H5HostEnvironment {
  readonly browser: boolean;
  readonly localStorageAvailable: boolean;
}

export function readH5HostEnvironment(): H5HostEnvironment {
  return {
    browser: typeof globalThis.window !== 'undefined',
    localStorageAvailable: typeof globalThis.localStorage !== 'undefined',
  };
}
