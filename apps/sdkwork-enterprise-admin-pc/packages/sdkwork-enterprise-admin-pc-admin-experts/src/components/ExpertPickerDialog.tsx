import { useId, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react';
import type { ExpertsMessages } from '../i18n/manifest.ts';
import { formatMessage } from '../i18n/format.ts';
import { useDialogFocus } from './useDialogFocus.ts';
import './expertPickerDialog.css';

/**
 * One selectable expert row. `key` is the submitted identity (the owning
 * module's `agentId` at the call sites that build featured-shelf members).
 */
export interface ExpertPickerItem {
  readonly key: string;
  readonly name: string;
  /** Secondary line (expert slug, division, …). */
  readonly description?: string;
  /** Row cannot be chosen (already attached, outside the allowed scope, …). */
  readonly disabled?: boolean;
  /** Why the row is unavailable, drawn on its trailing edge. */
  readonly disabledLabel?: string;
}

/**
 * Labels the generic picker needs; the experts page passes its own
 * `ExpertsMessages`, so every call site shares one localized vocabulary.
 */
export type ExpertPickerLabels = Pick<
  ExpertsMessages,
  | 'featuredSearch'
  | 'expertOptionsLoading'
  | 'featuredNoCandidates'
  | 'noResults'
  | 'pickerLoadFailed'
  | 'pickerSelectedCount'
  | 'requiredShelfMember'
  | 'resetFilters'
  | 'cancel'
  | 'save'
  | 'saving'
  | 'close'
  | 'retry'
>;

export interface ExpertPickerDialogProps {
  readonly title: string;
  /** `null` means the catalogue has not loaded yet. */
  readonly items: readonly ExpertPickerItem[] | null;
  readonly labels: ExpertPickerLabels;
  /** Multi-select is the default; `false` renders a radio group and submits at most one key. */
  readonly multiple?: boolean;
  /** Upper bound on the draft selection (the owning command's own cap). */
  readonly maxSelected?: number;
  readonly initialSelectedKeys?: readonly string[];
  readonly loading?: boolean;
  readonly loadError?: string;
  readonly error?: string;
  readonly busy?: boolean;
  /** Footer summary; defaults to "<n> selected". */
  readonly summary?: (selectedCount: number) => string;
  readonly renderLeading?: (item: ExpertPickerItem) => ReactNode;
  /**
   * Extra form fields (e.g. shelf title/code) rendered above the search,
   * inside the submit form. The owner validates them in `onSubmit` and
   * surfaces failures through the `error` prop.
   */
  readonly children?: ReactNode;
  readonly onClose: () => void;
  readonly onRetry?: () => void;
  readonly onSubmit: (selectedKeys: readonly string[]) => void;
}

/**
 * Generic centered expert-selection modal shared by console surfaces: search,
 * single- or multi-select (multi by default), disabled rows with a reason,
 * a hard selection cap, and the loading / failed / empty / no-match states.
 * The header intentionally carries only the dialog title.
 */
export function ExpertPickerDialog({
  title,
  items,
  labels,
  multiple = true,
  maxSelected,
  initialSelectedKeys = [],
  loading = false,
  loadError = '',
  error = '',
  busy = false,
  summary,
  renderLeading,
  children,
  onClose,
  onRetry,
  onSubmit,
}: ExpertPickerDialogProps) {
  const titleId = useId();
  const groupName = useId();
  const dialogRef = useRef<HTMLElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  useDialogFocus(true, () => { if (!busy) onClose(); }, dialogRef, closeRef);
  const [selectedKeys, setSelectedKeys] = useState<readonly string[]>(
    () => (multiple ? [...initialSelectedKeys] : initialSelectedKeys.slice(0, 1)),
  );
  const [keyword, setKeyword] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const needle = keyword.trim().toLowerCase();
  const visibleItems = useMemo(
    () => (items ?? []).filter((item) => needle.length === 0
      || item.name.toLowerCase().includes(needle)
      || item.key.toLowerCase().includes(needle)
      || (item.description ?? '').toLowerCase().includes(needle)),
    [items, needle],
  );
  const atCap = maxSelected !== undefined && selectedKeys.length >= maxSelected;
  const loadFailed = loadError.length > 0;
  const cataloguePending = loading || (items === null && !loadFailed);

  const toggle = (item: ExpertPickerItem): void => {
    if (item.disabled || busy) return;
    setFormError(null);
    setSelectedKeys((current) => {
      if (!multiple) return current.includes(item.key) ? current : [item.key];
      if (current.includes(item.key)) return current.filter((entry) => entry !== item.key);
      if (maxSelected !== undefined && current.length >= maxSelected) return current;
      return [...current, item.key];
    });
  };

  const submit = (event: FormEvent): void => {
    event.preventDefault();
    if (selectedKeys.length === 0) {
      setFormError(labels.requiredShelfMember);
      return;
    }
    onSubmit(selectedKeys);
  };

  const combinedError = formError ?? error;
  const summaryText = summary !== undefined
    ? summary(selectedKeys.length)
    : formatMessage(labels.pickerSelectedCount, { count: selectedKeys.length });

  return (
    <div
      className="ea-overlay ea-expert-picker-overlay"
      role="presentation"
      onMouseDown={(event) => { if (event.target === event.currentTarget && !busy) onClose(); }}
    >
      <section ref={dialogRef} className="ea-modal ea-expert-picker-dialog" role="dialog" aria-modal="true" aria-labelledby={titleId}>
        <header className="ea-modal-header">
          <div>
            <h2 id={titleId}>{title}</h2>
          </div>
          <button ref={closeRef} className="ea-icon-button" type="button" aria-label={labels.close} disabled={busy} onClick={onClose}>×</button>
        </header>
        <form className="ea-modal-form" onSubmit={submit} aria-busy={busy}>
          <div className="ea-modal-body ea-expert-picker-body">
            {children}
            <label className="ea-search-field ea-expert-picker-search">
              <input
                value={keyword}
                disabled={busy || cataloguePending}
                placeholder={labels.featuredSearch}
                aria-label={labels.featuredSearch}
                onChange={(event) => setKeyword(event.target.value)}
              />
              {keyword ? (
                <button type="button" aria-label={labels.resetFilters} onClick={() => setKeyword('')}>×</button>
              ) : null}
            </label>
            {combinedError.length > 0 ? <div className="ea-message is-error" role="alert"><p>{combinedError}</p></div> : null}
            {cataloguePending ? (
              <div className="ea-expert-picker-status" role="status"><p>{labels.expertOptionsLoading}</p></div>
            ) : loadFailed ? (
              <div className="ea-expert-picker-status is-error" role="alert">
                <p>{labels.pickerLoadFailed} {loadError}</p>
                {onRetry !== undefined ? (
                  <button className="ea-text-button" type="button" disabled={busy} onClick={onRetry}>{labels.retry}</button>
                ) : null}
              </div>
            ) : (items ?? []).length === 0 ? (
              <div className="ea-expert-picker-status"><p>{labels.featuredNoCandidates}</p></div>
            ) : visibleItems.length === 0 ? (
              <div className="ea-expert-picker-status"><p>{labels.noResults}</p></div>
            ) : (
              <div
                className="ea-expert-picker-list"
                role={multiple ? 'group' : 'radiogroup'}
                aria-label={title}
              >
                {visibleItems.map((item) => {
                  const checked = selectedKeys.includes(item.key);
                  return (
                    <label
                      key={item.key}
                      className={`ea-expert-picker-row${checked ? ' is-selected' : ''}${item.disabled === true ? ' is-disabled' : ''}`}
                    >
                      <input
                        type={multiple ? 'checkbox' : 'radio'}
                        name={groupName}
                        checked={checked}
                        disabled={busy || item.disabled === true || (!checked && atCap)}
                        onChange={() => toggle(item)}
                      />
                      {renderLeading !== undefined ? renderLeading(item) : null}
                      <span className="ea-expert-picker-copy">
                        <strong>{item.name}</strong>
                        {item.description !== undefined ? <small>{item.description}</small> : null}
                      </span>
                      {item.disabled === true && item.disabledLabel !== undefined
                        ? <span className="ea-expert-picker-state">{item.disabledLabel}</span>
                        : null}
                    </label>
                  );
                })}
              </div>
            )}
          </div>
          <footer className="ea-modal-footer ea-modal-footer-split">
            <span className="ea-expert-picker-summary" aria-live="polite">{summaryText}</span>
            <div>
              <button className="ea-button" type="button" disabled={busy} onClick={onClose}>{labels.cancel}</button>
              <button
                className="ea-button is-primary"
                type="submit"
                disabled={busy || cataloguePending || loadFailed || selectedKeys.length === 0}
              >
                {busy ? labels.saving : labels.save}
              </button>
            </div>
          </footer>
        </form>
      </section>
    </div>
  );
}
