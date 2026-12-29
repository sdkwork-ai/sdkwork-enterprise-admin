// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { AppResponse } from '@sdkwork/deployments-app-sdk';
import type {
  CreateMerchantBindingCommand,
  CreatePaymentAppCommand,
  MerchantBinding,
  PaymentApp,
  PaymentMerchant,
  PaymentMethod,
  UpdateMerchantBindingCommand,
} from '@sdkwork/payment-backend-sdk';
import {
  EnterpriseAdminAppCenterServiceError,
  type EnterpriseAdminAppCenterPage,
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

const paymentApp: PaymentApp = {
  id: 'pay-app-1',
  providerCode: 'wechat_pay',
  providerAppId: 'wx-app-1',
  appKind: 'web_app',
  sourceKind: 'deploy_application',
  sourceId: '390908567244247040',
  displayName: 'Enterprise Portal',
  status: 'active',
  bindingCount: 1,
  version: '1',
  createdAt: '2026-12-27T00:00:00Z',
  updatedAt: '2026-12-27T00:00:00Z',
};

const wechatMerchant: PaymentMerchant = {
  id: 'merchant-1',
  providerCode: 'wechat_pay',
  providerAccountId: 'pa-1',
  merchantNo: 'mch-1',
  accountMode: 'direct',
  displayName: 'WeChat Production',
  environment: 'production',
  settlementCurrency: 'CNY',
  status: 'active',
  accountNo: 'wechat-production',
  accountName: 'WeChat Production',
  version: '1',
  createdAt: '2026-12-27T00:00:00Z',
  updatedAt: '2026-12-27T00:00:00Z',
};

const sandboxMerchant: PaymentMerchant = {
  ...wechatMerchant,
  id: 'merchant-2',
  merchantNo: 'mch-2',
  displayName: 'WeChat Sandbox',
  environment: 'sandbox',
  accountNo: 'wechat-sandbox',
  accountName: 'WeChat Sandbox',
};

const wechatJsapi: PaymentMethod = {
  id: 'method-1',
  methodKey: 'wechat_jsapi',
  displayName: 'WeChat JSAPI',
  providerCode: 'wechat_pay',
  status: 'active',
};

const wechatH5: PaymentMethod = {
  id: 'method-2',
  methodKey: 'wechat_h5',
  displayName: 'WeChat H5',
  providerCode: 'wechat_pay',
  status: 'active',
};

const alipayQr: PaymentMethod = {
  id: 'method-3',
  methodKey: 'alipay_qr',
  displayName: 'Alipay QR',
  providerCode: 'alipay',
  status: 'active',
};

const binding: MerchantBinding = {
  id: 'binding-1',
  paymentAppId: 'pay-app-1',
  merchantId: 'merchant-1',
  status: 'active',
  confirmationStatus: 'confirmed',
  products: [{ productCode: 'wechat_jsapi', priority: 1, status: 'active' }],
  version: '1',
  createdAt: '2026-12-27T00:00:00Z',
  updatedAt: '2026-12-27T00:00:00Z',
  providerCode: 'wechat_pay',
  merchantNo: 'mch-1',
  merchantName: 'WeChat Production',
  environment: 'production',
  merchantStatus: 'active',
  providerAccountId: 'pa-1',
};

function pageOf(items: readonly AppResponse[] = [app]): EnterpriseAdminAppCenterPage {
  return { items, page: 1, pageSize: 20, totalItems: String(items.length), hasMore: false };
}

function createService(overrides: Partial<EnterpriseAdminAppCenterService> = {}): EnterpriseAdminAppCenterService {
  const service: EnterpriseAdminAppCenterService = {
    listApps: vi.fn(async (_query: EnterpriseAdminAppCenterQuery): Promise<EnterpriseAdminAppCenterPage> => pageOf()),
    listPaymentApps: vi.fn(async (): Promise<readonly PaymentApp[]> => [paymentApp]),
    listPaymentMerchants: vi.fn(async (): Promise<readonly PaymentMerchant[]> => [wechatMerchant, sandboxMerchant]),
    listPaymentMethods: vi.fn(async (): Promise<readonly PaymentMethod[]> => [wechatJsapi, wechatH5, alipayQr]),
    listMerchantBindings: vi.fn(async (): Promise<readonly MerchantBinding[]> => [binding]),
    createPaymentApp: vi.fn(async (command: CreatePaymentAppCommand): Promise<PaymentApp> => ({
      ...paymentApp,
      id: 'pay-app-created',
      providerCode: command.providerCode,
      providerAppId: command.providerAppId,
      appKind: command.appKind,
      sourceId: command.sourceId,
    })),
    createMerchantBinding: vi.fn(async (command: CreateMerchantBindingCommand): Promise<MerchantBinding> => ({
      ...binding,
      id: 'binding-created',
      merchantId: command.merchantId,
      merchantNo: command.merchantId === 'merchant-2' ? 'mch-2' : 'mch-1',
      merchantName: command.merchantId === 'merchant-2' ? 'WeChat Sandbox' : 'WeChat Production',
      environment: command.merchantId === 'merchant-2' ? 'sandbox' : 'production',
      confirmationStatus: command.confirmed ? 'confirmed' : 'pending',
      products: command.productCodes.map((productCode) => ({ productCode, priority: 1, status: 'active' })),
    })),
    updateMerchantBinding: vi.fn(async (
      bindingId: string,
      command: UpdateMerchantBindingCommand,
    ): Promise<MerchantBinding> => ({
      ...binding,
      id: bindingId,
      ...(command.status === undefined ? {} : { status: command.status }),
      ...(command.confirmed === undefined ? {} : { confirmationStatus: command.confirmed ? 'confirmed' : 'pending' }),
    })),
    deleteMerchantBinding: vi.fn(async (): Promise<void> => undefined),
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
    expect(screen.getByText('This organization has not deployed any application. Deployed applications appear here and can be configured with payment associations.')).toBeTruthy();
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

  it('resets to page one and issues one list read when the kind filter changes from a later page', async () => {
    const listApps = vi.fn(async (query: EnterpriseAdminAppCenterQuery): Promise<EnterpriseAdminAppCenterPage> => ({
      ...pageOf(),
      page: query.page,
      hasMore: query.page === 1,
    }));
    const service = createService({ listApps });
    render(<AdminAppCenterPage service={service} locale="en-US" />);
    await screen.findByText('Enterprise Portal');

    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    await waitFor(() => expect(listApps).toHaveBeenLastCalledWith(expect.objectContaining({ page: 2 })));

    listApps.mockClear();
    fireEvent.change(screen.getByLabelText('Application type'), { target: { value: 'WECHAT_MINIPROGRAM' } });

    await waitFor(() => {
      const last = listApps.mock.calls.at(-1)?.[0];
      expect(last).toMatchObject({ appKind: 'WECHAT_MINIPROGRAM', page: 1 });
    });
    expect(listApps).toHaveBeenCalledTimes(1);
  });

  it('opens the payment settings dialog and shows the payment identity and bound merchants', async () => {
    const service = createService();
    render(<AdminAppCenterPage service={service} locale="en-US" />);
    await screen.findByText('Enterprise Portal');

    fireEvent.click(screen.getByRole('button', { name: 'Payment settings' }));
    const dialog = await screen.findByRole('dialog');
    expect(await within(dialog).findByText('wx-app-1')).toBeTruthy();
    expect(within(dialog).getByText('Payment application identity')).toBeTruthy();
    expect(within(dialog).getByText('Payment application identity ID (pass as paymentAppId at checkout): pay-app-1')).toBeTruthy();
    expect(await within(dialog).findByText('WeChat Production')).toBeTruthy();
    expect(within(dialog).getByText(/Merchant No\. mch-1 · Production/u)).toBeTruthy();
    expect(within(dialog).getByText('Products: wechat_jsapi')).toBeTruthy();
    expect(within(dialog).getByText('Confirmed · Enabled')).toBeTruthy();
    expect(within(dialog).getByText('Customer portal')).toBeTruthy();
    expect(within(dialog).getByRole('button', { name: 'Disable' })).toBeTruthy();
  });

  it('registers a missing payment application identity with app kind mapping and idempotency', async () => {
    const createPaymentApp = vi.fn(async (command: CreatePaymentAppCommand, _idempotencyKey: string): Promise<PaymentApp> => ({
      ...paymentApp,
      id: 'pay-app-created',
      providerCode: command.providerCode,
      providerAppId: command.providerAppId,
      appKind: command.appKind,
    }));
    const service = createService({
      listPaymentApps: vi.fn(async () => []),
      createPaymentApp,
    });
    render(<AdminAppCenterPage service={service} locale="en-US" />);
    await screen.findByText('Enterprise Portal');

    fireEvent.click(screen.getByRole('button', { name: 'Payment settings' }));
    const dialog = await screen.findByRole('dialog');
    expect(await within(dialog).findByText('Register the application payment identity')).toBeTruthy();

    fireEvent.click(within(dialog).getByRole('button', { name: 'Register payment identity' }));
    expect(await within(dialog).findByText('Enter the payment application AppID.')).toBeTruthy();
    expect(createPaymentApp).not.toHaveBeenCalled();

    fireEvent.change(within(dialog).getByLabelText('Payment application AppID'), { target: { value: ' wx-app-new ' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Register payment identity' }));

    await waitFor(() => expect(createPaymentApp).toHaveBeenCalledTimes(1));
    expect(createPaymentApp.mock.calls[0]?.[0]).toEqual({
      providerCode: 'wechat_pay',
      providerAppId: 'wx-app-new',
      appKind: 'web_app',
      sourceKind: 'deploy_application',
      sourceId: '390908567244247040',
      displayName: 'Enterprise Portal',
    });
    expect(createPaymentApp.mock.calls[0]?.[1]).toMatch(/^ea-app-payment-identity-/u);
    expect(await screen.findByText('Application payment identity registered. You can now link payment merchants.')).toBeTruthy();
  });

  it('links a payment merchant with selected products and confirmation state', async () => {
    const createMerchantBinding = vi.fn(async (command: CreateMerchantBindingCommand, _idempotencyKey: string): Promise<MerchantBinding> => ({
      ...binding,
      id: 'binding-created',
      merchantId: command.merchantId,
      products: command.productCodes.map((productCode) => ({ productCode, priority: 1, status: 'active' })),
      confirmationStatus: command.confirmed ? 'confirmed' : 'pending',
    }));
    const service = createService({ createMerchantBinding });
    render(<AdminAppCenterPage service={service} locale="en-US" />);
    await screen.findByText('Enterprise Portal');

    fireEvent.click(screen.getByRole('button', { name: 'Payment settings' }));
    const dialog = await screen.findByRole('dialog');
    await within(dialog).findByText('wx-app-1');

    fireEvent.click(within(dialog).getByRole('button', { name: 'Link payment account' }));
    fireEvent.change(within(dialog).getByLabelText('Payment merchant'), { target: { value: 'merchant-2' } });
    fireEvent.click(within(dialog).getByLabelText('WeChat H5'));
    fireEvent.click(within(dialog).getByLabelText(/I have confirmed this merchant number/u));
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save link' }));

    await waitFor(() => expect(createMerchantBinding).toHaveBeenCalledTimes(1));
    expect(createMerchantBinding.mock.calls[0]?.[0]).toEqual({
      paymentAppId: 'pay-app-1',
      merchantId: 'merchant-2',
      productCodes: ['wechat_jsapi', 'wechat_h5'],
      confirmed: true,
    });
    expect(createMerchantBinding.mock.calls[0]?.[1]).toMatch(/^ea-app-merchant-binding-/u);
    expect(await screen.findByText('Payment merchant link saved and enabled.')).toBeTruthy();
  });

  it('requires a merchant and at least one payment product before linking', async () => {
    const createMerchantBinding = vi.fn();
    const service = createService({ createMerchantBinding });
    render(<AdminAppCenterPage service={service} locale="en-US" />);
    await screen.findByText('Enterprise Portal');

    fireEvent.click(screen.getByRole('button', { name: 'Payment settings' }));
    const dialog = await screen.findByRole('dialog');
    await within(dialog).findByText('wx-app-1');

    fireEvent.click(within(dialog).getByRole('button', { name: 'Link payment account' }));
    fireEvent.click(within(dialog).getByLabelText('WeChat JSAPI'));
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save link' }));

    expect(await within(dialog).findByText('Select at least one payment product.')).toBeTruthy();
    expect(createMerchantBinding).not.toHaveBeenCalled();
  });

  it('confirms a pending merchant link and enables it', async () => {
    const pendingBinding: MerchantBinding = {
      ...binding,
      id: 'binding-pending',
      confirmationStatus: 'pending',
      status: 'inactive',
    };
    const updateMerchantBinding = vi.fn(async (): Promise<MerchantBinding> => ({
      ...pendingBinding,
      confirmationStatus: 'confirmed',
      status: 'active',
    }));
    const service = createService({
      listMerchantBindings: vi.fn(async () => [pendingBinding]),
      updateMerchantBinding,
    });
    render(<AdminAppCenterPage service={service} locale="en-US" />);
    await screen.findByText('Enterprise Portal');

    fireEvent.click(screen.getByRole('button', { name: 'Payment settings' }));
    const dialog = await screen.findByRole('dialog');
    expect(await within(dialog).findByText('Pending · Disabled')).toBeTruthy();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Confirm and enable' }));

    await waitFor(() => expect(updateMerchantBinding).toHaveBeenCalledTimes(1));
    expect(updateMerchantBinding.mock.calls[0]).toEqual([
      'binding-pending',
      { confirmed: true, status: 'active' },
      expect.stringMatching(/^ea-app-merchant-binding-update-/u),
    ]);
    expect(await screen.findByText('Payment merchant link confirmed and enabled.')).toBeTruthy();
  });

  it('disables and re-enables a confirmed merchant link', async () => {
    const updateMerchantBinding = vi.fn(async (): Promise<MerchantBinding> => ({ ...binding, status: 'inactive' }));
    const service = createService({ updateMerchantBinding });
    render(<AdminAppCenterPage service={service} locale="en-US" />);
    await screen.findByText('Enterprise Portal');

    fireEvent.click(screen.getByRole('button', { name: 'Payment settings' }));
    const dialog = await screen.findByRole('dialog');
    await within(dialog).findByText('Confirmed · Enabled');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Disable' }));

    await waitFor(() => expect(updateMerchantBinding).toHaveBeenCalledTimes(1));
    expect(updateMerchantBinding.mock.calls[0]).toEqual([
      'binding-1',
      { status: 'inactive' },
      expect.stringMatching(/^ea-app-merchant-binding-update-/u),
    ]);
    expect(await screen.findByText('Payment merchant link disabled.')).toBeTruthy();
  });

  it('deletes a pending merchant link', async () => {
    const pendingBinding: MerchantBinding = {
      ...binding,
      id: 'binding-pending',
      confirmationStatus: 'pending',
      status: 'inactive',
    };
    const deleteMerchantBinding = vi.fn(async (): Promise<void> => undefined);
    const service = createService({
      listMerchantBindings: vi.fn(async () => [pendingBinding]),
      deleteMerchantBinding,
    });
    render(<AdminAppCenterPage service={service} locale="en-US" />);
    await screen.findByText('Enterprise Portal');

    fireEvent.click(screen.getByRole('button', { name: 'Payment settings' }));
    const dialog = await screen.findByRole('dialog');
    await within(dialog).findByText('Pending · Disabled');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Delete' }));

    await waitFor(() => expect(deleteMerchantBinding).toHaveBeenCalledWith('binding-pending'));
    expect(await screen.findByText('Payment merchant link deleted.')).toBeTruthy();
  });

  it('switches provider and offers identity registration for an unregistered provider', async () => {
    const listPaymentMethods = vi.fn(async (): Promise<readonly PaymentMethod[]> => [wechatJsapi, wechatH5, alipayQr]);
    const service = createService({ listPaymentMethods });
    render(<AdminAppCenterPage service={service} locale="en-US" />);
    await screen.findByText('Enterprise Portal');

    fireEvent.click(screen.getByRole('button', { name: 'Payment settings' }));
    const dialog = await screen.findByRole('dialog');
    await within(dialog).findByText('wx-app-1');

    fireEvent.change(within(dialog).getByLabelText('Payment provider'), { target: { value: 'alipay' } });

    expect(await within(dialog).findByText('Register the application payment identity')).toBeTruthy();
    expect(within(dialog).getByPlaceholderText('Alipay Open Platform App ID')).toBeTruthy();
    expect(listPaymentMethods).toHaveBeenCalledTimes(1);
  });

  it('shows the empty merchant state and navigates to payment configuration', async () => {
    const onOpenPaymentConfig = vi.fn();
    const service = createService({
      listPaymentMerchants: vi.fn(async () => []),
    });
    render(
      <AdminAppCenterPage
        service={service}
        locale="en-US"
        onOpenPaymentConfig={onOpenPaymentConfig}
      />,
    );
    await screen.findByText('Enterprise Portal');

    fireEvent.click(screen.getByRole('button', { name: 'Payment settings' }));
    const dialog = await screen.findByRole('dialog');
    await within(dialog).findByText('wx-app-1');

    expect(await within(dialog).findByText('No active payment merchant is available for this provider. Create and activate one in Payment configuration first.')).toBeTruthy();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Open payment configuration' }));
    expect(onOpenPaymentConfig).toHaveBeenCalledTimes(1);
  });

  it('shows payment settings load failure with retry', async () => {
    const listPaymentApps = vi.fn()
      .mockRejectedValueOnce(new EnterpriseAdminAppCenterServiceError('SERVER_FAILED', 'failed', undefined))
      .mockResolvedValueOnce([paymentApp]);
    const service = createService({ listPaymentApps });
    render(<AdminAppCenterPage service={service} locale="en-US" />);
    await screen.findByText('Enterprise Portal');

    fireEvent.click(screen.getByRole('button', { name: 'Payment settings' }));
    const dialog = await screen.findByRole('dialog');
    expect(await within(dialog).findByText('Failed to load payment settings')).toBeTruthy();
    expect(within(dialog).getByText('The deployment or payment service is temporarily unavailable. Try again later.')).toBeTruthy();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Retry' }));
    expect(await within(dialog).findByText('wx-app-1')).toBeTruthy();
    expect(listPaymentApps).toHaveBeenCalledTimes(2);
  });
});
