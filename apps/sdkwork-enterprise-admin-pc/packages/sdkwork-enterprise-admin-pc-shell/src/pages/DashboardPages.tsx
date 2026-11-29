import type { ConsolePageId } from '@sdkwork/enterprise-admin-pc-core';
import { UnavailablePage } from '../components/UnavailablePage.js';
import { useConsoleLocale } from '../components/ConsoleLocaleContext.js';
import { localizeResolvedConsoleNavigation } from '../navigation.js';
import { shellCommonUiEnUs } from '../i18n/en-US/enterprise/shell/common-ui.js';
import { shellCommonUiZhCn } from '../i18n/zh-CN/enterprise/shell/common-ui.js';
import { shellEnUs } from '../i18n/en-US/enterprise/shell/shell.js';
import { shellZhCn } from '../i18n/zh-CN/enterprise/shell/shell.js';
import { CONFIRMED_NO_OWNER_PAGES, type ConsolePageProps } from './ConsolePage.js';

function UnavailableConsolePage({ pageId }: { readonly pageId: ConsolePageId }) {
  const { locale } = useConsoleLocale();
  const navigation = localizeResolvedConsoleNavigation(pageId, locale);
  return (
    <UnavailablePage
      title={navigation.item.label}
      description={navigation.item.description}
      reason={CONFIRMED_NO_OWNER_PAGES.has(pageId) ? 'no-owner' : 'integration'}
    />
  );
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

export function MemberUsagePage() {
  return <UnavailableConsolePage pageId="member-usage" />;
}

export function OrganizationUsagePage() {
  return <UnavailableConsolePage pageId="organization-usage" />;
}

export function ApplicationUsagePage() {
  return <UnavailableConsolePage pageId="application-usage" />;
}

/**
 * Client capability page. This is a configuration page: it renders the live
 * runtime component configuration (profile, environment, owning-module SDK
 * availability) that the composition root resolved, never business records.
 */
export function ClientCapabilitiesPage({ runtime }: ConsolePageProps) {
  const { locale } = useConsoleLocale();
  const navigation = localizeResolvedConsoleNavigation('client-capabilities', locale);
  const common = locale === 'zh-CN' ? shellCommonUiZhCn : shellCommonUiEnUs;
  const messages = locale === 'zh-CN' ? shellZhCn : shellEnUs;
  return (
    <div className="ea-page-stack">
      <section className="ea-page-intro">
        <p className="ea-eyebrow">{common.enterpriseManagement}</p>
        <h2>{navigation.item.label}</h2>
        <p>{navigation.item.description}</p>
      </section>
      <section className="ea-metric-grid" aria-label={messages.runtimeComponents}>
        {runtime.components.map((component) => (
          <article className="ea-metric-card" key={component.id}>
            <span>{component.label}</span>
            <strong>
              <span className={`ea-status-badge is-${component.availability === 'ready' ? 'active' : 'inactive'}`}>
                <i />
                {component.availability === 'ready' ? messages.capabilityReady : messages.capabilityUnavailable}
              </span>
            </strong>
            <small>{component.detail}</small>
          </article>
        ))}
      </section>
      <section className="ea-panel">
        <dl className="ea-detail-list">
          <div><dt>{messages.runtimeProfile}</dt><dd>{runtime.profile}</dd></div>
          <div><dt>{messages.runtimeEnvironment}</dt><dd>{runtime.environment}</dd></div>
        </dl>
      </section>
    </div>
  );
}
