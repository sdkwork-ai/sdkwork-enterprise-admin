import { rolesZhCn, type RolesMessages } from './i18n/zh-CN/enterprise/admin-iam/roles/roles-page.ts';
import { rolesEnUs } from './i18n/en-US/enterprise/admin-iam/roles/roles-page.ts';
import { seatsZhCn, type SeatsMessages } from './i18n/zh-CN/enterprise/admin-iam/seats/seats-page.ts';
import { seatsEnUs } from './i18n/en-US/enterprise/admin-iam/seats/seats-page.ts';

export type IamLocale = 'zh-CN' | 'en-US';
export interface RoleNotice {
  readonly key: keyof RolesMessages;
  readonly values?: Readonly<Record<string, string | number>>;
}
export type { SeatsMessages } from './i18n/zh-CN/enterprise/admin-iam/seats/seats-page.ts';
export type { RolesMessages } from './i18n/zh-CN/enterprise/admin-iam/roles/roles-page.ts';

export function rolesMessagesFor(locale: IamLocale): RolesMessages {
  return locale === 'zh-CN' ? rolesZhCn : rolesEnUs;
}

export function seatsMessagesFor(locale: IamLocale): SeatsMessages {
  return locale === 'zh-CN' ? seatsZhCn : seatsEnUs;
}

export function localizedText(values: Readonly<Record<string, string>>, locale: IamLocale): string {
  if (locale === 'zh-CN') return values['zh-CN'] ?? values.zh ?? '';
  return values['en-US'] ?? values.en ?? '';
}
