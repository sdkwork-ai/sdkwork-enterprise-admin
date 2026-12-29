// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type {
  EnterpriseAdminPluginsPage,
  EnterpriseAdminPluginsService,
  EnterpriseFeaturedShelf,
  EnterprisePlugin,
  EnterprisePluginCategory,
  EnterprisePluginSummary,
  EnterprisePublicMarketCategoriesPage,
  EnterprisePublicMarketFeaturedShelvesPage,
  EnterprisePublicPluginsPage,
  EnterpriseVisibilityPolicy,
} from '../src/services/enterpriseAdminPluginsService.ts';
import { EnterpriseAdminPluginsServiceError } from '../src/services/enterpriseAdminPluginsService.ts';
import { AdminPluginsPage } from '../src/pages/AdminPluginsPage.tsx';
import { createStoredZipArchive } from '@sdkwork/enterprise-admin-pc-ui';
import { sha256HexOfBytes, type DriveUploadPort } from '@sdkwork/enterprise-admin-pc-core';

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
  source: { kind: 'git', repositoryUrl: 'https://github.com/sdkwork/workflow-assistant.git', repositoryPath: 'plugins/workflow-assistant' },
  starsCount: '8500',
  downloadsCount: '3751218',
  createdAt: '2026-11-01T09:00:00.000Z',
  updatedAt: '2026-11-20T10:00:00.000Z',
};

function toPage(items: readonly EnterprisePlugin[]): EnterpriseAdminPluginsPage {
  return { items, total: items.length, page: 1, pageSize: 20 };
}

const uploadedArchiveNode = {
  uploadItemId: 'upload-item-1',
  uploadSessionId: 'upload-session-1',
  nodeId: 'node-upload-1',
  spaceId: 'space-1',
} as const;

function createFakeDriveUploadPort() {
  return {
    uploadAttachment: vi.fn(async (
      _input: Parameters<DriveUploadPort['uploadAttachment']>[0],
      _options?: Parameters<DriveUploadPort['uploadAttachment']>[1],
    ) => uploadedArchiveNode),
  } satisfies DriveUploadPort;
}

async function fileSha256(file: File): Promise<string> {
  return sha256HexOfBytes(new Uint8Array(await file.arrayBuffer()));
}

