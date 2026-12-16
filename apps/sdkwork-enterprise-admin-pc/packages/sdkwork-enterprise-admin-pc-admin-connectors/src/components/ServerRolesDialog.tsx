import { useEffect, useId, useState, type FormEvent } from 'react';
import {
  roleVisibilityCodesForMode,
  roleVisibilityModeForCodes,
  validateRoleVisibilitySelection,
  type RoleOptionsPort,
  type RoleVisibilityMode,
} from '@sdkwork/enterprise-admin-pc-core';
import type { ConnectorsMessages } from '../i18n.ts';
import { connectorsErrorMessage } from '../connectorsErrors.ts';
import type { EnterpriseAdminConnectorsService, McpServer } from '../services/enterpriseAdminConnectorsService.ts';
import { AccessibleDialog } from './AccessibleDialog.tsx';
import { RoleVisibilityField } from '@sdkwork/enterprise-admin-pc-ui';
import { connectorsRoleVisibilityLabels } from './roleVisibilityLabels.ts';

/**
 * Row-level quick edit for one MCP server's visible roles: same picker as
 * the full form, plus the catalog policy state that decides whether the
 * grants actually take effect (grants are stored either way; enforcement
 * follows the tenant policy the operator controls in the visibility policy).
 */
export function ServerRolesDialog({ server, service, messages, busy, error, roleOptionsPort, onClose, onSubmit }: {
  readonly server: McpServer;
  readonly service: EnterpriseAdminConnectorsService;
  readonly messages: ConnectorsMessages;
  readonly busy: boolean;
  readonly error: string;
  readonly roleOptionsPort?: RoleOptionsPort;
  readonly onClose: () => void;
  readonly onSubmit: (codes: readonly string[]) => void;
}) {
  const titleId = useId();
  const [mode, setMode] = useState<RoleVisibilityMode>(() => roleVisibilityModeForCodes(server.allowedRoleCodes));
  const [codes, setCodes] = useState<readonly string[]>(server.allowedRoleCodes);
  const [formError, setFormError] = useState<string | null>(null);
  const [policyEnabled, setPolicyEnabled] = useState<boolean | null>(null);
  const [policyError, setPolicyError] = useState('');
  useEffect(() => {
    let current = true;
    void service.retrieveVisibilityPolicy().then((policy) => {
      if (current) setPolicyEnabled(policy.roleRestrictionEnabled);
    }).catch((reason: unknown) => {
      if (current) setPolicyError(connectorsErrorMessage(reason, messages));
    });
    return () => { current = false; };
  }, [messages, service]);
  const submit = (event: FormEvent): void => {
    event.preventDefault();
    if (validateRoleVisibilitySelection(mode, codes) === 'SELECTION_REQUIRED') { setFormError(messages.roleVisibilitySelectRequired); return; }
    if (validateRoleVisibilitySelection(mode, codes) === 'TOO_MANY_CODES') { setFormError(messages.validationFailed); return; }
    onSubmit(roleVisibilityCodesForMode(mode, codes));
  };
  const combinedError = formError ?? error;
  return (
    <AccessibleDialog
      className="ea-drawer ea-connectors-form-dialog"
      overlayClassName="ea-drawer-overlay"
      labelledBy={titleId}
      busy={busy}
      onClose={onClose}
    >
      <header className="ea-drawer-header">
        <div>
          <h2 id={titleId}>{messages.setVisibleRoles} · {server.name}</h2>
        </div>
        <button className="ea-icon-button" type="button" aria-label={messages.close} disabled={busy} onClick={onClose}>×</button>
      </header>
      <form className="ea-drawer-form" onSubmit={submit} aria-busy={busy}>
        <div className="ea-drawer-body">
          {policyEnabled === true ? <p className="ea-drawer-hint">{messages.roleVisibilityPolicyEnabled}</p> : null}
          {policyEnabled === false ? <p className="ea-drawer-hint">{messages.roleVisibilityPolicyDisabled}</p> : null}
          {policyEnabled === null && policyError.length === 0 ? <p className="ea-drawer-hint">{messages.visibilityLoading}</p> : null}
          {policyError.length > 0 ? <p className="ea-drawer-hint">{messages.visibilityFailed} {policyError}</p> : null}
          {combinedError.length > 0 ? <div className="ea-message is-error" role="alert"><p>{combinedError}</p></div> : null}
          <RoleVisibilityField
            mode={mode}
            codes={codes}
            busy={busy}
            labels={connectorsRoleVisibilityLabels(messages)}
            {...(roleOptionsPort === undefined ? {} : { roleOptionsPort })}
            onChange={(nextMode, nextCodes) => { setFormError(null); setMode(nextMode); setCodes(nextCodes); }}
          />
        </div>
        <footer className="ea-drawer-footer">
          <button className="ea-button" type="button" disabled={busy} onClick={onClose}>{messages.cancel}</button>
          <button className="ea-button is-primary" type="submit" disabled={busy}>{busy ? messages.saving : messages.save}</button>
        </footer>
      </form>
    </AccessibleDialog>
  );
}
