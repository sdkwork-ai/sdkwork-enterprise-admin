import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CollectionPage } from '../src/components/CollectionPage';
import { ConsoleLocaleProvider } from '../src/components/ConsoleLocaleContext';
import { ConsoleThemeProvider } from '../src/components/ConsoleThemeContext';
import { EnterpriseAdminShell } from '../src/EnterpriseAdminShell';
import { setConsoleLocale } from '@sdkwork/enterprise-admin-pc-core';
import { getConsoleCollection } from '../src/data/collectionDefinitions';
import {
  AccountEgressPage,
  AnalyticsDetailsPage,
  AnalyticsPage,
  ApplicationUsagePage,
  ClientCapabilitiesPage,
  DownloadsPage,
  MemberUsagePage,
  ObservabilityPage,
  OrganizationUsagePage,
  SubscriptionPage,
} from '../src/pages/DashboardPages';
import { OverviewPage } from '../src/pages/OverviewPage';

afterEach(() => {
  cleanup();
  setConsoleLocale('en-US');
});

const ownerlessPages = [
  ['overview', <OverviewPage />],
  ['account egress', <AccountEgressPage />],
  ['observability', <ObservabilityPage />],
  ['client downloads', <DownloadsPage />],
  ['subscription', <SubscriptionPage />],
  ['member usage', <MemberUsagePage />],
  ['organization usage', <OrganizationUsagePage />],
  ['application usage', <ApplicationUsagePage />],
  ['analytics', <AnalyticsPage />],
  ['analytics details', <AnalyticsDetailsPage />],
] as const;

const runtimeStatus = {
  profile: 'cloud',
  environment: 'test',
  apiBaseUrl: 'https://api-test.sdkwork.com',
  components: [
    { id: 'iam', label: 'IAM', availability: 'ready' as const, detail: 'IAM configured' },
    { id: 'models-backend', label: 'Models Backend', availability: 'unconfigured' as const, detail: 'Models backend not configured' },
  ],
};

describe('ownerless pages', () => {
  it('does not render a session badge in the top bar in either locale', () => {
    setConsoleLocale('en-US');
    const view = render(
      <ConsoleLocaleProvider>
        <ConsoleThemeProvider>
          <EnterpriseAdminShell
            activePage="overview"
            density="comfortable"
            onNavigate={vi.fn()}
            account={{ status: 'ready', error: false, isSigningOut: false, authorization: { revision: 'test', permissionScopes: ['*'] }, organization: null, user: null, retry: vi.fn(), signOut: vi.fn().mockResolvedValue(undefined) }}
          >
            <div>Console content</div>
          </EnterpriseAdminShell>
        </ConsoleThemeProvider>
      </ConsoleLocaleProvider>,
    );

    expect(view.container.querySelector('.ea-session-badge')).toBeNull();
    expect(screen.queryByText('Enterprise session')).toBeNull();
    expect(screen.queryByText('Backend API · Signed out')).toBeNull();
    expect(screen.queryByText('Backend administration is not configured')).toBeNull();
    expect(screen.queryByText('Local preview')).toBeNull();
    act(() => setConsoleLocale('zh-CN'));
    expect(view.container.querySelector('.ea-session-badge')).toBeNull();
    expect(screen.queryByText('企业会话')).toBeNull();
    expect(screen.queryByText('后端 API · 未登录')).toBeNull();
    expect(screen.queryByText('后台管理未配置')).toBeNull();
    expect(screen.queryByText('本地预览')).toBeNull();
    view.unmount();
  });

  it.each(ownerlessPages)('%s is explicitly unavailable without fabricated business data', (_name, page) => {
    const { container } = render(<ConsoleLocaleProvider>{page}</ConsoleLocaleProvider>);

    expect(screen.getByRole('status')).toHaveProperty(
      'textContent',
      expect.stringMatching(/not connected to an owning independent-module SDK|no confirmed owning independent module/u),
    );
    expect(screen.queryByRole('button')).toBeNull();
    expect(container.querySelector('.ea-metric-card, .ea-table, .ea-plan-grid, .ea-download-grid, .ea-overview-grid')).toBeNull();
  });

  it('client capabilities renders the live runtime component configuration, not business data', () => {
    render(
      <ConsoleLocaleProvider>
        <ClientCapabilitiesPage
          pageId="client-capabilities"
          port={{ list: vi.fn(), create: vi.fn(), update: vi.fn(), remove: vi.fn(), readSettings: vi.fn(), saveSettings: vi.fn() }}
          organizationPort={{ listDepartments: vi.fn(), listDepartmentTemplates: vi.fn(), applyDepartmentTemplate: vi.fn(), listMembers: vi.fn(), createDepartment: vi.fn(), updateDepartment: vi.fn(), removeDepartment: vi.fn(), createMember: vi.fn(), updateMember: vi.fn(), removeMember: vi.fn(), addMemberToDepartment: vi.fn(), removeMemberFromDepartment: vi.fn(), setMemberStatus: vi.fn(), resetMemberPassword: vi.fn(), setMemberDepartments: vi.fn(), listOrganizationRoles: vi.fn(), setMemberRoles: vi.fn(), listOrganizationPositions: vi.fn(), setMemberPositions: vi.fn() }}
          runtime={runtimeStatus}
          onNavigate={vi.fn()}
        />
      </ConsoleLocaleProvider>,
    );

    expect(screen.getByText('IAM configured')).toBeTruthy();
    expect(screen.getByText('Models backend not configured')).toBeTruthy();
    expect(screen.getByText('Configured')).toBeTruthy();
    expect(screen.getByText('Not configured')).toBeTruthy();
    expect(screen.queryByRole('table')).toBeNull();
  });

  it('does not call a collection port or expose actions when no SDK surface is declared', () => {
    const port = {
      list: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
      remove: vi.fn(),
      readSettings: vi.fn(),
      saveSettings: vi.fn(),
      describeCollection: () => undefined,
    };
    render(
      <ConsoleLocaleProvider>
        <CollectionPage definition={getConsoleCollection('models', 'en-US')} port={port} />
      </ConsoleLocaleProvider>,
    );

    expect(screen.getByRole('status')).toHaveProperty(
      'textContent',
      expect.stringContaining('Live data and actions are unavailable.'),
    );
    expect(screen.queryByRole('button')).toBeNull();
    expect(port.list).not.toHaveBeenCalled();
  });

  it('rejects a legacy preview collection adapter without calling its list method', () => {
    const port = {
      list: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
      remove: vi.fn(),
      readSettings: vi.fn(),
      saveSettings: vi.fn(),
      describeCollection: () => ({
        source: 'preview' as const,
        canCreate: true,
        canUpdate: true,
        canRemove: true,
        canSearch: true,
        canFilterStatus: true,
        canFilterCategory: true,
      }),
    };
    render(
      <ConsoleLocaleProvider>
        <CollectionPage definition={getConsoleCollection('models', 'en-US')} port={port} />
      </ConsoleLocaleProvider>,
    );

    expect(screen.getByRole('status')).toHaveProperty(
      'textContent',
      expect.stringContaining('Live data and actions are unavailable.'),
    );
    expect(screen.queryByRole('button')).toBeNull();
    expect(port.list).not.toHaveBeenCalled();
  });
});
