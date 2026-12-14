// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type {
  EnterpriseAdminPluginsPage,
  EnterpriseAdminPluginsService,
  EnterpriseFeaturedShelf,
  EnterprisePlugin,
  EnterprisePluginCategory,
  EnterpriseVisibilityPolicy,
} from '../src/services/enterpriseAdminPluginsService.ts';
import { AdminPluginsPage } from '../src/pages/AdminPluginsPage.tsx';

const category: EnterprisePluginCategory = {
  id: '3',
  uuid: 'cat-uuid-3',
  categoryCode: 'productivity',
  name: 'Productivity',
  description: 'Productivity plugins.',
  nameLocales: {},
  descriptionLocales: {},
  parentId: '0',
  sortOrder: 5,
  iconRef: null,
  tags: ['work'],
  lifecycleStatus: 'active',
  version: '2',
  createdAt: '2026-11-01T09:00:00.000Z',
  updatedAt: '2026-11-20T10:00:00.000Z',
};

const childCategory: EnterprisePluginCategory = {
  ...category,
  id: '4',
  uuid: 'cat-uuid-4',
  categoryCode: 'developer-tools',
  name: 'Developer tools',
  description: 'Developer tooling.',
  sortOrder: 9,
};

const plugin: EnterprisePlugin = {
  id: 'plugin-1',
  uuid: 'uuid-plugin-1',
  pluginKey: 'workflow-assistant',
  name: 'Workflow assistant',
  description: 'Automates workflows.',
  categoryId: '3',
  categoryCode: 'productivity',
  versionLabel: '1.0.0',
  provider: 'sdkwork',
  implementationType: 'sdkwork-native',
  visibility: 'organization',
  tags: ['workflow'],
  allowedRoleCodes: ['org_admin'],
  status: 'active',
  featured: true,
  featuredOrder: 2,
  iconUrl: null,
  usageCount: '12',
  repositoryUrl: 'https://github.com/sdkwork/workflow-assistant',
  starsCount: '8500',
  downloadsCount: '3751218',
  createdAt: '2026-11-01T09:00:00.000Z',
  updatedAt: '2026-11-20T10:00:00.000Z',
};

function toPage(items: readonly EnterprisePlugin[]): EnterpriseAdminPluginsPage {
  return { items, total: items.length, page: 1, pageSize: 20 };
}

