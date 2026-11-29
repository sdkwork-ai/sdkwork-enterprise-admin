import { useState } from 'react';
import type { UsageLocale } from '../i18n/manifest.ts';
import { usageMessagesFor } from '../i18n/manifest.ts';
import type { EnterpriseAdminUsageService, UsageDimension } from '../services/enterpriseAdminUsageService.ts';
import { UsageDimensionWorkspace } from '../components/UsageDimensionWorkspace.tsx';

export interface AdminAnalyticsDetailsPageProps {
  readonly service: EnterpriseAdminUsageService;
  readonly locale: UsageLocale;
}

/** `analytics-details`: usage totals and token share grouped by member, department, or application. */
export function AdminAnalyticsDetailsPage({ service, locale }: AdminAnalyticsDetailsPageProps) {
  const messages = usageMessagesFor(locale);
  const [dimension, setDimension] = useState<UsageDimension>('user');
  return (
    <UsageDimensionWorkspace
      service={service}
      locale={locale}
      dimension={dimension}
      eyebrow={messages.eyebrow}
      title={messages.analyticsDetailsTitle}
      description={messages.analyticsDetailsDescription}
      fields={['agent', 'model']}
      onDimensionChange={setDimension}
    />
  );
}
