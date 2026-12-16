import { useEffect, useId, useRef, useState, type ClipboardEvent, type FocusEvent, type KeyboardEvent } from 'react';
import './tagsInput.css';

export interface TagsInputProps {
  readonly label: string;
  readonly hint?: string;
  /** Placeholder shown only in the trailing new-tag field. */
  readonly placeholder?: string;
  /** Accessible label for each row's × button; `{value}` and `{index}` are substituted. */
  readonly removeTagLabel: string;
  readonly duplicateMessage: string;
  readonly limitMessage?: string;
  readonly values: readonly string[];
  readonly disabled?: boolean;
  readonly maxItems?: number;
  readonly onChange: (values: readonly string[]) => void;
}

interface TagRow {
  readonly id: number;
  readonly text: string;
}

const TAG_SEPARATORS = /[,，;\n]+/u;

function equalTagValues(left: readonly string[], right: readonly string[]): boolean {
  return left.length === right.length && left.every((entry, index) => entry === right[index]);
}

/** Trims rows, drops empties, de-duplicates case-insensitively (first wins), and caps at maxItems. */
function normalizeTagRows(rows: readonly TagRow[], maxItems: number | undefined): readonly string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const row of rows) {
    const trimmed = row.text.trim();
    if (trimmed.length === 0) continue;
    const key = trimmed.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(trimmed);
    if (maxItems !== undefined && result.length >= maxItems) break;
  }
  return result;
}

function splitTagPaste(text: string): readonly string[] {
  return text.split(TAG_SEPARATORS).map((entry) => entry.trim()).filter((entry) => entry.length > 0);
}

/**
 * One input field per tag: every value renders in its own row with a ×
 * button, and a trailing empty field is always present for the next tag.
 * Pressing Enter in the trailing field commits it and creates a new
 * empty field (focus moves there); pressing Enter in a filled row moves
 * focus to the following field. Clicking a tag's × removes that tag;
 * Backspace in an empty field removes it and focuses the previous one.
 * Pasted text containing separators splits into one field per entry.
 * Values are emitted trimmed, de-duplicated (case-insensitive), and
 * capped at `maxItems`; a duplicate or over-limit Enter surfaces the
 * matching localized message instead of a new field. External value
 * changes (edit echoes, resets) rebuild the rows.
 */
