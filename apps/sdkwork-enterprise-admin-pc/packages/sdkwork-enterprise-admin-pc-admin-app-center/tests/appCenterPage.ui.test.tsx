// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { AppResourceLinkResponse, AppResponse } from '@sdkwork/deployments-app-sdk';
import type { ProviderAccount } from '@sdkwork/payment-backend-sdk';
import {
  EnterpriseAdminAppCenterServiceError,
  type EnterpriseAdminAppCenterEnvironment,
  type EnterpriseAdminAppCenterPage,
  type EnterpriseAdminAppCenterPaymentAccountsResult,
  type EnterpriseAdminAppCenterQuery,
  type EnterpriseAdminAppCenterService,
} from '../src/services/enterpriseAdminAppCenterService.ts';
import { AdminAppCenterPage } from '../src/pages/AdminAppCenterPage.tsx';

const app: AppResponse = {
  id: 'app-uuid-1',
  deployApplicationId: '390908567244247040',
  name: 'Enterprise Portal',
  slug: 'enterprise-portal',
  appKind: 'H5_WEB',
  appStatus: 'ACTIVE',
  description: 'Customer portal',
  defaultEnvironment: 'production',
  ownerType: 'ORGANIZATION',
  ownershipScope: 'ORGANIZATION',
  organizationId: '9001',
  tenantId: '100001',
  nginxConfigOverridden: false,
  appDomainLabel: 'portal',
  appDomainSuffixes: ['example.com'],
  createdAt: '2026-12-16T10:00:00Z',
  updatedAt: '2026-12-16T10:00:00Z',
  version: '1',
};

const environment = (key: string): EnterpriseAdminAppCenterEnvironment => ({ key: key as EnterpriseAdminAppCenterEnvironment['key'], name: key, level: '' });

const link: AppResourceLinkResponse = {
  id: 'link-1',
  appId: 'app-uuid-1',
  environment: 'production',
  resourceKind: 'payment_account',
  resourceRef: 'alipay-production-abc123',
  providerCode: 'alipay',
  isDefault: true,
  bindingStatus: 'ACTIVE',
  metadata: { accountId: 'pa-1', accountName: 'Enterprise Alipay' },
  createdAt: '2026-12-16T10:00:00Z',
  updatedAt: '2026-12-16T10:00:00Z',
  version: '1',
};

const account: ProviderAccount = {
  id: 'pa-1',
  accountNo: 'alipay-production-abc123',
  providerCode: 'alipay',
  merchantId: '2088000000000001',
  accountName: 'Enterprise Alipay',
  accountMode: 'direct',
  environment: 'production',
  countryCode: 'CN',
  settlementCurrency: 'CNY',
  hasPrimarySecret: true,
  hasWebhookSecret: false,
  hasCertificate: false,
  credentialStorage: 'database_encrypted',
  capabilities: {},
  status: 'active',
  metadata: {},
  createdAt: '2026-12-16T10:00:00Z',
  updatedAt: '2026-12-16T10:00:00Z',
};

const secondAccount: ProviderAccount = {
  ...account,
  id: 'pa-2',
  accountNo: 'wechat-production-xyz',
  providerCode: 'wechat_pay',
  merchantId: '1900000001',
  accountName: 'Enterprise WeChat',
};

function pageOf(items: readonly AppResponse[] = [app]): EnterpriseAdminAppCenterPage {
  return { items, page: 1, pageSize: 20, totalItems: String(items.length), hasMore: false };
}

function createService(overrides: Partial<EnterpriseAdminAppCenterService> = {}): EnterpriseAdminAppCenterService {
  const service: EnterpriseAdminAppCenterService = {
    listApps: vi.fn(async (_query: EnterpriseAdminAppCenterQuery): Promise<EnterpriseAdminAppCenterPage> => pageOf()),
    listEnvironments: vi.fn(async (): Promise<readonly EnterpriseAdminAppCenterEnvironment[]> => [
      environment('development'),
      environment('production'),
    ]),
    listPaymentLinks: vi.fn(async (): Promise<readonly AppResourceLinkResponse[]> => [link]),
    listPaymentAccounts: vi.fn(async (): Promise<EnterpriseAdminAppCenterPaymentAccountsResult> => ({
      items: [account, secondAccount],
      truncated: false,
    })),
    bindPaymentAccount: vi.fn(async (): Promise<AppResourceLinkResponse> => link),
    unbindPaymentAccount: vi.fn(async (): Promise<void> => undefined),
  };
  return { ...service, ...overrides };
}

