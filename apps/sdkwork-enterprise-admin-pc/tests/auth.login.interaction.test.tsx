import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { StrictMode } from 'react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { createSdkworkAuthController } from '@sdkwork/auth-pc-react';
import {
  ConsoleLocaleProvider,
  ConsoleThemeProvider,
} from '@sdkwork/enterprise-admin-pc-shell';
import { EnterpriseAdminAuthRoot } from '../src/auth/EnterpriseAdminAuthRoot';

const verificationPolicy = {
  emailCodeLoginEnabled: false,
  emailRegistrationVerificationRequired: false,
  phoneCodeLoginEnabled: false,
  phoneRegistrationVerificationRequired: false,
};

describe('enterprise admin login interaction', () => {
  it('keeps the real authentication form responsive without repeating configuration requests', async () => {
    const getCurrentSession = vi.fn().mockResolvedValue(null);
    const getVerificationPolicy = vi.fn().mockRejectedValue(new Error('unavailable'));
    const listScanLoginModes = vi.fn().mockRejectedValue(new Error('unavailable'));
    const listOAuthProviders = vi.fn().mockResolvedValue([]);
    const controller = createSdkworkAuthController({
      service: {
        getCurrentSession,
        getVerificationPolicy,
        listScanLoginModes,
        listOAuthProviders,
      },
    });
    const authRuntime = {
      runtime: { hydrateTokenManager: vi.fn().mockResolvedValue(undefined) },
    };

    render(
      <StrictMode>
        <MemoryRouter initialEntries={['/auth/login']}>
          <ConsoleLocaleProvider>
            <ConsoleThemeProvider>
              <EnterpriseAdminAuthRoot
                authRuntime={authRuntime}
                controller={controller}
                getOrganization={vi.fn().mockResolvedValue(null)}
                locale="en-US"
              >
                {() => null}
              </EnterpriseAdminAuthRoot>
            </ConsoleThemeProvider>
          </ConsoleLocaleProvider>
        </MemoryRouter>
      </StrictMode>,
    );

    const username = await screen.findByLabelText(/^account$/i);
    const password = screen.getByLabelText(/^password$/i);
    fireEvent.change(username, { target: { value: 'ada' } });
    fireEvent.change(password, { target: { value: 'correct-horse-battery-staple' } });

    expect((username as HTMLInputElement).value).toBe('ada');
    expect((password as HTMLInputElement).value).toBe('correct-horse-battery-staple');

    fireEvent.click(screen.getByRole('button', { name: /switch to dark mode/i }));

    expect((username as HTMLInputElement).value).toBe('ada');
    expect((password as HTMLInputElement).value).toBe('correct-horse-battery-staple');
    await waitFor(() => {
      expect(getVerificationPolicy.mock.calls.length).toBeGreaterThan(0);
      expect(listScanLoginModes.mock.calls.length).toBeGreaterThan(0);
    });
    expect(getVerificationPolicy.mock.calls.length).toBeLessThanOrEqual(2);
    expect(listScanLoginModes.mock.calls.length).toBeLessThanOrEqual(2);
  });
});
