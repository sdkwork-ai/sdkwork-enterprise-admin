import type { OrganizationDepartment, OrganizationDepartmentTemplate, OrganizationDepartmentTemplateNode, OrganizationMember, OrganizationMemberQuery, OrganizationPort } from '@sdkwork/enterprise-admin-pc-core';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ConsoleLocaleProvider } from '../src/components/ConsoleLocaleContext';
import { ConsoleToastViewport } from '../src/components/ConsoleToastViewport';
import { setConsoleLocale } from '@sdkwork/enterprise-admin-pc-core';
import { OrganizationMembersPage } from '../src/pages/OrganizationMembersPage';
import { countTemplateDepartments } from '../src/data/departmentTemplates';

afterEach(cleanup);

const templateNode = (nameZh: string, nameEn: string, children?: readonly OrganizationDepartmentTemplateNode[]): OrganizationDepartmentTemplateNode => ({
  nameZh,
  nameEn,
  ...(children === undefined ? {} : { children }),
});

const template = (id: string, industryCode: string, industryEn: string, nameZh: string, nameEn: string, root: OrganizationDepartmentTemplateNode): OrganizationDepartmentTemplate => ({
  id,
  code: id,
  industryCode,
  industryZh: industryEn,
  industryEn,
  nameZh,
  nameEn,
  descriptionZh: `${nameZh}说明`,
  descriptionEn: `${nameEn} description`,
  sortOrder: 0,
  status: 'active',
  builtIn: true,
  root,
});

// Test-only fixture mirroring the backend catalog shape. Production template
// content is owned by the IAM backend and is never part of the browser bundle.
const DEPARTMENT_TEMPLATES: readonly OrganizationDepartmentTemplate[] = [
  template('general', 'general', 'General enterprise', '通用企业组织模板', 'General enterprise template', templateNode('公司总部', 'Head Office', [
    templateNode('人力资源部', 'Human Resources'),
    templateNode('财务部', 'Finance'),
    templateNode('销售部', 'Sales'),
  ])),
  template('internet', 'internet', 'Internet & technology', '互联网科技公司模板', 'Internet company template', templateNode('公司总部', 'Head Office', [
    templateNode('产品部', 'Product', [templateNode('产品设计组', 'Product Design'), templateNode('用户研究组', 'User Research')]),
    templateNode('技术中心', 'Engineering Center', [templateNode('前端组', 'Frontend'), templateNode('后端组', 'Backend'), templateNode('测试组', 'QA'), templateNode('运维组', 'DevOps')]),
    templateNode('数据部', 'Data'),
    templateNode('市场增长部', 'Growth Marketing'),
    templateNode('商业化部', 'Monetization'),
    templateNode('职能中心', 'Corporate Functions', [templateNode('人力资源部', 'Human Resources'), templateNode('财务部', 'Finance')]),
  ])),
  template('manufacturing', 'manufacturing', 'Manufacturing', '制造工厂模板', 'Manufacturing plant template', templateNode('制造中心', 'Manufacturing Center', [
    templateNode('生产部', 'Production'),
  ])),
  template('finance', 'finance', 'Finance', '金融机构模板', 'Financial institution template', templateNode('金融集团', 'Financial Group', [
    templateNode('公司金融部', 'Corporate Banking'),
    templateNode('风险管理部', 'Risk Management'),
    templateNode('合规部', 'Compliance'),
  ])),
  template('education', 'education', 'Education', '学校与教育机构模板', 'School & education group template', templateNode('教育集团', 'Education Group', [
    templateNode('教务部', 'Academic Affairs'),
    templateNode('学生部', 'Student Affairs', [templateNode('招生部', 'Admissions'), templateNode('学生事务部', 'Student Services')]),
  ])),
];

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
  phone: '13900000000',
  status: 'active',
  departmentIds: ['dept-1'],
  primaryDepartmentId: 'dept-1',
  positions: [{ id: 'pos-1', name: 'Engineer', departmentId: 'dept-1', isPrimary: true }],
  roles: [{ bindingId: 'binding-1', roleId: 'role-1', roleCode: 'org_admin', scopeKind: 'organization', scopeId: 'org-1' }],
  employeeNo: 'E1001',
  lastActiveAt: '',
  updatedAt: '',
};

function createPort(overrides: Partial<OrganizationPort> = {}): OrganizationPort {
  return {
    listDepartments: vi.fn().mockResolvedValue([department]),
    listDepartmentTemplates: vi.fn().mockResolvedValue(DEPARTMENT_TEMPLATES),
    applyDepartmentTemplate: vi.fn().mockResolvedValue({ templateId: 'internet', rootDepartmentId: 'dept-tpl-root', createdCount: 0 }),
    listMembers: vi.fn().mockResolvedValue({ items: [member], total: 1, page: 1, pageSize: 8 }),
    createDepartment: vi.fn(),
    updateDepartment: vi.fn(),
    removeDepartment: vi.fn(),
    createMember: vi.fn(),
    updateMember: vi.fn(),
    removeMember: vi.fn().mockResolvedValue(undefined),
    addMemberToDepartment: vi.fn(),
    removeMemberFromDepartment: vi.fn(),
    setMemberStatus: vi.fn().mockResolvedValue({ ...member, status: 'inactive' }),
    resetMemberPassword: vi.fn().mockResolvedValue(member),
    setMemberDepartments: vi.fn().mockResolvedValue(member),
    listOrganizationRoles: vi.fn().mockResolvedValue([
      { id: 'role-1', code: 'org_admin', name: 'Organization admin', labels: { 'en-US': 'Organization admin', 'zh-CN': '组织管理员' } },
      { id: 'role-2', code: 'developer', name: 'Developer', labels: { 'en-US': 'Developer', 'zh-CN': '开发者' } },
    ]),
    setMemberRoles: vi.fn().mockResolvedValue(member),
    listOrganizationPositions: vi.fn().mockResolvedValue([
      { id: 'pos-1', code: 'engineer', name: 'Engineer' },
      { id: 'pos-2', code: 'architect', name: 'Architect' },
    ]),
    setMemberPositions: vi.fn().mockResolvedValue(member),
    ...overrides,
  };
}

