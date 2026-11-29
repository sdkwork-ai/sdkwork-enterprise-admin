import type { ConsoleLocale } from '@sdkwork/enterprise-admin-pc-core';
import { seatConsumptionZhCn } from './i18n/zh-CN/enterprise/admin-cloudrouter/seat-consumption.ts';
import { seatConsumptionEnUs } from './i18n/en-US/enterprise/admin-cloudrouter/seat-consumption.ts';

export type SeatConsumptionMessages = { readonly [Key in keyof typeof seatConsumptionZhCn]: string };

const catalogs: Readonly<Record<ConsoleLocale, SeatConsumptionMessages>> = { 'zh-CN': seatConsumptionZhCn, 'en-US': seatConsumptionEnUs };

export function seatConsumptionMessages(locale: ConsoleLocale): SeatConsumptionMessages {
  return catalogs[locale];
}
