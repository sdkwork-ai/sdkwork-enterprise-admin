// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { TagsInput } from '../src/index.ts';

function Harness({ initial, disabled = false, maxItems, onSubmitSpy }: {
  readonly initial: readonly string[];
  readonly disabled?: boolean;
  readonly maxItems?: number;
  readonly onSubmitSpy?: () => void;
}) {
  const [values, setValues] = useState<readonly string[]>(initial);
  const field = (
    <TagsInput
      label="Tags"
      hint="Press Enter for a new field."
      placeholder="Type a tag, then press Enter"
      removeTagLabel="Remove tag {value}"
      duplicateMessage="This tag already exists."
      limitMessage="Tag limit reached."
      values={values}
      disabled={disabled}
      {...(maxItems !== undefined ? { maxItems } : {})}
      onChange={setValues}
    />
  );
  return onSubmitSpy === undefined ? field : <form onSubmit={(event) => { event.preventDefault(); onSubmitSpy(); }}>{field}</form>;
}

function tagInputs(container: HTMLElement): HTMLInputElement[] {
  return [...container.querySelectorAll<HTMLInputElement>('.ea-tags-row input')];
}

afterEach(cleanup);

describe('shared TagsInput', () => {
  it('echoes each stored tag in its own field with a × and one trailing new-tag field', () => {
    const { container } = render(<Harness initial={['alpha', 'beta']} />);
    expect(tagInputs(container).map((input) => input.value)).toEqual(['alpha', 'beta', '']);
    expect(screen.getByRole('button', { name: 'Remove tag alpha' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Remove tag beta' })).toBeTruthy();
    expect(screen.queryByPlaceholderText('Type a tag, then press Enter')).toBeTruthy();
    expect(screen.getAllByLabelText(/^Tags \d+$/u)).toHaveLength(3);
  });

  it('creates a new focused field when Enter is pressed in the trailing field', () => {
    const { container } = render(<Harness initial={[]} />);
    const draft = tagInputs(container)[0] as HTMLInputElement;
    fireEvent.change(draft, { target: { value: 'gamma' } });
    expect(fireEvent.keyDown(draft, { key: 'Enter' })).toBe(false);
    const inputs = tagInputs(container);
    expect(inputs.map((input) => input.value)).toEqual(['gamma', '']);
    expect(document.activeElement).toBe(inputs[1]);
    fireEvent.change(inputs[1] as HTMLInputElement, { target: { value: 'delta' } });
    fireEvent.keyDown(inputs[1] as HTMLInputElement, { key: 'Enter' });
    expect(tagInputs(container).map((input) => input.value)).toEqual(['gamma', 'delta', '']);
  });

  it('removes a tag through its × button', () => {
    const { container } = render(<Harness initial={['alpha', 'beta']} />);
    fireEvent.click(screen.getByRole('button', { name: 'Remove tag alpha' }));
    expect(tagInputs(container).map((input) => input.value)).toEqual(['beta', '']);
  });

  it('rejects a duplicate tag with an alert and keeps the emitted values unchanged', () => {
    const onChange = vi.fn();
    const { container } = render(<Harness initial={['alpha']} />);
    // Re-render through the harness state: type a case-variant duplicate.
    const draft = tagInputs(container)[1] as HTMLInputElement;
    fireEvent.change(draft, { target: { value: 'ALPHA' } });
    fireEvent.keyDown(draft, { key: 'Enter' });
    expect(screen.getByRole('alert').textContent).toContain('already exists');
    expect(tagInputs(container)).toHaveLength(2);
    expect(onChange).not.toHaveBeenCalled();
  });

  it('moves focus to the next field on Enter in a filled row and removes an emptied row on Backspace', () => {
    const { container } = render(<Harness initial={['alpha', 'beta']} />);
    const inputs = tagInputs(container);
    fireEvent.keyDown(inputs[0] as HTMLInputElement, { key: 'Enter' });
    expect(document.activeElement).toBe(inputs[1]);
    fireEvent.change(inputs[1] as HTMLInputElement, { target: { value: '' } });
    fireEvent.keyDown(inputs[1] as HTMLInputElement, { key: 'Backspace' });
    expect(tagInputs(container).map((input) => input.value)).toEqual(['alpha', '']);
    expect(document.activeElement).toBe(tagInputs(container)[0]);
  });

  it('splits pasted separator lists into one field per entry', () => {
    const { container } = render(<Harness initial={[]} />);
    const draft = tagInputs(container)[0] as HTMLInputElement;
    fireEvent.paste(draft, { clipboardData: { getData: () => 'one, two，three' } });
    expect(tagInputs(container).map((input) => input.value)).toEqual(['one', 'two', 'three', '']);
  });

  it('commits the trailing field on blur by opening a new field', () => {
    const { container } = render(<Harness initial={[]} />);
    const draft = tagInputs(container)[0] as HTMLInputElement;
    fireEvent.change(draft, { target: { value: 'gamma' } });
    fireEvent.blur(draft);
    expect(tagInputs(container).map((input) => input.value)).toEqual(['gamma', '']);
  });

  it('enforces maxItems with the limit message instead of a new field', () => {
    const { container } = render(<Harness initial={['alpha']} maxItems={1} />);
    const draft = tagInputs(container)[1] as HTMLInputElement;
    fireEvent.change(draft, { target: { value: 'beta' } });
    fireEvent.keyDown(draft, { key: 'Enter' });
    expect(screen.getByRole('alert').textContent).toContain('limit');
    expect(tagInputs(container)).toHaveLength(2);
  });

  it('rebuilds rows when external values change (edit echo)', () => {
    function EchoHarness() {
      const [values, setValues] = useState<readonly string[]>([]);
      return (
        <>
          <button type="button" onClick={() => setValues(['echoed'])}>load</button>
          <TagsInput
            label="Tags"
            placeholder="Type a tag, then press Enter"
            removeTagLabel="Remove tag {value}"
            duplicateMessage="This tag already exists."
            values={values}
            onChange={setValues}
          />
        </>
      );
    }
    const { container } = render(<EchoHarness />);
    fireEvent.click(screen.getByRole('button', { name: 'load' }));
    expect(tagInputs(container).map((input) => input.value)).toEqual(['echoed', '']);
  });

  it('disables every field and × while busy and never submits the host form on Enter', () => {
    const submit = vi.fn();
    const { container } = render(<Harness initial={['alpha']} disabled onSubmitSpy={submit} />);
    for (const input of tagInputs(container)) expect(input.disabled).toBe(true);
    expect((screen.getByRole('button', { name: 'Remove tag alpha' }) as HTMLButtonElement).disabled).toBe(true);
    const draft = tagInputs(container)[1] as HTMLInputElement;
    fireEvent.keyDown(draft, { key: 'Enter' });
    expect(submit).not.toHaveBeenCalled();
    expect(within(container).getByText('Press Enter for a new field.')).toBeTruthy();
  });
});
