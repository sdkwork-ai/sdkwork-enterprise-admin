import { useEffect, useId, useState } from 'react';
import {
  mergeRoleVisibilityOptions,
  normalizeRoleVisibilityCodes,
  type RoleOptionsPort,
  type RoleVisibilityMode,
  type RoleVisibilityOption,
} from '@sdkwork/enterprise-admin-pc-core';
import type { ConnectorsMessages } from '../i18n.ts';

/**
 * Role-visibility picker shared by the MCP server form, the featured-shelf
 * form, and the row-level quick-edit dialog: pick "all roles" or tick roles
 * from the injected IAM directory. Codes are never typed by hand; stored
 * codes the directory no longer returns stay listed (checked) so they can
 * be removed explicitly instead of disappearing silently.
 */
export function RoleVisibilityField({ mode, codes, busy, messages, roleOptionsPort, onChange }: {
  readonly mode: RoleVisibilityMode;
  readonly codes: readonly string[];
  readonly busy: boolean;
  readonly messages: ConnectorsMessages;
  readonly roleOptionsPort?: RoleOptionsPort;
  readonly onChange: (mode: RoleVisibilityMode, codes: readonly string[]) => void;
}) {
  const radioName = useId();
  const [options, setOptions] = useState<readonly RoleVisibilityOption[] | null>(null);
  const [optionsFailed, setOptionsFailed] = useState(false);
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
  const selected = new Set(normalizeRoleVisibilityCodes(codes).map((code) => code.toLowerCase()));
  const toggle = (code: string, checked: boolean): void => {
    const next = checked
      ? normalizeRoleVisibilityCodes([...codes, code])
      : codes.filter((entry) => entry.toLowerCase() !== code.toLowerCase());
    onChange('restricted', next);
  };
  return (
    <fieldset className="ea-form-field ea-role-visibility-field">
      <legend>{messages.allowedRoles}</legend>
      <label className="ea-form-check">
        <input type="radio" name={radioName} checked={mode === 'all'} disabled={busy} onChange={() => onChange('all', [])} /> <span>{messages.roleVisibilityAll}</span>
      </label>
      <label className="ea-form-check">
        <input type="radio" name={radioName} checked={mode === 'restricted'} disabled={busy} onChange={() => onChange('restricted', codes)} /> <span>{messages.roleVisibilityRestricted}</span>
      </label>
      {mode === 'all' ? <small>{messages.roleVisibilityAllHint}</small> : (
        <>
          <small>{messages.roleVisibilityRestrictedHint}</small>
          {roleOptionsPort !== undefined && options === null && !optionsFailed ? <small>{messages.roleVisibilityRolesLoading}</small> : null}
          {optionsFailed ? <small>{messages.roleVisibilityRolesLoadFailed}</small> : null}
          {roleOptionsPort === undefined && merged.length === 0 ? <small>{messages.roleVisibilityRolesUnavailable}</small> : null}
          {merged.map((option) => (
            <label className="ea-form-check" key={option.code}>
              <input
                type="checkbox"
                checked={selected.has(option.code.toLowerCase())}
                disabled={busy}
                onChange={(event) => toggle(option.code, event.currentTarget.checked)}
              /> <span>{option.label === option.code ? option.code : `${option.label} (${option.code})`}</span>
            </label>
          ))}
        </>
      )}
    </fieldset>
  );
}
