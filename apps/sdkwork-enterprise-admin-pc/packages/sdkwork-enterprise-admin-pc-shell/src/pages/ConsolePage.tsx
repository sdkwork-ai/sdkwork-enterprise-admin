import { resolveConsoleNavigation, type ConsoleCollectionId, type ConsolePageId, type ConsolePort } from '@sdkwork/enterprise-admin-pc-core';
import { CollectionPage } from '../components/CollectionPage.js';
import { SettingsPage } from '../components/SettingsPage.js';
import { getConsoleCollection } from '../data/collectionDefinitions.js';
import { getConsoleSettingsSections } from '../data/settingsDefinitions.js';

export interface ConsolePageProps {
  readonly pageId: ConsolePageId;
  readonly port: ConsolePort;
  readonly onNavigate: (pageId: ConsolePageId) => void;
}

const collectionPages: Readonly<Partial<Record<ConsolePageId, ConsoleCollectionId>>> = {
  accounts: 'accounts', roles: 'roles', models: 'models', playbooks: 'playbooks', skills: 'skills',
  suites: 'suites', experts: 'experts', instructions: 'instructions', connectors: 'connectors',
  'buddy-apps': 'buddy-apps', agents: 'agents', 'usage-details': 'usage', 'analytics-details': 'usage',
  'admin-logs': 'admin-logs', 'conversation-logs': 'conversation-logs', 'open-platform': 'applications', orders: 'orders',
};

export function ConsolePage({ pageId, port }: ConsolePageProps) {
  const navigation = resolveConsoleNavigation(pageId);
  const collectionId = collectionPages[pageId];
  if (collectionId !== undefined) return <CollectionPage definition={getConsoleCollection(collectionId)} port={port} />;
  const sections = getConsoleSettingsSections(pageId);
  if (sections.length > 0) return <SettingsPage title={navigation.item.label} description={navigation.item.description} sections={sections} port={port} />;
  return <section className="ea-message is-warning"><strong>页面暂不可用</strong><p>{navigation.item.label}尚未配置。</p></section>;
}
