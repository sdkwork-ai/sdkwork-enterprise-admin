// @vitest-environment jsdom
import { act, cleanup, fireEvent as rawFireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AdminExpertsPage, type AdminExpertsPageProps } from '../src/pages/AdminExpertsPage.tsx';
import type { EnterpriseExpert, EnterpriseExpertShelf } from '../src/services/enterpriseAdminExpertsService.ts';
import { expertsEnUs } from '../src/i18n/en-US/enterprise/experts/page.ts';
import { expertsZhCn } from '../src/i18n/zh-CN/enterprise/experts/page.ts';

const expert: EnterpriseExpert = {
  slug: 'design-ui', agentId: 'agent.expert.design-ui', name: '界面设计师', nameEn: 'Interface designer',
  description: '', descriptionEn: '', emoji: '🎨', divisionCode: 'design', tags: [], usageCount: 0, badgeCode: null, sortOrder: 0, publishedAt: null,
};
const growth: EnterpriseExpert = { ...expert, slug: 'growth-coach', agentId: 'agent.expert.growth-coach', name: '增长教练', nameEn: 'Growth coach', emoji: '📈' };
const sales: EnterpriseExpert = { ...expert, slug: 'sales-coach', agentId: 'agent.expert.sales-coach', name: '销售教练', nameEn: 'Sales coach', emoji: '📊' };
const seed: EnterpriseExpertShelf = {
  shelfCode: 'collection-main', scope: 'expert', kind: 'collection', title: 'Featured main', description: '', artworkUrl: null,
  sortOrder: 1, visibility: 'organization', allowedRoleCodes: [], version: '1',
  items: [{ itemKey: expert.agentId, sortOrder: 0, installWithCollection: true, displayName: null, displayDescription: null }],
};
function fakeService(options: { experts?: readonly EnterpriseExpert[]; shelves?: readonly EnterpriseExpertShelf[] } = {}) {
  const rows = options.experts ?? [expert, growth, sales];
  const shelves = options.shelves ?? [seed];
  const unavailable = vi.fn(async () => { throw new Error('Unavailable catalog'); });
  const listExperts = vi.fn(async (query: { readonly page: number; readonly pageSize: number }) => ({ items: rows, total: rows.length, page: query.page, pageSize: query.pageSize }));
  const upsertFeaturedShelf = vi.fn(async (command: Parameters<AdminExpertsPageProps['service']['upsertFeaturedShelf']>[0]) => ({ ...seed, ...command, scope: 'expert' as const, description: '', version: '2' }));
  const none = vi.fn(async () => []);
  const service = {
    listExperts, retrieveExpertSummary: vi.fn(async () => ({ total: rows.length, featured: shelves.length })), retrieveExpert: unavailable,
    listDivisions: none, listDivisionCategories: none, createDivisionCategory: unavailable, updateDivisionCategory: unavailable,
    deleteDivisionCategory: unavailable, moveDivisionCategory: unavailable, listTeams: none, listPersonas: none, listCollections: none,
    listFeaturedShelves: vi.fn(async () => shelves), upsertFeaturedShelf, deleteFeaturedShelf: unavailable, createTeam: unavailable,
    updateTeam: unavailable, deleteTeam: unavailable, updateTeamRoles: unavailable, retrieveTeamRoles: unavailable,
    createExpert: unavailable, updateExpertRoleVisibility: unavailable, retrieveExpertRoleVisibility: unavailable, updateExpertVisibilityPolicy: unavailable,
    retrieveExpertVisibilityPolicy: unavailable, uploadExpertAvatar: unavailable, uploadExpertPackage: unavailable, attachExpertPackage: unavailable,
    retrieveExpertUsage: unavailable, retrieveExpertDepartmentUsage: unavailable, exportExpertUsage: unavailable,
    listPublicMarketExpertPublications: vi.fn(async () => []),
  } as unknown as AdminExpertsPageProps['service'];
  return { service, listExperts, upsertFeaturedShelf };
}
const open = async (props: AdminExpertsPageProps) => {
  render(<AdminExpertsPage {...props} />);
  const tab = document.getElementById('ea-experts-toptab-featured') as HTMLButtonElement;
  fireEvent.click(tab);
};
const removalButtons = (_dialog: HTMLElement): HTMLButtonElement[] => Array.from(document.querySelectorAll<HTMLButtonElement>('.ea-drawer button[aria-label^="Remove expert "]'));
const pick = async (): Promise<HTMLElement> => {
  const selector = Array.from(document.querySelectorAll<HTMLButtonElement>('.ea-experts-member-picker-row button'))
    .find((candidate) => candidate.textContent?.startsWith('Select experts'));
  if (selector === undefined) throw new Error('select experts button is missing');
  await act(async () => { fireEvent.click(selector); });
  await waitFor(() => expect(document.querySelector('[data-agent-selection-backdrop] section[role="dialog"]')).toBeTruthy());
  return document.querySelector<HTMLElement>('[data-agent-selection-backdrop] section[role="dialog"]')!;
};
afterEach(cleanup);
const fireEvent = {
  ...rawFireEvent,
  click: (target: Node | Window) => act(() => { rawFireEvent.click(target); }),
};

