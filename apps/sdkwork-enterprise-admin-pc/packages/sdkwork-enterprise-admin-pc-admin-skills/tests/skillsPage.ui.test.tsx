// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { sha256HexOfBytes, type DriveUploadPort } from '@sdkwork/enterprise-admin-pc-core';
import type {
  IndustryCategoryTemplateApplyResult,
  IndustryCategoryTemplateCatalog,
  IndustryDataTemplateApplyResult,
  IndustryDataTemplateCatalog,
} from '@sdkwork/enterprise-admin-pc-ui';
import type {
  EnterpriseAdminSkillsPage,
  EnterpriseAdminSkillsService,
  EnterpriseMarketplaceSkill,
  EnterpriseMarketplaceSkillsPage,
  EnterpriseMarketplaceSkillsQuery,
  EnterprisePublicMarketCategoriesPage,
  EnterprisePublicMarketCategory,
  EnterprisePublicMarketFeaturedShelvesPage,
  EnterprisePublicMarketFeaturedShelf,
  EnterprisePublicMarketSkill,
  EnterprisePublicMarketSkillsPage,
  EnterpriseFeaturedShelf,
  EnterpriseSkillArtifact,
  EnterpriseSkillCapability,
  EnterpriseSkillCategory,
  EnterpriseSkillPackage,
  EnterpriseSkillPackageSummary,
  EnterpriseSkillPackageStatus,
  EnterpriseVisibilityPolicy,
} from '../src/services/enterpriseAdminSkillsService.ts';
import { AdminSkillsPage } from '../src/pages/AdminSkillsPage.tsx';
import { EnterpriseAdminSkillsServiceError } from '../src/services/enterpriseAdminSkillsService.ts';
import { createStoredZipArchive } from '../src/skillZipArchive.ts';

const category: EnterpriseSkillCategory = {
  id: 'category-1',
  code: 'automation',
  name: 'Automation',
  description: 'Automation skills',
  categoryType: 'skill_market',
  parentId: null,
  sortOrder: 1,
  iconRef: null,
  tags: ['auto'],
  attributes: {},
  permissionCode: 'skills.category.automation',
  visible: true,
  active: true,
  version: '3',
  createdAt: '2026-10-01T09:00:00.000Z',
  updatedAt: '2026-11-01T09:00:00.000Z',
};

const secondCategory: EnterpriseSkillCategory = {
  ...category,
  id: 'category-2',
  code: 'data-analysis',
  name: 'Data analysis',
  description: 'Data skills',
  sortOrder: 2,
};

const capability: EnterpriseSkillCapability = {
  id: 'capability-1',
  capabilityKey: 'search.web',
  name: 'Web search',
  description: 'Searches the web.',
  riskLevel: 'standard',
  active: true,
  shared: false,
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

function createFakeDrivePickerPort() {
  return {
    listSpaces: vi.fn(async () => [{ id: 'space-1', displayName: 'Team space' }]),
    listNodes: vi.fn(async (_spaceId: string, parentNodeId: string | null) => (parentNodeId === null
      ? [
          { id: 'folder-1', spaceId: 'space-1', parentNodeId: null, name: 'Folder one', kind: 'folder' as const },
          { id: 'folder-9', spaceId: 'space-1', parentNodeId: null, name: 'Folder nine', kind: 'folder' as const },
          { id: 'archive-9', spaceId: 'space-1', parentNodeId: null, name: 'archive.zip', kind: 'file' as const, sizeBytes: '2048' },
        ]
      : [])),
    readNodeChecksum: vi.fn(async (nodeId: string) => (nodeId === 'archive-9'
      ? { checksumSha256: 'a'.repeat(64), sizeBytes: '2048' }
      : null)),
  };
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
    resolveDownloadUrl: vi.fn(async (_uri: string) => 'https://drive.example.test/artifact.zip'),
  } satisfies DriveUploadPort;
}

const uploadedSkillMarkdown = '---\nname: uploaded-workflow\ndescription: Does uploaded things.\n---\n# Uploaded workflow\n';

function uploadedSkillArchiveFile(name = 'workflow.zip'): File {
  const blob = createStoredZipArchive([
    { name: 'SKILL.md', data: new TextEncoder().encode(uploadedSkillMarkdown).buffer },
  ]);
  return new File([blob], name, { type: 'application/zip' });
}

async function fileSha256(file: File): Promise<string> {
  return sha256HexOfBytes(new Uint8Array(await file.arrayBuffer()));
}

function toPage(items: readonly EnterpriseSkillPackage[]): EnterpriseAdminSkillsPage {
  return { items, total: items.length, page: 1, pageSize: 20 };
}

const marketplaceSkill: EnterpriseMarketplaceSkill = {
  id: 'skill-1',
  skillKey: 'skill.workflow-assistant',
  packageId: 'package-1',
  name: 'Workflow assistant',
  summary: 'Automates recurring workflows.',
  description: 'Long description.',
  categories: ['automation'],
  tags: ['workflow'],
  featured: true,
  installCount: '1477000',
  version: '3',
  createdAt: '2026-11-01T09:00:00.000Z',
  updatedAt: '2026-11-20T10:00:00.000Z',
};

const publicMarketSkill: EnterprisePublicMarketSkill = {
  ...marketplaceSkill,
  id: 'skill-public-1',
  packageId: 'package-public-1',
  tenantId: '1001',
  organizationId: '0',
  sourceScope: 'tenant',
};

const featuredShelfFixture: EnterpriseFeaturedShelf = {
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
};

function createService(
  initialItems: readonly EnterpriseSkillPackage[] = [skillPackage],
  initialArtifacts: readonly EnterpriseSkillArtifact[] = [],
  initialShelves: readonly EnterpriseFeaturedShelf[] = [featuredShelfFixture],
  initialCategories: readonly EnterpriseSkillCategory[] = [category],
  initialMarketplace: readonly EnterpriseMarketplaceSkill[] = [marketplaceSkill],
  initialCapabilities: readonly EnterpriseSkillCapability[] = [capability],
  initialPublishedPackageIds: readonly string[] = [],
) {
  const listPackages = vi.fn(async (): Promise<EnterpriseAdminSkillsPage> => toPage(initialItems));
  const retrievePackageSummary = vi.fn(async (): Promise<EnterpriseSkillPackageSummary> => ({
    total: 57,
    active: 31,
    disabled: 4,
    featured: 9,
  }));
  const listMarketplaceSkills = vi.fn(async (_query: EnterpriseMarketplaceSkillsQuery): Promise<EnterpriseMarketplaceSkillsPage> => ({
    items: initialMarketplace,
    total: initialMarketplace.length,
    page: 1,
    pageSize: 48,
  }));
  const listPublicMarketSkills = vi.fn(async (_query: EnterpriseMarketplaceSkillsQuery): Promise<EnterprisePublicMarketSkillsPage> => ({
    items: [publicMarketSkill],
    total: 1,
    page: 1,
    pageSize: 10,
  }));
  const importPublicMarketSkill = vi.fn(async (_packageId: string): Promise<EnterpriseSkillPackage> => ({
    ...skillPackage,
    id: 'package-cloned',
  }));
  const listPublicMarketCategories = vi.fn(async (): Promise<EnterprisePublicMarketCategoriesPage> => ({
    items: [],
    total: 0,
    page: 1,
    pageSize: 10,
  }));
  const importPublicMarketCategory = vi.fn(async (): Promise<EnterprisePublicMarketCategory> => ({
    ...category,
    id: 'category-cloned',
    tenantId: '1001',
    organizationId: '42',
    sourceScope: 'tenant',
  }));
  const listPublicMarketFeaturedShelves = vi.fn(async (): Promise<EnterprisePublicMarketFeaturedShelvesPage> => ({
    items: [],
    total: 0,
    page: 1,
    pageSize: 10,
  }));
  const importPublicMarketFeaturedShelf = vi.fn(async (): Promise<EnterprisePublicMarketFeaturedShelf> => ({
    ...featuredShelfFixture,
    sourceScope: 'tenant',
  }));
  const listCategories = vi.fn(async (): Promise<readonly EnterpriseSkillCategory[]> => initialCategories);
  const createCategory = vi.fn(async (_command: Parameters<EnterpriseAdminSkillsService['createCategory']>[0]): Promise<EnterpriseSkillCategory> => ({ ...category, id: 'category-9' }));
  const updateCategory = vi.fn(async (_categoryId: string, _command: Parameters<EnterpriseAdminSkillsService['updateCategory']>[1]): Promise<EnterpriseSkillCategory> => category);
  const deleteCategory = vi.fn(async (_categoryId: string): Promise<void> => undefined);
  const moveCategory = vi.fn(async (_categoryId: string, _direction: 'up' | 'down'): Promise<void> => undefined);
  const setCategoriesStatus = vi.fn(async (): Promise<{ updatedCount: number; sourceStatus: string; targetStatus: string }> => ({ updatedCount: 2, sourceStatus: 'disabled', targetStatus: 'active' }));
  const listArtifacts = vi.fn(async (): Promise<readonly EnterpriseSkillArtifact[]> => initialArtifacts);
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
  const listCapabilities = vi.fn(async (): Promise<readonly EnterpriseSkillCapability[]> => initialCapabilities);
  const retrieveCapability = vi.fn(async (): Promise<EnterpriseSkillCapability> => capability);
  const createCapability = vi.fn(async (_command: Parameters<EnterpriseAdminSkillsService['createCapability']>[0]): Promise<EnterpriseSkillCapability> => capability);
  const updateCapability = vi.fn(async (): Promise<EnterpriseSkillCapability> => capability);
  const createArtifact = vi.fn(async (_packageId: string, _command: Parameters<EnterpriseAdminSkillsService['createArtifact']>[1]): Promise<EnterpriseSkillArtifact> => ({
    id: 'artifact-2',
    versionLabel: '1.2.0',
    source: { kind: 'drive_directory', driveUri: 'drive://spaces/space-1/nodes/folder-1' },
    invocationKind: 'local-workflow',
    entrypoint: 'main.skill.md',
    status: 'draft',
    capabilityKeys: [],
    publishedAt: null,
    createdAt: '2026-12-01T09:00:00.000Z',
  }));
  const updateArtifact = vi.fn(async (_packageId: string, _artifactId: string, _command: Parameters<EnterpriseAdminSkillsService['updateArtifact']>[2]): Promise<EnterpriseSkillArtifact> => ({
    id: 'artifact-1',
    versionLabel: '1.0.1',
    source: { kind: 'drive_file', driveUri: 'drive://spaces/space-1/nodes/archive-1', checksumSha256: 'a'.repeat(64), sizeBytes: '2048' },
    invocationKind: 'local-workflow',
    entrypoint: 'main.skill.md',
    status: 'published',
    capabilityKeys: ['search.web'],
    publishedAt: '2026-12-02T09:00:00.000Z',
    createdAt: '2026-12-01T09:00:00.000Z',
  }));
  const downloadArtifact = vi.fn(async (_packageId: string, _artifactId: string): Promise<Blob> => new Blob(['zip'], { type: 'application/zip' }));
  const setPackagesStatus = vi.fn(async (): Promise<{ updatedCount: number; sourceStatus: string; targetStatus: string }> => ({ updatedCount: 3, sourceStatus: 'disabled', targetStatus: 'active' }));
  const listFeaturedShelves = vi.fn(async (): Promise<readonly EnterpriseFeaturedShelf[]> => initialShelves);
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
  let publishedPackageIds: string[] = [...initialPublishedPackageIds];
  const listPublicMarketSkillPublications = vi.fn(async (): Promise<readonly string[]> => [...publishedPackageIds]);
  const publishSkillPackageToPublicMarket = vi.fn(async (packageId: string): Promise<void> => {
    if (!publishedPackageIds.includes(packageId)) publishedPackageIds = [...publishedPackageIds, packageId];
  });
  const unpublishSkillPackageFromPublicMarket = vi.fn(async (packageId: string): Promise<void> => {
    publishedPackageIds = publishedPackageIds.filter((id) => id !== packageId);
  });
  const listCategoryTemplates = vi.fn(async (): Promise<IndustryCategoryTemplateCatalog> => ({
    catalogVersion: '2026.12.1',
    updatedAt: '2026-12-25T00:00:00Z',
    industries: [{ industryCode: 'general', name: '通用企业', nameEn: 'General Enterprise', sortOrder: 10 }],
    templates: [{
      templateCode: 'skills-general',
      industryCode: 'general',
      industryName: '通用企业',
      industryNameEn: 'General Enterprise',
      name: '通用企业技能分类模板',
      nameEn: 'General Enterprise Skill Taxonomy',
      description: 'Skill taxonomy.',
      descriptionEn: 'Skill taxonomy.',
      version: '1.0.0',
      sortOrder: 10,
      quickStart: false,
      nodeCount: 1,
      maxDepth: 1,
      nodes: [{ code: 'skill-general-office', parentCode: null, name: '办公', nameEn: 'Office', description: null, descriptionEn: null, sortOrder: 10, iconRef: null, tags: [] }],
    }],
  }));
  const applyCategoryTemplate = vi.fn(async (_templateCode: string, _locale: string): Promise<IndustryCategoryTemplateApplyResult> => ({
    templateCode: 'skills-general',
    templateVersion: '1.0.0',
    industryCode: 'general',
    createdCount: 1,
    reusedCount: 0,
    totalCount: 1,
  }));
  const listDataTemplates = vi.fn(async (): Promise<IndustryDataTemplateCatalog> => ({
    catalogVersion: '2026.12.1',
    updatedAt: '2026-12-25T00:00:00Z',
    industries: [{ industryCode: 'general', name: '通用企业', nameEn: 'General Enterprise', sortOrder: 10 }],
    templates: [{
      templateCode: 'skills-general',
      industryCode: 'general',
      industryName: '通用企业',
      industryNameEn: 'General Enterprise',
      name: '通用企业技能数据模板',
      nameEn: 'General Enterprise Skill Data',
      description: 'Skill starter data.',
      descriptionEn: 'Skill starter data.',
      version: '1.0.0',
      sortOrder: 10,
      quickStart: false,
      requiredCategoryCodes: ['skill-general-missing'],
      itemCount: 1,
      items: [{
        itemCode: 'skill-general-office-starter',
        categoryCode: 'skill-general-missing',
        name: '办公助手',
        nameEn: 'Office starter',
        description: 'Office skill.',
        descriptionEn: 'Office skill.',
        tags: ['office'],
        sortOrder: 10,
      }],
    }],
  }));
  const applyDataTemplate = vi.fn(async (_templateCode: string, _locale: string): Promise<IndustryDataTemplateApplyResult> => ({
    templateCode: 'skills-general',
    templateVersion: '1.0.0',
    industryCode: 'general',
    createdCount: 2,
    reusedCount: 1,
    totalCount: 3,
  }));
  const service: EnterpriseAdminSkillsService = {
    listPackages,
    retrievePackageSummary,
    listCategoryTemplates,
    applyCategoryTemplate,
    listDataTemplates,
    applyDataTemplate,
    listMarketplaceSkills,
    listPublicMarketSkills,
    importPublicMarketSkill,
    publishSkillPackageToPublicMarket,
    unpublishSkillPackageFromPublicMarket,
    listPublicMarketSkillPublications,
    listPublicMarketCategories,
    importPublicMarketCategory,
    listPublicMarketFeaturedShelves,
    importPublicMarketFeaturedShelf,
    retrievePackage,
    createPackage,
    updatePackage,
    listCategories,
    retrieveCategory,
    createCategory,
    updateCategory,
    deleteCategory,
    moveCategory,
    setCategoriesStatus,
    listCapabilities,
    retrieveCapability,
    createCapability,
    updateCapability,
    listArtifacts,
    createArtifact,
    updateArtifact,
    downloadArtifact,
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
    retrievePackageSummary,
    listMarketplaceSkills,
    listPublicMarketSkills,
    importPublicMarketSkill,
    publishSkillPackageToPublicMarket,
    unpublishSkillPackageFromPublicMarket,
    listPublicMarketSkillPublications,
    listPublicMarketCategories,
    importPublicMarketCategory,
    listPublicMarketFeaturedShelves,
    importPublicMarketFeaturedShelf,
    listCategories,
    createCategory,
    updateCategory,
    deleteCategory,
    moveCategory,
    setCategoriesStatus,
    listArtifacts,
    updatePackageStatus,
    deletePackage,
    createPackage,
    updatePackage,
    createCapability,
    updateCapability,
    createArtifact,
    updateArtifact,
    downloadArtifact,
    setPackagesStatus,
    listFeaturedShelves,
    upsertFeaturedShelf,
    deleteFeaturedShelf,
    updateVisibilityPolicy,
  };
}

