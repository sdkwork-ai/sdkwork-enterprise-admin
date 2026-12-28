import { useEffect, useId, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react';
import {
  formatCatalogItemMessage,
  type CatalogItemPickerLabels,
} from './labels/catalogItemPickerLabels.ts';
import './catalogItemPicker.css';

/**
 * One selectable catalog row. `key` is the submitted identity in the
 * owning module's vocabulary (a plugin key, an expert agent id, …);
 * `name` is already resolved by the host for the active locale, and
 * `searchText` may carry the other locale's name/description so search
 * matches in either language while the row keeps showing the localized
 * one. The picker never fetches, localizes, or interprets keys itself.
 */
export interface CatalogItemPickerItem {
  readonly key: string;
  readonly name: string;
  /** Secondary line (catalog key/slug, …). */
  readonly description?: string;
  /** Extra searchable text (alternate-locale names, descriptions, …). */
  readonly searchText?: string;
  /** Row cannot be chosen (already attached, outside the allowed scope, …). */
  readonly disabled?: boolean;
  /** Why the row is unavailable, drawn on its trailing edge. */
  readonly disabledLabel?: string;
}

export interface CatalogItemFieldProps {
  /** Field caption above the chosen value. */
  readonly label: string;
  /** The currently chosen item, already localized by the host; `null` when empty. */
  readonly item: CatalogItemPickerItem | null;
  readonly selectLabel: string;
  readonly changeLabel: string;
  /** Shown in the value box while nothing is chosen. */
  readonly emptyLabel: string;
  readonly disabled?: boolean;
  readonly renderLeading?: (item: CatalogItemPickerItem) => ReactNode;
  readonly onOpen: () => void;
}

/**
 * The one-line trigger for {@link CatalogItemPickerDialog}: shows the
 * chosen catalog item (localized name plus its secondary line) and a
 * select/change button that opens the popup. Nothing is ever chosen
 * from an inline dropdown — the full catalogue only exists inside the
 * popup the host mounts in response to `onOpen`.
 */
export function CatalogItemField({
  label,
  item,
  selectLabel,
  changeLabel,
  emptyLabel,
  disabled = false,
  renderLeading,
  onOpen,
}: CatalogItemFieldProps) {
  return (
    <div className="ea-form-field">
      <span>{label}</span>
      <div className="ea-catalog-item-field-value">
        {item !== null ? (
          <>
            {renderLeading !== undefined ? renderLeading(item) : null}
            <span className="ea-catalog-item-field-copy">
              <strong>{item.name}</strong>
              {item.description !== undefined ? <small>{item.description}</small> : null}
            </span>
          </>
        ) : (
          <span className="ea-catalog-item-field-empty">{emptyLabel}</span>
        )}
        <button
          className="ea-button ea-catalog-item-field-action"
          type="button"
          aria-haspopup="dialog"
          disabled={disabled}
          onClick={onOpen}
        >
          {item !== null ? changeLabel : selectLabel}
        </button>
      </div>
    </div>
  );
}

export interface CatalogItemPickerDialogProps {
  readonly title: string;
  /** `null` means the catalogue has not loaded yet. */
  readonly items: readonly CatalogItemPickerItem[] | null;
  readonly labels: CatalogItemPickerLabels;
  /** Single-select is the default (one item per field); `true` renders checkboxes. */
  readonly multiple?: boolean;
  /** Upper bound on the draft selection (the owning command's own cap). */
  readonly maxSelected?: number;
  readonly initialSelectedKeys?: readonly string[];
  readonly loading?: boolean;
  readonly loadError?: string;
  readonly error?: string;
  readonly busy?: boolean;
  /** Footer summary; defaults to the localized "<n> selected" chrome. */
  readonly summary?: (selectedCount: number) => string;
  readonly renderLeading?: (item: CatalogItemPickerItem) => ReactNode;
  readonly onClose: () => void;
  readonly onRetry?: () => void;
  readonly onConfirm: (selectedKeys: readonly string[]) => void;
}

/**
 * Generic centered catalog-selection popup shared by console surfaces:
 * search over the localized name, key, secondary line, and any
 * host-supplied alternate-locale text; single- or multi-select;
 * disabled rows with a reason; a hard selection cap; and the loading /
 * failed-with-retry / empty / no-match states. The header intentionally
 * carries only the dialog title. Mounted over a hosting drawer it claims
 * Escape (and Tab) in the capture phase so only this popup reacts, and
 * it restores focus to the trigger on close.
 */
export function CatalogItemPickerDialog({
  title,
  items,
  labels,
  multiple = false,
  maxSelected,
  initialSelectedKeys = [],
  loading = false,
  loadError = '',
  error = '',
  busy = false,
  summary,
  renderLeading,
  onClose,
  onRetry,
  onConfirm,
}: CatalogItemPickerDialogProps) {
  const titleId = useId();
  const groupName = useId();
  const dialogRef = useRef<HTMLElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  const [selectedKeys, setSelectedKeys] = useState<readonly string[]>(
    () => (multiple ? [...initialSelectedKeys] : initialSelectedKeys.slice(0, 1)),
  );
  const [keyword, setKeyword] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  useEffect(() => {
    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    searchRef.current?.focus();
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        closeRef.current();
        return;
      }
      if (event.key !== 'Tab' || dialogRef.current === null) return;
      event.stopPropagation();
      const focusable = [
        ...dialogRef.current.querySelectorAll<HTMLElement>(
          'button:not(:disabled), input:not(:disabled):not([tabindex="-1"]), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"])',
        ),
      ];
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (first === undefined || last === undefined) return;
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener('keydown', onKeyDown, true);
    return () => {
      document.removeEventListener('keydown', onKeyDown, true);
      if (previousFocus?.isConnected) previousFocus.focus();
    };
  }, []);
  const needle = keyword.trim().toLowerCase();
  const visibleItems = useMemo(
    () => (items ?? []).filter((item) => needle.length === 0
      || item.name.toLowerCase().includes(needle)
      || item.key.toLowerCase().includes(needle)
      || (item.description ?? '').toLowerCase().includes(needle)
      || (item.searchText ?? '').toLowerCase().includes(needle)),
    [items, needle],
  );
  const atCap = maxSelected !== undefined && selectedKeys.length >= maxSelected;
  const loadFailed = loadError.length > 0;
  const cataloguePending = loading || (items === null && !loadFailed);

  const toggle = (item: CatalogItemPickerItem): void => {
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
      setFormError(labels.requiredSelection);
      return;
    }
    onConfirm(selectedKeys);
  };

  const combinedError = formError ?? error;
  const summaryText = summary !== undefined
    ? summary(selectedKeys.length)
    : formatCatalogItemMessage(labels.selectedCount, { count: selectedKeys.length });

  return (
    <div
      className="ea-overlay ea-catalog-picker-overlay"
      role="presentation"
      onMouseDown={(event) => { if (event.target === event.currentTarget && !busy) onClose(); }}
    >
      <section ref={dialogRef} className="ea-modal ea-catalog-picker-dialog" role="dialog" aria-modal="true" aria-labelledby={titleId}>
        <header className="ea-modal-header">
          <div>
            <h2 id={titleId}>{title}</h2>
          </div>
          <button className="ea-icon-button" type="button" aria-label={labels.close} disabled={busy} onClick={onClose}>×</button>
        </header>
        <form className="ea-modal-form" onSubmit={submit} aria-busy={busy}>
          <div className="ea-modal-body ea-catalog-picker-body">
            <label className="ea-search-field ea-catalog-picker-search">
              <input
                ref={searchRef}
                value={keyword}
                disabled={busy || cataloguePending}
                placeholder={labels.searchPlaceholder}
                aria-label={labels.searchPlaceholder}
                onChange={(event) => setKeyword(event.target.value)}
              />
              {keyword ? (
                <button type="button" aria-label={labels.clearSearch} onClick={() => setKeyword('')}>×</button>
              ) : null}
            </label>
            {combinedError.length > 0 ? <div className="ea-message is-error" role="alert"><p>{combinedError}</p></div> : null}
            {cataloguePending ? (
              <div className="ea-catalog-picker-status" role="status"><p>{labels.loading}</p></div>
            ) : loadFailed ? (
              <div className="ea-catalog-picker-status is-error" role="alert">
                <p>{labels.loadFailed} {loadError}</p>
                {onRetry !== undefined ? (
                  <button className="ea-text-button" type="button" disabled={busy} onClick={onRetry}>{labels.retry}</button>
                ) : null}
              </div>
            ) : (items ?? []).length === 0 ? (
              <div className="ea-catalog-picker-status"><p>{labels.noCandidates}</p></div>
            ) : visibleItems.length === 0 ? (
              <div className="ea-catalog-picker-status"><p>{labels.noResults}</p></div>
            ) : (
              <div
                className="ea-catalog-picker-list"
                role={multiple ? 'group' : 'radiogroup'}
                aria-label={title}
              >
                {visibleItems.map((item) => {
                  const checked = selectedKeys.includes(item.key);
                  return (
                    <label
                      key={item.key}
                      className={`ea-catalog-picker-row${checked ? ' is-selected' : ''}${item.disabled === true ? ' is-disabled' : ''}`}
                    >
                      <input
                        type={multiple ? 'checkbox' : 'radio'}
                        name={groupName}
                        checked={checked}
                        disabled={busy || item.disabled === true || (!checked && atCap)}
                        onChange={() => toggle(item)}
                      />
                      {renderLeading !== undefined ? renderLeading(item) : null}
                      <span className="ea-catalog-picker-copy">
                        <strong>{item.name}</strong>
                        {item.description !== undefined ? <small>{item.description}</small> : null}
                      </span>
                      {item.disabled === true && item.disabledLabel !== undefined
                        ? <span className="ea-catalog-picker-state">{item.disabledLabel}</span>
                        : null}
                    </label>
                  );
                })}
              </div>
            )}
          </div>
          <footer className="ea-modal-footer ea-modal-footer-split">
            <span className="ea-catalog-picker-summary" aria-live="polite">{summaryText}</span>
            <div>
              <button className="ea-button" type="button" disabled={busy} onClick={onClose}>{labels.cancel}</button>
              <button
                className="ea-button is-primary"
                type="submit"
                disabled={busy || cataloguePending || loadFailed || selectedKeys.length === 0}
              >
                {labels.confirm}
              </button>
            </div>
          </footer>
        </form>
      </section>
    </div>
  );
}