afterEach(cleanup);

describe('admin application center page', () => {
  it('renders the loading state and then the live deployed applications', async () => {
    const pending: { resolve: ((page: EnterpriseAdminAppCenterPage) => void) | null } = { resolve: null };
    const listApps = vi.fn((_query: EnterpriseAdminAppCenterQuery) => new Promise<EnterpriseAdminAppCenterPage>((resolve) => {
      pending.resolve = resolve;
    }));
    const service = createService({ listApps });
    render(<AdminAppCenterPage service={service} locale="en-US" />);

    expect(screen.getByText('Loading deployed applications…')).toBeTruthy();
    expect(listApps).toHaveBeenCalledTimes(1);
    pending.resolve?.(pageOf());
    expect(await screen.findByText('Enterprise Portal')).toBeTruthy();
    const table = screen.getByRole('table');
    expect(within(table).getByText('H5 app')).toBeTruthy();
    expect(within(table).getByText('Active')).toBeTruthy();
    expect(screen.getByText('1 applications in total')).toBeTruthy();
  });

  it('renders the empty state with an honest hint', async () => {
    const service = createService({ listApps: vi.fn(async () => pageOf([])) });
    render(<AdminAppCenterPage service={service} locale="en-US" />);

    expect(await screen.findByText('No deployed applications yet')).toBeTruthy();
    expect(screen.getByText('This organization has not deployed any application. Deployed applications appear here and can be bound to payment accounts.')).toBeTruthy();
  });

  it('renders the error state and retries the list', async () => {
    const listApps = vi.fn()
      .mockRejectedValueOnce(new EnterpriseAdminAppCenterServiceError('PERMISSION_DENIED', 'denied', undefined))
      .mockResolvedValueOnce(pageOf());
    const service = createService({ listApps });
    render(<AdminAppCenterPage service={service} locale="en-US" />);

    expect(await screen.findByText('Failed to load deployed applications')).toBeTruthy();
    expect(screen.getByText('This account cannot manage deployed applications.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(await screen.findByText('Enterprise Portal')).toBeTruthy();
    expect(listApps).toHaveBeenCalledTimes(2);
  });

  it('sends the kind filter to the server-side list', async () => {
    const listApps = vi.fn(async (_query: EnterpriseAdminAppCenterQuery) => pageOf());
    const service = createService({ listApps });
    render(<AdminAppCenterPage service={service} locale="en-US" />);
    await screen.findByText('Enterprise Portal');

    fireEvent.change(screen.getByLabelText('Application type'), { target: { value: 'WECHAT_MINIPROGRAM' } });

    await waitFor(() => {
      const last = listApps.mock.calls.at(-1)?.[0];
      expect(last).toMatchObject({ appKind: 'WECHAT_MINIPROGRAM', page: 1 });
    });
  });

  it('opens the detail dialog, shows bound accounts and binds an available payment account', async () => {
    const bindPaymentAccount = vi.fn(async (): Promise<AppResourceLinkResponse> => link);
    const service = createService({ bindPaymentAccount });
    render(<AdminAppCenterPage service={service} locale="en-US" />);
    await screen.findByText('Enterprise Portal');

    fireEvent.click(screen.getByRole('button', { name: 'Manage payment accounts' }));
    const dialog = await screen.findByRole('dialog');
    expect(await within(dialog).findByText('Enterprise Alipay')).toBeTruthy();
    expect(within(dialog).getByText('Default')).toBeTruthy();
    expect(within(dialog).getByText('Customer portal')).toBeTruthy();

    const accountSelect = within(dialog).getByLabelText('Payment account');
    fireEvent.change(accountSelect, { target: { value: 'pa-2' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Bind' }));

    await waitFor(() => expect(bindPaymentAccount).toHaveBeenCalledTimes(1));
    expect(bindPaymentAccount).toHaveBeenCalledWith('app-uuid-1', 'production', secondAccount, false);
    expect(await screen.findByText('Payment account bound to the application.')).toBeTruthy();
  });

  it('requires a payment account selection before binding', async () => {
    const bindPaymentAccount = vi.fn(async (): Promise<AppResourceLinkResponse> => link);
    const service = createService({ bindPaymentAccount });
    render(<AdminAppCenterPage service={service} locale="en-US" />);
    await screen.findByText('Enterprise Portal');

    fireEvent.click(screen.getByRole('button', { name: 'Manage payment accounts' }));
    const dialog = await screen.findByRole('dialog');
    await within(dialog).findByText('Enterprise Alipay');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Bind' }));

    expect(await within(dialog).findByText('Select a payment account to bind.')).toBeTruthy();
    expect(bindPaymentAccount).not.toHaveBeenCalled();
  });

  it('unbinds a payment account from the selected environment', async () => {
    const unbindPaymentAccount = vi.fn(async (): Promise<void> => undefined);
    const service = createService({ unbindPaymentAccount });
    render(<AdminAppCenterPage service={service} locale="en-US" />);
    await screen.findByText('Enterprise Portal');

    fireEvent.click(screen.getByRole('button', { name: 'Manage payment accounts' }));
    const dialog = await screen.findByRole('dialog');
    await within(dialog).findByText('Enterprise Alipay');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Unbind' }));

    await waitFor(() => expect(unbindPaymentAccount).toHaveBeenCalledWith('app-uuid-1', 'link-1'));
    expect(await screen.findByText('Payment account unbound.')).toBeTruthy();
  });

  it('switches the bound account list with the deployment environment', async () => {
    const developmentLink: AppResourceLinkResponse = {
      ...link,
      id: 'link-dev',
      environment: 'development',
      resourceRef: 'wechat-development-1',
      providerCode: 'wechat_pay',
      metadata: { accountId: 'pa-2', accountName: 'Enterprise WeChat' },
    };
    const service = createService({
      listPaymentLinks: vi.fn(async () => [link, developmentLink]),
    });
    render(<AdminAppCenterPage service={service} locale="en-US" />);
    await screen.findByText('Enterprise Portal');

    fireEvent.click(screen.getByRole('button', { name: 'Manage payment accounts' }));
    const dialog = await screen.findByRole('dialog');
    await within(dialog).findByText('Enterprise Alipay');
    fireEvent.change(within(dialog).getByLabelText(/^Deployment environment/), { target: { value: 'development' } });

    await waitFor(() => expect(within(dialog).getByText('Enterprise WeChat')).toBeTruthy());
    expect(within(dialog).queryByText('Enterprise Alipay')).toBeNull();
  });

  it('honestly reports a bound account that is no longer in the payment configuration', async () => {
    const missingLink: AppResourceLinkResponse = {
      ...link,
      id: 'link-missing',
      resourceRef: 'gone-account',
      providerCode: 'stripe',
      metadata: { accountId: 'pa-missing', accountName: 'Gone Stripe' },
    };
    const service = createService({ listPaymentLinks: vi.fn(async () => [missingLink]) });
    render(<AdminAppCenterPage service={service} locale="en-US" />);
    await screen.findByText('Enterprise Portal');

    fireEvent.click(screen.getByRole('button', { name: 'Manage payment accounts' }));
    const dialog = await screen.findByRole('dialog');
    expect(await within(dialog).findByText('Gone Stripe')).toBeTruthy();
    expect(await within(dialog).findByText('The payment account referenced by this binding is no longer in the payment configuration.')).toBeTruthy();
  });

  it('shows the empty payment state and navigates to payment configuration', async () => {
    const onOpenPaymentConfig = vi.fn();
    const service = createService({
      listPaymentLinks: vi.fn(async () => []),
      listPaymentAccounts: vi.fn(async () => ({ items: [], truncated: false })),
    });
    render(
      <AdminAppCenterPage
        service={service}
        locale="en-US"
        onOpenPaymentConfig={onOpenPaymentConfig}
      />,
    );
    await screen.findByText('Enterprise Portal');

    fireEvent.click(screen.getByRole('button', { name: 'Manage payment accounts' }));
    const dialog = await screen.findByRole('dialog');
    expect(await within(dialog).findByText('No payment accounts yet. Create one in Payment configuration first.')).toBeTruthy();
    expect(within(dialog).getByText('No payment account is bound to this environment yet.')).toBeTruthy();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Open payment configuration' }));
    expect(onOpenPaymentConfig).toHaveBeenCalledTimes(1);
  });
});
