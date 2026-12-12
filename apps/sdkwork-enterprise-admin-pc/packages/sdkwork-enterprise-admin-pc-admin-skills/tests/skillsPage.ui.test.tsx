// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type {
  EnterpriseAdminSkillsPage,
  EnterpriseAdminSkillsService,
  EnterpriseFeaturedShelf,
  EnterpriseSkillArtifact,
  EnterpriseSkillCapability,
  EnterpriseSkillCategory,
  EnterpriseSkillPackage,
  EnterpriseSkillPackageStatus,
  EnterpriseVisibilityPolicy,
} from '../src/services/enterpriseAdminSkillsService.ts';
import { AdminSkillsPage } from '../src/pages/AdminSkillsPage.tsx';

const category: EnterpriseSkillCategory = {
  id: 'category-1',
  code: 'automation',
  name: 'Automation',
  description: 'Automation skills',
  categoryType: 'skill_market',
  parentId: null,
  sortOrder: 1,
  tags: ['auto'],
  visible: true,
  active: true,
  version: '3',
};

const capability: EnterpriseSkillCapability = {
  id: 'capability-1',
  capabilityKey: 'search.web',
  name: 'Web search',
  description: 'Searches the web.',
  riskLevel: 'standard',
  active: true,
  version: '2',
  createdAt: '2026-11-01T09:00:00.000Z',
  updatedAt: '2026-11-20T10:00:00.000Z',
};

const skillPackage: EnterpriseSkillPackage = {
  id: 'package-1',
  code: 'workflow-assistant',
  skillKey: 'skill.workflow-assistant',
  packageKey: 'workflow-assistant',
  name: 'Workflow assistant',
  summary: 'Automates recurring workflows.',
  description: 'Long description.',
  categories: ['automation'],
  tags: ['workflow'],
  allowedRoleCodes: ['admin'],
  status: 'active',
  visibility: 'organization',
  featured: true,
  sortWeight: 20,
  version: '7',
  ownerUserId: 'user-1',
  createdAt: '2026-11-01T09:00:00.000Z',
  updatedAt: '2026-11-20T10:00:00.000Z',
};

function toPage(items: readonly EnterpriseSkillPackage[]): EnterpriseAdminSkillsPage {
  return { items, total: items.length, page: 1, pageSize: 20 };
}