function createService(initialItems: readonly EnterprisePlugin[] = [plugin]) {
  const listPlugins = vi.fn(async (): Promise<EnterpriseAdminPluginsPage> => toPage(initialItems));
  const listCategories = vi.fn(async (): Promise<readonly EnterprisePluginCategory[]> => [category, childCategory]);
  const createCategory = vi.fn(async (_command: Parameters<EnterpriseAdminPluginsService['createCategory']>[0]): Promise<EnterprisePluginCategory> => ({ ...category, id: '5', categoryCode: 'automation', name: 'Automation' }));
  const updateCategory = vi.fn(async (_categoryCode: string, _command: Parameters<EnterpriseAdminPluginsService['updateCategory']>[1]): Promise<EnterprisePluginCategory> => category);
  const deleteCategory = vi.fn(async (_categoryCode: string): Promise<void> => undefined);
  const moveCategory = vi.fn(async (_categoryCode: string, _direction: Parameters<EnterpriseAdminPluginsService['moveCategory']>[1]): Promise<void> => undefined);
  const setCategoriesStatus = vi.fn(async (): Promise<{ updatedCount: number; sourceStatus: string; targetStatus: string }> => ({ updatedCount: 2, sourceStatus: 'active', targetStatus: 'disabled' }));
  const createPlugin = vi.fn(async (_command: Parameters<EnterpriseAdminPluginsService['createPlugin']>[0]): Promise<EnterprisePlugin> => ({ ...plugin, id: 'plugin-2' }));
  const updatePlugin = vi.fn(async (_pluginKey: string, _command: Parameters<EnterpriseAdminPluginsService['updatePlugin']>[1]): Promise<EnterprisePlugin> => plugin);
  const deletePlugin = vi.fn(async (_pluginKey: string): Promise<void> => undefined);
  const setPluginsStatus = vi.fn(async (): Promise<{ updatedCount: number; sourceStatus: string; targetStatus: string }> => ({ updatedCount: 4, sourceStatus: 'disabled', targetStatus: 'active' }));
  const listFeaturedShelves = vi.fn(async (): Promise<readonly EnterpriseFeaturedShelf[]> => [{
    shelfCode: 'featured-main',
    scope: 'plugin',
    kind: 'collection',
    title: 'Featured main',
    description: '',
    artworkUrl: null,
    sortOrder: 1,
    items: [{ itemKey: 'workflow-assistant', sortOrder: 0, installWithCollection: true, displayName: null, displayDescription: null }],
  }]);
  const upsertFeaturedShelf = vi.fn(async (_command: Parameters<EnterpriseAdminPluginsService['upsertFeaturedShelf']>[0]): Promise<EnterpriseFeaturedShelf> => ({
    shelfCode: 'featured-main',
    scope: 'plugin',
    kind: 'collection',
    title: 'Featured main',
    description: '',
    artworkUrl: null,
    sortOrder: 1,
    items: [],
  }));
  const deleteFeaturedShelf = vi.fn(async (_shelfCode: string): Promise<void> => undefined);
  const retrieveVisibilityPolicy = vi.fn(async (): Promise<EnterpriseVisibilityPolicy> => ({
    roleRestrictionEnabled: false,
    version: '1',
    updatedAt: '2026-12-01T09:00:00.000Z',
    updatedBy: 'admin-1',
  }));
  const updateVisibilityPolicy = vi.fn(async (_enabled: boolean): Promise<EnterpriseVisibilityPolicy> => ({
    roleRestrictionEnabled: true,
    version: '2',
    updatedAt: '2026-12-02T09:00:00.000Z',
    updatedBy: 'admin-1',
  }));
  const service: EnterpriseAdminPluginsService = {
    listPlugins,
    createPlugin,
    updatePlugin,
    deletePlugin,
    listCategories,
    createCategory,
    updateCategory,
    deleteCategory,
    moveCategory,
    setCategoriesStatus,
    setPluginsStatus,
    listFeaturedShelves,
    upsertFeaturedShelf,
    deleteFeaturedShelf,
    retrieveVisibilityPolicy,
    updateVisibilityPolicy,
  };
  return {
    service,
    listPlugins,
    listCategories,
    createPlugin,
    updatePlugin,
    deletePlugin,
    createCategory,
    updateCategory,
    deleteCategory,
    moveCategory,
    setCategoriesStatus,
    setPluginsStatus,
    upsertFeaturedShelf,
    updateVisibilityPolicy,
  };
}

afterEach(cleanup);

