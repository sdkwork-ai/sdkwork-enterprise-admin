import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { showConsoleToast, showErrorToast, showSuccessToast } from '@sdkwork/enterprise-admin-pc-core';

// The suite setup mounts the single ConsoleToastViewport (the same viewport
// EnterpriseAdminApp mounts in production), so these tests exercise the real
// dispatch-to-viewport path used by every page.
describe('console toast viewport', () => {
  it('renders a success toast as a status region and dismisses it on close', async () => {
    act(() => {
      showSuccessToast('Department created', 'Child department ready');
    });
    const toast = await screen.findByRole('status');
    expect(toast.textContent).toContain('Department created');
    expect(toast.textContent).toContain('Child department ready');
    expect(document.querySelector('.ea-page-stack')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    await waitFor(() => expect(screen.queryByRole('status')).toBeNull());
  });

  it('renders an error toast as an alert and keeps sticky toasts until closed', async () => {
    act(() => {
      showErrorToast('Operation failed', 'Permission denied', { durationMs: 0 });
    });
    const toast = await screen.findByRole('alert');
    expect(toast.textContent).toContain('Operation failed');
    expect(toast.textContent).toContain('Permission denied');
    await new Promise((resolve) => setTimeout(resolve, 350));
    expect(screen.getByRole('alert')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    await waitFor(() => expect(screen.queryByRole('alert')).toBeNull());
  });

  it('auto-dismisses transient toasts and supports an action button', async () => {
    const onAction = vi.fn();
    act(() => {
      showConsoleToast('error', 'Load failed', { actionLabel: 'Retry', onAction, durationMs: 50 });
    });
    await screen.findByRole('alert');
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(onAction).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(screen.queryByRole('alert')).toBeNull());

    act(() => {
      showSuccessToast('Saved');
    });
    expect(await screen.findByRole('status')).toBeTruthy();
    await waitFor(() => expect(screen.queryByRole('status')).toBeNull(), { timeout: 6000 });
  });
});
