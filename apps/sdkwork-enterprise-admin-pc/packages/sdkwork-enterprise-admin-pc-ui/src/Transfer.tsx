import { useId, useMemo, useState, type KeyboardEvent } from 'react';
import './transfer.css';

/** One option rendered by the dual-list transfer. */
export interface TransferItem {
  readonly id: string;
  readonly title: string;
  /** Secondary line, usually a stable code or identifier. */
  readonly description?: string;
  /** Extra searchable text that should not be rendered. */
  readonly searchText?: string;
  /** Short visual lead, for example a role's initial. */
  readonly leading?: string;
}

export interface TransferLabels {
  readonly sourceTitle: string;
  readonly targetTitle: string;
  readonly sourceSearchPlaceholder: string;
  readonly targetSearchPlaceholder: string;
  readonly clearSearch: string;
  readonly sourceEmpty: string;
  readonly targetEmpty: string;
  readonly sourceNoMatches: string;
  readonly targetNoMatches: string;
  readonly selectAll: string;
  readonly clearSelection: string;
  readonly moveSelectedToTarget: string;
  readonly moveAllToTarget: string;
  readonly moveSelectedToSource: string;
  readonly moveAllToSource: string;
  /** `{selected}` and `{total}` are substituted with the visible counts. */
  readonly sourceSummary: string;
  /** `{selected}` and `{total}` are substituted with the visible counts. */
  readonly targetSummary: string;
}

export interface TransferProps {
  readonly items: readonly TransferItem[];
  readonly value: readonly string[];
  readonly labels: TransferLabels;
  readonly ariaLabel: string;
  readonly disabled?: boolean;
  readonly onChange: (value: readonly string[]) => void;
}

function formatTemplate(template: string, values: Readonly<Record<string, string | number>>): string {
  return template.replace(/\{([a-zA-Z0-9_]+)\}/gu, (match, key: string) => {
    const value = values[key];
    return value === undefined ? match : String(value);
  });
}

function uniqueIds(ids: readonly string[]): readonly string[] {
  return [...new Set(ids)];
}

function matchesQuery(item: TransferItem, query: string): boolean {
  const needle = query.trim().toLocaleLowerCase();
  if (needle.length === 0) return true;
  return [item.title, item.description ?? '', item.searchText ?? ''].some((text) => text.toLocaleLowerCase().includes(needle));
}

/**
 * Domain-neutral dual-list transfer. Items move between the available
 * (source) and assigned (target) panels through explicit actions; each panel
 * owns its search and visible selection. Values unknown to `items` are kept
 * untouched so a host never loses data it did not render.
 */
