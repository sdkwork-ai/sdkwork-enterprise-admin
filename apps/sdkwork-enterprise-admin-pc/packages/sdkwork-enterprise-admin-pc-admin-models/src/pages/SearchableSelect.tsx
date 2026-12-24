import { useCallback, useEffect, useId, useMemo, useRef, useState, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import { useFloatingListbox } from './useFloatingListbox.ts';

export interface SearchableSelectOption {
  readonly value: string;
  readonly label: string;
  readonly description?: string;
}

/**
 * Single-select dropdown with a built-in search box. The popover renders in a
 * body portal so modal scroll containers never clip it or grow a scrollbar.
 */
export function SearchableSelect({
  value,
  options,
  onChange,
  placeholder,
  searchPlaceholder,
  emptyText,
  noMatchesText,
  disabled = false,
  ariaLabel,
  ariaLabelledBy,
  triggerRef: externalTriggerRef,
}: {
  readonly value: string;
  readonly options: readonly SearchableSelectOption[];
  readonly onChange: (value: string) => void;
  readonly placeholder: string;
  readonly searchPlaceholder: string;
  readonly emptyText: string;
  readonly noMatchesText: string;
  readonly disabled?: boolean;
  readonly ariaLabel?: string | undefined;
  readonly ariaLabelledBy?: string | undefined;
  readonly triggerRef?: RefObject<HTMLButtonElement | null> | undefined;
}) {
  const panelId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const internalTriggerRef = useRef<HTMLButtonElement>(null);
  const triggerRef = externalTriggerRef ?? internalTriggerRef;
  const searchRef = useRef<HTMLInputElement>(null);
  const openedRef = useRef(false);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const close = useCallback((returnFocus: boolean): void => {
    setOpen(false);
    setQuery('');
    if (returnFocus) triggerRef.current?.focus();
  }, [triggerRef]);
  const { panelRef, style } = useFloatingListbox({ open, onClose: close, triggerRef, rootRef });

  useEffect(() => {
    if (open && style !== null && !openedRef.current) {
      openedRef.current = true;
      searchRef.current?.focus();
    }
    if (!open) openedRef.current = false;
  }, [open, style]);

  const selected = useMemo(() => options.find((option) => option.value === value), [options, value]);
  const normalizedQuery = query.trim().toLowerCase();
  const visibleOptions = useMemo(() => {
    if (normalizedQuery.length === 0) return options;
    return options.filter((option) => (
      option.label.toLowerCase().includes(normalizedQuery)
      || option.value.toLowerCase().includes(normalizedQuery)
      || (option.description?.toLowerCase().includes(normalizedQuery) ?? false)
    ));
  }, [normalizedQuery, options]);

  return (
    <div className="ea-searchable-select" ref={rootRef}>
      <button
        ref={triggerRef}
        type="button"
        className={`ea-searchable-select-trigger${selected === undefined ? ' is-placeholder' : ''}`}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={panelId}
        aria-label={ariaLabel}
        aria-labelledby={ariaLabelledBy}
        disabled={disabled}
        onClick={() => {
          setQuery('');
          setOpen((current) => !current);
        }}
      >
        <span className="ea-searchable-select-value">{selected?.label ?? placeholder}</span>
        <span className={`ea-searchable-select-chevron${open ? ' is-open' : ''}`} aria-hidden="true">▾</span>
      </button>
      {open && style !== null ? createPortal(
        <div ref={panelRef} className="ea-searchable-select-popover" style={style}>
          <input
            ref={searchRef}
            type="search"
            className="ea-searchable-select-search"
            value={query}
            aria-label={searchPlaceholder}
            placeholder={searchPlaceholder}
            onChange={(event) => setQuery(event.target.value)}
          />
          <div id={panelId} className="ea-searchable-select-list" role="listbox" aria-label={ariaLabel} aria-labelledby={ariaLabelledBy}>
            {options.length === 0 ? (
              <p className="ea-multi-select-empty">{emptyText}</p>
            ) : visibleOptions.length === 0 ? (
              <p className="ea-multi-select-empty">{noMatchesText}</p>
            ) : visibleOptions.map((option) => (
              <button
                key={option.value}
                type="button"
                role="option"
                aria-selected={option.value === value}
                className={`ea-searchable-select-option${option.value === value ? ' is-selected' : ''}`}
                disabled={disabled}
                onClick={() => {
                  onChange(option.value);
                  setOpen(false);
                  setQuery('');
                  triggerRef.current?.focus();
                }}
              >
                <span>{option.label}</span>
                {option.description !== undefined && option.description.length > 0 ? <small>{option.description}</small> : null}
              </button>
            ))}
          </div>
        </div>,
        document.body,
      ) : null}
    </div>
  );
}
