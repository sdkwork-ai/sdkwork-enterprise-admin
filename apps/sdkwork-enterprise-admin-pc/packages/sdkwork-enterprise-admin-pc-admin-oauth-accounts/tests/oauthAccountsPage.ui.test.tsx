// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  EnterpriseAdminOAuthAccountServiceError,
  type EnterpriseAdminOAuthAccount,
  type EnterpriseAdminOAuthAccountCreateInput,
  type EnterpriseAdminOAuthAccountService,
  type EnterpriseAdminOAuthAccountUpdateInput,
  type EnterpriseAdminOAuthAccountsPage,
  type EnterpriseAdminOAuthAccountsQuery,
} from '../src/services/enterpriseAdminOAuthAccountService.ts';
import { AdminOAuthAccountsPage } from '../src/pages/AdminOAuthAccountsPage.tsx';

const official: EnterpriseAdminOAuthAccount = {
  id: 'ora-1',
  integrationId: 'int-1',
  providerCode: 'wechat',
  resourceAccountCode: 'oa-wx123',
  resourceAccountKind: 'official_account',
  displayName: 'Enterprise Official',
  providerAccountId: 'wx123',
  providerAccountType: 'service',
  providerAccountOriginalId: 'gh_abc123',
  accessMode: 'operator_managed',
  enabled: true,
  status: 'active',
  authorizationStatus: 'pending',
  verificationStatus: 'pending',
  lastVerifiedAt: null,
  createdAt: '2026-12-16T10:00:00Z',
  updatedAt: '2026-12-16T10:00:00Z',
};

const mini: EnterpriseAdminOAuthAccount = {
  ...official,
  id: 'ora-2',
  integrationId: 'int-2',
  providerCode: 'wechat_mini_program',
  resourceAccountCode: 'mini-wx456',
  resourceAccountKind: 'mini_program',
  displayName: 'Enterprise Mini',
  providerAccountId: 'wx456',
  providerAccountType: null,
  providerAccountOriginalId: null,
};

function pageOf(items: readonly EnterpriseAdminOAuthAccount[], total = items.length): EnterpriseAdminOAuthAccountsPage {
  return { items, page: 1, pageSize: 20, total, hasMore: total > items.length, truncated: false };
}

function createService(overrides: Partial<EnterpriseAdminOAuthAccountService> = {}): EnterpriseAdminOAuthAccountService {
  const service: EnterpriseAdminOAuthAccountService = {
    listAccounts: vi.fn(async (query: EnterpriseAdminOAuthAccountsQuery): Promise<EnterpriseAdminOAuthAccountsPage> => (
      query.kind === 'official_account' ? pageOf([official]) : pageOf([mini])
    )),
    createAccount: vi.fn(async (input: EnterpriseAdminOAuthAccountCreateInput): Promise<EnterpriseAdminOAuthAccount> => ({
      ...official,
      id: 'ora-new',
      displayName: input.displayName,
      providerAccountId: input.appId,
      resourceAccountKind: input.kind,
      providerAccountType: input.accountType ?? null,
      providerAccountOriginalId: input.originalId ?? null,
      enabled: input.enabled,
    })),
    updateAccount: vi.fn(async (id: string, integrationId: string, input: EnterpriseAdminOAuthAccountUpdateInput): Promise<EnterpriseAdminOAuthAccount> => ({
      ...official,
      id,
      integrationId,
      displayName: input.displayName,
      providerAccountId: input.appId,
      enabled: input.enabled,
    })),
    setAccountEnabled: vi.fn(async (): Promise<void> => undefined),
    deleteAccount: vi.fn(async (): Promise<void> => undefined),
  };
  return { ...service, ...overrides };
}

afterEach(cleanup);

