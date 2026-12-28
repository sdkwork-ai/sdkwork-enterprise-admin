// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  EnterpriseAdminExpertsServiceError,
  type EnterpriseAdminExpertsPage,
  type EnterpriseAdminExpertsService,
  type EnterpriseExpert,
  type EnterpriseExpertCollection,
  type EnterpriseExpertDetail,
  type EnterpriseExpertDivision,
  type EnterpriseExpertDivisionCategory,
  type EnterpriseExpertPersona,
  type EnterpriseExpertShelf,
  type EnterpriseExpertTeam,
  type EnterprisePublicMarketCategory,
  type EnterprisePublicMarketExpert,
  type EnterprisePublicMarketShelf,
} from '../src/services/enterpriseAdminExpertsService.ts';
import { AdminExpertsPage, divisionDisplayName, expertPreviewChips, formatExpertUsage } from '../src/pages/AdminExpertsPage.tsx';
import { messagesFor } from '../src/i18n/manifest.ts';

const division: EnterpriseExpertDivision = {
  code: 'expert-design',
  name: '设计',
  nameEn: 'Design',
  sortOrder: 10,
  expertCount: 1,
};

const divisionCategory: EnterpriseExpertDivisionCategory = {
  code: 'design',
  categoryCode: 'expert-design',
  name: '设计',
  nameEn: 'Design',
  description: '',
  parentId: null,
  sortOrder: 10,
  iconRef: null,
  tags: [],
  attributes: {},
  status: 'active',
  source: 'platform',
  expertCount: 1,
  version: null,
};

const team: EnterpriseExpertTeam = {
  teamId: 'team-product',
  divisionCode: 'design',
  avatarUri: null,
  name: 'Product review team',
  description: 'Reviews product plans.',
  tags: ['product'],
  goal: 'Reach a verdict.',
  constraints: 'Only review.',
  deliveryRequirements: 'One verdict.',
  examples: ['Review this plan.'],
  coordinatorMode: 'template',
  coordinatorTemplateId: 'product',
  coordinatorPrompt: '',
  allowedRoleCodes: ['org_admin'],
  locale: 'en-US',
  members: [
    {
      expertSlug: 'design-ui',
      expertAgentId: 'agent.expert.design-ui',
      duty: 'Experience',
      instructions: 'Check the flow.',
    },
  ],
};

const expert: EnterpriseExpert = {
  slug: 'design-ui',
  agentId: 'agent.expert.design-ui',
  name: '界面设计师',
  nameEn: 'Interface designer',
  description: '设计界面与视觉系统。',
  descriptionEn: 'Designs interfaces and visual systems.',
  emoji: '🎨',
  divisionCode: 'design',
  tags: ['interface', 'visual'],
  usageCount: 12345,
  badgeCode: 'leader',
  sortOrder: 3,
  publishedAt: '2026-11-19T16:00:00Z',
};

const persona: EnterpriseExpertPersona = {
  expertSlug: 'design-ui',
  agentId: 'agent.expert.design-ui',
  locale: 'en-US',
  persona: '# Interface designer',
  contentSha256: 'a'.repeat(64),
};

const detail: EnterpriseExpertDetail = {
  ...expert,
  persona: '# Interface designer persona',
  personaLocale: 'en-US',
  personaLocales: ['zh-CN', 'en-US'],
  contentSha256: 'a'.repeat(64),
};

const collection: EnterpriseExpertCollection = {
  collectionCode: 'market-featured',
  name: 'Featured experts',
  nameEn: 'Featured experts',
  description: 'Editorial picks for the market.',
  descriptionEn: 'Editorial picks for the market.',
  coverKey: 'market-featured',
  sortOrder: 5,
  experts: [
    {
      expertSlug: 'design-ui',
      expertAgentId: 'agent.expert.design-ui',
      label: 'Interface designer',
      labelEn: 'Interface designer',
    },
    {
      expertSlug: 'engineering-api',
      expertAgentId: 'agent.expert.engineering-api',
      label: 'API engineer',
      labelEn: 'API engineer',
    },
  ],
};

const emptyCollection: EnterpriseExpertCollection = {
  collectionCode: 'market-empty',
  name: 'Incoming experts',
  nameEn: 'Incoming experts',
  description: 'Reserved shelf.',
  descriptionEn: 'Reserved shelf.',
  coverKey: 'market-empty',
  sortOrder: 9,
  experts: [],
};

interface ServiceData {
  readonly experts?: readonly EnterpriseExpert[];
  readonly collections?: readonly EnterpriseExpertCollection[];
  readonly shelves?: readonly EnterpriseExpertShelf[];
}

function toPage(items: readonly EnterpriseExpert[]): EnterpriseAdminExpertsPage {
  return { items, total: items.length, page: 1, pageSize: 20 };
}

