// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Transfer, type TransferItem, type TransferLabels } from '../src/index.ts';

const ITEMS: readonly TransferItem[] = [
  { id: 'alpha', title: 'Alpha', description: 'alpha-code', leading: 'A' },
  { id: 'beta', title: 'Beta', description: 'beta-code', leading: 'B' },
  { id: 'gamma', title: 'Gamma', description: 'gamma-code', leading: 'G' },
];

const LABELS: TransferLabels = {
  sourceTitle: 'Available',
  targetTitle: 'Assigned',
  sourceSearchPlaceholder: 'Search available',
  targetSearchPlaceholder: 'Search assigned',
  clearSearch: 'Clear search',
  sourceEmpty: 'Nothing available',
  targetEmpty: 'Nothing assigned',
  sourceNoMatches: 'No available matches',
  targetNoMatches: 'No assigned matches',
  selectAll: 'Select all',
  clearSelection: 'Clear selection',
  moveSelectedToTarget: 'Grant selected',
  moveAllToTarget: 'Grant all',
  moveSelectedToSource: 'Revoke selected',
  moveAllToSource: 'Revoke all',
  sourceSummary: '{selected} of {total} selected',
  targetSummary: '{selected} of {total} selected',
};

function Harness({ initial, items = ITEMS, disabled = false, onChangeSpy }: {
  readonly initial: readonly string[];
  readonly items?: readonly TransferItem[];
  readonly disabled?: boolean;
  readonly onChangeSpy?: (value: readonly string[]) => void;
}) {
  const [value, setValue] = useState<readonly string[]>(initial);
  return (
    <Transfer
      items={items}
      value={value}
      labels={LABELS}
      ariaLabel="Item transfer"
      disabled={disabled}
      onChange={(next) => {
        onChangeSpy?.(next);
        setValue(next);
      }}
    />
  );
}

afterEach(cleanup);

describe('shared Transfer', () => {
  it('splits available and assigned items and grants the selected source rows', () => {
    const onChangeSpy = vi.fn();
    render(<Harness initial={['beta']} onChangeSpy={onChangeSpy} />);
    const available = screen.getByRole('region', { name: 'Available' });
    const assigned = screen.getByRole('region', { name: 'Assigned' });

    expect(within(available).getByText('Alpha')).toBeTruthy();
    expect(within(available).queryByText('Beta')).toBeNull();
    expect(within(assigned).getByText('Beta')).toBeTruthy();

    fireEvent.click(within(available).getByRole('checkbox', { name: /Alpha/ }));
    expect(within(available).getByText('1 of 2 selected')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Grant selected' }));

    expect(onChangeSpy).toHaveBeenCalledWith(['beta', 'alpha']);
    expect(within(assigned).getByText('Alpha')).toBeTruthy();
    expect(within(available).queryByText('Alpha')).toBeNull();
    expect(within(available).getByText('0 of 1 selected')).toBeTruthy();
  });

  it('supports select-all, grant-all, and revoke-all', () => {
    const onChangeSpy = vi.fn();
    render(<Harness initial={[]} onChangeSpy={onChangeSpy} />);
    const available = screen.getByRole('region', { name: 'Available' });
    const assigned = screen.getByRole('region', { name: 'Assigned' });

    fireEvent.click(within(available).getByRole('checkbox', { name: 'Select all: Available' }));
    expect(within(available).getByText('3 of 3 selected')).toBeTruthy();
    expect(within(available).getByRole('checkbox', { name: 'Clear selection: Available' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Revoke selected' }));
    expect(onChangeSpy).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Grant all' }));
    expect(onChangeSpy).toHaveBeenLastCalledWith(['alpha', 'beta', 'gamma']);
    expect(within(assigned).getAllByRole('checkbox')).toHaveLength(4);

    fireEvent.click(within(assigned).getByRole('checkbox', { name: 'Select all: Assigned' }));
    fireEvent.click(screen.getByRole('button', { name: 'Revoke selected' }));
    expect(onChangeSpy).toHaveBeenLastCalledWith([]);
    expect(within(assigned).getByText('Nothing assigned')).toBeTruthy();
  });

  it('filters each panel, clears hidden selection on query changes, and restores with clear or Escape', () => {
    render(<Harness initial={['beta']} />);
    const available = screen.getByRole('region', { name: 'Available' });
    const search = within(available).getByPlaceholderText('Search available');

    fireEvent.change(search, { target: { value: 'alp' } });
    expect(within(available).getByText('Alpha')).toBeTruthy();
    expect(within(available).queryByText('Gamma')).toBeNull();
    fireEvent.click(within(available).getByRole('checkbox', { name: /Alpha/ }));
    expect(within(available).getByText('1 of 1 selected')).toBeTruthy();

    fireEvent.change(search, { target: { value: 'gam' } });
    expect(within(available).getByText('0 of 1 selected')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Grant selected' })).toHaveProperty('disabled', true);

    fireEvent.change(search, { target: { value: 'missing' } });
    expect(within(available).getByText('No available matches')).toBeTruthy();
    fireEvent.click(within(available).getByRole('button', { name: 'Clear search: Available' }));
    expect(within(available).getByText('Gamma')).toBeTruthy();

    fireEvent.change(search, { target: { value: 'alp' } });
    const windowKeyDown = vi.fn();
    window.addEventListener('keydown', windowKeyDown);
    fireEvent.keyDown(search, { key: 'Escape' });
    window.removeEventListener('keydown', windowKeyDown);
    expect(windowKeyDown).not.toHaveBeenCalled();
    expect((search as HTMLInputElement).value).toBe('');
    expect(within(available).getByText('Gamma')).toBeTruthy();
  });

  it('shows independent empty states for each panel', () => {
    render(<Harness initial={[]} items={[]} />);
    expect(screen.getByText('Nothing available')).toBeTruthy();
    expect(screen.getByText('Nothing assigned')).toBeTruthy();
  });

  it('disables every control while busy', () => {
    render(<Harness initial={['beta']} disabled />);
    for (const checkbox of screen.getAllByRole('checkbox')) expect(checkbox).toHaveProperty('disabled', true);
    for (const button of screen.getAllByRole('button')) expect(button).toHaveProperty('disabled', true);
    for (const input of screen.getAllByRole('searchbox')) expect(input).toHaveProperty('disabled', true);
  });

  it('keeps values that are not present in the current item list', () => {
    const onChangeSpy = vi.fn();
    render(<Harness initial={['ghost', 'beta']} onChangeSpy={onChangeSpy} />);

    fireEvent.click(screen.getByRole('button', { name: 'Revoke all' }));
    expect(onChangeSpy).toHaveBeenLastCalledWith(['ghost']);
    fireEvent.click(screen.getByRole('button', { name: 'Grant all' }));
    expect(onChangeSpy).toHaveBeenLastCalledWith(['ghost', 'alpha', 'beta', 'gamma']);
  });
});
