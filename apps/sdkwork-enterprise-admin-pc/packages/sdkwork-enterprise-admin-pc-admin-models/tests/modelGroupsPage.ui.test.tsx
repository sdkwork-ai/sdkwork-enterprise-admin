// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  EnterpriseAdminModelGroupsServiceError,
  type EnterpriseAdminAccountCredential,
  type EnterpriseAdminAccountGroupMember,
  type EnterpriseAdminAccountResource,
  type EnterpriseAdminAccountResourceInput,
  type EnterpriseAdminDefaultAccountInitialization,
  type EnterpriseAdminGroupOfficialRate,
  type EnterpriseAdminModelGroupsService,
  type EnterpriseAdminModelProviderGroupName,
  type EnterpriseAdminOfficialGroupInitialization,
  type EnterpriseAdminRelayRechargeOrder,
  type EnterpriseAdminUpstreamAccount,
  type EnterpriseAdminUpstreamAccountCommand,
  type EnterpriseAdminUpstreamAccountGroup,
  type EnterpriseAdminUpstreamSupplier,
} from '../src/services/enterpriseAdminModelGroupsService.ts';
import type {
  EnterpriseAdminModel,
  EnterpriseAdminModelsPage,
  EnterpriseAdminModelsService,
} from '../src/services/enterpriseAdminModelsService.ts';
import { AdminModelsPage } from '../src/pages/AdminModelsPage.tsx';
import { RelayRechargeDialog } from '../src/pages/RelayAccountCommerceDialogs.tsx';
import { modelsMessagesFor } from '../src/i18n/index.ts';
import {
  buildDefaultVendorAccountRows,
  defaultVendorAccountModalities,
  defaultVendorCreateCandidates,
  defaultVendorGroupModalities,
  filterDefaultVendorAccountRows,
  relayOnePointZeroGroups,
  vendorOnePointZeroGroups,
  type DefaultVendorAccountRow,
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
  billingEnabled: false,
  organizationId: '42',
  timeoutMs: null,
  regionCode: 'us',
  status: 'active',
  healthStatus: 1,
  version: '3',
  groupIds: ['grp-1'],
  memberships: [{
    id: 'mem-1',
    accountGroupId: 'grp-1',
    enabled: true,
    priority: 2,
    routingWeight: 80,
    status: 1,
    supportedModels: [],
  }],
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
    verifyAccount: vi.fn(async () => ({
      id: 'verify-1',
      accountId: 'acc-1',
      supplierCode: 'openai-official',
      endpointId: 'ep-1',
      credentialId: 'cred-1',
      success: true,
      statusCode: 200,
      latencyMs: '42',
      message: 'OK',
      verifiedAt: '2026-12-28T00:00:00Z',
    })),
    listAccountCredentials: vi.fn(async () => []),
    createAccountCredential: vi.fn(async (_accountId, command) => ({
      id: 'cred-created',
      credentialName: command.credentialName,
      authMethodCode: 'api_key',
      credentialVersion: '1',
      maskedLabel: 'sk-***',
      priority: command.priority ?? 100,
      isActive: true,
      status: 1,
      expiresAt: command.expiresAt ?? null,
      lastRotatedAt: null,
      lastVerifiedAt: null,
      lastUsedAt: null,
    })),
    deleteAccountCredential: vi.fn(async () => undefined),
    reactivateAccountCredential: vi.fn(async (_accountId, credentialId, command) => ({
      id: `${credentialId}-reactivated`,
      credentialName: command.credentialName,
      authMethodCode: 'api_key',
      credentialVersion: '1',
      maskedLabel: 'sk-***',
      priority: command.priority ?? 100,
      isActive: true,
      status: 1,
      expiresAt: null,
      lastRotatedAt: null,
      lastVerifiedAt: null,
      lastUsedAt: null,
    })),
    listAccountResources: vi.fn(async () => []),
    replaceAccountResources: vi.fn(async () => []),
    getResourceCatalog: vi.fn(async () => ({ resources: [], resourceGroups: [] })),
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
    getModelProviderSettings: vi.fn(async () => ({ downloadStrategy: 'organization_pool' as const, groups: [] })),
    updateModelProviderSettings: vi.fn(async (strategy, groupNames = []) => ({ downloadStrategy: strategy, groups: groupNames })),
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
    const officialDefaultAccount: EnterpriseAdminUpstreamAccount = {
      ...account,
      id: 'acc-default',
      accountCode: 'openai-default',
      accountName: 'OpenAI Default',
    };
    const officialDefaultRows = buildDefaultVendorAccountRows([officialDefaultAccount], [supplier]);
    expect(defaultVendorCreateCandidates([supplier], [])).toEqual([
      { vendor: 'openai', supplier, existingRow: undefined },
    ]);
    expect(defaultVendorCreateCandidates([supplier], officialDefaultRows)).toEqual([
      { vendor: 'openai', supplier, existingRow: officialDefaultRows[0] },
    ]);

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

  it('derives account modalities from group declarations with group-type fallback and filters with AND semantics', () => {
    const row: DefaultVendorAccountRow = {
      key: 'official:openai',
      vendor: 'openai',
      vendorLabel: 'OpenAI',
      vendorCode: 'openai',
      relayBrand: null,
      kind: 'official',
      account: {
        ...account,
        id: 'acc-modalities',
        accountCode: 'openai-default',
        accountName: 'OpenAI Default',
        groupIds: ['grp-fallback-image', 'grp-declared-text'],
      },
      supplier,
    };
    const fallbackGroup: EnterpriseAdminUpstreamAccountGroup = {
      ...group,
      id: 'grp-fallback-image',
      groupType: 'image',
      modalities: [],
    };
    const declaredGroup: EnterpriseAdminUpstreamAccountGroup = {
      ...group,
      id: 'grp-declared-text',
      groupType: 'llm',
      modalities: ['text'],
    };
    expect(defaultVendorGroupModalities(fallbackGroup)).toEqual(['image']);
    const groupById = new Map([fallbackGroup, declaredGroup].map((entry) => [entry.id, entry]));
    expect([...defaultVendorAccountModalities(row, groupById)].sort()).toEqual(['image', 'text']);

    const matching = filterDefaultVendorAccountRows([row], [fallbackGroup, declaredGroup], {
      keyword: 'openai-default',
      kind: 'official',
      groupId: 'grp-fallback-image',
      modelConfig: 'all',
      modalities: ['text', 'image'],
    });
    expect(matching).toHaveLength(1);
    expect(filterDefaultVendorAccountRows([row], [fallbackGroup, declaredGroup], {
      keyword: '',
      kind: 'official',
      groupId: '',
      modelConfig: 'unconfigured',
      modalities: ['video'],
    })).toEqual([]);
    expect(filterDefaultVendorAccountRows([row], [fallbackGroup, declaredGroup], {
      keyword: '',
      kind: 'relay',
      groupId: '',
      modelConfig: 'all',
      modalities: [],
    })).toEqual([]);
    const configuredRow: DefaultVendorAccountRow = {
      ...row,
      account: {
        ...row.account,
        memberships: [{
          id: 'mem-configured',
          accountGroupId: 'grp-fallback-image',
          enabled: true,
          priority: 100,
          routingWeight: 100,
          status: 1,
          supportedModels: [{ vendorCode: 'openai', models: ['gpt-4o'] }],
        }],
      },
    };
    expect(filterDefaultVendorAccountRows([configuredRow], [fallbackGroup, declaredGroup], {
      keyword: '',
      kind: 'all',
      groupId: '',
      modelConfig: 'configured',
      modalities: [],
    })).toHaveLength(1);
    expect(filterDefaultVendorAccountRows([configuredRow], [fallbackGroup, declaredGroup], {
      keyword: '',
      kind: 'all',
      groupId: '',
      modelConfig: 'unconfigured',
      modalities: [],
    })).toEqual([]);
    expect(filterDefaultVendorAccountRows([row], [fallbackGroup, declaredGroup], {
      keyword: '',
      kind: 'all',
      groupId: '',
      modelConfig: 'unconfigured',
      modalities: [],
    })).toHaveLength(1);
  });

  it('renders initialize and create actions in the trailing tab bar region for every models tab that owns them', async () => {
    const groupsService = createGroupsService();
    const { container } = render(<AdminModelsPage service={createModelsService()} groupsService={groupsService} locale="en-US" />);
    await screen.findByText('No default vendor accounts');
    const actions = (): HTMLElement => container.querySelector('.ea-models-tabbar .ea-tabs-actions') as HTMLElement;

    expect(within(actions()).getByRole('button', { name: 'One-click initialize' })).toBeTruthy();
    expect(within(actions()).getByRole('button', { name: /New account & models/u })).toBeTruthy();
    expect(within(container.querySelector('.ea-table-toolbar') as HTMLElement).queryByRole('button', { name: 'One-click initialize' })).toBeNull();

    fireEvent.click(screen.getByRole('tab', { name: 'Upstream suppliers' }));
    expect(await screen.findByText('openai-official')).toBeTruthy();
    expect(within(actions()).getByRole('button', { name: 'Initialize upstream suppliers' })).toBeTruthy();
    expect(within(actions()).getByRole('button', { name: '+ Add upstream supplier' })).toBeTruthy();
    expect(within(container.querySelector('.ea-table-toolbar') as HTMLElement).queryByRole('button', { name: 'Initialize upstream suppliers' })).toBeNull();

    fireEvent.click(screen.getByRole('tab', { name: 'Groups & accounts' }));
    expect(await screen.findByRole('button', { name: /OpenAI Main/u })).toBeTruthy();
    expect(within(actions()).getByRole('button', { name: 'Initialize groups' })).toBeTruthy();
    expect(within(actions()).getByRole('button', { name: 'New group' })).toBeTruthy();
    expect(within(actions()).getByRole('button', { name: /New account/u })).toBeTruthy();
    expect(within(container.querySelector('.ea-accounts-sidebar') as HTMLElement).queryByRole('button', { name: 'Initialize groups' })).toBeNull();

    fireEvent.click(screen.getByRole('tab', { name: 'Model catalog' }));
    expect(await screen.findByRole('button', { name: 'GPT-4o mini' })).toBeTruthy();
    expect(actions().childElementCount).toBe(0);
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
      memberships: [{
        id: 'mem-relay',
        accountGroupId: 'grp-relay-llm',
        enabled: true,
        priority: 2,
        routingWeight: 80,
        status: 1,
        supportedModels: [],
      }],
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
    expect(within(screen.getByRole('table')).getByText(/SDKWork Relay LLM 1\.0x Group/)).toBeTruthy();
  });

  it('collapses long default-account group lists and expands them on click', async () => {
    const groups: EnterpriseAdminUpstreamAccountGroup[] = [
      {
        ...group,
        id: 'grp-openai-llm',
        groupCode: 'official.openai.llm.1x',
        groupName: 'OpenAI LLM Group',
        groupType: 'llm',
        modalities: ['text'],
        saleMultiplier: '1.00',
      },
      {
        ...group,
        id: 'grp-openai-image',
        groupCode: 'official.openai.image.1x',
        groupName: 'OpenAI Image Group',
        groupType: 'image',
        modalities: ['image'],
        saleMultiplier: '1.00',
      },
      {
        ...group,
        id: 'grp-openai-video',
        groupCode: 'official.openai.video.1x',
        groupName: 'OpenAI Video Group',
        groupType: 'video',
        modalities: ['video'],
        saleMultiplier: '1.00',
      },
      {
        ...group,
        id: 'grp-openai-audio',
        groupCode: 'official.openai.audio.1x',
        groupName: 'OpenAI Audio Group',
        groupType: 'audio',
        modalities: ['audio'],
        saleMultiplier: '1.00',
      },
    ];
    const defaultAccount: EnterpriseAdminUpstreamAccount = {
      ...account,
      id: 'acc-openai',
      accountCode: 'openai-default',
      accountName: 'OpenAI Default',
      groupIds: groups.map((entry) => entry.id),
    };
    const groupsService = createGroupsService({
      listAccounts: vi.fn(async () => ({ items: [defaultAccount], total: 1, page: 1, pageSize: 100 })),
      listAccountGroups: vi.fn(async () => ({ items: groups, total: groups.length, page: 1, pageSize: 100 })),
      listMembers: vi.fn(async () => []),
    });
    render(<AdminModelsPage service={createModelsService()} groupsService={groupsService} locale="en-US" />);

    await screen.findByText('openai-default');
    const table = screen.getByRole('table');
    expect(within(table).getByText('OpenAI LLM Group ×1.0')).toBeTruthy();
    expect(within(table).getByText('OpenAI Image Group ×1.0')).toBeTruthy();
    expect(within(table).queryByText(/OpenAI Video Group/u)).toBeNull();
    expect(within(table).queryByText(/OpenAI Audio Group/u)).toBeNull();

    const toggle = within(table).getByRole('button', { name: 'Show more' });
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    expect(toggle.textContent).toContain('+2');
    fireEvent.click(toggle);

    expect(toggle.getAttribute('aria-expanded')).toBe('true');
    expect(toggle.textContent).toBe('Show less');
    expect(within(table).getByText('OpenAI Video Group ×1.0')).toBeTruthy();
    expect(within(table).getByText('OpenAI Audio Group ×1.0')).toBeTruthy();

    fireEvent.click(toggle);
    expect(within(table).queryByText(/OpenAI Video Group/u)).toBeNull();
  });

  it('uses account-embedded memberships without per-group member reads', async () => {
    const llmGroup: EnterpriseAdminUpstreamAccountGroup = {
      ...group,
      id: 'grp-embedded-llm',
      groupCode: 'official.openai.llm.1x',
      groupName: 'OpenAI Embedded LLM 1.0x Group',
      groupType: 'llm',
      modalities: ['text'],
      saleMultiplier: '1.00',
    };
    const imageGroup: EnterpriseAdminUpstreamAccountGroup = {
      ...llmGroup,
      id: 'grp-embedded-image',
      groupCode: 'official.openai.image.1x',
      groupName: 'OpenAI Embedded Image 1.0x Group',
      groupType: 'image',
      modalities: ['image'],
    };
    const embeddedAccount: EnterpriseAdminUpstreamAccount = {
      ...account,
      id: 'acc-embedded',
      accountCode: 'openai-default',
      accountName: 'OpenAI Default',
      groupIds: [llmGroup.id, imageGroup.id],
      memberships: [
        {
          id: 'mem-embedded-llm',
          accountGroupId: llmGroup.id,
          enabled: true,
          priority: 2,
          routingWeight: 80,
          status: 1,
          supportedModels: [{ vendorCode: 'openai', models: ['gpt-4o'] }],
        },
        {
          id: 'mem-embedded-image',
          accountGroupId: imageGroup.id,
          enabled: true,
          priority: 5,
          routingWeight: 60,
          status: 1,
          supportedModels: [],
        },
      ],
      defaultBaseUrl: 'https://api.openai.com/v1',
    };
    const listMembers = vi.fn(async () => []);
    const listAccounts = vi.fn(async () => ({ items: [embeddedAccount], total: 1, page: 1, pageSize: 200 }));
    const groupsService = createGroupsService({
      listAccounts,
      listAccountGroups: vi.fn(async () => ({
        items: [llmGroup, imageGroup],
        total: 2,
        page: 1,
        pageSize: 200,
      })),
      listMembers,
    });
    render(<AdminModelsPage service={createModelsService()} groupsService={groupsService} locale="en-US" />);

    await screen.findByText('openai-default');
    expect(listAccounts).toHaveBeenCalledWith(expect.objectContaining({
      page: 1,
      pageSize: 200,
      keyword: 'default',
    }));
    const table = screen.getByRole('table');
    expect(within(table).getByText('openai=gpt-4o')).toBeTruthy();
    await waitFor(() => expect(within(table).getByText(/Not configured \(inherits the group\)/u)).toBeTruthy());
    expect(listMembers).not.toHaveBeenCalled();

    fireEvent.click(within(table).getByRole('button', { name: 'Edit' }));
    const dialog = await screen.findByRole('dialog');
    const form = within(dialog);
    await waitFor(() => expect((form.getByRole('button', { name: 'Save' }) as HTMLButtonElement).disabled).toBe(false));
    const groupTrigger = form.getByRole('button', { name: /1\.0x rate groups/u });
    expect(groupTrigger.textContent).toContain('OpenAI Embedded LLM 1.0x Group ×1.0');
    expect(groupTrigger.textContent).toContain('OpenAI Embedded Image 1.0x Group ×1.0');
    fireEvent.click(groupTrigger);
    fireEvent.click(screen.getByRole('checkbox', { name: /OpenAI Embedded Image 1\.0x Group/u }));
    fireEvent.click(form.getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(groupsService.updateAccount).toHaveBeenCalledWith(
      'acc-embedded',
      '3',
      {
        defaultBaseUrl: 'https://api.openai.com/v1',
        memberships: [
          expect.objectContaining({
            groupId: llmGroup.id,
            enabled: true,
            priority: 2,
            routingWeight: 80,
            supportedModels: [{ vendorCode: 'openai', models: ['gpt-4o'] }],
          }),
        ],
      },
    ));
    expect(listMembers).not.toHaveBeenCalled();
  });

  it('filters default vendor accounts by keyword, kind, group, and multi-select modality', async () => {
    const anthropicSupplier: EnterpriseAdminUpstreamSupplier = {
      ...supplier,
      id: 'sup-anthropic',
      supplierCode: 'anthropic-official',
      supplierName: 'Anthropic Official',
      displayName: 'Anthropic',
      defaultBaseUrl: 'https://api.anthropic.com/v1',
      defaultVendorCode: 'anthropic',
      supportedVendorCodes: ['anthropic'],
    };
    const relaySupplier: EnterpriseAdminUpstreamSupplier = {
      ...supplier,
      id: 'sup-sdkwork',
      supplierCode: 'sdkwork-global',
      supplierName: 'SDKWork Relay (Global)',
      displayName: 'SDKWork Relay (Global)',
      supplierType: 'relay',
      adapterCode: 'openai-compatible',
      defaultBaseUrl: 'https://relay.sdkwork.example/v1',
      defaultVendorCode: null,
      supportedVendorCodes: ['openai', 'anthropic'],
    };
    const openaiLlmGroup: EnterpriseAdminUpstreamAccountGroup = {
      ...group,
      id: 'grp-openai-llm',
      groupCode: 'official.openai.llm.1x',
      groupName: 'OpenAI LLM Group',
      groupType: 'llm',
      modalities: ['text'],
      saleMultiplier: '1.00',
      supportedVendors: ['openai'],
    };
    const openaiImageGroup: EnterpriseAdminUpstreamAccountGroup = {
      ...openaiLlmGroup,
      id: 'grp-openai-image',
      groupCode: 'official.openai.image.1x',
      groupName: 'OpenAI Image Group',
      groupType: 'image',
      modalities: ['image'],
    };
    const anthropicLlmGroup: EnterpriseAdminUpstreamAccountGroup = {
      ...openaiLlmGroup,
      id: 'grp-anthropic-llm',
      groupCode: 'official.anthropic.llm.1x',
      groupName: 'Anthropic LLM Group',
      modalities: ['text'],
      supportedVendors: ['anthropic'],
    };
    const relayVideoGroup: EnterpriseAdminUpstreamAccountGroup = {
      ...openaiLlmGroup,
      id: 'grp-relay-video',
      groupCode: 'relay.sdkwork.video.1x',
      groupName: 'Relay Video Group',
      groupType: 'video',
      modalities: ['video'],
      supportedVendors: ['openai', 'anthropic'],
    };
    const openaiDefault: EnterpriseAdminUpstreamAccount = {
      ...account,
      id: 'acc-openai',
      accountCode: 'openai-default',
      accountName: 'OpenAI Default',
      groupIds: [openaiLlmGroup.id, openaiImageGroup.id],
      memberships: [{
        id: 'mem-openai-llm',
        accountGroupId: openaiLlmGroup.id,
        enabled: true,
        priority: 100,
        routingWeight: 100,
        status: 1,
        supportedModels: [{ vendorCode: 'openai', models: ['gpt-4o'] }],
      }],
      defaultBaseUrl: 'https://api.openai.com/v1',
    };
    const anthropicDefault: EnterpriseAdminUpstreamAccount = {
      ...account,
      id: 'acc-anthropic',
      accountCode: 'anthropic-default',
      accountName: 'Anthropic Default',
      supplierId: anthropicSupplier.id,
      supplierCode: anthropicSupplier.supplierCode,
      groupIds: [anthropicLlmGroup.id],
      defaultBaseUrl: 'https://api.anthropic.com/v1',
    };
    const relayDefault: EnterpriseAdminUpstreamAccount = {
      ...account,
      id: 'acc-relay',
      accountCode: 'sdkwork-global-default',
      accountName: 'SDKWork Relay Default',
      supplierId: relaySupplier.id,
      supplierCode: relaySupplier.supplierCode,
      groupIds: [relayVideoGroup.id],
      defaultBaseUrl: 'https://relay.sdkwork.example/v1',
    };
    const allGroups = [openaiLlmGroup, openaiImageGroup, anthropicLlmGroup, relayVideoGroup];
    const groupsService = createGroupsService({
      listSuppliers: vi.fn(async () => ({
        items: [supplier, anthropicSupplier, relaySupplier],
        total: 3,
        page: 1,
        pageSize: 100,
      })),
      listAccounts: vi.fn(async () => ({
        items: [openaiDefault, anthropicDefault, relayDefault],
        total: 3,
        page: 1,
        pageSize: 100,
      })),
      listAccountGroups: vi.fn(async () => ({
        items: allGroups,
        total: allGroups.length,
        page: 1,
        pageSize: 100,
      })),
      listMembers: vi.fn(async () => []),
    });
    render(<AdminModelsPage service={createModelsService()} groupsService={groupsService} locale="en-US" />);

    await screen.findByText('openai-default');
    const table = screen.getByRole('table');
    const filters = screen.getByRole('group', { name: 'Filter default vendor accounts' });
    const accountTypeGroup = within(filters).getByRole('group', { name: 'Account type' });
    const configSelect = within(filters).getByLabelText('Model configuration') as HTMLSelectElement;
    const search = within(filters).getByRole('textbox', { name: 'Search default vendor accounts' });
    const radios = within(accountTypeGroup).getAllByRole('radio');
    expect(radios.map((radio) => (radio as HTMLInputElement).value)).toEqual(['all', 'official', 'relay']);
    expect((within(accountTypeGroup).getByRole('radio', { name: 'All' }) as HTMLInputElement).checked).toBe(true);
    expect(within(configSelect).getAllByRole('option').map((option) => option.textContent)).toEqual([
      'All', 'Configured', 'Unconfigured',
    ]);
    expect(configSelect.value).toBe('all');
    const modalityTrigger = within(filters).getByRole('button', { name: 'Modality' });
    expect(modalityTrigger.textContent).toContain('All modalities');
    fireEvent.click(modalityTrigger);
    const modalityListbox = screen.getByRole('listbox', { name: 'Modality' });
    expect(within(modalityListbox).getAllByRole('checkbox').map((box) => box.closest('label')?.textContent)).toEqual([
      'Text', 'Audio', 'Image', 'Video', 'Music',
    ]);
    fireEvent.click(modalityTrigger);

    // Keyword search matches vendor/account/base URL and leaves other rows hidden.
    fireEvent.change(search, { target: { value: 'relay.sdkwork.example' } });
    expect(within(table).getByText('sdkwork-global-default')).toBeTruthy();
    expect(within(table).queryByText('openai-default')).toBeNull();
    expect(within(table).queryByText('anthropic-default')).toBeNull();
    fireEvent.change(search, { target: { value: '' } });

    // Kind radio narrows official vs relay rows.
    fireEvent.click(within(accountTypeGroup).getByRole('radio', { name: 'Official' }));
    expect(within(table).getByText('openai-default')).toBeTruthy();
    expect(within(table).getByText('anthropic-default')).toBeTruthy();
    expect(within(table).queryByText('sdkwork-global-default')).toBeNull();
    fireEvent.click(within(accountTypeGroup).getByRole('radio', { name: 'Relay' }));
    expect(within(table).getByText('sdkwork-global-default')).toBeTruthy();
    expect(within(table).queryByText('openai-default')).toBeNull();
    fireEvent.click(within(accountTypeGroup).getByRole('radio', { name: 'All' }));
    expect(within(table).getByText('openai-default')).toBeTruthy();

    // Model configuration dropdown filters explicit supported-model overrides vs inherited rows.
    fireEvent.change(configSelect, { target: { value: 'configured' } });
    expect(within(table).getByText('openai-default')).toBeTruthy();
    expect(within(table).queryByText('anthropic-default')).toBeNull();
    expect(within(table).queryByText('sdkwork-global-default')).toBeNull();
    fireEvent.change(configSelect, { target: { value: 'unconfigured' } });
    expect(within(table).queryByText('openai-default')).toBeNull();
    expect(within(table).getByText('anthropic-default')).toBeTruthy();
    expect(within(table).getByText('sdkwork-global-default')).toBeTruthy();
    fireEvent.change(configSelect, { target: { value: 'all' } });
    expect(within(table).getByText('openai-default')).toBeTruthy();

    // Group dropdown keeps only rows belonging to the selected group.
    const groupSelect = within(filters).getByLabelText('Group') as HTMLSelectElement;
    expect(within(groupSelect).getAllByRole('option').map((option) => option.textContent)).toEqual([
      'All groups', 'Anthropic LLM Group', 'OpenAI Image Group', 'OpenAI LLM Group', 'Relay Video Group',
    ]);
    fireEvent.change(groupSelect, { target: { value: openaiImageGroup.id } });
    expect(within(table).getByText('openai-default')).toBeTruthy();
    expect(within(table).queryByText('anthropic-default')).toBeNull();
    expect(within(table).queryByText('sdkwork-global-default')).toBeNull();
    fireEvent.change(groupSelect, { target: { value: '' } });

    // Modality dropdown multi-select uses AND semantics: the account must support every selected modality.
    fireEvent.click(within(filters).getByRole('button', { name: 'Modality' }));
    const modalityPanel = screen.getByRole('listbox', { name: 'Modality' });
    const textBox = within(modalityPanel).getByRole('checkbox', { name: 'Text' }) as HTMLInputElement;
    const imageBox = within(modalityPanel).getByRole('checkbox', { name: 'Image' }) as HTMLInputElement;
    const videoBox = within(modalityPanel).getByRole('checkbox', { name: 'Video' }) as HTMLInputElement;
    fireEvent.click(textBox);
    expect(within(table).getByText('openai-default')).toBeTruthy();
    expect(within(table).getByText('anthropic-default')).toBeTruthy();
    expect(within(table).queryByText('sdkwork-global-default')).toBeNull();
    fireEvent.click(imageBox);
    expect(within(table).getByText('openai-default')).toBeTruthy();
    expect(within(table).queryByText('anthropic-default')).toBeNull();
    fireEvent.click(textBox);
    expect(within(table).getByText('openai-default')).toBeTruthy();
    fireEvent.click(videoBox);
    expect(within(table).queryByText('openai-default')).toBeNull();
    expect(within(table).getByText('No default vendor accounts match the filters')).toBeTruthy();

    // Reset from the filtered-empty state restores every row and clears all controls.
    fireEvent.click(within(table).getByRole('button', { name: 'Reset filters' }));
    expect(within(table).getByText('openai-default')).toBeTruthy();
    expect(within(table).getByText('anthropic-default')).toBeTruthy();
    expect(within(table).getByText('sdkwork-global-default')).toBeTruthy();
    expect((within(filters).getByRole('textbox', { name: 'Search default vendor accounts' }) as HTMLInputElement).value).toBe('');
    expect((within(accountTypeGroup).getByRole('radio', { name: 'All' }) as HTMLInputElement).checked).toBe(true);
    expect(configSelect.value).toBe('all');
    expect((within(filters).getByLabelText('Group') as HTMLSelectElement).value).toBe('');
    expect((within(modalityPanel).getByRole('checkbox', { name: 'Image' }) as HTMLInputElement).checked).toBe(false);
    expect((within(modalityPanel).getByRole('checkbox', { name: 'Video' }) as HTMLInputElement).checked).toBe(false);
    expect(within(filters).queryByRole('button', { name: 'Reset filters' })).toBeNull();
  });

  it('paginates default vendor accounts with page numbers, page size, jump and filter reset', async () => {
    const suppliers = Array.from({ length: 25 }, (_, index) => {
      const suffix = String(index).padStart(2, '0');
      return {
        ...supplier,
        id: `sup-${suffix}`,
        supplierCode: `vendor${suffix}-official`,
        supplierName: `Vendor ${suffix} Official`,
        displayName: `Vendor ${suffix}`,
        defaultVendorCode: `vendor${suffix}`,
        supportedVendorCodes: [`vendor${suffix}`],
      };
    });
    const accounts = suppliers.map((entry, index) => {
      const suffix = String(index).padStart(2, '0');
      return {
        ...account,
        id: `acc-${suffix}`,
        accountCode: `vendor${suffix}-default`,
        accountName: `Vendor ${suffix} Default`,
        supplierId: entry.id,
        supplierCode: entry.supplierCode,
        groupIds: [],
        memberships: [],
      };
    });
    const groupsService = createGroupsService({
      listSuppliers: vi.fn(async () => ({ items: suppliers, total: 25, page: 1, pageSize: 200 })),
      listAccounts: vi.fn(async () => ({ items: accounts, total: 25, page: 1, pageSize: 200 })),
      listAccountGroups: vi.fn(async () => ({ items: [], total: 0, page: 1, pageSize: 200 })),
      listMembers: vi.fn(async () => []),
    });
    render(<AdminModelsPage service={createModelsService()} groupsService={groupsService} locale="en-US" />);

    await screen.findByText('vendor00-default');
    expect(screen.getByText('Showing 1 - 20 of 25 accounts')).toBeTruthy();
    expect(screen.getByText('Page 1 of 2')).toBeTruthy();
    expect((screen.getByRole('button', { name: 'Previous page' }) as HTMLButtonElement).disabled).toBe(true);
    expect((screen.getByRole('button', { name: 'Next page' }) as HTMLButtonElement).disabled).toBe(false);
    expect(screen.queryByText('vendor20-default')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Next page' }));
    expect(await screen.findByText('vendor20-default')).toBeTruthy();
    expect(screen.queryByText('vendor00-default')).toBeNull();
    expect(screen.getByText('Showing 21 - 25 of 25 accounts')).toBeTruthy();
    expect(screen.getByText('Page 2 of 2')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: '1' }));
    expect(await screen.findByText('vendor00-default')).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Jump to page'), { target: { value: '2' } });
    fireEvent.click(screen.getByRole('button', { name: 'Go' }));
    expect(await screen.findByText('vendor20-default')).toBeTruthy();

    fireEvent.change(screen.getByLabelText('per page'), { target: { value: '10' } });
    expect(await screen.findByText('Showing 1 - 10 of 25 accounts')).toBeTruthy();
    expect(screen.getByText('Page 1 of 3')).toBeTruthy();
    expect(screen.getByText('vendor00-default')).toBeTruthy();
    expect(screen.queryByText('vendor10-default')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Next page' }));
    expect(await screen.findByText('vendor10-default')).toBeTruthy();
    expect(screen.getByText('Showing 11 - 20 of 25 accounts')).toBeTruthy();

    fireEvent.change(screen.getByRole('textbox', { name: 'Search default vendor accounts' }), {
      target: { value: 'Vendor 24' },
    });
    expect(await screen.findByText('Showing 1 - 1 of 1 accounts')).toBeTruthy();
    expect(screen.getByText('vendor24-default')).toBeTruthy();
  });

  it('renders default-account filters and group expansion in zh-CN', async () => {
    const groups: EnterpriseAdminUpstreamAccountGroup[] = [
      { ...group, id: 'grp-zh-1', groupCode: 'official.openai.llm.1x', groupName: 'OpenAI LLM 分组', modalities: ['text'], saleMultiplier: '1.00' },
      { ...group, id: 'grp-zh-2', groupCode: 'official.openai.image.1x', groupName: 'OpenAI 图片分组', groupType: 'image', modalities: ['image'], saleMultiplier: '1.00' },
      { ...group, id: 'grp-zh-3', groupCode: 'official.openai.video.1x', groupName: 'OpenAI 视频分组', groupType: 'video', modalities: ['video'], saleMultiplier: '1.00' },
    ];
    const defaultAccount: EnterpriseAdminUpstreamAccount = {
      ...account,
      id: 'acc-zh',
      accountCode: 'openai-default',
      accountName: 'OpenAI 默认账号',
      groupIds: groups.map((entry) => entry.id),
    };
    const groupsService = createGroupsService({
      listAccounts: vi.fn(async () => ({ items: [defaultAccount], total: 1, page: 1, pageSize: 100 })),
      listAccountGroups: vi.fn(async () => ({ items: groups, total: groups.length, page: 1, pageSize: 100 })),
      listMembers: vi.fn(async () => []),
    });
    render(<AdminModelsPage service={createModelsService()} groupsService={groupsService} locale="zh-CN" />);

    await screen.findByText('openai-default');
    const filters = screen.getByRole('group', { name: '筛选默认供应商账号' });
    const accountTypeGroup = within(filters).getByRole('group', { name: '账号类型' });
    const configSelect = within(filters).getByLabelText('模型配置') as HTMLSelectElement;
    expect(within(filters).getByRole('textbox', { name: '搜索默认供应商账号' })).toBeTruthy();
    expect(within(accountTypeGroup).getByRole('radio', { name: '全部' })).toBeTruthy();
    expect(within(accountTypeGroup).getByRole('radio', { name: '官方' })).toBeTruthy();
    expect(within(accountTypeGroup).getByRole('radio', { name: '中转站' })).toBeTruthy();
    expect(within(configSelect).getAllByRole('option').map((option) => option.textContent)).toEqual([
      '全部', '已配置', '未配置',
    ]);
    expect(within(filters).getByLabelText('分组')).toBeTruthy();
    const modalityTrigger = within(filters).getByRole('button', { name: '模态' });
    expect(modalityTrigger.textContent).toContain('全部模态');
    fireEvent.click(modalityTrigger);
    const modalityListbox = screen.getByRole('listbox', { name: '模态' });
    expect(within(modalityListbox).getByRole('checkbox', { name: '文本' })).toBeTruthy();
    expect(within(modalityListbox).getByRole('checkbox', { name: '图像' })).toBeTruthy();
    expect(within(modalityListbox).getByRole('checkbox', { name: '视频' })).toBeTruthy();
    fireEvent.click(modalityTrigger);
    expect(within(filters).queryByRole('button', { name: '重置筛选' })).toBeNull();
    const table = screen.getByRole('table');
    expect(within(table).getByText('状态')).toBeTruthy();
    expect(within(table).getAllByText('启用').length).toBeGreaterThanOrEqual(1);
    expect(within(table).getByRole('button', { name: '关闭' })).toBeTruthy();
    expect(within(table).getByRole('button', { name: '编辑' })).toBeTruthy();
    expect(within(table).getByRole('button', { name: '更多操作' })).toBeTruthy();
    const toggle = within(table).getByRole('button', { name: '展开查看更多' });
    expect(toggle.textContent).toContain('+1');
    fireEvent.click(toggle);
    expect(within(table).getByRole('button', { name: '收起' })).toBeTruthy();
    expect(within(table).getByText('OpenAI 视频分组 ×1.0')).toBeTruthy();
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

    expect(screen.getByRole('button', { name: 'Disable' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Edit' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Points recharge' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Buy subscription' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Redeem coupon' })).toBeNull();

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

    const moreActions = screen.getByRole('button', { name: 'More actions' });
    fireEvent.click(moreActions);
    const actionMenu = screen.getByRole('menu', { name: 'More actions' });
    expect(within(actionMenu).getByRole('menuitem', { name: 'Redeem coupon' })).toBeTruthy();
    expect(within(actionMenu).getByRole('menuitem', { name: 'Delete' })).toBeTruthy();
    fireEvent.click(within(actionMenu).getByRole('menuitem', { name: 'Redeem coupon' }));
    expect(screen.queryByRole('menu', { name: 'More actions' })).toBeNull();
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

  it('deduplicates overlapping relay recharge order status checks', async () => {
    const paidOrder: EnterpriseAdminRelayRechargeOrder = {
      id: 'RC0001',
      orderId: 'RC0001',
      orderNo: 'RC0001',
      outTradeNo: 'RECHARGE0001',
      amount: '10.00',
      currencyCode: 'CNY',
      points: 100000000,
      status: 'paid',
      nextAction: 'none',
      cashierUrl: 'https://cashier.example/RC0001',
      qrCodePayload: 'https://cashier.example/RC0001',
      expiresAt: '2026-12-27T00:30:00Z',
      paidAt: '2026-12-27T00:05:00Z',
      createdAt: '2026-12-27T00:00:00Z',
    };
    let resolveOrder: ((value: EnterpriseAdminRelayRechargeOrder) => void) | undefined;
    const getRelayRechargeOrder = vi.fn(() => new Promise<EnterpriseAdminRelayRechargeOrder>((resolve) => {
      resolveOrder = resolve;
    }));
    const onCompleted = vi.fn();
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
    render(
      <RelayRechargeDialog
        service={createGroupsService({ getRelayRechargeOrder })}
        supplier={relaySupplier}
        accountLabel="SDKWork Relay (Global) Default"
        messages={modelsMessagesFor('en-US')}
        onClose={vi.fn()}
        onCompleted={onCompleted}
      />,
    );
    fireEvent.click(await screen.findByRole('checkbox'));
    fireEvent.click(screen.getByRole('button', { name: 'Agree and pay' }));
    const check = await screen.findByRole('button', { name: 'Check payment status' });
    fireEvent.click(check);
    fireEvent.click(check);
    expect(getRelayRechargeOrder).toHaveBeenCalledTimes(1);
    await act(async () => {
      resolveOrder?.(paidOrder);
      await Promise.resolve();
    });
    await waitFor(() => expect(onCompleted).toHaveBeenCalledTimes(1));
  });

  it('toggles default account status and deletes through confirmation', async () => {
    const officialGroup: EnterpriseAdminUpstreamAccountGroup = {
      ...group,
      id: 'grp-action',
      groupCode: 'official.openai.llm.1x',
      groupName: 'OpenAI Official LLM 1.0x Group',
      saleMultiplier: '1.00',
    };
    let current: EnterpriseAdminUpstreamAccount = {
      ...account,
      id: 'acc-action',
      accountCode: 'openai-default',
      accountName: 'OpenAI Default',
      status: 'active',
      defaultBaseUrl: 'https://api.openai.com/v1',
      groupIds: [officialGroup.id],
    };
    const updateAccount = vi.fn(async (
      _id: string,
      _version: string,
      command: EnterpriseAdminUpstreamAccountCommand,
    ) => {
      current = { ...current, ...(command.status !== undefined ? { status: command.status } : {}) };
      return current;
    });
    const groupsService = createGroupsService({
      listAccounts: vi.fn(async () => ({ items: [current], total: 1, page: 1, pageSize: 200 })),
      listAccountGroups: vi.fn(async () => ({ items: [officialGroup], total: 1, page: 1, pageSize: 200 })),
      listMembers: vi.fn(async () => []),
      updateAccount,
    });
    render(<AdminModelsPage service={createModelsService()} groupsService={groupsService} locale="en-US" />);

    await screen.findByText('openai-default');
    const table = screen.getByRole('table');
    expect(within(table).getByText('Status')).toBeTruthy();
    const initialRow = within(table).getByText('openai-default').closest('tr') as HTMLElement;
    expect(within(initialRow).getByText('Active')).toBeTruthy();
    expect(within(table).getByRole('button', { name: 'Disable' })).toBeTruthy();
    expect(within(table).getByRole('button', { name: 'Edit' })).toBeTruthy();
    expect(within(table).queryByRole('button', { name: 'Points recharge' })).toBeNull();
    expect(within(table).queryByRole('button', { name: 'Buy subscription' })).toBeNull();

    fireEvent.click(within(table).getByRole('button', { name: 'Disable' }));
    await waitFor(() => expect(updateAccount).toHaveBeenCalledWith('acc-action', '3', { status: 'inactive' }));
    expect(await within(table).findByRole('button', { name: 'Enable' })).toBeTruthy();
    const disabledRow = within(table).getByText('openai-default').closest('tr') as HTMLElement;
    expect(within(disabledRow).getByText('Inactive')).toBeTruthy();
    expect(await screen.findByText('Default vendor account disabled.')).toBeTruthy();

    fireEvent.click(within(table).getByRole('button', { name: 'Enable' }));
    await waitFor(() => expect(updateAccount).toHaveBeenLastCalledWith('acc-action', '3', { status: 'active' }));
    await waitFor(() => expect(within(table).getByRole('button', { name: 'Disable' })).toBeTruthy());
    const enabledRow = within(table).getByText('openai-default').closest('tr') as HTMLElement;
    expect(within(enabledRow).getByText('Active')).toBeTruthy();

    fireEvent.click(within(table).getByRole('button', { name: 'More actions' }));
    const menu = screen.getByRole('menu', { name: 'More actions' });
    expect(within(menu).getAllByRole('menuitem').map((item) => item.textContent)).toEqual([
      'Verify connection',
      'Manage credentials',
      'Restrict resources',
      'Edit cost multiplier',
      'Delete',
    ]);
    fireEvent.click(within(menu).getByRole('menuitem', { name: 'Delete' }));
    const dialog = await screen.findByRole('alertdialog', { name: 'Delete account' });
    expect(within(dialog).getByText('Delete OpenAI Default? The account will be removed from every group. This cannot be undone.')).toBeTruthy();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Delete' }));
    await waitFor(() => expect(groupsService.deleteAccount).toHaveBeenCalledWith('acc-action', '3'));
    expect(await screen.findByText('Account deleted.')).toBeTruthy();
  });

  it('supports verify, credentials, cost multiplier and resource actions from the default-account menu', async () => {
    const officialGroup: EnterpriseAdminUpstreamAccountGroup = {
      ...group,
      id: 'grp-ext',
      groupCode: 'official.openai.llm.1x',
      groupName: 'OpenAI Official LLM 1.0x Group',
      saleMultiplier: '1.00',
    };
    const defaultAccount: EnterpriseAdminUpstreamAccount = {
      ...account,
      id: 'acc-ext',
      accountCode: 'openai-default',
      accountName: 'OpenAI Default',
      status: 'active',
      contractCostMultiplier: '1.000000000000',
      defaultBaseUrl: 'https://api.openai.com/v1',
      groupIds: [officialGroup.id],
    };
    const activeCredential: EnterpriseAdminAccountCredential = {
      id: 'cred-active',
      credentialName: 'primary',
      authMethodCode: 'api_key',
      credentialVersion: '1',
      maskedLabel: 'sk-***1',
      priority: 100,
      isActive: true,
      status: 1,
      expiresAt: null,
      lastRotatedAt: null,
      lastVerifiedAt: null,
      lastUsedAt: null,
    };
    const inactiveCredential: EnterpriseAdminAccountCredential = {
      ...activeCredential,
      id: 'cred-old',
      credentialName: 'old',
      maskedLabel: 'sk-***2',
      priority: 50,
      isActive: false,
      status: 0,
    };
    const verifyAccount = vi.fn(async () => ({
      id: 'verify-1',
      accountId: 'acc-ext',
      supplierCode: 'openai-official',
      endpointId: '',
      credentialId: 'cred-active',
      success: true,
      statusCode: 200,
      latencyMs: '37',
      message: 'OK',
      verifiedAt: '2026-12-28T00:00:00Z',
    }));
    const listAccountCredentials = vi.fn(async () => [activeCredential, inactiveCredential]);
    const createAccountCredential = vi.fn(async (
      _accountId: string,
      command: { credentialName: string; secret: string; priority?: number | null },
    ) => ({ ...activeCredential, id: 'cred-new', credentialName: command.credentialName }));
    const deleteAccountCredential = vi.fn(async () => undefined);
    const reactivateAccountCredential = vi.fn(async (
      _accountId: string,
      _credentialId: string,
      command: { credentialName: string; priority?: number | null },
    ) => ({ ...activeCredential, id: 'cred-reactivated', credentialName: command.credentialName }));
    const getResourceCatalog = vi.fn(async () => ({
      resources: [
        { resourceCode: 'vendor.openai', displayName: 'OpenAI', resourceType: 'vendor', vendorCode: 'openai' },
        { resourceCode: 'model.gpt', displayName: 'GPT-4o', resourceType: 'model', vendorCode: 'openai' },
      ],
      resourceGroups: [
        { groupCode: 'group.openai', groupName: 'OpenAI Group', groupType: 'vendor', vendorCodes: ['openai'] },
      ],
    }));
    const listAccountResources = vi.fn(async (): Promise<readonly EnterpriseAdminAccountResource[]> => [
      { id: 'ent-1', resourceCode: 'vendor.openai', resourceGroupCode: '', grantType: 'allow', priority: 10, status: 1 },
      { id: 'ent-deny', resourceCode: '', resourceGroupCode: 'group.blocked', grantType: 'deny', priority: 5, status: 1 },
    ]);
    const replaceAccountResources = vi.fn(async (
      _accountId: string,
      _version: string,
      items: readonly EnterpriseAdminAccountResourceInput[],
    ): Promise<readonly EnterpriseAdminAccountResource[]> => items.map((item, index) => ({
      id: `res-${index}`,
      resourceCode: item.resourceCode ?? '',
      resourceGroupCode: item.resourceGroupCode ?? '',
      grantType: item.grantType ?? 'allow',
      priority: item.priority ?? 100,
      status: item.status ?? 1,
    })));
    const updateAccount = vi.fn(async () => defaultAccount);
    const listAccounts = vi.fn(async () => ({ items: [defaultAccount], total: 1, page: 1, pageSize: 200 }));
    const groupsService = createGroupsService({
      listAccounts,
      listAccountGroups: vi.fn(async () => ({ items: [officialGroup], total: 1, page: 1, pageSize: 200 })),
      listMembers: vi.fn(async () => []),
      updateAccount,
      verifyAccount,
      listAccountCredentials,
      createAccountCredential,
      deleteAccountCredential,
      reactivateAccountCredential,
      getResourceCatalog,
      listAccountResources,
      replaceAccountResources,
    });
    render(<AdminModelsPage service={createModelsService()} groupsService={groupsService} locale="en-US" />);
    await screen.findByText('openai-default');

    const openRowMenu = async (): Promise<HTMLElement> => {
      const trigger = await screen.findByRole('button', { name: 'More actions' });
      fireEvent.click(trigger);
      return screen.getByRole('menu', { name: 'More actions' });
    };

    let menu = await openRowMenu();
    fireEvent.click(within(menu).getByRole('menuitem', { name: 'Verify connection' }));
    await waitFor(() => expect(verifyAccount).toHaveBeenCalledWith('acc-ext'));
    expect(await screen.findByText('Connection verified')).toBeTruthy();
    expect(screen.getByText('HTTP 200 · 37 ms · OK')).toBeTruthy();
    await waitFor(() => expect(listAccounts).toHaveBeenCalledTimes(2));

    menu = await openRowMenu();
    fireEvent.click(within(menu).getByRole('menuitem', { name: 'Manage credentials' }));
    const credentialsDialog = await screen.findByRole('dialog', { name: 'Manage credentials' });
    const credentials = within(credentialsDialog);
    expect(await credentials.findByText('primary')).toBeTruthy();
    expect(credentials.getByText('old')).toBeTruthy();
    fireEvent.click(credentials.getByRole('button', { name: /Add credential/u }));
    fireEvent.change(credentials.getByLabelText('Credential name'), { target: { value: 'secondary' } });
    fireEvent.change(credentials.getByLabelText('API Key / Credential secret'), { target: { value: 'sk-new-secret' } });
    fireEvent.change(credentials.getByLabelText('Priority'), { target: { value: '10' } });
    fireEvent.click(credentials.getByRole('button', { name: 'Save credential' }));
    await waitFor(() => expect(createAccountCredential).toHaveBeenCalledWith('acc-ext', expect.objectContaining({
      credentialName: 'secondary',
      secret: 'sk-new-secret',
      priority: 10,
    })));
    expect(await screen.findByText('Credential added.')).toBeTruthy();
    fireEvent.click(await credentials.findByRole('button', { name: 'Deactivate' }));
    fireEvent.click(credentials.getByRole('button', { name: 'Confirm deactivate' }));
    await waitFor(() => expect(deleteAccountCredential).toHaveBeenCalledWith('acc-ext', 'cred-active'));
    expect(await screen.findByText('Credential deactivated.')).toBeTruthy();
    fireEvent.click(await credentials.findByRole('button', { name: 'Reactivate' }));
    fireEvent.click(credentials.getByRole('button', { name: 'Confirm reactivate' }));
    await waitFor(() => expect(reactivateAccountCredential).toHaveBeenCalledWith('acc-ext', 'cred-old', expect.objectContaining({
      credentialName: 'Reactivated',
      priority: 50,
    })));
    expect(await screen.findByText('Credential reactivated.')).toBeTruthy();
    const credentialCloseButtons = credentials.getAllByRole('button', { name: 'Close' });
    fireEvent.click(credentialCloseButtons[credentialCloseButtons.length - 1] as HTMLElement);
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Manage credentials' })).toBeNull());

    menu = await openRowMenu();
    fireEvent.click(within(menu).getByRole('menuitem', { name: 'Edit cost multiplier' }));
    const costDialog = await screen.findByRole('dialog', { name: 'Edit cost multiplier' });
    const cost = within(costDialog);
    const costInput = cost.getByLabelText('Cost multiplier') as HTMLInputElement;
    expect(costInput.value).toBe('1.0000');
    fireEvent.change(costInput, { target: { value: '1.23456' } });
    fireEvent.click(cost.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(updateAccount).toHaveBeenCalledWith('acc-ext', '3', { contractCostMultiplier: '1.2346' }));
    expect(await screen.findByText('Cost multiplier updated.')).toBeTruthy();
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Edit cost multiplier' })).toBeNull());
    await waitFor(() => expect(listAccounts).toHaveBeenCalledTimes(3));

    menu = await openRowMenu();
    fireEvent.click(within(menu).getByRole('menuitem', { name: 'Restrict resources' }));
    const resourcesDialog = await screen.findByRole('dialog', { name: 'Restrict resources' });
    const resources = within(resourcesDialog);
    const groupCheckbox = await resources.findByRole('checkbox', { name: /OpenAI Group/u }) as HTMLInputElement;
    const openAiCheckbox = resources.getByRole('checkbox', { name: /vendor\.openai/u }) as HTMLInputElement;
    expect(openAiCheckbox.checked).toBe(true);
    expect(groupCheckbox.checked).toBe(false);
    fireEvent.click(groupCheckbox);
    fireEvent.click(resources.getByRole('checkbox', { name: /GPT-4o/u }));
    fireEvent.click(resources.getByRole('button', { name: 'Save resources' }));
    await waitFor(() => expect(replaceAccountResources).toHaveBeenCalledWith('acc-ext', '3', expect.any(Array)));
    expect(replaceAccountResources.mock.calls[0]?.[2]).toEqual(expect.arrayContaining([
      expect.objectContaining({ resourceCode: 'vendor.openai', grantType: 'allow', priority: 10, status: 1 }),
      expect.objectContaining({ resourceGroupCode: 'group.openai', grantType: 'allow', priority: 100, status: 1 }),
      expect.objectContaining({ resourceCode: 'model.gpt', grantType: 'allow', priority: 100, status: 1 }),
      expect.objectContaining({ resourceGroupCode: 'group.blocked', grantType: 'deny', priority: 5, status: 1 }),
    ]));
    expect(await screen.findByText('Account resources updated.')).toBeTruthy();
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
    expect((form.getByLabelText('Cost multiplier') as HTMLInputElement).value).toBe('1.0000');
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
    render(<AdminModelsPage service={createModelsService()} groupsService={groupsService} locale="en-US" organizationId="42" />);
    await screen.findByRole('tab', { name: 'Default vendor accounts' });

    fireEvent.click(screen.getByRole('tab', { name: 'Groups & accounts' }));
    fireEvent.click(await screen.findByRole('button', { name: /New account/u }));
    const dialog = await screen.findByRole('dialog');
    const form = within(dialog);
    const billingCheckbox = form.getByLabelText('Participates in billing') as HTMLInputElement;
    expect(billingCheckbox.checked).toBe(false);
    expect(billingCheckbox.disabled).toBe(true);
    expect((form.getByLabelText('Organization ID') as HTMLInputElement).value).toBe('42');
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
      billingEnabled: false,
      organizationId: '42',
      apiKey: 'secret-token',
      memberships: [
        { groupId: 'grp-1', enabled: true, priority: 100, routingWeight: 100, supportedModels: [] },
        { groupId: 'grp-2', enabled: true, priority: 100, routingWeight: 100, supportedModels: [] },
      ],
    })));
    expect(groupsService.replaceMembers).not.toHaveBeenCalled();
    expect(await screen.findByText('Account created.')).toBeTruthy();
  });

  it('keeps organization-scoped account billing disabled and sends the organization scope', async () => {
    const groupsService = createGroupsService({
      updateAccount: vi.fn(async () => ({ ...account, billingEnabled: false })),
    });
    render(
      <AdminModelsPage
        service={createModelsService()}
        groupsService={groupsService}
        locale="en-US"
        organizationId="42"
      />,
    );
    await screen.findByRole('tab', { name: 'Default vendor accounts' });
    fireEvent.click(screen.getByRole('tab', { name: 'Groups & accounts' }));
    fireEvent.click(await screen.findByRole('button', { name: /OpenAI Main/u }));
    const dialog = await screen.findByRole('dialog');
    const form = within(dialog);
    const billingField = form.getByText('Participates in billing').parentElement as HTMLElement;
    const billingCheckbox = billingField.querySelector('input[type="checkbox"]') as HTMLInputElement;
    expect(billingCheckbox.checked).toBe(false);
    expect(billingCheckbox.disabled).toBe(true);
    expect(form.getByText(/never deduct Token Bank/u)).toBeTruthy();
    fireEvent.click(form.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(groupsService.updateAccount).toHaveBeenCalledWith(
      'acc-1',
      '3',
      expect.objectContaining({ billingEnabled: false, organizationId: '42' }),
    ));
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
      memberships: [
        {
          id: 'mem-default-llm',
          accountGroupId: 'grp-official',
          enabled: true,
          priority: 2,
          routingWeight: 80,
          status: 1,
          supportedModels: [],
        },
        {
          id: 'mem-default-image',
          accountGroupId: 'grp-official-image',
          enabled: true,
          priority: 2,
          routingWeight: 80,
          status: 1,
          supportedModels: [],
        },
      ],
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

  it('keeps initialized official suppliers visible in the picker and opens an existing default account for editing', async () => {
    const existingDefault: EnterpriseAdminUpstreamAccount = {
      ...account,
      id: 'acc-default',
      accountCode: 'openai-default',
      accountName: 'OpenAI Default',
      defaultBaseUrl: 'https://api.openai.com/v1',
    };
    const groupsService = createGroupsService({
      listAccounts: vi.fn(async () => ({ items: [existingDefault], total: 1, page: 1, pageSize: 200 })),
    });
    render(<AdminModelsPage service={createModelsService()} groupsService={groupsService} locale="en-US" />);
    await screen.findByRole('tab', { name: 'Default vendor accounts' });
    fireEvent.click(screen.getByRole('tab', { name: 'Default vendor accounts' }));
    expect(await screen.findByText('openai-default')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /New account & models/u }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'New official direct' }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText(
      'Every official upstream supplier already has a default account; each vendor has one default account. Select an existing supplier to edit it, or create a new official upstream supplier.',
    )).toBeTruthy();
    fireEvent.click(within(dialog).getByRole('button', { name: /Upstream supplier/u }));
    const picker = await screen.findByRole('dialog', { name: 'Select an upstream supplier' });
    const pickerScope = within(picker);
    expect(pickerScope.getByRole('radio', { name: /OpenAI/u })).toBeTruthy();
    expect(pickerScope.getByText('Default account exists')).toBeTruthy();
    fireEvent.click(pickerScope.getByRole('radio', { name: /OpenAI/u }));
    fireEvent.click(pickerScope.getByRole('button', { name: 'Select' }));
    const editDialog = await screen.findByRole('dialog', { name: 'Configure default vendor account' });
    expect(within(editDialog).getByRole('button', { name: /Upstream supplier/u }).textContent).toContain('OpenAI');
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
      billingEnabled: true,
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
      memberships: [{
        id: 'mem-default',
        accountGroupId: 'grp-official',
        enabled: true,
        priority: 2,
        routingWeight: 80,
        status: 1,
        supportedModels: [{ vendorCode: 'openai', models: ['custom-model'] }],
      }],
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

  it('loads upstream models and saves the vendor model whitelist from the upstream supplier edit dialog', async () => {
    const updateSupplier = vi.fn(async () => supplier);
    const discoverModels = vi.fn(async () => ({
      supplierId: 'sup-1',
      supplierCode: 'openai-official',
      accountId: 'acc-1',
      authMethodCode: 'api_key',
      baseUrl: 'https://api.openai.com/v1',
      models: ['gpt-4o', 'gpt-4o-mini'],
      statusCode: 200,
      latencyMs: '25',
      discoveredAt: '2026-12-28T00:00:00Z',
    }));
    const groupsService = createGroupsService({ updateSupplier, discoverModels });
    render(<AdminModelsPage service={createModelsService()} groupsService={groupsService} locale="en-US" />);
    fireEvent.click(await screen.findByRole('tab', { name: 'Upstream suppliers' }));
    expect(screen.queryByRole('tab', { name: 'Model system' })).toBeNull();
    const row = (await screen.findByText('openai-official')).closest('tr') as HTMLElement;
    fireEvent.click(within(row).getByRole('button', { name: 'Edit' }));
    const form = within(await screen.findByRole('dialog'));
    const draft = form.getByLabelText('Model whitelist for OpenAI') as HTMLTextAreaElement;
    expect(draft.value).toBe('');
    fireEvent.click(form.getByRole('button', { name: 'Load from /v1/models' }));
    await waitFor(() => expect(draft.value).toBe('openai=gpt-4o,gpt-4o-mini'));
    expect(discoverModels).toHaveBeenCalledWith(expect.objectContaining({
      supplierId: 'sup-1',
      accountId: 'acc-1',
      authMethodCode: 'api_key',
      baseUrl: 'https://api.openai.com/v1',
    }));
    fireEvent.click(form.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(updateSupplier).toHaveBeenCalledWith(
      'sup-1',
      '7',
      expect.objectContaining({
        modelWhitelist: [{ vendorCode: 'openai', models: ['gpt-4o', 'gpt-4o-mini'] }],
      }),
    ));
    expect(await screen.findByText('Upstream supplier updated.')).toBeTruthy();
  });

  it('validates the supplier model whitelist draft and reports a missing active account', async () => {
    const updateSupplier = vi.fn(async () => supplier);
    const groupsService = createGroupsService({
      updateSupplier,
      listAccounts: vi.fn(async () => ({
        items: [{ ...account, status: 'inactive' as const }],
        total: 1,
        page: 1,
        pageSize: 200,
      })),
    });
    render(<AdminModelsPage service={createModelsService()} groupsService={groupsService} locale="en-US" />);
    fireEvent.click(await screen.findByRole('tab', { name: 'Upstream suppliers' }));
    const row = (await screen.findByText('openai-official')).closest('tr') as HTMLElement;
    fireEvent.click(within(row).getByRole('button', { name: 'Edit' }));
    const form = within(await screen.findByRole('dialog'));
    const draft = form.getByLabelText('Model whitelist for OpenAI') as HTMLTextAreaElement;
    fireEvent.click(form.getByRole('button', { name: 'Load from /v1/models' }));
    expect(await form.findByText('This upstream supplier has no active account to load models')).toBeTruthy();
    fireEvent.change(draft, { target: { value: '=gpt-4o' } });
    fireEvent.click(form.getByRole('button', { name: 'Save' }));
    expect(await form.findByText('Invalid model list; use vendorCode=model1,model2 per line')).toBeTruthy();
    expect(updateSupplier).not.toHaveBeenCalled();
  });

  it('renders enable-all and disable-all on the selected bulk action row instead of list toolbars', async () => {
    const defaultAccount: EnterpriseAdminUpstreamAccount = {
      ...account,
      id: 'acc-default-row',
      accountCode: 'openai-default',
      accountName: 'OpenAI Default',
      groupIds: [],
      memberships: [],
    };
    const groupsService = createGroupsService({
      listAccounts: vi.fn(async () => ({ items: [defaultAccount], total: 1, page: 1, pageSize: 200 })),
    });
    const { container } = render(<AdminModelsPage service={createModelsService()} groupsService={groupsService} locale="en-US" />);
    await screen.findByText('openai-default');

    const defaultAccountsBar = screen.getByRole('group', { name: '0 selected' });
    expect(within(defaultAccountsBar).getByRole('button', { name: 'Enable all' })).toBeTruthy();
    expect(within(defaultAccountsBar).getByRole('button', { name: 'Disable all' })).toBeTruthy();
    const defaultAccountsToolbar = container.querySelector('.ea-default-vendor-toolbar') as HTMLElement;
    expect(within(defaultAccountsToolbar).queryByRole('button', { name: 'Enable all' })).toBeNull();
    expect(within(defaultAccountsToolbar).queryByRole('button', { name: 'Disable all' })).toBeNull();

    fireEvent.click(screen.getByRole('tab', { name: 'Upstream suppliers' }));
    await screen.findByText('openai-official');
    const suppliersBar = screen.getByRole('group', { name: '0 selected' });
    expect(within(suppliersBar).getByRole('button', { name: 'Enable all' })).toBeTruthy();
    expect(within(suppliersBar).getByRole('button', { name: 'Disable all' })).toBeTruthy();
    expect(within(container.querySelector('.ea-table-toolbar') as HTMLElement).queryByRole('button', { name: 'Enable all' })).toBeNull();

    fireEvent.click(screen.getByRole('tab', { name: 'Groups & accounts' }));
    await screen.findByRole('button', { name: /OpenAI Default/u });
    const accountsBar = screen.getByRole('group', { name: '0 selected' });
    expect(within(accountsBar).getByRole('button', { name: 'Enable all' })).toBeTruthy();
    expect(within(accountsBar).getByRole('button', { name: 'Disable all' })).toBeTruthy();
    expect(within(container.querySelector('.ea-accounts-toolbar') as HTMLElement).queryByRole('button', { name: 'Enable all' })).toBeNull();
    expect(screen.queryByRole('tab', { name: 'Model system' })).toBeNull();
  });

  it('filters default accounts and suppliers by status and runs enable-all and selected batch actions', async () => {
    const inactiveSupplier: EnterpriseAdminUpstreamSupplier = {
      ...supplier,
      id: 'sup-inactive',
      supplierCode: 'anthropic-official',
      supplierName: 'Anthropic Official',
      displayName: 'Anthropic',
      defaultVendorCode: 'anthropic',
      supportedVendorCodes: ['anthropic'],
      status: 'inactive',
    };
    const activeDefault: EnterpriseAdminUpstreamAccount = {
      ...account,
      id: 'acc-active-default',
      accountCode: 'openai-default',
      accountName: 'OpenAI Default',
      status: 'active',
      groupIds: [],
      memberships: [],
    };
    const inactiveDefault: EnterpriseAdminUpstreamAccount = {
      ...account,
      id: 'acc-inactive-default',
      accountCode: 'anthropic-default',
      accountName: 'Anthropic Default',
      supplierId: inactiveSupplier.id,
      supplierCode: inactiveSupplier.supplierCode,
      status: 'inactive',
      groupIds: [],
      memberships: [],
    };
    const updateAccount = vi.fn(async () => activeDefault);
    const updateSupplier = vi.fn(async () => supplier);
    const groupsService = createGroupsService({
      listSuppliers: vi.fn(async () => ({
        items: [supplier, inactiveSupplier],
        total: 2,
        page: 1,
        pageSize: 200,
      })),
      listAccounts: vi.fn(async () => ({
        items: [activeDefault, inactiveDefault],
        total: 2,
        page: 1,
        pageSize: 200,
      })),
      listAccountGroups: vi.fn(async () => ({ items: [], total: 0, page: 1, pageSize: 200 })),
      updateAccount,
      updateSupplier,
    });
    render(<AdminModelsPage service={createModelsService()} groupsService={groupsService} locale="en-US" />);
    await screen.findByText('openai-default');

    const filters = screen.getByRole('group', { name: 'Filter default vendor accounts' });
    const statusSelect = within(filters).getByLabelText('Status') as HTMLSelectElement;
    expect(Array.from(statusSelect.options).map((option) => option.textContent)).toEqual([
      'All statuses', 'Enabled', 'Disabled',
    ]);
    fireEvent.change(statusSelect, { target: { value: 'inactive' } });
    expect(screen.getByText('anthropic-default')).toBeTruthy();
    expect(screen.queryByText('openai-default')).toBeNull();
    fireEvent.change(statusSelect, { target: { value: 'active' } });
    expect(screen.getByText('openai-default')).toBeTruthy();
    expect(screen.queryByText('anthropic-default')).toBeNull();
    fireEvent.change(statusSelect, { target: { value: 'all' } });

    const table = screen.getByRole('table');
    fireEvent.click(within(table).getByRole('checkbox', { name: 'Select OpenAI Default' }));
    fireEvent.click(screen.getByRole('button', { name: 'Disable selected' }));
    await waitFor(() => expect(updateAccount).toHaveBeenCalledWith(
      'acc-active-default',
      '3',
      { status: 'inactive' },
    ));

    await waitFor(() => expect((groupsService.listAccounts as ReturnType<typeof vi.fn>).mock.calls.length).toBeGreaterThanOrEqual(2));
    await waitFor(() => expect((screen.getByRole('button', { name: 'Enable all' }) as HTMLButtonElement).disabled).toBe(false));
    fireEvent.click(screen.getByRole('button', { name: 'Enable all' }));
    await waitFor(() => expect(updateAccount).toHaveBeenCalledWith(
      'acc-inactive-default',
      '3',
      { status: 'active' },
    ));

    fireEvent.click(screen.getByRole('tab', { name: 'Upstream suppliers' }));
    await screen.findByText('openai-official');
    const supplierStatusGroup = screen.getByRole('group', { name: 'Status' });
    fireEvent.click(within(supplierStatusGroup).getByRole('radio', { name: 'Inactive' }));
    expect(await screen.findByText('anthropic-official')).toBeTruthy();
    expect(screen.queryByText('openai-official')).toBeNull();
    fireEvent.click(within(supplierStatusGroup).getByRole('radio', { name: 'All' }));
    await screen.findByText('openai-official');
    fireEvent.click(screen.getByRole('checkbox', { name: 'Select Anthropic' }));
    fireEvent.click(screen.getByRole('button', { name: 'Enable selected' }));
    await waitFor(() => expect(updateSupplier).toHaveBeenCalledWith(
      'sup-inactive',
      '7',
      { status: 'active' },
    ));
  });

  it('keeps group status filters and bulk actions in icon-triggered popovers', async () => {
    const inactiveGroup: EnterpriseAdminUpstreamAccountGroup = {
      ...group,
      id: 'grp-2',
      groupCode: 'flagship-inactive',
      groupName: 'Flagship Inactive',
      status: 'inactive',
      isDefault: false,
      version: '21',
    };
    const updateAccountGroup = vi.fn(async () => group);
    const deleteAccountGroup = vi.fn(async () => undefined);
    const groupsService = createGroupsService({
      listAccountGroups: vi.fn(async () => ({
        items: [group, inactiveGroup],
        total: 2,
        page: 1,
        pageSize: 100,
      })),
      updateAccountGroup,
      deleteAccountGroup,
    });
    render(<AdminModelsPage service={createModelsService()} groupsService={groupsService} locale="en-US" />);
    await screen.findByRole('tab', { name: 'Groups & accounts' });
    fireEvent.click(screen.getByRole('tab', { name: 'Groups & accounts' }));
    expect(await screen.findByRole('button', { name: /^Flagship Inactive/u })).toBeTruthy();

    // Title and icon actions share one row; search swaps the row for input + cancel.
    const sidebar = document.querySelector('.ea-accounts-sidebar') as HTMLElement;
    expect(within(sidebar).getByText('Account groups')).toBeTruthy();
    expect(within(sidebar).queryByRole('searchbox')).toBeNull();
    const searchTrigger = within(sidebar).getByRole('button', { name: 'Search account groups' });
    fireEvent.click(searchTrigger);
    const groupSearch = within(sidebar).getByRole('searchbox', { name: 'Search account groups' }) as HTMLInputElement;
    expect(document.activeElement).toBe(groupSearch);
    expect(within(sidebar).queryByRole('button', { name: 'Filter groups' })).toBeNull();
    fireEvent.change(groupSearch, { target: { value: 'inactive' } });
    expect(screen.queryByRole('button', { name: /^Flagship Chat/u })).toBeNull();
    expect(screen.getByRole('button', { name: /^Flagship Inactive/u })).toBeTruthy();
    fireEvent.click(within(sidebar).getByRole('button', { name: 'Cancel' }));
    expect(within(sidebar).queryByRole('searchbox')).toBeNull();
    expect(within(sidebar).getByText('Account groups')).toBeTruthy();
    expect(document.activeElement).toBe(within(sidebar).getByRole('button', { name: 'Search account groups' }));
    expect(screen.getByRole('button', { name: /^Flagship Chat/u })).toBeTruthy();
    expect(screen.getByRole('button', { name: /^Flagship Inactive/u })).toBeTruthy();

    // Status radios live in the filter popover, not stacked in the sidebar.
    expect(within(sidebar).queryByRole('radio')).toBeNull();
    const filterTrigger = screen.getByRole('button', { name: 'Filter groups' });
    expect(filterTrigger.getAttribute('aria-expanded')).toBe('false');
    fireEvent.click(filterTrigger);
    expect(filterTrigger.getAttribute('aria-expanded')).toBe('true');
    const filterDialog = screen.getByRole('dialog', { name: 'Filter groups' });
    expect(filterDialog.parentElement).toBe(document.body);
    fireEvent.click(within(filterDialog).getByRole('radio', { name: 'Inactive' }));
    expect(screen.queryByRole('button', { name: /^Flagship Chat/u })).toBeNull();
    expect(screen.getByRole('button', { name: /^Flagship Inactive/u })).toBeTruthy();
    expect(filterTrigger.className).toContain('has-active');
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('dialog', { name: 'Filter groups' })).toBeNull();
    expect(document.activeElement).toBe(filterTrigger);

    fireEvent.click(filterTrigger);
    fireEvent.click(within(screen.getByRole('dialog', { name: 'Filter groups' })).getByRole('button', { name: 'Reset filters' }));
    expect(screen.getByRole('button', { name: /^Flagship Chat/u })).toBeTruthy();
    expect(filterTrigger.className).not.toContain('has-active');

    // Opening the bulk popover closes the filter popover.
    const bulkTrigger = screen.getByRole('button', { name: 'Group bulk actions' });
    fireEvent.click(bulkTrigger);
    expect(screen.queryByRole('dialog', { name: 'Filter groups' })).toBeNull();
    const bulkDialog = screen.getByRole('dialog', { name: 'Group bulk actions' });
    expect(bulkDialog.parentElement).toBe(document.body);
    const selectAll = within(bulkDialog).getByRole('checkbox', { name: 'Account groups Select all rows on this page' }) as HTMLInputElement;
    expect(selectAll.checked).toBe(false);
    fireEvent.click(selectAll);
    expect(selectAll.checked).toBe(true);
    expect(within(bulkDialog).getByText('2 selected')).toBeTruthy();
    expect(bulkTrigger.className).toContain('has-active');
    fireEvent.click(within(bulkDialog).getByRole('button', { name: 'Disable all' }));
    await waitFor(() => expect(updateAccountGroup).toHaveBeenCalledWith(
      'grp-1',
      '11',
      { status: 'inactive' },
    ));
    expect(screen.queryByRole('dialog', { name: 'Group bulk actions' })).toBeNull();

    fireEvent.click(bulkTrigger);
    const reopenedBulkDialog = screen.getByRole('dialog', { name: 'Group bulk actions' });
    fireEvent.click(within(reopenedBulkDialog).getByRole('checkbox', { name: 'Account groups Select all rows on this page' }));
    fireEvent.click(within(reopenedBulkDialog).getByRole('button', { name: 'Delete selected' }));
    expect(screen.queryByRole('dialog', { name: 'Group bulk actions' })).toBeNull();
    const confirmDialog = screen.getByRole('alertdialog');
    fireEvent.click(within(confirmDialog).getByRole('button', { name: 'Delete selected' }));
    await waitFor(() => expect(deleteAccountGroup).toHaveBeenCalledWith('grp-1', '11'));
    await waitFor(() => expect(deleteAccountGroup).toHaveBeenCalledWith('grp-2', '21'));
  });
});

