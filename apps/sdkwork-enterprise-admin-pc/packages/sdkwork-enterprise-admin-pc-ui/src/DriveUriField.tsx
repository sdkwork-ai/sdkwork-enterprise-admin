import { useEffect, useId, useRef, useState } from 'react';
import {
  driveUriForNode,
  parseDriveUri,
  type DrivePickerNode,
  type DrivePickerPort,
  type DrivePickerSelection,
  type DrivePickerSpace,
} from '@sdkwork/enterprise-admin-pc-core';
import type { DriveUriFieldLabels } from './labels/drivePickerLabels.ts';

export interface DriveUriFieldProps {
  readonly labels: DriveUriFieldLabels;
  /** `file` accepts only file nodes; `folder` accepts only folder nodes. */
  readonly kind: 'file' | 'folder';
  /** Current `drive://spaces/{spaceId}/nodes/{nodeId}` locator, empty when unset. */
  readonly value: string;
  /** Host-known display name for `value`; resolved through the port when omitted. */
  readonly nodeName?: string | null;
  readonly required?: boolean;
  readonly disabled?: boolean;
  readonly pickerPort?: DrivePickerPort;
  readonly onChange: (selection: DrivePickerSelection | null) => void;
}

/**
 * Drive locator field: the operator picks a file or folder from the
 * Drive directory popup instead of hand-typing a `drive://` URI. The
 * current selection renders as a removable chip (localized name plus
 * locator); clearing empties the value. Without a picker port the field
 * fails closed with the unavailable hint, matching the role picker's
 * missing-directory behavior.
 */
