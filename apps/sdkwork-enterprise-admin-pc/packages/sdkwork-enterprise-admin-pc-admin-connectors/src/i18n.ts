import { connectorsEnUs } from './i18n/en-US/enterprise/connectors/page.ts';
import { connectorsZhCn, type ConnectorsMessages } from './i18n/zh-CN/enterprise/connectors/page.ts';

export type ConnectorsLocale = 'zh-CN' | 'en-US';

export type { ConnectorsMessages };

export function connectorsMessagesFor(locale: ConnectorsLocale): ConnectorsMessages {
  return locale === 'zh-CN' ? connectorsZhCn : connectorsEnUs;
}

/** Substitutes `{name}` placeholders without touching browser locale state. */
export function formatConnectorsMessage(
  template: string,
  values: Readonly<Record<string, string | number>> = {},
): string {
  return template.replace(/\{([a-zA-Z][a-zA-Z0-9]*)\}/gu, (match, key: string) => {
    const value = values[key];
    return value === undefined ? match : String(value);
  });
}
