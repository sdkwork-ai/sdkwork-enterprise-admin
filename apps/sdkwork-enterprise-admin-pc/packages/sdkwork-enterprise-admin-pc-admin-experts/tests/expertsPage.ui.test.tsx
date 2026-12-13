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
} from '../src/services/enterpriseAdminExpertsService.ts';
import { AdminExpertsPage } from '../src/pages/AdminExpertsPage.tsx';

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
}

function toPage(items: readonly EnterpriseExpert[]): EnterpriseAdminExpertsPage {
  return { items, total: items.length, page: 1, pageSize: 20 };
}

function createService(data: ServiceData = {}) {
  const expertRows: readonly EnterpriseExpert[] = data.experts ?? [expert];
  const collectionRows: readonly EnterpriseExpertCollection[] = data.collections ?? [collection, emptyCollection];
  const listExperts = vi.fn(async (): Promise<EnterpriseAdminExpertsPage> => toPage(expertRows));
  const listDivisions = vi.fn(async (): Promise<readonly EnterpriseExpertDivision[]> => [division]);
  const listDivisionCategories = vi.fn(async (): Promise<readonly EnterpriseExpertDivisionCategory[]> => [divisionCategory]);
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
  const updateTeam = vi.fn(async (): Promise<EnterpriseExpertTeam> => team);
  const deleteTeam = vi.fn(async (_teamId: string): Promise<void> => undefined);
  const updateTeamRoles = vi.fn(async (): Promise<EnterpriseExpertTeam> => team);
  const listFeaturedShelves = vi.fn(async (): Promise<readonly EnterpriseExpertShelf[]> => [{
    shelfCode: 'featured-main',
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
  }]);
  const upsertFeaturedShelf = vi.fn(async (_command: Parameters<EnterpriseAdminExpertsService['upsertFeaturedShelf']>[0]): Promise<EnterpriseExpertShelf> => ({
    shelfCode: 'featured-main',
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
  const createExpert = vi.fn(async (command: Parameters<EnterpriseAdminExpertsService['createExpert']>[0]) => ({
    agentId: 'agent.expert.growth-expert-1',
    slug: 'growth-expert-1',
    name: command.name,
    kind: command.kind,
    divisionCode: 'design',
    version: '2',
  }));
  const updateExpertAvatar = vi.fn(async (_agentId: string, _uri: string): Promise<void> => undefined);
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
    retrieveExpert,
    listDivisions,
    listDivisionCategories,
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
    createExpert,
    updateExpertAvatar,
    uploadExpertPackage,
    attachExpertPackage,
    retrieveExpertUsage,
    retrieveExpertDepartmentUsage,
    exportExpertUsage,
  };
  return { service, listExperts, listDivisions, listDivisionCategories, createDivisionCategory, updateDivisionCategory, deleteDivisionCategory, moveDivisionCategory, listTeams, listCollections, retrieveExpert, createTeam, updateTeam, deleteTeam, updateTeamRoles, upsertFeaturedShelf, createExpert, uploadExpertPackage, attachExpertPackage, retrieveExpertUsage, retrieveExpertDepartmentUsage, exportExpertUsage };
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

  it('renders the client preview from the live catalog grouping', async () => {
    const { service, listExperts } = createService();
    render(<AdminExpertsPage service={service} locale="en-US" />);
    await screen.findByText('Interface designer');

    fireEvent.click(screen.getByRole('tab', { name: 'Client preview' }));

    expect(await screen.findByText('Featured main')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Design' }).getAttribute('aria-pressed')).toBe('true');
    await waitFor(() => expect(listExperts).toHaveBeenCalledWith(expect.objectContaining({ divisionCode: 'expert-design', page: 1 })));
    expect(await screen.findByText('Designs interfaces and visual systems.')).toBeTruthy();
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
    fireEvent.change(within(form).getByLabelText(/Category code/u), { target: { value: 'growth' } });
    fireEvent.change(within(form).getByLabelText(/^Category$/u), { target: { value: 'Growth' } });
    fireEvent.click(within(form).getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(createDivisionCategory).toHaveBeenCalledWith(expect.objectContaining({ code: 'growth', name: 'Growth' })));
    expect(await screen.findByText('Category created.')).toBeTruthy();

    // Delete through the confirmation dialog.
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
    const confirm = await screen.findByRole('alertdialog', { name: /Delete category/u });
    fireEvent.click(within(confirm).getByRole('button', { name: 'Delete' }));
    await waitFor(() => expect(deleteDivisionCategory).toHaveBeenCalledWith('design'));
    expect(await screen.findByText('Category deleted.')).toBeTruthy();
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

  it('creates a conversation expert through the shared creation flow', async () => {
    const { service, createExpert, listExperts } = createService();
    render(<AdminExpertsPage service={service} locale="en-US" />);

    fireEvent.click(await screen.findByRole('button', { name: /Upload enterprise expert/u }));
    const dialog = await screen.findByRole('dialog', { name: /Upload enterprise expert/u });
    const next = within(dialog).getByRole('button', { name: 'Next' });
    expect((next as HTMLButtonElement).disabled).toBe(true);

    fireEvent.change(within(dialog).getByLabelText(/Expert name/u), { target: { value: 'Growth expert' } });
    expect((next as HTMLButtonElement).disabled).toBe(true);
    fireEvent.change(within(dialog).getByLabelText(/Expert slug/u), { target: { value: 'growth-expert' } });
    fireEvent.change(within(dialog).getByLabelText(/Category/u), { target: { value: 'design' } });
    expect((next as HTMLButtonElement).disabled).toBe(false);
    fireEvent.click(next);

    await waitFor(() => expect(createExpert).toHaveBeenCalledTimes(1));
    expect(createExpert).toHaveBeenCalledWith(expect.objectContaining({
      name: 'Growth expert',
      slug: 'growth-expert',
      kind: 'conversation',
      divisionCode: 'design',
    }));
    expect(await screen.findByText('Expert Growth expert created.')).toBeTruthy();
    expect(listExperts.mock.calls.length).toBeGreaterThan(1);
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
    fireEvent.change(within(dialog).getByLabelText(/Expert slug/u), { target: { value: 'growth-expert' } });
    fireEvent.change(divisionSelect, { target: { value: 'design' } });
    expect(divisionSelect.value).toBe('design');
    expect((within(dialog).getByRole('button', { name: 'Next' }) as HTMLButtonElement).disabled).toBe(false);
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
    render(<AdminExpertsPage service={service} locale="en-US" />);

    fireEvent.click(await screen.findByRole('button', { name: /Upload enterprise expert/u }));
    const dialog = await screen.findByRole('dialog', { name: /Upload enterprise expert/u });
    fireEvent.click(within(dialog).getByRole('button', { name: /Local-execution expert/u }));
    fireEvent.change(within(dialog).getByLabelText(/Expert slug/u), { target: { value: 'local-expert' } });
    fireEvent.change(within(dialog).getByLabelText(/Expert name/u), { target: { value: 'Local expert' } });
    fireEvent.change(within(dialog).getByLabelText(/Category/u), { target: { value: 'design' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Next' }));

    const packageDialog = await screen.findByRole('dialog', { name: /Upload package/u });
    expect(createExpert).toHaveBeenCalledWith(expect.objectContaining({ kind: 'local-execution', runtimeEngine: 'openclaw' }));
    const fileInput = within(packageDialog).getByLabelText('Select a zip package');
    fireEvent.change(fileInput, {
      target: { files: [new File(['zip-bytes'], 'expert.zip', { type: 'application/zip' })] },
    });
    fireEvent.click(within(packageDialog).getByRole('button', { name: /Upload and finish/u }));

    await waitFor(() => expect(attachExpertPackage).toHaveBeenCalledTimes(1));
    expect(uploadExpertPackage).toHaveBeenCalledWith('agent.expert.growth-expert-1', expect.anything(), expect.anything());
    expect(await screen.findByText('Expert Local expert created.')).toBeTruthy();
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
    expect(screen.getByRole('button', { name: 'Delete team' })).toBeTruthy();
  });

  it('creates an expert team through the service', async () => {
    const { service, createTeam } = createService();
    render(<AdminExpertsPage service={service} locale="en-US" />);
    await screen.findByText('Interface designer');

    fireEvent.click(screen.getByRole('tab', { name: /Expert teams/u }));
    fireEvent.click(await screen.findByRole('button', { name: /New team/u }));
    const dialog = await screen.findByRole('dialog', { name: /New team/u });
    fireEvent.change(within(dialog).getByLabelText(/Team id/u), { target: { value: 'team-growth' } });
    fireEvent.change(within(dialog).getByLabelText(/Team name/u), { target: { value: 'Growth team' } });
    fireEvent.change(within(dialog).getByLabelText('Goal'), { target: { value: 'Grow activation.' } });
    fireEvent.change(within(dialog).getByLabelText(/Delivery requirements/u), { target: { value: 'One plan.' } });
    fireEvent.change(within(dialog).getByLabelText('Expert'), { target: { value: 'design-ui' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(createTeam).toHaveBeenCalledTimes(1));
    const command = createTeam.mock.calls[0]?.[0];
    expect(command).toMatchObject({ teamId: 'team-growth', name: 'Growth team' });
    expect(command?.members).toEqual([expect.objectContaining({ expertSlug: 'design-ui' })]);
    expect(await screen.findByText('Expert team created.')).toBeTruthy();
  });

  it('updates team roles through the roles dialog', async () => {
    const { service, updateTeamRoles } = createService();
    render(<AdminExpertsPage service={service} locale="en-US" />);
    fireEvent.click(await screen.findByRole('tab', { name: /Expert teams/u }));
    await screen.findByText('Product review team');

    fireEvent.click(screen.getByRole('button', { name: 'Edit roles' }));
    const dialog = await screen.findByRole('dialog', { name: /Edit roles/u });
    const input = within(dialog).getByLabelText(/Allowed roles/u);
    fireEvent.change(input, { target: { value: 'org_admin, team_lead' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(updateTeamRoles).toHaveBeenCalledWith('team-product', ['org_admin', 'team_lead'], 'en-US'));
    expect(await screen.findByText('Expert team roles updated.')).toBeTruthy();
  });

  it('creates an expert featured shelf through the bounded picker', async () => {
    const { service, upsertFeaturedShelf } = createService();
    render(<AdminExpertsPage service={service} locale="en-US" />);
    await screen.findByText('Interface designer');

    fireEvent.click(screen.getByRole('tab', { name: 'Featured experts' }));
    expect((await screen.findAllByText('Featured main')).length).toBeGreaterThan(0);

    fireEvent.click(screen.getByRole('button', { name: /Add featured experts/u }));
    const picker = await screen.findByRole('dialog', { name: /Add featured experts/u });
    fireEvent.change(within(picker).getByLabelText(/Shelf title/u), { target: { value: 'Featured main' } });
    fireEvent.change(within(picker).getByLabelText(/Shelf code/u), { target: { value: 'featured-main' } });
    fireEvent.click(within(picker).getAllByRole('checkbox')[0] as HTMLElement);
    expect(within(picker).getByText('Currently 1 featured, up to 20')).toBeTruthy();
    fireEvent.click(within(picker).getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(upsertFeaturedShelf).toHaveBeenCalledTimes(1));
    const command = upsertFeaturedShelf.mock.calls[0]?.[0];
    expect(command).toMatchObject({ shelfCode: 'featured-main', title: 'Featured main', kind: 'collection' });
    expect(command?.members).toEqual([expect.objectContaining({ itemKey: 'agent.expert.design-ui' })]);
    expect(await screen.findByText('Expert featured shelf created.')).toBeTruthy();
  });

  it('deletes an expert team after confirmation', async () => {
    const { service, deleteTeam } = createService();
    render(<AdminExpertsPage service={service} locale="en-US" />);
    fireEvent.click(await screen.findByRole('tab', { name: /Expert teams/u }));
    await screen.findByText('Product review team');

    fireEvent.click(screen.getByRole('button', { name: 'Delete team' }));
    const dialog = await screen.findByRole('alertdialog');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Delete team' }));

    await waitFor(() => expect(deleteTeam).toHaveBeenCalledWith('team-product'));
    expect(await screen.findByText('Expert team deleted.')).toBeTruthy();
  });
});
