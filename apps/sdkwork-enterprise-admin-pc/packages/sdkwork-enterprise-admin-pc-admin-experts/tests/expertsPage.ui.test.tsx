// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type {
  EnterpriseAdminExpertsPage,
  EnterpriseAdminExpertsService,
  EnterpriseExpert,
  EnterpriseExpertDivision,
  EnterpriseExpertPersona,
  EnterpriseExpertTeam,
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

function toPage(items: readonly EnterpriseExpert[]): EnterpriseAdminExpertsPage {
  return { items, total: items.length, page: 1, pageSize: 8 };
}

function createService(initialExperts: readonly EnterpriseExpert[] = [expert]) {
  const listExperts = vi.fn(async (): Promise<EnterpriseAdminExpertsPage> => toPage(initialExperts));
  const listDivisions = vi.fn(async (): Promise<readonly EnterpriseExpertDivision[]> => [division]);
  const listTeams = vi.fn(async (): Promise<readonly EnterpriseExpertTeam[]> => [team]);
  const listPersonas = vi.fn(async (): Promise<readonly EnterpriseExpertPersona[]> => [persona]);
  const service: EnterpriseAdminExpertsService = {
    listExperts,
    listDivisions,
    listTeams,
    listPersonas,
  };
  return { service, listExperts, listDivisions, listTeams };
}

afterEach(cleanup);

describe('expert catalog page', () => {
  it('renders live experts from the injected read-only service', async () => {
    const { service, listDivisions, listTeams } = createService();
    render(<AdminExpertsPage service={service} locale="en-US" />);

    expect(await screen.findByText('🎨 Interface designer')).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Expert market' })).toBeTruthy();
    expect(screen.getByText('design-ui · agent.expert.design-ui')).toBeTruthy();
    expect(screen.getByText('Design')).toBeTruthy();
    expect(screen.getByText('Leader')).toBeTruthy();
    expect(screen.getByText('12,345')).toBeTruthy();
    expect(listDivisions).toHaveBeenCalled();
    expect(listTeams).toHaveBeenCalledWith('en-US', expect.anything());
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

  it('opens an accessible detail drawer with the SDK expert fields and team membership', async () => {
    const { service } = createService();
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

    fireEvent.keyDown(document, { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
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
    const { service } = createService([]);
    render(<AdminExpertsPage service={service} locale="en-US" />);

    expect(await screen.findByText('No experts yet')).toBeTruthy();
    expect(screen.getByText(/Publish the expert catalog/)).toBeTruthy();
  });
});