export function Transfer({ items, value, labels, ariaLabel, disabled = false, onChange }: TransferProps) {
  const sourceTitleId = useId();
  const targetTitleId = useId();
  const [sourceQuery, setSourceQuery] = useState('');
  const [targetQuery, setTargetQuery] = useState('');
  const [sourceSelection, setSourceSelection] = useState<readonly string[]>([]);
  const [targetSelection, setTargetSelection] = useState<readonly string[]>([]);

  const uniqueItems = useMemo(() => {
    const seen = new Set<string>();
    const result: TransferItem[] = [];
    for (const item of items) {
      if (item.id.length === 0 || seen.has(item.id)) continue;
      seen.add(item.id);
      result.push(item);
    }
    return result;
  }, [items]);
  const assignedIds = useMemo(() => new Set(value), [value]);
  const sourceItems = useMemo(() => uniqueItems.filter((item) => !assignedIds.has(item.id)), [assignedIds, uniqueItems]);
  const targetItems = useMemo(() => uniqueItems.filter((item) => assignedIds.has(item.id)), [assignedIds, uniqueItems]);
  const filteredSource = useMemo(() => sourceItems.filter((item) => matchesQuery(item, sourceQuery)), [sourceItems, sourceQuery]);
  const filteredTarget = useMemo(() => targetItems.filter((item) => matchesQuery(item, targetQuery)), [targetItems, targetQuery]);
  const selectedSourceSet = new Set(sourceSelection.filter((id) => filteredSource.some((item) => item.id === id)));
  const selectedTargetSet = new Set(targetSelection.filter((id) => filteredTarget.some((item) => item.id === id)));
  const selectedSource = filteredSource.filter((item) => selectedSourceSet.has(item.id));
  const selectedTarget = filteredTarget.filter((item) => selectedTargetSet.has(item.id));
  const allSourceSelected = filteredSource.length > 0 && selectedSource.length === filteredSource.length;
  const allTargetSelected = filteredTarget.length > 0 && selectedTarget.length === filteredTarget.length;

  const updateSourceQuery = (next: string): void => {
    setSourceQuery(next);
    setSourceSelection([]);
  };
  const updateTargetQuery = (next: string): void => {
    setTargetQuery(next);
    setTargetSelection([]);
  };

  const handleSearchKeyDown = (
    event: KeyboardEvent<HTMLInputElement>,
    query: string,
    clearQuery: (next: string) => void,
  ): void => {
    if (event.key !== 'Escape' || query.length === 0) return;
    event.preventDefault();
    event.stopPropagation();
    clearQuery('');
  };

  const moveToTarget = (ids: readonly string[]): void => {
    const additions = ids.filter((id) => !assignedIds.has(id));
    setSourceSelection([]);
    if (additions.length === 0) return;
    onChange(uniqueIds([...value, ...additions]));
  };

  const moveToSource = (ids: readonly string[]): void => {
    const removable = new Set(ids);
    setTargetSelection([]);
    if (removable.size === 0) return;
    onChange(uniqueIds(value.filter((id) => !removable.has(id))));
  };

  const toggleSourceItem = (id: string, checked: boolean): void => {
    setSourceSelection((current) => (
      checked ? uniqueIds([...current, id]) : current.filter((entry) => entry !== id)
    ));
  };

  const toggleTargetItem = (id: string, checked: boolean): void => {
    setTargetSelection((current) => (
      checked ? uniqueIds([...current, id]) : current.filter((entry) => entry !== id)
    ));
  };

  const toggleAllSource = (): void => {
    setSourceSelection(allSourceSelected ? [] : filteredSource.map((item) => item.id));
  };

  const toggleAllTarget = (): void => {
    setTargetSelection(allTargetSelected ? [] : filteredTarget.map((item) => item.id));
  };

  const sourceSelectAllLabel = allSourceSelected ? labels.clearSelection : labels.selectAll;
  const targetSelectAllLabel = allTargetSelected ? labels.clearSelection : labels.selectAll;
  const sourceSummary = formatTemplate(labels.sourceSummary, { selected: selectedSource.length, total: filteredSource.length });
  const targetSummary = formatTemplate(labels.targetSummary, { selected: selectedTarget.length, total: filteredTarget.length });

  return (
    <div className="ea-transfer" role="group" aria-label={ariaLabel} aria-disabled={disabled || undefined}>
      <section className="ea-transfer-panel" aria-labelledby={sourceTitleId}>
        <header className="ea-transfer-panel-header">
          <div className="ea-transfer-panel-heading">
            <input
              ref={(node) => {
                if (node !== null) node.indeterminate = selectedSource.length > 0 && !allSourceSelected;
              }}
              type="checkbox"
              checked={allSourceSelected}
              disabled={disabled || filteredSource.length === 0}
              aria-label={`${sourceSelectAllLabel}: ${labels.sourceTitle}`}
              onChange={toggleAllSource}
            />
            <h3 id={sourceTitleId}>{labels.sourceTitle}</h3>
          </div>
          <span className="ea-transfer-summary" aria-live="polite">{sourceSummary}</span>
        </header>
        <div className="ea-transfer-search">
          <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
            <circle cx="7" cy="7" r="4.25" fill="none" stroke="currentColor" strokeWidth="1.4" />
            <path d="m10.25 10.25 3.25 3.25" fill="none" stroke="currentColor" strokeLinecap="round" strokeWidth="1.4" />
          </svg>
          <input
            type="search"
            value={sourceQuery}
            disabled={disabled}
            placeholder={labels.sourceSearchPlaceholder}
            aria-label={labels.sourceSearchPlaceholder}
            autoComplete="off"
            onChange={(event) => updateSourceQuery(event.target.value)}
            onKeyDown={(event) => handleSearchKeyDown(event, sourceQuery, updateSourceQuery)}
          />
          {sourceQuery.length > 0 ? (
            <button
              type="button"
              className="ea-transfer-search-clear"
              disabled={disabled}
              aria-label={`${labels.clearSearch}: ${labels.sourceTitle}`}
              title={labels.clearSearch}
              onClick={() => updateSourceQuery('')}
            >
              ×
            </button>
          ) : null}
        </div>
        {filteredSource.length === 0 ? (
          <div className="ea-transfer-empty" role="status">
            {sourceItems.length === 0 ? labels.sourceEmpty : labels.sourceNoMatches}
          </div>
        ) : (
          <ul className="ea-transfer-list" aria-labelledby={sourceTitleId}>
            {filteredSource.map((item) => (
              <TransferRow
                key={item.id}
                item={item}
                checked={selectedSourceSet.has(item.id)}
                disabled={disabled}
                onToggle={(checked) => toggleSourceItem(item.id, checked)}
              />
            ))}
          </ul>
        )}
      </section>

      <div className="ea-transfer-actions">
        <button
          type="button"
          className="ea-transfer-action"
          disabled={disabled || selectedSource.length === 0}
          aria-label={labels.moveSelectedToTarget}
          title={labels.moveSelectedToTarget}
          onClick={() => moveToTarget(selectedSource.map((item) => item.id))}
        >
          <span aria-hidden="true">›</span>
        </button>
        <button
          type="button"
          className="ea-transfer-action"
          disabled={disabled || sourceItems.length === 0}
          aria-label={labels.moveAllToTarget}
          title={labels.moveAllToTarget}
          onClick={() => moveToTarget(sourceItems.map((item) => item.id))}
        >
          <span aria-hidden="true">»</span>
        </button>
        <button
          type="button"
          className="ea-transfer-action"
          disabled={disabled || selectedTarget.length === 0}
          aria-label={labels.moveSelectedToSource}
          title={labels.moveSelectedToSource}
          onClick={() => moveToSource(selectedTarget.map((item) => item.id))}
        >
          <span aria-hidden="true">‹</span>
        </button>
        <button
          type="button"
          className="ea-transfer-action"
          disabled={disabled || targetItems.length === 0}
          aria-label={labels.moveAllToSource}
          title={labels.moveAllToSource}
          onClick={() => moveToSource(targetItems.map((item) => item.id))}
        >
          <span aria-hidden="true">«</span>
        </button>
      </div>

      <section className="ea-transfer-panel" aria-labelledby={targetTitleId}>
        <header className="ea-transfer-panel-header">
          <div className="ea-transfer-panel-heading">
            <input
              ref={(node) => {
                if (node !== null) node.indeterminate = selectedTarget.length > 0 && !allTargetSelected;
              }}
              type="checkbox"
              checked={allTargetSelected}
              disabled={disabled || filteredTarget.length === 0}
              aria-label={`${targetSelectAllLabel}: ${labels.targetTitle}`}
              onChange={toggleAllTarget}
            />
            <h3 id={targetTitleId}>{labels.targetTitle}</h3>
          </div>
          <span className="ea-transfer-summary" aria-live="polite">{targetSummary}</span>
        </header>
        <div className="ea-transfer-search">
          <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
            <circle cx="7" cy="7" r="4.25" fill="none" stroke="currentColor" strokeWidth="1.4" />
            <path d="m10.25 10.25 3.25 3.25" fill="none" stroke="currentColor" strokeLinecap="round" strokeWidth="1.4" />
          </svg>
          <input
            type="search"
            value={targetQuery}
            disabled={disabled}
            placeholder={labels.targetSearchPlaceholder}
            aria-label={labels.targetSearchPlaceholder}
            autoComplete="off"
            onChange={(event) => updateTargetQuery(event.target.value)}
            onKeyDown={(event) => handleSearchKeyDown(event, targetQuery, updateTargetQuery)}
          />
          {targetQuery.length > 0 ? (
            <button
              type="button"
              className="ea-transfer-search-clear"
              disabled={disabled}
              aria-label={`${labels.clearSearch}: ${labels.targetTitle}`}
              title={labels.clearSearch}
              onClick={() => updateTargetQuery('')}
            >
              ×
            </button>
          ) : null}
        </div>
        {filteredTarget.length === 0 ? (
          <div className="ea-transfer-empty" role="status">
            {targetItems.length === 0 ? labels.targetEmpty : labels.targetNoMatches}
          </div>
        ) : (
          <ul className="ea-transfer-list" aria-labelledby={targetTitleId}>
            {filteredTarget.map((item) => (
              <TransferRow
                key={item.id}
                item={item}
                checked={selectedTargetSet.has(item.id)}
                disabled={disabled}
                onToggle={(checked) => toggleTargetItem(item.id, checked)}
              />
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

function TransferRow({ item, checked, disabled, onToggle }: {
  readonly item: TransferItem;
  readonly checked: boolean;
  readonly disabled: boolean;
  readonly onToggle: (checked: boolean) => void;
}) {
  return (
    <li className={`ea-transfer-item${checked ? ' is-selected' : ''}`}>
      <label>
        <input type="checkbox" checked={checked} disabled={disabled} onChange={(event) => onToggle(event.target.checked)} />
        {item.leading !== undefined && item.leading.length > 0 ? (
          <span className="ea-transfer-item-leading" aria-hidden="true">{item.leading}</span>
        ) : null}
        <span className="ea-transfer-item-copy">
          <strong>{item.title}</strong>
          {item.description !== undefined && item.description.length > 0 ? <small>{item.description}</small> : null}
        </span>
      </label>
    </li>
  );
}
