import './bulkSelectionBar.css';

export interface BulkSelectionBarProps {
  readonly selectedCount: number;
  readonly selectedLabel: string;
  readonly enableAllLabel: string;
  readonly disableAllLabel: string;
  readonly enableSelectedLabel: string;
  readonly disableSelectedLabel: string;
  readonly busy?: boolean;
  readonly onEnableAll: () => void;
  readonly onDisableAll: () => void;
  readonly onEnableSelected: () => void;
  readonly onDisableSelected: () => void;
}

export function formatBulkSelectionLabel(template: string, count: number): string {
  return template.replaceAll('{count}', String(count));
}

/**
 * Shared multi-select action row: renders the selected count, scope-wide
 * enable/disable actions and selected-row enable/disable actions on one row.
 */
export function BulkSelectionBar({
  selectedCount,
  selectedLabel,
  enableAllLabel,
  disableAllLabel,
  enableSelectedLabel,
  disableSelectedLabel,
  busy = false,
  onEnableAll,
  onDisableAll,
  onEnableSelected,
  onDisableSelected,
}: BulkSelectionBarProps) {
  const selectedDisabled = busy || selectedCount === 0;
  return (
    <div className="ea-bulk-selection-bar" role="group" aria-label={selectedLabel}>
      <span className="ea-bulk-selection-count">{selectedLabel}</span>
      <button className="ea-button" type="button" disabled={busy} onClick={onEnableAll}>
        {enableAllLabel}
      </button>
      <button className="ea-button" type="button" disabled={busy} onClick={onDisableAll}>
        {disableAllLabel}
      </button>
      <button className="ea-button" type="button" disabled={selectedDisabled} onClick={onEnableSelected}>
        {enableSelectedLabel}
      </button>
      <button className="ea-button" type="button" disabled={selectedDisabled} onClick={onDisableSelected}>
        {disableSelectedLabel}
      </button>
    </div>
  );
}
