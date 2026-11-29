import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { setConsoleLocale } from '@sdkwork/enterprise-admin-pc-core';
import { CollectionPage } from '../src/components/CollectionPage';
import { CommandPalette } from '../src/components/CommandPalette';
import { ConsoleLocaleProvider } from '../src/components/ConsoleLocaleContext';
import { SettingsPage } from '../src/components/SettingsPage';
import { getConsoleCollection } from '../src/data/collectionDefinitions';
import { getConsoleSettingsSections } from '../src/data/settingsDefinitions';
import { OrganizationMembersPage } from '../src/pages/OrganizationMembersPage';
import { createLocalOrganizationService } from '../src/services/localOrganizationService';
import { createLocalConsoleService } from '../src/services/localConsoleService';

function createPort() {
  return {
    list: vi.fn().mockResolvedValue({ items: [], total: 0, page: 1, pageSize: 8 }),
    create: vi.fn(),
    update: vi.fn(),
    remove: vi.fn(),
    readSettings: vi.fn(),
    saveSettings: vi.fn(),
    describeCollection: vi.fn().mockReturnValue({
      source: 'backend',
      canCreate: true,
      canUpdate: true,
      canRemove: true,
      canSearch: true,
      canFilterStatus: true,
      canFilterCategory: true,
    }),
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

describe('settings and collection locale switching', () => {
  it('keeps select values stable while translating labels and saving codes', async () => {
    const port = createPort();
    vi.mocked(port.readSettings).mockResolvedValue({ values: { sessionTimeout: '8 小时' } });
    vi.mocked(port.saveSettings).mockImplementation(async (values) => ({ values }));
    const view = render(<ConsoleLocaleProvider><SettingsPage title="Security" description="Security settings" sections={getConsoleSettingsSections('security', 'en-US')} port={port} /></ConsoleLocaleProvider>);

    const select = await screen.findByLabelText('Session timeout');
    expect(select).toBeInstanceOf(HTMLSelectElement);
    expect((select as HTMLSelectElement).value).toBe('8h');
    expect(screen.getByRole('option', { name: '8 hours' }).getAttribute('value')).toBe('8h');

    act(() => setConsoleLocale('zh-CN'));
    view.rerender(<ConsoleLocaleProvider><SettingsPage title="安全" description="安全设置" sections={getConsoleSettingsSections('security', 'zh-CN')} port={port} /></ConsoleLocaleProvider>);

    expect(screen.getByLabelText('会话超时时间')).toBe(select);
    expect(screen.getByRole('option', { name: '8 小时' }).getAttribute('value')).toBe('8h');
    expect(port.readSettings).toHaveBeenCalledTimes(1);
    fireEvent.change(select, { target: { value: '4h' } });
    fireEvent.click(screen.getByRole('button', { name: '保存设置' }));
    await waitFor(() => expect(port.saveSettings).toHaveBeenCalledWith(expect.objectContaining({ sessionTimeout: '4h' })));
  });

  it('keeps backend record text authoritative while translating the page without reloading', async () => {
    setConsoleLocale('zh-CN');
    const port = createPort();
    vi.mocked(port.list).mockResolvedValue({
      items: [{
        id: 'backend-model',
        title: 'Authoritative backend model',
        subtitle: 'Backend-owned description',
        status: 'active',
        category: 'custom',
        owner: 'platform-team',
        meta: ['Backend metadata'],
        updatedAt: '2026-11-29T01:30:00.000Z',
      }],
      total: 1,
      page: 1,
      pageSize: 8,
    });
    render(
      <ConsoleLocaleProvider>
        <CollectionPage definition={getConsoleCollection('models', 'zh-CN')} port={port} />
      </ConsoleLocaleProvider>,
    );

    expect(await screen.findByText('Authoritative backend model')).toBeTruthy();
    expect(screen.getByRole('heading', { name: '模型管理' })).toBeTruthy();
    const calls = vi.mocked(port.list).mock.calls.length;
    act(() => setConsoleLocale('en-US'));

    expect(await screen.findByRole('heading', { name: 'Model management' })).toBeTruthy();
    expect(screen.getByText('Authoritative backend model')).toBeTruthy();
    expect(screen.getByText('Backend-owned description')).toBeTruthy();
    expect(port.list).toHaveBeenCalledTimes(calls);
  });

  it('does not steal command palette focus when the close callback changes', () => {
    setConsoleLocale('en-US');
    const view = render(<ConsoleLocaleProvider><CommandPalette onClose={vi.fn()} onNavigate={vi.fn()} /></ConsoleLocaleProvider>);
    const input = screen.getByRole('textbox');
    input.focus();
    fireEvent.change(input, { target: { value: 'agent' } });

    view.rerender(<ConsoleLocaleProvider><CommandPalette onClose={vi.fn()} onNavigate={vi.fn()} /></ConsoleLocaleProvider>);

    expect(screen.getByRole('textbox')).toBe(input);
    expect(document.activeElement).toBe(input);
    expect(screen.getByDisplayValue('agent')).toBe(input);
  });
});
