import { observabilityEnUs } from './en-US/enterprise/observability/page.ts';
import { observabilityZhCn } from './zh-CN/enterprise/observability/page.ts';
import type { ObservabilityLocale, ObservabilityMessages } from './keys/enterprise/observability.ts';

const observabilityMessages: Readonly<Record<ObservabilityLocale, ObservabilityMessages>> = {
  'zh-CN': observabilityZhCn,
  'en-US': observabilityEnUs,
};

export function messagesFor(locale: ObservabilityLocale): ObservabilityMessages {
  return observabilityMessages[locale];
}

export type { ObservabilityLocale, ObservabilityMessages } from './keys/enterprise/observability.ts';
