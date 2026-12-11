// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import type { EnterpriseAdminAccount } from '@sdkwork/enterprise-admin-pc-shell';
import EnterpriseAdminConsole from '../src/EnterpriseAdminConsole';
import type { EnterpriseAdminAuthComposition } from '../src/composition/enterpriseAdminAuth';

/**
 * Regression: EnterpriseAdminConsole previously read useConsoleLocale from the
 * barrel entry while the app entry provided locale through the `/providers`
 * subpath. Under dev pre-bundling those graphs can split into two context
 * instances and the console crashed with
 * "useConsoleLocale must be used within ConsoleLocaleProvider".
 * The console now imports hook + provider from the same `/providers` entry
 * and carries its own locale boundary, so it must render with no ambient
 * provider at all.
 */
describe('EnterpriseAdminConsole locale boundary', () => {
  afterEach(cleanup);

  it('renders without an ambient ConsoleLocaleProvider', async () => {
    const account: EnterpriseAdminAccount = {
      authorization: { revision: 'test', permissionScopes: [] },
      error: false,
      isSigningOut: false,
      organization: null,
      retry: () => undefined,
      signOut: async () => undefined,
      status: 'ready',
      user: null,
    };
    const auth: EnterpriseAdminAuthComposition = {
      messagingClient: null,
      runtime: {
        profile: 'standalone',
        environment: 'development',
        apiBaseUrl: null,
        components: [],
      },
      authRuntime: null,
      authController: null,
    };

    render(<EnterpriseAdminConsole account={account} auth={auth} />);

    // authRuntime is null, so the console fails closed to the localized
    // unavailable status instead of throwing the locale-context error.
    expect(await screen.findByText(/not connected|unavailable|not configured/i)).toBeTruthy();
  });
});
