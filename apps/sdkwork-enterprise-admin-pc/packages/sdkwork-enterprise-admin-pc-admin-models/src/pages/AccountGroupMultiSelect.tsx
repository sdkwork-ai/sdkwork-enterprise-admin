import { useEffect, useId, useMemo, useRef, useState } from 'react';
import type { ModelsPageMessages } from '../i18n/index.ts';
import type {
  EnterpriseAdminAccountGroupType,
  EnterpriseAdminUpstreamAccountGroup,
} from '../services/enterpriseAdminModelGroupsService.ts';
import { formatSaleMultiplier } from '../services/saleMultiplierFormat.ts';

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

  useEffect(() => {
    if (!open) return undefined;
    const onPointerDown = (event: MouseEvent): void => {
      if (rootRef.current !== null && event.target instanceof Node && !rootRef.current.contains(event.target)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    return () => document.removeEventListener('mousedown', onPointerDown);
  }, [open]);

  const nameById = useMemo(
    () => new Map(options.map((group) => [group.id, `${group.groupName} ×${formatSaleMultiplier(group.saleMultiplier)}`])),
    [options],
  );
  const selectedNames = selectedIds.map((id) => nameById.get(id) ?? id);

  return (
    <>
      <span id={labelId}>{label} {required ? <em aria-hidden="true">*</em> : null}</span>
      <div
        className="ea-multi-select"
        ref={rootRef}
        onKeyDown={(event) => {
          if (event.key === 'Escape') {
            setOpen(false);
            triggerRef.current?.focus();
          }
        }}
      >
        <button
          ref={triggerRef}
          type="button"
          className={`ea-multi-select-trigger${selectedIds.length === 0 ? ' is-placeholder' : ''}`}
          aria-haspopup="listbox"
          aria-expanded={open}
          aria-controls={panelId}
          aria-labelledby={labelId}
          disabled={busy}
          onClick={() => setOpen((current) => !current)}
        >
          <span className="ea-multi-select-trigger-text">{selectedIds.length > 0 ? selectedNames.join(', ') : placeholder}</span>
          <span className={`ea-multi-select-chevron${open ? ' is-open' : ''}`} aria-hidden="true">▾</span>
        </button>
        {open ? (
          <div id={panelId} className="ea-multi-select-panel" role="listbox" aria-multiselectable="true" aria-labelledby={labelId}>
            {options.length > 0 ? options.map((option) => (
              <label key={option.id} className="ea-multi-select-option" role="option" aria-selected={selectedIds.includes(option.id)}>
                <input type="checkbox" checked={selectedIds.includes(option.id)} disabled={busy} onChange={(event) => onToggle(option.id, event.currentTarget.checked)} />
                <span>{option.groupName} ×{formatSaleMultiplier(option.saleMultiplier)} · {groupTypeLabel(option.groupType, messages)}</span>
                {option.isDefault ? <span className="ea-status-badge is-active">{messages.accountGroupDefaultBadge}</span> : null}
              </label>
            )) : <p className="ea-multi-select-empty">{emptyText}</p>}
          </div>
        ) : null}
      </div>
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
