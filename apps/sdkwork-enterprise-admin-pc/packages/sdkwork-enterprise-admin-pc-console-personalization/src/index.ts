export {
  createEnterpriseAdminPersonalizationService,
  defaultWorkspacePreferences,
  EnterpriseAdminPersonalizationError,
  normalizeWorkspacePreferences,
  projectWorkspacePreferences,
  recordWorkspaceVisit,
  WORKSPACE_PREFERENCE_KEY,
  WORKSPACE_PREFERENCE_NAMESPACE,
} from './services/enterpriseAdminPersonalizationService.ts';
export type {
  EnterpriseAdminPersonalizationErrorCode,
  EnterpriseAdminPersonalizationService,
  PersonalizationRequestOptions,
  WorkspaceDensity,
  WorkspacePreferences,
  WorkspaceRecentPage,
} from './services/enterpriseAdminPersonalizationService.ts';
export { useWorkspacePreferences } from './hooks/useWorkspacePreferences.ts';
export type { WorkspacePreferenceController, WorkspacePreferenceStatus } from './hooks/useWorkspacePreferences.ts';
export {
  createEnterpriseAdminMenuVisibilityService,
  EnterpriseAdminMenuVisibilityError,
  MENU_VISIBILITY_PREFERENCE_KEY,
} from './services/enterpriseAdminMenuVisibilityService.ts';
export type {
  EnterpriseAdminMenuVisibilityErrorCode,
  EnterpriseAdminMenuVisibilityService,
} from './services/enterpriseAdminMenuVisibilityService.ts';
export { useConsoleMenuVisibilityPolicy } from './hooks/useConsoleMenuVisibilityPolicy.ts';
export type { ConsoleMenuVisibilityController, ConsoleMenuVisibilityStatus } from './hooks/useConsoleMenuVisibilityPolicy.ts';
export { formatPersonalizationMessage, personalizationMessagesFor } from './i18n.ts';
export type { PersonalizationLocale, PersonalizationMessages } from './i18n.ts';
