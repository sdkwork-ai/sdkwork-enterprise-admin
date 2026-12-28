import { useEffect, useId, useRef, useState } from 'react';
import {
  filterRoleVisibilityOptions,
  mergeRoleVisibilityOptions,
  normalizeRoleVisibilityCodes,
  roleVisibilityOptionLabel,
  type RoleOptionsPort,
  type RoleVisibilityMode,
  type RoleVisibilityOption,
} from '@sdkwork/enterprise-admin-pc-core';
import {
  formatRoleVisibilityMessage,
  type RoleVisibilityLabels,
} from './labels/roleVisibilityLabels.ts';

export interface RoleVisibilityFieldProps {
  readonly mode: RoleVisibilityMode;
  readonly codes: readonly string[];
  readonly busy: boolean;
  readonly labels: RoleVisibilityLabels;
  /** Injected IAM role directory; absent means stored codes only. */
  readonly roleOptionsPort?: RoleOptionsPort;
  readonly onChange: (mode: RoleVisibilityMode, codes: readonly string[]) => void;
}

/**
 * The one role-visibility picker for every catalog surface (plugins,
 * skills, experts, connectors/MCP, applications, agents): pick "all
 * roles", or restrict visibility to roles chosen from the injected IAM
 * directory. The selection renders as removable tags (localized name
 * plus code; the × drops that grant immediately) and is edited through
 * the {@link RoleVisibilityPickerDialog} popup — the full directory
 * never renders inline. Codes are never typed by hand; stored codes the
 * directory no longer returns stay tagged so they can be removed
 * explicitly. Hosts adapt only their copy via
 * `createRoleVisibilityLabels`; this component owns all behavior.
 */
export function RoleVisibilityField({ mode, codes, busy, labels, roleOptionsPort, onChange }: RoleVisibilityFieldProps) {
  const radioName = useId();
  const [options, setOptions] = useState<readonly RoleVisibilityOption[] | null>(null);
  const [optionsFailed, setOptionsFailed] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  useEffect(() => {
    if (mode === 'all') setPickerOpen(false);
  }, [mode]);
  useEffect(() => {
    if (roleOptionsPort === undefined || mode !== 'restricted') return;
    let current = true;
    setOptions(null);
    setOptionsFailed(false);
    void roleOptionsPort.listRoleOptions().then((next) => {
      if (current) setOptions(next);
    }).catch(() => {
      if (current) setOptionsFailed(true);
    });
    return () => { current = false; };
  }, [mode, roleOptionsPort]);
  const merged = mergeRoleVisibilityOptions(options ?? [], codes);
  const normalizedCodes = normalizeRoleVisibilityCodes(codes);
  const optionByCode = new Map(merged.map((option) => [option.code.toLowerCase(), option] as const));
  const statusHint = optionsFailed
    ? labels.rolesLoadFailed
    : roleOptionsPort !== undefined && options === null
      ? labels.rolesLoading
      : roleOptionsPort === undefined && merged.length === 0
        ? labels.rolesUnavailable
        : null;
  const removeCode = (code: string): void => {
    onChange('restricted', normalizedCodes.filter((entry) => entry.toLowerCase() !== code.toLowerCase()));
  };
  return (
    <fieldset className="ea-form-field ea-role-visibility-field">
      <legend>{labels.groupLabel}</legend>
      <label className="ea-form-check">
        <input type="radio" name={radioName} checked={mode === 'all'} disabled={busy} onChange={() => onChange('all', [])} /> <span>{labels.allRoles}</span>
      </label>
      <label className="ea-form-check">
        <input type="radio" name={radioName} checked={mode === 'restricted'} disabled={busy} onChange={() => onChange('restricted', codes)} /> <span>{labels.restrictedRoles}</span>
      </label>
      {mode === 'all' ? <small>{labels.allRolesHint}</small> : (
        <>
          <small>{labels.restrictedRolesHint}</small>
          {statusHint !== null ? <small>{statusHint}</small> : null}
          {normalizedCodes.length > 0 ? (
            <div className="ea-role-visibility-tags">
              {normalizedCodes.map((code) => {
                const option = optionByCode.get(code.toLowerCase());
                const displayLabel = option === undefined ? code : roleVisibilityOptionLabel(option, labels.locale);
                const tagText = displayLabel === code ? code : `${displayLabel} (${code})`;
                return (
                  <span className="ea-role-visibility-tag" key={code}>
                    <span>{tagText}</span>
                    <button
                      type="button"
                      aria-label={formatRoleVisibilityMessage(labels.removeRole, { name: tagText })}
                      disabled={busy}
                      onClick={() => removeCode(code)}
                    >×</button>
                  </span>
                );
              })}
            </div>
          ) : <small>{labels.noRolesSelected}</small>}
          <button className="ea-button" type="button" disabled={busy} onClick={() => setPickerOpen(true)}>{labels.selectRoles}</button>
          {pickerOpen ? (
            <RoleVisibilityPickerDialog
              labels={labels}
              options={merged}
              initialCodes={normalizedCodes}
              busy={busy}
              statusHint={statusHint}
              onCancel={() => setPickerOpen(false)}
              onConfirm={(nextCodes) => { setPickerOpen(false); onChange('restricted', nextCodes); }}
            />
          ) : null}
        </>
      )}
    </fieldset>
  );
}

