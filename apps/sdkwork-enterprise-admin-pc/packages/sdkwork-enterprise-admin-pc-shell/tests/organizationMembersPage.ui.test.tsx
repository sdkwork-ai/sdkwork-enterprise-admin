import type { OrganizationDepartment, OrganizationMember, OrganizationPort } from '@sdkwork/enterprise-admin-pc-core';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ConsoleLocaleProvider } from '../src/components/ConsoleLocaleContext';
import { setConsoleLocale } from '@sdkwork/enterprise-admin-pc-core';
import { OrganizationMembersPage } from '../src/pages/OrganizationMembersPage';

afterEach(cleanup);

const department: OrganizationDepartment = {
  id: 'dept-1',
  name: 'Engineering',
  parentId: null,
  sortOrder: 0,
  memberCount: 1,
  updatedAt: '',
};

const member: OrganizationMember = {
  id: 'user-1',
  name: 'Ada Lovelace',
  username: 'ada',
  email: 'ada@example.com',
  phone: '',
  status: 'active',
  departmentIds: ['dept-1'],
  lastActiveAt: '',
  updatedAt: '',
};

function createPort(overrides: Partial<OrganizationPort> = {}): OrganizationPort {
  return {
    listDepartments: vi.fn().mockResolvedValue([department]),
    listMembers: vi.fn().mockResolvedValue({ items: [member], total: 1, page: 1, pageSize: 8 }),
    createDepartment: vi.fn(),
    updateDepartment: vi.fn(),
    removeDepartment: vi.fn(),
    createMember: vi.fn(),
    updateMember: vi.fn(),
    removeMember: vi.fn().mockResolvedValue(undefined),
    addMemberToDepartment: vi.fn(),
    removeMemberFromDepartment: vi.fn(),
    ...overrides,
  };
}

function renderPage(port: OrganizationPort) {
  return render(
    <ConsoleLocaleProvider>
      <OrganizationMembersPage organizationPort={port} />
    </ConsoleLocaleProvider>,
  );
}

describe('organization member removal', () => {
  it('explains that only the organization relationship is removed and confirms through the port', async () => {
    setConsoleLocale('en-US');
    const port = createPort();
    renderPage(port);

    await screen.findAllByText('Engineering');
    await waitFor(() => expect(port.listMembers).toHaveBeenCalled());
    console.log('MEMBER_CALLS', vi.mocked(port.listMembers).mock.calls);
    console.log('MEMBER_RESULTS', await Promise.all(vi.mocked(port.listMembers).mock.results.map((result) => result.value)));
    fireEvent.click(await screen.findByRole('button', { name: 'Edit member' }));
    fireEvent.click(screen.getByRole('button', { name: 'Remove from organization' }));

    const dialog = screen.getByRole('alertdialog');
    expect(dialog).toHaveProperty('textContent', expect.stringContaining('Remove organization membership'));
    expect(dialog).toHaveProperty('textContent', expect.stringContaining('The global account will remain and can be added again later.'));
    expect(within(dialog).queryByRole('button', { name: 'Delete member' })).toBeNull();

    fireEvent.click(within(dialog).getByRole('button', { name: 'Remove from organization' }));

    await waitFor(() => expect(port.removeMember).toHaveBeenCalledWith('user-1'));
    expect(await screen.findByRole('status')).toHaveProperty(
      'textContent',
      expect.stringContaining('Organization membership removed; the account was kept'),
    );
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(port.removeMemberFromDepartment).not.toHaveBeenCalled();
  });

  it('surfaces a department load failure with a reload action', async () => {
    setConsoleLocale('en-US');
    const listDepartments = vi.fn()
      .mockRejectedValueOnce({ code: 'NETWORK_ERROR' })
      .mockResolvedValue([department]);
    renderPage(createPort({ listDepartments }));

    expect(await screen.findByText('Failed to load organization')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Reload' }));

    expect((await screen.findAllByText('Engineering')).length).toBeGreaterThan(0);
    expect(listDepartments).toHaveBeenCalledTimes(2);
  });

  it('renders the honest empty member state for a department without members', async () => {
    setConsoleLocale('en-US');
    renderPage(createPort({ listMembers: vi.fn().mockResolvedValue({ items: [], total: 0, page: 1, pageSize: 8 }) }));

    expect(await screen.findByText('No members')).toBeTruthy();
    expect(screen.getByText('Add a member to this department or select an existing member.')).toBeTruthy();
    expect(screen.queryByText('Ada Lovelace')).toBeNull();
  });

  it('surfaces a member load failure and reloads the selected department', async () => {
    setConsoleLocale('en-US');
    const listMembers = vi.fn()
      .mockRejectedValueOnce({ code: 'NETWORK_ERROR' })
      .mockResolvedValue({ items: [member], total: 1, page: 1, pageSize: 8 });
    renderPage(createPort({ listMembers }));

    const failed = await screen.findByText('Failed to load members');
    expect(failed).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Reload' }));

    expect(await screen.findByText('Ada Lovelace')).toBeTruthy();
    expect(listMembers).toHaveBeenCalledTimes(2);
  });

  it('creates a root department from the organization tree header, even with no departments yet', async () => {
    setConsoleLocale('en-US');
    renderPage(createPort({
      listDepartments: vi.fn().mockResolvedValue([]),
      listMembers: vi.fn().mockResolvedValue({ items: [], total: 0, page: 1, pageSize: 20 }),
    }));

    const button = await screen.findByRole('button', { name: 'New root department' });
    expect(screen.getAllByRole('button', { name: 'New root department' })).toHaveLength(1);
    expect(button).toHaveProperty('disabled', false);
    expect(button.closest('header')?.textContent).toContain('Organization tree');
    expect(button.closest('.ea-org-tree-panel')).not.toBeNull();
    expect(screen.getByRole('heading', { level: 2, name: 'Organization & members' })).toBeTruthy();

    fireEvent.click(button);

    const dialog = await screen.findByRole('dialog', { name: 'New root department' });
    expect(dialog.classList.contains('ea-modal')).toBeTruthy();
    expect(dialog.closest('.ea-drawer')).toBeNull();
    expect(dialog).toHaveProperty('textContent', expect.stringContaining('None (root department)'));
  });

  it('creates a member in a wide modal instead of a drawer', async () => {
    setConsoleLocale('en-US');
    renderPage(createPort());

    fireEvent.click(await screen.findByRole('button', { name: 'Add member' }));

    const dialog = await screen.findByRole('dialog', { name: 'Add member' });
    expect(dialog.classList.contains('ea-modal')).toBeTruthy();
    expect(dialog.classList.contains('is-wide')).toBeTruthy();
    expect(dialog.closest('.ea-drawer')).toBeNull();
  });

  it('shows accurate Chinese account-preservation copy', async () => {
    setConsoleLocale('zh-CN');
    renderPage(createPort());

    fireEvent.click(await screen.findByRole('button', { name: '编辑成员' }, { timeout: 8000 }));
    fireEvent.click(await screen.findByRole('button', { name: '解除组织关系' }, { timeout: 8000 }));

    expect(screen.getByRole('alertdialog')).toHaveProperty(
      'textContent',
      expect.stringContaining('全局账号仍会保留，之后可重新加入'),
    );
  });
});
