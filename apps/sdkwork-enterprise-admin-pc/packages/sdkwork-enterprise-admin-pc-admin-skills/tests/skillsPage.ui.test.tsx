// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type {
  EnterpriseAdminSkillsPage,
  EnterpriseAdminSkillsService,
  EnterpriseSkillArtifact,
  EnterpriseSkillCategory,
  EnterpriseSkillPackage,
  EnterpriseSkillPackageStatus,
} from '../src/services/enterpriseAdminSkillsService.ts';
import { AdminSkillsPage } from '../src/pages/AdminSkillsPage.tsx';

const category: EnterpriseSkillCategory = {
  id: 'category-1',
  code: 'automation',
  name: 'Automation',
  categoryType: 'skill_market',
  parentId: null,
  sortOrder: 1,
  visible: true,
  active: true,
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
  return { items, total: items.length, page: 1, pageSize: 8 };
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
  const service: EnterpriseAdminSkillsService = {
    listPackages,
    listCategories,
    listArtifacts,
    updatePackageStatus,
    deletePackage,
  };
  return { service, listPackages, listCategories, updatePackageStatus, deletePackage };
}

afterEach(cleanup);

describe('skill packages page', () => {
  it('renders live skill packages from the injected service', async () => {
    const { service, listCategories } = createService();
    render(<AdminSkillsPage service={service} locale="en-US" />);

    expect(await screen.findByText('Workflow assistant')).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Skill packages' })).toBeTruthy();
    expect(screen.getByText('workflow-assistant · Version 7')).toBeTruthy();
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

    fireEvent.change(screen.getByRole('combobox'), { target: { value: 'automation' } });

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
});
