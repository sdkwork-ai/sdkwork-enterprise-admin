import type { ConsolePageId } from './navigation.ts';

export type WorkspaceDensity = 'comfortable' | 'compact';
export type WorkspacePreferenceErrorCode = 'UNAVAILABLE' | 'NETWORK' | 'SERVER' | 'VALIDATION' | 'PERMISSION';
export type WorkspacePreferenceStatus = 'loading' | 'ready' | 'error';

export interface WorkspaceRecentPage {
  readonly pageId: ConsolePageId;
  readonly visitedAt: string;
}

export interface WorkspacePreferences {
  readonly favoritePages: readonly ConsolePageId[];
  readonly recentPages: readonly WorkspaceRecentPage[];
  readonly density: WorkspaceDensity;
}

export interface WorkspacePreferenceController {
  readonly status: WorkspacePreferenceStatus;
  readonly errorCode: WorkspacePreferenceErrorCode | null;
  readonly preferences: WorkspacePreferences;
  readonly saving: boolean;
  retry(): void;
  update(updater: (current: WorkspacePreferences) => WorkspacePreferences): Promise<boolean>;
  recordVisit(pageId: ConsolePageId): void;
}
