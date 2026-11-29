import type { ConsolePageId } from '@sdkwork/enterprise-admin-pc-core';
import { UnavailablePage } from '../components/UnavailablePage.js';
import { useConsoleLocale } from '../components/ConsoleLocaleContext.js';
import { localizeResolvedConsoleNavigation } from '../navigation.js';

function UnavailableConsolePage({ pageId }: { readonly pageId: ConsolePageId }) {
  const { locale } = useConsoleLocale();
  const navigation = localizeResolvedConsoleNavigation(pageId, locale);
  return <UnavailablePage title={navigation.item.label} description={navigation.item.description} />;
}

export function SubscriptionPage() {
  return <UnavailableConsolePage pageId="subscription" />;
}

export function ObservabilityPage() {
  return <UnavailableConsolePage pageId="observability" />;
}

export function DownloadsPage() {
  return <UnavailableConsolePage pageId="client-downloads" />;
}

export function AnalyticsPage() {
  return <UnavailableConsolePage pageId="analytics" />;
}

export function AnalyticsDetailsPage() {
  return <UnavailableConsolePage pageId="analytics-details" />;
}

export function AccountEgressPage() {
  return <UnavailableConsolePage pageId="account-egress" />;
}

export function ClientCapabilitiesPage() {
  return <UnavailableConsolePage pageId="client-capabilities" />;
}

export function MemberUsagePage() {
  return <UnavailableConsolePage pageId="member-usage" />;
}

export function OrganizationUsagePage() {
  return <UnavailableConsolePage pageId="organization-usage" />;
}

export function ApplicationUsagePage() {
  return <UnavailableConsolePage pageId="application-usage" />;
}
