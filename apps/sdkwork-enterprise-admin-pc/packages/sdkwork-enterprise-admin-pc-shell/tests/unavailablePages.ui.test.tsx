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
  ['client capabilities', <ClientCapabilitiesPage />],
  ['client downloads', <DownloadsPage />],
  ['subscription', <SubscriptionPage />],
  ['member usage', <MemberUsagePage />],
  ['organization usage', <OrganizationUsagePage />],
  ['application usage', <ApplicationUsagePage />],
  ['analytics', <AnalyticsPage />],
  ['analytics details', <AnalyticsDetailsPage />],
] as const;

describe('ownerless pages', () => {
  it('labels an unconfigured backend as unavailable in both locales', () => {
    setConsoleLocale('en-US');
    const view = render(
      <ConsoleLocaleProvider>
        <ConsoleThemeProvider>
          <EnterpriseAdminShell
            activePage="overview"
            onNavigate={vi.fn()}
            backendApiConfigured={false}
            sessionAuthenticated={false}
            account={{ status: 'ready', error: false, isSigningOut: false, organization: null, user: null, retry: vi.fn(), signOut: vi.fn().mockResolvedValue(undefined) }}
          >
            <div>Console content</div>
          </EnterpriseAdminShell>
        </ConsoleThemeProvider>
      </ConsoleLocaleProvider>,
    );

    expect(screen.getByText('Backend administration is not configured')).toBeTruthy();
    expect(screen.queryByText('Local preview')).toBeNull();
    act(() => setConsoleLocale('zh-CN'));
    expect(screen.getByText('后台管理未配置')).toBeTruthy();
    expect(screen.queryByText('本地预览')).toBeNull();
    view.unmount();
  });

  it.each(ownerlessPages)('%s is explicitly unavailable without fabricated business data', (_name, page) => {
    const { container } = render(<ConsoleLocaleProvider>{page}</ConsoleLocaleProvider>);

    expect(screen.getByRole('status')).toHaveProperty(
      'textContent',
      expect.stringContaining('This capability is not connected to an owning independent-module SDK.'),
    );
    expect(screen.queryByRole('button')).toBeNull();
    expect(container.querySelector('.ea-metric-card, .ea-table, .ea-plan-grid, .ea-download-grid, .ea-overview-grid')).toBeNull();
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
