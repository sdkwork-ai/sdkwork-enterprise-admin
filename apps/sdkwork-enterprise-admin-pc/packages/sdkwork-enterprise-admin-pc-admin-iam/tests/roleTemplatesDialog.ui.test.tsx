import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { RoleTemplatesDialog } from '../src/pages/RoleTemplatesDialog.tsx';
import type { EnterpriseAdminIamService, IamRoleTemplate, IamRoleTemplateApplyResult } from '../src/services/enterpriseAdminIamService.ts';

const template: IamRoleTemplate = {
  id: 'education-default',
  code: 'education-default',
  industryCode: 'education',
  industryName: '教育',
  industryNameEn: 'Education',
  name: '教育机构角色',
  nameEn: 'Education roles',
  description: '教育机构的角色规划。',
  descriptionEn: 'Role plan for education organizations.',
  status: 'active',
  sortOrder: 0,
  builtIn: true,
  items: [
    {
      roleCode: 'academic_manager',
      name: '教务负责人',
      nameEn: 'Academic manager',
      description: '负责教务管理。',
      descriptionEn: 'Owns academic administration.',
      sortOrder: 0,
      permissionPatterns: ['iam.*', 'iam.roles.read'],
    },
  ],
};

const applied: IamRoleTemplateApplyResult = {
  templateId: template.id,
  templateCode: template.code,
  organizationId: 'org-1',
  created: [{ roleId: 'role-1', roleCode: template.items[0]!.roleCode, name: template.items[0]!.nameEn, permissionPatterns: template.items[0]!.permissionPatterns }],
  existing: [],
  permissionGrants: template.items[0]!.permissionPatterns.length,
};

function createService(listRoleTemplates: EnterpriseAdminIamService['listRoleTemplates'], applyRoleTemplate = vi.fn<EnterpriseAdminIamService['applyRoleTemplate']>()) {
  return { listRoleTemplates, applyRoleTemplate } as Pick<EnterpriseAdminIamService, 'listRoleTemplates' | 'applyRoleTemplate'> as EnterpriseAdminIamService;
}

afterEach(cleanup);

