// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { RoleVisibilityMode, RoleVisibilityOption } from '@sdkwork/enterprise-admin-pc-core';
import { createRoleVisibilityLabels, RoleVisibilityField, type RoleVisibilityHostLabels } from '../src/index.ts';

const HOST_LABELS: Record<string, RoleVisibilityHostLabels> = {
  'en-US': {
    groupLabel: 'Visible roles',
    allRoles: 'All roles',
    allRolesHint: 'Everyone can see it.',
    restrictedRoles: 'Specific roles only',
    restrictedRolesHint: 'Only selected roles can see it.',
    rolesLoading: 'Loading roles…',
    rolesLoadFailed: 'Roles failed to load.',
    rolesUnavailable: 'No role directory available.',
  },
  'zh-CN': {
    groupLabel: '可见角色',
    allRoles: '所有角色可看',
    allRolesHint: '所有成员均可看到。',
    restrictedRoles: '指定角色可看',
    restrictedRolesHint: '仅持有已选角色的成员可看到。',
    rolesLoading: '正在加载角色…',
    rolesLoadFailed: '角色列表加载失败。',
    rolesUnavailable: '当前组合未提供角色目录。',
  },
};

const ROLE_OPTIONS: readonly RoleVisibilityOption[] = [
  { code: 'org_admin', label: 'Organization admin', labels: { 'en-US': 'Organization admin', 'zh-CN': '组织管理员' } },
  { code: 'course_learner', label: 'Course learner', labels: { 'en-US': 'Course learner', 'zh-CN': '课程学员' } },
];

function Harness({ locale, initialMode = 'restricted', initialCodes, onChange }: {
  readonly locale: string;
  readonly initialMode?: RoleVisibilityMode;
  readonly initialCodes: readonly string[];
  readonly onChange?: (mode: RoleVisibilityMode, codes: readonly string[]) => void;
}) {
  const [mode, setMode] = useState<RoleVisibilityMode>(initialMode);
  const [codes, setCodes] = useState<readonly string[]>(initialCodes);
  const labels = createRoleVisibilityLabels(locale, HOST_LABELS[locale] as RoleVisibilityHostLabels);
  return (
    <RoleVisibilityField
      mode={mode}
      codes={codes}
      busy={false}
      labels={labels}
      roleOptionsPort={{ listRoleOptions: vi.fn(async () => ROLE_OPTIONS) }}
      onChange={(nextMode, nextCodes) => { setMode(nextMode); setCodes(nextCodes); onChange?.(nextMode, nextCodes); }}
    />
  );
}

afterEach(cleanup);

describe('shared RoleVisibilityField', () => {
  it('removes a role through its tag × in the rendered locale', async () => {
    const onChange = vi.fn<(mode: RoleVisibilityMode, codes: readonly string[]) => void>();
    render(<Harness locale="zh-CN" initialCodes={['org_admin', 'course_learner']} onChange={onChange} />);

    expect(await screen.findByText(/组织管理员 \(org_admin\)/u)).toBeTruthy();
    expect(screen.getByText(/课程学员 \(course_learner\)/u)).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /移除组织管理员 \(org_admin\)/u }));

    expect(onChange).toHaveBeenLastCalledWith('restricted', ['course_learner']);
    expect(screen.queryByText(/组织管理员/u)).toBeNull();
  });

  it('edits the selection in the popup and discards it on Cancel', async () => {
    render(<Harness locale="zh-CN" initialCodes={['org_admin']} />);

    // No inline directory: neither search nor checkboxes before opening.
    expect(await screen.findByText(/组织管理员 \(org_admin\)/u)).toBeTruthy();
    expect(screen.queryByLabelText('搜索角色名称或编码')).toBeNull();
    expect(screen.queryByLabelText(/课程学员/u)).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: '选择角色' }));
    const picker = await screen.findByRole('dialog', { name: '选择角色' });
    const search = within(picker).getByLabelText('搜索角色名称或编码');
    // Cross-locale search: the English name finds the zh-CN-labeled role.
    fireEvent.change(search, { target: { value: 'Course learner' } });
    fireEvent.click(within(picker).getByLabelText(/课程学员 \(course_learner\)/u));
    expect(within(picker).getByText('已选 2 个')).toBeTruthy();
    fireEvent.click(within(picker).getByRole('button', { name: '取消' }));
    expect(screen.queryByRole('dialog', { name: '选择角色' })).toBeNull();
    expect(screen.queryByText(/课程学员/u)).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: '选择角色' }));
    const reopened = await screen.findByRole('dialog', { name: '选择角色' });
    fireEvent.click(within(reopened).getByLabelText(/课程学员 \(course_learner\)/u));
    fireEvent.click(within(reopened).getByRole('button', { name: '确定' }));
    expect(await screen.findByText(/课程学员 \(course_learner\)/u)).toBeTruthy();
  });

  it('hides the picker in all-roles mode and shows the empty state when restricted', async () => {
    render(<Harness locale="en-US" initialMode="all" initialCodes={[]} />);

    expect(screen.getByText('Everyone can see it.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Select roles' })).toBeNull();

    fireEvent.click(screen.getByLabelText(/Specific roles only/u));
    expect(await screen.findByText('No roles selected yet.')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Select roles' })).toBeTruthy();
  });
});
