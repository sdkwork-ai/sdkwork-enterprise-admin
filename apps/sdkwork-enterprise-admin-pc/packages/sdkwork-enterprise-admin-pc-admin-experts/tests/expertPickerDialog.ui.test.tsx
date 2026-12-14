// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ExpertPickerDialog, type ExpertPickerItem } from '../src/components/ExpertPickerDialog.tsx';
import { messagesFor } from '../src/i18n/manifest.ts';

const labels = messagesFor('en-US');

const items: readonly ExpertPickerItem[] = [
  { key: 'agent.expert.alpha', name: 'Alpha expert', description: 'alpha-expert' },
  { key: 'agent.expert.beta', name: 'Beta expert', description: 'beta-expert' },
  { key: 'agent.expert.gamma', name: 'Gamma expert', description: 'gamma-expert', disabled: true, disabledLabel: 'Unavailable' },
];

function renderPicker(options: {
  readonly multiple?: boolean;
  readonly maxSelected?: number;
  readonly onSubmit?: (keys: readonly string[]) => void;
  readonly loadError?: string;
  readonly onRetry?: () => void;
  readonly withFields?: boolean;
} = {}) {
  const onSubmit = options.onSubmit ?? vi.fn();
  render(
    <ExpertPickerDialog
      title="Pick experts"
      items={options.loadError !== undefined ? null : items}
      labels={labels}
      {...(options.multiple === false ? { multiple: false } : {})}
      {...(options.maxSelected === undefined ? {} : { maxSelected: options.maxSelected })}
      {...(options.loadError === undefined ? {} : { loadError: options.loadError })}
      {...(options.onRetry === undefined ? {} : { onRetry: options.onRetry })}
      onClose={() => {}}
      onSubmit={onSubmit}
    >
      {options.withFields === true ? (
        <label className="ea-form-field">
          <span>Shelf title</span>
          <input />
        </label>
      ) : null}
    </ExpertPickerDialog>,
  );
  return onSubmit;
}

afterEach(cleanup);

describe('ExpertPickerDialog', () => {
  it('defaults to multi-select checkboxes and submits keys in click order', () => {
    const onSubmit = renderPicker();
    expect(screen.getAllByRole('checkbox')).toHaveLength(3);
    expect(screen.queryAllByRole('radio')).toHaveLength(0);
    const [alpha, beta] = screen.getAllByRole('checkbox') as HTMLInputElement[];
    fireEvent.click(beta as HTMLInputElement);
    fireEvent.click(alpha as HTMLInputElement);
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(onSubmit).toHaveBeenCalledWith(['agent.expert.beta', 'agent.expert.alpha']);
  });

  it('renders a centered modal whose header carries only the title', () => {
    renderPicker({ withFields: true });
    const dialog = screen.getByRole('dialog', { name: 'Pick experts' });
    expect(dialog.classList.contains('ea-modal')).toBe(true);
    expect(dialog.classList.contains('ea-expert-picker-dialog')).toBe(true);
    const header = dialog.querySelector('.ea-modal-header');
    expect(header?.querySelector('h2')?.textContent).toBe('Pick experts');
    expect(header?.querySelectorAll('p').length).toBe(0);
    expect(dialog.parentElement?.classList.contains('ea-expert-picker-overlay')).toBe(true);
    expect(screen.getByLabelText(/Shelf title/u)).toBeTruthy();
  });

  it('replaces the selection in single-select mode', () => {
    const onSubmit = renderPicker({ multiple: false });
    const [alpha, beta] = screen.getAllByRole('radio') as HTMLInputElement[];
    fireEvent.click(alpha as HTMLInputElement);
    fireEvent.click(beta as HTMLInputElement);
    expect(alpha?.checked).toBe(false);
    expect(beta?.checked).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(onSubmit).toHaveBeenCalledWith(['agent.expert.beta']);
  });

  it('enforces the selection cap and keeps disabled rows unavailable', () => {
    renderPicker({ maxSelected: 1 });
    const [alpha, beta, gamma] = screen.getAllByRole('checkbox') as HTMLInputElement[];
    expect(gamma?.disabled).toBe(true);
    fireEvent.click(alpha as HTMLInputElement);
    expect(beta?.disabled).toBe(true);
    expect(screen.getByText('Unavailable')).toBeTruthy();
  });

  it('filters rows by keyword and requires a selection before save', () => {
    renderPicker();
    fireEvent.change(screen.getByLabelText('Search expert names, slugs, or descriptions'), { target: { value: 'beta' } });
    expect(screen.queryByText('Alpha expert')).toBeNull();
    expect(screen.getByText('Beta expert')).toBeTruthy();

    const save = screen.getByRole('button', { name: 'Save' }) as HTMLButtonElement;
    expect(save.disabled).toBe(true);

    // Submitting the form directly (e.g. Enter in a field) must not dispatch
    // an empty selection; it explains the requirement instead.
    fireEvent.submit(screen.getByRole('dialog').querySelector('form') as HTMLFormElement);
    expect(screen.getByRole('alert').textContent).toContain('Select an expert');
  });

  it('shows the load failure with a retry action', () => {
    const onRetry = vi.fn();
    renderPicker({ loadError: 'boom', onRetry });
    expect(screen.getByText(/Expert options failed to load/u)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });
});