describe('role templates modal', () => {
  it('renders the live catalog in a centered modal and keeps filtering and preview local to it', async () => {
    const listRoleTemplates = vi.fn<EnterpriseAdminIamService['listRoleTemplates']>().mockResolvedValue([template]);
    const applyRoleTemplate = vi.fn<EnterpriseAdminIamService['applyRoleTemplate']>().mockResolvedValue(applied);
    const onApplied = vi.fn();
    render(<RoleTemplatesDialog service={createService(listRoleTemplates, applyRoleTemplate)} locale="zh-CN" canApply onClose={vi.fn()} onApplied={onApplied} />);

    const dialog = await screen.findByRole('dialog', { name: '角色模板库' });
    expect(dialog.classList.contains('ea-modal')).toBeTruthy();
    expect(dialog.classList.contains('ea-role-settings-modal')).toBeTruthy();
    expect(dialog.closest('.ea-drawer-overlay, .ea-drawer')).toBeNull();
    expect(dialog.getAttribute('aria-modal')).toBe('true');
    expect(await within(dialog).findByText('教务负责人')).toBeTruthy();
    const preview = await within(dialog).findByRole('complementary', { name: '角色与权限规划' });
    expect(within(preview).getByText('教务负责人')).toBeTruthy();
    expect(within(preview).getByText('academic_manager')).toBeTruthy();
    expect(within(preview).getByText('iam.*')).toBeTruthy();
    expect(within(preview).getByText('iam.roles.read')).toBeTruthy();

    const search = within(dialog).getByRole('textbox', { name: '搜索角色模板名称或行业' });
    fireEvent.change(search, { target: { value: 'missing' } });
    expect(within(dialog).getByText('没有匹配的角色模板')).toBeTruthy();
    expect(within(dialog).queryByText('教务负责人')).toBeNull();
    expect(within(dialog).getByRole('button', { name: '按模板初始化角色' })).toHaveProperty('disabled', true);
    fireEvent.click(within(dialog).getByText('重置筛选', { selector: 'button' }));
    expect(within(preview).getByText('教务负责人')).toBeTruthy();
    expect(listRoleTemplates).toHaveBeenCalledTimes(1);
    expect(applyRoleTemplate).not.toHaveBeenCalled();
    expect(onApplied).not.toHaveBeenCalled();
  });

  it('shows loading until the catalog resolves', async () => {
    let resolve!: (value: readonly IamRoleTemplate[]) => void;
    const listRoleTemplates = vi.fn<EnterpriseAdminIamService['listRoleTemplates']>(() => new Promise<readonly IamRoleTemplate[]>((done) => { resolve = done; }));
    render(<RoleTemplatesDialog service={createService(listRoleTemplates)} locale="en-US" canApply onClose={vi.fn()} onApplied={vi.fn()} />);
    const dialog = screen.getByRole('dialog', { name: 'Role templates' });
    expect(within(dialog).getByText('Loading role templates…').getAttribute('role')).toBe('status');
    expect(within(dialog).queryByRole('textbox')).toBeNull();
    resolve([template]);
    expect(await within(dialog).findByRole('button', { name: /Education roles/u })).toBeTruthy();
  });

  it('shows empty and recoverable error states inside the modal', async () => {
    const onApplied = vi.fn();
    const onClose = vi.fn();
    const listEmpty = vi.fn<EnterpriseAdminIamService['listRoleTemplates']>().mockResolvedValue([]);
    const { unmount } = render(<RoleTemplatesDialog service={createService(listEmpty)} locale="en-US" canApply onClose={onClose} onApplied={onApplied} />);
    let dialog = screen.getByRole('dialog', { name: 'Role templates' });
    expect(await within(dialog).findByText(/No role templates are available/u)).toBeTruthy();
    expect(within(dialog).getByRole('button', { name: 'Initialize roles from template' })).toHaveProperty('disabled', true);
    unmount();
    const listRecovered = vi.fn<EnterpriseAdminIamService['listRoleTemplates']>()
      .mockRejectedValueOnce(new Error('IAM unavailable'))
      .mockResolvedValueOnce([template]);
    render(<RoleTemplatesDialog service={createService(listRecovered)} locale="en-US" canApply onClose={onClose} onApplied={onApplied} />);
    dialog = screen.getByRole('dialog', { name: 'Role templates' });
    expect(await within(dialog).findByText(/Role templates could not be loaded/u)).toBeTruthy();
    expect(within(dialog).getByRole('button', { name: 'Initialize roles from template' })).toHaveProperty('disabled', true);
    fireEvent.click(within(dialog).getByRole('button', { name: 'Retry' }));
    expect(await within(dialog).findByRole('button', { name: /Education roles/u })).toBeTruthy();
    expect(within(dialog).getByRole('textbox', { name: 'Search role templates by name or industry' })).toBeTruthy();
    expect(listEmpty).toHaveBeenCalledTimes(1);
    expect(listRecovered).toHaveBeenCalledTimes(2);
    expect(onApplied).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
  });

  it('keeps the modal open while applying and disables changes until the backend resolves', async () => {
    let finish!: (value: IamRoleTemplateApplyResult) => void;
    const applyRoleTemplate = vi.fn<EnterpriseAdminIamService['applyRoleTemplate']>(() => new Promise(done => { finish = done; }));
    const onClose = vi.fn();
    const onApplied = vi.fn();
    const templateService = createService(vi.fn<EnterpriseAdminIamService['listRoleTemplates']>().mockResolvedValue([template]), applyRoleTemplate);
    const renderDialog = (locale: 'en-US' | 'zh-CN') => <RoleTemplatesDialog service={templateService} locale={locale} canApply onClose={onClose} onApplied={onApplied} />;
    const view = render(renderDialog('en-US'));
    const dialog = screen.getByRole('dialog', { name: 'Role templates' });
    expect(within(dialog).getByText('Loading role templates…')).toBeTruthy();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Initialize roles from template' }));
    expect(applyRoleTemplate).not.toHaveBeenCalled();
    await within(dialog).findByRole('complementary', { name: 'Role and permission plan' });
    await within(within(dialog).getByRole('complementary', { name: 'Role and permission plan' })).findByText('Academic manager');
    expect(within(dialog).getByRole('button', { name: /Education roles/u })).toHaveProperty('disabled', false);
    const submit = within(dialog).getByRole('button', { name: 'Initialize roles from template' });
    expect(submit).toHaveProperty('disabled', false);
    fireEvent.click(submit);
    await waitFor(() => expect(applyRoleTemplate.mock.calls.length).toBeGreaterThan(0));
    await waitFor(() => expect(applyRoleTemplate).toHaveBeenCalledWith(template.id));
    expect(dialog.getAttribute('aria-busy')).toBe('true');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Close', hidden: true }));
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel', hidden: true }));
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onClose).not.toHaveBeenCalled();
    expect(within(dialog).getByRole('textbox', { name: 'Search role templates by name or industry' })).toHaveProperty('disabled', true);
    finish(applied);
    await waitFor(() => expect(onApplied).toHaveBeenCalledWith(applied));
    view.rerender(renderDialog('zh-CN'));
    expect(within(dialog).getByRole('button', { name: '按模板初始化角色' })).toHaveProperty('disabled', true);
    fireEvent.click(within(dialog).getByRole('button', { name: '取消' }));
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(applyRoleTemplate).toHaveBeenCalledTimes(1);
  });
});
