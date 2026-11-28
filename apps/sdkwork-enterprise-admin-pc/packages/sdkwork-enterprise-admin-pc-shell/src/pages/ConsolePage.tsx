import { type ConsoleCollectionId, type ConsolePageId, type ConsolePort, type OrganizationPort } from '@sdkwork/enterprise-admin-pc-core';
import { CollectionPage } from '../components/CollectionPage.js';
import { SettingsPage } from '../components/SettingsPage.js';
import { useConsoleLocale } from '../components/ConsoleLocaleContext.js';
import { localizeResolvedConsoleNavigation } from '../navigation.js';
import { shellZhCn } from '../i18n/zh-CN/enterprise/shell/shell.js';
import { shellEnUs } from '../i18n/en-US/enterprise/shell/shell.js';
import { getConsoleCollection } from '../data/collectionDefinitions.js';
import { getConsoleSettingsSections } from '../data/settingsDefinitions.js';

export interface ConsolePageProps {
  readonly pageId: ConsolePageId;
  readonly port: ConsolePort;
  readonly organizationPort: OrganizationPort;
  readonly onNavigate: (pageId: ConsolePageId) => void;
}

const collectionPages: Readonly<Partial<Record<ConsolePageId, ConsoleCollectionId>>> = {
  roles: 'roles', models: 'models', playbooks: 'playbooks', skills: 'skills',
  suites: 'suites', experts: 'experts', instructions: 'instructions', connectors: 'connectors',
  'buddy-apps': 'buddy-apps', agents: 'agents', 'usage-details': 'usage', 'analytics-details': 'usage',
  'admin-logs': 'admin-logs', 'conversation-logs': 'conversation-logs', 'open-platform': 'applications', orders: 'orders',
};

export function ConsolePage({ pageId, port }: ConsolePageProps) {
  const { locale } = useConsoleLocale();
  const navigation = localizeResolvedConsoleNavigation(pageId, locale);
  const collectionId = collectionPages[pageId];
  if (collectionId !== undefined) return <CollectionPage definition={getConsoleCollection(collectionId, locale)} port={port} />;
  const sections = getConsoleSettingsSections(pageId, locale);
  if (sections.length > 0) return <SettingsPage title={navigation.item.label} description={navigation.item.description} sections={sections} port={port} />;
  const messages = locale === 'zh-CN' ? shellZhCn : shellEnUs;
  const unavailable = messages.pageUnavailable;
  const notConfigured = messages.pageNotConfigured;
  return <section className="ea-message is-warning"><strong>{unavailable}</strong><p>{navigation.item.label}{notConfigured}</p></section>;
}