describe('featured-expert admin workflow', () => {
  it('shows only one shelf table and opens the member-free create drawer', async () => {
    await open({ service: fakeService().service, locale: 'zh-CN' });
    await waitFor(() => expect(document.querySelector('.ea-experts-shelves-table')).toBeTruthy());
    expect(screen.getByText('Featured main')).toBeTruthy();
    expect(document.querySelector('.ea-experts-shelf-card')).toBeNull();
    const create = Array.from(document.querySelectorAll('button')).find((button) => button.textContent?.includes('新建精选专区'));
    expect(create).toBeTruthy();
    fireEvent.click(create!);
    const form = await screen.findByRole('dialog', { name: '新建精选专区' });
    expect(form.classList.contains('ea-experts-drawer-wide')).toBe(true);
    expect(removalButtons(form)).toHaveLength(0);
    expect(form.querySelector('select[name="shelf-kind"]')).toBeNull();
    fireEvent.click(form.querySelector<HTMLButtonElement>('button[type="submit"]')!);
    expect(await waitFor(() => expect(form.querySelector('[role="alert"]')?.textContent).toBe(expertsZhCn.requiredShelfTitle))).toBeTruthy();
    expect(form.querySelector('details.ea-drawer-advanced')?.hasAttribute('open')).toBe(false);
  });
  it('keeps form fields and saves the confirmed multi-selection order after filtering and chip removal', async () => {
    const { service } = fakeService();
    await open({ service, locale: 'en-US' });
    const create = await waitFor(() => {
      const button = document.querySelector('.ea-table-toolbar > button.is-primary');
      if (!button) throw new Error('create button not ready');
      return button;
    });
    fireEvent.click(create);
    await waitFor(() => expect(document.querySelector('.ea-overlay section.ea-drawer')).toBeTruthy());
    const form = document.querySelector('.ea-overlay section.ea-drawer') as HTMLElement;
    const fields = Array.from(form.querySelectorAll<HTMLInputElement>('input:not([type="checkbox"]):not([type="radio"])'));
    fireEvent.change(fields[0]!, { target: { value: 'Developer picks' } });
    const picker = await pick();
    expect(form.getAttribute('aria-hidden')).toBe('true');
    const before = Array.from(picker.querySelectorAll<HTMLInputElement>('input[type="checkbox"]'));
    expect(before).toHaveLength(3);
    fireEvent.click(before[2]!);
    fireEvent.click(before[1]!);
    const search = picker.querySelector<HTMLInputElement>('input[type="search"]')!;
    fireEvent.change(search, { target: { value: '增长' } });
    expect(picker.querySelectorAll('label.sdkwork-selection-row')).toHaveLength(1);
    expect(picker.textContent).toContain('Growth coach');
    fireEvent.click(picker.querySelector<HTMLButtonElement>('.sdkwork-selection-footer button.is-primary')!);
    await waitFor(() => expect(document.querySelector('[data-agent-selection-backdrop]')).toBeNull());
    expect(removalButtons(form).map((button) => button.getAttribute('aria-label'))).toEqual(['Remove expert Sales coach', 'Remove expert Growth coach']);
    expect(fields[0]!.value).toBe('Developer picks');
    const reopened = await pick();
    expect(Array.from(reopened.querySelectorAll<HTMLInputElement>('input[type="checkbox"]')).map((input) => input.checked)).toEqual([false, true, true]);
    const chip = Array.from(reopened.querySelectorAll<HTMLButtonElement>('[data-selection-remove]'))
      .find((button) => button.value === 'agent.expert.sales-coach')!;
    chip.focus();
    fireEvent.click(chip);
    await waitFor(() => expect(Array.from(reopened.querySelectorAll<HTMLButtonElement>('[data-selection-remove]')).some((button) => button.value === 'agent.expert.sales-coach')).toBe(false));
    expect(document.activeElement).not.toBe(document.body);
    fireEvent.click(reopened.querySelector<HTMLButtonElement>('button[type="submit"]')!);
    await waitFor(() => expect(removalButtons(form).map((button) => button.getAttribute('aria-label'))).toEqual(['Remove expert Growth coach']));
    expect(fields[0]!.value).toBe('Developer picks');
  });
  it('switches to a single radio selection and preserves the install toggle on an existing shelf', async () => {
    const shelves = [{ ...seed, shelfCode: 'collection-single', kind: 'item' as const, title: 'One pick', sortOrder: 5, items: [{ ...seed.items[0]!, sortOrder: 1 }] }];
    const { service } = fakeService({ shelves });
    await open({ service, locale: 'en-US' });
    const edit = await waitFor(() => {
      const button = document.querySelector('.ea-experts-row-actions > button');
      if (!button) throw new Error('edit button not ready');
      return button;
    });
    fireEvent.click(edit);
    await waitFor(() => expect(document.querySelector('.ea-overlay section.ea-drawer')).toBeTruthy());
    const form = document.querySelector('.ea-overlay section.ea-drawer') as HTMLElement;
    await waitFor(() => expect(removalButtons(form)[0]?.getAttribute('aria-label')).toBe('Remove expert Interface designer'));
    await waitFor(() => expect(document.querySelector<HTMLButtonElement>('.ea-experts-member-picker-row > button')?.disabled).toBe(false));
    expect(form.querySelector<HTMLInputElement>('input[type="checkbox"]')?.checked).toBe(true);
    const single = await pick();
    expect(single.querySelectorAll('input[type="radio"]')).toHaveLength(3);
    expect(single.querySelector<HTMLInputElement>('input[type="radio"]')?.checked).toBe(true);
    fireEvent.click(single.querySelectorAll<HTMLInputElement>('input[type="radio"]')[1]!);
    fireEvent.click(single.querySelector<HTMLButtonElement>('button[type="submit"]')!);
    await waitFor(() => expect(removalButtons(form).map((button) => button.getAttribute('aria-label'))).toEqual(['Remove expert Growth coach']));
    const kind = Array.from(form.querySelectorAll<HTMLSelectElement>('select')).find((select) => Array.from(select.options).some((option) => option.value === 'item'));
    expect(kind).toBeTruthy();
    fireEvent.change(kind!, { target: { value: 'collection' } });
    await waitFor(() => expect(document.querySelector<HTMLButtonElement>('.ea-experts-member-picker-row > button')?.disabled).toBe(false));
    const multi = await pick();
    const options = multi.querySelectorAll<HTMLInputElement>('input[type="checkbox"]');
    expect(options).toHaveLength(3);
    expect(Array.from(options).map((option) => option.checked)).toEqual([false, true, false]);
    fireEvent.click(options[2]!);
    fireEvent.click(multi.querySelector<HTMLButtonElement>('button[type="submit"]')!);
    await waitFor(() => expect(removalButtons(form).map((button) => button.getAttribute('aria-label'))).toEqual(['Remove expert Growth coach', 'Remove expert Sales coach']));
    const toggles = Array.from(form.querySelectorAll<HTMLInputElement>('input[type="checkbox"]'));
    expect(toggles.map((box) => box.checked)).toEqual([true, true]);
    expect(form.querySelector<HTMLSelectElement>('select')?.value).toBe('collection');
    expect(form.querySelector<HTMLInputElement>('input')?.value).toBe('One pick');
    expect(form.querySelector<HTMLInputElement>('input[inputmode="numeric"]')?.value).toBe('5');
  });
  it('retains an existing shelf and member when expert lookup fails, then retries without losing it', async () => {
    const shelves = [{ ...seed, shelfCode: 'collection-existing', title: 'Existing featured shelf', items: [{ itemKey: 'removed.expert', sortOrder: 0, installWithCollection: true, displayName: null, displayDescription: null }] }];
    const { service, listExperts } = fakeService({ shelves });
    listExperts.mockReset();
    listExperts.mockRejectedValue(new Error('catalog unavailable'));
    await open({ service, locale: 'en-US' });
    const edit = await waitFor(() => {
      const button = document.querySelector('.ea-experts-row-actions > button');
      if (!button) throw new Error('edit button not ready');
      return button;
    });
    fireEvent.click(edit);
    await waitFor(() => expect(document.querySelector('.ea-overlay section.ea-drawer')).toBeTruthy());
    const form = document.querySelector('.ea-overlay section.ea-drawer') as HTMLElement;
    expect(removalButtons(form)[0]?.getAttribute('aria-label')).toBe('Remove expert removed.expert');
    const picker = await pick();
    await waitFor(() => expect(picker.querySelector('.sdkwork-selection-failure')?.textContent).toContain(expertsEnUs.pickerLoadFailed));
    listExperts.mockImplementation(async (query) => ({ items: [expert, growth], total: 2, page: query.page, pageSize: query.pageSize }));
    const retry = picker.querySelector<HTMLButtonElement>('.sdkwork-selection-failure button');
    if (retry !== null) await act(async () => { fireEvent.click(retry); });
    fireEvent.click(picker.querySelector<HTMLButtonElement>('.sdkwork-selection-footer button:not(.is-primary)')!);
    await waitFor(() => expect(document.querySelector('[data-agent-selection-backdrop]')).toBeNull());
    expect(removalButtons(form)[0]?.getAttribute('aria-label')).toBe('Remove expert removed.expert');
    expect(listExperts).toHaveBeenCalled();
    expect(form.querySelector<HTMLInputElement>('input')?.value).toBe('Existing featured shelf');
    expect(removalButtons(form)).toHaveLength(1);
    expect(form.querySelector<HTMLInputElement>('input[type="checkbox"]')?.checked).toBe(true);
  });
});