function createService(data: ServiceData = {}) {
  const expertRows: readonly EnterpriseExpert[] = data.experts ?? [expert];
  const collectionRows: readonly EnterpriseExpertCollection[] = data.collections ?? [collection, emptyCollection];
  const listExperts = vi.fn(async (): Promise<EnterpriseAdminExpertsPage> => toPage(expertRows));
  const retrieveExpertSummary = vi.fn(async () => ({ total: 57, featured: 9 }));
  const listDivisions = vi.fn(async (): Promise<readonly EnterpriseExpertDivision[]> => [division]);
  const listDivisionCategories = vi.fn(async (): Promise<readonly EnterpriseExpertDivisionCategory[]> => [divisionCategory]);
  const listCategoryTemplates = vi.fn(async () => ({
    catalogVersion: '2026.12.1',
    updatedAt: '2026-12-25T00:00:00Z',
    industries: [{ industryCode: 'general', name: '通用企业', nameEn: 'General Enterprise' as const, sortOrder: 10 }],
    templates: [{
      templateCode: 'experts-general',
      industryCode: 'general',
      industryName: '通用企业',
      industryNameEn: 'General Enterprise',
      name: '通用企业专家分类模板',
      nameEn: 'General Enterprise Expert Taxonomy',
      description: 'Expert taxonomy.',
      descriptionEn: 'Expert taxonomy.',
      version: '1.0.0',
      sortOrder: 10,
      quickStart: false,
      nodeCount: 1,
      maxDepth: 1,
      nodes: [{ code: 'expert-general-office', parentCode: null, name: '办公', nameEn: 'Office', description: null, descriptionEn: null, sortOrder: 10, iconRef: null, tags: [] as string[] }],
    }],
  }));
  const applyCategoryTemplate = vi.fn(async (templateCode: string, _locale: string) => ({
    templateCode,
    templateVersion: '1.0.0',
    industryCode: 'general',
    createdCount: 1,
    reusedCount: 0,
    totalCount: 1,
  }));
  const listDataTemplates = vi.fn(async () => ({
    catalogVersion: '2026.12.1',
    updatedAt: '2026-12-25T00:00:00Z',
    industries: [{ industryCode: 'general', name: '通用企业', nameEn: 'General Enterprise' as const, sortOrder: 10 }],
    templates: [{
      templateCode: 'experts-general',
      industryCode: 'general',
      industryName: '通用企业',
      industryNameEn: 'General Enterprise',
      name: '通用企业专家数据模板',
      nameEn: 'General Enterprise Expert Data',
      description: 'Expert starter data.',
      descriptionEn: 'Expert starter data.',
      version: '1.0.0',
      sortOrder: 10,
      quickStart: false,
      requiredCategoryCodes: ['expert-general-missing'],
      itemCount: 1,
      items: [{
        itemCode: 'expert-general-office-advisor',
        categoryCode: 'expert-general-missing',
        name: '办公顾问',
        nameEn: 'Office advisor',
        description: 'Office advisor.',
        descriptionEn: 'Office advisor.',
        tags: ['office'],
        sortOrder: 10,
      }],
    }],
  }));
  const applyDataTemplate = vi.fn(async (templateCode: string, _locale: string) => ({
    templateCode,
    templateVersion: '1.0.0',
    industryCode: 'general',
    createdCount: 1,
    reusedCount: 0,
    totalCount: 1,
  }));
  const createDivisionCategory = vi.fn(async (command: Parameters<EnterpriseAdminExpertsService['createDivisionCategory']>[0]): Promise<EnterpriseExpertDivisionCategory> => ({ ...divisionCategory, code: command.code, categoryCode: `expert-${command.code}`, name: command.name, source: 'tenant' }));
  const updateDivisionCategory = vi.fn(async (_code: string, command: Parameters<EnterpriseAdminExpertsService['updateDivisionCategory']>[1]): Promise<EnterpriseExpertDivisionCategory> => ({ ...divisionCategory, name: command.name, status: command.status ?? 'active', source: 'tenant' }));
  const deleteDivisionCategory = vi.fn(async (_code: string): Promise<void> => undefined);
  const moveDivisionCategory = vi.fn(async (_code: string, _direction: Parameters<EnterpriseAdminExpertsService['moveDivisionCategory']>[1]): Promise<void> => undefined);
  const listTeams = vi.fn(async (): Promise<readonly EnterpriseExpertTeam[]> => [team]);
  const listPersonas = vi.fn(async (): Promise<readonly EnterpriseExpertPersona[]> => [persona]);
  const listCollections = vi.fn(async (): Promise<readonly EnterpriseExpertCollection[]> => collectionRows);
  const retrieveExpert = vi.fn(async (): Promise<EnterpriseExpertDetail> => detail);
  const retrieveTeam = vi.fn(async (): Promise<EnterpriseExpertTeam> => team);
  const createTeam = vi.fn(async (_command: Parameters<EnterpriseAdminExpertsService['createTeam']>[0], _locale: Parameters<EnterpriseAdminExpertsService['createTeam']>[1]): Promise<EnterpriseExpertTeam> => team);
  const updateTeam = vi.fn(async (_teamId: string, _command: Parameters<EnterpriseAdminExpertsService['updateTeam']>[1], _locale: Parameters<EnterpriseAdminExpertsService['updateTeam']>[2]): Promise<EnterpriseExpertTeam> => team);
  const deleteTeam = vi.fn(async (_teamId: string): Promise<void> => undefined);
  const updateTeamRoles = vi.fn(async (): Promise<EnterpriseExpertTeam> => team);
  const shelfRows: readonly EnterpriseExpertShelf[] = data.shelves ?? [{
    shelfCode: 'collection-main',
    scope: 'expert',
    kind: 'collection',
    title: 'Featured main',
    description: '',
    artworkUrl: null,
    sortOrder: 1,
    visibility: 'organization',
    allowedRoleCodes: [],
    version: '1',
    items: [{ itemKey: 'agent.expert.design-ui', sortOrder: 0, installWithCollection: true, displayName: null, displayDescription: null }],
  }];
  const listFeaturedShelves = vi.fn(async (): Promise<readonly EnterpriseExpertShelf[]> => shelfRows);
  const upsertFeaturedShelf = vi.fn(async (_command: Parameters<EnterpriseAdminExpertsService['upsertFeaturedShelf']>[0]): Promise<EnterpriseExpertShelf> => ({
    shelfCode: 'collection-main',
    scope: 'expert',
    kind: 'collection',
    title: 'Featured main',
    description: '',
    artworkUrl: null,
    sortOrder: 1,
    visibility: 'organization',
    allowedRoleCodes: [],
    version: '2',
    items: [],
  }));
  const deleteFeaturedShelf = vi.fn(async (_shelfCode: string): Promise<void> => undefined);
  const publicExpert: EnterprisePublicMarketExpert = { ...expert, sourceScope: 'tenant' };
  const publicCategory: EnterprisePublicMarketCategory = {
    id: '9001', categoryCode: 'expert-design', name: 'Design', description: '', parentId: null,
    sortOrder: 10, status: 'active', version: '3', sourceScope: 'tenant',
  };
  const publicShelf: EnterprisePublicMarketShelf = { ...shelfRows[0]!, sourceScope: 'tenant' };
  const listPublicMarketExperts = vi.fn(async (query: Parameters<EnterpriseAdminExpertsService['listPublicMarketExperts']>[0]) => ({ items: [publicExpert], total: 1, page: query.page, pageSize: query.pageSize }));
  const importPublicMarketExpert = vi.fn(async (_slug: string): Promise<EnterpriseExpert> => expert);
  const listPublicMarketCategories = vi.fn(async (query: Parameters<EnterpriseAdminExpertsService['listPublicMarketCategories']>[0]) => ({ items: [publicCategory], total: 1, page: query.page, pageSize: query.pageSize }));
  const importPublicMarketCategory = vi.fn(async (_categoryCode: string) => publicCategory);
  const listPublicMarketFeaturedShelves = vi.fn(async (query: Parameters<EnterpriseAdminExpertsService['listPublicMarketFeaturedShelves']>[0]) => ({ items: [publicShelf], total: 1, page: query.page, pageSize: query.pageSize }));
  const importPublicMarketFeaturedShelf = vi.fn(async (_shelfCode: string): Promise<EnterpriseExpertShelf> => shelfRows[0]!);
  let publishedExpertSlugs: string[] = [];
  const listPublicMarketExpertPublications = vi.fn(async () => publishedExpertSlugs.map((slug) => ({
    sourceSlug: slug,
    sourceAgentId: `agent.expert.${slug}`,
    publicSlug: `${slug}-public-77`,
    publicAgentId: `agent.expert.${slug}-public-77`,
  })));
  const publishPublicMarketExpert = vi.fn(async (slug: string): Promise<void> => {
    if (!publishedExpertSlugs.includes(slug)) publishedExpertSlugs = [...publishedExpertSlugs, slug];
  });
  const unpublishPublicMarketExpert = vi.fn(async (slug: string): Promise<void> => {
    publishedExpertSlugs = publishedExpertSlugs.filter((entry) => entry !== slug);
  });
  const createExpert = vi.fn(async (command: Parameters<EnterpriseAdminExpertsService['createExpert']>[0]) => ({
    agentId: 'agent.expert.growth-expert-1',
    slug: 'growth-expert-1',
    name: command.name,
    kind: command.kind,
    divisionCode: 'design',
    version: '2',
  }));
  const updateExpertAvatar = vi.fn(async (_agentId: string, _uri: string): Promise<void> => undefined);
  const retrieveExpertEditor = vi.fn(async (): Promise<never> => { throw new Error('Editor unavailable in list tests'); });
  const updateExpertEditor = vi.fn(async (): Promise<never> => { throw new Error('Editor unavailable in list tests'); });
  const publishExpertEditor = vi.fn(async (): Promise<never> => { throw new Error('Editor unavailable in list tests'); });
  const previewExpert = vi.fn(async (): Promise<never> => { throw new Error('Editor unavailable in list tests'); });
  const listMediaTools = vi.fn(async () => []);
  const retrieveExpertRoleVisibility = vi.fn(async (_agentId: string): Promise<readonly string[]> => ['org_admin']);
  const updateExpertRoleVisibility = vi.fn(async (_agentId: string, _codes: readonly string[]): Promise<void> => undefined);
  const retrieveVisibilityPolicy = vi.fn(async () => ({
    roleRestrictionEnabled: false,
    version: '1',
    updatedAt: '2026-12-01T09:00:00.000Z',
    updatedBy: 'admin-1',
  }));
  const updateVisibilityPolicy = vi.fn(async () => ({
    roleRestrictionEnabled: true,
    version: '2',
    updatedAt: '2026-12-02T09:00:00.000Z',
    updatedBy: 'admin-1',
  }));
  const uploadExpertPackage = vi.fn(async (_agentId: string, file: File) => ({
    kind: 'archive' as const,
    format: 'zip' as const,
    driveUri: 'drive://spaces/space-1/nodes/node-1',
    fileName: file.name,
    sizeBytes: String(file.size),
    checksum: 'a'.repeat(64),
    version: '1.0.0',
    installMode: 'extract' as const,
  }));
  const attachExpertPackage = vi.fn(async (_agentId: string, _pkg: unknown): Promise<void> => undefined);
  const retrieveExpertUsage = vi.fn(async () => ({
    totalTurns: 42,
    totalSessions: 7,
    rows: [{ agentId: 'agent.expert.design-ui', turns: 42, sessions: 7 }],
  }));
  const retrieveExpertDepartmentUsage = vi.fn(async () => [
    { departmentKey: 'dept-1', turns: 30, sessions: 5 },
    { departmentKey: 'unattributed', turns: 12, sessions: 2 },
  ]);
  const exportExpertUsage = vi.fn(async () => ({
    csv: 'turn_id,agent_id\nturn-1,agent.expert.design-ui\n',
    rowCount: 42,
    truncated: false,
  }));
  const service: EnterpriseAdminExpertsService = {
    listExperts,
    retrieveExpertSummary,
    retrieveExpert,
    listDivisions,
    listDivisionCategories,
    listCategoryTemplates,
    applyCategoryTemplate,
    listDataTemplates,
    applyDataTemplate,
    createDivisionCategory,
    updateDivisionCategory,
    deleteDivisionCategory,
    moveDivisionCategory,
    listTeams,
    retrieveTeam,
    createTeam,
    updateTeam,
    deleteTeam,
    updateTeamRoles,
    listPersonas,
    listCollections,
    listFeaturedShelves,
    upsertFeaturedShelf,
    deleteFeaturedShelf,
    listPublicMarketExperts,
    importPublicMarketExpert,
    listPublicMarketCategories,
    importPublicMarketCategory,
    listPublicMarketFeaturedShelves,
    importPublicMarketFeaturedShelf,
    listPublicMarketExpertPublications,
    publishPublicMarketExpert,
    unpublishPublicMarketExpert,
    createExpert,
    updateExpertAvatar,
    retrieveExpertEditor,
    updateExpertEditor,
    publishExpertEditor,
    previewExpert,
    listMediaTools,
    retrieveExpertRoleVisibility,
    updateExpertRoleVisibility,
    retrieveVisibilityPolicy,
    updateVisibilityPolicy,
    uploadExpertPackage,
    attachExpertPackage,
    retrieveExpertUsage,
    retrieveExpertDepartmentUsage,
    exportExpertUsage,
  };
  return { service, listExperts, retrieveExpertSummary, listDivisions, listDivisionCategories, createDivisionCategory, updateDivisionCategory, deleteDivisionCategory, moveDivisionCategory, listTeams, listCollections, retrieveExpert, createTeam, updateTeam, deleteTeam, updateTeamRoles, upsertFeaturedShelf, createExpert, updateExpertRoleVisibility, uploadExpertPackage, attachExpertPackage, retrieveExpertUsage, retrieveExpertDepartmentUsage, exportExpertUsage, listPublicMarketExperts, importPublicMarketExpert, listPublicMarketCategories, importPublicMarketCategory, listPublicMarketFeaturedShelves, importPublicMarketFeaturedShelf, listPublicMarketExpertPublications, publishPublicMarketExpert, unpublishPublicMarketExpert };
}

function deferred<T>() {
  const controls: { resolve?: (value: T) => void } = {};
  const promise = new Promise<T>((resolve) => {
    controls.resolve = resolve;
  });
  return {
    promise,
    resolve(value: T): void {
      if (controls.resolve === undefined) throw new Error('The deferred promise is not initialized.');
      controls.resolve(value);
    },
  };
}

afterEach(cleanup);

