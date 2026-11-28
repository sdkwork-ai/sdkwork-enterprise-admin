export const ENTERPRISE_ADMIN_H5_MESSAGES = {
  'enterprise.admin.h5.app.title': 'SDKWork Enterprise Admin',
  'enterprise.admin.h5.app.subtitle': 'Mobile administration',
  'enterprise.admin.h5.nav.overview': 'Overview',
  'enterprise.admin.h5.nav.components': 'Components',
  'enterprise.admin.h5.nav.files': 'Files',
  'enterprise.admin.h5.overview.title': 'Operational overview',
  'enterprise.admin.h5.overview.body': 'Review runtime health, connected components, and recent file activity.',
  'enterprise.admin.h5.components.title': 'Connected components',
  'enterprise.admin.h5.components.body': 'IAM, Appbase, and Drive are composed through canonical SDKWork package boundaries.',
  'enterprise.admin.h5.files.title': 'Drive files',
  'enterprise.admin.h5.files.body': 'Attachments upload directly through the Drive app SDK uploader.',
  'enterprise.admin.h5.files.choose': 'Choose attachment',
  'enterprise.admin.h5.files.uploading': 'Uploading through Drive',
  'enterprise.admin.h5.files.complete': 'Drive upload complete',
  'enterprise.admin.h5.files.failed': 'Upload failed',
  'enterprise.admin.h5.files.retry': 'Retry',
  'enterprise.admin.h5.auth.title': 'Sign in',
  'enterprise.admin.h5.auth.account': 'Account',
  'enterprise.admin.h5.auth.password': 'Password',
  'enterprise.admin.h5.auth.submit': 'Sign in',
  'enterprise.admin.h5.auth.signout': 'Sign out',
  'enterprise.admin.h5.auth.error': 'Unable to sign in. Check your credentials and try again.',
  'enterprise.admin.h5.auth.selectionError': 'Unable to select an organization. Sign in again and retry.',
  'enterprise.admin.h5.auth.selection.title': 'Choose an organization',
  'enterprise.admin.h5.auth.selection.body': 'Select the organization you want to manage.',
  'enterprise.admin.h5.auth.selection.label': 'Organization',
  'enterprise.admin.h5.auth.selection.empty': 'No verified organizations are available for this account.',
  'enterprise.admin.h5.auth.selection.personal': 'Personal account',
  'enterprise.admin.h5.auth.selection.personalUnavailable': 'Personal accounts cannot access Enterprise Admin.',
  'enterprise.admin.h5.auth.selection.continue': 'Continue',
  'enterprise.admin.h5.auth.selection.back': 'Back to sign in',
  'enterprise.admin.h5.common.ready': 'Ready',
  'enterprise.admin.h5.common.unavailable': 'Unavailable',
} as const;

export type EnterpriseAdminH5MessageKey = keyof typeof ENTERPRISE_ADMIN_H5_MESSAGES;

export function h5Message(key: string): string {
  const value: unknown = Reflect.get(ENTERPRISE_ADMIN_H5_MESSAGES, key);
  return typeof value === 'string' ? value : key;
}