function createService(initialItems: readonly EnterpriseSkillPackage[] = [skillPackage]) {
  const listPackages = vi.fn(async (): Promise<EnterpriseAdminSkillsPage> => toPage(initialItems));
  const listCategories = vi.fn(async (): Promise<readonly EnterpriseSkillCategory[]> => [category]);
  const listArtifacts = vi.fn(async (): Promise<readonly EnterpriseSkillArtifact[]> => []);
  const updatePackageStatus = vi.fn(
    async (_packageId: string, status: EnterpriseSkillPackageStatus): Promise<EnterpriseSkillPackage> => ({
      ...skillPackage,
      status,
    }),
  );
  const deletePackage = vi.fn(async (_packageId: string): Promise<void> => undefined);
  const retrievePackage = vi.fn(async (_packageId: string, _signal?: AbortSignal): Promise<EnterpriseSkillPackage> => skillPackage);
  const createPackage = vi.fn(async (_command: Parameters<EnterpriseAdminSkillsService['createPackage']>[0]): Promise<EnterpriseSkillPackage> => ({ ...skillPackage, id: 'package-2' }));
  const updatePackage = vi.fn(async (_packageId: string, _command: Parameters<EnterpriseAdminSkillsService['updatePackage']>[1]): Promise<EnterpriseSkillPackage> => skillPackage);
  const retrieveCategory = vi.fn(async (): Promise<EnterpriseSkillCategory> => category);
  const listCapabilities = vi.fn(async (): Promise<readonly EnterpriseSkillCapability[]> => [capability]);
  const retrieveCapability = vi.fn(async (): Promise<EnterpriseSkillCapability> => capability);
  const createCapability = vi.fn(async (): Promise<EnterpriseSkillCapability> => capability);
  const updateCapability = vi.fn(async (): Promise<EnterpriseSkillCapability> => capability);
  const createArtifact = vi.fn(async (_packageId: string, _command: Parameters<EnterpriseAdminSkillsService['createArtifact']>[1]): Promise<EnterpriseSkillArtifact> => ({
    id: 'artifact-2',
    versionLabel: '1.2.0',
    invocationKind: 'local-workflow',
    entrypoint: 'main.skill.md',
    status: 'draft',
    capabilityKeys: [],
    publishedAt: null,
    createdAt: '2026-12-01T09:00:00.000Z',
  }));
  const setPackagesStatus = vi.fn(async (): Promise<{ updatedCount: number; sourceStatus: string; targetStatus: string }> => ({ updatedCount: 3, sourceStatus: 'disabled', targetStatus: 'active' }));
  const listFeaturedShelves = vi.fn(async (): Promise<readonly EnterpriseFeaturedShelf[]> => [{
    shelfCode: 'featured-main',
    scope: 'skill',
    kind: 'collection',
    title: 'Featured main',
    description: '',
    artworkUrl: null,
    sortOrder: 1,
    visibility: 'organization',
    allowedRoleCodes: [],
    items: [{ itemKey: 'workflow-assistant', sortOrder: 0, installWithCollection: true, displayName: null, displayDescription: null }],
  }]);
  const upsertFeaturedShelf = vi.fn(async (_command: Parameters<EnterpriseAdminSkillsService['upsertFeaturedShelf']>[0]): Promise<EnterpriseFeaturedShelf> => ({
    shelfCode: 'featured-main',
    scope: 'skill',
    kind: 'collection',
    title: 'Featured main',
    description: '',
    artworkUrl: null,
    sortOrder: 1,
    visibility: 'organization',
    allowedRoleCodes: [],
    items: [],
  }));
  const deleteFeaturedShelf = vi.fn(async (_shelfCode: string): Promise<void> => undefined);
  const retrieveVisibilityPolicy = vi.fn(async (): Promise<EnterpriseVisibilityPolicy> => ({
    roleRestrictionEnabled: false,
    version: '1',
    updatedAt: '2026-12-01T09:00:00.000Z',
    updatedBy: 'admin-1',
  }));
  const updateVisibilityPolicy = vi.fn(async (): Promise<EnterpriseVisibilityPolicy> => ({
    roleRestrictionEnabled: true,
    version: '2',
    updatedAt: '2026-12-02T09:00:00.000Z',
    updatedBy: 'admin-1',
  }));
  const service: EnterpriseAdminSkillsService = {
    listPackages,
    retrievePackage,
    createPackage,
    updatePackage,
    listCategories,
    retrieveCategory,
    listCapabilities,
    retrieveCapability,
    createCapability,
    updateCapability,
    listArtifacts,
    createArtifact,
    updatePackageStatus,
    deletePackage,
    setPackagesStatus,
    listFeaturedShelves,
    upsertFeaturedShelf,
    deleteFeaturedShelf,
    retrieveVisibilityPolicy,
    updateVisibilityPolicy,
  };
  return {
    service,
    listPackages,
    listCategories,
    updatePackageStatus,
    deletePackage,
    createPackage,
    updatePackage,
    createCapability,
    updateCapability,
    createArtifact,
    setPackagesStatus,
    listFeaturedShelves,
    upsertFeaturedShelf,
    deleteFeaturedShelf,
    updateVisibilityPolicy,
  };
}

afterEach(cleanup);

