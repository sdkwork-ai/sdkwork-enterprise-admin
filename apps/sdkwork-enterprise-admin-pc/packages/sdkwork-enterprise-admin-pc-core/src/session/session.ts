import { createTokenManager } from '@sdkwork/sdk-common';

const listeners = new Set<() => void>();

function emitSessionChange(): void {
  for (const listener of listeners) listener();
}

export const sessionTokenManager = createTokenManager(undefined, {
  onTokenSet: emitSessionChange,
  onTokenCleared: emitSessionChange,
  onTokenExpired: emitSessionChange,
  onTokenInvalid: emitSessionChange,
});

export function subscribeSession(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function getSessionSnapshot(): boolean {
  return sessionTokenManager.hasAccessToken()
    && sessionTokenManager.hasAuthToken()
    && !sessionTokenManager.isExpired();
}