export function TagsInput({ label, hint, placeholder, removeTagLabel, duplicateMessage, limitMessage, values, disabled = false, maxItems, onChange }: TagsInputProps) {
  const labelId = useId();
  const hintId = useId();
  const errorId = useId();
  const nextRowId = useRef(0);
  const createRow = (text: string): TagRow => {
    nextRowId.current += 1;
    return { id: nextRowId.current, text };
  };
  const [rows, setRows] = useState<TagRow[]>(() => [...values.map((value) => createRow(value)), createRow('')]);
  const [error, setError] = useState<{ readonly index: number; readonly kind: 'duplicate' | 'limit' } | null>(null);
  const inputRefs = useRef<Array<HTMLInputElement | null>>([]);
  const pendingFocusRef = useRef<number | null>(null);
  const [previousValues, setPreviousValues] = useState<readonly string[]>(values);

  // External echoes (an edit dialog opening, a reset) rebuild the rows
  // unless the change is this component's own emission coming back down.
  if (!equalTagValues(previousValues, values)) {
    setPreviousValues(values);
    if (!equalTagValues(normalizeTagRows(rows, maxItems), values)) {
      setRows([...values.map((value) => createRow(value)), createRow('')]);
      setError(null);
    }
  }

  const emitted = normalizeTagRows(rows, maxItems);
  useEffect(() => {
    if (!equalTagValues(emitted, values)) onChange(emitted);
  }, [emitted, values, onChange]);

  useEffect(() => {
    if (pendingFocusRef.current === null) return;
    const target = inputRefs.current[pendingFocusRef.current] ?? inputRefs.current[inputRefs.current.length - 1];
    pendingFocusRef.current = null;
    if (target !== undefined && target !== null) {
      target.focus();
      target.setSelectionRange?.(target.value.length, target.value.length);
    }
  });

  const errorMessage = error === null ? '' : error.kind === 'duplicate' ? duplicateMessage : limitMessage ?? duplicateMessage;
  const describedBy = [hint !== undefined && hint.length > 0 ? hintId : null, errorMessage.length > 0 ? errorId : null]
    .filter((entry) => entry !== null)
    .join(' ') || undefined;

  const updateRowText = (index: number, text: string): void => {
    setError((current) => (current !== null && current.index === index ? null : current));
    setRows((current) => current.map((row, rowIndex) => (rowIndex === index ? { ...row, text } : row)));
  };

  const duplicateIndexOf = (index: number): number => {
    const candidate = rows[index]?.text.trim().toLowerCase() ?? '';
    if (candidate.length === 0) return -1;
    return rows.findIndex((row, rowIndex) => rowIndex !== index && row.text.trim().toLowerCase() === candidate);
  };

  const commitDraftOnEnter = (index: number): void => {
    if (duplicateIndexOf(index) >= 0) {
      setError({ index, kind: 'duplicate' });
      return;
    }
    if (maxItems !== undefined && normalizeTagRows(rows, undefined).length > maxItems) {
      setError({ index, kind: 'limit' });
      return;
    }
    setError(null);
    setRows((current) => [...current, createRow('')]);
    pendingFocusRef.current = rows.length;
  };

  const handleKeyDown = (index: number, event: KeyboardEvent<HTMLInputElement>): void => {
    if (event.nativeEvent.isComposing) return;
    if (event.key === 'Enter') {
      event.preventDefault();
      if (index === rows.length - 1) {
        if ((rows[index]?.text.trim().length ?? 0) > 0) commitDraftOnEnter(index);
        return;
      }
      if ((rows[index]?.text.trim().length ?? 0) > 0 && duplicateIndexOf(index) >= 0) {
        setError({ index, kind: 'duplicate' });
        return;
      }
      setError(null);
      // The next row is already mounted; focus it synchronously because
      // this branch may not change state (and therefore may not re-render).
      const nextInput = inputRefs.current[index + 1];
      if (nextInput !== undefined && nextInput !== null) {
        nextInput.focus();
        nextInput.setSelectionRange?.(nextInput.value.length, nextInput.value.length);
      }
      return;
    }
    if (event.key === 'Backspace' && index > 0 && (rows[index]?.text.length ?? 0) === 0) {
      event.preventDefault();
      setError(null);
      setRows((current) => current.filter((_, rowIndex) => rowIndex !== index));
      pendingFocusRef.current = index - 1;
    }
  };

  const handleBlur = (index: number, _event: FocusEvent<HTMLInputElement>): void => {
    if (index !== rows.length - 1) return;
    if ((rows[index]?.text.trim().length ?? 0) === 0) return;
    if (duplicateIndexOf(index) >= 0) {
      setError({ index, kind: 'duplicate' });
      return;
    }
    if (maxItems !== undefined && normalizeTagRows(rows, undefined).length > maxItems) {
      setError({ index, kind: 'limit' });
      return;
    }
    setError(null);
    setRows((current) => [...current, createRow('')]);
  };

  const handlePaste = (index: number, event: ClipboardEvent<HTMLInputElement>): void => {
    const pasted = event.clipboardData.getData('text');
    if (!TAG_SEPARATORS.test(pasted)) return;
    const segments = splitTagPaste(pasted);
    if (segments.length === 0) return;
    event.preventDefault();
    const [first, ...rest] = segments;
    setError(null);
    setRows((current) => {
      const next = current.map((row, rowIndex) => (rowIndex === index ? { ...row, text: first ?? row.text } : row));
      const inserted = rest.map((segment) => createRow(segment));
      if (index === current.length - 1) inserted.push(createRow(''));
      return [...next.slice(0, index + 1), ...inserted, ...next.slice(index + 1)];
    });
    pendingFocusRef.current = index + segments.length;
  };

  const removeRow = (index: number): void => {
    setError(null);
    if (rows.length === 1) {
      setRows([createRow('')]);
      pendingFocusRef.current = 0;
      return;
    }
    setRows((current) => current.filter((_, rowIndex) => rowIndex !== index));
    pendingFocusRef.current = Math.min(index, rows.length - 2);
  };

  return (
    <div className="ea-form-field ea-tags-field">
      <span id={labelId}>{label}</span>
      {hint !== undefined && hint.length > 0 ? <small id={hintId}>{hint}</small> : null}
      <div className="ea-tags-rows" role="group" aria-labelledby={labelId}>
        {rows.map((row, index) => {
          const isDraft = index === rows.length - 1;
          const showRemove = !isDraft || row.text.trim().length > 0;
          return (
            <div className="ea-tags-row" key={row.id}>
              <input
                ref={(element) => { inputRefs.current[index] = element; }}
                aria-label={`${label} ${index + 1}`}
                {...(describedBy !== undefined ? { 'aria-describedby': describedBy } : {})}
                aria-invalid={error !== null && error.index === index ? true : undefined}
                value={row.text}
                placeholder={isDraft ? placeholder : undefined}
                disabled={disabled}
                onChange={(event) => updateRowText(index, event.target.value)}
                onKeyDown={(event) => handleKeyDown(index, event)}
                onBlur={(event) => handleBlur(index, event)}
                onPaste={(event) => handlePaste(index, event)}
              />
              {showRemove ? (
                <button
                  className="ea-tags-remove"
                  type="button"
                  aria-label={removeTagLabel.replaceAll('{value}', row.text.trim()).replaceAll('{index}', String(index + 1))}
                  disabled={disabled}
                  onClick={() => removeRow(index)}
                >×</button>
              ) : null}
            </div>
          );
        })}
      </div>
      {errorMessage.length > 0 ? <small id={errorId} className="ea-tags-error is-error" role="alert">{errorMessage}</small> : null}
    </div>
  );
}