export interface RoleVisibilityPickerDialogProps {
  readonly labels: RoleVisibilityLabels;
  readonly options: readonly RoleVisibilityOption[];
  readonly initialCodes: readonly string[];
  readonly busy: boolean;
  readonly statusHint: string | null;
  readonly onCancel: () => void;
  readonly onConfirm: (codes: readonly string[]) => void;
}

/**
 * Popup selector over the IAM role directory: search by name (either
 * locale) or code, tick roles, then Confirm applies the temporary
 * selection. Cancel — button, ×, overlay click, or Escape — discards it.
 * Exported for hosts that need the popup without the surrounding field;
 * `RoleVisibilityField` composes it internally.
 */
export function RoleVisibilityPickerDialog({ labels, options, initialCodes, busy, statusHint, onCancel, onConfirm }: RoleVisibilityPickerDialogProps) {
  const titleId = useId();
  const dialogRef = useRef<HTMLElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const cancelRef = useRef(onCancel);
  cancelRef.current = onCancel;
  const [query, setQuery] = useState('');
  const [tempCodes, setTempCodes] = useState<readonly string[]>(() => normalizeRoleVisibilityCodes(initialCodes));
  // Capture-phase trap: a hosting drawer registers its own bubble-phase
  // Escape/Tab trap, so this popup claims Escape (close this popup only)
  // and Tab before the outer dialog can also react to them.
  useEffect(() => {
    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    searchRef.current?.focus();
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        cancelRef.current();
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
  const filtered = filterRoleVisibilityOptions(options, query);
  const tempSelected = new Set(tempCodes.map((code) => code.toLowerCase()));
  const toggleTemp = (code: string, checked: boolean): void => {
    setTempCodes(checked
      ? normalizeRoleVisibilityCodes([...tempCodes, code])
      : tempCodes.filter((entry) => entry.toLowerCase() !== code.toLowerCase()));
  };
  return (
    <div className="ea-overlay" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !busy) onCancel(); }}>
      <section ref={dialogRef} className="ea-modal ea-role-visibility-picker-dialog" role="dialog" aria-modal="true" aria-labelledby={titleId}>
        <header className="ea-modal-header">
          <h2 id={titleId}>{labels.selectRoles}</h2>
          <button className="ea-icon-button" type="button" aria-label={labels.close} disabled={busy} onClick={onCancel}>×</button>
        </header>
        <div className="ea-role-visibility-picker-body">
          <input
            ref={searchRef}
            className="ea-role-visibility-search"
            type="search"
            value={query}
            disabled={busy}
            placeholder={labels.searchRoles}
            aria-label={labels.searchRoles}
            onKeyDown={(event) => { if (event.key === 'Enter') event.preventDefault(); }}
            onChange={(event) => setQuery(event.currentTarget.value)}
          />
          <small>{formatRoleVisibilityMessage(labels.selectedCount, { count: tempSelected.size })}</small>
          {statusHint !== null ? <small>{statusHint}</small> : null}
          <div className="ea-role-visibility-picker-list">
            {filtered.map((option) => {
              const displayLabel = roleVisibilityOptionLabel(option, labels.locale);
              return (
                <label className="ea-form-check" key={option.code}>
                  <input
                    type="checkbox"
                    checked={tempSelected.has(option.code.toLowerCase())}
                    disabled={busy}
                    onChange={(event) => toggleTemp(option.code, event.currentTarget.checked)}
                  /> <span>{displayLabel === option.code ? option.code : `${displayLabel} (${option.code})`}</span>
                </label>
              );
            })}
            {options.length > 0 && filtered.length === 0 ? <small>{labels.searchNoResults}</small> : null}
            {options.length === 0 && statusHint === null ? <small>{labels.rolesUnavailable}</small> : null}
          </div>
        </div>
        <footer className="ea-drawer-footer">
          <button className="ea-button" type="button" disabled={busy} onClick={onCancel}>{labels.cancel}</button>
          <button className="ea-button is-primary" type="button" disabled={busy} onClick={() => onConfirm(normalizeRoleVisibilityCodes(tempCodes))}>{labels.confirmSelection}</button>
        </footer>
      </section>
    </div>
  );
}
