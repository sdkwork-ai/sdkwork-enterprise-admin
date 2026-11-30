import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { setConsoleLocale } from '@sdkwork/enterprise-admin-pc-core';
import { ConsoleLocaleProvider } from '../src/components/ConsoleLocaleContext';
import { ConsoleThemeProvider } from '../src/components/ConsoleThemeContext';
import { EnterpriseAdminShell } from '../src/EnterpriseAdminShell';
import type { EnterpriseAdminAccount } from '../src/account';

function renderAccountMenu(account: EnterpriseAdminAccount) {
  setConsoleLocale('en-US');
  return render(
    <ConsoleLocaleProvider>
      <ConsoleThemeProvider>
        <EnterpriseAdminShell
          activePage="overview"
          account={account}
          backendApiConfigured
          density="comfortable"
          onNavigate={vi.fn()}
          sessionAuthenticated
        >
          <p>Console content</p>
        </EnterpriseAdminShell>
      </ConsoleThemeProvider>
    </ConsoleLocaleProvider>,
  );
}

function createAccount(overrides: Partial<EnterpriseAdminAccount> = {}): EnterpriseAdminAccount {
  return {
    error: false,
    isSigningOut: false,
    authorization: { revision: 'test', permissionScopes: ['*'] },
    organization: { id: 'org-1', name: 'Analytical Engines Ltd' },
    retry: vi.fn(),
    signOut: vi.fn().mockResolvedValue(undefined),
    status: 'ready',
    user: {
      avatarUrl: 'https://example.com/avatar.png',
      displayName: 'Ada Lovelace',
      email: 'ada@example.com',
      initials: 'AL',
      username: 'ada',
    },
    ...overrides,
  };
}

describe('enterprise admin account menu', () => {
  it('shows the authenticated user instead of a static administrator', () => {
    const { container } = renderAccountMenu(createAccount());
    const trigger = container.querySelector<HTMLElement>('.ea-user-trigger');
    if (trigger === null) throw new Error('Expected the account menu trigger.');

    expect(within(trigger).getByText('Ada Lovelace')).toBeTruthy();
    expect(screen.getByText('ada@example.com')).toBeTruthy();
    expect(screen.queryByText('Current administrator')).toBeNull();
    expect(screen.getByLabelText('Current organization').textContent).toContain('Analytical Engines Ltd');
    expect(screen.getByLabelText('Current organization').querySelector('svg')).toBeNull();
    expect(trigger.querySelector('img')?.getAttribute('src')).toBe('https://example.com/avatar.png');
  });

  it('falls back to initials when the avatar cannot be loaded', () => {
    const { container } = renderAccountMenu(createAccount());
    const trigger = container.querySelector<HTMLElement>('.ea-user-trigger');
    if (trigger === null) throw new Error('Expected the account menu trigger.');
    const avatar = trigger.querySelector('img');
    if (avatar === null) throw new Error('Expected an avatar image.');
    fireEvent.error(avatar);

    expect(trigger.querySelector('img')).toBeNull();
    expect(within(trigger).getByText('AL')).toBeTruthy();
  });

  it('exposes loading and retry states for the current-user request', () => {
    const account = createAccount({ error: true, status: 'error', user: null });
    renderAccountMenu(account);
    fireEvent.click(screen.getByLabelText('User menu'));

    expect(screen.getByText('Could not load account information. Try again.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(account.retry).toHaveBeenCalledTimes(1);
  });

  it('invokes the injected sign-out action and disables it while busy', () => {
    const account = createAccount();
    const { rerender } = renderAccountMenu(account);
    fireEvent.click(screen.getByLabelText('User menu'));
    fireEvent.click(screen.getByRole('button', { name: 'Sign out' }));
    expect(account.signOut).toHaveBeenCalledTimes(1);

    rerender(
      <ConsoleLocaleProvider>
        <ConsoleThemeProvider>
          <EnterpriseAdminShell
            activePage="overview"
            account={{ ...account, isSigningOut: true }}
            backendApiConfigured
            density="comfortable"
            onNavigate={vi.fn()}
            sessionAuthenticated
          >
            <p>Console content</p>
          </EnterpriseAdminShell>
        </ConsoleThemeProvider>
      </ConsoleLocaleProvider>,
    );
    expect(screen.getByRole('button', { name: 'Signing out' }).hasAttribute('disabled')).toBe(true);
  });
});