describe('skill packages page', () => {
  it('renders live skill packages from the injected service', async () => {
    const { service, listCategories } = createService();
    render(<AdminSkillsPage service={service} locale="en-US" />);

    expect(await screen.findByText('Workflow assistant')).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Skill packages' })).toBeTruthy();
    expect(screen.getByText('Code workflow-assistant')).toBeTruthy();
    // The optimistic-concurrency version is an internal token, never a user-facing label.
    expect(screen.queryByText(/Version 7/u)).toBeNull();
    expect(screen.getByText('Code workflow-assistant').closest('.ea-table-title')).toBeTruthy();
    expect(screen.getByText('Enabled')).toBeTruthy();
    expect(screen.getByText('Organization')).toBeTruthy();
    expect(listCategories).toHaveBeenCalled();
  });

  it('debounces keyword search into the server query', async () => {
    const { service, listPackages } = createService();
    render(<AdminSkillsPage service={service} locale="en-US" />);
    await screen.findByText('Workflow assistant');

    fireEvent.change(screen.getByLabelText('Search name, code, or tag'), { target: { value: 'workflow' } });

    await waitFor(
      () => expect(listPackages).toHaveBeenLastCalledWith(expect.objectContaining({ keyword: 'workflow', page: 1 })),
      { timeout: 3000 },
    );
  });

  it('filters packages by category code', async () => {
    const { service, listPackages } = createService();
    render(<AdminSkillsPage service={service} locale="en-US" />);
    await screen.findByText('Workflow assistant');

    fireEvent.change(screen.getByLabelText('Skill category'), { target: { value: 'automation' } });

    await waitFor(
      () => expect(listPackages).toHaveBeenLastCalledWith(expect.objectContaining({ categoryCode: 'automation', page: 1 })),
      { timeout: 3000 },
    );
  });

  it('disables an active package through the service and refreshes the list', async () => {
    const { service, listPackages, updatePackageStatus } = createService();
    render(<AdminSkillsPage service={service} locale="en-US" />);

    fireEvent.click(await screen.findByRole('button', { name: 'Disable' }));

    await waitFor(() => expect(updatePackageStatus).toHaveBeenCalledWith('package-1', 'disabled'));
    expect(await screen.findByText('Skill package disabled.')).toBeTruthy();
    await waitFor(() => expect(listPackages.mock.calls.length).toBeGreaterThan(1));
  });

  it('confirms package deletion through an accessible dialog', async () => {
    const { service, deletePackage } = createService();
    render(<AdminSkillsPage service={service} locale="en-US" />);

    fireEvent.click(await screen.findByRole('button', { name: 'Delete' }));
    const dialog = await screen.findByRole('alertdialog');
    expect(within(dialog).getByRole('heading', { name: 'Delete skill package' })).toBeTruthy();

    fireEvent.click(within(dialog).getByRole('button', { name: 'Delete' }));

    await waitFor(() => expect(deletePackage).toHaveBeenCalledWith('package-1'));
    expect(await screen.findByText('Skill package deleted.')).toBeTruthy();
  });

  it('keeps the delete dialog open until confirmation', async () => {
    const { service, deletePackage } = createService();
    render(<AdminSkillsPage service={service} locale="en-US" />);

    fireEvent.click(await screen.findByRole('button', { name: 'Delete' }));
    const dialog = await screen.findByRole('alertdialog');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));

    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
    expect(deletePackage).not.toHaveBeenCalled();
  });

  it('shows the failure state and recovers after retry', async () => {
    const { service, listPackages } = createService();
    listPackages.mockRejectedValueOnce(new Error('unavailable'));
    render(<AdminSkillsPage service={service} locale="en-US" />);

    expect(await screen.findByRole('alert')).toHaveProperty(
      'textContent',
      expect.stringContaining('Operation failed'),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));

    expect(await screen.findByText('Workflow assistant')).toBeTruthy();
  });

  it('renders the empty state when the service has no packages', async () => {
    const { service } = createService([]);
    render(<AdminSkillsPage service={service} locale="en-US" />);

    expect(await screen.findByText('No skill packages yet')).toBeTruthy();
    expect(screen.getByText(/Publish skill packages/)).toBeTruthy();
  });

  it('creates a skill package with its initial artifact through the service', async () => {
    const { service, createPackage } = createService();
    render(<AdminSkillsPage service={service} locale="en-US" />);
    await screen.findByText('Workflow assistant');

    fireEvent.click(screen.getByRole('button', { name: /New skill package/u }));
    const dialog = await screen.findByRole('dialog', { name: /New skill package/u });
    fireEvent.change(within(dialog).getByLabelText(/Skill key/u), { target: { value: 'skill.new-one' } });
    fireEvent.change(within(dialog).getByLabelText(/^Code$/u), { target: { value: 'new-one' } });
    fireEvent.change(within(dialog).getByLabelText(/Display name/u), { target: { value: 'New one' } });
    fireEvent.change(within(dialog).getByLabelText(/Version label/u), { target: { value: '1.0.0' } });
    fireEvent.change(within(dialog).getByLabelText(/Entrypoint/u), { target: { value: 'main.skill.md' } });
    fireEvent.change(within(dialog).getByLabelText(/Drive URI/u), { target: { value: 'drive://spaces/space-1/nodes/folder-1' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(createPackage).toHaveBeenCalledTimes(1));
    const command = createPackage.mock.calls[0]?.[0];
    expect(command).toMatchObject({ skillKey: 'skill.new-one', code: 'new-one' });
    expect(command?.initialArtifact.source).toMatchObject({ kind: 'drive_directory' });
    expect(await screen.findByText('Skill package created.')).toBeTruthy();
  });

  it('selects skill package categories through the dropdown selector', async () => {
    const { service, createPackage } = createService();
    render(<AdminSkillsPage service={service} locale="en-US" />);
    await screen.findByText('Workflow assistant');

    fireEvent.click(screen.getByRole('button', { name: /New skill package/u }));
    const dialog = await screen.findByRole('dialog', { name: /New skill package/u });
    fireEvent.change(within(dialog).getByLabelText(/Skill key/u), { target: { value: 'skill.new-one' } });
    fireEvent.change(within(dialog).getByLabelText(/^Code$/u), { target: { value: 'new-one' } });
    fireEvent.change(within(dialog).getByLabelText(/Display name/u), { target: { value: 'New one' } });
    fireEvent.change(within(dialog).getByLabelText(/Version label/u), { target: { value: '1.0.0' } });
    fireEvent.change(within(dialog).getByLabelText(/Entrypoint/u), { target: { value: 'main.skill.md' } });
    fireEvent.change(within(dialog).getByLabelText(/Drive URI/u), { target: { value: 'drive://spaces/space-1/nodes/folder-1' } });

    fireEvent.click(within(dialog).getByRole('button', { name: 'Categories' }));
    const option = within(dialog).getByRole('option', { name: /Automation/u });
    expect(option.getAttribute('aria-selected')).toBe('false');
    fireEvent.click(within(option).getByLabelText(/Automation/u));
    expect(option.getAttribute('aria-selected')).toBe('true');
    expect(within(dialog).getByRole('button', { name: 'Remove category Automation' })).toBeTruthy();

    fireEvent.click(within(dialog).getByRole('button', { name: 'Remove category Automation' }));
    expect(within(dialog).queryByRole('button', { name: 'Remove category Automation' })).toBeNull();

    const trigger = within(dialog).getByRole('button', { name: 'Categories' });
    if (trigger.getAttribute('aria-expanded') === 'false') {
      fireEvent.click(trigger);
    }
    const reopenedOption = within(dialog).getByRole('option', { name: /Automation/u });
    fireEvent.click(within(reopenedOption).getByLabelText(/Automation/u));

    fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(createPackage).toHaveBeenCalledTimes(1));
    expect(createPackage.mock.calls[0]?.[0]).toMatchObject({ categories: ['automation'] });
    expect(await screen.findByText('Skill package created.')).toBeTruthy();
  });

  it('shows form validation instead of dispatching an invalid create', async () => {
    const { service, createPackage } = createService();
    render(<AdminSkillsPage service={service} locale="en-US" />);
    await screen.findByText('Workflow assistant');

    fireEvent.click(screen.getByRole('button', { name: /New skill package/u }));
    const dialog = await screen.findByRole('dialog', { name: /New skill package/u });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }));

    expect(await within(dialog).findByText('Enter a skill key.')).toBeTruthy();
    expect(createPackage).not.toHaveBeenCalled();
  });

  it('updates a package through the edit dialog', async () => {
    const { service, updatePackage } = createService();
    render(<AdminSkillsPage service={service} locale="en-US" />);
    await screen.findByText('Workflow assistant');

    fireEvent.click(screen.getByRole('button', { name: 'Edit' }));
    const dialog = await screen.findByRole('dialog', { name: /Edit skill package/u });
    fireEvent.change(within(dialog).getByLabelText(/Display name/u), { target: { value: 'Workflow assistant v2' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(updatePackage).toHaveBeenCalledTimes(1));
    expect(updatePackage.mock.calls[0]?.[0]).toBe('package-1');
    expect(updatePackage.mock.calls[0]?.[1]).toMatchObject({ displayName: 'Workflow assistant v2' });
    expect(await screen.findByText('Skill package updated.')).toBeTruthy();
  });

  it('creates an artifact from the detail drawer', async () => {
    const { service, createArtifact } = createService();
    render(<AdminSkillsPage service={service} locale="en-US" />);
    await screen.findByText('Workflow assistant');

    fireEvent.click(screen.getByRole('button', { name: /Workflow assistant/u }));
    const drawer = await screen.findByRole('dialog', { name: /Workflow assistant/u });
    fireEvent.click(within(drawer).getByRole('button', { name: /Add artifact/u }));
    const dialog = await screen.findByRole('dialog', { name: /Add artifact/u });
    fireEvent.change(within(dialog).getByLabelText(/Version label/u), { target: { value: '1.2.0' } });
    fireEvent.change(within(dialog).getByLabelText(/Entrypoint/u), { target: { value: 'main.skill.md' } });
    fireEvent.change(within(dialog).getByLabelText(/Drive URI/u), { target: { value: 'drive://spaces/space-1/nodes/folder-1' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(createArtifact).toHaveBeenCalledTimes(1));
    expect(createArtifact.mock.calls[0]?.[0]).toBe('package-1');
    expect(await screen.findByText('Artifact created.')).toBeTruthy();
  });

  it('manages capabilities through the capabilities dialog', async () => {
    const { service, createCapability } = createService();
    render(<AdminSkillsPage service={service} locale="en-US" />);
    await screen.findByText('Workflow assistant');

    fireEvent.click(screen.getByRole('button', { name: 'Manage capabilities' }));
    const manager = await screen.findByRole('dialog', { name: /Manage capabilities/u });
    expect(await within(manager).findByText('Web search')).toBeTruthy();

    fireEvent.click(within(manager).getByRole('button', { name: /New capability/u }));
    const form = await screen.findByRole('dialog', { name: /New capability/u });
    fireEvent.change(within(form).getByLabelText(/Capability key/u), { target: { value: 'search.web' } });
    fireEvent.change(within(form).getByLabelText(/Display name/u), { target: { value: 'Web search' } });
    fireEvent.click(within(form).getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(createCapability).toHaveBeenCalledTimes(1));
    expect(await screen.findByText('Skill capability created.')).toBeTruthy();
  });

  it('creates a featured shelf with a package member through the service', async () => {
    const { service, upsertFeaturedShelf } = createService();
    render(<AdminSkillsPage service={service} locale="en-US" />);
    await screen.findByText('Workflow assistant');

    fireEvent.click(screen.getByRole('button', { name: 'Featured shelves' }));
    const manager = await screen.findByRole('dialog', { name: /Featured shelves/u });
    expect(await within(manager).findByText('Featured main')).toBeTruthy();

    fireEvent.click(within(manager).getByRole('button', { name: /New shelf/u }));
    const form = await screen.findByRole('dialog', { name: /New shelf/u });
    fireEvent.change(within(form).getByLabelText(/Shelf code/u), { target: { value: 'featured-main' } });
    fireEvent.change(within(form).getByLabelText(/Shelf title/u), { target: { value: 'Featured main' } });
    fireEvent.change(within(form).getByLabelText(/Member skill package/u), { target: { value: 'workflow-assistant' } });
    fireEvent.click(within(form).getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(upsertFeaturedShelf).toHaveBeenCalledTimes(1));
    const command = upsertFeaturedShelf.mock.calls[0]?.[0];
    expect(command).toMatchObject({ shelfCode: 'featured-main', title: 'Featured main' });
    expect(command?.members).toEqual([expect.objectContaining({ itemKey: 'workflow-assistant' })]);
    expect(await screen.findByText('Featured shelf created.')).toBeTruthy();
  });

  it('saves the visibility policy through the service', async () => {
    const { service, updateVisibilityPolicy } = createService();
    render(<AdminSkillsPage service={service} locale="en-US" />);
    await screen.findByText('Workflow assistant');

    fireEvent.click(screen.getByRole('button', { name: 'Visibility policy' }));
    const dialog = await screen.findByRole('dialog', { name: /Skill visibility policy/u });
    const checkbox = await within(dialog).findByLabelText(/Enable role restriction/u);
    fireEvent.click(checkbox);
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(updateVisibilityPolicy).toHaveBeenCalledWith(true));
    expect(await screen.findByText('Visibility policy saved.')).toBeTruthy();
  });

  it('confirms the tenant-wide bulk enable and reports the affected count', async () => {
    const { service, setPackagesStatus } = createService();
    render(<AdminSkillsPage service={service} locale="en-US" />);
    await screen.findByText('Workflow assistant');

    fireEvent.click(screen.getByRole('button', { name: 'Enable all disabled skills' }));
    const dialog = await screen.findByRole('alertdialog');
    expect(within(dialog).getByText(/every skill package of the current tenant/u)).toBeTruthy();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(setPackagesStatus).toHaveBeenCalledWith('active'));
    expect(await screen.findByText('Updated 3 records (disabled → active)')).toBeTruthy();
  });

  it('offers platform categories read-only: filter options without a category manager', async () => {
    const { service, listPackages } = createService();
    render(<AdminSkillsPage service={service} locale="en-US" />);
    await screen.findByText('Workflow assistant');

    // Categories are platform-owned taxonomy: the enterprise page lists them
    // for filtering/selection but exposes no category administration.
    expect(screen.queryByRole('button', { name: 'Manage categories' })).toBeNull();
    expect(screen.getByRole('option', { name: 'Automation' })).toBeTruthy();

    fireEvent.change(screen.getByLabelText('Skill category'), { target: { value: 'automation' } });
    await waitFor(() => expect(listPackages).toHaveBeenLastCalledWith(expect.objectContaining({ categoryCode: 'automation', page: 1 })));
  });
});