async function openMemberMenuItem(name: RegExp): Promise<HTMLElement> {
  const trigger = await waitFor(() => {
    const found = screen.queryAllByRole('button', { name: /More actions/ })
      .find((candidate) => candidate.classList.contains('ea-member-actions-trigger'));
    if (found === undefined) throw new Error('Missing member actions trigger');
    return found;
  });
  fireEvent.click(trigger);
  return screen.findByRole('menuitem', { name });
}

function renderPage(port: OrganizationPort) {
  return render(
    <ConsoleLocaleProvider>
      <OrganizationMembersPage organizationPort={port} />
      <ConsoleToastViewport closeLabel="Close" />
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
    fireEvent.click(await screen.findByRole('button', { name: /Edit member: Ada Lovelace/ }));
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

  it('opens the department template library in a centered modal', async () => {
    setConsoleLocale('en-US');
    renderPage(createPort());

    await screen.findAllByText('Engineering');
    fireEvent.click(screen.getByRole('button', { name: 'Initialize departments' }));
    const dialog = await screen.findByRole('dialog', { name: 'Department templates' });
    expect(dialog.classList.contains('ea-modal')).toBeTruthy();
    expect(dialog.classList.contains('ea-dept-template-modal')).toBeTruthy();
    expect(dialog.closest('.ea-drawer-overlay, .ea-drawer')).toBeNull();
    expect(await within(dialog).findByRole('textbox', { name: 'Search templates or industries' })).toBeTruthy();
    expect(within(dialog).getByRole('complementary', { name: 'Structure preview' })).toBeTruthy();
  });

  it('creates a root department from the organization tree header, even with no departments yet', async () => {
    setConsoleLocale('en-US');
    renderPage(createPort({
      listDepartments: vi.fn().mockResolvedValue([]),
      listMembers: vi.fn().mockResolvedValue({ items: [], total: 0, page: 1, pageSize: 20 }),
    }));

    const button = await screen.findByRole('button', { name: 'New' });
    expect(screen.getAllByRole('button', { name: 'New' })).toHaveLength(1);
    expect(button).toHaveProperty('disabled', false);
    expect(button.closest('header')?.textContent).not.toContain('Organization tree');
    expect(button.closest('.ea-org-tree-panel')).not.toBeNull();
    expect(screen.getByRole('heading', { level: 2, name: 'Organization & members' })).toBeTruthy();

    fireEvent.click(button);

    const dialog = await screen.findByRole('dialog', { name: 'New department' });
    expect(dialog.classList.contains('ea-modal')).toBeTruthy();
    expect(dialog.closest('.ea-drawer')).toBeNull();
    expect(dialog.querySelector('.ea-eyebrow')).toBeNull();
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
    expect(dialog.querySelector('.ea-eyebrow')).toBeNull();
  });

  it('opens the department more-actions menu with common actions', async () => {
    setConsoleLocale('en-US');
    renderPage(createPort());

    fireEvent.click(await screen.findByRole('button', { name: /More actions: Engineering/ }));
    const menu = await screen.findByRole('menu', { name: /More actions: Engineering/ });
    expect(within(menu).getByRole('menuitem', { name: 'Add member' })).toBeTruthy();
    expect(within(menu).getByRole('menuitem', { name: 'Add existing member' })).toBeTruthy();
    expect(within(menu).getByRole('menuitem', { name: 'New child department' })).toBeTruthy();
    expect(within(menu).getByRole('menuitem', { name: 'Edit department' })).toBeTruthy();
    const deleteItem = within(menu).getByRole('menuitem', { name: 'Delete department' });
    expect(deleteItem.classList.contains('is-danger')).toBe(true);

    fireEvent.keyDown(window, { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('menu', { name: /More actions: Engineering/ })).toBeNull());

    fireEvent.click(screen.getByRole('button', { name: /More actions: Engineering/ }));
    fireEvent.click(await screen.findByRole('menuitem', { name: 'New child department' }));
    expect(await screen.findByRole('dialog', { name: 'New child department' })).toBeTruthy();
  });

  it('adds a member from the department menu with that department preselected', async () => {
    setConsoleLocale('en-US');
    const listMembers = vi.fn(async (query: OrganizationMemberQuery) => (query.keyword.trim().length === 0
      ? { items: [member], total: 1, page: 1, pageSize: query.pageSize }
      : { items: [], total: 0, page: 1, pageSize: query.pageSize }));
    const createMember = vi.fn().mockResolvedValue(member);
    renderPage(createPort({ listMembers, createMember }));

    fireEvent.click(await screen.findByRole('button', { name: /More actions: Engineering/ }));
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Add member' }));
    const dialog = await screen.findByRole('dialog', { name: 'Add member' });
    fireEvent.change(within(dialog).getByLabelText(/^Name/), { target: { value: 'New Person' } });
    fireEvent.change(within(dialog).getByLabelText(/^Username/), { target: { value: 'newperson' } });
    fireEvent.change(within(dialog).getByLabelText(/^Email/), { target: { value: 'new@example.com' } });
    fireEvent.change(within(dialog).getByLabelText(/^Phone/), { target: { value: '13900000000' } });
    const form = dialog.querySelector('form');
    if (form === null) throw new Error('Missing member form');
    fireEvent.submit(form);

    await waitFor(() => expect(createMember).toHaveBeenCalledWith(expect.objectContaining({ email: 'new@example.com', phone: '13900000000', departmentIds: ['dept-1'] })));
  });

  it('shows child department members when a parent department is selected', async () => {
    setConsoleLocale('en-US');
    const childMember: OrganizationMember = { ...member, id: 'user-2', name: 'Grace Hopper', username: 'grace', departmentIds: ['dept-2'] };
    const listMembers = vi.fn(async (query: OrganizationMemberQuery) => (query.includeDescendants
      ? { items: [childMember], total: 1, page: 1, pageSize: query.pageSize }
      : { items: [], total: 0, page: 1, pageSize: query.pageSize }));
    const childDepartment: OrganizationDepartment = { ...department, id: 'dept-2', name: 'Platform', parentId: 'dept-1' };
    renderPage(createPort({ listDepartments: vi.fn().mockResolvedValue([department, childDepartment]), listMembers }));

    expect(await screen.findByText('Grace Hopper')).toBeTruthy();
    expect(listMembers).toHaveBeenCalledWith(expect.objectContaining({ departmentId: 'dept-1', includeDescendants: true }));

    fireEvent.click(await screen.findByRole('button', { name: 'Platform, 1 members' }));
    await waitFor(() => expect(listMembers).toHaveBeenCalledWith(expect.objectContaining({ departmentId: 'dept-2', includeDescendants: true })));

    fireEvent.click(await screen.findByRole('button', { name: 'Engineering, 1 members' }));
    await waitFor(() => expect(listMembers).toHaveBeenCalledWith(expect.objectContaining({ departmentId: 'dept-1', includeDescendants: true })));
  });

  it('keeps member filters in the header row instead of a separate toolbar row', async () => {
    setConsoleLocale('en-US');
    const { container } = renderPage(createPort());

    const header = container.querySelector<HTMLElement>('.ea-org-members-header');
    if (header === null) throw new Error('Missing organization members header');
    expect(await within(header).findByLabelText('Search name, username, email or phone')).toBeTruthy();
    expect(within(header).getByLabelText(/Status/)).toBeTruthy();
    expect(within(header).getByLabelText(/Include child departments/)).toBeTruthy();
    expect(within(header).getByRole('button', { name: 'Add member' })).toBeTruthy();
    expect(container.querySelector('.ea-org-members-panel > .ea-table-toolbar')).toBeNull();
    expect(await within(header).findByText('1 members')).toBeTruthy();
    expect(within(header).getAllByText('1 members')).toHaveLength(1);
  });

  it('initializes departments from an industry template with a preview', async () => {
    setConsoleLocale('en-US');
    const internet = DEPARTMENT_TEMPLATES.find((template) => template.id === 'internet');
    if (internet === undefined) throw new Error('Missing internet template');
    const applyDepartmentTemplate = vi.fn(async (input: { templateId: string }) => ({
      templateId: input.templateId,
      rootDepartmentId: 'dept-tpl-root',
      createdCount: countTemplateDepartments(internet),
    }));
    const listDepartments = vi.fn().mockResolvedValue([department]);
    renderPage(createPort({ applyDepartmentTemplate, listDepartments }));

    fireEvent.click(await screen.findByRole('button', { name: 'Initialize departments' }));
    const dialog = await screen.findByRole('dialog', { name: 'Department templates' });
    await within(dialog).findByRole('button', { name: 'Manufacturing' });
    // Industry filter narrows the library, then the card selects the template.
    fireEvent.click(within(dialog).getByRole('button', { name: 'Manufacturing' }));
    expect(within(dialog).queryByRole('button', { name: /Internet company template/ })).toBeNull();
    fireEvent.click(within(dialog).getByRole('button', { name: 'All industries' }));
    fireEvent.click(within(dialog).getByRole('button', { name: /Internet company template/ }));
    expect(within(dialog).getByText('Engineering Center')).toBeTruthy();
    expect(within(dialog).getByText('Frontend')).toBeTruthy();

    fireEvent.change(within(dialog).getByLabelText(/Root department name/), { target: { value: 'Acme Inc' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Create departments' }));

    await waitFor(() => expect(applyDepartmentTemplate).toHaveBeenCalledWith({
      templateId: 'internet',
      rootName: 'Acme Inc',
      mountParentId: null,
      excludedTopLevelIndexes: [],
      locale: 'en-US',
    }));
    expect(await screen.findByRole('status')).toHaveProperty(
      'textContent',
      expect.stringContaining(`Created ${countTemplateDepartments(internet)} departments from template`),
    );
    expect(screen.queryByRole('dialog', { name: 'Department templates' })).toBeNull();
  });

  it('offers finance and education templates from the full industry library', async () => {
    setConsoleLocale('en-US');
    const finance = DEPARTMENT_TEMPLATES.find((template) => template.id === 'finance');
    if (finance === undefined) throw new Error('Missing finance template');
    const applyDepartmentTemplate = vi.fn(async (input: { templateId: string }) => ({
      templateId: input.templateId,
      rootDepartmentId: 'fin-1',
      createdCount: countTemplateDepartments(finance),
    }));
    renderPage(createPort({ applyDepartmentTemplate }));

    fireEvent.click(await screen.findByRole('button', { name: 'Initialize departments' }));
    const dialog = await screen.findByRole('dialog', { name: 'Department templates' });
    await within(dialog).findByRole('button', { name: 'Finance' });
    fireEvent.change(within(dialog).getByLabelText('Search templates or industries'), { target: { value: 'education' } });
    fireEvent.click(within(dialog).getByRole('button', { name: /School & education group template/ }));
    expect(within(dialog).getByText('Student Affairs')).toBeTruthy();
    fireEvent.change(within(dialog).getByLabelText('Search templates or industries'), { target: { value: '' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Finance' }));
    fireEvent.click(within(dialog).getByRole('button', { name: /Financial institution template/ }));
    expect(within(dialog).getByText('Risk Management')).toBeTruthy();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Create departments' }));

    await waitFor(() => expect(applyDepartmentTemplate).toHaveBeenCalledTimes(1));
  });

  it('blocks template initialization when the root department already exists', async () => {
    setConsoleLocale('en-US');
    const createDepartment = vi.fn();
    const applyDepartmentTemplate = vi.fn().mockRejectedValue(Object.assign(new Error('a root department with this name already exists'), {
      code: 'iam_department_template_root_exists',
    }));
    renderPage(createPort({
      createDepartment,
      applyDepartmentTemplate,
      listDepartments: vi.fn().mockResolvedValue([{ ...department, name: 'Head Office' }]),
    }));

    fireEvent.click(await screen.findByRole('button', { name: 'Initialize departments' }));
    const dialog = await screen.findByRole('dialog', { name: 'Department templates' });
    await within(dialog).findByRole('button', { name: 'All industries' });
    fireEvent.change(within(dialog).getByLabelText(/Root department name/), { target: { value: 'Head Office' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Create departments' }));

    expect(await within(dialog).findByText(/A root department named “Head Office” already exists/)).toBeTruthy();
    expect(applyDepartmentTemplate).toHaveBeenCalledTimes(1);
    expect(createDepartment).not.toHaveBeenCalled();
  });

  it('surfaces a backend initialization error and creates no departments locally', async () => {
    setConsoleLocale('en-US');
    const createDepartment = vi.fn();
    const applyDepartmentTemplate = vi.fn().mockRejectedValue(Object.assign(new Error('backend rejected'), {
      code: 'iam_department_template_apply_failed',
    }));
    renderPage(createPort({ createDepartment, applyDepartmentTemplate }));

    fireEvent.click(await screen.findByRole('button', { name: 'Initialize departments' }));
    const dialog = await screen.findByRole('dialog', { name: 'Department templates' });
    await within(dialog).findByRole('button', { name: 'All industries' });
    fireEvent.change(within(dialog).getByLabelText(/Root department name/), { target: { value: 'Head Office' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Create departments' }));

    expect(await within(dialog).findByRole('alert')).toBeTruthy();
    expect(applyDepartmentTemplate).toHaveBeenCalledTimes(1);
    expect(createDepartment).not.toHaveBeenCalled();
    expect(within(dialog).getByRole('button', { name: 'Create departments' })).toHaveProperty('disabled', false);
  });

  it('mounts a template under an existing department and skips excluded units', async () => {
    setConsoleLocale('en-US');
    const internet = DEPARTMENT_TEMPLATES.find((template) => template.id === 'internet');
    if (internet === undefined) throw new Error('Missing internet template');
    const createDepartment = vi.fn();
    const expectedTotal = countTemplateDepartments(internet) - 2;
    const applyDepartmentTemplate = vi.fn(async (input: { templateId: string }) => ({
      templateId: input.templateId,
      rootDepartmentId: 'dept-1',
      createdCount: expectedTotal,
    }));
    renderPage(createPort({ createDepartment, applyDepartmentTemplate }));

    fireEvent.click(await screen.findByRole('button', { name: 'Initialize departments' }));
    const dialog = await screen.findByRole('dialog', { name: 'Department templates' });
    await within(dialog).findByRole('button', { name: 'All industries' });
    fireEvent.click(within(dialog).getByRole('button', { name: /Internet company template/ }));
    fireEvent.click(within(dialog).getByRole('radio', { name: 'Attach to existing department' }));
    fireEvent.change(within(dialog).getByLabelText(/Parent department/), { target: { value: 'dept-1' } });
    // Exclude the Data unit (one department) from the preview checkboxes.
    fireEvent.click(within(dialog).getByRole('checkbox', { name: /Do not create this department: Data/ }));
    fireEvent.click(within(dialog).getByRole('button', { name: 'Create departments' }));

    const excludedIndex = (internet.root.children ?? []).findIndex((child) => child.nameEn === 'Data');
    await waitFor(() => expect(applyDepartmentTemplate).toHaveBeenCalledWith({
      templateId: 'internet',
      rootName: 'Head Office',
      mountParentId: 'dept-1',
      excludedTopLevelIndexes: [excludedIndex],
      locale: 'en-US',
    }));
    expect(createDepartment).not.toHaveBeenCalled();
  });

  it('blocks template mounting when a child name already exists under the target', async () => {
    setConsoleLocale('en-US');
    const createDepartment = vi.fn();
    const applyDepartmentTemplate = vi.fn().mockRejectedValue(Object.assign(new Error('mount conflict'), {
      code: 'iam_department_template_mount_conflict',
    }));
    const existingChild: OrganizationDepartment = { ...department, id: 'dept-2', name: 'Product', parentId: 'dept-1' };
    renderPage(createPort({
      createDepartment,
      applyDepartmentTemplate,
      listDepartments: vi.fn().mockResolvedValue([department, existingChild]),
    }));

    fireEvent.click(await screen.findByRole('button', { name: 'Initialize departments' }));
    const dialog = await screen.findByRole('dialog', { name: 'Department templates' });
    await within(dialog).findByRole('button', { name: 'All industries' });
    fireEvent.click(within(dialog).getByRole('button', { name: /Internet company template/ }));
    fireEvent.click(within(dialog).getByRole('radio', { name: 'Attach to existing department' }));
    fireEvent.change(within(dialog).getByLabelText(/Parent department/), { target: { value: 'dept-1' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Create departments' }));

    expect(await within(dialog).findByText(/A department under the target already exists/)).toBeTruthy();
    expect(applyDepartmentTemplate).toHaveBeenCalledTimes(1);
    expect(createDepartment).not.toHaveBeenCalled();
  });

  it('blocks department deletion while members remain and explains the cascade', async () => {
    setConsoleLocale('en-US');
    const removeDepartment = vi.fn().mockRejectedValue(Object.assign(new Error('members remain'), { code: 'department_has_members' }));
    renderPage(createPort({ removeDepartment }));

    fireEvent.click(await screen.findByRole('button', { name: 'More actions: Engineering' }));
    fireEvent.click(await screen.findByRole('menuitem', { name: /Delete department/ }));
    const dialog = await screen.findByRole('alertdialog');
    expect(dialog).toHaveProperty('textContent', expect.stringContaining('also deletes all of its sub-departments'));
    fireEvent.click(within(dialog).getByRole('button', { name: 'Delete' }));

    await waitFor(() => expect(removeDepartment).toHaveBeenCalledWith('dept-1'));
    expect(await screen.findByRole('alert')).toHaveProperty(
      'textContent',
      expect.stringContaining('still has members. Remove the members first'),
    );
  });

  it('navigates to an ancestor department from the breadcrumb path', async () => {
    setConsoleLocale('en-US');
    const childDepartment: OrganizationDepartment = { ...department, id: 'dept-2', name: 'Platform', parentId: 'dept-1' };
    const listMembers = vi.fn().mockResolvedValue({ items: [member], total: 1, page: 1, pageSize: 8 });
    renderPage(createPort({ listDepartments: vi.fn().mockResolvedValue([department, childDepartment]), listMembers }));

    fireEvent.click(await screen.findByRole('button', { name: 'Platform, 1 members' }));
    await waitFor(() => expect(listMembers).toHaveBeenCalledWith(expect.objectContaining({ departmentId: 'dept-2' })));

    fireEvent.click(await screen.findByRole('button', { name: 'Engineering' }));
    await waitFor(() => expect(listMembers).toHaveBeenCalledWith(expect.objectContaining({ departmentId: 'dept-1' })));
    expect(document.querySelector('.ea-org-breadcrumb-current')?.textContent).toBe('Engineering');
    expect(document.querySelector('.ea-org-members-title')).toBeNull();
    expect(document.querySelector('.ea-org-breadcrumb')?.textContent).not.toContain('//');
  });

  it('selects departments from a dropdown instead of an inline list', async () => {
    setConsoleLocale('en-US');
    renderPage(createPort());

    fireEvent.click(await screen.findByRole('button', { name: 'Add member' }, { timeout: 8000 }));
    const dialog = await screen.findByRole('dialog', { name: 'Add member' });

    const dropdownButton = within(dialog).getByRole('button', { name: /Departments: Engineering/ });
    expect(within(dialog).queryByRole('checkbox', { name: 'Engineering' })).toBeNull();

    fireEvent.click(dropdownButton);
    const checkbox = await within(dialog).findByRole('checkbox', { name: 'Engineering' });
    expect(checkbox).toHaveProperty('checked', true);
    expect(within(dialog).getByLabelText('Search departments')).toBeTruthy();

    fireEvent.click(checkbox);
    expect(checkbox).toHaveProperty('checked', false);

    fireEvent.click(within(dialog).getByRole('button', { name: /Departments: Select departments/ }));
    await waitFor(() => expect(within(dialog).queryByRole('checkbox', { name: 'Engineering' })).toBeNull());
  });

  it('requires a valid email and phone before creating a member', async () => {
    setConsoleLocale('en-US');
    const createMember = vi.fn().mockResolvedValue(member);
    renderPage(createPort({ createMember }));

    fireEvent.click(await screen.findByRole('button', { name: 'Add member' }, { timeout: 8000 }));
    const dialog = await screen.findByRole('dialog', { name: 'Add member' });
    fireEvent.change(within(dialog).getByLabelText(/^Name/), { target: { value: 'New Person' } });
    fireEvent.change(within(dialog).getByLabelText(/^Username/), { target: { value: 'newperson' } });
    const form = dialog.querySelector('form');
    if (form === null) throw new Error('Missing member form');

    fireEvent.submit(form);
    expect(await within(dialog).findByText('Enter an email address.')).toBeTruthy();
    expect(within(dialog).getByText('Enter a phone number.')).toBeTruthy();

    fireEvent.change(within(dialog).getByLabelText(/^Email/), { target: { value: 'not-an-email' } });
    fireEvent.change(within(dialog).getByLabelText(/^Phone/), { target: { value: '123' } });
    fireEvent.submit(form);
    expect(await within(dialog).findByText('Enter a valid email address.')).toBeTruthy();
    expect(within(dialog).getByText('Enter a valid phone number.')).toBeTruthy();
    expect(createMember).not.toHaveBeenCalled();
  });

  it('checks email uniqueness while filling and links the existing member on conflict', async () => {
    setConsoleLocale('en-US');
    const existingMember: OrganizationMember = { ...member, id: 'user-2', name: 'Grace Hopper', username: 'grace', email: 'taken@example.com', phone: '13800000000' };
    const listMembers = vi.fn(async (query: OrganizationMemberQuery) => {
      const taken = query.keyword.includes('taken@');
      if (query.keyword.trim().length === 0) return { items: [member], total: 1, page: 1, pageSize: query.pageSize };
      return { items: taken ? [existingMember] : [], total: taken ? 1 : 0, page: 1, pageSize: query.pageSize };
    });
    const addMemberToDepartment = vi.fn().mockResolvedValue(existingMember);
    const createMember = vi.fn();
    renderPage(createPort({ listMembers, addMemberToDepartment, createMember }));

    fireEvent.click(await screen.findByRole('button', { name: 'Add member' }, { timeout: 8000 }));
    const dialog = await screen.findByRole('dialog', { name: 'Add member' });
    fireEvent.change(within(dialog).getByLabelText(/^Email/), { target: { value: 'taken@example.com' } });

    expect(await within(dialog).findByText('This email is already used by member Grace Hopper (grace).', {}, { timeout: 8000 })).toBeTruthy();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Link existing member' }));
    await waitFor(() => expect(addMemberToDepartment).toHaveBeenCalledWith('dept-1', 'user-2'));
    expect(createMember).not.toHaveBeenCalled();
  });

  it('creates a member when the email and phone are unique', async () => {
    setConsoleLocale('en-US');
    const listMembers = vi.fn(async (query: OrganizationMemberQuery) => (query.keyword.trim().length === 0
      ? { items: [member], total: 1, page: 1, pageSize: query.pageSize }
      : { items: [], total: 0, page: 1, pageSize: query.pageSize }));
    const createMember = vi.fn().mockResolvedValue(member);
    renderPage(createPort({ listMembers, createMember }));

    fireEvent.click(await screen.findByRole('button', { name: 'Add member' }, { timeout: 8000 }));
    const dialog = await screen.findByRole('dialog', { name: 'Add member' });
    fireEvent.change(within(dialog).getByLabelText(/^Name/), { target: { value: 'New Person' } });
    fireEvent.change(within(dialog).getByLabelText(/^Username/), { target: { value: 'newperson' } });
    fireEvent.change(within(dialog).getByLabelText(/^Email/), { target: { value: 'new@example.com' } });
    fireEvent.change(within(dialog).getByLabelText(/^Phone/), { target: { value: '13900000000' } });
    const form = dialog.querySelector('form');
    if (form === null) throw new Error('Missing member form');
    fireEvent.submit(form);

    await waitFor(() => expect(createMember).toHaveBeenCalledWith(expect.objectContaining({
      name: 'New Person',
      username: 'newperson',
      email: 'new@example.com',
      phone: '13900000000',
    })));
  });

  it('presents existing members in a compact picker dialog with a footer selection count', async () => {
    setConsoleLocale('en-US');
    const candidate: OrganizationMember = { ...member, id: 'user-2', name: 'Super Administrator', username: 'admin2', email: 'admin2@sdkwork.com', departmentIds: [] };
    const listMembers = vi.fn(async (query: OrganizationMemberQuery) => (query.excludeDepartmentId
      ? { items: [candidate], total: 1, page: 1, pageSize: query.pageSize }
      : { items: [member], total: 1, page: 1, pageSize: query.pageSize }));
    const addMemberToDepartment = vi.fn().mockResolvedValue(candidate);
    renderPage(createPort({ listMembers, addMemberToDepartment }));

    fireEvent.click(await screen.findByRole('button', { name: 'Add existing member' }));
    const dialog = await screen.findByRole('dialog', { name: 'Add existing members' });
    expect(dialog.classList.contains('is-wide')).toBe(false);

    const search = within(dialog).getByLabelText('Search existing members');
    expect(search.closest('.ea-existing-search')).not.toBeNull();
    // Avatar initials come from the first/last name words, never the name tail.
    expect(await within(dialog).findByText('SA')).toBeTruthy();
    expect(within(dialog).queryByText('or')).toBeNull();
    // Single-page results show only the total, with no spread pagination controls.
    expect(within(dialog).getByText('1 members')).toBeTruthy();
    expect(within(dialog).queryByRole('button', { name: 'Previous' })).toBeNull();

    const submit = within(dialog).getByRole('button', { name: 'Add existing member' });
    expect(submit).toHaveProperty('disabled', true);
    expect(within(dialog).getByRole('status')).toHaveProperty('textContent', '0 selected');

    const checkbox = await within(dialog).findByRole('checkbox', { name: /Super Administrator/ });
    fireEvent.click(checkbox);
    expect(checkbox.closest('.ea-existing-member-row')?.classList.contains('is-selected')).toBe(true);
    expect(within(dialog).getByRole('status')).toHaveProperty('textContent', '1 selected');
    expect(submit).toHaveProperty('disabled', false);

    fireEvent.click(submit);
    await waitFor(() => expect(addMemberToDepartment).toHaveBeenCalledWith('dept-1', 'user-2'));
  });

  it('shows accurate Chinese account-preservation copy', async () => {
    setConsoleLocale('zh-CN');
    renderPage(createPort());

    fireEvent.click(await screen.findByRole('button', { name: /编辑成员: Ada/ }, { timeout: 8000 }));
    fireEvent.click(await screen.findByRole('button', { name: '解除组织关系' }, { timeout: 8000 }));

    expect(screen.getByRole('alertdialog')).toHaveProperty(
      'textContent',
      expect.stringContaining('全局账号仍会保留，之后可重新加入'),
    );
  });

  it('disables a member from the inline row action with confirmation', async () => {
    setConsoleLocale('en-US');
    const setMemberStatus = vi.fn().mockResolvedValue({ ...member, status: 'inactive' });
    renderPage(createPort({ setMemberStatus }));

    fireEvent.click(await screen.findByRole('button', { name: /Disable account: Ada Lovelace/ }));
    expect(screen.queryByRole('menu')).toBeNull();
    const dialog = await screen.findByRole('alertdialog');
    expect(dialog).toHaveProperty('textContent', expect.stringContaining('will no longer be able to sign in'));
    fireEvent.click(within(dialog).getByRole('button', { name: 'Disable account' }));

    await waitFor(() => expect(setMemberStatus).toHaveBeenCalledWith('user-1', 'inactive'));
    expect(await screen.findByRole('status')).toHaveProperty(
      'textContent',
      expect.stringContaining('Member account disabled'),
    );
  });

  it('keeps edit and the status toggle inline and out of the overflow menu', async () => {
    setConsoleLocale('en-US');
    renderPage(createPort());

    expect(await screen.findByRole('button', { name: /Edit member: Ada Lovelace/ })).toBeTruthy();
    expect(screen.getByRole('button', { name: /Disable account: Ada Lovelace/ })).toBeTruthy();
    expect(screen.queryByRole('menu')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: /More actions: Ada Lovelace/ }));
    const menu = await screen.findByRole('menu', { name: /More actions: Ada Lovelace/ });
    expect(within(menu).queryByRole('menuitem', { name: /Edit member/ })).toBeNull();
    expect(within(menu).queryByRole('menuitem', { name: /Disable account/ })).toBeNull();
    expect(within(menu).queryByRole('menuitem', { name: /Enable account/ })).toBeNull();
    expect(within(menu).getByRole('menuitem', { name: /Department settings/ })).toBeTruthy();
    expect(within(menu).getByRole('menuitem', { name: /Lock account/ })).toBeTruthy();
    expect(within(menu).getByRole('menuitem', { name: /Reset password/ })).toBeTruthy();
  });

  it('enables an inactive member from the inline row action', async () => {
    setConsoleLocale('en-US');
    const setMemberStatus = vi.fn().mockResolvedValue({ ...member, status: 'active' });
    renderPage(createPort({
      listMembers: vi.fn().mockResolvedValue({ items: [{ ...member, status: 'inactive' as const }], total: 1, page: 1, pageSize: 8 }),
      setMemberStatus,
    }));

    fireEvent.click(await screen.findByRole('button', { name: /Enable account: Ada Lovelace/ }));
    expect(screen.queryByRole('button', { name: /Disable account: Ada Lovelace/ })).toBeNull();
    const dialog = await screen.findByRole('alertdialog');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Enable account' }));

    await waitFor(() => expect(setMemberStatus).toHaveBeenCalledWith('user-1', 'active'));
    expect(await screen.findByRole('status')).toHaveProperty(
      'textContent',
      expect.stringContaining('Member account enabled'),
    );
  });

  it('unlocks a locked member from the inline row action', async () => {
    setConsoleLocale('en-US');
    const setMemberStatus = vi.fn().mockResolvedValue({ ...member, status: 'active' });
    renderPage(createPort({
      listMembers: vi.fn().mockResolvedValue({ items: [{ ...member, status: 'locked' as const }], total: 1, page: 1, pageSize: 8 }),
      setMemberStatus,
    }));

    fireEvent.click(await screen.findByRole('button', { name: /Unlock account: Ada Lovelace/ }));
    const dialog = await screen.findByRole('alertdialog');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Unlock account' }));

    await waitFor(() => expect(setMemberStatus).toHaveBeenCalledWith('user-1', 'active'));
    expect(await screen.findByRole('status')).toHaveProperty(
      'textContent',
      expect.stringContaining('Member account unlocked'),
    );
  });

  it('saves department settings with a primary department from the dropdown menu', async () => {
    setConsoleLocale('en-US');
    const setMemberDepartments = vi.fn().mockResolvedValue(member);
    renderPage(createPort({ setMemberDepartments }));

    fireEvent.click(await openMemberMenuItem(/Department settings/));
    const dialog = await screen.findByRole('dialog', { name: 'Department settings' });
    expect(within(dialog).getByRole('checkbox', { name: /Engineering/ })).toHaveProperty('checked', true);
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(setMemberDepartments).toHaveBeenCalledWith('user-1', ['dept-1'], 'dept-1'));
    expect(await screen.findByRole('status')).toHaveProperty(
      'textContent',
      expect.stringContaining('Department settings saved'),
    );
  });

  it('grants and revokes roles through the transfer and saves the result', async () => {
    setConsoleLocale('en-US');
    const setMemberRoles = vi.fn().mockResolvedValue(member);
    renderPage(createPort({ setMemberRoles }));

    fireEvent.click(await openMemberMenuItem(/Role settings/));
    const dialog = await screen.findByRole('dialog', { name: 'Role settings' });
    expect(dialog.classList.contains('ea-modal')).toBeTruthy();
    expect(dialog.classList.contains('ea-role-settings-modal')).toBeTruthy();
    expect(dialog.closest('.ea-drawer-overlay, .ea-drawer')).toBeNull();
    const available = await within(dialog).findByRole('region', { name: 'Available roles' });
    const assigned = within(dialog).getByRole('region', { name: 'Assigned roles' });
    expect(document.activeElement).toHaveProperty('textContent', expect.stringContaining('Available roles'));
    const admin = within(assigned).getByRole('checkbox', { name: /Organization admin/ });
    expect(admin).toHaveProperty('checked', false);
    fireEvent.click(admin);
    expect(admin).toHaveProperty('checked', true);
    fireEvent.click(within(dialog).getByRole('button', { name: 'Revoke selected roles' }));
    expect(within(assigned).getByText('No roles assigned yet')).toBeTruthy();
    expect(within(dialog).getByText('0 assigned')).toBeTruthy();

    fireEvent.click(within(available).getByRole('checkbox', { name: /Developer/ }));
    expect(within(available).getByText('1 of 2 selected')).toBeTruthy();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Grant selected roles' }));
    expect(within(assigned).getByText('Developer')).toBeTruthy();
    expect(within(dialog).getByText('1 assigned')).toBeTruthy();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(setMemberRoles).toHaveBeenCalledWith('user-1', ['role-2']));
    expect(await screen.findByRole('status')).toHaveProperty(
      'textContent',
      expect.stringContaining('Role settings saved'),
    );
  });

  it('shows localized Chinese role names in the zh-CN transfer and searches across locales', async () => {
    setConsoleLocale('zh-CN');
    renderPage(createPort());

    const trigger = await waitFor(() => {
      const found = screen.queryAllByRole('button', { name: /更多操作/ })
        .find((candidate) => candidate.classList.contains('ea-member-actions-trigger'));
      if (found === undefined) throw new Error('Missing localized actions trigger');
      return found;
    });
    fireEvent.click(trigger);
    fireEvent.click(await screen.findByRole('menuitem', { name: /角色设置/ }));
    const dialog = await screen.findByRole('dialog', { name: '角色设置' });
    expect(dialog.querySelector('.ea-role-settings-body .ea-transfer')).toBeTruthy();
    const available = await within(dialog).findByRole('region', { name: '可选角色' });
    const assigned = within(dialog).getByRole('region', { name: '已授权角色' });
    // Titles come from the IAM role's zh-CN label, not the canonical
    // English name; the stable code stays as the secondary line.
    expect(within(assigned).getByText('组织管理员')).toBeTruthy();
    expect(within(assigned).queryByText('Organization admin')).toBeNull();
    expect(within(available).getByText('开发者')).toBeTruthy();
    expect(within(available).getByText('developer')).toBeTruthy();

    // The English canonical name still finds the role in the Chinese UI.
    fireEvent.change(within(available).getByPlaceholderText('搜索可选角色'), { target: { value: 'Developer' } });
    expect(within(available).getByText('开发者')).toBeTruthy();
    fireEvent.change(within(available).getByPlaceholderText('搜索可选角色'), { target: { value: '不存在' } });
    expect(within(available).getByText('没有匹配的可选角色')).toBeTruthy();
  });

  it('shows the role loading state until options resolve and retries a failed load', async () => {
    setConsoleLocale('en-US');
    let resolveRoles!: (roles: readonly { readonly id: string; readonly code: string; readonly name: string }[]) => void;
    const listOrganizationRoles = vi.fn()
      .mockImplementationOnce(() => new Promise((resolve) => { resolveRoles = resolve; }))
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValue([
        { id: 'role-1', code: 'org_admin', name: 'Organization admin' },
        { id: 'role-2', code: 'developer', name: 'Developer' },
      ]);
    renderPage(createPort({ listOrganizationRoles }));

    fireEvent.click(await openMemberMenuItem(/Role settings/));
    const dialog = await screen.findByRole('dialog', { name: 'Role settings' });
    expect(within(dialog).getByText('Loading settings options')).toBeTruthy();
    expect(within(dialog).getByRole('button', { name: 'Save' })).toHaveProperty('disabled', true);

    await act(async () => {
      resolveRoles([
        { id: 'role-1', code: 'org_admin', name: 'Organization admin' },
        { id: 'role-2', code: 'developer', name: 'Developer' },
      ]);
    });
    expect(await within(dialog).findByRole('region', { name: 'Available roles' })).toBeTruthy();
    expect(screen.getByRole('dialog', { name: 'Role settings' })).toBe(dialog);
    expect(within(dialog).getByRole('button', { name: 'Save' })).toHaveProperty('disabled', false);

    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    fireEvent.click(await openMemberMenuItem(/Role settings/));
    const retryDialog = await screen.findByRole('dialog', { name: 'Role settings' });
    expect(await within(retryDialog).findByText('Failed to load settings options')).toBeTruthy();
    expect(within(retryDialog).getByRole('button', { name: 'Save' })).toHaveProperty('disabled', true);
    fireEvent.click(within(retryDialog).getByRole('button', { name: 'Reload' }));
    expect(await within(retryDialog).findByRole('region', { name: 'Available roles' })).toBeTruthy();
  });

  it('keeps assigned roles visible when they are missing from the selectable role list', async () => {
    setConsoleLocale('en-US');
    const memberWithUnavailableRole: OrganizationMember = {
      ...member,
      roles: [
        ...member.roles,
        { bindingId: 'binding-legacy', roleId: 'role-legacy', roleCode: 'legacy_admin', scopeKind: 'organization', scopeId: 'org-1' },
      ],
    };
    renderPage(createPort({
      listMembers: vi.fn().mockResolvedValue({ items: [memberWithUnavailableRole], total: 1, page: 1, pageSize: 8 }),
    }));

    fireEvent.click(await openMemberMenuItem(/Role settings/));
    const dialog = await screen.findByRole('dialog', { name: 'Role settings' });
    const assigned = await within(dialog).findByRole('region', { name: 'Assigned roles' });
    expect(within(assigned).getByText('legacy_admin')).toBeTruthy();
    expect(within(assigned).getByText('Granted, but not in the available role list')).toBeTruthy();
    expect(document.activeElement).toHaveProperty('textContent', expect.stringContaining('legacy_admin'));
  });

  it('saves position settings for the selected department through the dropdown menu', async () => {
    setConsoleLocale('en-US');
    const setMemberPositions = vi.fn().mockResolvedValue(member);
    renderPage(createPort({ setMemberPositions }));

    fireEvent.click(await openMemberMenuItem(/Position settings/));
    const dialog = await screen.findByRole('dialog', { name: 'Position settings' });
    const engineer = await within(dialog).findByRole('checkbox', { name: /Engineer/ });
    expect(engineer).toHaveProperty('checked', true);
    fireEvent.click(engineer);
    fireEvent.click(within(dialog).getByRole('checkbox', { name: /Architect/ }));
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(setMemberPositions).toHaveBeenCalledWith('user-1', 'dept-1', ['pos-2']));
    expect(await screen.findByRole('status')).toHaveProperty(
      'textContent',
      expect.stringContaining('Position settings saved'),
    );
  });

  it('validates and resets a member password through the dropdown menu', async () => {
    setConsoleLocale('en-US');
    const resetMemberPassword = vi.fn().mockResolvedValue(member);
    renderPage(createPort({ resetMemberPassword }));

    fireEvent.click(await openMemberMenuItem(/Reset password/));
    const dialog = await screen.findByRole('dialog', { name: 'Reset password' });
    const form = dialog.querySelector('form');
    if (form === null) throw new Error('Missing reset password form');
    fireEvent.change(within(dialog).getByLabelText(/^New password/), { target: { value: 'short' } });
    fireEvent.change(within(dialog).getByLabelText(/^Confirm new password/), { target: { value: 'short' } });
    fireEvent.submit(form);
    expect(await within(dialog).findByText('The initial password must contain 8–64 characters.')).toBeTruthy();
    expect(resetMemberPassword).not.toHaveBeenCalled();

    fireEvent.change(within(dialog).getByLabelText(/^New password/), { target: { value: 'new-password-123' } });
    fireEvent.change(within(dialog).getByLabelText(/^Confirm new password/), { target: { value: 'new-password-124' } });
    fireEvent.submit(form);
    expect(await within(dialog).findByText('The two passwords do not match.')).toBeTruthy();
    expect(resetMemberPassword).not.toHaveBeenCalled();

    fireEvent.change(within(dialog).getByLabelText(/^Confirm new password/), { target: { value: 'new-password-123' } });
    fireEvent.submit(form);
    await waitFor(() => expect(resetMemberPassword).toHaveBeenCalledWith('user-1', 'new-password-123'));
  });
});