describe('admin OAuth accounts page', () => {
  it('renders the loading state and then the live official accounts', async () => {
    const pending: { resolve: ((page: EnterpriseAdminOAuthAccountsPage) => void) | null } = { resolve: null };
    const listAccounts = vi.fn((_query: EnterpriseAdminOAuthAccountsQuery) => new Promise<EnterpriseAdminOAuthAccountsPage>((resolve) => {
      pending.resolve = resolve;
    }));
    const service = createService({ listAccounts });
    render(<AdminOAuthAccountsPage service={service} locale="en-US" kind="official_account" />);

    expect(screen.getByText('Loading OAuth accounts…')).toBeTruthy();
    expect(listAccounts).toHaveBeenCalledWith(expect.objectContaining({ kind: 'official_account', page: 1, pageSize: 20 }));
    pending.resolve?.(pageOf([official]));
    expect(await screen.findByText('Enterprise Official')).toBeTruthy();
    expect(screen.getByText('wx123')).toBeTruthy();
    expect(screen.getAllByText('Service account').length).toBeGreaterThan(0);
    expect(screen.getByText('Pending authorization')).toBeTruthy();
    expect(screen.getByText('1 accounts in total')).toBeTruthy();
  });

  it('shows the empty state for the page kind and creates from there', async () => {
    const service = createService({ listAccounts: vi.fn(async () => pageOf([])) });
    render(<AdminOAuthAccountsPage service={service} locale="en-US" kind="official_account" />);

    expect(await screen.findByText('No official account yet')).toBeTruthy();
    expect(screen.getByText('Add an official account to use it for WeChat login, web authorization and JSAPI payment.')).toBeTruthy();
    expect(screen.getAllByRole('button', { name: 'Add official account' }).length).toBeGreaterThan(0);
  });

  it('renders the error state and retries the list', async () => {
    const listAccounts = vi.fn()
      .mockRejectedValueOnce(new EnterpriseAdminOAuthAccountServiceError('PERMISSION_DENIED', 'denied', undefined))
      .mockResolvedValueOnce(pageOf([official]));
    const service = createService({ listAccounts });
    render(<AdminOAuthAccountsPage service={service} locale="en-US" kind="official_account" />);

    expect(await screen.findByText('Failed to load OAuth accounts')).toBeTruthy();
    expect(screen.getByText('This account cannot manage OAuth accounts.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(await screen.findByText('Enterprise Official')).toBeTruthy();
    expect(listAccounts).toHaveBeenCalledTimes(2);
  });

  it('loads only mini programs on the mini program page, with no kind tabs', async () => {
    const listAccounts = vi.fn(async (query: EnterpriseAdminOAuthAccountsQuery): Promise<EnterpriseAdminOAuthAccountsPage> => (
      query.kind === 'official_account' ? pageOf([official]) : pageOf([mini])
    ));
    const service = createService({ listAccounts });
    render(<AdminOAuthAccountsPage service={service} locale="en-US" kind="mini_program" />);

    expect(await screen.findByText('Enterprise Mini')).toBeTruthy();
    await waitFor(() => expect(listAccounts).toHaveBeenLastCalledWith(expect.objectContaining({ kind: 'mini_program', page: 1 })));
    expect(screen.getByText('wx456')).toBeTruthy();
    expect(screen.queryByText('Enterprise Official')).toBeNull();
    expect(screen.queryByRole('tab')).toBeNull();
    expect(screen.queryByRole('tablist')).toBeNull();
  });

  it('forwards the search keyword and enabled filter to the service', async () => {
    const listAccounts = vi.fn(async (_query: EnterpriseAdminOAuthAccountsQuery) => pageOf([official]));
    const service = createService({ listAccounts });
    render(<AdminOAuthAccountsPage service={service} locale="en-US" kind="official_account" />);
    await screen.findByText('Enterprise Official');

    fireEvent.change(screen.getByLabelText('Search'), { target: { value: '  wx123 ' } });
    await waitFor(() => expect(listAccounts).toHaveBeenLastCalledWith(expect.objectContaining({ q: 'wx123' })), { timeout: 3000 });
    fireEvent.change(screen.getByLabelText('Status'), { target: { value: 'disabled' } });
    await waitFor(() => expect(listAccounts).toHaveBeenLastCalledWith(expect.objectContaining({ enabled: false })));
  });

  it('resets to page one and issues one list read when a filter changes from a later page', async () => {
    const listAccounts = vi.fn(async (query: EnterpriseAdminOAuthAccountsQuery): Promise<EnterpriseAdminOAuthAccountsPage> => ({
      ...pageOf([official]),
      page: query.page,
      hasMore: query.page === 1,
    }));
    const service = createService({ listAccounts });
    render(<AdminOAuthAccountsPage service={service} locale="en-US" kind="official_account" />);
    await screen.findByText('Enterprise Official');

    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    await waitFor(() => expect(listAccounts).toHaveBeenLastCalledWith(expect.objectContaining({ page: 2 })));

    listAccounts.mockClear();
    fireEvent.change(screen.getByLabelText('Status'), { target: { value: 'disabled' } });

    await waitFor(() => {
      expect(listAccounts).toHaveBeenLastCalledWith(expect.objectContaining({ enabled: false, page: 1 }));
    });
    expect(listAccounts).toHaveBeenCalledTimes(1);
  });

  it('creates an official account with validated input', async () => {
    const createAccount = vi.fn(async (_input: EnterpriseAdminOAuthAccountCreateInput): Promise<EnterpriseAdminOAuthAccount> => official);
    const service = createService({ createAccount });
    render(<AdminOAuthAccountsPage service={service} locale="en-US" kind="official_account" />);
    await screen.findByText('Enterprise Official');

    fireEvent.click(screen.getByRole('button', { name: 'Add official account' }));
    const dialog = await screen.findByRole('dialog');

    fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }));
    expect(await within(dialog).findByText('Account name is required.')).toBeTruthy();
    expect(within(dialog).getByText('AppID is required.')).toBeTruthy();
    expect(within(dialog).getByText('AppSecret is required.')).toBeTruthy();
    expect(createAccount).not.toHaveBeenCalled();

    fireEvent.change(within(dialog).getByLabelText(/^Account name/), { target: { value: 'Official One' } });
    fireEvent.change(within(dialog).getByLabelText(/^AppID/), { target: { value: 'wx777' } });
    fireEvent.change(within(dialog).getByLabelText(/^AppSecret/), { target: { value: 'secret-777' } });
    fireEvent.change(within(dialog).getByLabelText(/^Account type/), { target: { value: 'subscription' } });
    fireEvent.change(within(dialog).getByLabelText(/^Original ID/), { target: { value: 'gh_777abc' } });
    fireEvent.change(within(dialog).getByLabelText(/^Authorization callback URL/), { target: { value: 'https://example.com/oauth/callback' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(createAccount).toHaveBeenCalledTimes(1));
    expect(createAccount.mock.calls[0]?.[0]).toEqual({
      kind: 'official_account',
      displayName: 'Official One',
      appId: 'wx777',
      appSecret: 'secret-777',
      accountType: 'subscription',
      originalId: 'gh_777abc',
      redirectUri: 'https://example.com/oauth/callback',
      enabled: true,
    });
    expect(await screen.findByText('OAuth account created.')).toBeTruthy();
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('validates the original ID format in the form', async () => {
    const createAccount = vi.fn(async (): Promise<EnterpriseAdminOAuthAccount> => official);
    const service = createService({ createAccount });
    render(<AdminOAuthAccountsPage service={service} locale="en-US" kind="official_account" />);
    await screen.findByText('Enterprise Official');

    fireEvent.click(screen.getByRole('button', { name: 'Add official account' }));
    const dialog = await screen.findByRole('dialog');
    fireEvent.change(within(dialog).getByLabelText(/^Account name/), { target: { value: 'Official One' } });
    fireEvent.change(within(dialog).getByLabelText(/^AppID/), { target: { value: 'wx777' } });
    fireEvent.change(within(dialog).getByLabelText(/^AppSecret/), { target: { value: 'secret-777' } });
    fireEvent.change(within(dialog).getByLabelText(/^Original ID/), { target: { value: 'bad-id' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }));

    expect(await within(dialog).findByText('The original ID should look like gh_xxxxxxxxxxxx.')).toBeTruthy();
    expect(createAccount).not.toHaveBeenCalled();
  });

  it('creates a mini program without official-account-only fields', async () => {
    const createAccount = vi.fn(async (_input: EnterpriseAdminOAuthAccountCreateInput): Promise<EnterpriseAdminOAuthAccount> => mini);
    const service = createService({ createAccount });
    render(<AdminOAuthAccountsPage service={service} locale="en-US" kind="mini_program" />);
    await screen.findByText('Enterprise Mini');
    fireEvent.click(screen.getByRole('button', { name: 'Add mini program' }));
    const dialog = await screen.findByRole('dialog');

    expect(within(dialog).queryByLabelText(/^Account type/)).toBeNull();
    expect(within(dialog).queryByLabelText(/^Original ID/)).toBeNull();
    fireEvent.change(within(dialog).getByLabelText(/^Account name/), { target: { value: 'Mini One' } });
    fireEvent.change(within(dialog).getByLabelText(/^AppID/), { target: { value: 'wx888' } });
    fireEvent.change(within(dialog).getByLabelText(/^AppSecret/), { target: { value: 'secret-888' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(createAccount).toHaveBeenCalledTimes(1));
    expect(createAccount.mock.calls[0]?.[0]).toMatchObject({
      kind: 'mini_program',
      displayName: 'Mini One',
      appId: 'wx888',
      appSecret: 'secret-888',
      accountType: null,
      originalId: null,
      enabled: true,
    });
  });

  it('edits an official account without resending a blank secret', async () => {
    const updateAccount = vi.fn(async (): Promise<EnterpriseAdminOAuthAccount> => official);
    const service = createService({ updateAccount });
    render(<AdminOAuthAccountsPage service={service} locale="en-US" kind="official_account" />);
    await screen.findByText('Enterprise Official');

    fireEvent.click(screen.getByRole('button', { name: 'Edit' }));
    const dialog = await screen.findByRole('dialog');
    expect((within(dialog).getByLabelText(/^Account name/) as HTMLInputElement).value).toBe('Enterprise Official');
    expect((within(dialog).getByLabelText(/^AppID/) as HTMLInputElement).value).toBe('wx123');
    expect((within(dialog).getByLabelText(/^AppSecret/) as HTMLTextAreaElement).value).toBe('');
    fireEvent.change(within(dialog).getByLabelText(/^Account name/), { target: { value: 'Renamed Official' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(updateAccount).toHaveBeenCalledTimes(1));
    expect(updateAccount).toHaveBeenCalledWith('ora-1', 'int-1', {
      displayName: 'Renamed Official',
      appId: 'wx123',
      appSecret: null,
      accountType: 'service',
      originalId: 'gh_abc123',
      enabled: true,
    });
    expect(await screen.findByText('OAuth account updated.')).toBeTruthy();
  });

  it('disables an enabled account and deletes an account after confirmation', async () => {
    const setAccountEnabled = vi.fn(async (): Promise<void> => undefined);
    const deleteAccount = vi.fn(async (): Promise<void> => undefined);
    const service = createService({ setAccountEnabled, deleteAccount });
    render(<AdminOAuthAccountsPage service={service} locale="en-US" kind="official_account" />);
    await screen.findByText('Enterprise Official');

    fireEvent.click(screen.getByRole('button', { name: 'Disable' }));
    await waitFor(() => expect(setAccountEnabled).toHaveBeenCalledWith(official, false));
    expect(await screen.findByText('OAuth account disabled.')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
    const dialog = await screen.findByRole('alertdialog');
    expect(within(dialog).getByText('Delete OAuth account')).toBeTruthy();
    expect(within(dialog).getByText(/Enterprise Official/)).toBeTruthy();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Delete' }));
    await waitFor(() => expect(deleteAccount).toHaveBeenCalledWith('ora-1'));
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
  });
});
