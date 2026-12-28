// @vitest-environment jsdom
import { useState } from 'react';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ConsoleMenuVisibilityController, ConsoleMenuVisibilityPolicy, ConsolePageId } from '@sdkwork/enterprise-admin-pc-core';
import { AdminWorkspacePage } from '../src/pages/AdminWorkspacePage.tsx';
import { useWorkspacePreferences, type WorkspacePreferenceController } from '../src/hooks/useWorkspacePreferences.ts';
import { personalizationEnUs } from '../src/i18n/en-US/enterprise/personalization/page.ts';
import { EnterpriseAdminPersonalizationError, defaultWorkspacePreferences, type EnterpriseAdminPersonalizationService, type WorkspacePreferences } from '../src/services/enterpriseAdminPersonalizationService.ts';

const messages = personalizationEnUs;
const pages = [
  { id: 'roles', label: 'Roles' },
  { id: 'agents', label: 'Agents' },
  { id: 'seats', label: 'Seats' },
] as const;

function service(initial: WorkspacePreferences = defaultWorkspacePreferences) {
  let stored = initial;
  const save = vi.fn<EnterpriseAdminPersonalizationService['save']>(async (value) => {
    stored = value;
    return stored;
  });
  return { service: { retrieve: vi.fn(async () => stored), save }, save };
}

function Harness({ value, permissionScopes, locale, onNavigate }: {
  readonly value: EnterpriseAdminPersonalizationService | null;
  readonly permissionScopes: readonly string[];
  readonly locale: 'en-US' | 'zh-CN';
  readonly onNavigate: (pageId: ConsolePageId) => void;
}) {
  const controller = useWorkspacePreferences(value, '1', permissionScopes.includes('iam:self') || permissionScopes.includes('*'));
  const localizedPages = locale === 'zh-CN'
    ? pages.map((page) => ({ ...page, label: page.id === 'roles' ? '角色管理' : page.id === 'agents' ? '企业智能体' : '席位管理' }))
    : pages;
  return <AdminWorkspacePage controller={controller} authorization={{ revision: '1', permissionScopes }} availablePages={localizedPages} locale={locale} onNavigate={onNavigate} />;
}

function renderPage(value: EnterpriseAdminPersonalizationService | null = service().service, permissionScopes: readonly string[] = ['*'], locale: 'en-US' | 'zh-CN' = 'en-US') {
  const onNavigate = vi.fn();
  render(<Harness value={value} permissionScopes={permissionScopes} locale={locale} onNavigate={onNavigate} />);
  return { onNavigate };
}

afterEach(cleanup);

