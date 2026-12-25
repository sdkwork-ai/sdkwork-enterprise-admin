import { lazy, type ComponentType, type LazyExoticComponent } from 'react';
import type { ConsolePageId } from '@sdkwork/enterprise-admin-pc-core';
import type { ConsolePageProps } from './pages/ConsolePage.js';

const OverviewPage = lazy(() => import('./pages/OverviewPage').then((module) => ({ default: module.OverviewPage })));
const AppearancePage = lazy(() => import('./pages/AppearancePage').then((module) => ({ default: module.AppearancePage })));
const OrganizationMembersPage = lazy(() => import('./pages/OrganizationMembersPage').then((module) => ({ default: module.OrganizationMembersPage })));
const ConsolePage = lazy(() => import('./pages/ConsolePage').then((module) => ({ default: module.ConsolePage })));
const SubscriptionPage = lazy(() => import('./pages/DashboardPages').then((module) => ({ default: module.SubscriptionPage })));
const ObservabilityPage = lazy(() => import('./pages/DashboardPages').then((module) => ({ default: module.ObservabilityPage })));
const DownloadsPage = lazy(() => import('./pages/DashboardPages').then((module) => ({ default: module.DownloadsPage })));
const AnalyticsPage = lazy(() => import('./pages/DashboardPages').then((module) => ({ default: module.AnalyticsPage })));
const AnalyticsDetailsPage = lazy(() => import('./pages/DashboardPages').then((module) => ({ default: module.AnalyticsDetailsPage })));
const AccountEgressPage = lazy(() => import('./pages/DashboardPages').then((module) => ({ default: module.AccountEgressPage })));
const ClientCapabilitiesPage = lazy(() => import('./pages/DashboardPages').then((module) => ({ default: module.ClientCapabilitiesPage })));
const MemberUsagePage = lazy(() => import('./pages/DashboardPages').then((module) => ({ default: module.MemberUsagePage })));
const OrganizationUsagePage = lazy(() => import('./pages/DashboardPages').then((module) => ({ default: module.OrganizationUsagePage })));
const ApplicationUsagePage = lazy(() => import('./pages/DashboardPages').then((module) => ({ default: module.ApplicationUsagePage })));

type ConsolePageComponent = LazyExoticComponent<ComponentType<ConsolePageProps>>;

export const consolePageRegistry: Readonly<Record<ConsolePageId, ConsolePageComponent>> = {
  overview: OverviewPage,
  workspace: ConsolePage,
  accounts: OrganizationMembersPage,
  'account-visibility': ConsolePage,
  'account-egress': AccountEgressPage,
  roles: ConsolePage,
  seats: ConsolePage,
  models: ConsolePage,
  playbooks: ConsolePage,
  skills: ConsolePage,
  plugins: ConsolePage,
  suites: ConsolePage,
  experts: ConsolePage,
  instructions: ConsolePage,
  connectors: ConsolePage,
  'knowledge-bases': ConsolePage,
  memories: ConsolePage,
  'apps': ConsolePage,
  'app-center': ConsolePage,
  'oauth-official-accounts': ConsolePage,
  'oauth-mini-program-accounts': ConsolePage,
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
  'analytics-details': AnalyticsDetailsPage,
  'admin-logs': ConsolePage,
  'conversation-logs': ConsolePage,
  'session-management': ConsolePage,
  security: ConsolePage,
  'client-security': ConsolePage,
  'company-info': ConsolePage,
  appearance: AppearancePage,
  proxy: ConsolePage,
  network: ConsolePage,
  metering: ConsolePage,
  'open-platform': ConsolePage,
  orders: ConsolePage,
  'payment-config': ConsolePage,
  commerce: ConsolePage,
};
