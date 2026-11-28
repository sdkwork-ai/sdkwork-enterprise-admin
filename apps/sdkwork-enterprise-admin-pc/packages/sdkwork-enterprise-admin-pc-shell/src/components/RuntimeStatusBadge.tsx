import type { RuntimeAvailability } from '@sdkwork/enterprise-admin-pc-core';
import { useConsoleLocale } from './ConsoleLocaleContext.js';
import { shellCommonEnUs } from '../i18n/en-US/enterprise/shell/common.js';
import { shellCommonZhCn } from '../i18n/zh-CN/enterprise/shell/common.js';

const labelKeys = {
  ready: 'runtimeReady',
  unconfigured: 'runtimeUnconfigured',
  unavailable: 'runtimeUnavailable',
} as const;

export function RuntimeStatusBadge({ availability }: { readonly availability: RuntimeAvailability }) {
  const { locale } = useConsoleLocale();
  const messages = locale === 'zh-CN' ? shellCommonZhCn : shellCommonEnUs;
  return <span className={`ea-status-badge is-${availability}`}>{messages[labelKeys[availability]]}</span>;
}
