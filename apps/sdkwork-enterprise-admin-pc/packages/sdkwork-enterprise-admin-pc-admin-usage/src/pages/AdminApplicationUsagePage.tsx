import type { UsageLocale } from '../i18n/manifest.ts';
import { usageMessagesFor } from '../i18n/manifest.ts';
import type { EnterpriseAdminUsageService } from '../services/enterpriseAdminUsageService.ts';
import { UsageDimensionWorkspace } from '../components/UsageDimensionWorkspace.tsx';

export interface AdminApplicationUsagePageProps {
  readonly service: EnterpriseAdminUsageService;
  readonly locale: UsageLocale;
}

/** `application-usage`: per-application AI usage summary and grouped totals. */
export function AdminApplicationUsagePage({ service, locale }: AdminApplicationUsagePageProps) {
  const messages = usageMessagesFor(locale);
  return (
    <UsageDimensionWorkspace
      service={service}
      locale={locale}
      dimension="application"
      eyebrow={messages.eyebrow}
      title={messages.applicationUsageTitle}
      description={messages.applicationUsageDescription}
      fields={[]}
    />
  );
}
