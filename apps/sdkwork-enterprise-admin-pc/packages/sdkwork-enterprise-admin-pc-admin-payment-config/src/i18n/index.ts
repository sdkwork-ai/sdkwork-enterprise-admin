import type { ConsoleLocale } from '@sdkwork/enterprise-admin-pc-core';
import { paymentConfigZhCn, type PaymentConfigMessages } from './zh-CN/enterprise/payment-config/page.ts';
import { paymentConfigEnUs } from './en-US/enterprise/payment-config/page.ts';

export type { PaymentConfigMessages } from './zh-CN/enterprise/payment-config/page.ts';

const catalogs: Readonly<Record<ConsoleLocale, PaymentConfigMessages>> = {
  'zh-CN': paymentConfigZhCn,
  'en-US': paymentConfigEnUs,
};

/** Resolves the payment-configuration message catalog for one console locale. */
export function paymentConfigMessagesFor(locale: ConsoleLocale): PaymentConfigMessages {
  return catalogs[locale];
}
