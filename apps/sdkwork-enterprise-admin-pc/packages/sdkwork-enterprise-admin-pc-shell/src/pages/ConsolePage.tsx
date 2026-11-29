import { type ConsoleCollectionId, type ConsolePageId, type ConsolePort, type EnterpriseAdminRuntimeStatus, type OrganizationPort } from '@sdkwork/enterprise-admin-pc-core';
import { CollectionPage } from '../components/CollectionPage.js';
import { SettingsPage } from '../components/SettingsPage.js';
import { UnavailablePage } from '../components/UnavailablePage.js';
import { useConsoleLocale } from '../components/ConsoleLocaleContext.js';
import { localizeResolvedConsoleNavigation } from '../navigation.js';
import { getConsoleCollection } from '../data/collectionDefinitions.js';
import { getConsoleSettingsSections } from '../data/settingsDefinitions.js';

export interface ConsolePageProps {
  readonly pageId: ConsolePageId;
  readonly port: ConsolePort;
  readonly organizationPort: OrganizationPort;
  readonly runtime: EnterpriseAdminRuntimeStatus;
  readonly onNavigate: (pageId: ConsolePageId) => void;
}

const collectionPages: Readonly<Partial<Record<ConsolePageId, ConsoleCollectionId>>> = {
  roles: 'roles', models: 'models', playbooks: 'playbooks', skills: 'skills',
  suites: 'suites', experts: 'experts', instructions: 'instructions', connectors: 'connectors',
  'buddy-apps': 'buddy-apps', agents: 'agents', 'usage-details': 'usage',
  'admin-logs': 'admin-logs', 'conversation-logs': 'conversation-logs', 'open-platform': 'applications', orders: 'orders', commerce: 'orders',
};

/**
 * Capabilities whose ownership was reviewed and confirmed to have no owning
 * independent module. They must render the honest "confirmed no owner" state
 * instead of a generic integration hint.
 */
export const CONFIRMED_NO_OWNER_PAGES: ReadonlySet<ConsolePageId> = new Set<ConsolePageId>([
  'account-egress',
  'playbooks',
  'suites',
  'buddy-apps',
]);

export function ConsolePage({ pageId, port }: ConsolePageProps) {
  const { locale } = useConsoleLocale();
  const navigation = localizeResolvedConsoleNavigation(pageId, locale);
  if (CONFIRMED_NO_OWNER_PAGES.has(pageId)) {
    return (
      <UnavailablePage
        title={navigation.item.label}
        description={navigation.item.description}
        reason="no-owner"
      />
    );
  }
  const collectionId = collectionPages[pageId];
  if (collectionId !== undefined) return <CollectionPage definition={getConsoleCollection(collectionId, locale)} port={port} />;
  const sections = getConsoleSettingsSections(pageId, locale);
  if (sections.length > 0) return <SettingsPage title={navigation.item.label} description={navigation.item.description} sections={sections} port={port} />;
  return (
    <UnavailablePage
      title={navigation.item.label}
      description={navigation.item.description}
      reason="integration"
    />
  );
}