describe('plugins page', () => {
  it('renders live plugins from the injected service', async () => {
    const { service, listCategories } = createService();
    render(<AdminPluginsPage service={service} locale="en-US" />);

    expect(await screen.findByText('Workflow assistant')).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Plugins' })).toBeTruthy();
    const subtitle = screen.getByText('workflow-assistant · Version 1.0.0');
    expect(subtitle).toBeTruthy();
    // Name cell mirrors the experts page identity cell: an enlarged
    // per-plugin avatar beside the name button and key/version line.
    expect(subtitle.closest('.ea-plugins-name')).toBeTruthy();
    expect(subtitle.getAttribute('title')).toBe('workflow-assistant');
    expect(document.querySelector('[data-plugin-key="workflow-assistant"]')).toBeTruthy();
    expect(screen.getAllByText('Enabled').length).toBeGreaterThan(0);
    expect(listCategories).toHaveBeenCalled();
  });

  it('renders catalog plugins with an empty version label without a failure banner', async () => {
    // Registry catalog rows may carry versionLabel: ''; the row must render
    // (with the not-provided placeholder) instead of the operation-failed state.
    const { service } = createService([{ ...plugin, versionLabel: '' }]);
    render(<AdminPluginsPage service={service} locale="en-US" />);

    expect(await screen.findByText('Workflow assistant')).toBeTruthy();
    expect(screen.getByText('workflow-assistant · Not provided')).toBeTruthy();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('debounces keyword search into the server query', async () => {
    const { service, listPlugins } = createService();
    render(<AdminPluginsPage service={service} locale="en-US" />);
    await screen.findByText('Workflow assistant');

    fireEvent.change(screen.getByLabelText('Search name, key, or tag'), { target: { value: 'workflow' } });

    await waitFor(
      () => expect(listPlugins).toHaveBeenLastCalledWith(expect.objectContaining({ keyword: 'workflow', page: 1 })),
      { timeout: 3000 },
    );
  });

  it('creates a plugin through the service', async () => {
    const { service, createPlugin } = createService();
    render(<AdminPluginsPage service={service} locale="en-US" />);
    await screen.findByText('Workflow assistant');

    fireEvent.click(screen.getByRole('button', { name: /New plugin/u }));
    const dialog = await screen.findByRole('dialog', { name: /New plugin/u });
    fireEvent.change(within(dialog).getByLabelText(/Plugin key/u), { target: { value: 'new-plugin' } });
    fireEvent.change(within(dialog).getByLabelText(/Display name/u), { target: { value: 'New plugin' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(createPlugin).toHaveBeenCalledTimes(1));
    expect(createPlugin.mock.calls[0]?.[0]).toMatchObject({ pluginKey: 'new-plugin', name: 'New plugin' });
    expect(await screen.findByText('Plugin created.')).toBeTruthy();
  });

  it('shows form validation instead of dispatching an invalid create', async () => {
    const { service, createPlugin } = createService();
    render(<AdminPluginsPage service={service} locale="en-US" />);
    await screen.findByText('Workflow assistant');

    fireEvent.click(screen.getByRole('button', { name: /New plugin/u }));
    const dialog = await screen.findByRole('dialog', { name: /New plugin/u });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }));

    expect(await within(dialog).findByText('Enter a plugin key.')).toBeTruthy();
    expect(createPlugin).not.toHaveBeenCalled();
  });

  it('updates a plugin through the edit dialog', async () => {
    const { service, updatePlugin } = createService();
    render(<AdminPluginsPage service={service} locale="en-US" />);
    await screen.findByText('Workflow assistant');

    fireEvent.click(screen.getByRole('button', { name: 'Edit' }));
    const dialog = await screen.findByRole('dialog', { name: /Edit plugin/u });
    fireEvent.change(within(dialog).getByLabelText(/Display name/u), { target: { value: 'Workflow assistant v2' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(updatePlugin).toHaveBeenCalledTimes(1));
    expect(updatePlugin.mock.calls[0]?.[0]).toBe('workflow-assistant');
    expect(updatePlugin.mock.calls[0]?.[1]).toMatchObject({ name: 'Workflow assistant v2' });
    expect(await screen.findByText('Plugin updated.')).toBeTruthy();
  });

  it('changes visible roles from the row operation and sends only the grants', async () => {
    const { service, updatePlugin } = createService();
    const roleOptionsPort = {
      listRoleOptions: vi.fn(async () => [
        { code: 'org_admin', label: 'Organization admin' },
        { code: 'org_auditor', label: 'Organization auditor' },
      ]),
    };
    render(<AdminPluginsPage service={service} locale="en-US" roleOptionsPort={roleOptionsPort} />);
    await screen.findByText('Workflow assistant');
    expect(screen.getByText('Specific roles · 1')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Set visible roles' }));
    const dialog = await screen.findByRole('dialog', { name: /Set visible roles/u });
    expect(await within(dialog).findByText(/Catalog role restriction is not enabled yet/u)).toBeTruthy();
    fireEvent.click(within(dialog).getByLabelText(/Organization auditor \(org_auditor\)/u));
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(updatePlugin).toHaveBeenCalledWith('workflow-assistant', { allowedRoleCodes: ['org_admin', 'org_auditor'] }));
  });

  it('confirms plugin deletion through an accessible dialog', async () => {
    const { service, deletePlugin } = createService();
    render(<AdminPluginsPage service={service} locale="en-US" />);
    await screen.findByText('Workflow assistant');

    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
    const dialog = await screen.findByRole('alertdialog');
    expect(within(dialog).getByRole('heading', { name: 'Delete plugin' })).toBeTruthy();

    fireEvent.click(within(dialog).getByRole('button', { name: 'Delete' }));

    await waitFor(() => expect(deletePlugin).toHaveBeenCalledWith('workflow-assistant'));
    expect(await screen.findByText('Plugin deleted.')).toBeTruthy();
  });

  it('shows the failure state and recovers after retry', async () => {
    const { service, listPlugins } = createService();
    listPlugins.mockRejectedValueOnce(new Error('unavailable'));
    render(<AdminPluginsPage service={service} locale="en-US" />);

    // The banner and the table load-failed state both announce as alerts, so
    // assert over the alert set instead of a single ambiguous role query.
    const alerts = await screen.findAllByRole('alert');
    expect(alerts.some((alert) => alert.textContent.includes('Operation failed'))).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));

    expect(await screen.findByText('Workflow assistant')).toBeTruthy();
  });

  it('manages featured shelves from the featured tab with a plugin member through the service', async () => {
    const { service, upsertFeaturedShelf } = createService();
    render(<AdminPluginsPage service={service} locale="en-US" />);
    await screen.findByText('Workflow assistant');

    // The featured tab mirrors the experts featured surface: shelf cards
    // preview on top of the shelf table, then create/edit/delete dialogs.
    fireEvent.click(screen.getByRole('tab', { name: 'Featured plugins' }));
    expect((await screen.findAllByText('Featured main')).length).toBeGreaterThan(0);

    fireEvent.click(screen.getByRole('button', { name: /New shelf/u }));
    const form = await screen.findByRole('dialog', { name: /New shelf/u });
    fireEvent.change(within(form).getByLabelText(/Shelf code/u), { target: { value: 'featured-main' } });
    fireEvent.change(within(form).getByLabelText(/Shelf title/u), { target: { value: 'Featured main' } });
    fireEvent.change(within(form).getByLabelText(/Member plugin/u), { target: { value: 'workflow-assistant' } });
    fireEvent.click(within(form).getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(upsertFeaturedShelf).toHaveBeenCalledTimes(1));
    expect(upsertFeaturedShelf.mock.calls[0]?.[0]).toMatchObject({ shelfCode: 'featured-main', title: 'Featured main' });
    expect(await screen.findByText('Featured shelf created.')).toBeTruthy();
  });

  it('saves the distribution visibility policy from the policies tab', async () => {
    const { service, updateVisibilityPolicy } = createService();
    render(<AdminPluginsPage service={service} locale="en-US" />);
    await screen.findByText('Workflow assistant');

    fireEvent.click(screen.getByRole('tab', { name: 'Distribution policies' }));
    const panel = await screen.findByRole('tabpanel', { name: 'Distribution policies' });
    fireEvent.click(await within(panel).findByLabelText(/Enable role restriction/u));
    fireEvent.click(within(panel).getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(updateVisibilityPolicy).toHaveBeenCalledWith(true));
    expect(await screen.findByText('Visibility policy saved.')).toBeTruthy();
    expect(within(panel).getByText('admin-1')).toBeTruthy();
  });

  it('confirms the tenant-wide bulk enable from the plugin list tab', async () => {
    const { service, setPluginsStatus } = createService();
    render(<AdminPluginsPage service={service} locale="en-US" />);
    await screen.findByText('Workflow assistant');

    const bulkEnable = screen.getByRole('button', { name: 'Enable all disabled plugins' });
    await waitFor(() => expect(bulkEnable.hasAttribute('disabled')).toBe(false));
    fireEvent.click(bulkEnable);
    const confirm = await screen.findByRole('alertdialog');
    fireEvent.click(within(confirm).getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(setPluginsStatus).toHaveBeenCalledWith('active', undefined));
    expect(await screen.findByText('Updated 4 records (disabled → active)')).toBeTruthy();
  });

  it('filters the plugin list by category and jumps from a category row to its plugins', async () => {
    const { service, listPlugins } = createService();
    render(<AdminPluginsPage service={service} locale="en-US" />);
    await screen.findByText('Workflow assistant');
    expect(screen.getByRole('option', { name: 'Productivity' })).toBeTruthy();

    fireEvent.change(screen.getByLabelText(/Plugin category/u), { target: { value: 'productivity' } });
    await waitFor(() => expect(listPlugins).toHaveBeenLastCalledWith(expect.objectContaining({ categoryCode: 'productivity' })));

    fireEvent.click(screen.getByRole('tab', { name: /^Category management/u }));
    expect(await screen.findByText('Developer tools')).toBeTruthy();
    fireEvent.click(screen.getAllByRole('button', { name: 'View plugins' })[0] as HTMLElement);
    await waitFor(() => expect(listPlugins).toHaveBeenLastCalledWith(expect.objectContaining({ categoryCode: 'productivity' })));
    expect(screen.getByRole('tab', { name: /Plugin list/u }).getAttribute('aria-selected')).toBe('true');
  });

  it('creates a category from the category management tab through the service', async () => {
    const { service, createCategory } = createService();
    render(<AdminPluginsPage service={service} locale="en-US" />);
    await screen.findByText('Workflow assistant');

    fireEvent.click(screen.getByRole('tab', { name: /^Category management/u }));
    fireEvent.click(await screen.findByRole('button', { name: /New category/u }));
    const dialog = await screen.findByRole('dialog', { name: /New category/u });
    fireEvent.change(within(dialog).getByLabelText(/Category code/u), { target: { value: 'automation' } });
    fireEvent.change(within(dialog).getByLabelText(/Display name/u), { target: { value: 'Automation' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(createCategory).toHaveBeenCalledTimes(1));
    expect(createCategory.mock.calls[0]?.[0]).toMatchObject({ categoryCode: 'automation', name: 'Automation' });
    expect(await screen.findByText('Category created.')).toBeTruthy();
  });

  it('reorders, deletes, and bulk-disables categories from the category tab', async () => {
    const { service, moveCategory, deleteCategory, setCategoriesStatus, updateCategory } = createService();
    render(<AdminPluginsPage service={service} locale="en-US" />);
    await screen.findByText('Workflow assistant');

    fireEvent.click(screen.getByRole('tab', { name: /^Category management/u }));
    expect(await screen.findByText('Developer tools')).toBeTruthy();

    // Per-row disable flips only this category through the update command.
    fireEvent.click(screen.getAllByRole('button', { name: 'Disable category' })[0] as HTMLElement);
    await waitFor(() => expect(updateCategory).toHaveBeenCalledWith('productivity', { lifecycleStatus: 'disabled' }));
    expect(await screen.findByText('Category updated.')).toBeTruthy();

    // The second sibling can move up; the first row cannot.
    const moveUps = screen.getAllByRole('button', { name: 'Move up' });
    expect((moveUps[0] as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(moveUps[1] as HTMLElement);
    await waitFor(() => expect(moveCategory).toHaveBeenCalledWith('developer-tools', 'up'));
    expect(await screen.findByText('Category reordered.')).toBeTruthy();

    fireEvent.click(screen.getAllByRole('button', { name: 'Delete' })[0] as HTMLElement);
    const confirmDelete = await screen.findByRole('alertdialog');
    expect(within(confirmDelete).getByRole('heading', { name: 'Delete category' })).toBeTruthy();
    fireEvent.click(within(confirmDelete).getByRole('button', { name: 'Delete' }));
    await waitFor(() => expect(deleteCategory).toHaveBeenCalledWith('productivity'));
    expect(await screen.findByText('Category deleted.')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Disable all active categories' }));
    const confirmBulk = await screen.findByRole('alertdialog');
    fireEvent.click(within(confirmBulk).getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(setCategoriesStatus).toHaveBeenCalledWith('disabled'));
    expect(await screen.findByText('Updated 2 records (active → disabled)')).toBeTruthy();
  });

  it('previews the member-facing catalog from the client preview tab', async () => {
    const { service, listPlugins } = createService();
    render(<AdminPluginsPage service={service} locale="en-US" />);
    await screen.findByText('Workflow assistant');

    fireEvent.click(screen.getByRole('tab', { name: 'Client preview' }));
    // The member market anatomy: featured shelves over the popular grid,
    // with usage-sorted cards carrying version, usage, and registry facts.
    expect(await screen.findByText('Popular')).toBeTruthy();
    expect((await screen.findAllByText('Featured main')).length).toBeGreaterThan(0);
    expect(screen.getByText('1 plugins')).toBeTruthy();
    expect(screen.getByText('12 uses')).toBeTruthy();
    expect(screen.getByText('1.0.0')).toBeTruthy();
    expect(screen.getByText('8.5k')).toBeTruthy();
    expect(screen.getByText('3.8M')).toBeTruthy();
    expect(screen.getByLabelText('Open the git repository in a browser').getAttribute('href'))
      .toBe('https://github.com/sdkwork/workflow-assistant');
    await waitFor(() => expect(listPlugins).toHaveBeenLastCalledWith(expect.objectContaining({ page: 1, pageSize: 48 })));

    // The shelf title opens the member list; its install button opens the
    // admin detail for the member plugin (the preview installs nothing).
    fireEvent.click(screen.getByRole('button', { name: 'Open the Featured main list' }));
    const shelfDialog = await screen.findByRole('dialog', { name: 'Featured main' });
    fireEvent.click(within(shelfDialog).getByRole('button', { name: 'Install' }));
    expect(await screen.findByRole('button', { name: 'Edit plugin' })).toBeTruthy();
    const detailDrawer = screen.getByRole('dialog', { name: 'Workflow assistant' });
    fireEvent.click(within(detailDrawer).getAllByRole('button', { name: 'Close' })[0] as HTMLElement);

    fireEvent.click(screen.getByRole('button', { name: 'Productivity' }));
    await waitFor(() => expect(listPlugins).toHaveBeenLastCalledWith(expect.objectContaining({ categoryCode: 'productivity' })));
    expect((await screen.findAllByText('Workflow assistant')).length).toBeGreaterThan(0);
    // A category selection drops the featured shelves, as on the member market.
    expect(screen.queryByText('Featured main')).toBeNull();
  });

  it('ranks loaded plugin usage from the usage statistics tab', async () => {
    const { service } = createService();
    render(<AdminPluginsPage service={service} locale="en-US" />);
    await screen.findByText('Workflow assistant');

    fireEvent.click(screen.getByRole('tab', { name: 'Usage statistics' }));
    expect(await screen.findByText('Loaded 1 of 1 catalog plugins.')).toBeTruthy();
    expect(screen.getByText('Total usage (loaded)')).toBeTruthy();
    expect((await screen.findAllByText('Workflow assistant')).length).toBeGreaterThan(0);
    expect(screen.getAllByText('12').length).toBeGreaterThan(0);
  });

  it('renders the empty state when the service has no plugins', async () => {
    const { service } = createService([]);
    render(<AdminPluginsPage service={service} locale="en-US" />);

    expect(await screen.findByText('No plugins yet')).toBeTruthy();
    expect(screen.getByText(/Create plugins/)).toBeTruthy();
  });
});
