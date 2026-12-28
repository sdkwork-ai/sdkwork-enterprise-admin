// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  EnterpriseAdminModelGroupsServiceError,
  type EnterpriseAdminAccountGroupMember,
  type EnterpriseAdminDefaultAccountInitialization,
  type EnterpriseAdminGroupOfficialRate,
  type EnterpriseAdminModelGroupsService,
  type EnterpriseAdminOfficialGroupInitialization,
  type EnterpriseAdminUpstreamAccount,
  type EnterpriseAdminUpstreamAccountGroup,
  type EnterpriseAdminUpstreamSupplier,
} from '../src/services/enterpriseAdminModelGroupsService.ts';
import type {
  EnterpriseAdminModel,
  EnterpriseAdminModelsPage,
  EnterpriseAdminModelsService,
} from '../src/services/enterpriseAdminModelsService.ts';
import { AdminModelsPage } from '../src/pages/AdminModelsPage.tsx';
import {
  buildDefaultVendorAccountRows,
  defaultVendorCreateCandidates,
  relayOnePointZeroGroups,
  vendorOnePointZeroGroups,
} from '../src/pages/DefaultVendorAccountsView.tsx';

const model: EnterpriseAdminModel = {
  id: '11',
  vendorId: '1',
  vendorCode: 'openai',
  model: 'gpt-4o-mini',
  name: 'gpt-4o-mini',
  displayName: 'GPT-4o mini',
  type: 'chat',
  status: 'active',
  contextTokens: 128000,
  maxOutputTokens: 16384,
  description: 'Fast general chat model',
  apiFormat: 'openai',
  capabilityIntro: null,
  supportsStreaming: true,
  supportsTools: true,
  supportsJsonSchema: false,
  regionPrices: [],
  calls: 42,
};

const group: EnterpriseAdminUpstreamAccountGroup = {
  id: 'grp-1',
  groupCode: 'flagship-chat',
  groupName: 'Flagship Chat',
  groupType: 'llm',
  environment: 1,
  modalities: ['text'],
  supportedVendors: ['openai'],
  supportedModels: [{ vendorCode: 'openai', models: ['gpt-4o'] }],
  modelWhitelist: [],
  modelBlacklist: [],
  routingStrategy: 'weighted',
  fallbackMode: 'same_supplier',
  priority: 5,
  memberCount: 1,
  saleMultiplier: '1.20',
  tags: ['official'],
  status: 'active',
  isDefault: true,
  description: 'Flagship group',
  version: '11',
};

const supplier: EnterpriseAdminUpstreamSupplier = {
  id: 'sup-1',
  supplierCode: 'openai-official',
  supplierName: 'OpenAI Official',
  displayName: 'OpenAI',
  supplierType: 'official',
  adapterCode: 'openai',
  defaultBaseUrl: 'https://api.openai.com/v1',
  defaultVendorCode: 'openai',
  supportedVendorCodes: ['openai'],
  description: '',
  regionCode: 'us',
  websiteUrl: null,
  docsUrl: null,
  environment: 1,
  sortOrder: 0,
  status: 'active',
  healthStatus: 1,
  balanceAmount: null,
  balanceCurrency: null,
  protocols: [{ protocolCode: 'openai_chat_completions', baseUrl: 'https://api.openai.com/v1' }],
  modelWhitelist: [],
  modelBlacklist: [],
  version: '7',
};

const account: EnterpriseAdminUpstreamAccount = {
  id: 'acc-1',
  accountCode: 'openai-main',
  accountName: 'OpenAI Main',
  supplierCode: 'openai-official',
  supplierId: 'sup-1',
  authMethodCode: 'api_key',
  accountType: 'api_key',
  contractCostMultiplier: '1',
  defaultBaseUrl: null,
  quotaLimit: null,
  quotaUsed: null,
  rpmLimit: null,
  mockEnabled: false,
  timeoutMs: null,
  regionCode: 'us',
  status: 'active',
  healthStatus: 1,
  version: '3',
  groupIds: ['grp-1'],
};

const member: EnterpriseAdminAccountGroupMember = {
  id: 'mem-1',
  accountId: 'acc-1',
  accountCode: 'openai-main',
  accountName: 'OpenAI Main',
  enabled: true,
  priority: 2,
  routingWeight: 80,
  status: 1,
  supportedModels: [],
};

function createModelsService(): EnterpriseAdminModelsService {
  return {
    listModels: vi.fn(async (): Promise<EnterpriseAdminModelsPage> => ({ items: [model], total: 1, page: 1, pageSize: 20 })),
    listVendors: vi.fn(async () => [
      {
        id: 'vendor-openai',
        vendorCode: 'openai',
        name: 'OpenAI',
        status: 'active' as const,
        color: '',
        description: 'OpenAI models',
        supportedProtocols: ['openai_compatible', 'openai_responses'],
        modelCount: 3,
      },
      {
        id: 'vendor-anthropic',
        vendorCode: 'anthropic',
        name: 'Anthropic',
        status: 'active' as const,
        color: '',
        description: 'Anthropic models',
        supportedProtocols: ['anthropic_messages'],
        modelCount: 2,
      },
    ]),
    createModel: vi.fn(async () => model),
    updateModel: vi.fn(async () => model),
    deleteModel: vi.fn(async () => undefined),
  } as unknown as EnterpriseAdminModelsService;
}

function createGroupsService(overrides: Partial<EnterpriseAdminModelGroupsService> = {}): EnterpriseAdminModelGroupsService {
  const service: EnterpriseAdminModelGroupsService = {
    listSuppliers: vi.fn(async () => ({ items: [supplier], total: 1, page: 1, pageSize: 20 })),
    createSupplier: vi.fn(async () => supplier),
    initializeSuppliers: vi.fn(async () => ({ total: 47, created: 31, updated: 2, skipped: 14 })),
    updateSupplier: vi.fn(async () => supplier),
    deleteSupplier: vi.fn(async () => undefined),
    listAccountGroups: vi.fn(async () => ({ items: [group], total: 1, page: 1, pageSize: 100 })),
    previewOfficialGroups: vi.fn(async () => ({
      dryRun: true, locale: 'en-US', planned: [], skipped: [], created: [], createdCount: 0,
    })),
    initializeOfficialGroups: vi.fn(async () => ({
      dryRun: false, locale: 'en-US', planned: [], skipped: [], created: [], createdCount: 0,
    })),
    createAccountGroup: vi.fn(async (command) => ({ ...group, id: 'grp-2', groupName: command.groupName ?? group.groupName, version: '1' })),
    updateAccountGroup: vi.fn(async () => group),
    deleteAccountGroup: vi.fn(async () => undefined),
    listAccounts: vi.fn(async () => ({ items: [account], total: 1, page: 1, pageSize: 100 })),
    createAccount: vi.fn(async (command) => ({ ...account, id: 'acc-2', accountName: command.accountName ?? account.accountName, version: '1' })),
    initializeDefaultAccounts: vi.fn(async (locale) => ({
      locale: locale ?? 'en-US',
      suppliersTotal: 47,
      suppliersCreated: 31,
      suppliersUpdated: 2,
      suppliersSkipped: 14,
      groupsCreated: 5,
      groupsSkipped: 0,
      accountsCreated: 3,
      accountsSkipped: 0,
      items: [],
    })),
    updateAccount: vi.fn(async () => account),
    deleteAccount: vi.fn(async () => undefined),
    listSupplierAuthMethods: vi.fn(async () => [{ id: 'auth-1', code: 'api_key', name: 'API Key', type: 'api_key' as const, status: 1 }]),
    discoverModels: vi.fn(async () => ({
      supplierId: 'sup-1',
      supplierCode: 'openai-official',
      accountId: 'acc-1',
      authMethodCode: 'api_key',
      baseUrl: 'https://api.openai.com/v1',
      models: ['gpt-4o', 'gpt-4o-mini'],
      statusCode: 200,
      latencyMs: '42',
      discoveredAt: '2026-12-24T00:00:00Z',
    })),
    listMembers: vi.fn(async () => [member]),
    replaceMembers: vi.fn(async () => [member]),
    previewGroupModels: vi.fn(async () => []),
    listGroupPrices: vi.fn(async () => []),
    replaceGroupPrices: vi.fn(async () => undefined),
    listGroupTags: vi.fn(async () => []),
    listOfficialRates: vi.fn(async () => []),
    listResourceVendors: vi.fn(async () => []),
    getRelayRechargeOverview: vi.fn(async () => ({
      id: 'sup-1',
      supplierId: 'sup-1',
      supplierName: 'Relay',
      supplierType: 'relay' as const,
      accountId: 'acc-1',
      accountCode: 'relay-default',
      balance: { amount: '250000000', frozen: '0', unit: 'TOKEN_BANK', currencyCode: 'CNY', checkedAt: '2026-12-27T00:00:00Z' },
      options: [
        {
          packageId: 'pkg-100',
          label: '100',
          points: 100000000,
          bonusPoints: 0,
          grantAmount: 100000000,
          priceAmount: '10.00',
          currencyCode: 'CNY',
          recommended: true,
        },
      ],
      currencyCode: 'CNY',
      pointsUnit: 'TOKEN_BANK',
      customAmountSupported: true,
      minAmount: '1.00',
      maxAmount: '10000.00',
      agreement: '',
      refreshedAt: '2026-12-27T00:00:00Z',
    })),
    createRelayRechargeOrder: vi.fn(async () => ({
      id: 'RC0001',
      orderId: 'RC0001',
      orderNo: 'RC0001',
      outTradeNo: 'RECHARGE0001',
      amount: '10.00',
      currencyCode: 'CNY',
      points: 100000000,
      status: 'pending',
      nextAction: 'scan_qr' as const,
      cashierUrl: 'https://cashier.example/RC0001',
      qrCodePayload: 'https://cashier.example/RC0001',
      expiresAt: '2026-12-27T00:30:00Z',
      paidAt: null,
      createdAt: '2026-12-27T00:00:00Z',
    })),
    getRelayRechargeOrder: vi.fn(async () => ({
      id: 'RC0001',
      orderId: 'RC0001',
      orderNo: 'RC0001',
      outTradeNo: 'RECHARGE0001',
      amount: '10.00',
      currencyCode: 'CNY',
      points: 100000000,
      status: 'paid',
      nextAction: 'none' as const,
      cashierUrl: 'https://cashier.example/RC0001',
      qrCodePayload: 'https://cashier.example/RC0001',
      expiresAt: '2026-12-27T00:30:00Z',
      paidAt: '2026-12-27T00:05:00Z',
      createdAt: '2026-12-27T00:00:00Z',
    })),
    redeemRelayCoupon: vi.fn(async () => ({
      orderId: 'order-coupon',
      orderNo: 'CP0001',
      status: 'fulfilled',
      replayed: false,
      benefit: { kind: 'points_credit' as const, grantPoints: '500' },
    })),
    listRelaySubscriptionPlans: vi.fn(async () => ({
      items: [
        {
          packageId: '101',
          packageGroupId: '10',
          planId: 'plan-1',
          name: 'Relay Pro Monthly',
          description: 'Monthly subscription',
          planName: 'Pro',
          planRank: '1',
          priceAmount: '29.00',
          originalPriceAmount: null,
          currencyCode: 'CNY',
          durationDays: '30',
          points: '1000',
          giftQuotaPoints: '0',
          recurrenceCycle: 'month',
          recommended: true,
          tags: ['pro'],
        },
      ],
    })),
    createRelaySubscriptionOrder: vi.fn(async () => ({
      orderId: 'MB0001',
      orderNo: 'MB0001',
      outTradeNo: 'MEMBERSHIP0001',
      action: 'purchase',
      packageId: '101',
      packageName: 'Relay Pro Monthly',
      amount: '29.00',
      currencyCode: 'CNY',
      durationDays: '30',
      quantity: '1',
      status: 'pending',
      nextAction: 'cashier' as const,
      cashierUrl: 'https://cashier.example/MB0001',
      qrCodePayload: 'https://cashier.example/MB0001',
      expiresAt: '2026-12-27T00:30:00Z',
      paidAt: null,
      createdAt: '2026-12-27T00:00:00Z',
    })),
    getRelaySubscriptionOrder: vi.fn(async () => ({
      orderId: 'MB0001',
      orderNo: 'MB0001',
      outTradeNo: 'MEMBERSHIP0001',
      action: 'purchase',
      packageId: '101',
      packageName: 'Relay Pro Monthly',
      amount: '29.00',
      currencyCode: 'CNY',
      durationDays: '30',
      quantity: '1',
      status: 'paid',
      nextAction: 'none' as const,
      cashierUrl: 'https://cashier.example/MB0001',
      qrCodePayload: 'https://cashier.example/MB0001',
      expiresAt: '2026-12-27T00:30:00Z',
      paidAt: '2026-12-27T00:05:00Z',
      createdAt: '2026-12-27T00:00:00Z',
    })),
  };
  return { ...service, ...overrides };
}

