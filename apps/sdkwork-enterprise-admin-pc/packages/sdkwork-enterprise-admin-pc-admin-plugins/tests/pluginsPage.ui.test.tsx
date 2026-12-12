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
  parentId: '0',
  sortOrder: 5,
  iconRef: null,
  tags: ['work'],
  lifecycleStatus: 'active',
  version: '2',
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
  createdAt: '2026-11-01T09:00:00.000Z',
  updatedAt: '2026-11-20T10:00:00.000Z',
};

function toPage(items: readonly EnterprisePlugin[]): EnterpriseAdminPluginsPage {
  return { items, total: items.length, page: 1, pageSize: 20 };
}

function createService(initialItems: readonly EnterprisePlugin[] = [plugin]) {
  const listPlugins = vi.fn(async (): Promise<EnterpriseAdminPluginsPage> => toPage(initialItems));
  const listCategories = vi.fn(async (): Promise<readonly EnterprisePluginCategory[]> => [category]);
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
    expect(screen.getByText('workflow-assistant · Version 1.0.0')).toBeTruthy();
    expect(screen.getAllByText('Enabled').length).toBeGreaterThan(0);
    expect(listCategories).toHaveBeenCalled();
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

    expect(await screen.findByRole('alert')).toHaveProperty(
      'textContent',
      expect.stringContaining('Operation failed'),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));

    expect(await screen.findByText('Workflow assistant')).toBeTruthy();
  });

  it('creates a featured shelf with a plugin member through the service', async () => {
    const { service, upsertFeaturedShelf } = createService();
    render(<AdminPluginsPage service={service} locale="en-US" />);
    await screen.findByText('Workflow assistant');

    fireEvent.click(screen.getByRole('button', { name: 'Featured shelves' }));
    const manager = await screen.findByRole('dialog', { name: /Featured shelves/u });
    expect(await within(manager).findByText('Featured main')).toBeTruthy();

    fireEvent.click(within(manager).getByRole('button', { name: /New shelf/u }));
    const form = await screen.findByRole('dialog', { name: /New shelf/u });
    fireEvent.change(within(form).getByLabelText(/Shelf code/u), { target: { value: 'featured-main' } });
    fireEvent.change(within(form).getByLabelText(/Shelf title/u), { target: { value: 'Featured main' } });
    fireEvent.change(within(form).getByLabelText(/Member plugin/u), { target: { value: 'workflow-assistant' } });
    fireEvent.click(within(form).getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(upsertFeaturedShelf).toHaveBeenCalledTimes(1));
    expect(upsertFeaturedShelf.mock.calls[0]?.[0]).toMatchObject({ shelfCode: 'featured-main', title: 'Featured main' });
    expect(await screen.findByText('Featured shelf created.')).toBeTruthy();
  });

  it('saves the visibility policy and confirms the tenant-wide bulk enable', async () => {
    const { service, updateVisibilityPolicy, setPluginsStatus } = createService();
    render(<AdminPluginsPage service={service} locale="en-US" />);
    await screen.findByText('Workflow assistant');

    fireEvent.click(screen.getByRole('button', { name: 'Visibility policy' }));
    const dialog = await screen.findByRole('dialog', { name: /Plugin visibility policy/u });
    fireEvent.click(await within(dialog).findByLabelText(/Enable role restriction/u));
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(updateVisibilityPolicy).toHaveBeenCalledWith(true));
    expect(await screen.findByText('Visibility policy saved.')).toBeTruthy();

    const bulkEnable = screen.getByRole('button', { name: 'Enable all disabled plugins' });
    await waitFor(() => expect(bulkEnable.hasAttribute('disabled')).toBe(false));
    fireEvent.click(bulkEnable);
    const confirm = await screen.findByRole('alertdialog');
    fireEvent.click(within(confirm).getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(setPluginsStatus).toHaveBeenCalledWith('active', undefined));
    expect(await screen.findByText('Updated 4 records (disabled → active)')).toBeTruthy();
  });

  it('offers platform categories read-only: filter options without a category manager', async () => {
    const { service, listPlugins } = createService();
    render(<AdminPluginsPage service={service} locale="en-US" />);
    await screen.findByText('Workflow assistant');

    // Categories are platform-owned taxonomy: the enterprise page lists them
    // for filtering/selection but exposes no category administration.
    expect(screen.queryByRole('button', { name: 'Manage categories' })).toBeNull();
    expect(screen.getByRole('option', { name: 'Productivity' })).toBeTruthy();

    fireEvent.change(screen.getByLabelText(/Plugin category/u), { target: { value: 'productivity' } });
    await waitFor(() => expect(listPlugins).toHaveBeenLastCalledWith(expect.objectContaining({ categoryCode: 'productivity' })));
  });

  it('renders the empty state when the service has no plugins', async () => {
    const { service } = createService([]);
    render(<AdminPluginsPage service={service} locale="en-US" />);

    expect(await screen.findByText('No plugins yet')).toBeTruthy();
    expect(screen.getByText(/Create plugins/)).toBeTruthy();
  });
});