export function DriveUriField({ labels, kind, value, nodeName, required = false, disabled = false, pickerPort, onChange }: DriveUriFieldProps) {
  const labelId = useId();
  const hintId = useId();
  const [pickerOpen, setPickerOpen] = useState(false);
  const [resolvedName, setResolvedName] = useState<string | null>(null);
  const parsed = parseDriveUri(value);
  const hasValue = parsed !== null;
  useEffect(() => {
    setResolvedName(null);
    if (parsed === null || nodeName !== undefined || pickerPort?.readNode === undefined) return;
    let current = true;
    void pickerPort.readNode(parsed.nodeId).then((node) => {
      if (current && node !== null) setResolvedName(node.name);
    }).catch(() => undefined);
    return () => { current = false; };
    // parsed is derived from value; re-resolve only when the locator changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value, nodeName, pickerPort]);
  const displayName = nodeName ?? resolvedName ?? value;
  const describedBy = [labels.hint !== undefined ? hintId : null].filter((entry) => entry !== null).join(' ');
  return (
    <div className="ea-form-field ea-drive-uri-field">
      <span id={labelId}>{labels.label}{required ? <em aria-hidden="true">*</em> : null}</span>
      {hasValue ? (
        <span className="ea-drive-uri-selected">
          <span className="ea-drive-uri-selected-name" title={displayName}>{displayName}</span>
          <small>{value}</small>
          <button
            className="ea-button"
            type="button"
            disabled={disabled || pickerPort === undefined}
            onClick={() => setPickerOpen(true)}
          >{labels.changeSelection}</button>
          <button
            className="ea-drive-uri-clear"
            type="button"
            aria-label={labels.clearSelection}
            disabled={disabled}
            onClick={() => onChange(null)}
          >×</button>
        </span>
      ) : (
        <button
          className="ea-button ea-drive-uri-select"
          type="button"
          {...(describedBy.length > 0 ? { 'aria-describedby': describedBy } : {})}
          disabled={disabled || pickerPort === undefined}
          onClick={() => setPickerOpen(true)}
        >{kind === 'file' ? labels.selectFile : labels.selectFolder}</button>
      )}
      {pickerPort === undefined ? <small>{labels.unavailable}</small> : null}
      {labels.hint !== undefined ? <small id={hintId}>{labels.hint}</small> : null}
      {pickerOpen && pickerPort !== undefined ? (
        <DrivePickerDialog
          labels={labels}
          kind={kind}
          pickerPort={pickerPort}
          initialUri={value}
          busy={disabled}
          onCancel={() => setPickerOpen(false)}
          onConfirm={(selection) => { setPickerOpen(false); onChange(selection); }}
        />
      ) : null}
    </div>
  );
}

export interface DrivePickerDialogProps {
  readonly labels: DriveUriFieldLabels;
  readonly kind: 'file' | 'folder';
  readonly pickerPort: DrivePickerPort;
  readonly initialUri: string;
  readonly busy?: boolean;
  readonly onCancel: () => void;
  readonly onConfirm: (selection: DrivePickerSelection) => void;
}

interface FolderCrumb {
  readonly id: string;
  readonly name: string;
}

/**
 * Browsable Drive directory popup: space switcher, breadcrumb folder
 * navigation, in-folder search, then Confirm returns the picked node as
 * a `drive://` locator (plus latest-version checksum/size for files
 * when the Drive port can supply them). Cancel discards the temporary
 * selection. Exported for hosts that need a standalone picker;
 * `DriveUriField` composes it internally.
 */
export function DrivePickerDialog({ labels, kind, pickerPort, initialUri, busy = false, onCancel, onConfirm }: DrivePickerDialogProps) {
  const titleId = useId();
  const dialogRef = useRef<HTMLElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const cancelRef = useRef(onCancel);
  cancelRef.current = onCancel;
  const [spaces, setSpaces] = useState<readonly DrivePickerSpace[] | null>(null);
  const [spaceId, setSpaceId] = useState<string | null>(null);
  const [stack, setStack] = useState<readonly FolderCrumb[]>([]);
  const [nodes, setNodes] = useState<readonly DrivePickerNode[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState<DrivePickerNode | null>(null);
  const [confirming, setConfirming] = useState(false);

  // Capture-phase trap: the hosting drawer registers its own bubble-phase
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

  useEffect(() => {
    let current = true;
    void pickerPort.listSpaces().then((next) => {
      if (!current) return;
      setSpaces(next);
      const initial = parseDriveUri(initialUri);
      const preferred = initial !== null && next.some((space) => space.id === initial.spaceId)
        ? initial.spaceId
        : next[0]?.id ?? null;
      setSpaceId(preferred);
    }).catch(() => {
      if (current) {
        setSpaces([]);
        setFailed(true);
        setLoading(false);
      }
    });
    return () => { current = false; };
    // Seed the initial space once, when the popup opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pickerPort]);

  useEffect(() => {
    if (spaceId === null) return;
    let current = true;
    setLoading(true);
    setFailed(false);
    const parentNodeId = stack[stack.length - 1]?.id ?? null;
    void pickerPort.listNodes(spaceId, parentNodeId).then((next) => {
      if (!current) return;
      setNodes(next);
      setLoading(false);
    }).catch(() => {
      if (!current) return;
      setNodes(null);
      setFailed(true);
      setLoading(false);
    });
    return () => { current = false; };
  }, [pickerPort, spaceId, stack, reloadKey]);

  const currentFolder = stack[stack.length - 1] ?? null;
  const visibleNodes = (nodes ?? []).filter((node) =>
    query.trim().length === 0 || node.name.toLowerCase().includes(query.trim().toLowerCase()));
  const isSelectable = (node: DrivePickerNode): boolean => kind === 'file' ? node.kind === 'file' : node.kind === 'folder';

  const confirmSelection = async (preferCurrentFolder = false): Promise<void> => {
    if (spaceId === null || confirming) return;
    let base: DrivePickerSelection | null = null;
    if (!preferCurrentFolder && selected !== null && isSelectable(selected)) {
      base = {
        uri: driveUriForNode(spaceId, selected.id),
        spaceId,
        nodeId: selected.id,
        name: selected.name,
        kind: selected.kind === 'file' ? 'file' : 'folder',
        ...(selected.sizeBytes !== undefined ? { sizeBytes: selected.sizeBytes } : {}),
      };
    } else if (kind === 'folder' && currentFolder !== null) {
      base = {
        uri: driveUriForNode(spaceId, currentFolder.id),
        spaceId,
        nodeId: currentFolder.id,
        name: currentFolder.name,
        kind: 'folder',
      };
    }
    if (base === null) return;
    if (base.kind === 'file' && pickerPort.readNodeChecksum !== undefined) {
      setConfirming(true);
      try {
        const extra = await pickerPort.readNodeChecksum(base.nodeId);
        if (extra !== null) {
          base = {
            ...base,
            ...(extra.checksumSha256 !== undefined ? { checksumSha256: extra.checksumSha256 } : {}),
            ...(extra.sizeBytes !== undefined ? { sizeBytes: extra.sizeBytes } : {}),
          };
        }
      } catch {
        // Checksum enrichment is best-effort; the locator stays valid.
      } finally {
        setConfirming(false);
      }
    }
    onConfirm(base);
  };

  return (
    <div className="ea-overlay" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !busy) onCancel(); }}>
      <section ref={dialogRef} className="ea-modal ea-drive-picker-dialog" role="dialog" aria-modal="true" aria-labelledby={titleId}>
        <header className="ea-modal-header">
          <h2 id={titleId}>{kind === 'file' ? labels.pickerTitleFile : labels.pickerTitleFolder}</h2>
          <button className="ea-icon-button" type="button" aria-label={labels.close} disabled={busy} onClick={onCancel}>×</button>
        </header>
        <div className="ea-drive-picker-body">
          {spaces !== null && spaces.length > 1 ? (
            <label className="ea-form-field">
              <span>{labels.spacesLabel}</span>
              <select
                value={spaceId ?? ''}
                disabled={busy}
                onChange={(event) => { setSpaceId(event.target.value); setStack([]); setSelected(null); setQuery(''); }}
              >
                {spaces.map((space) => <option key={space.id} value={space.id}>{space.displayName}</option>)}
              </select>
            </label>
          ) : null}
          <input
            ref={searchRef}
            className="ea-drive-picker-search"
            type="search"
            value={query}
            disabled={busy}
            placeholder={labels.searchPlaceholder}
            aria-label={labels.searchPlaceholder}
            onKeyDown={(event) => { if (event.key === 'Enter') event.preventDefault(); }}
            onChange={(event) => setQuery(event.currentTarget.value)}
          />
          <nav className="ea-drive-picker-crumbs" aria-label={labels.rootCrumb}>
            <button
              className="ea-text-button ea-drive-picker-crumb"
              type="button"
              disabled={busy}
              aria-current={currentFolder === null ? 'true' : undefined}
              onClick={() => { setStack([]); setSelected(null); }}
            >{labels.rootCrumb}</button>
            {stack.map((crumb, index) => (
              <span key={crumb.id} className="ea-drive-picker-crumb-wrap">
                <span aria-hidden="true">›</span>
                <button
                  className="ea-text-button ea-drive-picker-crumb"
                  type="button"
                  disabled={busy}
                  aria-current={index === stack.length - 1 ? 'true' : undefined}
                  onClick={() => { setStack(stack.slice(0, index + 1)); setSelected(null); }}
                >{crumb.name}</button>
              </span>
            ))}
          </nav>
          {failed ? (
            <div className="ea-drive-picker-state">
              <small role="alert">{labels.loadFailed}</small>
              <button className="ea-button" type="button" disabled={busy} onClick={() => setReloadKey((key) => key + 1)}>{labels.retry}</button>
            </div>
          ) : loading ? (
            <small role="status">{labels.loading}</small>
          ) : spaces !== null && spaces.length === 0 ? (
            <small>{labels.noSpaces}</small>
          ) : (
            <div className="ea-drive-picker-list">
              {visibleNodes.map((node) => {
                const selectable = isSelectable(node);
                const isFolder = node.kind === 'folder';
                return (
                  <div
                    key={node.id}
                    className={`ea-drive-picker-row${selected?.id === node.id ? ' is-selected' : ''}${selectable ? '' : ' is-unselectable'}`}
                  >
                    <button
                      className="ea-drive-picker-row-main"
                      type="button"
                      disabled={busy || (kind === 'folder' && !isFolder)}
                      aria-pressed={selectable ? selected?.id === node.id : undefined}
                      onClick={() => {
                        if (isFolder) {
                          setStack([...stack, { id: node.id, name: node.name }]);
                          setSelected(null);
                          setQuery('');
                        } else if (selectable) {
                          setSelected(node);
                        }
                      }}
                    >
                      <span aria-hidden="true">{isFolder ? '📁' : '📄'}</span>
                      <span className="ea-drive-picker-row-name">{node.name}</span>
                      {isFolder ? <span aria-hidden="true">›</span> : null}
                    </button>
                    {kind === 'folder' && isFolder ? (
                      <button
                        className="ea-drive-picker-row-select"
                        type="button"
                        disabled={busy}
                        aria-pressed={selected?.id === node.id}
                        onClick={() => setSelected(node)}
                      >{labels.selectFolder}</button>
                    ) : null}
                    {node.sizeBytes !== undefined ? <small>{node.sizeBytes} B</small> : null}
                  </div>
                );
              })}
              {visibleNodes.length === 0 ? <small className="ea-drive-picker-empty">{labels.emptyFolder}</small> : null}
            </div>
          )}
        </div>
        <footer className="ea-drawer-footer">
          {kind === 'folder' && currentFolder !== null ? (
            <button
              className="ea-button ea-drive-picker-current"
              type="button"
              disabled={busy || confirming}
              onClick={() => { void confirmSelection(true); }}
            >{labels.useCurrentFolder}</button>
          ) : null}
          <button className="ea-button" type="button" disabled={busy} onClick={onCancel}>{labels.cancel}</button>
          <button
            className="ea-button is-primary"
            type="button"
            disabled={busy || confirming || (selected === null || !isSelectable(selected))}
            onClick={() => { void confirmSelection(); }}
          >{labels.confirmSelection}</button>
        </footer>
      </section>
    </div>
  );
}