function createService(initialItems: readonly EnterprisePlugin[] = [plugin], initialPublishedKeys: readonly string[] = []) {
  const listPlugins = vi.fn(async (): Promise<EnterpriseAdminPluginsPage> => toPage(initialItems));
  const retrievePluginSummary = vi.fn(async (): Promise<EnterprisePluginSummary> => ({
    total: 57,
    active: 31,
    draft: 4,
    featured: 9,
  }));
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
  const publicPlugin = { ...plugin, pluginKey: 'public-plugin', name: 'Public plugin', sourceScope: 'tenant' as const };
  const publicCategory = { ...category, categoryCode: 'public-category', name: 'Public category', sourceScope: 'tenant' as const };
  const publicShelf = {
    shelfCode: 'public-shelf',
    scope: 'plugin',
    kind: 'collection' as const,
    title: 'Public shelf',
    description: '',
    artworkUrl: null,
    sortOrder: 1,
    items: [],
    sourceScope: 'tenant' as const,
  };
  const listPublicMarketPlugins = vi.fn(async (): Promise<EnterprisePublicPluginsPage> => ({
    items: [publicPlugin],
    total: 1,
    page: 1,
    pageSize: 10,
  }));
  const importPublicMarketPlugin = vi.fn(async (_pluginKey: string): Promise<EnterprisePlugin> => ({
    ...plugin,
    id: 'plugin-public-imported',
    pluginKey: 'public-plugin',
    name: 'Public plugin',
  }));
  let publishedPluginKeys: string[] = [...initialPublishedKeys];
  const listPublishedPublicMarketPluginKeys = vi.fn(async (): Promise<readonly string[]> => [...publishedPluginKeys]);
  const publishPluginToPublicMarket = vi.fn(async (pluginKey: string): Promise<void> => {
    if (!publishedPluginKeys.includes(pluginKey)) publishedPluginKeys = [...publishedPluginKeys, pluginKey];
  });
  const unpublishPluginFromPublicMarket = vi.fn(async (pluginKey: string): Promise<void> => {
    publishedPluginKeys = publishedPluginKeys.filter((entry) => entry !== pluginKey);
  });
  const listPublicMarketCategories = vi.fn(async (): Promise<EnterprisePublicMarketCategoriesPage> => ({
    items: [publicCategory],
    total: 1,
    page: 1,
    pageSize: 10,
  }));
  const importPublicMarketCategory = vi.fn(async (_categoryCode: string): Promise<EnterprisePluginCategory> => ({ ...category, id: 'category-public-imported' }));
  const listPublicMarketFeaturedShelves = vi.fn(async (): Promise<EnterprisePublicMarketFeaturedShelvesPage> => ({
    items: [publicShelf],
    total: 1,
    page: 1,
    pageSize: 10,
  }));
  const importPublicMarketFeaturedShelf = vi.fn(async (_shelfCode: string): Promise<EnterpriseFeaturedShelf> => ({
    shelfCode: 'public-shelf',
    scope: 'plugin',
    kind: 'collection',
    title: 'Public shelf',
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
    retrievePluginSummary,
    listCategoryTemplates: vi.fn(async () => ({
      catalogVersion: '2026.12.1',
      updatedAt: '2026-12-25T00:00:00Z',
      industries: [{ industryCode: 'general', name: '通用企业', nameEn: 'General Enterprise', sortOrder: 10 }],
      templates: [{
        templateCode: 'plugins-general',
        industryCode: 'general',
        industryName: '通用企业',
        industryNameEn: 'General Enterprise',
        name: '通用企业插件分类模板',
        nameEn: 'General Enterprise Plugin Taxonomy',
        description: 'Plugin taxonomy.',
        descriptionEn: 'Plugin taxonomy.',
        version: '1.0.0',
        sortOrder: 10,
        quickStart: false,
        nodeCount: 1,
        maxDepth: 1,
        nodes: [{ code: 'plugin-general-office', parentCode: null, name: '办公', nameEn: 'Office', description: null, descriptionEn: null, sortOrder: 10, iconRef: null, tags: [] }],
      }],
    })),
    applyCategoryTemplate: vi.fn(async (templateCode: string, _locale: string) => ({
      templateCode,
      templateVersion: '1.0.0',
      industryCode: 'general',
      createdCount: 1,
      reusedCount: 0,
      totalCount: 1,
    })),
    listDataTemplates: vi.fn(async () => ({
      catalogVersion: '2026.12.1',
      updatedAt: '2026-12-25T00:00:00Z',
      industries: [{ industryCode: 'general', name: '通用企业', nameEn: 'General Enterprise', sortOrder: 10 }],
      templates: [{
        templateCode: 'plugins-general',
        industryCode: 'general',
        industryName: '通用企业',
        industryNameEn: 'General Enterprise',
        name: '通用企业插件数据模板',
        nameEn: 'General Enterprise Plugin Data',
        description: 'Plugin starter data.',
        descriptionEn: 'Plugin starter data.',
        version: '1.0.0',
        sortOrder: 10,
        quickStart: false,
        requiredCategoryCodes: ['plugin-general-missing'],
        itemCount: 1,
        items: [{
          itemCode: 'plugin-general-office-starter',
          categoryCode: 'plugin-general-missing',
          name: '办公插件',
          nameEn: 'Office plugin',
          description: 'Office plugin.',
          descriptionEn: 'Office plugin.',
          tags: ['office'],
          sortOrder: 10,
        }],
      }],
    })),
    applyDataTemplate: vi.fn(async (templateCode: string, _locale: string) => ({
      templateCode,
      templateVersion: '1.0.0',
      industryCode: 'general',
      createdCount: 1,
      reusedCount: 0,
      totalCount: 1,
    })),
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
    listPublicMarketPlugins,
    importPublicMarketPlugin,
    publishPluginToPublicMarket,
    unpublishPluginFromPublicMarket,
    listPublishedPublicMarketPluginKeys,
    listPublicMarketCategories,
    importPublicMarketCategory,
    listPublicMarketFeaturedShelves,
    importPublicMarketFeaturedShelf,
    retrieveVisibilityPolicy,
    updateVisibilityPolicy,
  };
  return {
    service,
    listPlugins,
    retrievePluginSummary,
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
    listPublicMarketPlugins,
    importPublicMarketPlugin,
    publishPluginToPublicMarket,
    unpublishPluginFromPublicMarket,
    listPublishedPublicMarketPluginKeys,
    listPublicMarketCategories,
    importPublicMarketCategory,
    listPublicMarketFeaturedShelves,
    importPublicMarketFeaturedShelf,
  };
}

afterEach(() => {
  delete (window as Window & { showDirectoryPicker?: unknown }).showDirectoryPicker;
  cleanup();
});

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

  it('imports plugins, categories and featured shelves from the public market', async () => {
    const {
      service,
      listPublicMarketPlugins,
      importPublicMarketPlugin,
      listPublicMarketFeaturedShelves,
      listPublicMarketCategories,
    } = createService();
    render(<AdminPluginsPage service={service} locale="en-US" />);
    expect(await screen.findByText('Workflow assistant')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Import from public market' }));
    const pluginDialog = await screen.findByRole('dialog', { name: 'Import plugins from the public market' });
    expect(await within(pluginDialog).findByText('Public plugin')).toBeTruthy();
    expect(listPublicMarketPlugins).toHaveBeenCalledWith(expect.objectContaining({ page: 1, pageSize: 10 }));
    fireEvent.click(within(pluginDialog).getByRole('checkbox', { name: 'Select Public plugin' }));
    fireEvent.click(within(pluginDialog).getByRole('button', { name: 'Import selected' }));
    await waitFor(() => expect(importPublicMarketPlugin).toHaveBeenCalledWith('public-plugin'));
    expect(await screen.findByText('Plugin "Public plugin" was imported from the public market.')).toBeTruthy();

    fireEvent.click(screen.getByRole('tab', { name: 'Featured plugins' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Import from public market' }));
    const featuredDialog = await screen.findByRole('dialog', { name: 'Import featured shelves from the public market' });
    expect(await within(featuredDialog).findByText('Public shelf')).toBeTruthy();
    expect(listPublicMarketFeaturedShelves).toHaveBeenCalled();
    fireEvent.click(within(featuredDialog).getByRole('button', { name: 'Close' }));

    fireEvent.click(screen.getByRole('tab', { name: /Category management/u }));
    fireEvent.click(await screen.findByRole('button', { name: 'Import from public market' }));
    const categoryDialog = await screen.findByRole('dialog', { name: 'Import categories from the public market' });
    expect(await within(categoryDialog).findByText('Public category')).toBeTruthy();
    expect(listPublicMarketCategories).toHaveBeenCalled();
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

  it('renders tenant-wide summary counters instead of current-page row counts', async () => {
    const { service, retrievePluginSummary } = createService();
    render(<AdminPluginsPage service={service} locale="en-US" />);
    await screen.findByText('Workflow assistant');

    const metrics = screen.getByRole('region', { name: 'Plugins' });
    expect(within(metrics).getAllByRole('article')).toHaveLength(4);
    expect(within(metrics).getAllByText('All filtered results')).toHaveLength(4);
    const cardText = (label: string): string =>
      within(metrics).getByText(label).closest('article')?.textContent ?? '';
    // One row is rendered on this page, but every card shows the server total.
    expect(cardText('Plugins')).toContain('57');
    expect(cardText('Featured')).toContain('9');
    expect(cardText('Enabled')).toContain('31');
    expect(cardText('Draft')).toContain('4');
    expect(retrievePluginSummary).toHaveBeenCalledWith(expect.objectContaining({ signal: expect.any(AbortSignal) }));
  });

  it('shows an honest unavailable summary instead of page-derived counts', async () => {
    const { service, retrievePluginSummary } = createService();
    retrievePluginSummary.mockRejectedValueOnce(new Error('summary unavailable'));
    render(<AdminPluginsPage service={service} locale="en-US" />);
    await screen.findByText('Workflow assistant');

    const metrics = screen.getByRole('region', { name: 'Plugins' });
    await waitFor(() => expect(within(metrics).getAllByText('Summary failed to load').length).toBeGreaterThan(0));
    const cardText = (label: string): string =>
      within(metrics).getByText(label).closest('article')?.textContent ?? '';
    expect(cardText('Featured')).toContain('—');
    expect(cardText('Enabled')).toContain('—');
    expect(cardText('Draft')).toContain('—');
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
    fireEvent.click(await screen.findByRole('button', { name: 'Fill in manually' }));
    const dialog = await screen.findByRole('dialog', { name: /New plugin/u });
    expect(within(dialog).queryByLabelText(/Plugin key/u)).toBeNull();
    fireEvent.change(within(dialog).getByLabelText(/Display name/u), { target: { value: 'New plugin' } });
    // The picker defaults to the ZIP upload tab; manifest-only creation
    // explicitly selects the last tab instead.
    fireEvent.click(within(dialog).getByRole('radio', { name: /No source \(manifest only\)/u }));
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(createPlugin).toHaveBeenCalledTimes(1));
    expect(createPlugin.mock.calls[0]?.[0]).toMatchObject({
      pluginKey: expect.stringMatching(/^new-plugin-[a-z0-9]{16}$/u),
      name: 'New plugin',
    });
    expect(await screen.findByText('Plugin created.')).toBeTruthy();
  });

  it('uploads a plugin ZIP through the Drive client and autofills identity fields', async () => {
    const { service, createPlugin } = createService();
    const uploadPort = createFakeDriveUploadPort();
    render(<AdminPluginsPage service={service} locale="en-US" uploadPort={uploadPort} />);
    await screen.findByText('Workflow assistant');

    fireEvent.click(screen.getByRole('button', { name: /New plugin/u }));
    const importDialog = await screen.findByRole('dialog', { name: /Import plugin/u });
    const blob = createStoredZipArchive([
      { name: 'plugin.json', data: new TextEncoder().encode(JSON.stringify({ name: 'Uploaded plugin', description: 'Does uploaded things.', version: '2.3.0' })).buffer },
      { name: 'index.js', data: new TextEncoder().encode('export {}\n').buffer },
    ]);
    const file = new File([blob], 'uploaded.zip', { type: 'application/zip' });
    fireEvent.change(within(importDialog).getByLabelText('Select ZIP file'), { target: { files: [file] } });
    const dialog = await screen.findByRole('dialog', { name: /New plugin/u });
    expect(await within(dialog).findByText('Archive stored')).toBeTruthy();
    expect(uploadPort.uploadAttachment).toHaveBeenCalledTimes(1);
    expect(uploadPort.uploadAttachment.mock.calls[0]?.[0].fileName).toBe('uploaded.zip');
    expect(uploadPort.uploadAttachment.mock.calls[0]?.[0].appResourceType).toBe('plugin-archive');

    // Manifest name/description/version fill still-empty fields.
    expect((within(dialog).getByLabelText(/Display name/u) as HTMLInputElement).value).toBe('Uploaded plugin');
    expect(within(dialog).queryByLabelText(/Plugin key/u)).toBeNull();
    expect((within(dialog).getByLabelText(/Version label/u) as HTMLInputElement).value).toBe('2.3.0');

    fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(createPlugin).toHaveBeenCalledTimes(1));
    expect(createPlugin.mock.calls[0]?.[0]).toMatchObject({
      pluginKey: expect.stringMatching(/^uploaded-plugin-[a-z0-9]{16}$/u),
      name: 'Uploaded plugin',
      source: {
        kind: 'drive_file',
        driveUri: 'drive://spaces/space-1/nodes/node-upload-1',
        checksumSha256: await fileSha256(file),
        sizeBytes: String(file.size),
      },
    });
    expect(await screen.findByText('Plugin created.')).toBeTruthy();
  });

  it('opens the folder picker from the dropzone and keeps the ZIP picker explicit', async () => {
    const { service } = createService();
    render(<AdminPluginsPage service={service} locale="en-US" />);
    await screen.findByText('Workflow assistant');

    fireEvent.click(screen.getByRole('button', { name: /New plugin/u }));
    const importDialog = await screen.findByRole('dialog', { name: /Import plugin/u });
    const zipInput = within(importDialog).getByLabelText('Select ZIP file') as HTMLInputElement;
    const folderInput = within(importDialog).getByLabelText('Select folder') as HTMLInputElement;
    const openZipPicker = vi.fn();
    const openFolderPicker = vi.fn();
    zipInput.addEventListener('click', openZipPicker);
    folderInput.addEventListener('click', openFolderPicker);

    fireEvent.click(within(importDialog).getByRole('button', { name: 'Drag a folder or ZIP here, or click to choose a folder' }));

    await waitFor(() => expect(openFolderPicker).toHaveBeenCalledTimes(1));
    expect(openZipPicker).not.toHaveBeenCalled();

    // The ZIP picker stays explicit in the footer.
    fireEvent.click(within(importDialog).getByRole('button', { name: 'Select ZIP file' }));
    expect(openZipPicker).toHaveBeenCalledTimes(1);
    expect(folderInput.getAttribute('webkitdirectory')).not.toBeNull();
  });

  it('reads a folder through the browser directory picker when available', async () => {
    const { service } = createService();
    const uploadPort = createFakeDriveUploadPort();
    const manifest = new File([JSON.stringify({ name: 'Picker plugin', version: '1.2.0' })], 'plugin.json', { type: 'application/json' });
    const root = {
      kind: 'directory' as const,
      name: 'my-plugin',
      async *values() {
        yield { kind: 'file' as const, name: 'plugin.json', getFile: async () => manifest };
      },
    };
    Object.defineProperty(window, 'showDirectoryPicker', { configurable: true, value: vi.fn(async () => root) });
    render(<AdminPluginsPage service={service} locale="en-US" uploadPort={uploadPort} />);
    await screen.findByText('Workflow assistant');

    fireEvent.click(screen.getByRole('button', { name: /New plugin/u }));
    const importDialog = await screen.findByRole('dialog', { name: /Import plugin/u });
    fireEvent.click(within(importDialog).getByRole('button', { name: 'Drag a folder or ZIP here, or click to choose a folder' }));

    const dialog = await screen.findByRole('dialog', { name: /New plugin/u });
    expect(uploadPort.uploadAttachment).toHaveBeenCalledTimes(1);
    expect(uploadPort.uploadAttachment.mock.calls[0]?.[0].fileName).toBe('my-plugin.zip');
    expect((within(dialog).getByLabelText(/Display name/u) as HTMLInputElement).value).toBe('Picker plugin');
    expect((within(dialog).getByLabelText(/Version label/u) as HTMLInputElement).value).toBe('1.2.0');
  });

  it('imports a plugin folder first, compressing it into the upload ZIP', async () => {
    const { service } = createService();
    const uploadPort = createFakeDriveUploadPort();
    render(<AdminPluginsPage service={service} locale="en-US" uploadPort={uploadPort} />);
    await screen.findByText('Workflow assistant');

    fireEvent.click(screen.getByRole('button', { name: /New plugin/u }));
    const importDialog = await screen.findByRole('dialog', { name: /Import plugin/u });
    const manifest = new File([JSON.stringify({ name: 'Uploaded plugin', description: 'Does uploaded things.', version: '2.3.0' })], 'plugin.json', { type: 'application/json' });
    Object.defineProperty(manifest, 'webkitRelativePath', { value: 'my-plugin/plugin.json' });
    const entry = new File(['export {}\n'], 'index.js', { type: 'text/javascript' });
    Object.defineProperty(entry, 'webkitRelativePath', { value: 'my-plugin/index.js' });
    fireEvent.change(within(importDialog).getByLabelText('Select folder'), { target: { files: [manifest, entry] } });

    const dialog = await screen.findByRole('dialog', { name: /New plugin/u });
    expect(uploadPort.uploadAttachment).toHaveBeenCalledTimes(1);
    expect(uploadPort.uploadAttachment.mock.calls[0]?.[0].fileName).toBe('my-plugin.zip');
    expect((within(dialog).getByLabelText(/Display name/u) as HTMLInputElement).value).toBe('Uploaded plugin');
    expect(within(dialog).queryByLabelText(/Plugin key/u)).toBeNull();
    expect((within(dialog).getByLabelText(/Version label/u) as HTMLInputElement).value).toBe('2.3.0');
  });

  it('packages a selected folder that wraps the plugin in one top-level directory', async () => {
    const { service } = createService();
    const uploadPort = createFakeDriveUploadPort();
    render(<AdminPluginsPage service={service} locale="en-US" uploadPort={uploadPort} />);
    await screen.findByText('Workflow assistant');

    fireEvent.click(screen.getByRole('button', { name: /New plugin/u }));
    const importDialog = await screen.findByRole('dialog', { name: /Import plugin/u });
    const manifest = new File([JSON.stringify({ name: 'Nested plugin', description: 'Inside a top-level folder.', version: '1.5.0' })], 'plugin.json', { type: 'application/json' });
    Object.defineProperty(manifest, 'webkitRelativePath', { value: 'plugins/my-plugin/plugin.json' });
    const entry = new File(['export {}\n'], 'index.js', { type: 'text/javascript' });
    Object.defineProperty(entry, 'webkitRelativePath', { value: 'plugins/my-plugin/index.js' });
    fireEvent.change(within(importDialog).getByLabelText('Select folder'), { target: { files: [manifest, entry] } });

    const dialog = await screen.findByRole('dialog', { name: /New plugin/u });
    expect(uploadPort.uploadAttachment).toHaveBeenCalledTimes(1);
    expect(uploadPort.uploadAttachment.mock.calls[0]?.[0].fileName).toBe('plugins.zip');
    expect((within(dialog).getByLabelText(/Display name/u) as HTMLInputElement).value).toBe('Nested plugin');
    expect((within(dialog).getByLabelText(/Version label/u) as HTMLInputElement).value).toBe('1.5.0');
  });

  it('guides instead of uploading when the browser does not provide folder paths', async () => {
    const { service } = createService();
    const uploadPort = createFakeDriveUploadPort();
    render(<AdminPluginsPage service={service} locale="en-US" uploadPort={uploadPort} />);
    await screen.findByText('Workflow assistant');

    fireEvent.click(screen.getByRole('button', { name: /New plugin/u }));
    const importDialog = await screen.findByRole('dialog', { name: /Import plugin/u });
    const manifest = new File(['{"name":"Plain plugin"}'], 'plugin.json', { type: 'application/json' });
    fireEvent.change(within(importDialog).getByLabelText('Select folder'), { target: { files: [manifest] } });

    expect(await within(importDialog).findByText(/did not return the selected folder paths/u)).toBeTruthy();
    expect(uploadPort.uploadAttachment).not.toHaveBeenCalled();
    expect(screen.queryByRole('dialog', { name: /New plugin/u })).toBeNull();
  });

  it('rejects a ZIP without a plugin manifest before uploading', async () => {
    const { service } = createService();
    const uploadPort = createFakeDriveUploadPort();
    render(<AdminPluginsPage service={service} locale="en-US" uploadPort={uploadPort} />);
    await screen.findByText('Workflow assistant');

    fireEvent.click(screen.getByRole('button', { name: /New plugin/u }));
    const importDialog = await screen.findByRole('dialog', { name: /Import plugin/u });
    const blob = createStoredZipArchive([{ name: 'index.js', data: new TextEncoder().encode('export {}\n').buffer }]);
    const file = new File([blob], 'no-manifest.zip', { type: 'application/zip' });
    fireEvent.change(within(importDialog).getByLabelText('Select ZIP file'), { target: { files: [file] } });

    expect(await within(importDialog).findByText('No plugin manifest was found. A plugin folder or ZIP must contain plugin.json or manifest.json.')).toBeTruthy();
    expect(uploadPort.uploadAttachment).not.toHaveBeenCalled();
    expect(screen.queryByRole('dialog', { name: /New plugin/u })).toBeNull();
  });

  it('rejects a folder manifest without a plugin name', async () => {
    const { service } = createService();
    const uploadPort = createFakeDriveUploadPort();
    render(<AdminPluginsPage service={service} locale="en-US" uploadPort={uploadPort} />);
    await screen.findByText('Workflow assistant');

    fireEvent.click(screen.getByRole('button', { name: /New plugin/u }));
    const importDialog = await screen.findByRole('dialog', { name: /Import plugin/u });
    const manifest = new File(['{"version":"1.0.0"}'], 'plugin.json', { type: 'application/json' });
    Object.defineProperty(manifest, 'webkitRelativePath', { value: 'my-plugin/plugin.json' });
    fireEvent.change(within(importDialog).getByLabelText('Select folder'), { target: { files: [manifest] } });

    expect(await within(importDialog).findByText('The plugin manifest is missing its name.')).toBeTruthy();
    expect(uploadPort.uploadAttachment).not.toHaveBeenCalled();
  });

  it('shows form validation instead of dispatching an invalid create', async () => {
    const { service, createPlugin } = createService();
    render(<AdminPluginsPage service={service} locale="en-US" />);
    await screen.findByText('Workflow assistant');

    fireEvent.click(screen.getByRole('button', { name: /New plugin/u }));
    fireEvent.click(await screen.findByRole('button', { name: 'Fill in manually' }));
    const dialog = await screen.findByRole('dialog', { name: /New plugin/u });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }));

    // The summary alert carries the required display-name message.
    expect((await within(dialog).findAllByText('Enter a name.')).length).toBeGreaterThan(0);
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
    // Selections render as tags, never as an inline directory list.
    expect(within(dialog).getByText(/Organization admin \(org_admin\)/u)).toBeTruthy();
    expect(within(dialog).queryByLabelText(/Organization auditor \(org_auditor\)/u)).toBeNull();

    // The popup edits a temporary selection: Cancel discards it.
    fireEvent.click(within(dialog).getByRole('button', { name: 'Select roles' }));
    const picker = await screen.findByRole('dialog', { name: 'Select roles' });
    fireEvent.click(within(picker).getByLabelText(/Organization auditor \(org_auditor\)/u));
    fireEvent.click(within(picker).getByRole('button', { name: 'Cancel' }));
    expect(await screen.findByRole('dialog', { name: /Set visible roles/u })).toBeTruthy();
    expect(within(dialog).queryByText(/Organization auditor \(org_auditor\)/u)).toBeNull();

    // Confirm applies the popup selection to the tags; the outer Save
    // is what reaches the service.
    fireEvent.click(within(dialog).getByRole('button', { name: 'Select roles' }));
    const reopenedPicker = await screen.findByRole('dialog', { name: 'Select roles' });
    fireEvent.click(within(reopenedPicker).getByLabelText(/Organization auditor \(org_auditor\)/u));
    fireEvent.click(within(reopenedPicker).getByRole('button', { name: 'Confirm' }));
    expect(within(dialog).getByText(/Organization auditor \(org_auditor\)/u)).toBeTruthy();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(updatePlugin).toHaveBeenCalledWith('workflow-assistant', { allowedRoleCodes: ['org_admin', 'org_auditor'] }));
  });

  it('filters visible roles by search while keeping hidden selections', async () => {
    const { service, updatePlugin } = createService();
    const roleOptionsPort = {
      listRoleOptions: vi.fn(async () => [
        { code: 'org_admin', label: 'Organization admin' },
        { code: 'org_auditor', label: 'Organization auditor' },
        { code: 'course_learner', label: 'Course learner' },
      ]),
    };
    render(<AdminPluginsPage service={service} locale="en-US" roleOptionsPort={roleOptionsPort} />);
    await screen.findByText('Workflow assistant');

    fireEvent.click(screen.getByRole('button', { name: 'Set visible roles' }));
    const dialog = await screen.findByRole('dialog', { name: /Set visible roles/u });
    // No inline search or checklist: the directory lives in the popup.
    expect(within(dialog).queryByLabelText('Search roles by name or code')).toBeNull();
    expect(within(dialog).queryByLabelText(/Organization auditor \(org_auditor\)/u)).toBeNull();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Select roles' }));
    const picker = await screen.findByRole('dialog', { name: 'Select roles' });
    const search = await within(picker).findByLabelText('Search roles by name or code');
    expect(within(picker).getByLabelText(/Organization admin \(org_admin\)/u)).toBeTruthy();

    // Label search is case-insensitive and hides non-matches without
    // dropping the already-selected org_admin grant.
    fireEvent.change(search, { target: { value: 'AUDITOR' } });
    expect(within(picker).getByLabelText(/Organization auditor \(org_auditor\)/u)).toBeTruthy();
    expect(within(picker).queryByLabelText(/Organization admin \(org_admin\)/u)).toBeNull();
    expect(within(picker).getByText('1 selected')).toBeTruthy();

    // Code search finds the remaining role; select it while filtered.
    fireEvent.change(search, { target: { value: 'course_learner' } });
    fireEvent.click(within(picker).getByLabelText(/Course learner \(course_learner\)/u));
    expect(within(picker).getByText('2 selected')).toBeTruthy();

    fireEvent.change(search, { target: { value: 'no-such-role' } });
    expect(within(picker).getByText('No roles match the search.')).toBeTruthy();

    fireEvent.change(search, { target: { value: '' } });
    expect(within(picker).getByLabelText(/Organization admin \(org_admin\)/u)).toBeTruthy();
    fireEvent.click(within(picker).getByRole('button', { name: 'Confirm' }));

    // Confirm returns to the tags; the × on a tag removes that grant.
    expect(within(dialog).getByText(/Organization admin \(org_admin\)/u)).toBeTruthy();
    expect(within(dialog).getByText(/Course learner \(course_learner\)/u)).toBeTruthy();
    fireEvent.click(within(dialog).getByRole('button', { name: /Remove Course learner \(course_learner\)/u }));
    expect(within(dialog).queryByText(/Course learner \(course_learner\)/u)).toBeNull();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(updatePlugin).toHaveBeenCalledWith('workflow-assistant', { allowedRoleCodes: ['org_admin'] }));
  });

  it('shows role names in the page locale and searches across locales', async () => {
    const { service, updatePlugin } = createService();
    const roleOptionsPort = {
      listRoleOptions: vi.fn(async () => [
        { code: 'org_admin', label: 'Organization admin', labels: { 'en-US': 'Organization admin', 'zh-CN': '组织管理员' } },
        { code: 'course_learner', label: 'Course learner', labels: { 'en-US': 'Course learner', 'zh-CN': '课程学员' } },
        { code: 'legacy_role', label: 'legacy_role' },
      ]),
    };
    render(<AdminPluginsPage service={service} locale="zh-CN" roleOptionsPort={roleOptionsPort} />);
    await screen.findByText('Workflow assistant');

    fireEvent.click(screen.getByRole('button', { name: '设置可见角色' }));
    const dialog = await screen.findByRole('dialog', { name: /设置可见角色/u });
    // The zh-CN console tags roles with their zh-CN labels; the canonical
    // English label stays searchable in the popup but is not displayed.
    expect(await within(dialog).findByText(/组织管理员 \(org_admin\)/u)).toBeTruthy();
    expect(within(dialog).queryByText(/Organization admin/u)).toBeNull();

    fireEvent.click(within(dialog).getByRole('button', { name: '选择角色' }));
    const picker = await screen.findByRole('dialog', { name: '选择角色' });
    // A role without localized labels falls back to its code in the popup.
    expect(within(picker).getByLabelText('legacy_role')).toBeTruthy();
    expect(within(picker).queryByLabelText(/Organization admin/u)).toBeNull();

    const search = within(picker).getByLabelText('搜索角色名称或编码');
    fireEvent.change(search, { target: { value: 'Course learner' } });
    expect(within(picker).getByLabelText(/课程学员 \(course_learner\)/u)).toBeTruthy();
    fireEvent.change(search, { target: { value: '组织管理员' } });
    expect(within(picker).getByLabelText(/组织管理员 \(org_admin\)/u)).toBeTruthy();

    fireEvent.change(search, { target: { value: '' } });
    fireEvent.click(within(picker).getByRole('button', { name: '确定' }));
    fireEvent.click(within(dialog).getByRole('button', { name: '保存' }));
    await waitFor(() => expect(updatePlugin).toHaveBeenCalledWith('workflow-assistant', { allowedRoleCodes: ['org_admin'] }));
  });

  it('confirms plugin deletion through an accessible dialog', async () => {
    const { service, deletePlugin } = createService();
    render(<AdminPluginsPage service={service} locale="en-US" />);
    await screen.findByText('Workflow assistant');

    // Destructive cleanup lives in the more-actions menu, not inline.
    fireEvent.click(screen.getByRole('button', { name: /More actions/u }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Delete' }));
    const dialog = await screen.findByRole('alertdialog');
    expect(within(dialog).getByRole('heading', { name: 'Delete plugin' })).toBeTruthy();

    fireEvent.click(within(dialog).getByRole('button', { name: 'Delete' }));

    await waitFor(() => expect(deletePlugin).toHaveBeenCalledWith('workflow-assistant'));
    expect(await screen.findByText('Plugin deleted.')).toBeTruthy();
  });

  it('toggles lifecycle status from the inline row action', async () => {
    const { service, updatePlugin } = createService();
    render(<AdminPluginsPage service={service} locale="en-US" />);
    await screen.findByText('Workflow assistant');

    // The fixture plugin is active: the common flip stays inline.
    fireEvent.click(screen.getByRole('button', { name: 'Disable' }));
    await waitFor(() => expect(updatePlugin).toHaveBeenCalledWith('workflow-assistant', { lifecycleStatus: 'disabled' }));
  });

  it('toggles lifecycle status from the more-actions menu', async () => {
    const { service, updatePlugin } = createService();
    render(<AdminPluginsPage service={service} locale="en-US" />);
    await screen.findByText('Workflow assistant');

    fireEvent.click(screen.getByRole('button', { name: /More actions/u }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Disable' }));
    await waitFor(() => expect(updatePlugin).toHaveBeenCalledWith('workflow-assistant', { lifecycleStatus: 'disabled' }));
  });

  it('edits publishing settings from the more-actions menu', async () => {
    const { service, updatePlugin } = createService();
    render(<AdminPluginsPage service={service} locale="en-US" />);
    await screen.findByText('Workflow assistant');

    // Common operations stay inline; publishing settings is a menu entry.
    expect(screen.getByRole('button', { name: 'Set visible roles' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /More actions/u }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Publishing settings' }));
    const dialog = await screen.findByRole('dialog', { name: /Publishing settings/u });
    fireEvent.change(within(dialog).getByLabelText(/Visibility/u), { target: { value: 'public' } });
    fireEvent.change(within(dialog).getByLabelText(/^Status$/u), { target: { value: 'disabled' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(updatePlugin).toHaveBeenCalledWith('workflow-assistant', expect.objectContaining({
      visibility: 'public',
      lifecycleStatus: 'disabled',
    })));
  });

  it('edits classification from the more-actions menu', async () => {
    const { service, updatePlugin } = createService();
    render(<AdminPluginsPage service={service} locale="en-US" />);
    await screen.findByText('Workflow assistant');

    fireEvent.click(screen.getByRole('button', { name: /More actions/u }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Classification and tags' }));
    const dialog = await screen.findByRole('dialog', { name: /Classification and tags/u });
    fireEvent.change(within(dialog).getByLabelText(/Plugin category/u), { target: { value: 'developer-tools' } });
    const firstTagField = within(dialog).getByLabelText('Tags 1');
    fireEvent.change(firstTagField, { target: { value: 'alpha' } });
    fireEvent.keyDown(firstTagField, { key: 'Enter' });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(updatePlugin).toHaveBeenCalledWith('workflow-assistant', expect.objectContaining({
      categoryCode: 'developer-tools',
      tags: ['alpha'],
    })));
  });

  it('publishes a plugin to the public market and unpublishes it from the row actions menu', async () => {
    const {
      service,
      publishPluginToPublicMarket,
      unpublishPluginFromPublicMarket,
      listPublishedPublicMarketPluginKeys,
    } = createService();
    render(<AdminPluginsPage service={service} locale="en-US" />);
    await screen.findByText('Workflow assistant');
    await waitFor(() => expect(listPublishedPublicMarketPluginKeys).toHaveBeenCalled());

    fireEvent.click(screen.getByRole('button', { name: /More actions/u }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Publish to public market' }));
    await waitFor(() => expect(publishPluginToPublicMarket).toHaveBeenCalledWith('workflow-assistant'));
    expect(await screen.findByText('Published to the public market.')).toBeTruthy();

    await waitFor(() => expect(listPublishedPublicMarketPluginKeys.mock.calls.length).toBeGreaterThan(1));
    fireEvent.click(screen.getByRole('button', { name: /More actions/u }));
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Unpublish from public market' }));
    await waitFor(() => expect(unpublishPluginFromPublicMarket).toHaveBeenCalledWith('workflow-assistant'));
    expect(await screen.findByText('Unpublished from the public market.')).toBeTruthy();
    await waitFor(() => expect((screen.getByRole('button', { name: /More actions/u }) as HTMLButtonElement).disabled).toBe(false));

    fireEvent.click(screen.getByRole('button', { name: /More actions/u }));
    expect(await screen.findByRole('menuitem', { name: 'Publish to public market' })).toBeTruthy();
  });

  it('renders localized conflict errors for public market publication actions', async () => {
    const { service, publishPluginToPublicMarket } = createService();
    publishPluginToPublicMarket.mockRejectedValueOnce(new EnterpriseAdminPluginsServiceError(
      'CONFLICT',
      'conflict',
      new Error('409'),
    ));
    render(<AdminPluginsPage service={service} locale="en-US" />);
    await screen.findByText('Workflow assistant');
    fireEvent.click(screen.getByRole('button', { name: /More actions/u }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Publish to public market' }));
    expect(await screen.findByText('The plugin was updated by another operation. Refresh and retry.')).toBeTruthy();
  });

  it('renders localized organization-login errors for public market publication actions', async () => {
    const { service, unpublishPluginFromPublicMarket } = createService([plugin], ['workflow-assistant']);
    unpublishPluginFromPublicMarket.mockRejectedValueOnce(new EnterpriseAdminPluginsServiceError(
      'ORGANIZATION_LOGIN_REQUIRED',
      'organization required',
      new Error('40304'),
    ));
    render(<AdminPluginsPage service={service} locale="en-US" />);
    await screen.findByText('Workflow assistant');
    fireEvent.click(screen.getByRole('button', { name: /More actions/u }));
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Unpublish from public market' }));
    expect(await screen.findByText(
      'This plugin action requires an organization login. Sign in again and choose an organization.',
    )).toBeTruthy();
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

  it('renders the honest organization-login-required state for a 40304 scope rejection', async () => {
    const { service, listPlugins } = createService();
    listPlugins.mockRejectedValueOnce(new EnterpriseAdminPluginsServiceError(
      'ORGANIZATION_LOGIN_REQUIRED',
      'This plugin operation requires an organization login.',
      new Error('40304'),
    ));
    render(<AdminPluginsPage service={service} locale="en-US" />);

    const alerts = await screen.findAllByRole('alert');
    expect(alerts.some((alert) => alert.textContent?.includes(
      'This plugin action requires an organization login. Sign in again and choose an organization.',
    ))).toBe(true);
    expect(alerts.some((alert) => alert.textContent?.includes('permission to manage plugins'))).toBe(false);
    expect(screen.queryByText('Workflow assistant')).toBeNull();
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
    expect(within(form).queryByLabelText(/Shelf code/u)).toBeNull();
    fireEvent.change(within(form).getByLabelText(/Shelf title/u), { target: { value: 'Featured main' } });
    // Members are chosen one by one in a popup, never from a dropdown.
    expect(within(form).getByText('No plugin selected')).toBeTruthy();
    fireEvent.click(within(form).getByRole('button', { name: 'Select plugin' }));
    const picker = await screen.findByRole('dialog', { name: 'Select plugin' });
    fireEvent.click(within(picker).getByLabelText(/Workflow assistant/u));
    fireEvent.click(within(picker).getByRole('button', { name: 'Confirm' }));
    expect(await within(form).findByText('Workflow assistant')).toBeTruthy();
    fireEvent.click(within(form).getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(upsertFeaturedShelf).toHaveBeenCalledTimes(1));
    expect(upsertFeaturedShelf.mock.calls[0]?.[0]).toMatchObject({
      title: 'Featured main',
      members: [{ itemKey: 'workflow-assistant', sortOrder: 0, installWithCollection: true }],
    });
    expect(upsertFeaturedShelf.mock.calls[0]?.[0]).not.toHaveProperty('shelfCode');
    expect(await screen.findByText('Featured shelf created.')).toBeTruthy();
  });

  it('edits featured shelf members through per-member popups, opening one for each added member', async () => {
    const secondPlugin: EnterprisePlugin = {
      ...plugin,
      id: 'plugin-2',
      uuid: 'uuid-plugin-2',
      pluginKey: 'second-plugin',
      name: 'Second plugin',
      description: 'The second plugin.',
    };
    const { service, upsertFeaturedShelf } = createService([plugin, secondPlugin]);
    render(<AdminPluginsPage service={service} locale="en-US" />);
    await screen.findByText('Workflow assistant');

    fireEvent.click(screen.getByRole('tab', { name: 'Featured plugins' }));
    fireEvent.click((await screen.findAllByRole('button', { name: 'Edit shelf' }))[0] as HTMLElement);
    const form = await screen.findByRole('dialog', { name: 'Edit shelf' });
    expect(await within(form).findByText('Workflow assistant')).toBeTruthy();
    const codeInput = within(form).getByLabelText(/^Shelf code/u) as HTMLInputElement;
    expect(codeInput.value).toBe('featured-main');
    fireEvent.change(codeInput, { target: { value: 'featured-team-picks' } });

    // Change the existing member through its own popup.
    fireEvent.click(within(form).getByRole('button', { name: 'Change plugin' }));
    const changePicker = await screen.findByRole('dialog', { name: 'Select plugin' });
    fireEvent.click(within(changePicker).getByLabelText(/Second plugin/u));
    fireEvent.click(within(changePicker).getByRole('button', { name: 'Confirm' }));
    expect(await within(form).findByText('Second plugin')).toBeTruthy();

    // Adding a member appends a row and immediately opens its popup; the
    // already-added plugin stays listed but disabled with its reason.
    fireEvent.click(within(form).getByRole('button', { name: /Add member/u }));
    const addPicker = await screen.findByRole('dialog', { name: 'Select plugin' });
    expect(within(addPicker).getByText('Already added')).toBeTruthy();
    fireEvent.click(within(addPicker).getByLabelText(/Workflow assistant/u));
    fireEvent.click(within(addPicker).getByRole('button', { name: 'Confirm' }));

    fireEvent.click(within(form).getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(upsertFeaturedShelf).toHaveBeenCalledTimes(1));
    expect(upsertFeaturedShelf.mock.calls[0]?.[0]).toMatchObject({
      shelfCode: 'featured-team-picks',
      previousShelfCode: 'featured-main',
      members: [
        { itemKey: 'second-plugin', sortOrder: 0, installWithCollection: true },
        { itemKey: 'workflow-assistant', sortOrder: 1, installWithCollection: true },
      ],
    });
    expect(await screen.findByText('Featured shelf updated.')).toBeTruthy();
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

  it('renders bulk actions in the selection bar and updates selected plugins', async () => {
    const { service, updatePlugin } = createService();
    const { container } = render(<AdminPluginsPage service={service} locale="en-US" />);
    await screen.findByText('Workflow assistant');
    const bar = container.querySelector('.ea-bulk-selection-bar') as HTMLElement;
    const toolbar = container.querySelector('.ea-table-toolbar') as HTMLElement;
    expect(within(bar).getByText('0 selected')).toBeTruthy();
    expect(within(bar).getByRole('button', { name: 'Enable all disabled plugins' })).toBeTruthy();
    expect(within(toolbar).queryByRole('button', { name: 'Enable all disabled plugins' })).toBeNull();

    fireEvent.click(screen.getByRole('checkbox', { name: 'Select Workflow assistant' }));
    expect(within(bar).getByText('1 selected')).toBeTruthy();
    fireEvent.click(within(bar).getByRole('button', { name: 'Disable selected' }));
    await waitFor(() => expect(updatePlugin).toHaveBeenCalledWith('workflow-assistant', { lifecycleStatus: 'disabled' }));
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
    expect(within(dialog).queryByLabelText(/Category code/u)).toBeNull();
    fireEvent.change(within(dialog).getByLabelText(/Display name/u), { target: { value: 'Automation' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(createCategory).toHaveBeenCalledTimes(1));
    expect(createCategory.mock.calls[0]?.[0]).toMatchObject({
      categoryCode: expect.stringMatching(/^automation-[a-z0-9]{16}$/u),
      name: 'Automation',
    });
    expect(await screen.findByText('Category created.')).toBeTruthy();
  });

  it('initializes categories from an industry template and refreshes the catalog', async () => {
    const { service } = createService();
    render(<AdminPluginsPage service={service} locale="en-US" />);
    await screen.findByText('Workflow assistant');

    fireEvent.click(screen.getByRole('tab', { name: /^Category management/u }));
    fireEvent.click(await screen.findByRole('button', { name: 'Initialize from industry template' }));
    const dialog = await screen.findByRole('dialog', { name: 'Plugin category template library' });
    expect(await within(dialog).findByRole('option', { name: /General Enterprise Plugin Taxonomy/ })).toBeTruthy();
    expect(service.listCategoryTemplates).toHaveBeenCalledTimes(1);
    fireEvent.click(within(dialog).getByRole('button', { name: 'Apply template' }));

    await waitFor(() => expect(service.applyCategoryTemplate).toHaveBeenCalledWith('plugins-general', 'en-US'));
    expect(await screen.findByText('Template applied: 1 categories created, 0 existing categories reused.')).toBeTruthy();
  });

  it('initializes missing categories before importing an industry data template', async () => {
    const { service } = createService();
    render(<AdminPluginsPage service={service} locale="en-US" />);
    await screen.findByText('Workflow assistant');

    fireEvent.click(screen.getByRole('button', { name: 'Initialize data from template' }));
    const dialog = await screen.findByRole('dialog', { name: 'Plugin data template library' });
    expect(await within(dialog).findByRole('option', { name: /General Enterprise Plugin Data/ })).toBeTruthy();
    expect(service.listDataTemplates).toHaveBeenCalledTimes(1);
    expect(within(dialog).getByText('1 of 1 prerequisite categories are missing: plugin-general-missing')).toBeTruthy();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Initialize categories & import data' }));

    await waitFor(() => expect(service.applyCategoryTemplate).toHaveBeenCalledWith('plugins-general', 'en-US'));
    await waitFor(() => expect(service.applyDataTemplate).toHaveBeenCalledWith('plugins-general', 'en-US'));
    expect(await screen.findByText('Data template applied: 1 created, 0 reused, 1 total.')).toBeTruthy();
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

  it('loads plugin usage statistics from one server page and the owning summary', async () => {
    const { service } = createService();
    render(<AdminPluginsPage service={service} locale="en-US" />);
    await screen.findByText('Workflow assistant');

    fireEvent.click(screen.getByRole('tab', { name: 'Usage statistics' }));
    expect(await screen.findByText('Showing 1 of 1 matching catalog plugins.')).toBeTruthy();
    expect(screen.getByText('Draft plugins')).toBeTruthy();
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
