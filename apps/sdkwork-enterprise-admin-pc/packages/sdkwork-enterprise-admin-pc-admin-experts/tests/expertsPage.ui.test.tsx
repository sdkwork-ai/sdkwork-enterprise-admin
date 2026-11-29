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
  type EnterpriseExpertPersona,
  type EnterpriseExpertTeam,
} from '../src/services/enterpriseAdminExpertsService.ts';
import { AdminExpertsPage } from '../src/pages/AdminExpertsPage.tsx';

const division: EnterpriseExpertDivision = {
  code: 'expert-design',
  name: 'Design',
  sortOrder: 10,
  expertCount: 1,
};

const team: EnterpriseExpertTeam = {
  teamId: 'team-product',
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
  name: 'Interface designer',
  description: 'Designs interfaces and visual systems.',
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
  return { items, total: items.length, page: 1, pageSize: 8 };
}

function createService(data: ServiceData = {}) {
  const expertRows: readonly EnterpriseExpert[] = data.experts ?? [expert];
  const collectionRows: readonly EnterpriseExpertCollection[] = data.collections ?? [collection, emptyCollection];
  const listExperts = vi.fn(async (): Promise<EnterpriseAdminExpertsPage> => toPage(expertRows));
  const listDivisions = vi.fn(async (): Promise<readonly EnterpriseExpertDivision[]> => [division]);
  const listTeams = vi.fn(async (): Promise<readonly EnterpriseExpertTeam[]> => [team]);
  const listPersonas = vi.fn(async (): Promise<readonly EnterpriseExpertPersona[]> => [persona]);
  const listCollections = vi.fn(async (): Promise<readonly EnterpriseExpertCollection[]> => collectionRows);
  const retrieveExpert = vi.fn(async (): Promise<EnterpriseExpertDetail> => detail);
  const service: EnterpriseAdminExpertsService = {
    listExperts,
    retrieveExpert,
    listDivisions,
    listTeams,
    listPersonas,
    listCollections,
  };
  return { service, listExperts, listDivisions, listTeams, listCollections, retrieveExpert };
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
    const { service, listDivisions, listTeams, listCollections } = createService();
    render(<AdminExpertsPage service={service} locale="en-US" />);

    expect(await screen.findByText('🎨 Interface designer')).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Expert market' })).toBeTruthy();
    expect(screen.getByText('design-ui · agent.expert.design-ui')).toBeTruthy();
    expect(screen.getByText('Design')).toBeTruthy();
    expect(screen.getByText('Leader')).toBeTruthy();
    expect(screen.getByText('12,345')).toBeTruthy();
    expect(listDivisions).toHaveBeenCalled();
    expect(listTeams).toHaveBeenCalledWith('en-US', expect.anything());
    expect(listCollections).toHaveBeenCalledWith('en-US', expect.anything());
  });

  it('debounces keyword search into the server query', async () => {
    const { service, listExperts } = createService();
    render(<AdminExpertsPage service={service} locale="en-US" />);
    await screen.findByText('🎨 Interface designer');

    fireEvent.change(screen.getByLabelText('Search expert name, slug, or tag'), { target: { value: 'design' } });

    await waitFor(
      () => expect(listExperts).toHaveBeenLastCalledWith(expect.objectContaining({ keyword: 'design', page: 1 })),
      { timeout: 3000 },
    );
  });

  it('filters experts by the catalog division code', async () => {
    const { service, listExperts } = createService();
    render(<AdminExpertsPage service={service} locale="en-US" />);
    await screen.findByText('🎨 Interface designer');

    fireEvent.change(screen.getByRole('combobox'), { target: { value: 'expert-design' } });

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
    expect(within(drawer).getByRole('heading', { name: '🎨 Interface designer' })).toBeTruthy();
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

  it('renders curated collections with member buttons that open that expert detail', async () => {
    const { service, listCollections, retrieveExpert } = createService();
    render(<AdminExpertsPage service={service} locale="en-US" />);

    expect(await screen.findByText('Curated collections')).toBeTruthy();
    expect(screen.getByText('Featured experts')).toBeTruthy();
    expect(screen.getByText('Editorial picks for the market.')).toBeTruthy();
    expect(screen.getByText('2 experts')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'API engineer' })).toBeTruthy();
    expect(listCollections).toHaveBeenCalledWith('en-US', expect.anything());

    fireEvent.click(screen.getByRole('button', { name: 'Interface designer' }));

    const drawer = await screen.findByRole('dialog');
    await waitFor(() => expect(retrieveExpert).toHaveBeenCalledWith('design-ui', 'en-US', expect.anything()));
    expect(within(drawer).getByRole('heading', { name: '🎨 Interface designer' })).toBeTruthy();
    expect(await within(drawer).findByText('# Interface designer persona')).toBeTruthy();
  });

  it('renders the empty state of a collection without experts', async () => {
    const { service } = createService({ collections: [emptyCollection] });
    render(<AdminExpertsPage service={service} locale="en-US" />);

    expect(await screen.findByText('Incoming experts')).toBeTruthy();
    expect(screen.getByText('0 experts')).toBeTruthy();
    expect(screen.getByText('This collection lists no expert yet.')).toBeTruthy();
  });

  it('renders the empty collections state when the catalog publishes none', async () => {
    const { service } = createService({ collections: [] });
    render(<AdminExpertsPage service={service} locale="en-US" />);

    expect(await screen.findByText('The Agents module has published no curated collection yet.')).toBeTruthy();
    expect(screen.getByText('0 in the catalog')).toBeTruthy();
  });

  it('reports a collection failure through the catalog error with retry', async () => {
    const { service, listCollections } = createService();
    listCollections.mockRejectedValueOnce(new Error('unavailable'));
    render(<AdminExpertsPage service={service} locale="en-US" />);

    expect(await screen.findByText(/Expert divisions, teams, or collections failed to load/)).toBeTruthy();
    expect(screen.getByText('The curated collections failed to load. Reload the catalog to retry.')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Reload catalog' }));

    expect(await screen.findByText('Featured experts')).toBeTruthy();
    expect(listCollections).toHaveBeenCalledTimes(2);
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

    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toContain('The expert catalog backend route is not available in this deployment.');
    expect(alert.textContent).toContain('Verify the sdkwork-agents backend-admin routes are deployed');
    expect(alert.textContent).not.toContain('The expert does not exist or has been removed.');
  });

  it('shows the failure state and recovers after retry', async () => {
    const { service, listExperts } = createService();
    listExperts.mockRejectedValueOnce(new Error('unavailable'));
    render(<AdminExpertsPage service={service} locale="en-US" />);

    expect(await screen.findByRole('alert')).toHaveProperty(
      'textContent',
      expect.stringContaining('Operation failed'),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));

    expect(await screen.findByText('🎨 Interface designer')).toBeTruthy();
  });

  it('renders the empty state when the catalog has no experts', async () => {
    const { service } = createService({ experts: [] });
    render(<AdminExpertsPage service={service} locale="en-US" />);

    expect(await screen.findByText('No experts yet')).toBeTruthy();
    expect(screen.getByText(/Publish the expert catalog/)).toBeTruthy();
  });
});
