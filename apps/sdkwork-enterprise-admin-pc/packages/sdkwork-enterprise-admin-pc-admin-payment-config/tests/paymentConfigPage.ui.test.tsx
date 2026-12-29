// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type {
  CreateProviderAccountCommand,
  CredentialRotateCommand,
  ProviderAccount,
  ProviderAccountTestResult,
  UpdateProviderAccountCommand,
} from '@sdkwork/payment-backend-sdk';
import {
  EnterpriseAdminPaymentConfigServiceError,
  type EnterpriseAdminPaymentAccountsPage,
  type EnterpriseAdminPaymentAccountsQuery,
  type EnterpriseAdminPaymentConfigService,
  type EnterpriseAdminPaymentCredentialPreviews,
} from '../src/services/enterpriseAdminPaymentConfigService.ts';
import { AdminPaymentConfigPage } from '../src/pages/AdminPaymentConfigPage.tsx';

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
  capabilities: { pay: true, refund: true },
  status: 'active',
  metadata: { appId: 'app-1' },
  lastTestedAt: '2026-12-16T10:00:00Z',
  lastTestStatus: 'success',
  createdAt: '2026-12-16T10:00:00Z',
  updatedAt: '2026-12-16T10:00:00Z',
};

function pageOf(items: readonly ProviderAccount[] = [account]): EnterpriseAdminPaymentAccountsPage {
  return { items, page: 1, pageSize: 20, totalItems: String(items.length), hasMore: false };
}

function createService(overrides: Partial<EnterpriseAdminPaymentConfigService> = {}): EnterpriseAdminPaymentConfigService {
  const service: EnterpriseAdminPaymentConfigService = {
    listAccounts: vi.fn(async (_query: EnterpriseAdminPaymentAccountsQuery): Promise<EnterpriseAdminPaymentAccountsPage> => pageOf()),
    createAccount: vi.fn(async (_command: CreateProviderAccountCommand, _key: string): Promise<ProviderAccount> => account),
    updateAccount: vi.fn(async (_id: string, _command: UpdateProviderAccountCommand, _key: string): Promise<ProviderAccount> => account),
    deleteAccount: vi.fn(async (_id: string): Promise<void> => undefined),
    testAccount: vi.fn(async (_id: string, _key: string): Promise<ProviderAccountTestResult> => ({
      ok: true,
      providerCode: 'alipay',
      environment: 'production',
      pspResponseCode: '200',
      diagnostic: 'provider reachable',
      testedAt: '2026-12-16T10:00:00Z',
    })),
    readCredentialPreviews: vi.fn(async (id: string): Promise<EnterpriseAdminPaymentCredentialPreviews> => ({
      providerAccountId: id,
      primarySecretPreview: '****1234',
      webhookSecretPreview: '',
      certificatePreview: '****cert',
    })),
    rotateCredentials: vi.fn(async (_id: string, _command: CredentialRotateCommand, _key: string): Promise<ProviderAccount> => account),
  };
  return { ...service, ...overrides };
}

afterEach(cleanup);

