import { rolesZhCn, type RolesMessages } from './i18n/zh-CN/enterprise/admin-iam/roles/roles-page.ts';
import { rolesEnUs } from './i18n/en-US/enterprise/admin-iam/roles/roles-page.ts';
import { seatsZhCn, type SeatsMessages } from './i18n/zh-CN/enterprise/admin-iam/seats/seats-page.ts';
import { seatsEnUs } from './i18n/en-US/enterprise/admin-iam/seats/seats-page.ts';
import { ordersZhCn, type OrdersMessages } from './i18n/zh-CN/enterprise/admin-iam/orders/page.ts';
import { ordersEnUs } from './i18n/en-US/enterprise/admin-iam/orders/page.ts';
import { subscriptionZhCn, type SubscriptionMessages } from './i18n/zh-CN/enterprise/admin-iam/subscription/page.ts';
import { subscriptionEnUs } from './i18n/en-US/enterprise/admin-iam/subscription/page.ts';
import { openPlatformZhCn, type OpenPlatformMessages } from './i18n/zh-CN/enterprise/admin-iam/open-platform/page.ts';
import { openPlatformEnUs } from './i18n/en-US/enterprise/admin-iam/open-platform/page.ts';
import { auditLogsZhCn, type AuditLogsMessages } from './i18n/zh-CN/enterprise/audit-logs/page.ts';
import { auditLogsEnUs } from './i18n/en-US/enterprise/audit-logs/page.ts';

export type IamLocale = 'zh-CN' | 'en-US';
export interface RoleNotice {
  readonly key: keyof RolesMessages;
  readonly values?: Readonly<Record<string, string | number>>;
}
export type { SeatsMessages } from './i18n/zh-CN/enterprise/admin-iam/seats/seats-page.ts';
export type { RolesMessages } from './i18n/zh-CN/enterprise/admin-iam/roles/roles-page.ts';
export type { OrdersMessages } from './i18n/zh-CN/enterprise/admin-iam/orders/page.ts';
export type { SubscriptionMessages } from './i18n/zh-CN/enterprise/admin-iam/subscription/page.ts';
export type { OpenPlatformMessages } from './i18n/zh-CN/enterprise/admin-iam/open-platform/page.ts';
export type { AuditLogsMessages } from './i18n/zh-CN/enterprise/audit-logs/page.ts';

export function rolesMessagesFor(locale: IamLocale): RolesMessages {
  return locale === 'zh-CN' ? rolesZhCn : rolesEnUs;
}

export function seatsMessagesFor(locale: IamLocale): SeatsMessages {
  return locale === 'zh-CN' ? seatsZhCn : seatsEnUs;
}

export function ordersMessagesFor(locale: IamLocale): OrdersMessages {
  return locale === 'zh-CN' ? ordersZhCn : ordersEnUs;
}

export function subscriptionMessagesFor(locale: IamLocale): SubscriptionMessages {
  return locale === 'zh-CN' ? subscriptionZhCn : subscriptionEnUs;
}

export function openPlatformMessagesFor(locale: IamLocale): OpenPlatformMessages {
  return locale === 'zh-CN' ? openPlatformZhCn : openPlatformEnUs;
}

export function auditLogsMessagesFor(locale: IamLocale): AuditLogsMessages {
  return locale === 'zh-CN' ? auditLogsZhCn : auditLogsEnUs;
}

export function localizedText(values: Readonly<Record<string, string>>, locale: IamLocale): string {
  if (locale === 'zh-CN') return values['zh-CN'] ?? values.zh ?? '';
  return values['en-US'] ?? values.en ?? '';
}
