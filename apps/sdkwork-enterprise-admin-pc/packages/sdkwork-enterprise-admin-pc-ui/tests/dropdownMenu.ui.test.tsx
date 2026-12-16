// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DropdownMenu, type DropdownMenuItem } from '../src/index.ts';

function setup() {
  const onSelect = vi.fn();
  const items: DropdownMenuItem[] = [
    { id: 'edit', label: 'Edit', onSelect },
    { id: 'publish', label: 'Publish settings', onSelect },
    { id: 'delete', label: 'Delete', danger: true, onSelect },
  ];
  render(<DropdownMenu label="Actions" items={items} />);
  return { onSelect };
}

afterEach(cleanup);

describe('shared DropdownMenu', () => {
  it('opens items, selects one, and closes', () => {
    const { onSelect } = setup();
    const trigger = screen.getByRole('button', { name: /Actions/u });
    expect(trigger.getAttribute('aria-expanded')).toBe('false');
    expect(screen.queryByRole('menuitem', { name: 'Edit' })).toBeNull();

    fireEvent.click(trigger);
    expect(trigger.getAttribute('aria-expanded')).toBe('true');
    const editItem = screen.getByRole('menuitem', { name: 'Edit' });
    expect(screen.getByRole('menu', { name: 'Actions' })).toBeTruthy();
    // Opening focuses the first item for keyboard operation.
    expect(document.activeElement).toBe(editItem);

    fireEvent.click(screen.getByRole('menuitem', { name: 'Publish settings' }));
    expect(onSelect).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('menuitem', { name: 'Edit' })).toBeNull();
  });

  it('closes on Escape and returns focus to the trigger', () => {
    setup();
    const trigger = screen.getByRole('button', { name: /Actions/u });
    fireEvent.click(trigger);
    expect(screen.getByRole('menuitem', { name: 'Edit' })).toBeTruthy();

    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('menuitem', { name: 'Edit' })).toBeNull();
    expect(document.activeElement).toBe(trigger);
  });

  it('closes on outside press and moves with arrow keys', () => {
    setup();
    const trigger = screen.getByRole('button', { name: /Actions/u });
    fireEvent.click(trigger);
    const editItem = screen.getByRole('menuitem', { name: 'Edit' });
    const deleteItem = screen.getByRole('menuitem', { name: 'Delete' });

    fireEvent.keyDown(editItem, { key: 'ArrowUp' });
    expect(document.activeElement).toBe(deleteItem);
    fireEvent.keyDown(deleteItem, { key: 'ArrowDown' });
    expect(document.activeElement).toBe(editItem);

    fireEvent.mouseDown(document.body);
    expect(screen.queryByRole('menuitem', { name: 'Edit' })).toBeNull();
  });
});