describe('expert catalog page', () => {
  it('renders an empty badge code as not provided instead of an empty status badge', async () => {
    const { service } = createService({ experts: [{ ...expert, badgeCode: '' }] });
    render(<AdminExpertsPage service={service} locale="en-US" />);

    const name = await screen.findByText('Interface designer');
    const row = name.closest('tr');
    expect(row).not.toBeNull();
    if (row !== null) {
      expect(row.querySelectorAll('.ea-status-badge')).toHaveLength(0);
      expect(within(row).getByText('Not provided')).toBeTruthy();
    }
  });

  it('renders live experts from the injected read-only service', async () => {
    const { service, listDivisions, listTeams } = createService();
    render(<AdminExpertsPage service={service} locale="en-US" />);

    expect(await screen.findByText('Interface designer')).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Expert management' })).toBeTruthy();
    expect(screen.getByText('design-ui · agent.expert.design-ui')).toBeTruthy();
    expect(screen.getAllByText('Design').length).toBeGreaterThan(0);
    expect(screen.getByText('Leader')).toBeTruthy();
    expect(screen.getByText('12,345')).toBeTruthy();
    expect(listDivisions).toHaveBeenCalled();
    expect(listTeams).toHaveBeenCalledWith('en-US', expect.anything());
  });

  it('renders expert summary metrics from the server aggregate and catalog reads', async () => {
    const secondExpert: EnterpriseExpert = {
      ...expert,
      slug: 'second-expert',
      agentId: 'agent.expert.second',
      name: 'Second expert',
      nameEn: 'Second expert',
      badgeCode: '',
    };
    const { service, listExperts, retrieveExpertSummary } = createService({ experts: [expert, secondExpert] });
    listExperts.mockResolvedValue({ items: [expert, secondExpert], total: 42, page: 1, pageSize: 20 });
    render(<AdminExpertsPage service={service} locale="en-US" />);
    expect(await screen.findByText('Interface designer')).toBeTruthy();

    const metrics = await screen.findByRole('region', { name: 'Expert management' });
    const cardText = (label: string): string =>
      within(metrics).getByText(label).closest('article')?.textContent ?? '';
    await waitFor(() => expect(cardText('Divisions')).toContain('1'));
    // The card shows the server aggregate, not the listed page's own total/rows.
    expect(cardText('Experts')).toContain('57');
    expect(cardText('Expert teams')).toContain('1');
    expect(cardText('Badged')).toContain('9');
    expect(within(metrics).getAllByText('Catalog total')).toHaveLength(2);
    expect(within(metrics).getAllByText('All filtered results')).toHaveLength(2);
    expect(retrieveExpertSummary).toHaveBeenCalledWith(expect.objectContaining({ signal: expect.any(AbortSignal) }));

    fireEvent.click(screen.getByRole('tab', { name: /Expert teams/u }));
    expect(await screen.findByText('Product review team')).toBeTruthy();
    expect(screen.queryByRole('region', { name: 'Expert management' })).toBeNull();
  });

  it('shows an honest unavailable summary instead of page-derived badge counts', async () => {
    const { service, retrieveExpertSummary } = createService();
    retrieveExpertSummary.mockRejectedValueOnce(new Error('summary unavailable'));
    render(<AdminExpertsPage service={service} locale="en-US" />);
    expect(await screen.findByText('Interface designer')).toBeTruthy();

    const metrics = await screen.findByRole('region', { name: 'Expert management' });
    await waitFor(() => expect(within(metrics).getAllByText('Summary failed to load').length).toBeGreaterThan(0));
    const cardText = (label: string): string =>
      within(metrics).getByText(label).closest('article')?.textContent ?? '';
    expect(cardText('Badged')).toContain('—');
  });

  it('renders one independent enlarged avatar per expert, with a name-initial fallback', async () => {
    const growthCoach: EnterpriseExpert = {
      ...expert,
      slug: 'growth-coach',
      agentId: 'agent.expert.growth-coach',
      name: 'Growth coach',
      nameEn: 'Growth coach',
      emoji: '📈',
    };
    const opsExpert: EnterpriseExpert = {
      ...expert,
      slug: 'ops-sre',
      agentId: 'agent.expert.ops-sre',
      name: 'Ops SRE',
      nameEn: 'Ops SRE',
      emoji: '   ',
    };
    const { service } = createService({ experts: [expert, growthCoach, opsExpert] });
    const { container } = render(<AdminExpertsPage service={service} locale="en-US" />);
    await screen.findByText('Growth coach');

    // Every expert carries its own avatar glyph (its served emoji, verbatim)
    // and its own tint, never one shared placeholder across rows.
    const avatars = [...container.querySelectorAll<HTMLElement>('.ea-experts-avatar')];
    expect(avatars).toHaveLength(3);
    expect(avatars.map((avatar) => avatar.getAttribute('data-expert-slug'))).toEqual([
      'design-ui',
      'growth-coach',
      'ops-sre',
    ]);
    expect(avatars.map((avatar) => avatar.textContent)).toEqual(['🎨', '📈', 'O']);
    expect(avatars[2]?.querySelector('.ea-experts-avatar-glyph.is-initials')).toBeTruthy();
    const hues = avatars.map((avatar) => avatar.getAttribute('style'));
    expect(new Set(hues).size).toBe(3);

    // The detail drawer enlarges the same expert's own avatar.
    fireEvent.click(screen.getAllByRole('button', { name: 'View details' })[0] as HTMLElement);
    const drawer = await screen.findByRole('dialog');
    const largeAvatar = drawer.querySelector('.ea-experts-avatar.is-large');
    expect(largeAvatar?.getAttribute('data-expert-slug')).toBe('design-ui');
    expect(largeAvatar?.textContent).toBe('🎨');
  });

  it('debounces keyword search into the server query', async () => {
    const { service, listExperts } = createService();
    render(<AdminExpertsPage service={service} locale="en-US" />);
    await screen.findByText('Interface designer');

    fireEvent.change(screen.getByLabelText('Search expert name, slug, description, or tag'), { target: { value: 'design' } });

    await waitFor(
      () => expect(listExperts).toHaveBeenLastCalledWith(expect.objectContaining({ keyword: 'design', page: 1 })),
      { timeout: 3000 },
    );
  });

  it('filters experts by the catalog division code', async () => {
    const { service, listExperts } = createService();
    render(<AdminExpertsPage service={service} locale="en-US" />);
    await screen.findByText('Interface designer');

    fireEvent.change(screen.getByLabelText('Category'), { target: { value: 'expert-design' } });

    await waitFor(
      () => expect(listExperts).toHaveBeenLastCalledWith(
        expect.objectContaining({ divisionCode: 'expert-design', page: 1 }),
      ),
      { timeout: 3000 },
    );
  });

  it('opens an accessible detail drawer with the SDK expert fields, persona, and team membership', async () => {
    const { service, retrieveExpert } = createService();
    render(<AdminExpertsPage service={service} locale="en-US" />);

    fireEvent.click(await screen.findByRole('button', { name: 'View details' }));
    const drawer = await screen.findByRole('dialog');
    expect(within(drawer).getByRole('heading', { name: 'Interface designer' })).toBeTruthy();
    expect(within(drawer).getByText('Designs interfaces and visual systems.')).toBeTruthy();
    expect(drawer.textContent).toContain('agent.expert.design-ui');
    expect(within(drawer).getByText('Leader')).toBeTruthy();
    expect(within(drawer).getByText('12,345')).toBeTruthy();
    await waitFor(() => expect(within(drawer).getByText('Product review team')).toBeTruthy());
    expect(within(drawer).getByText('Duty: Experience')).toBeTruthy();
    expect(retrieveExpert).toHaveBeenCalledWith('design-ui', 'en-US', expect.anything());
    expect(await within(drawer).findByText('# Interface designer persona')).toBeTruthy();
    expect(within(drawer).getByText('a'.repeat(64))).toBeTruthy();

    fireEvent.keyDown(document, { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('shows the persona loading state before the retrieve call answers', async () => {
    const { service, retrieveExpert } = createService();
    const pending = deferred<EnterpriseExpertDetail>();
    retrieveExpert.mockImplementationOnce(() => pending.promise);
    render(<AdminExpertsPage service={service} locale="en-US" />);

    fireEvent.click(await screen.findByRole('button', { name: 'View details' }));
    const drawer = await screen.findByRole('dialog');

    expect(within(drawer).getByRole('status').textContent).toContain('Loading the expert persona');
    expect(within(drawer).queryByText('# Interface designer persona')).toBeNull();
    // The list-derived fields stay visible while the persona is still loading.
    expect(within(drawer).getByText('Designs interfaces and visual systems.')).toBeTruthy();

    await act(async () => {
      pending.resolve(detail);
    });

    expect(within(drawer).getByText('# Interface designer persona')).toBeTruthy();
    expect(within(drawer).getByText('en-US')).toBeTruthy();
    expect(within(drawer).getByText('zh-CN, en-US')).toBeTruthy();
    expect(within(drawer).getByText('a'.repeat(64))).toBeTruthy();
    expect(within(drawer).queryByRole('status')).toBeNull();
  });

  it('renders the empty persona message instead of invented persona text', async () => {
    const { service, retrieveExpert } = createService();
    retrieveExpert.mockImplementationOnce(async () => ({ ...detail, persona: '' }));
    render(<AdminExpertsPage service={service} locale="en-US" />);

    fireEvent.click(await screen.findByRole('button', { name: 'View details' }));
    const drawer = await screen.findByRole('dialog');

    expect(
      await within(drawer).findByText('The Agents module serves no persona text for this expert and locale.'),
    ).toBeTruthy();
    expect(drawer.querySelector('pre')).toBeNull();
    expect(within(drawer).getByText('a'.repeat(64))).toBeTruthy();
  });

  it('keeps the drawer open with the typed persona error and recovers on retry', async () => {
    const { service, retrieveExpert } = createService();
    retrieveExpert.mockRejectedValueOnce(
      new EnterpriseAdminExpertsServiceError(
        'NOT_FOUND',
        'The expert does not exist or has been removed.',
        new Error('missing'),
      ),
    );
    render(<AdminExpertsPage service={service} locale="en-US" />);

    fireEvent.click(await screen.findByRole('button', { name: 'View details' }));
    const drawer = await screen.findByRole('dialog');

    expect(await within(drawer).findByText('The expert persona failed to load.')).toBeTruthy();
    expect(within(drawer).getByText('The expert does not exist or has been removed.')).toBeTruthy();
    expect(drawer.textContent).not.toContain('# Interface designer persona');
    // A failed persona read never replaces the real catalog fields with invented copy.
    expect(within(drawer).getByText('Designs interfaces and visual systems.')).toBeTruthy();

    fireEvent.click(within(drawer).getByRole('button', { name: 'Retry' }));

    await waitFor(() => expect(within(drawer).getByText('# Interface designer persona')).toBeTruthy());
    expect(retrieveExpert).toHaveBeenCalledTimes(2);
    expect(within(drawer).queryByText('The expert persona failed to load.')).toBeNull();
  });

  it('splits experts and expert teams into morphology sub-tabs, experts first', async () => {
    const { service } = createService();
    render(<AdminExpertsPage service={service} locale="en-US" />);

    expect(await screen.findByText('Interface designer')).toBeTruthy();
    // The documented top-level surfaces are present, with the expert list selected.
    expect(screen.getByRole('tab', { name: 'Client preview' })).toBeTruthy();
    expect(screen.getByRole('tab', { name: 'Expert list' }).getAttribute('aria-selected')).toBe('true');
    expect(screen.getByRole('tab', { name: 'Featured experts' })).toBeTruthy();
    expect(screen.getByRole('tab', { name: 'Categories' })).toBeTruthy();
    expect(screen.getByRole('tab', { name: 'Distribution policies' })).toBeTruthy();
    expect(screen.getByRole('tab', { name: 'Usage statistics' })).toBeTruthy();
    expect(screen.getByRole('tab', { name: /Experts \(1\)/u }).getAttribute('aria-selected')).toBe('true');
    expect(screen.queryByText('Product review team')).toBeNull();

    fireEvent.click(screen.getByRole('tab', { name: /Expert teams/u }));

    expect(await screen.findByText('Product review team')).toBeTruthy();
    expect(screen.queryByText('Interface designer')).toBeNull();
  });

  it('renders the client preview aligned with the markets expert catalog', async () => {
    const { service, listExperts, listCollections } = createService();
    const { container } = render(<AdminExpertsPage service={service} locale="en-US" />);
    await screen.findByText('Interface designer');

    fireEvent.click(screen.getByRole('tab', { name: 'Client preview' }));

    // Curated collection shelf: cover mark and title both spell the
    // collection name, and its curated experts link into the detail drawer.
    await screen.findAllByText('Featured experts');
    const shelf = container.querySelector('[data-experts-collections]') as HTMLElement;
    expect([...shelf.querySelectorAll('.ea-experts-preview-collection-cover-mark')].map((el) => el.textContent))
      .toContain('Featured experts');
    expect([...shelf.querySelectorAll('.ea-experts-preview-collection-title')].map((el) => el.textContent))
      .toContain('Featured experts');
    expect(shelf.querySelector('.ea-experts-preview-collection-card')?.getAttribute('data-cover')).toBe('market-featured');
    expect(listCollections).toHaveBeenCalledWith('en-US', expect.anything());
    const shelfLink = screen.getByRole('button', { name: 'Interface designer' });
    expect(shelfLink.getAttribute('disabled')).toBeNull();
    expect((screen.getByRole('button', { name: 'API engineer' }) as HTMLButtonElement).disabled).toBe(true);

    // View switch and sort labels mirror the markets catalog chrome.
    expect(screen.getByRole('tab', { name: 'Experts' }).getAttribute('aria-selected')).toBe('true');
    expect(screen.getByRole('tab', { name: 'Expert teams' }).getAttribute('aria-selected')).toBe('false');
    // No explicit sort configuration: the newest experts come first.
    expect(screen.getByRole('tab', { name: 'Newest' }).getAttribute('aria-selected')).toBe('true');
    expect(screen.getByRole('tab', { name: 'Featured' }).getAttribute('aria-selected')).toBe('false');
    expect(screen.getByRole('tab', { name: 'Most used' }).getAttribute('aria-selected')).toBe('false');

    // Category chips start on the all chip; the catalog loads in one bounded
    // walk and division filtering runs in memory over it.
    expect(screen.getByRole('button', { name: 'All' }).getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByRole('button', { name: 'Design' }).getAttribute('aria-pressed')).toBe('false');
    await waitFor(
      () => expect(listExperts).toHaveBeenCalledWith(expect.objectContaining({ page: 1, pageSize: 200 })),
      { timeout: 3000 },
    );
    expect(listExperts).not.toHaveBeenCalledWith(expect.objectContaining({ divisionCode: expect.anything() }));

    // The market card: division-tinted avatar, badge, two-line description,
    // tag chips, served usage figure, and the summon affordance.
    await waitFor(() => expect(container.querySelector('[data-expert-card="design-ui"]')).toBeTruthy());
    const card = container.querySelector('[data-expert-card="design-ui"]') as HTMLElement;
    expect(card.textContent).toContain('Designs interfaces and visual systems.');
    expect(within(card).getByText('Leader')).toBeTruthy();
    expect(within(card).getByText('interface')).toBeTruthy();
    expect(within(card).getByText('visual')).toBeTruthy();
    expect(within(card).getByText('12.3K uses')).toBeTruthy();
    const avatar = card.querySelector('.ea-experts-avatar.is-card');
    expect(avatar?.textContent).toBe('🎨');
    expect(avatar?.getAttribute('data-tone')).toBeTruthy();

    // Division chip toggles on and back off without a reload.
    fireEvent.click(screen.getByRole('button', { name: 'Design' }));
    expect(screen.getByRole('button', { name: 'Design' }).getAttribute('aria-pressed')).toBe('true');
    expect(container.querySelector('[data-expert-card="design-ui"]')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Design' }));
    expect(screen.getByRole('button', { name: 'All' }).getAttribute('aria-pressed')).toBe('true');

    // A collection expert link and the summon affordance open the same
    // admin detail drawer the card body opens.
    fireEvent.click(shelfLink);
    const drawer = await screen.findByRole('dialog');
    expect(within(drawer).getByRole('heading', { name: 'Interface designer' })).toBeTruthy();
    fireEvent.keyDown(document, { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    fireEvent.click(within(card).getByRole('button', { name: 'Summon expert Interface designer' }));
    expect(await screen.findByRole('dialog')).toBeTruthy();
  });

  it('resolves curated collection member names from the catalog instead of showing stored agent ids', async () => {
    const namedExpert: EnterpriseExpert = {
      ...expert,
      slug: 'hi-0d2cf95e74634',
      agentId: 'agent.expert.hi-0d2cf95e74634',
      name: '精选测试',
      nameEn: 'Featured test',
    };
    const idLabelCollection: EnterpriseExpertCollection = {
      collectionCode: 'collection-test',
      name: '精选测试',
      nameEn: 'Featured test',
      description: '',
      descriptionEn: '',
      coverKey: '',
      sortOrder: 1,
      experts: [{
        expertSlug: 'hi-0d2cf95e74634',
        expertAgentId: 'agent.expert.hi-0d2cf95e74634',
        label: 'agent.expert.hi-0d2cf95e74634',
        labelEn: 'agent.expert.hi-0d2cf95e74634',
      }],
    };
    const { service } = createService({ experts: [namedExpert], collections: [idLabelCollection] });
    const { container } = render(<AdminExpertsPage service={service} locale="en-US" />);
    await screen.findByText('Featured test');
    fireEvent.click(screen.getByRole('tab', { name: 'Client preview' }));

    const shelf = await waitFor(() => {
      const candidate = container.querySelector<HTMLElement>('[data-experts-collections]');
      expect(candidate).toBeTruthy();
      return candidate as HTMLElement;
    });
    const link = await waitFor(() => {
      const candidate = shelf.querySelector<HTMLButtonElement>('.ea-experts-preview-collection-link');
      expect(candidate?.textContent).toContain('Featured test');
      return candidate as HTMLButtonElement;
    });
    expect(link.disabled).toBe(false);
    expect(shelf.textContent).not.toContain('agent.expert.');
  });

  it('sorts and searches the preview in memory and renders expert teams', async () => {
    const growthCoach: EnterpriseExpert = {
      ...expert,
      slug: 'growth-coach',
      agentId: 'agent.expert.growth-coach',
      name: 'Growth coach',
      nameEn: 'Growth coach',
      emoji: '📈',
      usageCount: 50,
      publishedAt: '2026-12-01T09:00:00Z',
      tags: [],
    };
    const opsExpert: EnterpriseExpert = {
      ...expert,
      slug: 'ops-sre',
      agentId: 'agent.expert.ops-sre',
      name: 'Ops SRE',
      nameEn: 'Ops SRE',
      emoji: '',
      usageCount: 999,
      publishedAt: '2026-01-01T09:00:00Z',
      divisionCode: 'engineering',
      tags: ['expert', 'conversation'],
    };
    const { service } = createService({ experts: [expert, growthCoach, opsExpert] });
    const { container } = render(<AdminExpertsPage service={service} locale="en-US" />);
    await screen.findByText('Interface designer');
    fireEvent.click(screen.getByRole('tab', { name: 'Client preview' }));

    const cardSlugs = (): (string | null)[] => [...container.querySelectorAll('[data-expert-card]')]
      .map((element) => element.getAttribute('data-expert-card'));
    await waitFor(() => expect(cardSlugs()).toHaveLength(3), { timeout: 3000 });

    fireEvent.click(screen.getByRole('tab', { name: 'Most used' }));
    await waitFor(() => expect(cardSlugs()).toEqual(['design-ui', 'ops-sre', 'growth-coach']));
    fireEvent.click(screen.getByRole('tab', { name: 'Newest' }));
    await waitFor(() => expect(cardSlugs()).toEqual(['growth-coach', 'design-ui', 'ops-sre']));
    fireEvent.click(screen.getByRole('tab', { name: 'Featured' }));

    // The preview search filters the loaded catalog by name and description.
    fireEvent.change(screen.getByLabelText('Search experts by name or description'), { target: { value: 'growth' } });
    await waitFor(() => expect(cardSlugs()).toEqual(['growth-coach']), { timeout: 3000 });
    fireEvent.click(screen.getByRole('button', { name: 'Clear search' }));
    await waitFor(() => expect(cardSlugs()).toHaveLength(3), { timeout: 3000 });

    // The teams view renders team cards; the summon-team affordance opens
    // the admin team dialog for that team.
    fireEvent.click(screen.getByRole('tab', { name: 'Expert teams' }));
    await waitFor(() => expect(container.querySelector('[data-team-card="team-product"]')).toBeTruthy());
    const teamCard = container.querySelector('[data-team-card="team-product"]') as HTMLElement;
    expect(within(teamCard).getByText('Product review team')).toBeTruthy();
    expect(within(teamCard).getByText('Design')).toBeTruthy();
    expect(within(teamCard).getByText('1 experts work together')).toBeTruthy();
    fireEvent.click(within(teamCard).getByRole('button', { name: 'Summon team' }));
    const dialog = await screen.findByRole('dialog');
    expect((within(dialog).getByLabelText(/Team name/u) as HTMLInputElement).value).toBe('Product review team');
  });

  it('shows the preview error and empty states with recovery', async () => {
    const { service, listExperts } = createService();
    render(<AdminExpertsPage service={service} locale="en-US" />);
    await screen.findByText('Interface designer');
    listExperts.mockRejectedValueOnce(new Error('unavailable'));

    fireEvent.click(screen.getByRole('tab', { name: 'Client preview' }));

    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toContain('The expert catalog failed to load');
    expect(alert.textContent).toContain('Operation failed');
    fireEvent.click(within(alert).getByRole('button', { name: 'Retry' }));
    expect(await screen.findByText('Designs interfaces and visual systems.')).toBeTruthy();
  });

  it('shows the preview no-results state and clears the preview filters', async () => {
    const { service } = createService({ experts: [] });
    render(<AdminExpertsPage service={service} locale="en-US" />);
    await screen.findByText('No experts yet');

    fireEvent.click(screen.getByRole('tab', { name: 'Client preview' }));

    expect(await screen.findByText('No experts found')).toBeTruthy();
    expect(screen.getByText('Try another keyword or category.')).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Search experts by name or description'), { target: { value: 'design' } });
    const reset = await screen.findByRole('button', { name: 'Reset filters' });
    fireEvent.click(reset);
    await waitFor(() => expect(screen.getByLabelText('Search experts by name or description')).toHaveProperty('value', ''));
  });

  it('formats preview usage and tag chips like the markets catalog', () => {
    const zh = messagesFor('zh-CN');
    const en = messagesFor('en-US');
    expect(formatExpertUsage(25200, 'zh-CN', zh)).toBe('2.52 万');
    expect(formatExpertUsage(12345, 'zh-CN', zh)).toBe('1.23 万');
    expect(formatExpertUsage(999, 'zh-CN', zh)).toBe('999');
    expect(formatExpertUsage(0, 'zh-CN', zh)).toBe('0');
    expect(formatExpertUsage(2802120, 'en-US', en)).toBe('2.80M');
    expect(formatExpertUsage(12345, 'en-US', en)).toBe('12.3K');
    expect(formatExpertUsage(999, 'en-US', en)).toBe('999');

    const divisionName = (code: string): string => (code === 'design' ? '设计' : '');
    expect(expertPreviewChips(['expert', 'conversation', 'design', 'interface'], 'design', divisionName, '设计'))
      .toEqual(['interface']);
    expect(expertPreviewChips(['expert'], 'design', divisionName, '设计')).toEqual(['设计']);
    expect(expertPreviewChips(['design'], 'design', divisionName, '')).toEqual([]);
  });

  it('resolves division display names by locale with the default-locale fallback', () => {
    // Catalog rows carry both display locales (`name` = zh-CN, `nameEn` = en-US);
    // each console locale must render its own, falling back to zh-CN only when
    // the English name is absent.
    expect(divisionDisplayName(division, 'zh-CN')).toBe('设计');
    expect(divisionDisplayName(division, 'en-US')).toBe('Design');
    expect(divisionDisplayName({ ...division, nameEn: '' }, 'en-US')).toBe('设计');
    expect(divisionDisplayName({ ...division, nameEn: '   ' }, 'en-US')).toBe('设计');
  });

  it('repairs the stale-seed English default-locale division name for zh-CN only', () => {
    // A catalog seeded before the per-locale translation rows existed serves
    // the English label in both name fields; the zh-CN console must still
    // show the seeded Chinese label instead of the English taxonomy.
    const stale: EnterpriseExpertDivision = { ...division, name: 'Design', nameEn: 'Design' };
    expect(divisionDisplayName(stale, 'zh-CN')).toBe('设计');
    expect(divisionDisplayName(stale, 'en-US')).toBe('Design');
    expect(divisionDisplayName({ ...division, code: 'expert-gis', name: 'GIS', nameEn: 'GIS' }, 'zh-CN')).toBe('地理信息');
    expect(divisionDisplayName({ ...division, code: 'expert-company', name: 'Company Leadership', nameEn: 'Company Leadership' }, 'zh-CN')).toBe('公司经营');

    // Served names always win once they are localized or tenant-customized:
    // a tenant rename and a tenant-created division keep their stored text.
    expect(divisionDisplayName({ ...division, name: '视觉设计', nameEn: 'Visual Design' }, 'zh-CN')).toBe('视觉设计');
    expect(divisionDisplayName({ ...division, name: 'Visual Design', nameEn: 'Visual Design' }, 'zh-CN')).toBe('Visual Design');
    expect(divisionDisplayName({ ...division, code: 'expert-growth', name: 'Growth', nameEn: 'Growth' }, 'zh-CN')).toBe('Growth');
  });

  it('manages divisions on the categories tab: toggle, create, and delete', async () => {
    const { service, updateDivisionCategory, createDivisionCategory, deleteDivisionCategory } = createService();
    render(<AdminExpertsPage service={service} locale="en-US" />);
    await screen.findByText('Interface designer');

    fireEvent.click(screen.getByRole('tab', { name: 'Categories' }));

    expect(await screen.findByText('Platform catalog')).toBeTruthy();
    expect(screen.getAllByText('Design').length).toBeGreaterThan(0);

    // Per-row disable round-trips the full upsert command.
    fireEvent.click(screen.getByRole('button', { name: 'Disable category' }));
    await waitFor(() => expect(updateDivisionCategory).toHaveBeenCalledWith('design', expect.objectContaining({ status: 'disabled' })));
    expect(await screen.findByText('Category updated.')).toBeTruthy();

    // Create a tenant division through the drawer form.
    fireEvent.click(screen.getByRole('button', { name: /New category/u }));
    const form = await screen.findByRole('dialog', { name: /New category/u });
    expect(within(form).queryByLabelText(/Category code/u)).toBeNull();
    fireEvent.change(within(form).getByLabelText(/^Category$/u), { target: { value: 'Growth' } });
    fireEvent.click(within(form).getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(createDivisionCategory).toHaveBeenCalledWith(expect.objectContaining({ name: 'Growth' })));
    expect(createDivisionCategory.mock.calls[0]?.[0].code).toMatch(/^growth-[a-z0-9]{16}$/u);
    expect(await screen.findByText('Category created.')).toBeTruthy();

    // Delete through the confirmation dialog, reached from the row menu.
    fireEvent.click(within(screen.getByText('expert-design').closest('tr') as HTMLElement).getByRole('button', { name: /More actions/u }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Delete' }));
    const confirm = await screen.findByRole('alertdialog', { name: /Delete category/u });
    fireEvent.click(within(confirm).getByRole('button', { name: 'Delete' }));
    await waitFor(() => expect(deleteDivisionCategory).toHaveBeenCalledWith('design'));
    expect(await screen.findByText('Category deleted.')).toBeTruthy();
  });

  it('initializes categories from an industry template and refreshes the catalog', async () => {
    const { service } = createService();
    render(<AdminExpertsPage service={service} locale="en-US" />);
    await screen.findByText('Interface designer');

    fireEvent.click(screen.getByRole('tab', { name: 'Categories' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Initialize from industry template' }));
    const dialog = await screen.findByRole('dialog', { name: 'Expert category template library' });
    expect(await within(dialog).findByRole('option', { name: /General Enterprise Expert Taxonomy/ })).toBeTruthy();
    expect(service.listCategoryTemplates).toHaveBeenCalledTimes(1);
    fireEvent.click(within(dialog).getByRole('button', { name: 'Apply template' }));

    await waitFor(() => expect(service.applyCategoryTemplate).toHaveBeenCalledWith('experts-general', 'en-US'));
    expect(await screen.findByText('Template applied: 1 categories created, 0 existing categories reused.')).toBeTruthy();
  });

  it('initializes missing categories before importing an industry data template', async () => {
    const { service } = createService();
    render(<AdminExpertsPage service={service} locale="en-US" />);
    await screen.findByText('Interface designer');

    fireEvent.click(screen.getByRole('button', { name: 'Initialize data from template' }));
    const dialog = await screen.findByRole('dialog', { name: 'Expert data template library' });
    expect(await within(dialog).findByRole('option', { name: /General Enterprise Expert Data/ })).toBeTruthy();
    expect(service.listDataTemplates).toHaveBeenCalledTimes(1);
    expect(within(dialog).getByText('1 of 1 prerequisite categories are missing: expert-general-missing')).toBeTruthy();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Initialize categories & import data' }));

    await waitFor(() => expect(service.applyCategoryTemplate).toHaveBeenCalledWith('experts-general', 'en-US'));
    await waitFor(() => expect(service.applyDataTemplate).toHaveBeenCalledWith('experts-general', 'en-US'));
    expect(await screen.findByText('Data template applied: 1 created, 0 reused, 1 total.')).toBeTruthy();
  });

  it('renders the honest unavailable distribution-policy surface without data', async () => {
    const { service } = createService();
    render(<AdminExpertsPage service={service} locale="en-US" />);
    await screen.findByText('Interface designer');

    fireEvent.click(screen.getByRole('tab', { name: 'Distribution policies' }));

    expect(screen.getByText('Distribution policies unavailable')).toBeTruthy();
    expect(screen.getByText(/publishes no API for allowlist\/blocklist/u)).toBeTruthy();
  });

  it('renders expert call statistics from turn usage with a department drawer and CSV export', async () => {
    const { service, retrieveExpertUsage, retrieveExpertDepartmentUsage, exportExpertUsage } = createService();
    const createObjectUrl = vi.fn(() => 'blob:expert-usage');
    const revokeObjectUrl = vi.fn();
    Object.assign(URL, { createObjectURL: createObjectUrl, revokeObjectURL: revokeObjectUrl });
    render(<AdminExpertsPage service={service} locale="en-US" />);
    await screen.findByText('Interface designer');

    fireEvent.click(screen.getByRole('tab', { name: 'Usage statistics' }));

    expect(await screen.findByText('Call turns')).toBeTruthy();
    await waitFor(() => expect(retrieveExpertUsage).toHaveBeenCalled());
    expect((await screen.findAllByText('42')).length).toBeGreaterThan(0);
    fireEvent.click(screen.getByRole('button', { name: 'View detail' }));
    const drawer = await screen.findByRole('dialog');
    expect(await within(drawer).findByText('dept-1')).toBeTruthy();
    expect(within(drawer).getByText('No department')).toBeTruthy();
    expect(retrieveExpertDepartmentUsage).toHaveBeenCalledWith(
      'agent.expert.design-ui',
      expect.objectContaining({ from: expect.any(String), to: expect.any(String) }),
      expect.anything(),
    );

    fireEvent.click(within(drawer).getByRole('button', { name: 'Export call detail' }));
    await waitFor(() => expect(exportExpertUsage).toHaveBeenCalledTimes(1));
    expect(createObjectUrl).toHaveBeenCalledTimes(1);
  });

  it('creates a conversation expert and enters the dedicated expert settings page', async () => {
    const { service, createExpert, listExperts } = createService();
    const onOpenExpertEditor = vi.fn();
    render(<AdminExpertsPage service={service} locale="en-US" onOpenExpertEditor={onOpenExpertEditor} />);

    fireEvent.click(await screen.findByRole('button', { name: /Upload enterprise expert/u }));
    const dialog = await screen.findByRole('dialog', { name: /Upload enterprise expert/u });
    const next = within(dialog).getByRole('button', { name: 'Next' });
    expect((next as HTMLButtonElement).disabled).toBe(true);

    fireEvent.change(within(dialog).getByLabelText(/Expert name/u), { target: { value: 'Growth expert' } });
    expect((next as HTMLButtonElement).disabled).toBe(true);
    // The expert slug is system-generated and quick prompts are not collected.
    expect(within(dialog).queryByLabelText(/Expert slug/u)).toBeNull();
    expect(within(dialog).queryByText(/Quick prompts/u)).toBeNull();
    fireEvent.change(within(dialog).getByLabelText(/Category/u), { target: { value: 'design' } });
    expect((next as HTMLButtonElement).disabled).toBe(false);
    fireEvent.click(next);

    await waitFor(() => expect(createExpert).toHaveBeenCalledTimes(1));
    expect(createExpert).toHaveBeenCalledWith(expect.objectContaining({
      name: 'Growth expert',
      kind: 'conversation',
      divisionCode: 'design',
    }));
    const command = createExpert.mock.calls[0]?.[0] as unknown as Record<string, unknown>;
    expect(command).not.toHaveProperty('slug');
    expect(command).not.toHaveProperty('quickPrompts');
    expect(await screen.findByText('Expert Growth expert created.')).toBeTruthy();
    expect(onOpenExpertEditor).toHaveBeenCalledWith('agent.expert.growth-expert-1');
    expect(listExperts.mock.calls.length).toBeGreaterThan(1);
  });

  it('opens the dedicated expert settings page from list rows and the detail drawer', async () => {
    const { service } = createService();
    const onOpenExpertEditor = vi.fn();
    render(<AdminExpertsPage service={service} locale="en-US" onOpenExpertEditor={onOpenExpertEditor} />);
    await screen.findByText('Interface designer');

    fireEvent.click(screen.getByRole('button', { name: 'Edit expert' }));
    expect(onOpenExpertEditor).toHaveBeenCalledWith('agent.expert.design-ui');

    onOpenExpertEditor.mockClear();
    fireEvent.click(screen.getByRole('button', { name: 'View details' }));
    const drawer = await screen.findByRole('dialog');
    fireEvent.click(within(drawer).getByRole('button', { name: 'Edit expert' }));
    expect(onOpenExpertEditor).toHaveBeenCalledWith('agent.expert.design-ui');
  });

  it('keeps expert divisions selectable when the teams catalog fails', async () => {
    const { service, listTeams } = createService();
    listTeams.mockRejectedValueOnce(new Error('teams unavailable'));
    render(<AdminExpertsPage service={service} locale="en-US" />);
    await screen.findByText('Interface designer');

    fireEvent.click(await screen.findByRole('button', { name: /Upload enterprise expert/u }));
    const dialog = await screen.findByRole('dialog', { name: /Upload enterprise expert/u });
    const divisionSelect = within(dialog).getByLabelText(/Category/u) as HTMLSelectElement;
    expect(divisionSelect.disabled).toBe(false);
    expect(within(dialog).getByRole('option', { name: 'Design' })).toBeTruthy();

    fireEvent.change(within(dialog).getByLabelText(/Expert name/u), { target: { value: 'Growth expert' } });
    fireEvent.change(divisionSelect, { target: { value: 'design' } });
    expect(divisionSelect.value).toBe('design');
    expect((within(dialog).getByRole('button', { name: 'Next' }) as HTMLButtonElement).disabled).toBe(false);
  });

  it('renders the Chinese division name in the category dropdown of the zh-CN create dialog', async () => {
    const { service } = createService();
    render(<AdminExpertsPage service={service} locale="zh-CN" />);
    await screen.findByText('界面设计师');

    fireEvent.click(await screen.findByRole('button', { name: /上传企业专家/u }));
    const dialog = await screen.findByRole('dialog', { name: /上传企业专家/u });
    expect(await within(dialog).findByRole('option', { name: '设计' })).toBeTruthy();
    expect(within(dialog).queryByRole('option', { name: 'Design' })).toBeNull();

    const divisionSelect = within(dialog).getByLabelText(/分类/u) as HTMLSelectElement;
    fireEvent.change(within(dialog).getByLabelText(/专家名称/u), { target: { value: '测试专家' } });
    fireEvent.change(divisionSelect, { target: { value: 'design' } });
    expect(divisionSelect.value).toBe('design');
    expect((within(dialog).getByRole('button', { name: '下一步' }) as HTMLButtonElement).disabled).toBe(false);
  });

  it('explains unavailable divisions inside the create dialog and recovers on retry', async () => {
    const { service, listDivisions } = createService();
    listDivisions.mockRejectedValueOnce(new Error('divisions unavailable'));
    render(<AdminExpertsPage service={service} locale="en-US" />);
    await screen.findByText('Interface designer');

    fireEvent.click(await screen.findByRole('button', { name: /Upload enterprise expert/u }));
    const dialog = await screen.findByRole('dialog', { name: /Upload enterprise expert/u });
    expect(await within(dialog).findByText(/Categories failed to load/u)).toBeTruthy();
    const divisionSelect = within(dialog).getByLabelText(/Category/u) as HTMLSelectElement;
    expect(divisionSelect.disabled).toBe(true);

    fireEvent.click(within(dialog).getByRole('button', { name: 'Retry' }));

    await waitFor(() => expect(divisionSelect.disabled).toBe(false));
    expect(within(dialog).getByRole('option', { name: 'Design' })).toBeTruthy();
    fireEvent.change(divisionSelect, { target: { value: 'design' } });
    expect(divisionSelect.value).toBe('design');
  });

  it('routes a local-execution expert through the package step', async () => {
    const { service, createExpert, uploadExpertPackage, attachExpertPackage } = createService();
    const onOpenExpertEditor = vi.fn();
    render(<AdminExpertsPage service={service} locale="en-US" onOpenExpertEditor={onOpenExpertEditor} />);

    fireEvent.click(await screen.findByRole('button', { name: /Upload enterprise expert/u }));
    const dialog = await screen.findByRole('dialog', { name: /Upload enterprise expert/u });
    fireEvent.click(within(dialog).getByRole('button', { name: /Local-execution expert/u }));
    fireEvent.change(within(dialog).getByLabelText(/Expert name/u), { target: { value: 'Local expert' } });
    fireEvent.change(within(dialog).getByLabelText(/Category/u), { target: { value: 'design' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Next' }));

    const packageDialog = await screen.findByRole('dialog', { name: /Upload package/u });
    expect(createExpert).toHaveBeenCalledWith(expect.objectContaining({ kind: 'local-execution', runtimeEngine: 'openclaw' }));
    const fileInput = within(packageDialog).getByLabelText('Select a zip package');
    expect(fileInput).toBeTruthy();
    const dropzone = packageDialog.querySelector('.ea-experts-package-box') as HTMLElement;
    fireEvent.dragOver(dropzone);
    expect(dropzone.getAttribute('data-upload-drag-active')).toBe('true');
    fireEvent.drop(dropzone, {
      dataTransfer: { files: [new File(['zip-bytes'], 'expert.zip', { type: 'application/zip' })] },
    });
    expect(dropzone.getAttribute('data-upload-drag-active')).toBeNull();
    fireEvent.click(within(packageDialog).getByRole('button', { name: /Upload and finish/u }));

    await waitFor(() => expect(attachExpertPackage).toHaveBeenCalledTimes(1));
    expect(uploadExpertPackage).toHaveBeenCalledWith('agent.expert.growth-expert-1', expect.anything(), expect.anything());
    expect(await screen.findByText('Expert Local expert created.')).toBeTruthy();
    expect(onOpenExpertEditor).toHaveBeenCalledWith('agent.expert.growth-expert-1');
  });

  it('explains a missing backend route instead of claiming the expert is gone', async () => {
    const { service, listExperts } = createService();
    listExperts.mockRejectedValueOnce(
      new EnterpriseAdminExpertsServiceError(
        'CATALOG_UNAVAILABLE',
        'The expert catalog backend route is not available in this deployment.',
        new Error('route is not registered in the gateway route manifest'),
      ),
    );
    render(<AdminExpertsPage service={service} locale="en-US" />);

    // The page now announces the failure in both the top error banner and
    // the table state, so assert over the joined alert text.
    const alerts = await screen.findAllByRole('alert');
    const alertText = alerts.map((alert) => alert.textContent).join(' ');
    expect(alertText).toContain('The expert catalog backend route is not available in this deployment.');
    expect(alertText).toContain('Verify the sdkwork-agents backend-admin routes are deployed');
    expect(alertText).not.toContain('The expert does not exist or has been removed.');
  });

  it('shows the failure state and recovers after retry', async () => {
    const { service, listExperts } = createService();
    listExperts.mockRejectedValueOnce(new Error('unavailable'));
    render(<AdminExpertsPage service={service} locale="en-US" />);

    const alerts = await screen.findAllByRole('alert');
    expect(alerts.map((alert) => alert.textContent).join(' ')).toContain('Operation failed');
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));

    expect(await screen.findByText('Interface designer')).toBeTruthy();
  });

  it('renders the empty state when the catalog has no experts', async () => {
    const { service } = createService({ experts: [] });
    render(<AdminExpertsPage service={service} locale="en-US" />);

    expect(await screen.findByText('No experts yet')).toBeTruthy();
    expect(screen.getByText(/Publish the expert catalog/)).toBeTruthy();
  });

  it('lists expert teams with management actions', async () => {
    const { service } = createService();
    render(<AdminExpertsPage service={service} locale="en-US" />);

    fireEvent.click(await screen.findByRole('tab', { name: /Expert teams/u }));
    expect(await screen.findByText('Product review team')).toBeTruthy();
    expect(screen.getByRole('button', { name: /New team/u })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Edit team' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Edit roles' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /More actions/u }));
    expect(screen.getByRole('menuitem', { name: 'Delete team' })).toBeTruthy();
  });

  it('creates an expert team through the service', async () => {
    const { service, createTeam } = createService();
    render(<AdminExpertsPage service={service} locale="en-US" />);
    await screen.findByText('Interface designer');

    fireEvent.click(screen.getByRole('tab', { name: /Expert teams/u }));
    fireEvent.click(await screen.findByRole('button', { name: /New team/u }));
    const dialog = await screen.findByRole('dialog', { name: /New team/u });
    expect(within(dialog).queryByLabelText(/Team id/u)).toBeNull();
    fireEvent.change(within(dialog).getByLabelText(/Team name/u), { target: { value: 'Growth team' } });
    fireEvent.change(within(dialog).getByLabelText('Goal'), { target: { value: 'Grow activation.' } });
    fireEvent.change(within(dialog).getByLabelText(/Delivery requirements/u), { target: { value: 'One plan.' } });
    fireEvent.change(within(dialog).getByLabelText('Expert'), { target: { value: 'design-ui' } });
    const firstTagField = within(dialog).getByLabelText('Tags 1');
    fireEvent.change(firstTagField, { target: { value: 'alpha' } });
    fireEvent.keyDown(firstTagField, { key: 'Enter' });
    const secondTagField = within(dialog).getByLabelText('Tags 2');
    fireEvent.change(secondTagField, { target: { value: 'beta' } });
    fireEvent.keyDown(secondTagField, { key: 'Enter' });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Remove beta' }));
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(createTeam).toHaveBeenCalledTimes(1));
    const command = createTeam.mock.calls[0]?.[0];
    if (command === undefined) throw new Error('Expected a team create command.');
    expect(command.teamId).toMatch(/^team-growth-team-[a-z0-9]{16}$/u);
    expect(command).toMatchObject({ name: 'Growth team', tags: ['alpha'] });
    expect(command?.members).toEqual([expect.objectContaining({ expertSlug: 'design-ui' })]);
    expect(await screen.findByText('Expert team created.')).toBeTruthy();
  });

  it('renders the served team avatar in the teams table, resolving Drive references', async () => {
    const { service, listTeams } = createService();
    listTeams.mockResolvedValue([{ ...team, avatarUri: 'drive://spaces/space-9/nodes/avatar-3' }]);
    const uploadPort = {
      uploadAttachment: vi.fn(async () => ({
        uploadItemId: 'item-1',
        uploadSessionId: 'session-1',
        nodeId: 'node-1',
        spaceId: 'space-1',
      })),
      resolveDownloadUrl: vi.fn(async (uri: string) => {
        expect(uri).toBe('drive://spaces/space-9/nodes/avatar-3');
        return 'https://cdn.example.test/teams/avatar-3.png';
      }),
    };
    const { container } = render(<AdminExpertsPage service={service} locale="en-US" uploadPort={uploadPort} />);

    fireEvent.click(await screen.findByRole('tab', { name: /Expert teams/u }));
    expect(await screen.findByText('Product review team')).toBeTruthy();

    await waitFor(() => {
      const image = container.querySelector('[data-team-avatar="team-product"] img');
      expect(image?.getAttribute('src')).toBe('https://cdn.example.test/teams/avatar-3.png');
    });
  });

  it('uploads a team avatar on create and carries the Drive locator in the command', async () => {
    const { service, createTeam } = createService();
    const createObjectUrl = vi.fn(() => 'blob:team-avatar');
    const revokeObjectUrl = vi.fn();
    Object.assign(URL, { createObjectURL: createObjectUrl, revokeObjectURL: revokeObjectUrl });
    const uploadAttachment = vi.fn(async () => ({
      uploadItemId: 'item-9',
      uploadSessionId: 'session-9',
      nodeId: 'node-9',
      spaceId: 'space-9',
    }));
    const uploadPort = { uploadAttachment, resolveDownloadUrl: vi.fn(async () => 'https://cdn.example.test/unused.png') };
    render(<AdminExpertsPage service={service} locale="en-US" uploadPort={uploadPort} />);
    await screen.findByText('Interface designer');

    fireEvent.click(screen.getByRole('tab', { name: /Expert teams/u }));
    fireEvent.click(await screen.findByRole('button', { name: /New team/u }));
    const dialog = await screen.findByRole('dialog', { name: /New team/u });
    expect(within(dialog).queryByLabelText(/Team id/u)).toBeNull();
    fireEvent.change(within(dialog).getByLabelText(/Team name/u), { target: { value: 'Growth team' } });
    fireEvent.change(within(dialog).getByLabelText('Goal'), { target: { value: 'Grow activation.' } });
    fireEvent.change(within(dialog).getByLabelText(/Delivery requirements/u), { target: { value: 'One plan.' } });
    fireEvent.change(within(dialog).getByLabelText('Expert'), { target: { value: 'design-ui' } });
    const fileInput = dialog.querySelector('input[type="file"]') as HTMLInputElement;
    expect(fileInput).toBeTruthy();
    fireEvent.change(fileInput, {
      target: { files: [new File(['png-bytes'], 'team.png', { type: 'image/png' })] },
    });
    expect(await within(dialog).findByText('team.png')).toBeTruthy();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(createTeam).toHaveBeenCalledTimes(1));
    const command = createTeam.mock.calls[0]?.[0];
    if (command === undefined) throw new Error('Expected a team create command.');
    expect(command.teamId).toMatch(/^team-growth-team-[a-z0-9]{16}$/u);
    expect(uploadAttachment).toHaveBeenCalledWith(expect.objectContaining({
      appResourceType: 'expert-team-avatar',
      appResourceId: command.teamId,
      scene: 'expert-team-avatar',
    }));
    expect(command).toMatchObject({ avatarUri: 'drive://spaces/space-9/nodes/node-9' });
  });

  it('clears an existing team avatar through the edit dialog', async () => {
    const { service, listTeams, updateTeam } = createService();
    listTeams.mockResolvedValue([{ ...team, avatarUri: 'https://cdn.example.test/teams/product.png' }]);
    render(<AdminExpertsPage service={service} locale="en-US" />);
    fireEvent.click(await screen.findByRole('tab', { name: /Expert teams/u }));
    await screen.findByText('Product review team');

    fireEvent.click(screen.getByRole('button', { name: 'Edit team' }));
    const dialog = await screen.findByRole('dialog', { name: /Edit team/u });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Remove' }));
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(updateTeam).toHaveBeenCalledTimes(1));
    expect(updateTeam.mock.calls[0]?.[1]).toMatchObject({ avatarUri: '' });
  });

  it('updates team roles through the roles dialog', async () => {
    const { service, updateTeamRoles } = createService();
    const roleOptionsPort = {
      listRoleOptions: vi.fn(async () => [
        { code: 'org_admin', label: 'Organization admin' },
        { code: 'team_lead', label: 'Team lead' },
      ]),
    };
    render(<AdminExpertsPage service={service} locale="en-US" roleOptionsPort={roleOptionsPort} />);
    fireEvent.click(await screen.findByRole('tab', { name: /Expert teams/u }));
    await screen.findByText('Product review team');

    fireEvent.click(screen.getByRole('button', { name: 'Edit roles' }));
    const dialog = await screen.findByRole('dialog', { name: /Edit roles/u });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Select roles' }));
    const picker = await screen.findByRole('dialog', { name: 'Select roles' });
    fireEvent.click(await within(picker).findByLabelText(/Team lead \(team_lead\)/u));
    fireEvent.click(within(picker).getByRole('button', { name: 'Confirm' }));
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(updateTeamRoles).toHaveBeenCalledWith('team-product', ['org_admin', 'team_lead'], 'en-US'));
    expect(await screen.findByText('Expert team roles updated.')).toBeTruthy();
  });

  it('changes one expert visible roles from the row operation', async () => {
    const { service, updateExpertRoleVisibility } = createService();
    const roleOptionsPort = {
      listRoleOptions: vi.fn(async () => [
        { code: 'org_admin', label: 'Organization admin' },
        { code: 'org_auditor', label: 'Organization auditor' },
      ]),
    };
    render(<AdminExpertsPage service={service} locale="en-US" roleOptionsPort={roleOptionsPort} />);
    await screen.findByText('Interface designer');

    fireEvent.click(screen.getByRole('button', { name: 'Set visible roles' }));
    const dialog = await screen.findByRole('dialog', { name: /Set visible roles/u });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Select roles' }));
    const picker = await screen.findByRole('dialog', { name: 'Select roles' });
    fireEvent.click(await within(picker).findByLabelText(/Organization auditor \(org_auditor\)/u));
    fireEvent.click(within(picker).getByRole('button', { name: 'Confirm' }));
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(updateExpertRoleVisibility).toHaveBeenCalledWith('agent.expert.design-ui', ['org_admin', 'org_auditor']));
    expect(await screen.findByText('Expert visible roles updated.')).toBeTruthy();
  });

  it('shows the shelf table alone and opens the new-shelf form from its button', async () => {
    const { service } = createService();
    render(<AdminExpertsPage service={service} locale="zh-CN" />);
    fireEvent.click(screen.getByRole('tab', { name: '精选专家管理' }));
    const panel = await screen.findByRole('tabpanel', { name: '精选专家管理' });
    expect(within(panel).queryByRole('tabpanel')).toBeNull();
    expect(panel.querySelector('.ea-experts-shelf-card')).toBeNull();
    expect(within(panel).getByRole('table')).toBeTruthy();
    expect(within(panel).getByText('Featured main')).toBeTruthy();
    fireEvent.click(within(panel).getByRole('button', { name: /新建精选专区/u }));
    expect((await screen.findByRole('dialog', { name: '新建精选专区' })).getAttribute('class')).toContain('ea-experts-drawer-wide');
    expect(screen.queryByRole('dialog', { name: '添加精选专家' })).toBeNull();
  });

  it('creates an expert shelf with searchable multi-selection, removable draft chips, validation, and preserved order', async () => {
    const secondExpert: EnterpriseExpert = {
      ...expert, slug: 'growth-coach', agentId: 'agent.expert.growth-coach', name: '增长教练', nameEn: 'Growth coach', emoji: '📈',
    };
    const thirdExpert: EnterpriseExpert = {
      ...expert, slug: 'sales-coach', agentId: 'agent.expert.sales-coach', name: '销售教练', nameEn: 'Sales coach', emoji: '📊',
    };
    const { service, upsertFeaturedShelf } = createService({ experts: [expert, secondExpert, thirdExpert] });
    render(<AdminExpertsPage service={service} locale="en-US" />);
    fireEvent.click(screen.getByRole('tab', { name: 'Featured experts' }));
    fireEvent.click(await screen.findByRole('button', { name: 'New featured shelf' }));
    const form = await screen.findByRole('dialog', { name: 'New shelf' });
    fireEvent.click(within(form).getByRole('button', { name: 'New shelf' }));
    expect((await within(form).findByRole('alert')).textContent).toContain('Enter a shelf title');
    expect(within(form).queryByLabelText(/^Shelf code/u)).toBeNull();
    fireEvent.change(within(form).getByLabelText(/^Shelf title/u), { target: { value: 'Developer picks' } });
    fireEvent.click(within(form).getByRole('button', { name: 'Select experts' }));
    const picker = await screen.findByRole('dialog', { name: 'Select featured experts', hidden: false });
    await within(picker).findByRole('checkbox', { name: /Interface designer/ });
    expect(form.getAttribute('aria-hidden')).toBe('true');
    expect(form.hasAttribute('inert')).toBe(true);
    const checkboxes = within(picker).getAllByRole('checkbox');
    expect(checkboxes).toHaveLength(3);
    for (const box of checkboxes) expect(box.getAttribute('type')).toBe('checkbox');
    fireEvent.click(within(picker).getByRole('checkbox', { name: /Sales coach/u }));
    fireEvent.click(within(picker).getByRole('checkbox', { name: /Growth coach/u }));
    expect((within(picker).getAllByRole('checkbox') as HTMLInputElement[]).map((box) => box.checked)).toEqual([false, true, true]);
    fireEvent.change(within(picker).getByRole('searchbox'), { target: { value: '增长' } });
    expect(within(picker).getByRole('checkbox', { name: /Growth coach/u })).toBeTruthy();
    expect(within(picker).queryByRole('checkbox', { name: /Sales coach/u })).toBeNull();
    fireEvent.click(within(picker).getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Select featured experts', hidden: false })).toBeNull());
    expect(within(form).queryByRole('button', { name: /^Remove expert/u })).toBeNull();
    expect(upsertFeaturedShelf).not.toHaveBeenCalled();
    expect((within(form).getByLabelText(/^Shelf title/u) as HTMLInputElement).value).toBe('Developer picks');
    fireEvent.click(within(form).getByRole('button', { name: 'Select experts' }));
    const reopened = await screen.findByRole('dialog', { name: 'Select featured experts', hidden: false });
    expect((within(reopened).getAllByRole('checkbox') as HTMLInputElement[]).map((box) => box.checked)).toEqual([false, false, false]);
    fireEvent.click(within(reopened).getByRole('checkbox', { name: /Growth coach/u }));
    fireEvent.click(within(reopened).getByRole('checkbox', { name: /Sales coach/u }));
    const salesChip = within(reopened).getByRole('button', { name: 'Remove expert Sales coach' });
    salesChip.focus();
    fireEvent.click(salesChip);
    expect(document.activeElement).not.toBe(document.body);
    expect(within(reopened).queryByRole('button', { name: 'Remove expert Sales coach' })).toBeNull();
    fireEvent.click(within(reopened).getByRole('checkbox', { name: /Growth coach/u }));
    fireEvent.click(within(reopened).getByRole('checkbox', { name: /Sales coach/u }));
    fireEvent.change(within(reopened).getByRole('searchbox'), { target: { value: 'Interface' } });
    fireEvent.click(within(reopened).getByRole('checkbox', { name: /Interface designer/u }));
    fireEvent.click(within(reopened).getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(within(form).getAllByRole('button', { name: /^Remove expert/u })).toHaveLength(2));
    const selected = within(form).getAllByRole('button', { name: /^Remove expert/u });
    expect(selected.map((button) => button.getAttribute('aria-label'))).toEqual(['Remove expert Sales coach', 'Remove expert Interface designer']);
    const installWithCollection = within(form).getAllByRole('checkbox') as HTMLInputElement[];
    expect(installWithCollection.every((box) => box.checked)).toBe(true);
    fireEvent.click(installWithCollection[0] as HTMLElement);
    fireEvent.click(within(form).getByRole('button', { name: 'New shelf' }));
    await waitFor(() => expect(upsertFeaturedShelf).toHaveBeenCalledTimes(1));
    const command = upsertFeaturedShelf.mock.calls[0]?.[0];
    expect(command).toBeDefined();
    if (command === undefined) throw new Error('Expected a shelf creation command.');
    expect(command).toMatchObject({ title: 'Developer picks', kind: 'collection', visibility: 'organization' });
    expect(command.shelfCode).toBeUndefined();
    expect(command.members).toEqual([
      { itemKey: 'agent.expert.sales-coach', sortOrder: 0, installWithCollection: false },
      { itemKey: 'agent.expert.design-ui', sortOrder: 1, installWithCollection: true },
    ]);
    expect(await screen.findByText('Expert featured shelf created.')).toBeTruthy();
  });

  it('edits existing member order, single-expert shelf type, and localized search without losing toggles', async () => {
    const secondExpert: EnterpriseExpert = {
      ...expert, slug: 'growth-coach', agentId: 'agent.expert.growth-coach', name: '增长教练', nameEn: 'Growth coach', emoji: '📈',
    };
    const member = { itemKey: expert.agentId, sortOrder: 1, installWithCollection: true, displayName: null, displayDescription: null };
    const singleShelf: EnterpriseExpertShelf = {
      shelfCode: 'collection-single', scope: 'expert', title: 'One pick', kind: 'item', description: '', artworkUrl: null,
      sortOrder: 5, visibility: 'organization', allowedRoleCodes: [], version: '1',
      items: [member],
    };
    const { service, upsertFeaturedShelf } = createService({ experts: [expert, secondExpert], shelves: [singleShelf] });
    render(<AdminExpertsPage service={service} locale="en-US" />);
    fireEvent.click(screen.getByRole('tab', { name: 'Featured experts' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Edit shelf' }));
    const form = await screen.findByRole('dialog', { name: 'Edit shelf' });
    await within(form).findByText('Interface designer');
    const initial = within(form).getAllByRole('button', { name: /^Remove expert/u });
    expect(initial.map((button) => button.getAttribute('aria-label'))).toEqual(['Remove expert Interface designer']);
    fireEvent.click(within(form).getByRole('button', { name: 'Select experts' }));
    const picker = await screen.findByRole('dialog', { name: 'Edit featured shelf', hidden: false });
    const radios = within(picker).getAllByRole('radio') as HTMLInputElement[];
    expect(radios[0]?.checked).toBe(true);
    fireEvent.change(within(picker).getByRole('searchbox'), { target: { value: '增长教练' } });
    const filteredRadios = within(picker).getAllByRole('radio') as HTMLInputElement[];
    expect(filteredRadios).toHaveLength(1);
    fireEvent.click(filteredRadios[0] as HTMLElement);
    fireEvent.click(within(picker).getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(within(form).getByText('Growth coach', { selector: 'strong' })).toBeTruthy());
    fireEvent.change(within(form).getByLabelText(/^Shelf kind/u), { target: { value: 'collection' } });
    await waitFor(() => expect(within(form).getAllByRole('button', { name: /^Remove expert/u })).toHaveLength(1));
    fireEvent.click(within(form).getByRole('button', { name: 'Select experts' }));
    const multi = await screen.findByRole('dialog', { name: 'Edit featured shelf', hidden: false });
    const boxes = within(multi).getAllByRole('checkbox') as HTMLInputElement[];
    expect(boxes[1]?.checked).toBe(true);
    fireEvent.click(boxes[0] as HTMLElement);
    fireEvent.change(within(multi).getByRole('searchbox'), { target: { value: '增长教练' } });
    fireEvent.click(within(multi).getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(within(form).getAllByRole('button', { name: /^Remove expert/u })).toHaveLength(2));
    const toggles = within(form).getAllByRole('checkbox') as HTMLInputElement[];
    expect(toggles[0]?.checked).toBe(true);
    expect(toggles[1]?.checked).toBe(true);
    fireEvent.click(within(form).getByRole('button', { name: 'Save changes' }));
    await waitFor(() => expect(upsertFeaturedShelf).toHaveBeenCalledTimes(1));
    expect(upsertFeaturedShelf.mock.calls[0]?.[0]).toMatchObject({
      shelfCode: 'collection-single', kind: 'collection', sortOrder: 5, allowedRoleCodes: [], title: singleShelf.title,
      members: [{ itemKey: secondExpert.agentId, sortOrder: 0, installWithCollection: true }, { itemKey: expert.agentId, sortOrder: 1, installWithCollection: true }],
    });
  });

  it('allows personalizing a shelf code from the edit drawer', async () => {
    const { service, upsertFeaturedShelf } = createService();
    render(<AdminExpertsPage service={service} locale="en-US" />);
    fireEvent.click(screen.getByRole('tab', { name: 'Featured experts' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Edit shelf' }));
    const form = await screen.findByRole('dialog', { name: 'Edit shelf' });
    const codeInput = within(form).getByLabelText(/^Shelf code/u) as HTMLInputElement;
    expect(codeInput.value).toBe('collection-main');
    fireEvent.change(codeInput, { target: { value: 'collection-design-picks' } });
    fireEvent.click(within(form).getByRole('button', { name: 'Save changes' }));
    await waitFor(() => expect(upsertFeaturedShelf).toHaveBeenCalledTimes(1));
    expect(upsertFeaturedShelf.mock.calls[0]?.[0]).toMatchObject({
      shelfCode: 'collection-design-picks',
      previousShelfCode: 'collection-main',
      title: 'Featured main',
    });
  });

  it('keeps an existing shelf editable when its expert options fail to load until retried', async () => {
    const shelfFailure: EnterpriseExpertShelf = {
      shelfCode: 'collection-existing', scope: 'expert', title: 'Existing featured shelf', kind: 'collection', description: '',
      artworkUrl: null, sortOrder: 1, visibility: 'organization', allowedRoleCodes: [], version: '1',
      items: [{ itemKey: 'removed.expert', sortOrder: 0, installWithCollection: true, displayName: null, displayDescription: null }],
    };
    const { service, listExperts, upsertFeaturedShelf } = createService({ shelves: [shelfFailure] });
    listExperts.mockRejectedValue(new Error('catalog unavailable'));
    render(<AdminExpertsPage service={service} locale="en-US" />);
    fireEvent.click(screen.getByRole('tab', { name: 'Featured experts' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Edit shelf' }));
    const form = await screen.findByRole('dialog', { name: 'Edit shelf' });
    expect(await within(form).findByRole('button', { name: 'Remove expert removed.expert' })).toBeTruthy();
    expect((within(form).getByLabelText(/^Shelf title/u) as HTMLInputElement).value).toBe(shelfFailure.title);
    fireEvent.click(within(form).getByRole('button', { name: 'Select experts' }));
    const picker = await screen.findByRole('dialog', { name: 'Edit featured shelf', hidden: false });
    expect(await within(picker).findByText(/Expert options failed to load/u)).toBeTruthy();
    listExperts.mockResolvedValueOnce(toPage([expert]));
    fireEvent.click(within(picker).getByRole('button', { name: 'Retry' }));
    await within(picker).findByText('Interface designer');
    fireEvent.click(within(picker).getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Edit featured shelf', hidden: false })).toBeNull());
    expect((within(form).getByLabelText(/^Shelf title/u) as HTMLInputElement).value).toBe(shelfFailure.title);
    fireEvent.click(within(form).getByRole('button', { name: 'Save changes' }));
    await waitFor(() => expect(upsertFeaturedShelf).toHaveBeenCalledTimes(1));
    expect(upsertFeaturedShelf.mock.calls[0]?.[0]).toMatchObject({
      shelfCode: 'collection-existing', title: 'Existing featured shelf',
      members: [{ itemKey: 'removed.expert', sortOrder: 0, installWithCollection: true }],
    });
    expect(await screen.findByText('Expert featured shelf updated.')).toBeTruthy();
  });

  it('deletes an expert team after confirmation', async () => {
    const { service, deleteTeam } = createService();
    render(<AdminExpertsPage service={service} locale="en-US" />);
    fireEvent.click(await screen.findByRole('tab', { name: /Expert teams/u }));
    await screen.findByText('Product review team');

    fireEvent.click(screen.getByRole('button', { name: /More actions/u }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Delete team' }));
    const dialog = await screen.findByRole('alertdialog');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Delete team' }));

    await waitFor(() => expect(deleteTeam).toHaveBeenCalledWith('team-product'));
    expect(await screen.findByText('Expert team deleted.')).toBeTruthy();
  });

  it('imports a public-market expert from the expert-list dialog', async () => {
    const { service, listPublicMarketExperts, importPublicMarketExpert } = createService();
    render(<AdminExpertsPage service={service} locale="en-US" />);
    await screen.findByText('Interface designer');

    fireEvent.click(screen.getByRole('button', { name: 'Import from public market' }));
    const dialog = await screen.findByRole('dialog', { name: 'Import experts from the public market' });
    expect(await within(dialog).findByText('Interface designer')).toBeTruthy();
    expect(within(dialog).getByText('Public view')).toBeTruthy();
    expect(listPublicMarketExperts).toHaveBeenCalledWith(expect.objectContaining({
      page: 1, pageSize: 10, signal: expect.anything(),
    }));

    fireEvent.click(within(dialog).getByRole('button', { name: 'Import' }));
    await waitFor(() => expect(importPublicMarketExpert).toHaveBeenCalledWith('design-ui'));
    expect(await screen.findByText('Expert "Interface designer" was imported from the public market.')).toBeTruthy();
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Import experts from the public market' })).toBeNull());
  });

  it('imports a public-market category from the categories tab dialog', async () => {
    const { service, listPublicMarketCategories, importPublicMarketCategory } = createService();
    render(<AdminExpertsPage service={service} locale="en-US" />);
    await screen.findByText('Interface designer');

    fireEvent.click(screen.getByRole('tab', { name: 'Categories' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Import from public market' }));
    const dialog = await screen.findByRole('dialog', { name: 'Import categories from the public market' });
    expect(await within(dialog).findByText('Design')).toBeTruthy();
    expect(listPublicMarketCategories).toHaveBeenCalledWith(expect.objectContaining({
      page: 1, pageSize: 10, signal: expect.anything(),
    }));

    fireEvent.click(within(dialog).getByRole('button', { name: 'Import' }));
    await waitFor(() => expect(importPublicMarketCategory).toHaveBeenCalledWith('expert-design'));
    expect(await screen.findByText('Category "Design" was imported from the public market.')).toBeTruthy();
  });

  it('imports a public-market featured shelf from the featured tab dialog', async () => {
    const { service, listPublicMarketFeaturedShelves, importPublicMarketFeaturedShelf } = createService();
    render(<AdminExpertsPage service={service} locale="en-US" />);
    await screen.findByText('Interface designer');

    fireEvent.click(document.getElementById('ea-experts-toptab-featured') as HTMLButtonElement);
    await screen.findByText('Featured main');
    fireEvent.click(screen.getByRole('button', { name: 'Import from public market' }));
    const dialog = await screen.findByRole('dialog', { name: 'Import featured shelves from the public market' });
    expect(await within(dialog).findByText('Featured main')).toBeTruthy();
    expect(listPublicMarketFeaturedShelves).toHaveBeenCalledWith(expect.objectContaining({
      page: 1, pageSize: 10, signal: expect.anything(),
    }));

    fireEvent.click(within(dialog).getByRole('button', { name: 'Import' }));
    await waitFor(() => expect(importPublicMarketFeaturedShelf).toHaveBeenCalledWith('collection-main'));
    expect(await screen.findByText('Featured shelf "Featured main" was imported from the public market.')).toBeTruthy();
  });

  it('publishes and unpublishes an expert from its row actions menu', async () => {
    const { service, listPublicMarketExpertPublications, publishPublicMarketExpert, unpublishPublicMarketExpert } = createService();
    render(<AdminExpertsPage service={service} locale="en-US" />);
    await screen.findByText('Interface designer');
    await waitFor(() => expect(listPublicMarketExpertPublications).toHaveBeenCalled());

    const row = screen.getByText('Interface designer').closest('tr') as HTMLElement;
    fireEvent.click(within(row).getByRole('button', { name: 'More actions' }));
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Publish to public market' }));
    await waitFor(() => expect(publishPublicMarketExpert).toHaveBeenCalledWith('design-ui'));
    expect(await screen.findByText('Published to the public market.')).toBeTruthy();
    await waitFor(() => expect(listPublicMarketExpertPublications).toHaveBeenCalledTimes(2));
    await waitFor(() => expect((screen.getByRole('button', { name: 'More actions' }) as HTMLButtonElement).disabled).toBe(false));

    fireEvent.click(screen.getByRole('button', { name: 'More actions' }));
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Unpublish from public market' }));
    await waitFor(() => expect(unpublishPublicMarketExpert).toHaveBeenCalledWith('design-ui'));
    expect(await screen.findByText('Unpublished from the public market.')).toBeTruthy();
    await waitFor(() => expect(listPublicMarketExpertPublications).toHaveBeenCalledTimes(3));
    await waitFor(() => expect((screen.getByRole('button', { name: 'More actions' }) as HTMLButtonElement).disabled).toBe(false));
    fireEvent.click(screen.getByRole('button', { name: 'More actions' }));
    expect(await screen.findByRole('menuitem', { name: 'Publish to public market' })).toBeTruthy();
  });

  it('reports public-market publication errors with localized copy', async () => {
    const { service, publishPublicMarketExpert } = createService();
    publishPublicMarketExpert.mockRejectedValueOnce(new EnterpriseAdminExpertsServiceError(
      'ORGANIZATION_LOGIN_REQUIRED',
      'organization login required',
      new Error('40304'),
    ));
    render(<AdminExpertsPage service={service} locale="en-US" />);
    await screen.findByText('Interface designer');
    const row = screen.getByText('Interface designer').closest('tr') as HTMLElement;
    fireEvent.click(within(row).getByRole('button', { name: 'More actions' }));
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Publish to public market' }));
    await waitFor(() => expect(publishPublicMarketExpert).toHaveBeenCalledWith('design-ui'));
    expect(await screen.findByText('You are signed in with the public view, so nothing can be imported. Switch to an organization login and retry.')).toBeTruthy();
  });

  it('shows the public-market load failure, retries, and renders organization-login rejection honestly', async () => {
    const { service, listPublicMarketExperts, importPublicMarketExpert } = createService();
    listPublicMarketExperts.mockRejectedValueOnce(new Error('unavailable'));
    render(<AdminExpertsPage service={service} locale="en-US" />);
    await screen.findByText('Interface designer');

    fireEvent.click(screen.getByRole('button', { name: 'Import from public market' }));
    const dialog = await screen.findByRole('dialog', { name: 'Import experts from the public market' });
    expect(await within(dialog).findByText('Public experts failed to load')).toBeTruthy();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Retry' }));
    expect(await within(dialog).findByText('Interface designer')).toBeTruthy();

    importPublicMarketExpert.mockRejectedValueOnce(new EnterpriseAdminExpertsServiceError(
      'ORGANIZATION_LOGIN_REQUIRED',
      'organization required',
      new Error('40304'),
    ));
    fireEvent.click(within(dialog).getByRole('button', { name: 'Import' }));
    expect((await within(dialog).findByRole('alert')).textContent).toContain(
      'You are signed in with the public view, so nothing can be imported. Switch to an organization login and retry.',
    );
  });
});
