import { lazy, type ComponentType, type LazyExoticComponent } from 'react';
import type { ConsolePageId } from '@sdkwork/enterprise-admin-pc-core';
import type { ConsolePageProps } from './pages/ConsolePage.js';

const OverviewPage = lazy(() => import('./pages/OverviewPage').then((module) => ({ default: module.OverviewPage })));
const ConsolePage = lazy(() => import('./pages/ConsolePage').then((module) => ({ default: module.ConsolePage })));
const SeatsPage = lazy(() => import('./pages/DashboardPages').then((module) => ({ default: module.SeatsPage })));
const SubscriptionPage = lazy(() => import('./pages/DashboardPages').then((module) => ({ default: module.SubscriptionPage })));
const ObservabilityPage = lazy(() => import('./pages/DashboardPages').then((module) => ({ default: module.ObservabilityPage })));
const DownloadsPage = lazy(() => import('./pages/DashboardPages').then((module) => ({ default: module.DownloadsPage })));
const AnalyticsPage = lazy(() => import('./pages/DashboardPages').then((module) => ({ default: module.AnalyticsPage })));
const AccountEgressPage = lazy(() => import('./pages/DashboardPages').then((module) => ({ default: module.AccountEgressPage })));
const ClientCapabilitiesPage = lazy(() => import('./pages/DashboardPages').then((module) => ({ default: module.ClientCapabilitiesPage })));
const MemberUsagePage = lazy(() => import('./pages/DashboardPages').then((module) => ({ default: module.UsageBreakdownPage })));
const OrganizationUsagePage = lazy(() => import('./pages/DashboardPages').then((module) => ({ default: module.OrganizationUsagePage })));
const ApplicationUsagePage = lazy(() => import('./pages/DashboardPages').then((module) => ({ default: module.ApplicationUsagePage })));

type ConsolePageComponent = LazyExoticComponent<ComponentType<ConsolePageProps>>;

export const consolePageRegistry: Readonly<Record<ConsolePageId, ConsolePageComponent>> = {
  overview: OverviewPage,
  accounts: ConsolePage,
  'account-visibility': ConsolePage,
  'account-egress': AccountEgressPage,
  roles: ConsolePage,
  seats: SeatsPage,
  models: ConsolePage,
  playbooks: ConsolePage,
  skills: ConsolePage,
  suites: ConsolePage,
  experts: ConsolePage,
  instructions: ConsolePage,
  connectors: ConsolePage,
  'buddy-apps': ConsolePage,
  agents: ConsolePage,
  observability: ObservabilityPage,
  'client-capabilities': ClientCapabilitiesPage,
  'client-customization': ConsolePage,
  'client-landing': ConsolePage,
  'client-assistant': ConsolePage,
  'client-sharing': ConsolePage,
  'client-packaging': ConsolePage,
  'client-features': ConsolePage,
  'client-downloads': DownloadsPage,
  subscription: SubscriptionPage,
  'member-usage': MemberUsagePage,
  'organization-usage': OrganizationUsagePage,
  'application-usage': ApplicationUsagePage,
  'usage-details': ConsolePage,
  analytics: AnalyticsPage,
  'analytics-details': ConsolePage,
  'admin-logs': ConsolePage,
  'conversation-logs': ConsolePage,
  security: ConsolePage,
  'client-security': ConsolePage,
  'company-info': ConsolePage,
  proxy: ConsolePage,
  network: ConsolePage,
  metering: ConsolePage,
  'open-platform': ConsolePage,
  orders: ConsolePage,
};