describe('admin payment configuration page', () => {
  it('renders the loading state and then the live payment accounts', async () => {
    const pending: { resolve: ((page: EnterpriseAdminPaymentAccountsPage) => void) | null } = { resolve: null };
    const listAccounts = vi.fn((_query: EnterpriseAdminPaymentAccountsQuery) => new Promise<EnterpriseAdminPaymentAccountsPage>((resolve) => {
      pending.resolve = resolve;
    }));
    const service = createService({ listAccounts });
    render(<AdminPaymentConfigPage service={service} locale="en-US" />);

    expect(screen.getByText('Loading payment accounts…')).toBeTruthy();
    expect(listAccounts).toHaveBeenCalledTimes(1);
    pending.resolve?.(pageOf());
    expect(await screen.findByText('Enterprise Alipay')).toBeTruthy();
    expect(screen.getByText('alipay-production-abc123')).toBeTruthy();
    expect(screen.getByText('2088000000000001')).toBeTruthy();
    expect(screen.getByText('1 accounts in total')).toBeTruthy();
  });

  it('renders the empty state with the create action', async () => {
    const service = createService({ listAccounts: vi.fn(async () => pageOf([])) });
    render(<AdminPaymentConfigPage service={service} locale="en-US" />);

    expect(await screen.findByText('No payment accounts yet')).toBeTruthy();
    expect(screen.getByText('Add a payment account, then bind it to an application in Deployed applications.')).toBeTruthy();
    expect(screen.getAllByRole('button', { name: 'Add payment account' }).length).toBeGreaterThan(0);
  });

  it('renders the error state and retries the list', async () => {
    const listAccounts = vi.fn()
      .mockRejectedValueOnce(new EnterpriseAdminPaymentConfigServiceError('PERMISSION_DENIED', 'denied', undefined))
      .mockResolvedValueOnce(pageOf());
    const service = createService({ listAccounts });
    render(<AdminPaymentConfigPage service={service} locale="en-US" />);

    expect(await screen.findByText('Failed to load payment accounts')).toBeTruthy();
    expect(screen.getByText('This account cannot manage payment accounts.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(await screen.findByText('Enterprise Alipay')).toBeTruthy();
    expect(listAccounts).toHaveBeenCalledTimes(2);
  });

  it('sends provider, environment and status filters to the server-side list', async () => {
    const listAccounts = vi.fn(async (_query: EnterpriseAdminPaymentAccountsQuery) => pageOf());
    const service = createService({ listAccounts });
    render(<AdminPaymentConfigPage service={service} locale="en-US" />);
    await screen.findByText('Enterprise Alipay');

    fireEvent.change(screen.getByLabelText('Provider'), { target: { value: 'alipay' } });
    fireEvent.change(screen.getByLabelText('Environment'), { target: { value: 'production' } });
    fireEvent.change(screen.getByLabelText('Status'), { target: { value: 'active' } });

    await waitFor(() => {
      const last = listAccounts.mock.calls.at(-1)?.[0];
      expect(last).toMatchObject({ providerCode: 'alipay', environment: 'production', status: 'active', page: 1 });
    });
  });

  it('resets to page one and issues one list read when a filter changes from a later page', async () => {
    const listAccounts = vi.fn(async (query: EnterpriseAdminPaymentAccountsQuery): Promise<EnterpriseAdminPaymentAccountsPage> => ({
      ...pageOf(),
      page: query.page,
      hasMore: query.page === 1,
    }));
    const service = createService({ listAccounts });
    render(<AdminPaymentConfigPage service={service} locale="en-US" />);
    await screen.findByText('Enterprise Alipay');

    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    await waitFor(() => expect(listAccounts).toHaveBeenLastCalledWith(expect.objectContaining({ page: 2 })));

    listAccounts.mockClear();
    fireEvent.change(screen.getByLabelText('Provider'), { target: { value: 'alipay' } });

    await waitFor(() => {
      expect(listAccounts).toHaveBeenLastCalledWith(expect.objectContaining({ providerCode: 'alipay', page: 1 }));
    });
    expect(listAccounts).toHaveBeenCalledTimes(1);
  });

  it('creates a payment account with a validated command and reloads', async () => {
    const createAccount = vi.fn(async (_command: CreateProviderAccountCommand, _key: string): Promise<ProviderAccount> => account);
    const listAccounts = vi.fn(async (_query: EnterpriseAdminPaymentAccountsQuery): Promise<EnterpriseAdminPaymentAccountsPage> => pageOf());
    const service = createService({ createAccount, listAccounts });
    render(<AdminPaymentConfigPage service={service} locale="en-US" />);
    await screen.findByText('Enterprise Alipay');

    fireEvent.click(screen.getByRole('button', { name: 'Add payment account' }));
    const dialog = await screen.findByRole('dialog');

    // Step 1 — choose the provider from the radio cards.
    const alipay = within(dialog).getByRole('radio', { name: /^Alipay/ });
    fireEvent.click(alipay);
    expect(alipay.getAttribute('aria-checked')).toBe('true');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Next' }));

    // Step 2 — merchant, environment and ownership basics.
    fireEvent.change(within(dialog).getByLabelText(/^Merchant id/), { target: { value: '2088999999999999' } });
    fireEvent.change(within(dialog).getByLabelText(/^Account name/), { target: { value: 'New Alipay' } });
    fireEvent.click(within(dialog).getByRole('radio', { name: /^Production/ }));
    fireEvent.click(within(dialog).getByRole('button', { name: 'Next' }));

    // Step 3 — provider-aware credential field and review.
    expect(within(dialog).getByText('Review account')).toBeTruthy();
    fireEvent.change(within(dialog).getByLabelText(/^Alipay application private key/), { target: { value: 'top-secret' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Create account' }));

    await waitFor(() => expect(createAccount).toHaveBeenCalledTimes(1));
    const createCall = createAccount.mock.calls[0];
    expect(createCall).toBeDefined();
    if (createCall === undefined) return;
    const [command, key] = createCall;
    expect(command).toMatchObject({
      providerCode: 'alipay',
      environment: 'production',
      merchantId: '2088999999999999',
      accountName: 'New Alipay',
      countryCode: 'CN',
      settlementCurrency: 'CNY',
      primarySecret: 'top-secret',
      status: 'active',
      capabilities: { pay: true, refund: true, close: true, query: true, reconcile: false, download: false },
      metadata: { signType: 'RSA2' },
    });
    expect(typeof key).toBe('string');
    expect(key.length).toBeGreaterThan(0);
    expect(await screen.findByText('Payment account created: alipay-production-abc123.')).toBeTruthy();
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(listAccounts.mock.calls.length).toBeGreaterThanOrEqual(2);
  });

  it('shows client-side validation and never calls the service for an invalid form', async () => {
    const createAccount = vi.fn(async (): Promise<ProviderAccount> => account);
    const service = createService({ createAccount });
    render(<AdminPaymentConfigPage service={service} locale="en-US" />);
    await screen.findByText('Enterprise Alipay');

    fireEvent.click(screen.getByRole('button', { name: 'Add payment account' }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Next' }));
    expect(within(dialog).queryByRole('radiogroup', { name: 'Provider' })).toBeNull();

    fireEvent.click(within(dialog).getByRole('button', { name: 'Next' }));

    expect(await within(dialog).findByText('Merchant id is required.')).toBeTruthy();
    expect(createAccount).not.toHaveBeenCalled();

    fireEvent.change(within(dialog).getByLabelText(/^Merchant id/), { target: { value: '2088999999999999' } });
    fireEvent.change(within(dialog).getByLabelText(/^Country\/region code/), { target: { value: 'C1' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Next' }));
    expect(await within(dialog).findByText('Country/region code must be two uppercase letters.')).toBeTruthy();
    expect(createAccount).not.toHaveBeenCalled();

    // Fixing the basics lets the wizard advance; the credential step then
    // blocks an empty primary secret before any request is sent.
    fireEvent.change(within(dialog).getByLabelText(/^Country\/region code/), { target: { value: 'CN' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Next' }));
    fireEvent.click(within(dialog).getByRole('button', { name: 'Create account' }));
    expect(await within(dialog).findByText('Primary secret is required.')).toBeTruthy();
    expect(createAccount).not.toHaveBeenCalled();
  });

  it('edits an account without resending the stored secrets', async () => {
    const updateAccount = vi.fn(async (_id: string, _command: UpdateProviderAccountCommand, _key: string): Promise<ProviderAccount> => account);
    const service = createService({ updateAccount });
    render(<AdminPaymentConfigPage service={service} locale="en-US" />);
    await screen.findByText('Enterprise Alipay');

    fireEvent.click(screen.getByRole('button', { name: 'Edit' }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).queryByRole('radiogroup', { name: 'Provider' })).toBeNull();
    expect(within(dialog).getByText('The provider cannot be changed after creation.')).toBeTruthy();
    fireEvent.change(within(dialog).getByLabelText(/^Merchant id/), { target: { value: '2088777777777777' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Next' }));
    expect((within(dialog).getByLabelText(/^Alipay application private key/) as HTMLTextAreaElement).value).toBe('');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(updateAccount).toHaveBeenCalledTimes(1));
    const [id, command] = updateAccount.mock.calls[0] ?? [];
    expect(id).toBe('pa-1');
    expect(command).toMatchObject({ merchantId: '2088777777777777' });
    expect(command).not.toHaveProperty('primarySecret');
    expect(command).not.toHaveProperty('webhookSecret');
    expect(command).not.toHaveProperty('certificate');
    expect(command).toMatchObject({ metadata: { appId: 'app-1', signType: 'RSA2' } });
  });

  it('keeps the provider fields in sync with the selected provider and verification mode', async () => {
    const service = createService();
    render(<AdminPaymentConfigPage service={service} locale="en-US" />);
    await screen.findByText('Enterprise Alipay');

    fireEvent.click(screen.getByRole('button', { name: 'Add payment account' }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByRole('radio', { name: /^WeChat Pay/ }));
    fireEvent.click(within(dialog).getByRole('button', { name: 'Next' }));
    fireEvent.change(within(dialog).getByLabelText(/^Merchant id/), { target: { value: '1900000001' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Next' }));

    expect(within(dialog).getByLabelText(/^WeChat Pay merchant API private key/)).toBeTruthy();
    expect(within(dialog).getByLabelText(/^WeChat API v3 key/)).toBeTruthy();
    expect(within(dialog).getByLabelText(/^WeChat Pay public key$/)).toBeTruthy();
    expect(within(dialog).getByLabelText(/^Merchant certificate serial number/)).toBeTruthy();
    expect(within(dialog).getByLabelText(/^WeChat Pay public key id/)).toBeTruthy();

    fireEvent.change(within(dialog).getByLabelText(/^Signature verification/), { target: { value: 'platform_certificate' } });
    expect(await within(dialog).findByLabelText(/^WeChat platform certificate/)).toBeTruthy();
    expect(within(dialog).getByLabelText(/^Platform certificate serial number/)).toBeTruthy();
    expect(within(dialog).queryByLabelText(/^WeChat Pay public key id/)).toBeNull();
  });

  it('sends advanced capabilities and structured provider metadata', async () => {
    const createAccount = vi.fn(async (_command: CreateProviderAccountCommand, _key: string): Promise<ProviderAccount> => account);
    const service = createService({ createAccount });
    render(<AdminPaymentConfigPage service={service} locale="en-US" />);
    await screen.findByText('Enterprise Alipay');

    fireEvent.click(screen.getByRole('button', { name: 'Add payment account' }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByRole('radio', { name: /^WeChat Pay/ }));
    fireEvent.click(within(dialog).getByRole('button', { name: 'Next' }));
    fireEvent.change(within(dialog).getByLabelText(/^Merchant id/), { target: { value: '1900000001' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Next' }));
    fireEvent.change(within(dialog).getByLabelText(/^WeChat Pay merchant API private key/), { target: { value: 'merchant-key' } });
    fireEvent.change(within(dialog).getByLabelText(/^App ID/), { target: { value: 'wx1234567890' } });
    fireEvent.change(within(dialog).getByLabelText(/^Merchant certificate serial number/), { target: { value: 'SERIAL-001' } });
    fireEvent.change(within(dialog).getByLabelText(/^WeChat Pay public key id/), { target: { value: 'PUB_KEY_ID_ABC' } });
    fireEvent.change(within(dialog).getByLabelText(/^Callback URL/), { target: { value: 'https://pay.example.com/notify' } });

    fireEvent.click(within(dialog).getByRole('button', { name: /Advanced settings/ }));
    fireEvent.click(within(dialog).getByRole('checkbox', { name: 'Refund' }));
    fireEvent.click(within(dialog).getByRole('checkbox', { name: 'Download statements' }));
    fireEvent.change(within(dialog).getByLabelText(/^Extra metadata/), { target: { value: '{"customFlag":true}' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Create account' }));

    await waitFor(() => expect(createAccount).toHaveBeenCalledTimes(1));
    const command = createAccount.mock.calls[0]?.[0];
    expect(command?.capabilities).toEqual({ pay: true, refund: false, close: true, query: true, reconcile: false, download: true });
    expect(command?.metadata).toEqual({
      appId: 'wx1234567890',
      merchantSerialNo: 'SERIAL-001',
      signVerifyMode: 'wechatpay_public_key',
      wechatpayPublicKeyId: 'PUB_KEY_ID_ABC',
      notifyUrl: 'https://pay.example.com/notify',
      customFlag: true,
    });
  });

  it('rejects malformed extra metadata and opens the advanced section with the field error', async () => {
    const createAccount = vi.fn(async (): Promise<ProviderAccount> => account);
    const service = createService({ createAccount });
    render(<AdminPaymentConfigPage service={service} locale="en-US" />);
    await screen.findByText('Enterprise Alipay');

    fireEvent.click(screen.getByRole('button', { name: 'Add payment account' }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Next' }));
    fireEvent.change(within(dialog).getByLabelText(/^Merchant id/), { target: { value: 'merchant-1' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Next' }));
    fireEvent.change(within(dialog).getByLabelText(/^Stripe Secret Key/), { target: { value: 'sk_test_123' } });
    fireEvent.click(within(dialog).getByRole('button', { name: /Advanced settings/ }));
    fireEvent.change(within(dialog).getByLabelText(/^Extra metadata/), { target: { value: '[1,2]' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Create account' }));

    expect(await within(dialog).findByText('Extra metadata must be a valid JSON object.')).toBeTruthy();
    expect(createAccount).not.toHaveBeenCalled();
  });

  it('returns to the provider step through the stepper and supports arrow keys on the radio cards', async () => {
    const service = createService();
    render(<AdminPaymentConfigPage service={service} locale="en-US" />);
    await screen.findByText('Enterprise Alipay');

    fireEvent.click(screen.getByRole('button', { name: 'Add payment account' }));
    const dialog = await screen.findByRole('dialog');
    const stripe = within(dialog).getByRole('radio', { name: /^Stripe/ });
    expect(stripe.getAttribute('aria-checked')).toBe('true');
    fireEvent.keyDown(within(dialog).getByRole('radiogroup', { name: 'Provider' }), { key: 'ArrowRight' });
    expect(within(dialog).getByRole('radio', { name: /^Alipay/ }).getAttribute('aria-checked')).toBe('true');
    fireEvent.keyDown(within(dialog).getByRole('radiogroup', { name: 'Provider' }), { key: 'End' });
    expect(within(dialog).getByRole('radio', { name: /^Sandbox/ }).getAttribute('aria-checked')).toBe('true');

    fireEvent.click(within(dialog).getByRole('button', { name: 'Next' }));
    expect(within(dialog).getByRole('button', { name: 'Choose provider' }).getAttribute('aria-current')).toBeNull();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Choose provider' }));
    expect(within(dialog).getByRole('radiogroup', { name: 'Provider' })).toBeTruthy();
  });

  it('deletes an account after confirming the alert dialog', async () => {
    const deleteAccount = vi.fn(async (_id: string): Promise<void> => undefined);
    const service = createService({ deleteAccount });
    render(<AdminPaymentConfigPage service={service} locale="en-US" />);
    await screen.findByText('Enterprise Alipay');

    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
    const dialog = await screen.findByRole('alertdialog');
    expect(within(dialog).getByText('Delete payment account')).toBeTruthy();
    expect(within(dialog).getByText(/Enterprise Alipay/)).toBeTruthy();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Delete' }));

    await waitFor(() => expect(deleteAccount).toHaveBeenCalledWith('pa-1'));
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
  });

  it('runs the connectivity test and shows the safe diagnostic', async () => {
    const testAccount = vi.fn(async (): Promise<ProviderAccountTestResult> => ({
      ok: false,
      providerCode: 'alipay',
      environment: 'production',
      pspResponseCode: '401',
      diagnostic: 'signature rejected by provider',
      testedAt: '2026-12-16T10:00:00Z',
    }));
    const service = createService({ testAccount });
    render(<AdminPaymentConfigPage service={service} locale="en-US" />);
    await screen.findByText('Enterprise Alipay');

    fireEvent.click(screen.getByRole('button', { name: 'Test' }));
    await waitFor(() => expect(testAccount).toHaveBeenCalledTimes(1));
    expect(await screen.findByText('Connectivity test result · Enterprise Alipay')).toBeTruthy();
    expect(screen.getByText(/signature rejected by provider/)).toBeTruthy();
    expect(screen.getAllByRole('alert').some((element) => element.textContent?.includes('Connectivity test result'))).toBe(true);
  });

  it('opens the credentials dialog with masked previews and rotates credentials', async () => {
    const readCredentialPreviews = vi.fn(async (id: string): Promise<EnterpriseAdminPaymentCredentialPreviews> => ({
      providerAccountId: id,
      primarySecretPreview: '****1234',
      webhookSecretPreview: '',
      certificatePreview: '****cert',
    }));
    const rotateCredentials = vi.fn(async (_id: string, _command: CredentialRotateCommand, _key: string): Promise<ProviderAccount> => account);
    const service = createService({ readCredentialPreviews, rotateCredentials });
    render(<AdminPaymentConfigPage service={service} locale="en-US" />);
    await screen.findByText('Enterprise Alipay');

    fireEvent.click(screen.getByRole('button', { name: 'Credentials' }));
    const dialog = await screen.findByRole('dialog');
    expect(await within(dialog).findByText('****1234')).toBeTruthy();
    expect(within(dialog).getByText('****cert')).toBeTruthy();
    fireEvent.change(within(dialog).getByLabelText(/^New primary secret/), { target: { value: 'rotated-secret' } });
    fireEvent.click(within(dialog).getByRole('checkbox', { name: 'Invalidate the previous credential version' }));
    fireEvent.click(within(dialog).getByRole('button', { name: 'Replace credentials' }));

    await waitFor(() => expect(rotateCredentials).toHaveBeenCalledTimes(1));
    const [id, command] = rotateCredentials.mock.calls[0] ?? [];
    expect(id).toBe('pa-1');
    expect(command).toMatchObject({ primarySecret: 'rotated-secret', invalidatePrevious: true });
    expect(command).not.toHaveProperty('webhookSecret');
  });
});