describe('client download strategy tab', () => {
  it('loads the default organization pool strategy, switches to per-upstream and previews the model selector', async () => {
    const previewSupplier: EnterpriseAdminUpstreamSupplier = {
      ...supplier,
      modelWhitelist: [{ vendorCode: 'openai', models: ['gpt-4o', 'gpt-4o-mini'] }],
    };
    const updateModelProviderSettings = vi.fn(async (
      strategy: 'organization_pool' | 'per_upstream',
      groupNames: readonly EnterpriseAdminModelProviderGroupName[] = [],
    ) => ({
      downloadStrategy: strategy,
      groups: groupNames,
    }));
    const groupsService = createGroupsService({
      listSuppliers: vi.fn(async () => ({ items: [previewSupplier], total: 1, page: 1, pageSize: 200 })),
      updateModelProviderSettings,
    });
    render(
      <AdminModelsPage
        service={createModelsService()}
        groupsService={groupsService}
        locale="en-US"
        organizationId="42"
      />,
    );
    fireEvent.click(screen.getByRole('tab', { name: 'Client download strategy' }));
    await screen.findByText('Client model download strategy');
    expect(screen.getByText(/Provider ID: 42/u)).toBeTruthy();
    expect(screen.getByText('Organization model pool')).toBeTruthy();
    expect(screen.getAllByText('gpt-4o').length).toBeGreaterThan(0);

    fireEvent.click(screen.getByRole('radio', { name: /Load each upstream as its own provider/u }));
    await screen.findByText('OpenAI');
    expect(screen.getByText(/Each enabled upstream appears as a separate provider/u)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(updateModelProviderSettings).toHaveBeenCalledWith('per_upstream', []));
  });

  it('customizes and localizes client model group names and reflects them in the preview', async () => {
    const previewSupplier: EnterpriseAdminUpstreamSupplier = {
      ...supplier,
      modelWhitelist: [{ vendorCode: 'openai', models: ['gpt-4o'] }],
    };
    const updateModelProviderSettings = vi.fn(async (
      strategy: 'organization_pool' | 'per_upstream',
      groupNames: readonly EnterpriseAdminModelProviderGroupName[] = [],
    ) => ({
      downloadStrategy: strategy,
      groups: groupNames,
    }));
    const groupsService = createGroupsService({
      listSuppliers: vi.fn(async () => ({ items: [previewSupplier], total: 1, page: 1, pageSize: 200 })),
      updateModelProviderSettings,
    });
    render(
      <AdminModelsPage
        service={createModelsService()}
        groupsService={groupsService}
        locale="en-US"
        organizationId="42"
      />,
    );
    fireEvent.click(screen.getByRole('tab', { name: 'Client download strategy' }));
    await screen.findByText('Client model download strategy');
    const defaultName = screen.getByRole('textbox', { name: 'Display name for Organization model pool' }) as HTMLInputElement;
    expect(defaultName.value).toBe('Organization model pool');
    fireEvent.change(defaultName, { target: { value: 'Enterprise models' } });
    fireEvent.change(screen.getByRole('textbox', { name: 'en-US display name for Organization model pool' }), {
      target: { value: 'Enterprise models' },
    });
    fireEvent.change(screen.getByRole('textbox', { name: 'zh-CN display name for Organization model pool' }), {
      target: { value: '企业模型池' },
    });
    expect(screen.getByText('Enterprise models')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(updateModelProviderSettings).toHaveBeenCalledWith('organization_pool', [{
      providerKey: 'organization_pool',
      displayName: 'Enterprise models',
      displayNameI18n: { 'en-US': 'Enterprise models', 'zh-CN': '企业模型池' },
    }]));
  });

  it('renders the saved localized group name for the active console locale', async () => {
    const previewSupplier: EnterpriseAdminUpstreamSupplier = {
      ...supplier,
      modelWhitelist: [{ vendorCode: 'openai', models: ['gpt-4o'] }],
    };
    const groupsService = createGroupsService({
      listSuppliers: vi.fn(async () => ({ items: [previewSupplier], total: 1, page: 1, pageSize: 200 })),
      getModelProviderSettings: vi.fn(async () => ({
        downloadStrategy: 'organization_pool' as const,
        groups: [{
          providerKey: 'organization_pool',
          displayName: 'Enterprise model pool',
          displayNameI18n: { 'en-US': 'Enterprise model pool', 'zh-CN': '企业模型池' },
        }],
      })),
    });
    render(
      <AdminModelsPage
        service={createModelsService()}
        groupsService={groupsService}
        locale="zh-CN"
        organizationId="42"
      />,
    );
    fireEvent.click(screen.getByRole('tab', { name: /客户端下载策略|Client download strategy/u }));
    await screen.findByText(/企业模型池|Enterprise model pool/u);
    expect(screen.getAllByText('企业模型池').length).toBeGreaterThan(0);
  });

  it('blocks saving when a model group display name is empty', async () => {
    const previewSupplier: EnterpriseAdminUpstreamSupplier = {
      ...supplier,
      modelWhitelist: [{ vendorCode: 'openai', models: ['gpt-4o'] }],
    };
    const updateModelProviderSettings = vi.fn(async (
      strategy: 'organization_pool' | 'per_upstream',
      groupNames: readonly EnterpriseAdminModelProviderGroupName[] = [],
    ) => ({ downloadStrategy: strategy, groups: groupNames }));
    const groupsService = createGroupsService({
      listSuppliers: vi.fn(async () => ({ items: [previewSupplier], total: 1, page: 1, pageSize: 200 })),
      updateModelProviderSettings,
    });
    render(
      <AdminModelsPage
        service={createModelsService()}
        groupsService={groupsService}
        locale="en-US"
        organizationId="42"
      />,
    );
    fireEvent.click(screen.getByRole('tab', { name: 'Client download strategy' }));
    await screen.findByText('Client model download strategy');
    fireEvent.change(screen.getByRole('textbox', { name: 'Display name for Organization model pool' }), {
      target: { value: '   ' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByRole('alert')).toBeTruthy();
    expect(updateModelProviderSettings).not.toHaveBeenCalled();
  });

  it('mirrors the server fallback: group declarations, vendor catalog and deny-list filtering', async () => {
    const fallbackGroup: EnterpriseAdminUpstreamAccountGroup = {
      ...group,
      supportedModels: [{ vendorCode: 'openai', models: ['gpt-4o', 'gpt-4o-mini'] }],
    };
    const openaiSupplier: EnterpriseAdminUpstreamSupplier = {
      ...supplier,
      modelWhitelist: [],
      modelBlacklist: [{ vendorCode: 'openai', models: ['gpt-4o-mini'] }],
    };
    const anthropicSupplier: EnterpriseAdminUpstreamSupplier = {
      ...supplier,
      id: 'sup-2',
      supplierCode: 'anthropic-official',
      supplierName: 'Anthropic Official',
      displayName: 'Anthropic',
      defaultVendorCode: 'anthropic',
      supportedVendorCodes: ['anthropic'],
      modelWhitelist: [],
      modelBlacklist: [],
      version: '9',
    };
    const anthropicAccount: EnterpriseAdminUpstreamAccount = {
      ...account,
      id: 'acc-2',
      accountCode: 'anthropic-main',
      accountName: 'Anthropic Main',
      supplierId: 'sup-2',
      supplierCode: 'anthropic-official',
      groupIds: [],
      memberships: [],
    };
    const groupsService = createGroupsService({
      listSuppliers: vi.fn(async () => ({
        items: [openaiSupplier, anthropicSupplier],
        total: 2,
        page: 1,
        pageSize: 200,
      })),
      listAccounts: vi.fn(async () => ({
        items: [account, anthropicAccount],
        total: 2,
        page: 1,
        pageSize: 200,
      })),
      listAccountGroups: vi.fn(async () => ({ items: [fallbackGroup], total: 1, page: 1, pageSize: 200 })),
    });
    const catalogModel: EnterpriseAdminModel = {
      ...model,
      id: '12',
      vendorId: '2',
      vendorCode: 'anthropic',
      model: 'claude-3-5-sonnet',
      name: 'claude-3-5-sonnet',
      displayName: 'Claude 3.5 Sonnet',
    };
    const modelsService = {
      ...createModelsService(),
      listModels: vi.fn(async () => ({ items: [model, catalogModel], total: 2, page: 1, pageSize: 200 })),
    } as EnterpriseAdminModelsService;
    render(
      <AdminModelsPage
        service={modelsService}
        groupsService={groupsService}
        locale="en-US"
        organizationId="42"
      />,
    );
    fireEvent.click(screen.getByRole('tab', { name: 'Client download strategy' }));
    await screen.findByText('Client model download strategy');
    fireEvent.click(screen.getByRole('radio', { name: /Load each upstream as its own provider/u }));
    await screen.findByText('OpenAI');
    // OpenAI has no allow-list, so the active account's enabled group declaration wins;
    // the supplier deny-list removes the denied model.
    expect(screen.getAllByText('gpt-4o').length).toBeGreaterThan(0);
    expect(screen.queryByText('gpt-4o-mini')).toBeNull();
    // Anthropic has no valid account group, so no models are listed for it.
    expect(screen.queryByText('Anthropic')).toBeNull();
    expect(screen.queryByText('Claude 3.5 Sonnet')).toBeNull();
  });

  it('renders every preview model without truncating the selector list', async () => {
    const models = Array.from({ length: 9 }, (_, index) => `model-${index + 1}`);
    const previewSupplier: EnterpriseAdminUpstreamSupplier = {
      ...supplier,
      modelWhitelist: [{ vendorCode: 'openai', models }],
    };
    const unrestrictedGroup: EnterpriseAdminUpstreamAccountGroup = {
      ...group,
      supportedModels: [],
      modelWhitelist: [],
    };
    const groupsService = createGroupsService({
      listSuppliers: vi.fn(async () => ({ items: [previewSupplier], total: 1, page: 1, pageSize: 200 })),
      listAccountGroups: vi.fn(async () => ({ items: [unrestrictedGroup], total: 1, page: 1, pageSize: 200 })),
    });
    render(
      <AdminModelsPage
        service={createModelsService()}
        groupsService={groupsService}
        locale="en-US"
        organizationId="42"
      />,
    );
    fireEvent.click(screen.getByRole('tab', { name: 'Client download strategy' }));
    await screen.findByText('Client model download strategy');
    for (const model of models) {
      expect(screen.getAllByText(model).length).toBeGreaterThan(0);
    }
    expect(screen.queryByText(/^\+\d+$/u)).toBeNull();
  });

  it('hides preview models when the group accounts have no passed account test', async () => {
    const previewSupplier: EnterpriseAdminUpstreamSupplier = {
      ...supplier,
      modelWhitelist: [{ vendorCode: 'openai', models: ['gpt-4o'] }],
    };
    const untestedAccount: EnterpriseAdminUpstreamAccount = {
      ...account,
      testPassed: false,
      lastTestedAt: null,
      healthStatus: 0,
    };
    const failedAccount: EnterpriseAdminUpstreamAccount = {
      ...account,
      id: 'acc-2',
      accountCode: 'openai-second',
      accountName: 'OpenAI Second',
      testPassed: false,
      lastTestedAt: '2026-12-30T00:00:00.000Z',
      healthStatus: 2,
    };
    const unrestrictedGroup: EnterpriseAdminUpstreamAccountGroup = {
      ...group,
      supportedModels: [],
      modelWhitelist: [],
    };
    const groupsService = createGroupsService({
      listSuppliers: vi.fn(async () => ({ items: [previewSupplier], total: 1, page: 1, pageSize: 200 })),
      listAccounts: vi.fn(async () => ({ items: [untestedAccount, failedAccount], total: 2, page: 1, pageSize: 200 })),
      listAccountGroups: vi.fn(async () => ({ items: [unrestrictedGroup], total: 1, page: 1, pageSize: 200 })),
    });
    render(
      <AdminModelsPage
        service={createModelsService()}
        groupsService={groupsService}
        locale="en-US"
        organizationId="42"
      />,
    );
    fireEvent.click(screen.getByRole('tab', { name: 'Client download strategy' }));
    await screen.findByText('Client model download strategy');
    expect(screen.getByText('No enabled upstream models to preview')).toBeTruthy();
    expect(screen.queryByText('gpt-4o')).toBeNull();
  });

  it('hides preview models when the group account has no configured API key credential', async () => {
    const previewSupplier: EnterpriseAdminUpstreamSupplier = {
      ...supplier,
      modelWhitelist: [{ vendorCode: 'openai', models: ['gpt-4o'] }],
    };
    const credentiallessAccount: EnterpriseAdminUpstreamAccount = {
      ...account,
      hasActiveCredential: false,
    };
    const unrestrictedGroup: EnterpriseAdminUpstreamAccountGroup = {
      ...group,
      supportedModels: [],
      modelWhitelist: [],
    };
    const groupsService = createGroupsService({
      listSuppliers: vi.fn(async () => ({ items: [previewSupplier], total: 1, page: 1, pageSize: 200 })),
      listAccounts: vi.fn(async () => ({ items: [credentiallessAccount], total: 1, page: 1, pageSize: 200 })),
      listAccountGroups: vi.fn(async () => ({ items: [unrestrictedGroup], total: 1, page: 1, pageSize: 200 })),
    });
    render(
      <AdminModelsPage
        service={createModelsService()}
        groupsService={groupsService}
        locale="en-US"
        organizationId="42"
      />,
    );
    fireEvent.click(screen.getByRole('tab', { name: 'Client download strategy' }));
    await screen.findByText('Client model download strategy');
    expect(screen.getByText('No enabled upstream models to preview')).toBeTruthy();
    expect(screen.queryByText('gpt-4o')).toBeNull();
  });
});