afterEach(cleanup);

describe('admin models page with account groups', () => {
  it('builds relay default rows and filters relay 1.0x groups by brand', () => {
    const relaySupplier: EnterpriseAdminUpstreamSupplier = {
      ...supplier,
      id: 'sup-sdkwork',
      supplierCode: 'sdkwork-global',
      supplierName: 'SDKWork Relay (Global)',
      displayName: 'SDKWork Relay (Global)',
      supplierType: 'relay',
      defaultVendorCode: null,
    };
    const relayAccount: EnterpriseAdminUpstreamAccount = {
      ...account,
      id: 'acc-relay',
      accountCode: 'sdkwork-global-default',
      accountName: 'SDKWork Relay (Global) Default',
      supplierId: 'sup-sdkwork',
      supplierCode: 'sdkwork-global',
    };
    const nonDefaultRelayAccount: EnterpriseAdminUpstreamAccount = {
      ...relayAccount,
      id: 'acc-relay-main',
      accountCode: 'sdkwork-global-main',
    };
    const rows = buildDefaultVendorAccountRows(
      [relayAccount, nonDefaultRelayAccount],
      [supplier, relaySupplier],
    );
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      key: 'relay:sdkwork-global',
      kind: 'relay',
      relayBrand: 'sdkwork',
      vendorLabel: 'SDKWork Relay (Global)',
    });

    const relayLlm: EnterpriseAdminUpstreamAccountGroup = {
      ...group,
      id: 'grp-relay-llm',
      groupCode: 'relay.sdkwork.llm.1x',
      saleMultiplier: '1.0',
    };
    const relayAudio: EnterpriseAdminUpstreamAccountGroup = {
      ...relayLlm,
      id: 'grp-relay-audio',
      groupCode: 'relay.sdkwork.audio.1x',
    };
    const relayPremium: EnterpriseAdminUpstreamAccountGroup = {
      ...relayLlm,
      id: 'grp-relay-premium',
      groupCode: 'relay.sdkwork.premium.1x',
      saleMultiplier: '1.2',
    };
    const birdcoder: EnterpriseAdminUpstreamAccountGroup = {
      ...relayLlm,
      id: 'grp-birdcoder-llm',
      groupCode: 'relay.birdcoder.llm.1x',
    };
    const disabledRelayLlm: EnterpriseAdminUpstreamAccountGroup = {
      ...relayLlm,
      id: 'grp-relay-disabled',
      groupCode: 'relay.sdkwork.disabled.1x',
      status: 'inactive',
    };
    const matched = relayOnePointZeroGroups(
      [disabledRelayLlm, birdcoder, relayPremium, relayLlm, relayAudio],
      'sdkwork',
    );
    expect(matched.map((entry) => entry.groupCode)).toEqual([
      'relay.sdkwork.audio.1x',
      'relay.sdkwork.llm.1x',
    ]);
    expect(relayOnePointZeroGroups([relayLlm], '')).toEqual([]);

    const inactiveOfficialSupplier: EnterpriseAdminUpstreamSupplier = {
      ...supplier,
      id: 'sup-anthropic-inactive',
      supplierCode: 'anthropic',
      defaultVendorCode: 'anthropic',
      status: 'inactive',
    };
    expect(defaultVendorCreateCandidates([inactiveOfficialSupplier], [])).toEqual([]);

    const disabledOfficialGroup: EnterpriseAdminUpstreamAccountGroup = {
      ...group,
      id: 'grp-official-disabled',
      groupCode: 'official.openai.llm.1x',
      saleMultiplier: '1.0',
      supportedVendors: ['openai'],
      status: 'inactive',
    };
    const activeOfficialGroup: EnterpriseAdminUpstreamAccountGroup = {
      ...disabledOfficialGroup,
      id: 'grp-official-active',
      status: 'active',
    };
    expect(vendorOnePointZeroGroups([disabledOfficialGroup, activeOfficialGroup], 'openai')
      .map((entry) => entry.id)).toEqual(['grp-official-active']);

    const modelDeclaredGroup: EnterpriseAdminUpstreamAccountGroup = {
      ...activeOfficialGroup,
      id: 'grp-model-declared',
      supportedVendors: [],
      supportedModels: [{ vendorCode: 'openai', models: ['gpt-4o'] }],
    };
    expect(vendorOnePointZeroGroups([activeOfficialGroup, modelDeclaredGroup], 'openai')
      .map((entry) => entry.id)).toEqual(['grp-official-active', 'grp-model-declared']);

    const googleGroup: EnterpriseAdminUpstreamAccountGroup = {
      ...activeOfficialGroup,
      id: 'grp-google',
      groupCode: 'official.google.llm.1x',
      supportedVendors: ['google'],
      supportedModels: [],
    };
    expect(vendorOnePointZeroGroups([googleGroup], 'gemini').map((entry) => entry.id))
      .toEqual(['grp-google']);
  });

  it('runs the backend-owned one-click default configuration initialization from the default accounts tab', async () => {
    const groupsService = createGroupsService();
    render(<AdminModelsPage service={createModelsService()} groupsService={groupsService} locale="en-US" />);

    await screen.findByText('No default vendor accounts');
    fireEvent.click(screen.getByRole('button', { name: 'One-click initialize' }));

    await waitFor(() => expect(groupsService.initializeDefaultAccounts).toHaveBeenCalledWith('en-US'));
    expect(await screen.findByText('Default configuration initialized: 3 accounts and 5 groups created.')).toBeTruthy();
    expect(await screen.findByText('Default vendor configuration initialized.')).toBeTruthy();
  });

  it('disables one-click initialization while the backend request is in flight', async () => {
    let resolveInit: (value: EnterpriseAdminDefaultAccountInitialization) => void = () => undefined;
    const groupsService = createGroupsService({
      initializeDefaultAccounts: vi.fn(() => new Promise<EnterpriseAdminDefaultAccountInitialization>((resolve) => {
        resolveInit = resolve;
      })),
    });
    render(<AdminModelsPage service={createModelsService()} groupsService={groupsService} locale="en-US" />);

    await screen.findByText('No default vendor accounts');
    fireEvent.click(screen.getByRole('button', { name: 'One-click initialize' }));
    const busyButton = await screen.findByRole('button', { name: 'Initializing…' });
    expect((busyButton as HTMLButtonElement).disabled).toBe(true);

    await act(async () => {
      resolveInit({
        locale: 'en-US',
        suppliersTotal: 47,
        suppliersCreated: 31,
        suppliersUpdated: 2,
        suppliersSkipped: 14,
        groupsCreated: 5,
        groupsSkipped: 0,
        accountsCreated: 3,
        accountsSkipped: 0,
        items: [],
      });
    });
    expect(await screen.findByRole('button', { name: 'One-click initialize' })).toBeTruthy();
  });

  it('shows an error toast when one-click initialization fails', async () => {
    const groupsService = createGroupsService({
      initializeDefaultAccounts: vi.fn(async () => {
        throw new EnterpriseAdminModelGroupsServiceError('SERVER_FAILED', 'server failed', undefined);
      }),
    });
    render(<AdminModelsPage service={createModelsService()} groupsService={groupsService} locale="en-US" />);

    await screen.findByText('No default vendor accounts');
    fireEvent.click(screen.getByRole('button', { name: 'One-click initialize' }));

    await waitFor(() => expect(groupsService.initializeDefaultAccounts).toHaveBeenCalledWith('en-US'));
    expect(await screen.findByText('The model service is temporarily unavailable. Please try again.')).toBeTruthy();
    expect(screen.queryByText(/Default configuration initialized/u)).toBeNull();
  });

  it('edits a relay default account group membership with inherited models', async () => {
    const relaySupplier: EnterpriseAdminUpstreamSupplier = {
      ...supplier,
      id: 'sup-sdkwork',
      supplierCode: 'sdkwork-global',
      supplierName: 'SDKWork Relay (Global)',
      displayName: 'SDKWork Relay (Global)',
      supplierType: 'relay',
      defaultVendorCode: null,
      supportedVendorCodes: ['openai', 'deepseek'],
    };
    const relayAccount: EnterpriseAdminUpstreamAccount = {
      ...account,
      id: 'acc-relay',
      accountCode: 'sdkwork-global-default',
      accountName: 'SDKWork Relay (Global) Default',
      supplierId: 'sup-sdkwork',
      supplierCode: 'sdkwork-global',
      defaultBaseUrl: 'https://api.sdkwork.com/v1',
      groupIds: ['grp-relay-llm'],
    };
    const relayLlmGroup: EnterpriseAdminUpstreamAccountGroup = {
      ...group,
      id: 'grp-relay-llm',
      groupCode: 'relay.sdkwork.llm.1x',
      groupName: 'SDKWork Relay LLM 1.0x Group',
      groupType: 'llm',
      saleMultiplier: '1.0',
      supportedVendors: ['openai', 'deepseek'],
    };
    const relayAudioGroup: EnterpriseAdminUpstreamAccountGroup = {
      ...relayLlmGroup,
      id: 'grp-relay-audio',
      groupCode: 'relay.sdkwork.audio.1x',
      groupName: 'SDKWork Relay Voice & Sound Effects 1.0x Group',
      groupType: 'audio',
    };
    const birdcoderGroup: EnterpriseAdminUpstreamAccountGroup = {
      ...relayLlmGroup,
      id: 'grp-birdcoder-llm',
      groupCode: 'relay.birdcoder.llm.1x',
      groupName: 'BirdCoder Relay LLM 1.0x Group',
    };
    const relayMember: EnterpriseAdminAccountGroupMember = {
      ...member,
      id: 'mem-relay',
      accountId: 'acc-relay',
      accountCode: 'sdkwork-global-default',
      accountName: 'SDKWork Relay (Global) Default',
      supportedModels: [],
    };
    const groupsService = createGroupsService({
      listSuppliers: vi.fn(async () => ({ items: [relaySupplier], total: 1, page: 1, pageSize: 100 })),
      listAccounts: vi.fn(async () => ({ items: [relayAccount], total: 1, page: 1, pageSize: 100 })),
      listAccountGroups: vi.fn(async () => ({
        items: [relayLlmGroup, relayAudioGroup, birdcoderGroup],
        total: 3,
        page: 1,
        pageSize: 100,
      })),
      listMembers: vi.fn(async () => [relayMember]),
    });
    render(<AdminModelsPage service={createModelsService()} groupsService={groupsService} locale="en-US" />);

    await screen.findByText('sdkwork-global-default');
    fireEvent.click(screen.getByRole('button', { name: 'Edit' }));
    const dialog = await screen.findByRole('dialog');
    const form = within(dialog);
    await waitFor(() => expect(dialog.textContent).toContain('SDKWork Relay LLM 1.0x Group'));
    expect(form.queryByRole('button', { name: 'Fetch available models' })).toBeNull();
    expect(dialog.textContent).not.toContain('BirdCoder Relay LLM 1.0x Group');

    fireEvent.click(form.getByRole('button', { name: /1\.0x rate groups/u }));
    expect(screen.queryByRole('checkbox', { name: /BirdCoder Relay LLM 1\.0x Group/u })).toBeNull();
    fireEvent.click(screen.getByRole('checkbox', { name: /SDKWork Relay Voice & Sound Effects 1\.0x Group/u }));
    fireEvent.click(form.getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(groupsService.updateAccount).toHaveBeenCalledWith(
      'acc-relay',
      '3',
      {
        defaultBaseUrl: 'https://api.sdkwork.com/v1',
        memberships: [
          expect.objectContaining({
            groupId: 'grp-relay-llm',
            enabled: true,
            priority: 2,
            routingWeight: 80,
            supportedModels: [],
          }),
          expect.objectContaining({
            groupId: 'grp-relay-audio',
            enabled: true,
            priority: 100,
            routingWeight: 100,
            supportedModels: [],
          }),
        ],
      },
    ));
  });

  it('lists default relay accounts with their relay 1.0x groups', async () => {
    const relaySupplier: EnterpriseAdminUpstreamSupplier = {
      ...supplier,
      id: 'sup-sdkwork',
      supplierCode: 'sdkwork-global',
      supplierName: 'SDKWork Relay (Global)',
      displayName: 'SDKWork Relay (Global)',
      supplierType: 'relay',
      defaultVendorCode: null,
      supportedVendorCodes: ['openai', 'deepseek'],
    };
    const relayAccount: EnterpriseAdminUpstreamAccount = {
      ...account,
      id: 'acc-relay',
      accountCode: 'sdkwork-global-default',
      accountName: 'SDKWork Relay (Global) Default',
      supplierId: 'sup-sdkwork',
      supplierCode: 'sdkwork-global',
      groupIds: ['grp-relay'],
    };
    const relayGroup: EnterpriseAdminUpstreamAccountGroup = {
      ...group,
      id: 'grp-relay',
      groupCode: 'relay.sdkwork.llm.1x',
      groupName: 'SDKWork Relay LLM 1.0x Group',
      groupType: 'llm',
      saleMultiplier: '1.0',
      supportedVendors: ['openai', 'deepseek'],
    };
    const groupsService = createGroupsService({
      listSuppliers: vi.fn(async () => ({ items: [relaySupplier], total: 1, page: 1, pageSize: 100 })),
      listAccounts: vi.fn(async () => ({ items: [relayAccount], total: 1, page: 1, pageSize: 100 })),
      listAccountGroups: vi.fn(async () => ({ items: [relayGroup], total: 1, page: 1, pageSize: 100 })),
    });
    render(<AdminModelsPage service={createModelsService()} groupsService={groupsService} locale="en-US" />);

    expect(await screen.findByText('sdkwork-global-default')).toBeTruthy();
    expect(screen.getByText('SDKWork Relay (Global)')).toBeTruthy();
    expect(screen.getByText(/SDKWork Relay LLM 1\.0x Group/)).toBeTruthy();
  });

  it('adds points recharge, coupon redemption and subscription purchase actions to relay default accounts', async () => {
    const relaySupplier: EnterpriseAdminUpstreamSupplier = {
      ...supplier,
      id: 'sup-sdkwork',
      supplierCode: 'sdkwork-global',
      supplierName: 'SDKWork Relay (Global)',
      displayName: 'SDKWork Relay (Global)',
      supplierType: 'relay',
      defaultVendorCode: null,
      supportedVendorCodes: ['openai', 'deepseek'],
    };
    const relayAccount: EnterpriseAdminUpstreamAccount = {
      ...account,
      id: 'acc-relay',
      accountCode: 'sdkwork-global-default',
      accountName: 'SDKWork Relay (Global) Default',
      supplierId: 'sup-sdkwork',
      supplierCode: 'sdkwork-global',
      groupIds: ['grp-relay'],
    };
    const relayGroup: EnterpriseAdminUpstreamAccountGroup = {
      ...group,
      id: 'grp-relay',
      groupCode: 'relay.sdkwork.llm.1x',
      groupName: 'SDKWork Relay LLM 1.0x Group',
      groupType: 'llm',
      saleMultiplier: '1.0',
      supportedVendors: ['openai', 'deepseek'],
    };
    const groupsService = createGroupsService({
      listSuppliers: vi.fn(async () => ({ items: [relaySupplier], total: 1, page: 1, pageSize: 100 })),
      listAccounts: vi.fn(async () => ({ items: [relayAccount], total: 1, page: 1, pageSize: 100 })),
      listAccountGroups: vi.fn(async () => ({ items: [relayGroup], total: 1, page: 1, pageSize: 100 })),
    });
    render(<AdminModelsPage service={createModelsService()} groupsService={groupsService} locale="en-US" />);
    await screen.findByText('sdkwork-global-default');

    expect(screen.getByRole('button', { name: 'Points recharge' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Redeem coupon' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Buy subscription' })).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Points recharge' }));
    const rechargeDialog = await screen.findByRole('dialog', { name: 'Relay points recharge' });
    const recharge = within(rechargeDialog);
    expect(await recharge.findByText(/250 Compute Credits/u)).toBeTruthy();
    expect(recharge.getByRole('button', { name: /100 Compute Credits/u })).toBeTruthy();
    fireEvent.click(recharge.getByRole('checkbox'));
    fireEvent.click(recharge.getByRole('button', { name: 'Agree and pay' }));
    await waitFor(() => expect(groupsService.createRelayRechargeOrder).toHaveBeenCalledWith(
      'sup-sdkwork',
      { packageId: 'pkg-100' },
    ));
    expect(await recharge.findByRole('link', { name: 'Open cashier' })).toBeTruthy();
    fireEvent.click(recharge.getByRole('button', { name: 'Close' }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Relay points recharge' })).toBeNull());

    fireEvent.click(screen.getByRole('button', { name: 'Redeem coupon' }));
    const couponDialog = await screen.findByRole('dialog', { name: 'Redeem relay coupon' });
    const coupon = within(couponDialog);
    fireEvent.click(coupon.getByRole('button', { name: 'Redeem now' }));
    expect(await coupon.findByText('Enter the redemption code')).toBeTruthy();
    expect(groupsService.redeemRelayCoupon).not.toHaveBeenCalled();
    fireEvent.change(coupon.getByLabelText('Coupon code'), { target: { value: ' WELCOME ' } });
    fireEvent.click(coupon.getByRole('button', { name: 'Redeem now' }));
    await waitFor(() => expect(groupsService.redeemRelayCoupon).toHaveBeenCalledWith(
      'sup-sdkwork',
      { couponCode: 'WELCOME' },
    ));
    expect(await coupon.findByText('Membership points delivered: 500')).toBeTruthy();
    fireEvent.click(coupon.getByRole('button', { name: 'Close' }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Redeem relay coupon' })).toBeNull());

    fireEvent.click(screen.getByRole('button', { name: 'Buy subscription' }));
    const subscriptionDialog = await screen.findByRole('dialog', { name: 'Buy relay subscription' });
    const subscription = within(subscriptionDialog);
    expect(await subscription.findByRole('button', { name: /Relay Pro Monthly/u })).toBeTruthy();
    fireEvent.click(subscription.getByRole('button', { name: 'Buy subscription' }));
    await waitFor(() => expect(groupsService.createRelaySubscriptionOrder).toHaveBeenCalledWith(
      'sup-sdkwork',
      { packageId: '101', action: 'purchase' },
    ));
    expect(await subscription.findByRole('link', { name: 'Open cashier' })).toBeTruthy();
  });

  it('renders the Groups & accounts tab with group counts and the account table', async () => {
    const { container } = render(<AdminModelsPage service={createModelsService()} groupsService={createGroupsService()} locale="en-US" />);

    expect(await screen.findByText('No default vendor accounts')).toBeTruthy();
    expect((screen.getByRole('tab', { name: 'Default vendor accounts' }) as HTMLElement).getAttribute('aria-selected')).toBe('true');
    expect(screen.getByRole('tab', { name: 'Upstream suppliers' })).toBeTruthy();
    expect(screen.getByRole('tab', { name: 'Groups & accounts' })).toBeTruthy();
    // Groups are listed in the panel, not as scope tabs; the create action
    // lives in the list toolbar, not the tab bar.
    expect(screen.queryByRole('tab', { name: 'Flagship Chat' })).toBeNull();
    expect(screen.queryByRole('button', { name: '+ New group' })).toBeNull();

    // The full-height workspace opt-out applies only on the Groups view.
    expect(container.querySelector('.ea-models-groups-page')).toBeNull();

    fireEvent.click(screen.getByRole('tab', { name: 'Groups & accounts' }));
    expect(await screen.findByRole('button', { name: /^Flagship Chat/u })).toBeTruthy();
    expect(container.querySelector('.ea-models-groups-page')).not.toBeNull();
    expect(screen.getByRole('tabpanel').className).toContain('ea-models-tabpanel');
    expect(container.querySelector('.ea-accounts-workspace')).not.toBeNull();
    expect(screen.getByRole('button', { name: 'New group' })).toBeTruthy();
    expect(screen.getByRole('button', { name: /^All accounts/u })).toBeTruthy();
    expect(screen.getByRole('button', { name: /^Flagship Chat/u })).toBeTruthy();
    // The selected group's accounts render on the right.
    expect(await screen.findByRole('button', { name: /OpenAI Main/u })).toBeTruthy();
  });

  it('opens the supplier create menu on hover and creates a relay supplier in its own dialog', async () => {
    const groupsService = createGroupsService();
    render(<AdminModelsPage service={createModelsService()} groupsService={groupsService} locale="en-US" />);
    await screen.findByRole('tab', { name: 'Default vendor accounts' });

    fireEvent.click(screen.getByRole('tab', { name: 'Upstream suppliers' }));
    expect(await screen.findByText('openai-official')).toBeTruthy();
    expect(within(screen.getByRole('table')).getByText('Official')).toBeTruthy();

    const trigger = screen.getByRole('button', { name: '+ Add upstream supplier' });
    const host = trigger.closest('.ea-split-create');
    expect(host).not.toBeNull();
    expect(screen.queryByRole('menu')).toBeNull();
    fireEvent.mouseEnter(host as HTMLElement);
    expect(await screen.findByRole('menu')).toBeTruthy();
    expect(screen.getByRole('menuitem', { name: 'Add official upstream supplier' })).toBeTruthy();
    expect(screen.getByRole('menuitem', { name: 'Add relay upstream supplier' })).toBeTruthy();
    fireEvent.mouseLeave(host as HTMLElement);
    expect(screen.queryByRole('menu')).toBeNull();
    fireEvent.click(trigger);
    fireEvent.click(screen.getByRole('menuitem', { name: 'Add relay upstream supplier' }));
    const dialog = await screen.findByRole('dialog');
    expect(dialog.classList.contains('ea-supplier-modal')).toBe(true);
    expect(dialog.closest('.ea-drawer, .ea-drawer-overlay')).toBeNull();
    expect(dialog.closest('.ea-overlay')?.classList.contains('ea-supplier-overlay')).toBe(true);
    const form = within(dialog);
    expect(form.getByRole('heading', { name: 'Add relay upstream supplier' })).toBeTruthy();
    expect(form.queryByRole('radio')).toBeNull();
    fireEvent.change(form.getByLabelText(/Upstream supplier name/u), { target: { value: 'Relay One' } });
    fireEvent.change(form.getByLabelText(/Adapter code/u), { target: { value: 'openai-compatible' } });
    fireEvent.click(form.getByRole('checkbox', { name: 'OpenAI Chat Completions' }));
    fireEvent.change(form.getByLabelText('OpenAI Chat Completions base URL'), { target: { value: 'https://relay.example/v1' } });
    // Relay suppliers declare every vendor they can serve through a multi-select dropdown.
    const supportedTrigger = form.getByRole('button', { name: /Supported vendors/u });
    expect(supportedTrigger.textContent).toContain('Select supported vendors');
    fireEvent.click(supportedTrigger);
    expect(supportedTrigger.getAttribute('aria-expanded')).toBe('true');
    const supportedPanel = screen.getByRole('listbox', { name: /Supported vendors/u });
    expect(supportedPanel.parentElement?.parentElement).toBe(document.body);
    expect(supportedPanel.parentElement?.style.position).toBe('fixed');
    expect(form.queryByRole('listbox', { name: /Supported vendors/u })).toBeNull();
    const supportedSearch = screen.getByRole('searchbox', { name: 'Search supported vendors' });
    fireEvent.change(supportedSearch, { target: { value: 'openai' } });
    expect(screen.queryByRole('checkbox', { name: 'Anthropic (anthropic)' })).toBeNull();
    fireEvent.change(supportedSearch, { target: { value: 'missing' } });
    expect(screen.getByText('No matching supported vendors')).toBeTruthy();
    fireEvent.change(supportedSearch, { target: { value: '' } });
    fireEvent.click(screen.getByRole('checkbox', { name: 'OpenAI (openai)' }));
    fireEvent.click(screen.getByRole('checkbox', { name: 'Anthropic (anthropic)' }));
    expect(form.getByRole('button', { name: 'Remove vendor OpenAI (openai)' })).toBeTruthy();
    expect(form.getByRole('button', { name: 'Remove vendor Anthropic (anthropic)' })).toBeTruthy();
    fireEvent.click(supportedTrigger);
    expect(supportedTrigger.getAttribute('aria-expanded')).toBe('false');
    expect(screen.queryByRole('checkbox', { name: 'OpenAI (openai)' })).toBeNull();
    fireEvent.click(form.getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(groupsService.createSupplier).toHaveBeenCalledWith(expect.objectContaining({
      supplierName: 'Relay One',
      supplierType: 'relay',
      adapterCode: 'openai-compatible',
      supportedVendorCodes: ['openai', 'anthropic'],
      protocols: [{ protocolCode: 'openai_chat_completions', baseUrl: 'https://relay.example/v1' }],
    })));
    expect(await screen.findByText('Upstream supplier created.')).toBeTruthy();
  });

  it('auto-fills an official supplier from the selected vendor catalog entry', async () => {
    const groupsService = createGroupsService();
    render(<AdminModelsPage service={createModelsService()} groupsService={groupsService} locale="en-US" />);
    await screen.findByRole('tab', { name: 'Default vendor accounts' });

    fireEvent.click(screen.getByRole('tab', { name: 'Upstream suppliers' }));
    expect(await screen.findByText('openai-official')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: '+ Add upstream supplier' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Add official upstream supplier' }));
    const dialog = await screen.findByRole('dialog');
    const form = within(dialog);
    expect(form.getByRole('heading', { name: 'Add official upstream supplier' })).toBeTruthy();
    expect(form.queryByRole('radio')).toBeNull();

    const vendorTrigger = form.getByRole('button', { name: /Official vendor/u }) as HTMLButtonElement;
    await waitFor(() => expect(vendorTrigger.disabled).toBe(false));
    fireEvent.click(vendorTrigger);
    const vendorSearch = screen.getByRole('searchbox', { name: 'Search official vendors' });
    fireEvent.change(vendorSearch, { target: { value: 'openai' } });
    expect(screen.queryByRole('option', { name: /Anthropic/u })).toBeNull();
    fireEvent.click(screen.getByRole('option', { name: /OpenAI \(openai\)/u }));

    // Name, adapter, code, and protocols auto-fill from the vendor; the
    // supplier name remains editable operator input afterwards.
    expect((form.getByLabelText(/Upstream supplier name/u) as HTMLInputElement).value).toBe('OpenAI Official');
    expect((form.getByLabelText(/Adapter code/u) as HTMLInputElement).value).toBe('openai');
    expect((form.getByLabelText(/Adapter code/u) as HTMLInputElement).disabled).toBe(true);
    expect(form.queryByLabelText(/Upstream supplier code/u)).toBeNull();
    expect((form.getByRole('checkbox', { name: 'OpenAI Chat Completions' }) as HTMLInputElement).checked).toBe(true);
    expect((form.getByRole('checkbox', { name: 'OpenAI Responses' }) as HTMLInputElement).checked).toBe(true);
    expect((form.getByRole('checkbox', { name: 'Anthropic Messages' }) as HTMLInputElement).disabled).toBe(true);
    const chatBaseUrl = form.getByLabelText('OpenAI Chat Completions base URL') as HTMLInputElement;
    expect(chatBaseUrl.value).toBe('https://api.openai.com/v1');
    expect((form.getByLabelText('OpenAI Responses base URL') as HTMLInputElement).value).toBe('https://api.openai.com/v1');

    // The prefilled official Base URL stays editable.
    fireEvent.change(chatBaseUrl, { target: { value: 'https://proxy.example/v1' } });
    fireEvent.click(form.getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(groupsService.createSupplier).toHaveBeenCalledWith(expect.objectContaining({
      supplierName: 'OpenAI Official',
      supplierType: 'official',
      adapterCode: 'openai',
      defaultVendorCode: 'openai',
      protocols: [
        { protocolCode: 'openai_chat_completions', baseUrl: 'https://proxy.example/v1' },
        { protocolCode: 'openai_responses', baseUrl: 'https://api.openai.com/v1' },
      ],
    })));
    expect((groupsService.createSupplier as ReturnType<typeof vi.fn>).mock.calls.at(-1)?.[0]).not.toHaveProperty('supplierCode');
    expect(await screen.findByText('Upstream supplier created.')).toBeTruthy();
  });

  it('truncates long supported-vendor code lists and expands them on click', async () => {
    const relaySupplier: EnterpriseAdminUpstreamSupplier = {
      ...supplier,
      id: 'sup-relay',
      supplierCode: 'relay-global',
      supplierName: 'Relay Global',
      displayName: 'Relay Global',
      supplierType: 'relay',
      defaultVendorCode: null,
      supportedVendorCodes: ['openai', 'anthropic', 'gemini', 'deepseek'],
    };
    const groupsService = createGroupsService({
      listSuppliers: vi.fn(async () => ({ items: [relaySupplier], total: 1, page: 1, pageSize: 20 })),
    });
    render(<AdminModelsPage service={createModelsService()} groupsService={groupsService} locale="en-US" />);
    await screen.findByRole('tab', { name: 'Default vendor accounts' });

    fireEvent.click(screen.getByRole('tab', { name: 'Upstream suppliers' }));
    const toggle = await screen.findByRole('button', { name: /openai, anthropic, gemini, deepseek/u });
    expect(toggle.classList.contains('ea-supported-vendors')).toBe(true);
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    expect(toggle.getAttribute('title')).toBe('openai, anthropic, gemini, deepseek');
    expect(toggle.textContent).toContain('Show all');
    fireEvent.click(toggle);
    expect(toggle.getAttribute('aria-expanded')).toBe('true');
    expect(toggle.getAttribute('title')).toBeNull();
    expect(toggle.textContent).toContain('Show less');
    fireEvent.click(toggle);
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    expect(toggle.textContent).toContain('Show all');
  });

  it('initializes bundled suppliers and filters the list by supplier type', async () => {
    const groupsService = createGroupsService();
    render(<AdminModelsPage service={createModelsService()} groupsService={groupsService} locale="en-US" />);
    await screen.findByRole('tab', { name: 'Default vendor accounts' });

    fireEvent.click(screen.getByRole('tab', { name: 'Upstream suppliers' }));
    expect(await screen.findByText('openai-official')).toBeTruthy();
    const supplierTypeGroup = screen.getByRole('group', { name: 'Upstream supplier type' });
    expect(supplierTypeGroup.closest('.ea-table-toolbar')?.querySelector('.ea-search-field')).not.toBeNull();
    expect(within(supplierTypeGroup).getAllByRole('radio').map((radio) => (radio as HTMLInputElement).value)).toEqual([
      '', 'official', 'relay',
    ]);
    expect(within(supplierTypeGroup).getByRole('radio', { name: 'All' })).toBeTruthy();
    expect(within(supplierTypeGroup).getByRole('radio', { name: 'Official' })).toBeTruthy();
    expect(within(supplierTypeGroup).getByRole('radio', { name: 'Relay' })).toBeTruthy();
    const allRadio = within(supplierTypeGroup).getByRole('radio', { name: 'All' }) as HTMLInputElement;
    expect(allRadio.checked).toBe(true);

    fireEvent.click(screen.getByRole('button', { name: 'Initialize upstream suppliers' }));
    await waitFor(() => expect(groupsService.initializeSuppliers).toHaveBeenCalledTimes(1));
    expect(await screen.findByText(/Upstream suppliers initialized: 47 total, 31 created/u)).toBeTruthy();

    fireEvent.click(within(supplierTypeGroup).getByRole('radio', { name: 'Relay' }));
    await waitFor(() => expect(groupsService.listSuppliers).toHaveBeenLastCalledWith(expect.objectContaining({
      page: 1,
      supplierType: 'relay',
    })));
  });

  it('updates an account cost multiplier from the account table', async () => {
    const groupsService = createGroupsService();
    render(<AdminModelsPage service={createModelsService()} groupsService={groupsService} locale="en-US" />);
    await screen.findByRole('tab', { name: 'Default vendor accounts' });

    fireEvent.click(screen.getByRole('tab', { name: 'Groups & accounts' }));
    expect(await screen.findByRole('button', { name: /OpenAI Main/u })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Edit cost multiplier' }));
    const dialog = await screen.findByRole('dialog');
    const form = within(dialog);
    fireEvent.change(form.getByLabelText('Cost multiplier'), { target: { value: '1.25' } });
    fireEvent.click(form.getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(groupsService.updateAccount).toHaveBeenCalledWith(
      'acc-1',
      '3',
      { contractCostMultiplier: '1.25' },
    ));
    expect(await screen.findByText('Cost multiplier updated.')).toBeTruthy();
  });

  it('creates a provider account and assigns it to multiple selected groups', async () => {
    const secondGroup: EnterpriseAdminUpstreamAccountGroup = {
      ...group,
      id: 'grp-2',
      groupCode: 'flagship-image',
      groupName: 'Flagship Image',
      groupType: 'image',
      isDefault: false,
      memberCount: 0,
    };
    const groupsService = createGroupsService({
      listAccountGroups: vi.fn(async () => ({ items: [group, secondGroup], total: 2, page: 1, pageSize: 100 })),
    });
    render(<AdminModelsPage service={createModelsService()} groupsService={groupsService} locale="en-US" />);
    await screen.findByRole('tab', { name: 'Default vendor accounts' });

    fireEvent.click(screen.getByRole('tab', { name: 'Groups & accounts' }));
    fireEvent.click(await screen.findByRole('button', { name: /New account/u }));
    const dialog = await screen.findByRole('dialog');
    const form = within(dialog);
    fireEvent.change(form.getByLabelText(/Account name/u), { target: { value: 'OpenAI Backup' } });
    await waitFor(() => expect((form.getByLabelText(/Authentication method/u) as HTMLSelectElement).disabled).toBe(false));
    fireEvent.change(form.getByLabelText(/Authentication method/u), { target: { value: 'api_key' } });
    fireEvent.change(form.getByLabelText(/API Key/u), { target: { value: 'secret-token' } });
    fireEvent.change(form.getByLabelText(/Cost multiplier/u), { target: { value: '1.2' } });
    fireEvent.click(form.getByRole('button', { name: /Account groups/u }));
    expect((screen.getByRole('checkbox', { name: /Flagship Chat/u }) as HTMLInputElement).checked).toBe(true);
    fireEvent.click(screen.getByRole('checkbox', { name: /Flagship Image/u }));
    fireEvent.click(form.getByRole('button', { name: 'Create account' }));

    await waitFor(() => expect(groupsService.createAccount).toHaveBeenCalledWith(expect.objectContaining({
      accountName: 'OpenAI Backup',
      supplierId: 'sup-1',
      authMethodCode: 'api_key',
      contractCostMultiplier: '1.2',
      apiKey: 'secret-token',
      memberships: [
        { groupId: 'grp-1', enabled: true, priority: 100, routingWeight: 100, supportedModels: [] },
        { groupId: 'grp-2', enabled: true, priority: 100, routingWeight: 100, supportedModels: [] },
      ],
    })));
    expect(groupsService.replaceMembers).not.toHaveBeenCalled();
    expect(await screen.findByText('Account created.')).toBeTruthy();
  });

  it('edits an account membership set while preserving its existing per-group settings', async () => {
    const secondGroup: EnterpriseAdminUpstreamAccountGroup = {
      ...group,
      id: 'grp-2',
      groupCode: 'flagship-image',
      groupName: 'Flagship Image',
      groupType: 'image',
      isDefault: false,
      memberCount: 0,
    };
    const groupsService = createGroupsService({
      listAccountGroups: vi.fn(async () => ({ items: [group, secondGroup], total: 2, page: 1, pageSize: 100 })),
      listMembers: vi.fn(async () => [member]),
    });
    render(<AdminModelsPage service={createModelsService()} groupsService={groupsService} locale="en-US" />);
    await screen.findByRole('tab', { name: 'Default vendor accounts' });

    fireEvent.click(screen.getByRole('tab', { name: 'Groups & accounts' }));
    await screen.findByRole('button', { name: /OpenAI Main/u });
    fireEvent.click(screen.getByRole('button', { name: 'Edit account' }));
    const dialog = await screen.findByRole('dialog');
    const form = within(dialog);
    await waitFor(() => expect((form.getByRole('button', { name: 'Save' }) as HTMLButtonElement).disabled).toBe(false));
    fireEvent.click(form.getByRole('button', { name: /Account groups/u }));
    expect((screen.getByRole('checkbox', { name: /Flagship Chat/u }) as HTMLInputElement).checked).toBe(true);
    fireEvent.click(screen.getByRole('checkbox', { name: /Flagship Image/u }));
    fireEvent.click(form.getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(groupsService.updateAccount).toHaveBeenCalledWith(
      'acc-1',
      '3',
      expect.objectContaining({
        memberships: [
          { groupId: 'grp-1', enabled: true, priority: 2, routingWeight: 80, supportedModels: [] },
          { groupId: 'grp-2', enabled: true, priority: 100, routingWeight: 100, supportedModels: [] },
        ],
      }),
    ));
    expect(groupsService.replaceMembers).not.toHaveBeenCalled();
  });

  it('saves group capability configuration with the loaded version', async () => {
    const groupsService = createGroupsService();
    render(<AdminModelsPage service={createModelsService()} groupsService={groupsService} locale="en-US" />);
    await screen.findByRole('tab', { name: 'Default vendor accounts' });

    fireEvent.click(screen.getByRole('tab', { name: 'Groups & accounts' }));
    await screen.findByRole('button', { name: /OpenAI Main/u });
    fireEvent.click(screen.getByRole('button', { name: 'Edit group Flagship Chat' }));

    const panel = screen.getByLabelText(/Group name/u);
    fireEvent.change(panel, { target: { value: 'Flagship Chat v2' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(groupsService.updateAccountGroup).toHaveBeenCalledWith(
      'grp-1',
      '11',
      expect.objectContaining({ groupName: 'Flagship Chat v2', supportedVendors: ['openai'] }),
    ));
    expect(await screen.findByText('Account group updated.')).toBeTruthy();
  });

  it('creates a new account group from the groups list toolbar', async () => {
    const groupsService = createGroupsService();
    render(<AdminModelsPage service={createModelsService()} groupsService={groupsService} locale="en-US" />);
    await screen.findByRole('tab', { name: 'Default vendor accounts' });

    fireEvent.click(screen.getByRole('tab', { name: 'Groups & accounts' }));
    fireEvent.click(await screen.findByRole('button', { name: 'New group' }));
    const dialog = await screen.findByRole('dialog');
    const form = within(dialog);
    fireEvent.change(form.getByLabelText(/Group name/u), { target: { value: 'Image Group' } });
    fireEvent.click(form.getByRole('button', { name: 'Create account group' }));

    await waitFor(() => expect(groupsService.createAccountGroup).toHaveBeenCalledWith(expect.objectContaining({
      groupName: 'Image Group',
    })));
    expect(await screen.findByText('Account group created.')).toBeTruthy();
  });

  it('creates a group with the cloudrouter model access, sale multiplier, and price override', async () => {
    const groupsService = createGroupsService({
      listOfficialRates: vi.fn(async () => [{
        catalogKey: 'openai/gpt-4o',
        vendorCode: 'openai',
        productDisplayName: 'GPT-4o',
        meterCode: 'input_tokens',
        meterDisplayName: 'Input tokens',
        regionCode: 'global',
        unitCode: 'token',
        unitSize: '1000000',
        currencyCode: 'USD',
        unitPrice: '2.5',
        rateVariant: 'standard',
      } as EnterpriseAdminGroupOfficialRate]),
      listGroupTags: vi.fn(async () => [{ code: 'stable', labels: { 'en-US': 'Stable' }, color: 'emerald', status: 1, system: true }]),
      previewGroupModels: vi.fn(async () => [{ vendorCode: 'openai', models: ['gpt-4o'] }]),
    });
    render(<AdminModelsPage service={createModelsService()} groupsService={groupsService} locale="en-US" />);
    await screen.findByRole('tab', { name: 'Default vendor accounts' });

    fireEvent.click(screen.getByRole('tab', { name: 'Groups & accounts' }));
    fireEvent.click(await screen.findByRole('button', { name: 'New group' }));
    const dialog = await screen.findByRole('dialog');
    const form = within(dialog);
    expect(form.getByRole('tab', { name: 'Allowed models' })).toBeTruthy();
    expect(form.getByRole('tab', { name: 'Blocked models' })).toBeTruthy();
    expect(form.getByRole('tab', { name: 'Pricing' })).toBeTruthy();
    expect((form.getByLabelText(/Sale multiplier/u) as HTMLInputElement).value).toBe('1');
    expect((form.getByLabelText('Environment') as HTMLSelectElement).value).toBe('1');
    fireEvent.change(form.getByLabelText(/Group name/u), { target: { value: 'Cloud Group' } });
    fireEvent.change(form.getByLabelText(/Sale multiplier/u), { target: { value: '1.5' } });

    const vendorTrigger = form.getByRole('button', { name: 'Select provider' }) as HTMLButtonElement;
    await waitFor(() => expect(vendorTrigger.disabled).toBe(false));
    fireEvent.click(vendorTrigger);
    const vendorSearch = screen.getByRole('searchbox', { name: 'Search vendors' });
    fireEvent.change(vendorSearch, { target: { value: 'openai' } });
    expect(screen.queryByRole('option', { name: 'gpt-4o' })).toBeNull();
    fireEvent.click(screen.getByRole('option', { name: 'openai' }));
    fireEvent.click(form.getByRole('button', { name: '+ Add provider' }));
    expect(await form.findByText('gpt-4o')).toBeTruthy();

    fireEvent.click(form.getByRole('tab', { name: 'Pricing' }));
    expect(await form.findByText('GPT-4o')).toBeTruthy();
    fireEvent.change(form.getByLabelText('Configure'), { target: { value: 'multiplier' } });
    fireEvent.change(form.getByLabelText('Multiplier'), { target: { value: '1.25' } });
    fireEvent.click(form.getByRole('button', { name: 'Create account group' }));

    await waitFor(() => expect(groupsService.createAccountGroup).toHaveBeenCalledWith(expect.objectContaining({
      groupName: 'Cloud Group',
      environment: 1,
      saleMultiplier: '1.5',
      supportedVendors: ['openai'],
      supportedModels: [{ vendorCode: 'openai', models: ['gpt-4o'] }],
      modelWhitelist: [{ vendorCode: 'openai', models: ['gpt-4o'] }],
    })));
    await waitFor(() => expect(groupsService.replaceGroupPrices).toHaveBeenCalledWith(
      'grp-2',
      '1',
      [expect.objectContaining({ catalogKey: 'openai/gpt-4o', priceMode: 'multiplier', multiplier: '1.25' })],
    ));
    expect(await screen.findByText('Account group created.')).toBeTruthy();
  });

  it('keeps the catalog reachable in the unified tab bar when no groups exist', async () => {
    const groupsService = createGroupsService({
      listAccountGroups: vi.fn(async () => ({ items: [], total: 0, page: 1, pageSize: 100 })),
    });
    render(<AdminModelsPage service={createModelsService()} groupsService={groupsService} locale="en-US" />);

    expect((screen.getByRole('tab', { name: 'Default vendor accounts' }) as HTMLElement).getAttribute('aria-selected')).toBe('true');
    expect(screen.queryByText('No account groups yet')).toBeNull();
    expect(screen.getByRole('tab', { name: 'Model catalog' })).toBeTruthy();
    expect(screen.getByRole('tab', { name: 'Upstream suppliers' })).toBeTruthy();
    expect(screen.getByRole('tab', { name: 'Groups & accounts' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'New group' })).toBeNull();

    fireEvent.click(screen.getByRole('tab', { name: 'Model catalog' }));
    expect(await screen.findByRole('button', { name: 'GPT-4o mini' })).toBeTruthy();

    fireEvent.click(screen.getByRole('tab', { name: 'Groups & accounts' }));
    expect(await screen.findByText('No account groups yet')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'New group' })).toBeTruthy();
  });

  it('initializes official 1.0 groups for every vendor and modality from the model catalog', async () => {
    const groupsService = createGroupsService();
    const planned = [
      { groupCode: 'official.openai.llm.1x', groupName: 'OpenAI Official LLM 1.0x Group', vendorCode: 'openai', vendorName: 'OpenAI', groupType: 'llm' as const },
      { groupCode: 'official.bytedance.video.1x', groupName: 'Seedance Official Video 1.0x Group', vendorCode: 'bytedance', vendorName: 'Seedance', groupType: 'video' as const },
      ...Array.from({ length: 20 }, (_, index) => ({
        groupCode: `official.vendor${index}.llm.1x`,
        groupName: `Vendor ${index} Official LLM 1.0x Group`,
        vendorCode: `vendor${index}`,
        vendorName: `Vendor ${index}`,
        groupType: 'llm' as const,
      })),
    ];
    const preview: EnterpriseAdminOfficialGroupInitialization = {
      dryRun: true, locale: 'en-US', planned, skipped: [], created: [], createdCount: 0,
    };
    vi.mocked(groupsService.previewOfficialGroups).mockResolvedValue(preview);
    vi.mocked(groupsService.initializeOfficialGroups).mockResolvedValue({
      ...preview, dryRun: false, created: planned, createdCount: planned.length,
    });

    render(<AdminModelsPage service={createModelsService()} groupsService={groupsService} locale="en-US" />);
    await screen.findByRole('tab', { name: 'Default vendor accounts' });
    fireEvent.click(screen.getByRole('tab', { name: 'Groups & accounts' }));
    const initialize = await screen.findByRole('button', { name: 'Initialize groups' }) as HTMLButtonElement;
    await waitFor(() => expect(initialize.disabled).toBe(false));
    fireEvent.click(initialize);

    const dialog = await screen.findByRole('dialog');
    expect(await within(dialog).findByText('Create 22 official 1.0x groups')).toBeTruthy();
    expect(within(dialog).getAllByRole('listitem')).toHaveLength(22);
    expect(dialog.querySelector('.ea-init-groups-body + .ea-drawer-footer')).not.toBeNull();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Start initialization' }));

    await waitFor(() => expect(groupsService.initializeOfficialGroups).toHaveBeenCalledWith('en-US'));
    expect(groupsService.createAccountGroup).not.toHaveBeenCalled();
    expect(await screen.findByText('Initialized 22 official 1.0x groups.')).toBeTruthy();
  });

  it('shows the honest unavailable state when the groups service is not wired', async () => {
    render(<AdminModelsPage service={createModelsService()} locale="en-US" />);

    expect(await screen.findByRole('button', { name: 'GPT-4o mini' })).toBeTruthy();
    expect(screen.getByText('Account group service unavailable')).toBeTruthy();
    expect(screen.queryByRole('tab', { name: 'Upstream suppliers' })).toBeNull();
  });

  it('lists default vendor accounts and saves all 1.0x groups, base URL and member supported models', async () => {
    const defaultAccount: EnterpriseAdminUpstreamAccount = {
      ...account,
      id: 'acc-default',
      accountCode: 'openai-default',
      accountName: 'OpenAI Default',
      defaultBaseUrl: 'https://api.openai.com/v1',
      groupIds: ['grp-official', 'grp-official-image'],
    };
    const officialGroup: EnterpriseAdminUpstreamAccountGroup = {
      ...group,
      id: 'grp-official',
      groupCode: 'official.openai.llm.1x',
      groupName: 'OpenAI Official LLM 1.0x Group',
      saleMultiplier: '1.00',
    };
    const officialImageGroup: EnterpriseAdminUpstreamAccountGroup = {
      ...officialGroup,
      id: 'grp-official-image',
      groupCode: 'official.openai.image.1x',
      groupName: 'OpenAI Official Image 1.0x Group',
      groupType: 'image',
    };
    const defaultMember: EnterpriseAdminAccountGroupMember = {
      ...member,
      id: 'mem-default',
      accountId: 'acc-default',
      accountCode: 'openai-default',
      accountName: 'OpenAI Default',
      supportedModels: [],
    };
    const groupsService = createGroupsService({
      listAccounts: vi.fn(async () => ({ items: [defaultAccount], total: 1, page: 1, pageSize: 100 })),
      listAccountGroups: vi.fn(async () => ({ items: [group, officialGroup, officialImageGroup], total: 3, page: 1, pageSize: 100 })),
      listMembers: vi.fn(async () => [defaultMember]),
      listResourceVendors: vi.fn(async () => [{ code: 'openai', label: 'OpenAI' }]),
      previewGroupModels: vi.fn(async () => [{ vendorCode: 'openai', models: ['gpt-4o', 'gpt-4o-mini'] }]),
    });
    const { container } = render(<AdminModelsPage service={createModelsService()} groupsService={groupsService} locale="en-US" />);
    await screen.findByRole('tab', { name: 'Default vendor accounts' });

    const viewTabs = within(container.querySelector('.ea-models-tabbar') as HTMLElement).getAllByRole('tab');
    expect(viewTabs[0]?.textContent).toBe('Default vendor accounts');

    fireEvent.click(screen.getByRole('tab', { name: 'Default vendor accounts' }));
    expect(await screen.findByText('openai-default')).toBeTruthy();
    expect(screen.getAllByText(/OpenAI Official LLM 1.0x Group/u).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/OpenAI Official Image 1.0x Group/u).length).toBeGreaterThan(0);

    fireEvent.click(screen.getByRole('button', { name: 'Edit' }));
    const dialog = await screen.findByRole('dialog');
    expect(dialog.classList.contains('ea-default-vendor-edit-modal')).toBe(true);
    expect(dialog.closest('.ea-drawer, .ea-drawer-overlay')).toBeNull();
    const form = within(dialog);
    const supplierTrigger = form.getByRole('button', { name: /Upstream supplier/u });
    expect(supplierTrigger.textContent).toContain('OpenAI');
    expect(supplierTrigger.textContent).toContain('openai-official');
    const groupTrigger = form.getByRole('button', { name: /1\.0x rate group/u });
    expect(groupTrigger.textContent).toContain('OpenAI Official LLM 1.0x Group ×1.0');
    expect(groupTrigger.textContent).toContain('OpenAI Official Image 1.0x Group ×1.0');
    fireEvent.click(groupTrigger);
    const groupSearch = screen.getByRole('searchbox', { name: 'Search account groups' });
    fireEvent.change(groupSearch, { target: { value: 'Image' } });
    expect(screen.queryByRole('checkbox', { name: /OpenAI Official LLM 1\.0x Group/u })).toBeNull();
    expect(screen.getByRole('checkbox', { name: /OpenAI Official Image 1\.0x Group/u })).toBeTruthy();
    fireEvent.change(groupSearch, { target: { value: 'missing' } });
    expect(screen.getByText('No matching account groups')).toBeTruthy();
    fireEvent.change(groupSearch, { target: { value: '' } });
    expect((screen.getByRole('checkbox', { name: /OpenAI Official LLM 1\.0x Group/u }) as HTMLInputElement).checked).toBe(true);
    expect((screen.getByRole('checkbox', { name: /OpenAI Official Image 1\.0x Group/u }) as HTMLInputElement).checked).toBe(true);

    await waitFor(() => expect(form.getAllByRole('button', { name: 'Fetch available models' })).toHaveLength(2));
    fireEvent.click(form.getAllByRole('button', { name: 'Fetch available models' })[0] as HTMLElement);
    const picker = await screen.findByRole('dialog', { name: 'Select available models' });
    const pickerScope = within(picker);
    expect((pickerScope.getByRole('checkbox', { name: 'gpt-4o' }) as HTMLInputElement).checked).toBe(true);
    expect((pickerScope.getByRole('checkbox', { name: 'gpt-4o-mini' }) as HTMLInputElement).checked).toBe(true);
    fireEvent.click(pickerScope.getByRole('button', { name: 'Update model list' }));
    expect(await form.findByText('gpt-4o')).toBeTruthy();
    expect(form.getByText('gpt-4o-mini')).toBeTruthy();

    const modelInputs = form.getAllByLabelText('Model ID');
    fireEvent.change(modelInputs[1] as HTMLElement, { target: { value: 'gpt-image-1' } });
    fireEvent.click(form.getAllByRole('button', { name: /Add model/u })[1] as HTMLElement);
    expect(await form.findByText('gpt-image-1')).toBeTruthy();
    fireEvent.click(form.getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(groupsService.updateAccount).toHaveBeenCalledWith(
      'acc-default',
      '3',
      {
        defaultBaseUrl: 'https://api.openai.com/v1',
        memberships: [
          expect.objectContaining({
            groupId: 'grp-official',
            enabled: true,
            priority: 2,
            routingWeight: 80,
            supportedModels: [{ vendorCode: 'openai', models: ['gpt-4o', 'gpt-4o-mini'] }],
          }),
          expect.objectContaining({
            groupId: 'grp-official-image',
            enabled: true,
            priority: 2,
            routingWeight: 80,
            supportedModels: [{ vendorCode: 'openai', models: ['gpt-image-1'] }],
          }),
        ],
      },
    ));
    expect(groupsService.replaceMembers).not.toHaveBeenCalled();
    expect(groupsService.discoverModels).toHaveBeenCalledWith(expect.objectContaining({
      supplierId: 'sup-1',
      accountId: 'acc-default',
      authMethodCode: 'api_key',
      baseUrl: 'https://api.openai.com/v1',
    }));
    const discoveryCommand = vi.mocked(groupsService.discoverModels).mock.calls[0]?.[0];
    expect(discoveryCommand?.apiKey).toBeUndefined();
  });

  it('creates a default vendor account from the list header modal', async () => {
    const officialGroup: EnterpriseAdminUpstreamAccountGroup = {
      ...group,
      id: 'grp-official',
      groupCode: 'official.openai.llm.1x',
      groupName: 'OpenAI Official LLM 1.0x Group',
      saleMultiplier: '1.00',
    };
    const officialImageGroup: EnterpriseAdminUpstreamAccountGroup = {
      ...officialGroup,
      id: 'grp-official-image',
      groupCode: 'official.openai.image.1x',
      groupName: 'OpenAI Official Image 1.0x Group',
      groupType: 'image',
    };
    const created: EnterpriseAdminUpstreamAccount = {
      ...account,
      id: 'acc-default',
      accountCode: 'openai-default',
      accountName: 'OpenAI',
      defaultBaseUrl: 'https://api.openai.com/v1',
    };
    const groupsService = createGroupsService({
      listAccountGroups: vi.fn(async () => ({ items: [group, officialGroup, officialImageGroup], total: 3, page: 1, pageSize: 100 })),
      listMembers: vi.fn(async () => []),
      createAccount: vi.fn(async () => created),
      listResourceVendors: vi.fn(async () => [{ code: 'openai', label: 'OpenAI' }]),
      previewGroupModels: vi.fn(async () => [{ vendorCode: 'openai', models: ['gpt-4o'] }]),
    });
    render(<AdminModelsPage service={createModelsService()} groupsService={groupsService} locale="en-US" />);
    await screen.findByRole('tab', { name: 'Default vendor accounts' });

    fireEvent.click(screen.getByRole('tab', { name: 'Default vendor accounts' }));
    expect(await screen.findByText('No default vendor accounts')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /New account & models/u }));
    expect(screen.getByRole('menu')).toBeTruthy();
    expect(screen.getByRole('menuitem', { name: 'New official direct' })).toBeTruthy();
    expect(screen.getByRole('menuitem', { name: 'New relay' })).toBeTruthy();
    fireEvent.click(screen.getByRole('menuitem', { name: 'New official direct' }));
    const dialog = await screen.findByRole('dialog');
    expect(dialog.classList.contains('ea-default-vendor-create-modal')).toBe(true);
    expect(dialog.closest('.ea-drawer, .ea-drawer-overlay')).toBeNull();
    expect(dialog.closest('.ea-overlay')?.classList.contains('ea-default-vendor-create-overlay')).toBe(true);
    const form = within(dialog);
    const supplierTrigger = form.getByRole('button', { name: /Upstream supplier/u });
    expect(supplierTrigger.textContent).toContain('OpenAI');
    expect(supplierTrigger.textContent).toContain('openai-official');
    fireEvent.click(supplierTrigger);
    const supplierPicker = await screen.findByRole('dialog', { name: 'Select an upstream supplier' });
    const supplierPickerScope = within(supplierPicker);
    expect((supplierPickerScope.getByRole('radio', { name: /OpenAI/u }) as HTMLInputElement).checked).toBe(true);
    expect(supplierPickerScope.getByText('openai · https://api.openai.com/v1')).toBeTruthy();
    expect(supplierPickerScope.getByRole('button', { name: /Add official upstream supplier/u })).toBeTruthy();
    fireEvent.click(supplierPickerScope.getByRole('button', { name: 'Select' }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Select an upstream supplier' })).toBeNull());
    const groupTrigger = form.getByRole('button', { name: /1\.0x rate group/u });
    expect(groupTrigger.textContent).toContain('OpenAI Official LLM 1.0x Group ×1.0');
    fireEvent.click(groupTrigger);
    expect((screen.getByRole('checkbox', { name: /OpenAI Official LLM 1\.0x Group/u }) as HTMLInputElement).checked).toBe(true);
    expect((screen.getByRole('checkbox', { name: /OpenAI Official Image 1\.0x Group/u }) as HTMLInputElement).checked).toBe(false);
    expect((form.getByLabelText(/Account name/u) as HTMLInputElement).value).toBe('OpenAI');
    expect((form.getByLabelText(/Base URL/u) as HTMLInputElement).value).toBe('https://api.openai.com/v1');

    const fetchButton = form.getByRole('button', { name: 'Fetch available models' }) as HTMLButtonElement;
    expect(fetchButton.disabled).toBe(true);
    expect(fetchButton.getAttribute('title')).toBe('Enter the API key first');
    expect(form.queryByText('Enter the API key first')).toBeNull();
    fireEvent.change(form.getByLabelText(/API Key/u), { target: { value: 'sk-test-key' } });
    await waitFor(() => expect(fetchButton.disabled).toBe(false));
    fireEvent.click(fetchButton);
    const picker = await screen.findByRole('dialog', { name: 'Select available models' });
    fireEvent.click(within(picker).getByRole('button', { name: 'Update model list' }));
    expect(await form.findByText('gpt-4o')).toBeTruthy();
    expect(form.getByText('gpt-4o-mini')).toBeTruthy();

    fireEvent.click(screen.getByRole('checkbox', { name: /OpenAI Official Image 1\.0x Group/u }));
    await waitFor(() => expect(form.getAllByRole('button', { name: 'Fetch available models' })).toHaveLength(2));
    const modelInputs = form.getAllByLabelText('Model ID');
    fireEvent.change(modelInputs[1] as HTMLElement, { target: { value: 'gpt-image-1' } });
    fireEvent.click(form.getAllByRole('button', { name: /Add model/u })[1] as HTMLElement);
    expect(await form.findByText('gpt-image-1')).toBeTruthy();
    fireEvent.click(form.getByRole('button', { name: 'Create account' }));

    await waitFor(() => expect(groupsService.createAccount).toHaveBeenCalledWith(expect.objectContaining({
      accountName: 'OpenAI',
      accountCode: 'openai-default',
      supplierId: 'sup-1',
      authMethodCode: 'api_key',
      contractCostMultiplier: '1',
      defaultBaseUrl: 'https://api.openai.com/v1',
      apiKey: 'sk-test-key',
      memberships: [
        expect.objectContaining({
          groupId: 'grp-official',
          enabled: true,
          priority: 100,
          routingWeight: 100,
          supportedModels: [{ vendorCode: 'openai', models: ['gpt-4o', 'gpt-4o-mini'] }],
        }),
        expect.objectContaining({
          groupId: 'grp-official-image',
          enabled: true,
          priority: 100,
          routingWeight: 100,
          supportedModels: [{ vendorCode: 'openai', models: ['gpt-image-1'] }],
        }),
      ],
    })));
    expect(groupsService.replaceMembers).not.toHaveBeenCalled();
    expect(groupsService.discoverModels).toHaveBeenCalledWith(expect.objectContaining({
      supplierId: 'sup-1',
      authMethodCode: 'api_key',
      baseUrl: 'https://api.openai.com/v1',
      apiKey: 'sk-test-key',
    }));
    const discoveryCommand = vi.mocked(groupsService.discoverModels).mock.calls[0]?.[0];
    expect(discoveryCommand?.accountId).toBeUndefined();
    expect(await screen.findByText('Default vendor account created.')).toBeTruthy();
  });

  it('opens the create menu on hover and closes it on mouse leave', async () => {
    render(<AdminModelsPage service={createModelsService()} groupsService={createGroupsService()} locale="en-US" />);
    await screen.findByRole('tab', { name: 'Default vendor accounts' });
    const trigger = screen.getByRole('button', { name: /New account & models/u });
    const host = trigger.closest('.ea-split-create');
    expect(host).not.toBeNull();
    expect(screen.queryByRole('menu')).toBeNull();
    fireEvent.mouseEnter(host as HTMLElement);
    expect(await screen.findByRole('menu')).toBeTruthy();
    expect(trigger.getAttribute('aria-expanded')).toBe('true');
    fireEvent.mouseLeave(host as HTMLElement);
    expect(screen.queryByRole('menu')).toBeNull();
    expect(trigger.getAttribute('aria-expanded')).toBe('false');
  });

  it('creates a relay account from a selected upstream supplier', async () => {
    const officialGroup: EnterpriseAdminUpstreamAccountGroup = {
      ...group,
      id: 'grp-official',
      groupCode: 'official.openai.llm.1x',
      groupName: 'OpenAI Official LLM 1.0x Group',
      saleMultiplier: '1.00',
    };
    const relaySupplier: EnterpriseAdminUpstreamSupplier = {
      ...supplier,
      id: 'sup-relay',
      supplierCode: 'relay-one',
      supplierName: 'Relay One',
      displayName: 'Relay One',
      supplierType: 'relay',
      adapterCode: 'openai-compatible',
      defaultBaseUrl: 'https://relay.example/v1',
      defaultVendorCode: null,
      supportedVendorCodes: ['openai', 'anthropic'],
      protocols: [{ protocolCode: 'openai_chat_completions', baseUrl: 'https://relay.example/v1' }],
      version: '8',
    };
    const groupsService = createGroupsService({
      listSuppliers: vi.fn(async () => ({ items: [supplier, relaySupplier], total: 2, page: 1, pageSize: 100 })),
      listAccountGroups: vi.fn(async () => ({ items: [officialGroup], total: 1, page: 1, pageSize: 100 })),
      listMembers: vi.fn(async () => []),
    });
    render(<AdminModelsPage service={createModelsService()} groupsService={groupsService} locale="en-US" />);
    await screen.findByRole('tab', { name: 'Default vendor accounts' });

    fireEvent.click(screen.getByRole('button', { name: /New account & models/u }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'New relay' }));
    const dialog = await screen.findByRole('dialog');
    const form = within(dialog);
    expect(form.getByRole('heading', { name: 'New relay' })).toBeTruthy();
    const supplierTrigger = form.getByRole('button', { name: /Upstream supplier/u });
    expect((form.getByRole('button', { name: 'Create account' }) as HTMLButtonElement).disabled).toBe(true);
    expect(form.queryByLabelText(/Account name/u)).toBeNull();
    fireEvent.click(supplierTrigger);
    const supplierPicker = await screen.findByRole('dialog', { name: 'Select an upstream supplier' });
    const supplierPickerScope = within(supplierPicker);
    expect((supplierPickerScope.getByRole('button', { name: 'Select' }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(supplierPickerScope.getByRole('radio', { name: /Relay One/u }));
    fireEvent.click(supplierPickerScope.getByRole('button', { name: 'Select' }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Select an upstream supplier' })).toBeNull());
    expect(supplierTrigger.textContent).toContain('Relay One');
    expect(supplierTrigger.textContent).toContain('relay-one');
    await waitFor(() => expect((form.getByLabelText(/Authentication method/u) as HTMLSelectElement).disabled).toBe(false));
    expect(form.getByLabelText(/Account name/u)).toBeTruthy();
    fireEvent.change(form.getByLabelText(/Account name/u), { target: { value: 'Relay One Main' } });
    fireEvent.change(form.getByLabelText(/API Key/u), { target: { value: 'sk-relay' } });
    fireEvent.click(form.getByRole('button', { name: /Account groups/u }));
    const groupPanel = screen.getByRole('listbox', { name: /Account groups/u });
    expect(groupPanel.parentElement?.parentElement).toBe(document.body);
    expect(groupPanel.parentElement?.style.position).toBe('fixed');
    expect(form.queryByRole('listbox', { name: /Account groups/u })).toBeNull();
    fireEvent.click(screen.getByRole('checkbox', { name: /OpenAI Official LLM 1\.0x Group/u }));
    fireEvent.click(form.getByRole('button', { name: 'Create account' }));

    await waitFor(() => expect(groupsService.createAccount).toHaveBeenCalledWith({
      accountName: 'Relay One Main',
      supplierId: 'sup-relay',
      authMethodCode: 'api_key',
      contractCostMultiplier: '1',
      apiKey: 'sk-relay',
      memberships: [{ groupId: 'grp-official', enabled: true, priority: 100, routingWeight: 100, supportedModels: [] }],
    }));
    expect(groupsService.createSupplier).not.toHaveBeenCalled();
    expect(await screen.findByText('Relay account created. View it under Groups & accounts.')).toBeTruthy();
  });

  it('creates a relay upstream supplier from the account picker and selects it', async () => {
    const createdRelay: EnterpriseAdminUpstreamSupplier = {
      ...supplier,
      id: 'sup-new-relay',
      supplierCode: 'new-relay',
      supplierName: 'New Relay',
      displayName: 'New Relay',
      supplierType: 'relay',
      adapterCode: 'openai-compatible',
      defaultBaseUrl: 'https://new-relay.example/v1',
      defaultVendorCode: null,
      supportedVendorCodes: ['openai'],
      protocols: [{ protocolCode: 'openai_chat_completions', baseUrl: 'https://new-relay.example/v1' }],
      version: '1',
    };
    let supplierCreated = false;
    const groupsService = createGroupsService({
      listSuppliers: vi.fn(async () => ({
        items: supplierCreated ? [createdRelay] : [],
        total: supplierCreated ? 1 : 0,
        page: 1,
        pageSize: 100,
      })),
      createSupplier: vi.fn(async () => {
        supplierCreated = true;
        return createdRelay;
      }),
    });
    render(<AdminModelsPage service={createModelsService()} groupsService={groupsService} locale="en-US" />);
    await screen.findByRole('tab', { name: 'Default vendor accounts' });

    fireEvent.click(screen.getByRole('button', { name: /New account & models/u }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'New relay' }));
    const dialog = await screen.findByRole('dialog');
    const form = within(dialog);
    const supplierTrigger = form.getByRole('button', { name: /Upstream supplier/u });
    expect((supplierTrigger as HTMLButtonElement).disabled).toBe(false);
    expect(form.getByText('No relay upstream supplier is available yet. Open the picker to create one.')).toBeTruthy();
    fireEvent.click(supplierTrigger);
    const picker = await screen.findByRole('dialog', { name: 'Select an upstream supplier' });
    const pickerScope = within(picker);
    expect(pickerScope.getByText('No upstream suppliers available.')).toBeTruthy();
    fireEvent.click(pickerScope.getByRole('button', { name: /Add relay upstream supplier/u }));
    const createDialog = await screen.findByRole('dialog', { name: 'Add relay upstream supplier' });
    const createForm = within(createDialog);
    fireEvent.change(createForm.getByLabelText(/Upstream supplier name/u), { target: { value: 'New Relay' } });
    fireEvent.change(createForm.getByLabelText(/Adapter code/u), { target: { value: 'openai-compatible' } });
    fireEvent.click(createForm.getByRole('checkbox', { name: 'OpenAI Chat Completions' }));
    fireEvent.change(createForm.getByLabelText('OpenAI Chat Completions base URL'), { target: { value: 'https://new-relay.example/v1' } });
    fireEvent.click(createForm.getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(groupsService.createSupplier).toHaveBeenCalledWith(expect.objectContaining({
      supplierName: 'New Relay',
      supplierType: 'relay',
      adapterCode: 'openai-compatible',
      protocols: [{ protocolCode: 'openai_chat_completions', baseUrl: 'https://new-relay.example/v1' }],
    })));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Add relay upstream supplier' })).toBeNull());
    const pickerAfter = screen.getByRole('dialog', { name: 'Select an upstream supplier' });
    const pickerAfterScope = within(pickerAfter);
    await waitFor(() => expect((pickerAfterScope.getByRole('radio', { name: /New Relay/u }) as HTMLInputElement).checked).toBe(true));
    fireEvent.click(pickerAfterScope.getByRole('button', { name: 'Select' }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Select an upstream supplier' })).toBeNull());
    await waitFor(() => expect(supplierTrigger.textContent).toContain('New Relay'));
  });

  it('creates an official upstream supplier from the account picker and selects it', async () => {
    const createdOfficial: EnterpriseAdminUpstreamSupplier = {
      ...supplier,
      id: 'sup-new-official',
      supplierCode: 'anthropic-official',
      supplierName: 'Anthropic Official',
      displayName: 'Anthropic',
      supplierType: 'official',
      adapterCode: 'anthropic',
      defaultBaseUrl: 'https://api.anthropic.com',
      defaultVendorCode: 'anthropic',
      supportedVendorCodes: ['anthropic'],
      protocols: [{ protocolCode: 'anthropic_messages', baseUrl: 'https://api.anthropic.com' }],
      version: '1',
    };
    let supplierCreated = false;
    const groupsService = createGroupsService({
      listSuppliers: vi.fn(async () => ({
        items: supplierCreated ? [createdOfficial] : [],
        total: supplierCreated ? 1 : 0,
        page: 1,
        pageSize: 100,
      })),
      createSupplier: vi.fn(async () => {
        supplierCreated = true;
        return createdOfficial;
      }),
    });
    render(<AdminModelsPage service={createModelsService()} groupsService={groupsService} locale="en-US" />);
    await screen.findByRole('tab', { name: 'Default vendor accounts' });

    fireEvent.click(screen.getByRole('button', { name: /New account & models/u }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'New official direct' }));
    const dialog = await screen.findByRole('dialog');
    const form = within(dialog);
    const supplierTrigger = form.getByRole('button', { name: /Upstream supplier/u });
    expect((supplierTrigger as HTMLButtonElement).disabled).toBe(false);
    fireEvent.click(supplierTrigger);
    const picker = await screen.findByRole('dialog', { name: 'Select an upstream supplier' });
    const pickerScope = within(picker);
    expect(pickerScope.getByText('No upstream suppliers available.')).toBeTruthy();
    fireEvent.click(pickerScope.getByRole('button', { name: /Add official upstream supplier/u }));
    const createDialog = await screen.findByRole('dialog', { name: 'Add official upstream supplier' });
    const createForm = within(createDialog);
    const vendorTrigger = createForm.getByRole('button', { name: /Official vendor/u }) as HTMLButtonElement;
    await waitFor(() => expect(vendorTrigger.disabled).toBe(false));
    fireEvent.click(vendorTrigger);
    const vendorSearch = screen.getByRole('searchbox', { name: 'Search official vendors' });
    fireEvent.change(vendorSearch, { target: { value: 'anthropic' } });
    expect(screen.queryByRole('option', { name: /OpenAI/u })).toBeNull();
    fireEvent.click(screen.getByRole('option', { name: /Anthropic \(anthropic\)/u }));
    expect((createForm.getByLabelText(/Upstream supplier name/u) as HTMLInputElement).value).toBe('Anthropic Official');
    expect(createForm.queryByLabelText(/Upstream supplier code/u)).toBeNull();
    fireEvent.click(createForm.getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(groupsService.createSupplier).toHaveBeenCalledWith(expect.objectContaining({
      supplierName: 'Anthropic Official',
      supplierType: 'official',
      adapterCode: 'anthropic',
      defaultVendorCode: 'anthropic',
    })));
    expect((groupsService.createSupplier as ReturnType<typeof vi.fn>).mock.calls.at(-1)?.[0]).not.toHaveProperty('supplierCode');
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Add official upstream supplier' })).toBeNull());
    const pickerAfter = screen.getByRole('dialog', { name: 'Select an upstream supplier' });
    const pickerAfterScope = within(pickerAfter);
    await waitFor(() => expect((pickerAfterScope.getByRole('radio', { name: /Anthropic/u }) as HTMLInputElement).checked).toBe(true));
    fireEvent.click(pickerAfterScope.getByRole('button', { name: 'Select' }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Select an upstream supplier' })).toBeNull());
    await waitFor(() => expect(supplierTrigger.textContent).toContain('Anthropic'));
  });

  it('preserves configured models absent from the upstream catalog when picking discovery results', async () => {
    const defaultAccount: EnterpriseAdminUpstreamAccount = {
      ...account,
      id: 'acc-default',
      accountCode: 'openai-default',
      accountName: 'OpenAI Default',
      defaultBaseUrl: 'https://api.openai.com/v1',
      groupIds: ['grp-official'],
    };
    const officialGroup: EnterpriseAdminUpstreamAccountGroup = {
      ...group,
      id: 'grp-official',
      groupCode: 'official.openai.llm.1x',
      groupName: 'OpenAI Official LLM 1.0x Group',
      saleMultiplier: '1.00',
    };
    const defaultMember: EnterpriseAdminAccountGroupMember = {
      ...member,
      id: 'mem-default',
      accountId: 'acc-default',
      accountCode: 'openai-default',
      accountName: 'OpenAI Default',
      supportedModels: [{ vendorCode: 'openai', models: ['custom-model'] }],
    };
    const groupsService = createGroupsService({
      listAccounts: vi.fn(async () => ({ items: [defaultAccount], total: 1, page: 1, pageSize: 100 })),
      listAccountGroups: vi.fn(async () => ({ items: [officialGroup], total: 1, page: 1, pageSize: 100 })),
      listMembers: vi.fn(async () => [defaultMember]),
      discoverModels: vi.fn(async () => ({
        supplierId: 'sup-1',
        supplierCode: 'openai-official',
        accountId: 'acc-default',
        authMethodCode: 'api_key',
        baseUrl: 'https://api.openai.com/v1',
        models: ['gpt-4o', 'gpt-4o-mini'],
        statusCode: 200,
        latencyMs: '25',
        discoveredAt: '2026-12-24T00:00:00Z',
      })),
    });
    render(<AdminModelsPage service={createModelsService()} groupsService={groupsService} locale="en-US" />);
    await screen.findByText('openai-default');
    fireEvent.click(screen.getByRole('button', { name: 'Edit' }));
    const dialog = await screen.findByRole('dialog');
    const form = within(dialog);
    await waitFor(() => expect(form.getByRole('button', { name: 'Fetch available models' })).toBeTruthy());
    expect(form.getByText('custom-model')).toBeTruthy();
    fireEvent.click(form.getByRole('button', { name: 'Fetch available models' }));
    const picker = await screen.findByRole('dialog', { name: 'Select available models' });
    const pickerScope = within(picker);
    expect((pickerScope.getByRole('checkbox', { name: 'gpt-4o' }) as HTMLInputElement).checked).toBe(false);
    expect((pickerScope.getByRole('checkbox', { name: 'gpt-4o-mini' }) as HTMLInputElement).checked).toBe(false);
    fireEvent.click(pickerScope.getByRole('checkbox', { name: 'gpt-4o' }));
    fireEvent.click(pickerScope.getByRole('button', { name: 'Update model list' }));
    expect(await form.findByText('custom-model')).toBeTruthy();
    expect(form.getByText('gpt-4o')).toBeTruthy();
    expect(form.queryByText('gpt-4o-mini')).toBeNull();
    fireEvent.click(form.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(groupsService.updateAccount).toHaveBeenCalledWith(
      'acc-default',
      '3',
      expect.objectContaining({
        memberships: [
          expect.objectContaining({
            groupId: 'grp-official',
            supportedModels: [{ vendorCode: 'openai', models: ['custom-model', 'gpt-4o'] }],
          }),
        ],
      }),
    ));
  });

  it('shows a localized discovery failure and keeps custom model entry usable', async () => {
    const defaultAccount: EnterpriseAdminUpstreamAccount = {
      ...account,
      id: 'acc-default',
      accountCode: 'openai-default',
      accountName: 'OpenAI Default',
      defaultBaseUrl: 'https://api.openai.com/v1',
      groupIds: ['grp-official'],
    };
    const officialGroup: EnterpriseAdminUpstreamAccountGroup = {
      ...group,
      id: 'grp-official',
      groupCode: 'official.openai.llm.1x',
      groupName: 'OpenAI Official LLM 1.0x Group',
      saleMultiplier: '1.00',
    };
    const groupsService = createGroupsService({
      listAccounts: vi.fn(async () => ({ items: [defaultAccount], total: 1, page: 1, pageSize: 100 })),
      listAccountGroups: vi.fn(async () => ({ items: [officialGroup], total: 1, page: 1, pageSize: 100 })),
      listMembers: vi.fn(async () => [{ ...member, id: 'mem-default', accountId: 'acc-default', supportedModels: [] }]),
      discoverModels: vi.fn(async () => {
        throw new EnterpriseAdminModelGroupsServiceError('UPSTREAM_FAILED', 'upstream failed', undefined);
      }),
    });
    render(<AdminModelsPage service={createModelsService()} groupsService={groupsService} locale="en-US" />);
    await screen.findByText('openai-default');
    fireEvent.click(screen.getByRole('button', { name: 'Edit' }));
    const dialog = await screen.findByRole('dialog');
    const form = within(dialog);
    await waitFor(() => expect(form.getByRole('button', { name: 'Fetch available models' })).toBeTruthy());
    fireEvent.click(form.getByRole('button', { name: 'Fetch available models' }));
    expect(await form.findByText('The upstream provider request failed. Check the base URL, authentication method, and credential, then retry.')).toBeTruthy();
    fireEvent.change(form.getByLabelText('Model ID'), { target: { value: 'manual-model' } });
    fireEvent.click(form.getByRole('button', { name: /Add model/u }));
    expect(await form.findByText('manual-model')).toBeTruthy();
  });
});
