import type { UsageLocale } from '../i18n/manifest.ts';
import { usageMessagesFor } from '../i18n/manifest.ts';
import type { EnterpriseAdminUsageService } from '../services/enterpriseAdminUsageService.ts';
import { UsageDimensionWorkspace } from '../components/UsageDimensionWorkspace.tsx';

export interface AdminUsagePageProps {
  readonly service: EnterpriseAdminUsageService;
  readonly locale: UsageLocale;
}

/** `member-usage`: per-member AI usage summary and grouped totals. */
export function AdminUsagePage({ service, locale }: AdminUsagePageProps) {
  const messages = usageMessagesFor(locale);
  return (
    <UsageDimensionWorkspace
      service={service}
      locale={locale}
      dimension="user"
      eyebrow={messages.eyebrow}
      title={messages.memberUsageTitle}
      description={messages.memberUsageDescription}
      fields={['agent', 'model']}
    />
  );
}