describe('AdminWorkspacePage', () => {
  it('renders loading, empty and success states from the injected service', async () => {
    let resolveRetrieve: (value: WorkspacePreferences) => void = () => undefined;
    const pending: EnterpriseAdminPersonalizationService = {
      retrieve: vi.fn(() => new Promise<WorkspacePreferences>((resolve) => { resolveRetrieve = resolve; })),
      save: vi.fn<EnterpriseAdminPersonalizationService['save']>(async (value) => value),
    };
    renderPage(pending);
    expect(screen.getByText(messages.loading)).toBeTruthy();
    await waitFor(() => expect(pending.retrieve).toHaveBeenCalledTimes(1));
    resolveRetrieve({ favoritePages: ['roles'], recentPages: [{ pageId: 'agents', visitedAt: '2026-11-30T00:00:00Z' }], density: 'compact' });
    expect(await screen.findByRole('button', { name: messages.open.replace('{page}', 'Roles') })).toBeTruthy();
    expect(screen.queryByText(messages.favoritesEmpty)).toBeNull();
    expect(screen.getByLabelText(messages.densityTitle)).toHaveProperty('value', 'compact');
  });

  it('renders empty preferences and explicit retry after an unavailable service', async () => {
    renderPage(service().service);
    expect(await screen.findByText(messages.favoritesEmpty)).toBeTruthy();
    expect(screen.getAllByText(messages.recentEmpty).length).toBeGreaterThan(0);
    cleanup();
    const retrieve = vi.fn<EnterpriseAdminPersonalizationService['retrieve']>()
      .mockRejectedValueOnce(new EnterpriseAdminPersonalizationError('SERVER'))
      .mockResolvedValueOnce(defaultWorkspacePreferences);
    renderPage({ retrieve, save: vi.fn<EnterpriseAdminPersonalizationService['save']>(async (value) => value) });
    expect((await screen.findByRole('alert')).textContent).toContain(messages.unavailable);
    fireEvent.click(screen.getByRole('button', { name: messages.retry }));
    expect(await screen.findByText(messages.favoritesEmpty)).toBeTruthy();
    expect(retrieve).toHaveBeenCalledTimes(2);
  });

  it('renders permission denied without loading data', () => {
    const retrieve = vi.fn(async () => defaultWorkspacePreferences);
    renderPage({ retrieve, save: vi.fn<EnterpriseAdminPersonalizationService['save']>(async (value) => value) }, ['iam.roles.read']);
    expect(screen.getByRole('alert').textContent).toContain(messages.permissionDenied);
    expect(retrieve).not.toHaveBeenCalled();
  });

  it('swaps visible favorites without changing hidden favorite slots', async () => {
    const { service: ready, save } = service({ favoritePages: ['roles', 'seats', 'agents'], recentPages: [], density: 'comfortable' });
    renderPage(ready, ['*']);
    await screen.findByRole('button', { name: messages.open.replace('{page}', 'Roles') });
    fireEvent.click(screen.getByRole('button', { name: messages.moveDown.replace('{page}', 'Roles') }));
    await waitFor(() => expect(save).toHaveBeenCalledTimes(1));
    expect(save.mock.calls[0]?.[0].favoritePages).toEqual(['seats', 'roles', 'agents']);
  });

  it('adds, reorders, opens and removes favorites through the service', async () => {
    const { service: ready, save } = service();
    const { onNavigate } = renderPage(ready);
    await screen.findByText(messages.favoritesEmpty);
    fireEvent.click(screen.getByRole('button', { name: messages.add.replace('{page}', 'Roles') }));
    await screen.findByRole('button', { name: messages.open.replace('{page}', 'Roles') });
    await waitFor(() => expect((screen.getByRole('button', { name: messages.add.replace('{page}', 'Seats') }) as HTMLButtonElement).disabled).toBe(false));
    fireEvent.click(screen.getByRole('button', { name: messages.add.replace('{page}', 'Seats') }));
    await screen.findByRole('button', { name: messages.open.replace('{page}', 'Seats') });
    await waitFor(() => expect((screen.getByRole('button', { name: messages.moveDown.replace('{page}', 'Roles') }) as HTMLButtonElement).disabled).toBe(false));
    fireEvent.click(screen.getByRole('button', { name: messages.moveDown.replace('{page}', 'Roles') }));
    await waitFor(() => expect(save).toHaveBeenCalledTimes(3));
    fireEvent.click(screen.getByRole('button', { name: messages.open.replace('{page}', 'Roles') }));
    expect(onNavigate).toHaveBeenCalledWith('roles');
    fireEvent.click(screen.getByRole('button', { name: messages.remove.replace('{page}', 'Seats') }));
    await waitFor(() => expect(screen.queryByRole('button', { name: messages.open.replace('{page}', 'Seats') })).toBeNull());
  });

  it('applies density and rolls back failed saves with an error toast', async () => {
    const { service: ready, save } = service();
    renderPage(ready, ['*'], 'en-US');
    await screen.findByText(messages.favoritesEmpty);
    fireEvent.change(screen.getByLabelText(messages.densityTitle), { target: { value: 'compact' } });
    await screen.findByRole('status', { name: messages.saved });
    expect(save).toHaveBeenCalledTimes(1);
    save.mockRejectedValueOnce(new EnterpriseAdminPersonalizationError('SERVER'));
    fireEvent.change(screen.getByLabelText(messages.densityTitle), { target: { value: 'comfortable' } });
    expect((await screen.findByRole('alert')).textContent).toContain(messages.saveFailed);
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.getByLabelText(messages.densityTitle)).toHaveProperty('value', 'compact');
  });

  it('hides unauthorized favorites and candidates without deleting hidden server data', async () => {
    const { service: ready, save } = service({ favoritePages: ['roles', 'seats'], recentPages: [{ pageId: 'agents', visitedAt: '2026-11-30T00:00:00Z' }], density: 'comfortable' });
    renderPage(ready, ['iam:self', 'iam.roles.read']);
    expect(await screen.findByRole('button', { name: messages.open.replace('{page}', 'Roles') })).toBeTruthy();
    expect(screen.queryByRole('button', { name: messages.open.replace('{page}', 'Seats') })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: messages.remove.replace('{page}', 'Roles') }));
    await waitFor(() => expect(save).toHaveBeenCalled());
    expect(save.mock.calls[0]?.[0].favoritePages).toEqual(['seats']);
  });

  it('edits menu visibility at default, group, and page level through the injected controller', async () => {
    const saved: ConsoleMenuVisibilityPolicy[] = [];
    const policyController = (policy: ConsoleMenuVisibilityPolicy, setPolicy: (policy: ConsoleMenuVisibilityPolicy) => void): ConsoleMenuVisibilityController => ({
      status: 'ready',
      errorCode: null,
      policy,
      saving: false,
      retry: vi.fn(),
      update: vi.fn(async (next) => {
        saved.push(next);
        setPolicy(next);
        return true;
      }),
    });
    function MenuHarness() {
      const [policy, setPolicyState] = useState<ConsoleMenuVisibilityPolicy>({ defaultVisibility: 'locked' });
      const controller: WorkspacePreferenceController = {
        status: 'ready',
        errorCode: null,
        preferences: defaultWorkspacePreferences,
        saving: false,
        retry: vi.fn(),
        update: vi.fn(async () => true),
        recordVisit: vi.fn(),
      };
      return (
        <AdminWorkspacePage
          controller={controller}
          authorization={{ revision: '1', permissionScopes: ['*'] }}
          availablePages={pages}
          navigationPages={[
            { id: 'roles', label: 'Roles', groupId: 'roles', groupLabel: 'Role management' },
            { id: 'agents', label: 'Agents', groupId: 'agents', groupLabel: 'Agents' },
          ]}
          menuVisibility={policyController(policy, setPolicyState)}
          locale="en-US"
          onNavigate={vi.fn()}
        />
      );
    }
    render(<MenuHarness />);

    expect(await screen.findByRole('heading', { name: messages.menuTitle })).toBeTruthy();
    fireEvent.change(screen.getByLabelText(messages.menuPageVisibility.replace('{page}', 'Roles')), { target: { value: 'hidden' } });
    await waitFor(() => expect(saved[0]?.pages?.roles).toBe('hidden'));

    fireEvent.change(screen.getByLabelText(messages.menuGroupVisibility.replace('{group}', 'Agents')), { target: { value: 'hidden' } });
    await waitFor(() => expect(saved[1]?.groups?.agents).toBe('hidden'));
    expect(saved[1]?.pages?.roles).toBe('hidden');

    fireEvent.change(screen.getByLabelText(messages.menuDefault), { target: { value: 'hidden' } });
    await waitFor(() => expect(saved[2]?.defaultVisibility).toBe('hidden'));
    expect(saved[2]?.pages?.roles).toBe('hidden');
    expect(saved[2]?.groups?.agents).toBe('hidden');
  });

  it('renders Chinese copy without changing preference behavior', async () => {
    renderPage(service().service, ['*'], 'zh-CN');
    expect(await screen.findByRole('heading', { name: '我的工作台' })).toBeTruthy();
    expect(screen.getByRole('button', { name: '收藏角色管理' })).toBeTruthy();
  });
});
