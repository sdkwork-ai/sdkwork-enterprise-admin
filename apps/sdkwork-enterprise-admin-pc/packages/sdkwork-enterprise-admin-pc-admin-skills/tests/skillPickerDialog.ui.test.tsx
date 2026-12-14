// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SkillPickerDialog, type SkillPickerItem } from '../src/components/SkillPickerDialog.tsx';
import { messagesFor } from '../src/i18n/manifest.ts';

const labels = messagesFor('en-US');

const items: readonly SkillPickerItem[] = [
  { key: 'alpha', name: 'Alpha skill', description: 'alpha-package' },
  { key: 'beta', name: 'Beta skill', description: 'beta-package' },
  { key: 'gamma', name: 'Gamma skill', description: 'gamma-package', disabled: true, disabledLabel: 'Featured' },
];

function renderPicker(options: {
  readonly multiple?: boolean;
  readonly maxSelected?: number;
  readonly onSubmit?: (keys: readonly string[]) => void;
  readonly loadError?: string;
  readonly onRetry?: () => void;
} = {}) {
  const onSubmit = options.onSubmit ?? vi.fn();
  render(
    <SkillPickerDialog
      title="Pick skills"
      items={options.loadError !== undefined ? null : items}
      labels={labels}
      {...(options.multiple === false ? { multiple: false } : {})}
      {...(options.maxSelected === undefined ? {} : { maxSelected: options.maxSelected })}
      {...(options.loadError === undefined ? {} : { loadError: options.loadError })}
      {...(options.onRetry === undefined ? {} : { onRetry: options.onRetry })}
      onClose={() => {}}
      onSubmit={onSubmit}
    />,
  );
  return onSubmit;
}

afterEach(cleanup);

describe('SkillPickerDialog', () => {
  it('defaults to multi-select checkboxes and submits keys in click order', () => {
    const onSubmit = renderPicker();
    expect(screen.getAllByRole('checkbox')).toHaveLength(3);
    expect(screen.queryAllByRole('radio')).toHaveLength(0);
    const [alpha, beta] = screen.getAllByRole('checkbox') as HTMLInputElement[];
    fireEvent.click(beta as HTMLInputElement);
    fireEvent.click(alpha as HTMLInputElement);
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(onSubmit).toHaveBeenCalledWith(['beta', 'alpha']);
  });

  it('renders a centered modal whose header carries only the title', () => {
    renderPicker();
    const dialog = screen.getByRole('dialog', { name: 'Pick skills' });
    expect(dialog.classList.contains('ea-modal')).toBe(true);
    expect(dialog.classList.contains('ea-skill-picker-dialog')).toBe(true);
    const header = dialog.querySelector('.ea-modal-header');
    expect(header?.querySelector('h2')?.textContent).toBe('Pick skills');
    expect(header?.querySelectorAll('p').length).toBe(0);
    expect(dialog.parentElement?.classList.contains('ea-skill-picker-overlay')).toBe(true);
  });

  it('replaces the selection in single-select mode', () => {
    const onSubmit = renderPicker({ multiple: false });
    const [alpha, beta] = screen.getAllByRole('radio') as HTMLInputElement[];
    fireEvent.click(alpha as HTMLInputElement);
    fireEvent.click(beta as HTMLInputElement);
    expect(alpha?.checked).toBe(false);
    expect(beta?.checked).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(onSubmit).toHaveBeenCalledWith(['beta']);
  });

  it('enforces the selection cap and keeps disabled rows unavailable', () => {
    renderPicker({ maxSelected: 1 });
    const [alpha, beta, gamma] = screen.getAllByRole('checkbox') as HTMLInputElement[];
    expect(gamma?.disabled).toBe(true);
    fireEvent.click(alpha as HTMLInputElement);
    expect(beta?.disabled).toBe(true);
    expect(screen.getByText('Featured')).toBeTruthy();
  });

  it('filters rows by keyword and requires a selection before save', () => {
    renderPicker();
    fireEvent.change(screen.getByLabelText('Search skill names…'), { target: { value: 'beta' } });
    expect(screen.queryByText('Alpha skill')).toBeNull();
    expect(screen.getByText('Beta skill')).toBeTruthy();

    const save = screen.getByRole('button', { name: 'Save' }) as HTMLButtonElement;
    expect(save.disabled).toBe(true);

    // Submitting the form directly (e.g. Enter in the search field) must not
    // dispatch an empty selection; it explains the requirement instead.
    fireEvent.submit(screen.getByRole('dialog').querySelector('form') as HTMLFormElement);
    expect(screen.getByRole('alert').textContent).toContain('Select a skill package');
  });

  it('shows the load failure with a retry action', () => {
    const onRetry = vi.fn();
    renderPicker({ loadError: 'boom', onRetry });
    expect(screen.getByText(/Skill options failed to load/u)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });
});