afterEach(() => {
  delete (window as Window & { showDirectoryPicker?: unknown }).showDirectoryPicker;
  cleanup();
});

describe('skill packages page', () => {
  it('renders live skill packages from the injected service', async () => {
    const { service, listCategories } = createService();
    render(<AdminSkillsPage service={service} locale="en-US" />);

    expect(await screen.findByText('Workflow assistant')).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Skill packages' })).toBeTruthy();
    // Mirrors the plugins page: no visible page header, metrics live in the list tab.
    expect(screen.queryByText('Enterprise capabilities')).toBeNull();
    expect(screen.queryByText('Manage enterprise skill packages, categories, publication status, and artifact versions.')).toBeNull();
    const metrics = screen.getByRole('region', { name: 'Skill packages' });
    expect(within(metrics).getAllByRole('article')).toHaveLength(4);
    expect(within(metrics).getByText('Total skill packages')).toBeTruthy();
    expect(within(metrics).getByText('Enabled')).toBeTruthy();
    expect(within(metrics).getByText('Disabled')).toBeTruthy();
    expect(within(metrics).getByText('Featured')).toBeTruthy();
    expect(within(metrics).getAllByText('All filtered results')).toHaveLength(4);
    const cardText = (label: string): string =>
      within(metrics).getByText(label).closest('article')?.textContent ?? '';
    // Counts come from the server aggregate, not the single row rendered on this page.
    expect(cardText('Total skill packages')).toContain('57');
    expect(cardText('Enabled')).toContain('31');
    expect(cardText('Disabled')).toContain('4');
    expect(cardText('Featured')).toContain('9');
    expect(screen.getByText('Code workflow-assistant')).toBeTruthy();
    // The optimistic-concurrency version is an internal token, never a user-facing label.
    expect(screen.queryByText(/Version 7/u)).toBeNull();
    expect(screen.getByText('Code workflow-assistant').closest('.ea-skills-identity')).toBeTruthy();
    expect(screen.getAllByText('Enabled').length).toBeGreaterThan(0);
    expect(screen.getByText('Organization')).toBeTruthy();
    expect(listCategories).toHaveBeenCalled();
  });

  it('imports a public-market skill into the current organization from the list tab', async () => {
    const { service, listPackages, listPublicMarketSkills, importPublicMarketSkill } = createService();
    render(<AdminSkillsPage service={service} locale="en-US" />);
    expect(await screen.findByText('Workflow assistant')).toBeTruthy();
    const packageCallsBeforeImport = listPackages.mock.calls.length;

    // The public-market entry sits immediately left of the create action.
    const importButton = screen.getByRole('button', { name: 'Import from public market' });
    const createButton = screen.getByRole('button', { name: /New skill package/u });
    expect(importButton.compareDocumentPosition(createButton) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();

    fireEvent.click(importButton);
    const dialog = await screen.findByRole('dialog', { name: 'Import a skill from the public market' });
    expect(listPublicMarketSkills).toHaveBeenCalledWith(expect.objectContaining({ page: 1, pageSize: 10 }));
    expect(await within(dialog).findByText('Public view')).toBeTruthy();
    // List-style table: header row + a checkbox column shared by every row.
    expect(within(dialog).getByRole('table')).toBeTruthy();
    expect(within(dialog).getByRole('columnheader', { name: 'Skill package' })).toBeTruthy();
    expect(within(dialog).getByRole('columnheader', { name: 'Source' })).toBeTruthy();
    expect(within(dialog).getByRole('checkbox', { name: 'Select all on this page' })).toBeTruthy();
    const rowCheckbox = within(dialog).getByRole('checkbox', { name: 'Select Workflow assistant' });
    const importSelected = within(dialog).getByRole('button', { name: 'Import selected' }) as HTMLButtonElement;
    expect(importSelected.disabled).toBe(true);

    fireEvent.click(rowCheckbox);
    expect(importSelected.disabled).toBe(false);
    // The checkbox is ticked and the row visually joins the selection.
    expect((rowCheckbox as HTMLInputElement).checked).toBe(true);
    expect(rowCheckbox.closest('tr')?.className).toContain('is-selected');

    fireEvent.click(importSelected);
    await waitFor(() => expect(importPublicMarketSkill).toHaveBeenCalledWith('package-public-1'));
    expect(await screen.findByText('Skill "Workflow assistant" was imported from the public market.')).toBeTruthy();
    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: 'Import a skill from the public market' })).toBeNull();
    });
    // The cloned package joins the organization inventory immediately.
    await waitFor(() => expect(listPackages.mock.calls.length).toBeGreaterThan(packageCallsBeforeImport));
  });

  it('opens public-market import dialogs from the featured skills and categories tabs', async () => {
    const { service, listPublicMarketFeaturedShelves, listPublicMarketCategories } = createService();
    render(<AdminSkillsPage service={service} locale="en-US" />);
    expect(await screen.findByText('Workflow assistant')).toBeTruthy();

    fireEvent.click(screen.getByRole('tab', { name: 'Featured skills' }));
    const featuredPanel = await screen.findByRole('tabpanel', { name: 'Featured skills' });
    fireEvent.click(within(featuredPanel).getByRole('button', { name: 'Import from public market' }));
    const featuredDialog = await screen.findByRole('dialog', { name: 'Import featured skills from the public market' });
    expect(await within(featuredDialog).findByText('No public featured shelves yet')).toBeTruthy();
    expect(listPublicMarketFeaturedShelves).toHaveBeenCalledWith(expect.objectContaining({ page: 1, pageSize: 10 }));
    fireEvent.click(within(featuredDialog).getByRole('button', { name: 'Close' }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Import featured skills from the public market' })).toBeNull());

    fireEvent.click(screen.getByRole('tab', { name: 'Categories' }));
    const categoriesPanel = await screen.findByRole('tabpanel', { name: 'Categories' });
    fireEvent.click(within(categoriesPanel).getByRole('button', { name: 'Import from public market' }));
    const categoryDialog = await screen.findByRole('dialog', { name: 'Import categories from the public market' });
    expect(await within(categoryDialog).findByText('No public categories yet')).toBeTruthy();
    expect(listPublicMarketCategories).toHaveBeenCalledWith(expect.objectContaining({ page: 1, pageSize: 10 }));
  });

  it('shows an honest unavailable summary instead of page-derived counts', async () => {
    const { service, retrievePackageSummary } = createService();
    retrievePackageSummary.mockRejectedValueOnce(new Error('summary unavailable'));
    render(<AdminSkillsPage service={service} locale="en-US" />);
    await screen.findByText('Workflow assistant');

    const metrics = screen.getByRole('region', { name: 'Skill packages' });
    await waitFor(() => expect(within(metrics).getAllByText('Summary failed to load').length).toBeGreaterThan(0));
    const cardText = (label: string): string =>
      within(metrics).getByText(label).closest('article')?.textContent ?? '';
    expect(cardText('Enabled')).toContain('—');
    expect(cardText('Disabled')).toContain('—');
    expect(cardText('Featured')).toContain('—');
  });

  it('changes visible roles from the row operation and clears grants in all-roles mode', async () => {
    const { service, updatePackage } = createService();
    const roleOptionsPort = {
      listRoleOptions: vi.fn(async () => [
        { code: 'admin', label: 'Administrator' },
        { code: 'org_admin', label: 'Organization admin' },
      ]),
    };
    render(<AdminSkillsPage service={service} locale="en-US" roleOptionsPort={roleOptionsPort} />);
    await screen.findByText('Workflow assistant');
    expect(screen.getByText('Specific roles · 1')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Set visible roles' }));
    const dialog = await screen.findByRole('dialog', { name: /Set visible roles/u });
    expect(await within(dialog).findByText(/Catalog role restriction is not enabled yet/u)).toBeTruthy();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Select roles' }));
    const picker = await screen.findByRole('dialog', { name: 'Select roles' });
    fireEvent.click(within(picker).getByLabelText(/Organization admin \(org_admin\)/u));
    fireEvent.click(within(picker).getByRole('button', { name: 'Confirm' }));
    fireEvent.click(within(dialog).getByLabelText('All roles'));
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(updatePackage).toHaveBeenCalledWith('package-1', { allowedRoleCodes: [] }));
  });

  it('keeps stored role grants out of the edit form', async () => {
    const { service, updatePackage } = createService();
    render(<AdminSkillsPage service={service} locale="en-US" />);
    await screen.findByText('Workflow assistant');

    fireEvent.click(screen.getByRole('button', { name: 'Edit' }));
    const dialog = await screen.findByRole('dialog', { name: /Edit skill package/u });
    // Role visibility is maintained from the row operation, not the form.
    expect(within(dialog).queryByText(/Administrator \(admin\)/u)).toBeNull();
    fireEvent.change(within(dialog).getByLabelText(/Display name/u), { target: { value: 'Workflow assistant v2' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(updatePackage).toHaveBeenCalledWith('package-1', expect.objectContaining({
      displayName: 'Workflow assistant v2',
      allowedRoleCodes: ['admin'],
    })));
  });

  it('requires a selected role in restricted mode from the row operation', async () => {
    const { service, updatePackage } = createService();
    render(<AdminSkillsPage service={service} locale="en-US" />);
    await screen.findByText('Workflow assistant');

    fireEvent.click(screen.getByRole('button', { name: 'Set visible roles' }));
    const dialog = await screen.findByRole('dialog', { name: /Set visible roles/u });
    expect(await within(dialog).findByText('admin')).toBeTruthy();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Remove admin' }));
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }));

    expect(await within(dialog).findByText('Select at least one role in specific-roles mode.')).toBeTruthy();
    expect(updatePackage).not.toHaveBeenCalled();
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

    fireEvent.click(await screen.findByRole('button', { name: /More actions/u }));
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Delete' }));
    const dialog = await screen.findByRole('alertdialog');
    expect(within(dialog).getByRole('heading', { name: 'Delete skill package' })).toBeTruthy();

    fireEvent.click(within(dialog).getByRole('button', { name: 'Delete' }));

    await waitFor(() => expect(deletePackage).toHaveBeenCalledWith('package-1'));
    expect(await screen.findByText('Skill package deleted.')).toBeTruthy();
  });

  it('keeps the delete dialog open until confirmation', async () => {
    const { service, deletePackage } = createService();
    render(<AdminSkillsPage service={service} locale="en-US" />);

    fireEvent.click(await screen.findByRole('button', { name: /More actions/u }));
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Delete' }));
    const dialog = await screen.findByRole('alertdialog');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));

    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
    expect(deletePackage).not.toHaveBeenCalled();
  });

  it('edits publishing settings from the more-actions menu', async () => {
    const { service, updatePackage } = createService();
    render(<AdminSkillsPage service={service} locale="en-US" />);
    await screen.findByText('Workflow assistant');

    // Common operations stay inline; publishing settings is a menu entry.
    expect(screen.getByRole('button', { name: 'Set visible roles' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /More actions/u }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Publishing settings' }));
    const dialog = await screen.findByRole('dialog', { name: /Publishing settings/u });
    fireEvent.change(within(dialog).getByLabelText(/^Visibility$/u), { target: { value: 'public' } });
    fireEvent.change(within(dialog).getByLabelText(/^Status$/u), { target: { value: 'archived' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(updatePackage).toHaveBeenCalledWith('package-1', expect.objectContaining({
      visibility: 'public',
      status: 'archived',
    })));
  });

  it('publishes a skill package to the public market and unpublishes it from the row actions menu', async () => {
    const {
      service,
      publishSkillPackageToPublicMarket,
      unpublishSkillPackageFromPublicMarket,
      listPublicMarketSkillPublications,
    } = createService();
    render(<AdminSkillsPage service={service} locale="en-US" />);
    await screen.findByText('Workflow assistant');
    await waitFor(() => expect(listPublicMarketSkillPublications).toHaveBeenCalled());

    fireEvent.click(screen.getByRole('button', { name: /More actions/u }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Publish to public market' }));
    await waitFor(() => expect(publishSkillPackageToPublicMarket).toHaveBeenCalledWith('package-1'));
    expect(await screen.findByText('Published to the public market.')).toBeTruthy();

    await waitFor(() => expect(listPublicMarketSkillPublications.mock.calls.length).toBeGreaterThan(1));
    await waitFor(() => expect((screen.getByRole('button', { name: /More actions/u }) as HTMLButtonElement).disabled).toBe(false));
    fireEvent.click(screen.getByRole('button', { name: /More actions/u }));
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Unpublish from public market' }));
    await waitFor(() => expect(unpublishSkillPackageFromPublicMarket).toHaveBeenCalledWith('package-1'));
    expect(await screen.findByText('Unpublished from the public market.')).toBeTruthy();

    await waitFor(() => expect(listPublicMarketSkillPublications.mock.calls.length).toBeGreaterThan(2));
    await waitFor(() => expect((screen.getByRole('button', { name: /More actions/u }) as HTMLButtonElement).disabled).toBe(false));
    fireEvent.click(screen.getByRole('button', { name: /More actions/u }));
    expect(await screen.findByRole('menuitem', { name: 'Publish to public market' })).toBeTruthy();
  });

  it('renders localized conflict errors for public market publication actions', async () => {
    const { service, publishSkillPackageToPublicMarket } = createService();
    publishSkillPackageToPublicMarket.mockRejectedValueOnce(new EnterpriseAdminSkillsServiceError(
      'CONFLICT',
      'conflict',
      new Error('409'),
    ));
    render(<AdminSkillsPage service={service} locale="en-US" />);
    await screen.findByText('Workflow assistant');
    fireEvent.click(screen.getByRole('button', { name: /More actions/u }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Publish to public market' }));
    expect(await screen.findByText('The skill package was updated by another operation. Refresh and retry.')).toBeTruthy();
  });

  it('renders localized organization-login errors for public market publication actions', async () => {
    const { service, publishSkillPackageToPublicMarket } = createService();
    publishSkillPackageToPublicMarket.mockRejectedValueOnce(new EnterpriseAdminSkillsServiceError(
      'ORGANIZATION_LOGIN_REQUIRED',
      'organization required',
      new Error('40304'),
    ));
    render(<AdminSkillsPage service={service} locale="en-US" />);
    await screen.findByText('Workflow assistant');
    fireEvent.click(screen.getByRole('button', { name: /More actions/u }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Publish to public market' }));
    expect(await screen.findByText(
      'This skill operation requires an organization login and an organization-owned target. Sign in to an organization and retry.',
    )).toBeTruthy();
  });

  it('renders a publication status load failure banner and refreshes on retry', async () => {
    const { service, listPublicMarketSkillPublications } = createService();
    listPublicMarketSkillPublications.mockRejectedValueOnce(new Error('unavailable'));
    render(<AdminSkillsPage service={service} locale="en-US" />);
    expect(await screen.findByText(/Public market publication status failed to load\./u)).toBeTruthy();
    await waitFor(() => expect(listPublicMarketSkillPublications).toHaveBeenCalledTimes(1));
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    await waitFor(() => expect(listPublicMarketSkillPublications.mock.calls.length).toBeGreaterThan(1));
  });

  it('shows the failure state and recovers after retry', async () => {
    const { service, listPackages } = createService();
    listPackages.mockRejectedValueOnce(new Error('unavailable'));
    render(<AdminSkillsPage service={service} locale="en-US" />);

    // The page banner and the table state both announce the failure.
    const alerts = await screen.findAllByRole('alert');
    expect(alerts.some((alert) => alert.textContent.includes('Operation failed'))).toBe(true);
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
    render(<AdminSkillsPage service={service} locale="en-US" drivePickerPort={createFakeDrivePickerPort()} />);
    await screen.findByText('Workflow assistant');

    fireEvent.click(screen.getByRole('button', { name: /New skill package/u }));
    fireEvent.click(await screen.findByRole('button', { name: 'Fill in manually' }));
    const dialog = await screen.findByRole('dialog', { name: /New skill package/u });
    expect(within(dialog).queryByLabelText(/Skill key/u)).toBeNull();
    expect(within(dialog).queryByLabelText(/^Code\b/u)).toBeNull();
    fireEvent.change(within(dialog).getByLabelText(/Display name/u), { target: { value: 'New one' } });
    fireEvent.change(within(dialog).getByLabelText(/Version label/u), { target: { value: '1.0.0' } });
    fireEvent.change(within(dialog).getByLabelText(/Entrypoint/u), { target: { value: 'main.skill.md' } });
    fireEvent.click(within(dialog).getByRole('tab', { name: /Drive directory/u }));
    fireEvent.click(within(dialog).getByRole('button', { name: 'Select folder' }));
    const picker = await screen.findByRole('dialog', { name: /Select a Drive folder/u });
    fireEvent.click((await within(picker).findAllByRole('button', { name: 'Select folder' }))[0] as HTMLElement);
    fireEvent.click(within(picker).getByRole('button', { name: 'Confirm' }));
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(createPackage).toHaveBeenCalledTimes(1));
    const command = createPackage.mock.calls[0]?.[0];
    expect(command).toMatchObject({
      skillKey: expect.stringMatching(/^skill\.new-one-[a-z0-9]{16}$/u),
      code: expect.stringMatching(/^new-one-[a-z0-9]{16}$/u),
    });
    expect(command?.initialArtifact.source).toMatchObject({ kind: 'drive_directory' });
    expect(await screen.findByText('Skill package created.')).toBeTruthy();
  });

  it('creates one skill package with every completed source from the tabs', async () => {
    const { service, createPackage, createArtifact } = createService();
    render(<AdminSkillsPage service={service} locale="en-US" drivePickerPort={createFakeDrivePickerPort()} />);
    await screen.findByText('Workflow assistant');

    fireEvent.click(screen.getByRole('button', { name: /New skill package/u }));
    fireEvent.click(await screen.findByRole('button', { name: 'Fill in manually' }));
    const dialog = await screen.findByRole('dialog', { name: /New skill package/u });
    fireEvent.change(within(dialog).getByLabelText(/Display name/u), { target: { value: 'Multi source' } });
    fireEvent.change(within(dialog).getByLabelText(/Version label/u), { target: { value: '1.0.0' } });
    fireEvent.change(within(dialog).getByLabelText(/Entrypoint/u), { target: { value: 'main.skill.md' } });

    // Drive-file source picked from the Drive directory popup.
    fireEvent.click(within(dialog).getByRole('tab', { name: /Drive archive/u }));
    fireEvent.click(within(dialog).getByRole('button', { name: 'Select file' }));
    const filePicker = await screen.findByRole('dialog', { name: /Select a Drive file/u });
    fireEvent.click(await within(filePicker).findByRole('button', { name: /archive\.zip/u }));
    fireEvent.click(within(filePicker).getByRole('button', { name: 'Confirm' }));
    // The picker autofills checksum/size from the picked file version.
    await waitFor(() => expect((within(dialog).getByLabelText(/SHA-256 checksum/u) as HTMLInputElement).value).toBe('a'.repeat(64)));

    fireEvent.click(within(dialog).getByRole('tab', { name: /Git repository/u }));
    fireEvent.change(within(dialog).getByLabelText(/Git repository URL/u), { target: { value: 'https://git.example.com/team/skills.git' } });
    fireEvent.change(within(dialog).getByLabelText(/Path in repository/u), { target: { value: 'skills/multi' } });

    fireEvent.click(within(dialog).getByRole('tab', { name: /Drive directory/u }));
    fireEvent.click(within(dialog).getByRole('button', { name: 'Select folder' }));
    const folderPicker = await screen.findByRole('dialog', { name: /Select a Drive folder/u });
    fireEvent.click((await within(folderPicker).findAllByRole('button', { name: 'Select folder' }))[1] as HTMLElement);
    fireEvent.click(within(folderPicker).getByRole('button', { name: 'Confirm' }));

    // Switching tabs keeps the previously completed sources.
    expect(dialog.querySelector('[data-artifact-source-count]')?.getAttribute('data-artifact-source-count')).toBe('3');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(createPackage).toHaveBeenCalledTimes(1));
    expect(createPackage.mock.calls[0]?.[0].initialArtifact.source).toMatchObject({
      kind: 'drive_file',
      driveUri: 'drive://spaces/space-1/nodes/archive-9',
    });
    await waitFor(() => expect(createArtifact).toHaveBeenCalledTimes(2));
    expect(createArtifact.mock.calls[0]?.[0]).toBe('package-2');
    expect(createArtifact.mock.calls.map((call) => call[1].source)).toEqual([
      {
        kind: 'git',
        repositoryUrl: 'https://git.example.com/team/skills.git',
        repositoryPath: 'skills/multi',
      },
      { kind: 'drive_directory', driveUri: 'drive://spaces/space-1/nodes/folder-9' },
    ]);
    expect(await screen.findByText('Skill package created.')).toBeTruthy();
  });

  it('uploads a skill ZIP through the Drive client and autofills identity fields', async () => {
    const { service, createPackage } = createService();
    const uploadPort = createFakeDriveUploadPort();
    render(<AdminSkillsPage service={service} locale="en-US" uploadPort={uploadPort} />);
    await screen.findByText('Workflow assistant');

    fireEvent.click(screen.getByRole('button', { name: /New skill package/u }));
    fireEvent.click(await screen.findByRole('button', { name: 'Fill in manually' }));
    const dialog = await screen.findByRole('dialog', { name: /New skill package/u });
    fireEvent.change(within(dialog).getByLabelText(/Version label/u), { target: { value: '2.0.0' } });

    fireEvent.click(within(dialog).getByRole('tab', { name: /Uploaded archive/u }));
    const file = uploadedSkillArchiveFile();
    // Same drag-and-drop path as the plugins zone: hover lights it up,
    // dropping the file drives the upload.
    const zone = dialog.querySelector('.ea-skills-upload-zone') as HTMLElement;
    fireEvent.dragOver(zone);
    expect(zone.getAttribute('data-upload-drag-active')).toBe('true');
    fireEvent.drop(zone, { dataTransfer: { files: [file] } });
    expect(zone.getAttribute('data-upload-drag-active')).toBeNull();
    expect(await within(dialog).findByText('Archive stored')).toBeTruthy();
    expect(uploadPort.uploadAttachment).toHaveBeenCalledTimes(1);
    expect(uploadPort.uploadAttachment).toHaveBeenCalledWith(expect.objectContaining({
      file,
      fileName: 'workflow.zip',
      contentType: 'application/zip',
      appResourceType: 'skill-archive',
      source: 'enterprise-admin',
    }));

    // Frontmatter name/description and the detected entrypoint fill empty fields.
    expect((within(dialog).getByLabelText(/Display name/u) as HTMLInputElement).value).toBe('uploaded-workflow');
    expect((within(dialog).getByLabelText(/Entrypoint/u) as HTMLInputElement).value).toBe('SKILL.md');
    expect(within(dialog).queryByLabelText(/Skill key/u)).toBeNull();
    expect(within(dialog).queryByLabelText(/^Code\b/u)).toBeNull();

    fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(createPackage).toHaveBeenCalledTimes(1));
    const command = createPackage.mock.calls[0]?.[0];
    expect(command).toMatchObject({
      skillKey: expect.stringMatching(/^skill\.uploaded-workflow-[a-z0-9]{16}$/u),
      code: expect.stringMatching(/^uploaded-workflow-[a-z0-9]{16}$/u),
      displayName: 'uploaded-workflow',
    });
    expect(command?.initialArtifact.entrypoint).toBe('SKILL.md');
    expect(command?.initialArtifact.source).toEqual({
      kind: 'drive_file',
      driveUri: 'drive://spaces/space-1/nodes/node-upload-1',
      checksumSha256: await fileSha256(file),
      sizeBytes: String(file.size),
    });
    expect(await screen.findByText('Skill package created.')).toBeTruthy();
  });

  it('selects skill package categories through the dropdown selector', async () => {
    const { service, updatePackage } = createService();
    render(<AdminSkillsPage service={service} locale="en-US" />);
    await screen.findByText('Workflow assistant');

    // Categories moved out of the create/edit form into their own dialog,
    // reached from the row more-actions menu.
    fireEvent.click(await screen.findByRole('button', { name: /More actions/u }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Classification and tags' }));
    const dialog = await screen.findByRole('dialog', { name: /Classification and tags/u });

    fireEvent.click(within(dialog).getByRole('button', { name: 'Categories' }));
    const option = within(dialog).getByRole('option', { name: /Automation/u });
    // The fixture package already carries the automation category.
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
    await waitFor(() => expect(updatePackage).toHaveBeenCalledWith('package-1', expect.objectContaining({ categories: ['automation'] })));
    expect(await screen.findByText('Skill package updated.')).toBeTruthy();
  });

  it('shows form validation instead of dispatching an invalid create', async () => {
    const { service, createPackage } = createService();
    render(<AdminSkillsPage service={service} locale="en-US" />);
    await screen.findByText('Workflow assistant');

    fireEvent.click(screen.getByRole('button', { name: /New skill package/u }));
    fireEvent.click(await screen.findByRole('button', { name: 'Fill in manually' }));
    const dialog = await screen.findByRole('dialog', { name: /New skill package/u });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }));

    // The summary alert carries the required artifact message; identities are system-generated.
    expect((await within(dialog).findAllByText('Enter an artifact version label.')).length).toBeGreaterThan(0);
    expect(within(dialog).queryByLabelText(/Skill key/u)).toBeNull();
    expect(within(dialog).queryByLabelText(/^Code\b/u)).toBeNull();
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

  it('updates the package and its corresponding artifact together from the edit dialog', async () => {
    const artifact: EnterpriseSkillArtifact = {
      id: 'artifact-1',
      versionLabel: '1.0.0',
      source: { kind: 'drive_file', driveUri: 'drive://spaces/space-1/nodes/archive-1', checksumSha256: 'a'.repeat(64), sizeBytes: '2048' },
      invocationKind: 'local-workflow',
      entrypoint: 'SKILL.md',
      status: 'draft',
      capabilityKeys: ['search.web'],
      publishedAt: null,
      createdAt: '2026-12-01T09:00:00.000Z',
    };
    const { service, updatePackage, updateArtifact } = createService([skillPackage], [artifact]);
    render(<AdminSkillsPage service={service} locale="en-US" />);
    await screen.findByText('Workflow assistant');

    fireEvent.click(screen.getByRole('button', { name: 'Edit' }));
    const dialog = await screen.findByRole('dialog', { name: /Edit skill package/u });
    const versionInput = await within(dialog).findByLabelText(/Version label/u) as HTMLInputElement;
    expect(versionInput.value).toBe('1.0.0');
    const statusSelect = within(dialog).getByLabelText(/Publication status/u) as HTMLSelectElement;
    expect(statusSelect.value).toBe('draft');
    expect(within(dialog).getAllByText('drive://spaces/space-1/nodes/archive-1').length).toBeGreaterThan(0);
    fireEvent.change(versionInput, { target: { value: '1.0.1' } });
    fireEvent.change(statusSelect, { target: { value: 'published' } });
    fireEvent.change(within(dialog).getByLabelText(/Display name/u), { target: { value: 'Workflow assistant v2' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(updateArtifact).toHaveBeenCalledTimes(1));
    expect(updateArtifact.mock.calls[0]?.[0]).toBe('package-1');
    expect(updateArtifact.mock.calls[0]?.[1]).toBe('artifact-1');
    expect(updateArtifact.mock.calls[0]?.[2]).toMatchObject({
      versionLabel: '1.0.1',
      status: 'published',
      entrypoint: 'SKILL.md',
      invocationKind: 'local-workflow',
      source: {
        kind: 'drive_file',
        driveUri: 'drive://spaces/space-1/nodes/archive-1',
        checksumSha256: 'a'.repeat(64),
        sizeBytes: '2048',
      },
    });
    await waitFor(() => expect(updatePackage).toHaveBeenCalledTimes(1));
    expect(updatePackage.mock.calls[0]?.[1]).toMatchObject({ displayName: 'Workflow assistant v2' });
    expect(await screen.findByText('Skill package updated.')).toBeTruthy();
  });

  it('opens an artifact edit dialog from the more-actions menu prefilled like creation', async () => {
    const artifact: EnterpriseSkillArtifact = {
      id: 'artifact-1',
      versionLabel: '1.0.0',
      source: { kind: 'drive_directory', driveUri: 'drive://spaces/space-1/nodes/folder-1' },
      invocationKind: 'local-workflow',
      entrypoint: 'main.skill.md',
      status: 'draft',
      capabilityKeys: [],
      publishedAt: null,
      createdAt: '2026-12-01T09:00:00.000Z',
    };
    const { service, updateArtifact } = createService([skillPackage], [artifact]);
    render(<AdminSkillsPage service={service} locale="en-US" />);
    await screen.findByText('Workflow assistant');

    fireEvent.click(screen.getByRole('button', { name: /More actions/u }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Edit artifact' }));
    const dialog = await screen.findByRole('dialog', { name: 'Edit artifact' });
    const versionInput = await within(dialog).findByLabelText(/Version label/u) as HTMLInputElement;
    expect(versionInput.value).toBe('1.0.0');
    expect((within(dialog).getByLabelText(/Entrypoint/u) as HTMLInputElement).value).toBe('main.skill.md');
    expect((within(dialog).getByRole('radio', { name: /Drive directory/u }) as HTMLInputElement).checked).toBe(true);
    fireEvent.change(within(dialog).getByLabelText(/Publication status/u), { target: { value: 'published' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(updateArtifact).toHaveBeenCalledTimes(1));
    expect(updateArtifact.mock.calls[0]?.[0]).toBe('package-1');
    expect(updateArtifact.mock.calls[0]?.[1]).toBe('artifact-1');
    expect(updateArtifact.mock.calls[0]?.[2]).toMatchObject({
      versionLabel: '1.0.0',
      status: 'published',
      source: { kind: 'drive_directory', driveUri: 'drive://spaces/space-1/nodes/folder-1' },
    });
    expect(await screen.findByText('Artifact updated.')).toBeTruthy();
  });

  it('opens the artifact edit dialog for the artifact selected in the detail drawer and keeps per-artifact drafts', async () => {
    const artifacts: readonly EnterpriseSkillArtifact[] = [
      {
        id: 'artifact-1',
        versionLabel: '1.0.0',
        source: { kind: 'drive_directory', driveUri: 'drive://spaces/space-1/nodes/folder-1' },
        invocationKind: 'local-workflow',
        entrypoint: 'main.skill.md',
        status: 'published',
        capabilityKeys: [],
        publishedAt: '2026-12-01T09:00:00.000Z',
        createdAt: '2026-12-01T09:00:00.000Z',
      },
      {
        id: 'artifact-2',
        versionLabel: '2.0.0',
        source: { kind: 'git', repositoryUrl: 'https://git.example.com/team/skills.git', repositoryPath: '.', gitRef: 'main' },
        invocationKind: 'local-workflow',
        entrypoint: 'SKILL.md',
        status: 'draft',
        capabilityKeys: [],
        publishedAt: null,
        createdAt: '2026-12-02T09:00:00.000Z',
      },
    ];
    const { service, updateArtifact } = createService([skillPackage], artifacts);
    render(<AdminSkillsPage service={service} locale="en-US" />);
    await screen.findByText('Workflow assistant');

    fireEvent.click(screen.getByRole('button', { name: /Workflow assistant/u }));
    const drawer = await screen.findByRole('dialog', { name: /Workflow assistant/u });
    await within(drawer).findByText('main.skill.md');
    fireEvent.click(within(drawer).getByRole('tab', { name: /2\.0\.0/u }));
    fireEvent.click(within(drawer).getByRole('button', { name: 'More actions' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Edit artifact' }));

    const dialog = await screen.findByRole('dialog', { name: 'Edit artifact' });
    const versionInput = await within(dialog).findByLabelText(/Version label/u) as HTMLInputElement;
    expect(versionInput.value).toBe('2.0.0');
    expect((within(dialog).getByRole('radio', { name: /Git repository/u }) as HTMLInputElement).checked).toBe(true);

    fireEvent.change(versionInput, { target: { value: '2.0.1' } });
    fireEvent.click(within(dialog).getByRole('tab', { name: /1\.0\.0/u }));
    fireEvent.click(within(dialog).getByRole('tab', { name: /2\.0\.0/u }));
    expect((within(dialog).getByLabelText(/Version label/u) as HTMLInputElement).value).toBe('2.0.1');

    fireEvent.change(within(dialog).getByLabelText(/Publication status/u), { target: { value: 'published' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(updateArtifact).toHaveBeenCalledTimes(1));
    expect(updateArtifact.mock.calls[0]?.[1]).toBe('artifact-2');
    expect(updateArtifact.mock.calls[0]?.[2]).toMatchObject({
      versionLabel: '2.0.1',
      status: 'published',
      source: {
        kind: 'git',
        repositoryUrl: 'https://git.example.com/team/skills.git',
        repositoryPath: '.',
        gitRef: 'main',
      },
    });
  });

  it('refuses to yank the last published artifact of an active package from the edit dialog', async () => {
    const artifact: EnterpriseSkillArtifact = {
      id: 'artifact-1',
      versionLabel: '1.0.0',
      source: { kind: 'drive_directory', driveUri: 'drive://spaces/space-1/nodes/folder-1' },
      invocationKind: 'local-workflow',
      entrypoint: 'SKILL.md',
      status: 'published',
      capabilityKeys: [],
      publishedAt: '2026-12-01T09:00:00.000Z',
      createdAt: '2026-12-01T09:00:00.000Z',
    };
    const { service, updateArtifact } = createService([skillPackage], [artifact]);
    render(<AdminSkillsPage service={service} locale="en-US" />);
    await screen.findByText('Workflow assistant');

    fireEvent.click(screen.getByRole('button', { name: /More actions/u }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Edit artifact' }));
    const dialog = await screen.findByRole('dialog', { name: 'Edit artifact' });
    const statusSelect = await within(dialog).findByLabelText(/Publication status/u);
    fireEvent.change(statusSelect, { target: { value: 'yanked' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }));

    expect(within(dialog).getByRole('alert').textContent).toContain(
      'An enabled skill package requires at least one published artifact version.',
    );
    expect(updateArtifact).not.toHaveBeenCalled();
  });

  it('keeps the opened detail drawer in sync after editing the package', async () => {
    const { service, updatePackage } = createService();
    updatePackage.mockResolvedValueOnce({ ...skillPackage, name: 'Workflow assistant v2' });
    render(<AdminSkillsPage service={service} locale="en-US" />);
    await screen.findByText('Workflow assistant');

    fireEvent.click(screen.getByRole('button', { name: /Workflow assistant/u }));
    const detail = await screen.findByRole('dialog', { name: /Workflow assistant/u });
    fireEvent.click(within(detail).getByRole('button', { name: 'Edit skill package' }));
    const dialog = await screen.findByRole('dialog', { name: /Edit skill package/u });
    fireEvent.change(within(dialog).getByLabelText(/Display name/u), { target: { value: 'Workflow assistant v2' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(updatePackage).toHaveBeenCalledTimes(1));
    expect(await within(detail).findByRole('heading', { name: 'Workflow assistant v2' })).toBeTruthy();
  });

  it('opens the folder picker from the dropzone and keeps the ZIP picker explicit', async () => {
    const { service } = createService();
    render(<AdminSkillsPage service={service} locale="en-US" />);
    await screen.findByText('Workflow assistant');

    fireEvent.click(screen.getByRole('button', { name: /New skill package/u }));
    const importDialog = await screen.findByRole('dialog', { name: /Import skill/u });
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
    const skillMd = new File(['---\nname: picker-skill\ndescription: Picked with the directory API.\n---\n# Skill\n'], 'SKILL.md', { type: 'text/markdown' });
    const root = {
      kind: 'directory' as const,
      name: 'my-skill',
      async *values() {
        yield { kind: 'file' as const, name: 'SKILL.md', getFile: async () => skillMd };
      },
    };
    Object.defineProperty(window, 'showDirectoryPicker', { configurable: true, value: vi.fn(async () => root) });
    render(<AdminSkillsPage service={service} locale="en-US" uploadPort={uploadPort} />);
    await screen.findByText('Workflow assistant');

    fireEvent.click(screen.getByRole('button', { name: /New skill package/u }));
    const importDialog = await screen.findByRole('dialog', { name: /Import skill/u });
    fireEvent.click(within(importDialog).getByRole('button', { name: 'Drag a folder or ZIP here, or click to choose a folder' }));

    const dialog = await screen.findByRole('dialog', { name: /New skill package/u });
    expect(uploadPort.uploadAttachment).toHaveBeenCalledTimes(1);
    expect(uploadPort.uploadAttachment.mock.calls[0]?.[0].fileName).toBe('my-skill.zip');
    expect((within(dialog).getByLabelText(/Display name/u) as HTMLInputElement).value).toBe('picker-skill');
    expect((within(dialog).getByLabelText(/Entrypoint/u) as HTMLInputElement).value).toBe('SKILL.md');
  });

  it('imports a skill folder first, then opens the create form autofilled', async () => {
    const { service } = createService();
    const uploadPort = createFakeDriveUploadPort();
    render(<AdminSkillsPage service={service} locale="en-US" uploadPort={uploadPort} />);
    await screen.findByText('Workflow assistant');

    fireEvent.click(screen.getByRole('button', { name: /New skill package/u }));
    const importDialog = await screen.findByRole('dialog', { name: /Import skill/u });
    const skillMd = new File(['---\nname: uploaded-workflow\ndescription: Does uploaded things.\n---\n# Uploaded workflow\n'], 'SKILL.md', { type: 'text/markdown' });
    Object.defineProperty(skillMd, 'webkitRelativePath', { value: 'uploaded-workflow/SKILL.md' });
    const script = new File(['print(1)\n'], 'run.py', { type: 'text/x-python' });
    Object.defineProperty(script, 'webkitRelativePath', { value: 'uploaded-workflow/scripts/run.py' });
    fireEvent.change(within(importDialog).getByLabelText('Select folder'), { target: { files: [skillMd, script] } });

    const dialog = await screen.findByRole('dialog', { name: /New skill package/u });
    expect(uploadPort.uploadAttachment).toHaveBeenCalledTimes(1);
    expect(uploadPort.uploadAttachment.mock.calls[0]?.[0].fileName).toBe('uploaded-workflow.zip');
    expect((within(dialog).getByLabelText(/Display name/u) as HTMLInputElement).value).toBe('uploaded-workflow');
    expect(within(dialog).queryByLabelText(/Skill key/u)).toBeNull();
    expect(within(dialog).queryByLabelText(/^Code\b/u)).toBeNull();
    expect((within(dialog).getByLabelText(/Summary/u) as HTMLInputElement).value).toBe('Does uploaded things.');
    expect(await within(dialog).findByText('Archive stored')).toBeTruthy();
  });

  it('packages a selected folder that wraps the skill in one top-level directory', async () => {
    const { service } = createService();
    const uploadPort = createFakeDriveUploadPort();
    render(<AdminSkillsPage service={service} locale="en-US" uploadPort={uploadPort} />);
    await screen.findByText('Workflow assistant');

    fireEvent.click(screen.getByRole('button', { name: /New skill package/u }));
    const importDialog = await screen.findByRole('dialog', { name: /Import skill/u });
    const skillMd = new File(['---\nname: parent-skill\ndescription: Packaged in a top-level folder.\n---\n# Parent skill\n'], 'SKILL.md', { type: 'text/markdown' });
    Object.defineProperty(skillMd, 'webkitRelativePath', { value: 'skills/my-skill/SKILL.md' });
    const script = new File(['print(1)\n'], 'run.py', { type: 'text/x-python' });
    Object.defineProperty(script, 'webkitRelativePath', { value: 'skills/my-skill/scripts/run.py' });
    fireEvent.change(within(importDialog).getByLabelText('Select folder'), { target: { files: [skillMd, script] } });

    const dialog = await screen.findByRole('dialog', { name: /New skill package/u });
    expect(uploadPort.uploadAttachment).toHaveBeenCalledTimes(1);
    expect(uploadPort.uploadAttachment.mock.calls[0]?.[0].fileName).toBe('skills.zip');
    expect((within(dialog).getByLabelText(/Display name/u) as HTMLInputElement).value).toBe('parent-skill');
    expect((within(dialog).getByLabelText(/Entrypoint/u) as HTMLInputElement).value).toBe('my-skill/SKILL.md');
  });

  it('guides instead of uploading when the browser does not provide folder paths', async () => {
    const { service } = createService();
    const uploadPort = createFakeDriveUploadPort();
    render(<AdminSkillsPage service={service} locale="en-US" uploadPort={uploadPort} />);
    await screen.findByText('Workflow assistant');

    fireEvent.click(screen.getByRole('button', { name: /New skill package/u }));
    const importDialog = await screen.findByRole('dialog', { name: /Import skill/u });
    const skillMd = new File(['---\nname: plain-skill\ndescription: No folder paths.\n---\n'], 'SKILL.md', { type: 'text/markdown' });
    fireEvent.change(within(importDialog).getByLabelText('Select folder'), { target: { files: [skillMd] } });

    expect(await within(importDialog).findByText(/did not return the selected folder paths/u)).toBeTruthy();
    expect(uploadPort.uploadAttachment).not.toHaveBeenCalled();
    expect(screen.queryByRole('dialog', { name: /New skill package/u })).toBeNull();
  });

  it('rejects a folder without SKILL.md in the import dialog', async () => {
    const { service } = createService();
    const uploadPort = createFakeDriveUploadPort();
    render(<AdminSkillsPage service={service} locale="en-US" uploadPort={uploadPort} />);
    await screen.findByText('Workflow assistant');

    fireEvent.click(screen.getByRole('button', { name: /New skill package/u }));
    const importDialog = await screen.findByRole('dialog', { name: /Import skill/u });
    const readme = new File(['# hi\n'], 'README.md', { type: 'text/markdown' });
    Object.defineProperty(readme, 'webkitRelativePath', { value: 'some-folder/README.md' });
    fireEvent.change(within(importDialog).getByLabelText('Select folder'), { target: { files: [readme] } });

    expect(await within(importDialog).findByText('No SKILL.md file was found. A skill folder or ZIP must contain SKILL.md.')).toBeTruthy();
    expect(uploadPort.uploadAttachment).not.toHaveBeenCalled();
    expect(screen.queryByRole('dialog', { name: /New skill package/u })).toBeNull();
  });

  it('rejects a ZIP without SKILL.md before uploading', async () => {
    const { service } = createService();
    const uploadPort = createFakeDriveUploadPort();
    render(<AdminSkillsPage service={service} locale="en-US" uploadPort={uploadPort} />);
    await screen.findByText('Workflow assistant');

    fireEvent.click(screen.getByRole('button', { name: /New skill package/u }));
    const importDialog = await screen.findByRole('dialog', { name: /Import skill/u });
    const blob = createStoredZipArchive([{ name: 'README.md', data: new TextEncoder().encode('# hi\n').buffer }]);
    const file = new File([blob], 'no-skill.zip', { type: 'application/zip' });
    fireEvent.change(within(importDialog).getByLabelText('Select ZIP file'), { target: { files: [file] } });

    expect(await within(importDialog).findByText('No SKILL.md file was found. A skill folder or ZIP must contain SKILL.md.')).toBeTruthy();
    expect(uploadPort.uploadAttachment).not.toHaveBeenCalled();
    expect(screen.queryByRole('dialog', { name: /New skill package/u })).toBeNull();
  });

  it('creates an artifact from the detail drawer', async () => {
    const { service, createArtifact } = createService();
    render(<AdminSkillsPage service={service} locale="en-US" drivePickerPort={createFakeDrivePickerPort()} />);
    await screen.findByText('Workflow assistant');

    fireEvent.click(screen.getByRole('button', { name: /Workflow assistant/u }));
    const drawer = await screen.findByRole('dialog', { name: /Workflow assistant/u });
    fireEvent.click(within(drawer).getByRole('button', { name: /Add artifact/u }));
    const dialog = await screen.findByRole('dialog', { name: /Add artifact/u });
    fireEvent.change(within(dialog).getByLabelText(/Version label/u), { target: { value: '1.2.0' } });
    fireEvent.change(within(dialog).getByLabelText(/Entrypoint/u), { target: { value: 'main.skill.md' } });
    fireEvent.click(within(dialog).getByRole('radio', { name: /Drive directory/u }));
    fireEvent.click(within(dialog).getByRole('button', { name: 'Select folder' }));
    const picker = await screen.findByRole('dialog', { name: /Select a Drive folder/u });
    fireEvent.click((await within(picker).findAllByRole('button', { name: 'Select folder' }))[0] as HTMLElement);
    fireEvent.click(within(picker).getByRole('button', { name: 'Confirm' }));
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(createArtifact).toHaveBeenCalledTimes(1));
    expect(createArtifact.mock.calls[0]?.[0]).toBe('package-1');
    expect(await screen.findByText('Artifact created.')).toBeTruthy();
  });

  it('shows source-specific artifact fields and uploads a ZIP archive through the Drive client', async () => {
    const { service, createArtifact } = createService();
    const uploadPort = createFakeDriveUploadPort();
    render(<AdminSkillsPage service={service} locale="en-US" uploadPort={uploadPort} />);
    await screen.findByText('Workflow assistant');

    fireEvent.click(screen.getByRole('button', { name: /Workflow assistant/u }));
    const detail = await screen.findByRole('dialog', { name: /Workflow assistant/u });
    fireEvent.click(within(detail).getByRole('button', { name: /Add artifact/u }));
    const dialog = await screen.findByRole('dialog', { name: /Add artifact/u });
    // The ZIP upload source is the default (first tab).
    expect(within(dialog).getByLabelText(/Select ZIP file/u)).toBeTruthy();

    fireEvent.click(within(dialog).getByRole('radio', { name: /Drive directory/u }));
    expect(within(dialog).getByRole('button', { name: 'Select folder' })).toBeTruthy();

    fireEvent.click(within(dialog).getByRole('radio', { name: /Git repository/u }));
    expect(within(dialog).queryByRole('button', { name: 'Select folder' })).toBeNull();
    expect(within(dialog).getByLabelText(/Git repository URL/u)).toBeTruthy();

    fireEvent.click(within(dialog).getByRole('radio', { name: /Uploaded archive/u }));
    // No manual checksum/size fields: the descriptor comes from the upload.
    expect(within(dialog).queryByLabelText(/SHA-256 checksum/u)).toBeNull();
    const file = uploadedSkillArchiveFile();
    const checksum = await fileSha256(file);
    fireEvent.change(within(dialog).getByLabelText(/Select ZIP file/u), { target: { files: [file] } });
    expect(await within(dialog).findByText('drive://spaces/space-1/nodes/node-upload-1')).toBeTruthy();
    expect(uploadPort.uploadAttachment).toHaveBeenCalledTimes(1);
    expect(uploadPort.uploadAttachment.mock.calls[0]?.[0].fileName).toBe('workflow.zip');

    fireEvent.change(within(dialog).getByLabelText(/Version label/u), { target: { value: '1.3.0' } });
    // The detected SKILL.md path is adopted as the entrypoint suggestion.
    expect((within(dialog).getByLabelText(/Entrypoint/u) as HTMLInputElement).value).toBe('SKILL.md');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(createArtifact).toHaveBeenCalledTimes(1));
    expect(createArtifact.mock.calls[0]?.[1].source).toEqual({
      kind: 'drive_file',
      driveUri: 'drive://spaces/space-1/nodes/node-upload-1',
      checksumSha256: checksum,
      sizeBytes: String(file.size),
    });
  });

  it('switches between artifacts with tabs in the detail drawer', async () => {
    const artifacts: readonly EnterpriseSkillArtifact[] = [
      {
        id: 'artifact-1',
        versionLabel: '1.2.0',
        source: { kind: 'drive_file', driveUri: 'drive://spaces/space-1/nodes/archive-1', checksumSha256: 'a'.repeat(64), sizeBytes: '1048576' },
        invocationKind: 'local-workflow',
        entrypoint: 'main.skill.md',
        status: 'published',
        capabilityKeys: ['search.web'],
        publishedAt: '2026-12-01T09:00:00.000Z',
        createdAt: '2026-11-30T09:00:00.000Z',
      },
      {
        id: 'artifact-2',
        versionLabel: '1.1.0',
        source: { kind: 'git', repositoryUrl: 'https://git.example.com/team/skills.git', repositoryPath: 'mcp/tools', gitRef: 'v1' },
        invocationKind: 'mcp-tool',
        entrypoint: 'tools.mcp.json',
        status: 'draft',
        capabilityKeys: [],
        publishedAt: null,
        createdAt: '2026-11-15T09:00:00.000Z',
      },
      {
        id: 'artifact-3',
        versionLabel: '1.2.0',
        source: { kind: 'upload', storageKey: `${'c'.repeat(64)}.zip`, checksumSha256: 'c'.repeat(64), sizeBytes: '2048' },
        invocationKind: 'process-adapter',
        entrypoint: 'run.sh',
        status: 'published',
        capabilityKeys: ['shell.exec'],
        publishedAt: '2026-12-02T09:00:00.000Z',
        createdAt: '2026-12-01T09:00:00.000Z',
      },
    ];
    const { service, listArtifacts } = createService([skillPackage], artifacts);
    render(<AdminSkillsPage service={service} locale="en-US" />);
    await screen.findByText('Workflow assistant');

    fireEvent.click(screen.getByRole('button', { name: /Workflow assistant/u }));
    const drawer = await screen.findByRole('dialog', { name: /Workflow assistant/u });
    expect(within(drawer).getByText('Long description.')).toBeTruthy();

    // One tab per artifact; the first artifact is selected by default.
    const tabs = await within(drawer).findAllByRole('tab');
    expect(tabs).toHaveLength(3);
    expect(within(drawer).getByRole('tablist', { name: 'Artifact versions' })).toBeTruthy();
    expect(listArtifacts).toHaveBeenCalledWith('package-1', expect.any(AbortSignal));
    const firstPanel = within(drawer).getByRole('tabpanel');
    expect(tabs[0]?.getAttribute('aria-selected')).toBe('true');
    expect(within(firstPanel).getByText('main.skill.md')).toBeTruthy();
    expect(within(firstPanel).getByText('search.web')).toBeTruthy();
    expect(within(firstPanel).getByText('drive://spaces/space-1/nodes/archive-1')).toBeTruthy();
    expect(within(firstPanel).getByText('Drive archive')).toBeTruthy();
    expect(within(firstPanel).queryByText('tools.mcp.json')).toBeNull();

    fireEvent.click(within(drawer).getByRole('tab', { name: /1\.1\.0 · MCP tool · Draft/u }));
    const secondPanel = within(drawer).getByRole('tabpanel');
    expect(within(drawer).getByRole('tab', { name: /1\.1\.0/u }).getAttribute('aria-selected')).toBe('true');
    expect(within(secondPanel).getByText('tools.mcp.json')).toBeTruthy();
    expect(within(secondPanel).getByText('MCP tool')).toBeTruthy();
    expect(within(secondPanel).getByText('Draft')).toBeTruthy();
    expect(within(secondPanel).getByText('https://git.example.com/team/skills.git')).toBeTruthy();
    expect(within(secondPanel).queryByText('main.skill.md')).toBeNull();

    // A repeated version label is disambiguated with its invocation kind.
    const duplicateTab = within(drawer).getByRole('tab', { name: /1\.2\.0 · Process adapter/u });
    expect(duplicateTab.textContent).toContain('Process adapter');
    fireEvent.click(duplicateTab);
    expect(within(within(drawer).getByRole('tabpanel')).getByText('run.sh')).toBeTruthy();

    // Arrow keys move selection (and focus) across artifact tabs, wrapping around.
    fireEvent.keyDown(duplicateTab, { key: 'ArrowRight' });
    expect(within(within(drawer).getByRole('tabpanel')).getByText('main.skill.md')).toBeTruthy();
    fireEvent.keyDown(within(drawer).getByRole('tab', { name: /1\.2\.0 · Local workflow/u }), { key: 'ArrowLeft' });
    expect(within(within(drawer).getByRole('tabpanel')).getByText('run.sh')).toBeTruthy();
  });

  it('downloads an uploaded ZIP artifact from the detail drawer artifact actions menu', async () => {
    const artifact: EnterpriseSkillArtifact = {
      id: 'artifact-1',
      versionLabel: '1.2.0',
      source: { kind: 'drive_file', driveUri: 'drive://spaces/space-1/nodes/archive-1', checksumSha256: 'a'.repeat(64), sizeBytes: '1048576' },
      invocationKind: 'local-workflow',
      entrypoint: 'main.skill.md',
      status: 'published',
      capabilityKeys: [],
      publishedAt: '2026-12-01T09:00:00.000Z',
      createdAt: '2026-11-30T09:00:00.000Z',
    };
    const { service } = createService([skillPackage], [artifact]);
    const uploadPort = createFakeDriveUploadPort();
    const openSpy = vi.spyOn(window, 'open').mockReturnValue(null);
    render(<AdminSkillsPage service={service} locale="en-US" uploadPort={uploadPort} />);
    await screen.findByText('Workflow assistant');

    fireEvent.click(screen.getByRole('button', { name: /Workflow assistant/u }));
    const drawer = await screen.findByRole('dialog', { name: /Workflow assistant/u });
    await within(drawer).findByText('main.skill.md');
    fireEvent.click(within(drawer).getByRole('button', { name: 'More actions' }));
    const downloadItem = screen.getByRole('menuitem', { name: 'Download artifact' }) as HTMLButtonElement;
    expect(downloadItem.disabled).toBe(false);
    fireEvent.click(downloadItem);

    await waitFor(() => expect(uploadPort.resolveDownloadUrl).toHaveBeenCalledWith('drive://spaces/space-1/nodes/archive-1'));
    expect(openSpy).toHaveBeenCalledWith('https://drive.example.test/artifact.zip', '_blank', 'noopener,noreferrer');
    expect(await screen.findByText('Artifact download started.')).toBeTruthy();
    openSpy.mockRestore();
  });

  it('downloads the newest uploaded ZIP artifact from the package row more-actions menu', async () => {
    const artifacts: readonly EnterpriseSkillArtifact[] = [
      {
        id: 'artifact-git',
        versionLabel: '1.0.0',
        source: { kind: 'git', repositoryUrl: 'https://git.example.com/team/skills.git', repositoryPath: '.', gitRef: 'main' },
        invocationKind: 'local-workflow',
        entrypoint: 'SKILL.md',
        status: 'published',
        capabilityKeys: [],
        publishedAt: '2026-12-01T09:00:00.000Z',
        createdAt: '2026-12-02T09:00:00.000Z',
      },
      {
        id: 'artifact-upload',
        versionLabel: '1.1.0',
        source: { kind: 'drive_file', driveUri: 'drive://spaces/space-1/nodes/archive-1', checksumSha256: 'a'.repeat(64), sizeBytes: '2048' },
        invocationKind: 'local-workflow',
        entrypoint: 'SKILL.md',
        status: 'published',
        capabilityKeys: [],
        publishedAt: '2026-12-01T09:00:00.000Z',
        createdAt: '2026-12-01T09:00:00.000Z',
      },
    ];
    const { service, listArtifacts } = createService([skillPackage], artifacts);
    const uploadPort = createFakeDriveUploadPort();
    const openSpy = vi.spyOn(window, 'open').mockReturnValue(null);
    render(<AdminSkillsPage service={service} locale="en-US" uploadPort={uploadPort} />);
    await screen.findByText('Workflow assistant');

    fireEvent.click(screen.getByRole('button', { name: 'More actions' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Download artifact' }));

    await waitFor(() => expect(listArtifacts).toHaveBeenCalledWith('package-1'));
    await waitFor(() => expect(uploadPort.resolveDownloadUrl).toHaveBeenCalledWith('drive://spaces/space-1/nodes/archive-1'));
    expect(openSpy).toHaveBeenCalledWith('https://drive.example.test/artifact.zip', '_blank', 'noopener,noreferrer');
    openSpy.mockRestore();
  });

  it('disables artifact download in the detail drawer when the artifact has no ZIP archive', async () => {
    const artifact: EnterpriseSkillArtifact = {
      id: 'artifact-git',
      versionLabel: '1.0.0',
      source: { kind: 'git', repositoryUrl: 'https://git.example.com/team/skills.git', repositoryPath: '.', gitRef: 'main' },
      invocationKind: 'local-workflow',
      entrypoint: 'SKILL.md',
      status: 'published',
      capabilityKeys: [],
      publishedAt: '2026-12-01T09:00:00.000Z',
      createdAt: '2026-12-01T09:00:00.000Z',
    };
    const { service } = createService([skillPackage], [artifact]);
    render(<AdminSkillsPage service={service} locale="en-US" />);
    await screen.findByText('Workflow assistant');

    fireEvent.click(screen.getByRole('button', { name: /Workflow assistant/u }));
    const drawer = await screen.findByRole('dialog', { name: /Workflow assistant/u });
    await within(drawer).findByText('SKILL.md');
    fireEvent.click(within(drawer).getByRole('button', { name: 'More actions' }));
    expect((screen.getByRole('menuitem', { name: 'Download artifact' }) as HTMLButtonElement).disabled).toBe(true);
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
    expect(within(form).queryByLabelText(/Capability key/u)).toBeNull();
    fireEvent.change(within(form).getByLabelText(/Display name/u), { target: { value: 'Web search' } });
    fireEvent.click(within(form).getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(createCapability).toHaveBeenCalledTimes(1));
    expect(createCapability.mock.calls[0]?.[0]).toMatchObject({
      capabilityKey: expect.stringMatching(/^capability\.web-search-[a-z0-9]{16}$/u),
      displayName: 'Web search',
    });
    expect(await screen.findByText('Skill capability created.')).toBeTruthy();
  });

  it('creates a featured shelf with a package member through the service', async () => {
    const { service, upsertFeaturedShelf } = createService();
    render(<AdminSkillsPage service={service} locale="en-US" />);
    await screen.findByText('Workflow assistant');

    fireEvent.click(screen.getByRole('tab', { name: 'Featured skills' }));
    const featuredPanel = await screen.findByRole('tabpanel', { name: 'Featured skills' });
    fireEvent.click(within(featuredPanel).getByRole('button', { name: 'Featured shelves' }));
    const manager = await screen.findByRole('dialog', { name: /Featured shelves/u });
    expect(await within(manager).findByText('Featured main')).toBeTruthy();

    fireEvent.click(within(manager).getByRole('button', { name: /New shelf/u }));
    const form = await screen.findByRole('dialog', { name: /New shelf/u });
    expect(within(form).queryByLabelText(/Shelf code/u)).toBeNull();
    fireEvent.change(within(form).getByLabelText(/Shelf title/u), { target: { value: 'Featured main' } });
    fireEvent.change(within(form).getByLabelText(/Member skill package/u), { target: { value: 'workflow-assistant' } });
    fireEvent.click(within(form).getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(upsertFeaturedShelf).toHaveBeenCalledTimes(1));
    const command = upsertFeaturedShelf.mock.calls[0]?.[0];
    expect(command).toMatchObject({ title: 'Featured main' });
    expect(command).not.toHaveProperty('shelfCode');
    expect(command?.members).toEqual([expect.objectContaining({ itemKey: 'workflow-assistant' })]);
    expect(await screen.findByText('Featured shelf created.')).toBeTruthy();
  });

  it('allows personalizing a skill shelf code from the edit drawer', async () => {
    const { service, upsertFeaturedShelf } = createService();
    render(<AdminSkillsPage service={service} locale="en-US" />);
    await screen.findByText('Workflow assistant');

    fireEvent.click(screen.getByRole('tab', { name: 'Featured skills' }));
    const featuredPanel = await screen.findByRole('tabpanel', { name: 'Featured skills' });
    fireEvent.click(within(featuredPanel).getByRole('button', { name: 'Featured shelves' }));
    const manager = await screen.findByRole('dialog', { name: /Featured shelves/u });
    await within(manager).findByText('Featured main');
    fireEvent.click(within(manager).getByRole('button', { name: 'Edit' }));
    const form = await screen.findByRole('dialog', { name: 'Edit shelf' });
    const codeInput = within(form).getByLabelText(/^Shelf code/u) as HTMLInputElement;
    expect(codeInput.value).toBe('featured-main');
    fireEvent.change(codeInput, { target: { value: 'featured-team-picks' } });
    fireEvent.click(within(form).getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(upsertFeaturedShelf).toHaveBeenCalledTimes(1));
    expect(upsertFeaturedShelf.mock.calls[0]?.[0]).toMatchObject({
      shelfCode: 'featured-team-picks',
      previousShelfCode: 'featured-main',
      title: 'Featured main',
    });
    expect(await screen.findByText('Featured shelf updated.')).toBeTruthy();
  });

  it('saves the visibility policy through the service', async () => {
    const { service, updateVisibilityPolicy } = createService();
    render(<AdminSkillsPage service={service} locale="en-US" />);
    await screen.findByText('Workflow assistant');

    fireEvent.click(screen.getByRole('tab', { name: 'Distribution policies' }));
    expect(await screen.findByText('Distribution policies unavailable')).toBeTruthy();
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

  it('renders bulk actions in the selection bar and updates selected skills', async () => {
    const { service, updatePackageStatus } = createService();
    const { container } = render(<AdminSkillsPage service={service} locale="en-US" />);
    await screen.findByText('Workflow assistant');
    const bar = container.querySelector('.ea-bulk-selection-bar') as HTMLElement;
    const toolbar = container.querySelector('.ea-table-toolbar') as HTMLElement;
    expect(within(bar).getByText('0 selected')).toBeTruthy();
    expect(within(bar).getByRole('button', { name: 'Enable all disabled skills' })).toBeTruthy();
    expect(within(bar).getByRole('button', { name: 'Disable all active skills' })).toBeTruthy();
    expect(within(toolbar).queryByRole('button', { name: 'Enable all disabled skills' })).toBeNull();

    fireEvent.click(screen.getByRole('checkbox', { name: 'Select Workflow assistant' }));
    expect(within(bar).getByText('1 selected')).toBeTruthy();
    fireEvent.click(within(bar).getByRole('button', { name: 'Disable selected' }));
    await waitFor(() => expect(updatePackageStatus).toHaveBeenCalledWith('package-1', 'disabled'));
  });

  it('offers categories for filtering without a category manager in the list toolbar', async () => {
    const { service, listPackages } = createService();
    render(<AdminSkillsPage service={service} locale="en-US" />);
    await screen.findByText('Workflow assistant');

    // Category administration lives on the categories tab; the list toolbar
    // itself only filters by the served categories.
    expect(screen.queryByRole('button', { name: 'Manage categories' })).toBeNull();
    expect(screen.getByRole('option', { name: 'Automation' })).toBeTruthy();

    fireEvent.change(screen.getByLabelText('Skill category'), { target: { value: 'automation' } });
    await waitFor(() => expect(listPackages).toHaveBeenLastCalledWith(expect.objectContaining({ categoryCode: 'automation', page: 1 })));
  });

  it('renders the documented top tabs with the skill list selected by default', async () => {
    const { service } = createService();
    render(<AdminSkillsPage service={service} locale="en-US" />);
    await screen.findByText('Workflow assistant');

    for (const tabName of ['Client preview', 'Skill list', 'Featured skills', 'Categories', 'Distribution policies', 'Member custom skills']) {
      expect(screen.getByRole('tab', { name: tabName })).toBeTruthy();
    }
    expect(screen.getByRole('tab', { name: 'Skill list' }).getAttribute('aria-selected')).toBe('true');

    fireEvent.click(screen.getByRole('tab', { name: 'Member custom skills' }));
    expect(await screen.findByText('Member custom skills unavailable')).toBeTruthy();
    expect(screen.getByText(/does not publish a member-custom-skill policy operation/u)).toBeTruthy();
  });

  it('previews the client skills page with the featured strip and category chips', async () => {
    const { service, listMarketplaceSkills } = createService();
    const { container } = render(<AdminSkillsPage service={service} locale="en-US" />);
    await screen.findByText('Workflow assistant');

    fireEvent.click(screen.getByRole('tab', { name: 'Client preview' }));
    expect(await screen.findByRole('heading', { name: 'Featured skills' })).toBeTruthy();
    expect(await screen.findByRole('heading', { name: 'Recommended' })).toBeTruthy();
    // The preview panel body is the fill-page scroll region for the stacked
    // featured strip and recommended grid (shell styles.css).
    expect(container.querySelector('.ea-skills-panel-body.ea-skills-preview-catalog')).toBeTruthy();
    // The storefront grid defaults to the unfiltered catalog (the All chip),
    // exactly like the member client.
    await waitFor(
      () => expect(listMarketplaceSkills).toHaveBeenCalledWith(expect.objectContaining({ page: 1, pageSize: 48 })),
      { timeout: 3000 },
    );
    expect(listMarketplaceSkills.mock.calls[0]?.[0]).not.toHaveProperty('categoryCode');
    expect(screen.getByRole('button', { name: 'All' }).getAttribute('aria-pressed')).toBe('true');
    // The card footer carries the served usage count, compact-formatted
    // (featured strip and grid both render it for the same served row).
    expect((await screen.findAllByText(/uses/u)).length).toBeGreaterThan(0);

    const chip = await screen.findByRole('button', { name: 'Automation' });
    fireEvent.click(chip);
    await waitFor(
      () => expect(listMarketplaceSkills).toHaveBeenCalledWith(expect.objectContaining({ categoryCode: 'automation', page: 1, pageSize: 48 })),
      { timeout: 3000 },
    );
  });

  it('sorts the preview grid by usage and latest like the client catalog', async () => {
    const newerLowUsage: EnterpriseMarketplaceSkill = {
      ...marketplaceSkill,
      id: 'skill-low',
      packageId: 'package-low',
      name: 'Quiet skill',
      featured: false,
      installCount: '12',
      version: '1',
      updatedAt: '2026-12-01T09:00:00.000Z',
    };
    const olderHighUsage: EnterpriseMarketplaceSkill = {
      ...marketplaceSkill,
      id: 'skill-high',
      packageId: 'package-high',
      name: 'Popular skill',
      featured: false,
      installCount: '999000',
      version: '2',
      updatedAt: '2026-11-01T09:00:00.000Z',
    };
    const { service } = createService([skillPackage], [], [featuredShelfFixture], [category], [olderHighUsage, newerLowUsage]);
    render(<AdminSkillsPage service={service} locale="en-US" />);
    await screen.findByText('Workflow assistant');

    fireEvent.click(screen.getByRole('tab', { name: 'Client preview' }));
    expect(await screen.findByText('Quiet skill')).toBeTruthy();
    const gridCardIds = (): (string | null)[] =>
      Array.from(document.querySelectorAll('[data-skills-grid] [data-skill-card]'))
        .map((element) => element.getAttribute('data-skill-card'));
    // No explicit sort configuration: the newest skill leads the grid.
    expect(screen.getByRole('button', { name: 'Latest' }).getAttribute('aria-pressed')).toBe('true');
    expect(gridCardIds()).toEqual(['skill-low', 'skill-high']);

    fireEvent.click(screen.getByRole('button', { name: 'Usage' }));
    await waitFor(() => expect(gridCardIds()).toEqual(['skill-high', 'skill-low']));

    // Comprehensive keeps the served order for equally unfeatured rows.
    fireEvent.click(screen.getByRole('button', { name: 'Comprehensive' }));
    await waitFor(() => expect(gridCardIds()).toEqual(['skill-high', 'skill-low']));

    fireEvent.click(screen.getByRole('button', { name: 'Latest' }));
    await waitFor(() => expect(gridCardIds()).toEqual(['skill-low', 'skill-high']));
  });

  it('rotates the preview featured strip in batches of five', async () => {
    const shelf: EnterpriseFeaturedShelf = {
      ...featuredShelfFixture,
      items: Array.from({ length: 6 }, (_, index) => ({
        itemKey: `member-${index + 1}`,
        sortOrder: index,
        installWithCollection: true,
        displayName: `Member ${index + 1}`,
        displayDescription: null,
      })),
    };
    const { service } = createService([skillPackage], [], [shelf], [category], []);
    render(<AdminSkillsPage service={service} locale="en-US" />);
    await screen.findByText('Workflow assistant');

    fireEvent.click(screen.getByRole('tab', { name: 'Client preview' }));
    expect(await screen.findByText('Member 1')).toBeTruthy();
    expect(screen.queryByText('Member 6')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Show another batch' }));
    expect(await screen.findByText('Member 6')).toBeTruthy();
    expect(screen.queryByText('Member 5')).toBeNull();
  });

  it('manages tenant categories on the categories tab, mirroring the plugins panel', async () => {
    const { service } = createService();
    render(<AdminSkillsPage service={service} locale="en-US" />);
    await screen.findByText('Workflow assistant');

    fireEvent.click(screen.getByRole('tab', { name: 'Categories' }));
    expect(await screen.findByText('Skill market')).toBeTruthy();
    expect(screen.getByText(/automation/u)).toBeTruthy();
    expect(screen.getByText('Top-level category')).toBeTruthy();
    expect(screen.getByRole('button', { name: /New category/u })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'View skills' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Edit' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Enable all disabled categories' })).toBeTruthy();
  });

  it('keeps login-scope categories editable while rendering shared capability rows read-only', async () => {
    const sharedCapability: EnterpriseSkillCapability = {
      ...capability,
      id: 'capability-shared',
      capabilityKey: 'platform.cap',
      name: 'Platform capability',
      shared: true,
    };
    const { service } = createService(
      [skillPackage],
      [],
      [featuredShelfFixture],
      [category],
      [marketplaceSkill],
      [sharedCapability],
    );
    render(<AdminSkillsPage service={service} locale="en-US" />);
    await screen.findByText('Workflow assistant');

    fireEvent.click(screen.getByRole('tab', { name: 'Categories' }));
    expect(await screen.findByText('Automation')).toBeTruthy();
    expect(screen.queryByText('Shared catalog (read-only)')).toBeNull();
    expect((screen.getByRole('button', { name: 'Edit' }) as HTMLButtonElement).disabled).toBe(false);
    expect((screen.getByRole('button', { name: 'Disable category' }) as HTMLButtonElement).disabled).toBe(false);
    expect((screen.getByRole('button', { name: 'Delete' }) as HTMLButtonElement).disabled).toBe(false);

    fireEvent.click(screen.getByRole('tab', { name: 'Skill list' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Manage capabilities' }));
    const manager = await screen.findByRole('dialog', { name: /Manage capabilities/u });
    expect(await within(manager).findByText('Platform capability')).toBeTruthy();
    expect(within(manager).getByText('Shared catalog (read-only)')).toBeTruthy();
    expect((within(manager).getByRole('button', { name: 'Edit' }) as HTMLButtonElement).disabled).toBe(true);
  });

  it('creates a category through the category form dialog', async () => {
    const { service, createCategory } = createService();
    render(<AdminSkillsPage service={service} locale="en-US" />);
    await screen.findByText('Workflow assistant');

    fireEvent.click(screen.getByRole('tab', { name: 'Categories' }));
    fireEvent.click(await screen.findByRole('button', { name: /New category/u }));
    const dialog = await screen.findByRole('dialog', { name: /New category/u });
    expect(within(dialog).queryByLabelText(/Category code/u)).toBeNull();
    expect(within(dialog).queryByLabelText(/Permission code/u)).toBeNull();
    fireEvent.change(within(dialog).getByLabelText(/Display name/u), { target: { value: 'Data analysis' } });
    fireEvent.change(within(dialog).getByLabelText(/Description/u), { target: { value: 'Data skills' } });
    const firstTagField = within(dialog).getByLabelText('Tags 1');
    fireEvent.change(firstTagField, { target: { value: 'alpha' } });
    fireEvent.keyDown(firstTagField, { key: 'Enter' });
    const secondTagField = within(dialog).getByLabelText('Tags 2');
    fireEvent.change(secondTagField, { target: { value: 'beta' } });
    fireEvent.keyDown(secondTagField, { key: 'Enter' });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Remove tag beta' }));
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(createCategory).toHaveBeenCalledTimes(1));
    expect(createCategory.mock.calls[0]?.[0]).toMatchObject({
      code: expect.stringMatching(/^data-analysis-[a-z0-9]{16}$/u),
      name: 'Data analysis',
      categoryType: 'skill_market',
      description: 'Data skills',
      tags: ['alpha'],
      visible: true,
      status: 1,
    });
    expect(await screen.findByText('Category created.')).toBeTruthy();
  });

  it('initializes categories from an industry template and refreshes the catalog', async () => {
    const { service } = createService();
    render(<AdminSkillsPage service={service} locale="en-US" />);
    await screen.findByText('Workflow assistant');

    fireEvent.click(screen.getByRole('tab', { name: 'Categories' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Initialize from industry template' }));
    const dialog = await screen.findByRole('dialog', { name: 'Skill category template library' });
    expect(await within(dialog).findByRole('option', { name: /General Enterprise Skill Taxonomy/ })).toBeTruthy();
    expect(service.listCategoryTemplates).toHaveBeenCalledTimes(1);
    fireEvent.click(within(dialog).getByRole('button', { name: 'Apply template' }));

    await waitFor(() => expect(service.applyCategoryTemplate).toHaveBeenCalledWith('skills-general', 'en-US'));
    expect(await screen.findByText('Template applied: 1 categories created, 0 existing categories reused.')).toBeTruthy();
  });

  it('initializes missing categories before importing an industry data template', async () => {
    const { service } = createService();
    render(<AdminSkillsPage service={service} locale="en-US" />);
    await screen.findByText('Workflow assistant');

    fireEvent.click(screen.getByRole('button', { name: 'Initialize data from template' }));
    const dialog = await screen.findByRole('dialog', { name: 'Skill data template library' });
    expect(await within(dialog).findByRole('option', { name: /General Enterprise Skill Data/ })).toBeTruthy();
    expect(service.listDataTemplates).toHaveBeenCalledTimes(1);
    expect(within(dialog).getByText('1 of 1 prerequisite categories are missing: skill-general-missing')).toBeTruthy();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Initialize categories & import data' }));

    await waitFor(() => expect(service.applyCategoryTemplate).toHaveBeenCalledWith('skills-general', 'en-US'));
    await waitFor(() => expect(service.applyDataTemplate).toHaveBeenCalledWith('skills-general', 'en-US'));
    expect(await screen.findByText('Data template applied: 2 created, 1 reused, 3 total.')).toBeTruthy();
  });

  it('shows category form validation instead of dispatching an invalid create', async () => {
    const { service, createCategory } = createService();
    render(<AdminSkillsPage service={service} locale="en-US" />);
    await screen.findByText('Workflow assistant');

    fireEvent.click(screen.getByRole('tab', { name: 'Categories' }));
    fireEvent.click(await screen.findByRole('button', { name: /New category/u }));
    const dialog = await screen.findByRole('dialog', { name: /New category/u });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }));

    expect(await within(dialog).findByText('Enter a category name.')).toBeTruthy();
    expect(createCategory).not.toHaveBeenCalled();
  });

  it('edits a category through the versioned update path', async () => {
    const { service, updateCategory } = createService();
    render(<AdminSkillsPage service={service} locale="en-US" />);
    await screen.findByText('Workflow assistant');

    fireEvent.click(screen.getByRole('tab', { name: 'Categories' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Edit' }));
    const dialog = await screen.findByRole('dialog', { name: /Edit category/u });
    fireEvent.change(within(dialog).getByLabelText(/Display name/u), { target: { value: 'Automation tools' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(updateCategory).toHaveBeenCalledTimes(1));
    expect(updateCategory.mock.calls[0]?.[0]).toBe('category-1');
    expect(updateCategory.mock.calls[0]?.[1]).toMatchObject({
      name: 'Automation tools',
      parentId: null,
      iconRef: null,
      status: 1,
      visible: true,
    });
    expect(await screen.findByText('Category updated.')).toBeTruthy();
  });

  it('disables a single category through the versioned update path', async () => {
    const { service, updateCategory } = createService();
    render(<AdminSkillsPage service={service} locale="en-US" />);
    await screen.findByText('Workflow assistant');

    fireEvent.click(screen.getByRole('tab', { name: 'Categories' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Disable category' }));

    await waitFor(() => expect(updateCategory).toHaveBeenCalledWith('category-1', { status: 0 }));
    expect(await screen.findByText('Category updated.')).toBeTruthy();
  });

  it('deletes a category after confirmation', async () => {
    const { service, deleteCategory } = createService();
    render(<AdminSkillsPage service={service} locale="en-US" />);
    await screen.findByText('Workflow assistant');

    fireEvent.click(screen.getByRole('tab', { name: 'Categories' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Delete' }));
    const dialog = await screen.findByRole('alertdialog');
    expect(within(dialog).getByRole('heading', { name: 'Delete category' })).toBeTruthy();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Delete' }));

    await waitFor(() => expect(deleteCategory).toHaveBeenCalledWith('category-1'));
    expect(await screen.findByText('Category deleted.')).toBeTruthy();
  });

  it('moves a category among its siblings and disables edge moves', async () => {
    const { service, moveCategory } = createService([skillPackage], [], [featuredShelfFixture], [category, secondCategory]);
    render(<AdminSkillsPage service={service} locale="en-US" />);
    await screen.findByText('Workflow assistant');

    fireEvent.click(screen.getByRole('tab', { name: 'Categories' }));
    const moveUps = await screen.findAllByRole('button', { name: 'Move up' });
    const moveDowns = await screen.findAllByRole('button', { name: 'Move down' });
    // First sibling cannot move up; second cannot move down.
    expect((moveUps[0] as HTMLButtonElement).disabled).toBe(true);
    expect((moveDowns[1] as HTMLButtonElement).disabled).toBe(true);

    fireEvent.click(moveDowns[0] as HTMLElement);
    await waitFor(() => expect(moveCategory).toHaveBeenCalledWith('category-1', 'down'));
    expect(await screen.findByText('Category order updated.')).toBeTruthy();
  });

  it('flips every category in the current login scope after confirmation', async () => {
    const { service, setCategoriesStatus } = createService();
    render(<AdminSkillsPage service={service} locale="en-US" />);
    await screen.findByText('Workflow assistant');

    fireEvent.click(screen.getByRole('tab', { name: 'Categories' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Enable all disabled categories' }));
    const dialog = await screen.findByRole('alertdialog');
    expect(within(dialog).getByText(/every category in the current login scope/u)).toBeTruthy();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(setCategoriesStatus).toHaveBeenCalledWith('active'));
    expect(await screen.findByText('Updated 2 records (disabled → active)')).toBeTruthy();
  });

  it('jumps from a category row to the category-filtered skill list', async () => {
    const { service, listPackages } = createService();
    render(<AdminSkillsPage service={service} locale="en-US" />);
    await screen.findByText('Workflow assistant');

    fireEvent.click(screen.getByRole('tab', { name: 'Categories' }));
    fireEvent.click(await screen.findByRole('button', { name: 'View skills' }));

    await waitFor(
      () => expect(listPackages).toHaveBeenLastCalledWith(expect.objectContaining({ categoryCode: 'automation', page: 1 })),
      { timeout: 3000 },
    );
    expect(screen.getByRole('tab', { name: 'Skill list' }).getAttribute('aria-selected')).toBe('true');
  });

  it('renders the featured tab with preview strip and resolved member rows', async () => {
    const { service } = createService();
    render(<AdminSkillsPage service={service} locale="en-US" />);
    await screen.findByText('Workflow assistant');

    fireEvent.click(screen.getByRole('tab', { name: 'Featured skills' }));
    expect(await screen.findByText('Featured skills preview')).toBeTruthy();
    expect(screen.getByText('01')).toBeTruthy();
    expect(screen.getByText('Enterprise skill')).toBeTruthy();
    expect(screen.getAllByText('Visible').length).toBeGreaterThan(0);
    // The fixture package grants the admin role, so the served scope is shown as-is.
    expect(screen.getByText('Organization')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Remove' })).toBeTruthy();
  });

  it('removes the last featured member by deleting the shelf after confirmation', async () => {
    const { service, deleteFeaturedShelf } = createService();
    render(<AdminSkillsPage service={service} locale="en-US" />);
    await screen.findByText('Workflow assistant');

    fireEvent.click(screen.getByRole('tab', { name: 'Featured skills' }));
    const featuredPanel = await screen.findByRole('tabpanel', { name: 'Featured skills' });
    fireEvent.click(await within(featuredPanel).findByRole('button', { name: 'Remove' }));
    const dialog = await screen.findByRole('alertdialog');
    expect(within(dialog).getByRole('heading', { name: 'Remove featured skill' })).toBeTruthy();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Remove' }));

    await waitFor(() => expect(deleteFeaturedShelf).toHaveBeenCalledWith('featured-main'));
    expect(await screen.findByText('Removed from featured skills.')).toBeTruthy();
  });

  it('adds an enabled skill through the capped featured picker', async () => {
    const secondPackage: EnterpriseSkillPackage = {
      ...skillPackage,
      id: 'package-2',
      code: 'second-skill',
      packageKey: 'second-skill',
      name: 'Second skill',
      allowedRoleCodes: [],
    };
    const { service, upsertFeaturedShelf } = createService([skillPackage, secondPackage]);
    render(<AdminSkillsPage service={service} locale="en-US" />);
    await screen.findByText('Workflow assistant');

    fireEvent.click(screen.getByRole('tab', { name: 'Featured skills' }));
    const featuredPanel = await screen.findByRole('tabpanel', { name: 'Featured skills' });
    fireEvent.click(await within(featuredPanel).findByRole('button', { name: /Add featured skill/u }));
    const dialog = await screen.findByRole('dialog', { name: /Add featured skill/u });
    const header = dialog.querySelector('.ea-modal-header');
    expect(dialog.classList.contains('ea-modal')).toBe(true);
    expect(dialog.classList.contains('ea-skill-picker-dialog')).toBe(true);
    expect(header?.querySelector('h2')?.textContent).toBe('Add featured skill');
    expect(header?.querySelectorAll('p').length).toBe(0);
    expect(await within(dialog).findByText(/cap/u)).toBeTruthy();

    // The already-featured skill is listed but cannot be selected again.
    const featuredRow = (await within(dialog).findByText('Workflow assistant')).closest('label');
    expect(featuredRow?.querySelector('input[type="checkbox"]')).toBeTruthy();
    expect(featuredRow?.querySelector('input[type="checkbox"]')?.hasAttribute('disabled')).toBe(true);
    expect(within(dialog).getByText('Featured')).toBeTruthy();

    const candidateRow = within(dialog).getByText('Second skill').closest('label');
    const checkbox = candidateRow?.querySelector('input[type="checkbox"]');
    expect(checkbox).toBeTruthy();
    fireEvent.click(checkbox as HTMLInputElement);
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(upsertFeaturedShelf).toHaveBeenCalledTimes(1));
    const command = upsertFeaturedShelf.mock.calls[0]?.[0];
    expect(command).toMatchObject({ shelfCode: 'featured-main', kind: 'collection' });
    expect(command?.members.map((member) => member.itemKey)).toEqual(['workflow-assistant', 'second-skill']);
    expect(await screen.findByText('Featured skill added.')).toBeTruthy();
  });

  it('re-reads the pickable catalogue every time the featured picker reopens', async () => {
    const { service, listPackages } = createService();
    render(<AdminSkillsPage service={service} locale="en-US" />);
    await screen.findByText('Workflow assistant');

    fireEvent.click(screen.getByRole('tab', { name: 'Featured skills' }));
    fireEvent.click(await screen.findByRole('button', { name: /Add featured skill/u }));
    const firstDialog = await screen.findByRole('dialog', { name: /Add featured skill/u });
    await within(firstDialog).findByText('Workflow assistant');
    fireEvent.click(within(firstDialog).getByRole('button', { name: 'Cancel' }));

    const callsBeforeReopen = listPackages.mock.calls.length;
    fireEvent.click(await screen.findByRole('button', { name: /Add featured skill/u }));
    await waitFor(() => expect(listPackages.mock.calls.length).toBeGreaterThan(callsBeforeReopen));
  });

  it('reorders featured members through the move actions', async () => {
    const secondPackage: EnterpriseSkillPackage = {
      ...skillPackage,
      id: 'package-2',
      code: 'second-skill',
      packageKey: 'second-skill',
      name: 'Second skill',
    };
    const shelf: EnterpriseFeaturedShelf = {
      ...featuredShelfFixture,
      items: [
        { itemKey: 'workflow-assistant', sortOrder: 0, installWithCollection: true, displayName: null, displayDescription: null },
        { itemKey: 'second-skill', sortOrder: 1, installWithCollection: true, displayName: null, displayDescription: null },
      ],
    };
    const { service, upsertFeaturedShelf } = createService([skillPackage, secondPackage], [], [shelf]);
    render(<AdminSkillsPage service={service} locale="en-US" />);
    await screen.findByText('Workflow assistant');

    fireEvent.click(screen.getByRole('tab', { name: 'Featured skills' }));
    const moveDown = await screen.findAllByRole('button', { name: 'Move down' });
    fireEvent.click(moveDown[0] as HTMLElement);

    await waitFor(() => expect(upsertFeaturedShelf).toHaveBeenCalledTimes(1));
    const command = upsertFeaturedShelf.mock.calls[0]?.[0];
    expect(command?.members.map((member) => member.itemKey)).toEqual(['second-skill', 'workflow-assistant']);
    expect(command?.members.map((member) => member.sortOrder)).toEqual([0, 1]);
    expect(await screen.findByText('Featured skill order updated.')).toBeTruthy();
  });
});
