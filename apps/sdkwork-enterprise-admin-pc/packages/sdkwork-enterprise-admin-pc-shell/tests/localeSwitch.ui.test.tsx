import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { setConsoleLocale, type ConsolePort } from '@sdkwork/enterprise-admin-pc-core';
import { CollectionPage } from '../src/components/CollectionPage';
import { ConsoleLocaleProvider } from '../src/components/ConsoleLocaleContext';
import { getConsoleCollection } from '../src/data/collectionDefinitions';
import { OrganizationMembersPage } from '../src/pages/OrganizationMembersPage';
import { createLocalOrganizationService } from '../src/services/localOrganizationService';
import { createLocalConsoleService } from '../src/services/localConsoleService';

function createPort(): ConsolePort {
  return {
    list: vi.fn().mockResolvedValue({ items: [], total: 0, page: 1, pageSize: 8 }),
    create: vi.fn(),
    update: vi.fn(),
    remove: vi.fn(),
    readSettings: vi.fn(),
    saveSettings: vi.fn(),
  };
}

afterEach(() => {
  cleanup();
  setConsoleLocale('en-US');
});

describe('collection locale switching', () => {
  it('keeps the open drawer, filters, and unsaved input while translating the page', async () => {
    setConsoleLocale('en-US');
    const port = createPort();
    render(
      <ConsoleLocaleProvider>
        <CollectionPage definition={getConsoleCollection('models', 'en-US')} port={port} />
      </ConsoleLocaleProvider>,
    );

    fireEvent.click(await screen.findByRole('button', { name: 'Add custom model' }));
    const nameInput = screen.getByLabelText(/^Name/);
    fireEvent.change(nameInput, { target: { value: 'Unsaved model' } });
    const searchInput = screen.getByLabelText('Search model');
    fireEvent.change(searchInput, { target: { value: 'pending query' } });
    const drawer = screen.getByRole('dialog');
    nameInput.focus();
    await waitFor(() => expect(port.list).toHaveBeenCalledWith(expect.objectContaining({ keyword: 'pending query' })));
    const listCalls = vi.mocked(port.list).mock.calls.length;

    act(() => setConsoleLocale('zh-CN'));

    await waitFor(() => expect(screen.getByRole('dialog')).toBe(drawer));
    expect(screen.getByRole('heading', { name: '模型管理' })).toBeTruthy();
    expect(screen.getByLabelText(/^名称/)).toBe(nameInput);
    expect(screen.getByDisplayValue('Unsaved model')).toBe(nameInput);
    expect(screen.getByLabelText('搜索模型')).toBe(searchInput);
    expect(screen.getByDisplayValue('pending query')).toBe(searchInput);
    expect(document.activeElement).toBe(nameInput);
    expect(port.list).toHaveBeenCalledTimes(listCalls);
  });

  it('retranslates organization drawer feedback without losing input, focus, or reloading members', async () => {
    localStorage.clear();
    setConsoleLocale('en-US');
    const port = createLocalOrganizationService();
    const createDepartment = vi.spyOn(port, 'createDepartment').mockRejectedValue({ code: 'duplicate_name' });
    const listMembers = vi.spyOn(port, 'listMembers');
    render(
      <ConsoleLocaleProvider>
        <OrganizationMembersPage organizationPort={port} />
      </ConsoleLocaleProvider>,
    );

    expect(await screen.findByText('林知远')).toBeTruthy();
    const memberLoads = listMembers.mock.calls.length;
    fireEvent.click(screen.getByRole('button', { name: 'New root department' }));
    const dialog = screen.getByRole('dialog');
    const nameInput = screen.getByLabelText(/^Department name/);
    fireEvent.change(nameInput, { target: { value: 'Duplicate department' } });
    nameInput.focus();
    const form = dialog.querySelector('form');
    if (form === null) throw new Error('Missing department form');
    fireEvent.submit(form);

    expect(await screen.findByText('A department with this name already exists at this level.')).toBeTruthy();
    act(() => setConsoleLocale('zh-CN'));

    expect(screen.getByRole('dialog')).toBe(dialog);
    expect(screen.getByLabelText(/^部门名称/)).toBe(nameInput);
    expect(document.activeElement).toBe(nameInput);
    expect(screen.getByDisplayValue('Duplicate department')).toBe(nameInput);
    expect(screen.getByText('同一层级下已存在同名部门。')).toBeTruthy();
    expect(screen.queryByText('A department with this name already exists at this level.')).toBeNull();
    expect(createDepartment).toHaveBeenCalledTimes(1);
    expect(listMembers).toHaveBeenCalledTimes(memberLoads);
  });

  it('persists preview timestamps as ISO instead of locale-formatted text', async () => {
    localStorage.clear();
    const timestamp = '2026-11-29T01:30:00.000Z';
    const service = createLocalConsoleService({ now: () => timestamp, locale: () => 'zh-CN' });
    const created = await service.create('models', { title: 'Custom model' });
    expect(created.updatedAt).toBe(timestamp);

    const englishService = createLocalConsoleService({ locale: () => 'en-US' });
    const result = await englishService.list({ collectionId: 'models', keyword: 'Custom model', status: 'all', category: 'all', page: 1, pageSize: 8 });
    expect(result.items.find((entry) => entry.id === created.id)?.updatedAt).toBe(timestamp);
  });
});
