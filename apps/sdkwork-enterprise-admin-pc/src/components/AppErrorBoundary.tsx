import type { ReactNode } from 'react';
import { SdkworkAppErrorBoundary } from '@sdkwork/appbase-pc-react';
import { useConsoleLocale } from '@sdkwork/enterprise-admin-pc-shell/providers';
import { appErrorBoundaryZhCn } from '../i18n/zh-CN/enterprise/app/error-boundary.js';
import { appErrorBoundaryEnUs } from '../i18n/en-US/enterprise/app/error-boundary.js';

export function AppErrorBoundary({ children }: { readonly children: ReactNode }) {
  const { locale } = useConsoleLocale();
  const labels = locale === 'zh-CN' ? appErrorBoundaryZhCn : appErrorBoundaryEnUs;
  return <SdkworkAppErrorBoundary labels={labels}>{children}</SdkworkAppErrorBoundary>;
}
