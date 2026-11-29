import type { UsageLocale } from '../i18n/manifest.ts';
import { usageMessagesFor } from '../i18n/manifest.ts';
import type { EnterpriseAdminUsageService } from '../services/enterpriseAdminUsageService.ts';
import { UsageDimensionWorkspace } from '../components/UsageDimensionWorkspace.tsx';

export interface AdminOrganizationUsagePageProps {
  readonly service: EnterpriseAdminUsageService;
  readonly locale: UsageLocale;
}

/** `organization-usage`: per-department AI usage summary and grouped totals. */
export function AdminOrganizationUsagePage({ service, locale }: AdminOrganizationUsagePageProps) {
  const messages = usageMessagesFor(locale);
  return (
    <UsageDimensionWorkspace
      service={service}
      locale={locale}
      dimension="department"
      eyebrow={messages.eyebrow}
      title={messages.organizationUsageTitle}
      description={messages.organizationUsageDescription}
      fields={[]}
    />
  );
}
