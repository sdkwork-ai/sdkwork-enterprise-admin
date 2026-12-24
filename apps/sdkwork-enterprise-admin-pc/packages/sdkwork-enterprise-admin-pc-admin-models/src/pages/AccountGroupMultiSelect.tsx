import { useCallback, useId, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { ModelsPageMessages } from '../i18n/index.ts';
import type {
  EnterpriseAdminAccountGroupType,
  EnterpriseAdminUpstreamAccountGroup,
} from '../services/enterpriseAdminModelGroupsService.ts';
import { formatSaleMultiplier } from '../services/saleMultiplierFormat.ts';
import { useFloatingListbox } from './useFloatingListbox.ts';

function groupTypeLabel(type: EnterpriseAdminAccountGroupType, messages: ModelsPageMessages): string {
  const labels: Readonly<Record<EnterpriseAdminAccountGroupType, string>> = {
    mixed: messages.groupTypeMixed,
    llm: messages.groupTypeLlm,
    image: messages.groupTypeImage,
    video: messages.groupTypeVideo,
    audio: messages.groupTypeAudio,
    music: messages.groupTypeMusic,
    other: messages.groupTypeOther,
  };
  return labels[type];
}

/**
 * Searchless checkbox multi-select used by both the generic account editor and
 * the default-vendor editor. Selected ids stay controlled by the form; the
 * trigger shows every selected group and removable tags mirror the same set.
 *
 * The group pool is a many-to-many relation: no selection is treated as the
 * only valid option, and toggling never replaces the account's other groups.
 */
export function AccountGroupMultiSelect({
  options,
  selectedIds,
  busy,
  messages,
  label,
  placeholder,
  emptyText,
  required = true,
  onToggle,
}: {
  readonly options: readonly EnterpriseAdminUpstreamAccountGroup[];
  readonly selectedIds: readonly string[];
  readonly busy: boolean;
  readonly messages: ModelsPageMessages;
  readonly label: string;
  readonly placeholder: string;
  readonly emptyText: string;
  readonly required?: boolean;
  readonly onToggle: (groupId: string, checked: boolean) => void;
}) {
  const labelId = useId();
  const panelId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const close = useCallback((returnFocus: boolean): void => {
    setOpen(false);
    setQuery('');
    if (returnFocus) triggerRef.current?.focus();
  }, []);
  const { panelRef, style } = useFloatingListbox({ open, onClose: close, triggerRef, rootRef });

  const nameById = useMemo(
    () => new Map(options.map((group) => [group.id, `${group.groupName} ×${formatSaleMultiplier(group.saleMultiplier)}`])),
    [options],
  );
  const normalizedQuery = query.trim().toLowerCase();
  const visibleOptions = useMemo(() => {
    if (normalizedQuery.length === 0) return options;
    return options.filter((group) => (
      group.groupName.toLowerCase().includes(normalizedQuery)
      || group.groupCode.toLowerCase().includes(normalizedQuery)
      || groupTypeLabel(group.groupType, messages).toLowerCase().includes(normalizedQuery)
    ));
  }, [messages, normalizedQuery, options]);
  const selectedNames = selectedIds.map((id) => nameById.get(id) ?? id);

  return (
    <>
      <span id={labelId}>{label} {required ? <em aria-hidden="true">*</em> : null}</span>
      <div className="ea-multi-select" ref={rootRef}>
        <button
          ref={triggerRef}
          type="button"
          className={`ea-multi-select-trigger${selectedIds.length === 0 ? ' is-placeholder' : ''}`}
          aria-haspopup="listbox"
          aria-expanded={open}
          aria-controls={panelId}
          aria-labelledby={labelId}
          disabled={busy}
          onClick={() => {
            setQuery('');
            setOpen((current) => !current);
          }}
        >
          <span className="ea-multi-select-trigger-text">{selectedIds.length > 0 ? selectedNames.join(', ') : placeholder}</span>
          <span className={`ea-multi-select-chevron${open ? ' is-open' : ''}`} aria-hidden="true">▾</span>
        </button>
      </div>
      {open && style !== null ? createPortal(
        <div ref={panelRef} className="ea-multi-select-popover" style={style}>
          <input
            type="search"
            className="ea-multi-select-search"
            value={query}
            aria-label={messages.accountGroupSearchPlaceholder}
            placeholder={messages.accountGroupSearchPlaceholder}
            onChange={(event) => setQuery(event.target.value)}
          />
          <div id={panelId} className="ea-multi-select-list" role="listbox" aria-multiselectable="true" aria-labelledby={labelId}>
            {options.length === 0 ? (
              <p className="ea-multi-select-empty">{emptyText}</p>
            ) : visibleOptions.length === 0 ? (
              <p className="ea-multi-select-empty">{messages.accountGroupSearchEmpty}</p>
            ) : visibleOptions.map((option) => (
              <label key={option.id} className="ea-multi-select-option" role="option" aria-selected={selectedIds.includes(option.id)}>
                <input type="checkbox" checked={selectedIds.includes(option.id)} disabled={busy} onChange={(event) => onToggle(option.id, event.currentTarget.checked)} />
                <span>{option.groupName} ×{formatSaleMultiplier(option.saleMultiplier)} · {groupTypeLabel(option.groupType, messages)}</span>
                {option.isDefault ? <span className="ea-status-badge is-active">{messages.accountGroupDefaultBadge}</span> : null}
              </label>
            ))}
          </div>
        </div>,
        document.body,
      ) : null}
      {selectedIds.length > 0 ? (
        <div className="ea-multi-select-tags">
          {selectedIds.map((id) => (
            <span key={id} className="ea-multi-select-tag">
              <span>{nameById.get(id) ?? id}</span>
              <button
                type="button"
                aria-label={messages.defaultAccountsRemoveGroup.replace('{group}', nameById.get(id) ?? id)}
                disabled={busy}
                onClick={() => onToggle(id, false)}
              >
                ×
              </button>
            </span>
          ))}
        </div>
      ) : null}
    </>
  );
}
