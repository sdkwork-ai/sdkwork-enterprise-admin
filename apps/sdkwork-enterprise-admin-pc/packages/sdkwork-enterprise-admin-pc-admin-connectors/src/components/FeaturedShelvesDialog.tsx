import { useEffect, useId, useState, type FormEvent } from 'react';
import type {
  EnterpriseAdminConnectorsService,
  McpFeaturedShelf,
  McpFeaturedShelfUpsertCommand,
  McpServer,
} from '../services/enterpriseAdminConnectorsService.ts';
import {
  roleVisibilityCodesForMode,
  roleVisibilityModeForCodes,
  validateRoleVisibilitySelection,
  type RoleOptionsPort,
  type RoleVisibilityMode,
} from '@sdkwork/enterprise-admin-pc-core';
import type { ConnectorsMessages } from '../i18n.ts';
import { connectorsErrorMessage } from '../connectorsErrors.ts';
import { AccessibleDialog } from './AccessibleDialog.tsx';
import { RoleVisibilityField } from '@sdkwork/enterprise-admin-pc-ui';
import { connectorsRoleVisibilityLabels } from './roleVisibilityLabels.ts';

interface FeaturedShelvesDialogProps {
  readonly service: EnterpriseAdminConnectorsService;
  readonly messages: ConnectorsMessages;
  readonly busy: boolean;
  readonly onClose: () => void;
  readonly onCreate: () => void;
  readonly onEdit: (shelf: McpFeaturedShelf) => void;
  readonly onDelete: (shelf: McpFeaturedShelf) => void;
  readonly onImportPublic?: () => void;
}

export function FeaturedShelvesDialog({ service, messages, busy, onClose, onCreate, onEdit, onDelete, onImportPublic }: FeaturedShelvesDialogProps) {
  const titleId = useId();
  const [shelves, setShelves] = useState<readonly McpFeaturedShelf[] | null>(null);
  const [loadError, setLoadError] = useState('');
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    let current = true;
    setShelves(null);
    setLoadError('');
    void service.listFeaturedShelves().then((next) => {
      if (current) setShelves(next);
    }).catch((reason: unknown) => {
      if (current) setLoadError(connectorsErrorMessage(reason, messages));
    });
    return () => { current = false; };
  }, [messages, revision, service]);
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
          <h2 id={titleId}>{messages.manageFeaturedShelves}</h2>
        </div>
        <button className="ea-icon-button" type="button" aria-label={messages.close} disabled={busy} onClick={onClose}>×</button>
      </header>
      <div className="ea-drawer-body">
        <p className="ea-drawer-hint">{messages.shelfFormHint}</p>
        <div className="ea-page-actions">
          <button className="ea-button is-primary" type="button" disabled={busy} onClick={onCreate}>+ {messages.createFeaturedShelf}</button>
          {onImportPublic === undefined ? null : (
            <button className="ea-button" type="button" disabled={busy} onClick={onImportPublic}>{messages.importFromPublicMarket}</button>
          )}
        </div>
        {loadError.length > 0 ? (
          <div className="ea-message is-error" role="alert">
            <p>{messages.loadFailed} {loadError}</p>
            <button className="ea-text-button" type="button" onClick={() => setRevision((value) => value + 1)}>{messages.retry}</button>
          </div>
        ) : shelves === null ? (
          <p className="ea-connectors-muted">{messages.loading}</p>
        ) : shelves.length === 0 ? (
          <p className="ea-connectors-muted">{messages.emptyShelves}</p>
        ) : (
          <div className="ea-table-scroll">
            <table className="ea-table ea-connectors-featured-shelves-table" aria-label={messages.manageFeaturedShelves}>
              <thead>
                <tr>
                  <th scope="col">{messages.shelfTitle}</th>
                  <th scope="col">{messages.shelfCode}</th>
                  <th scope="col">{messages.shelfKind}</th>
                  <th scope="col">{messages.actions}</th>
                </tr>
              </thead>
              <tbody>
                {shelves.map((shelf) => (
                  <tr key={shelf.shelfCode}>
                    <td><span className="ea-table-title">{shelf.title}</span></td>
                    <td>{shelf.shelfCode}</td>
                    <td>{shelf.kind === 'item' ? messages.shelfKindItem : messages.shelfKindCollection}</td>
                    <td className="ea-action-cell">
                      <button type="button" disabled={busy} onClick={() => onEdit(shelf)}>{messages.edit}</button>
                      <button type="button" className="is-danger" disabled={busy} onClick={() => onDelete(shelf)}>{messages.delete}</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
      <footer className="ea-drawer-footer">
        <button className="ea-button" type="button" disabled={busy} onClick={onClose}>{messages.close}</button>
      </footer>
    </AccessibleDialog>
  );
}

interface ShelfMemberFormValue {
  readonly itemKey: string;
  readonly installWithCollection: boolean;
}

interface FeaturedShelfFormDialogProps {
  readonly shelf: McpFeaturedShelf | null;
  readonly service: EnterpriseAdminConnectorsService;
  readonly messages: ConnectorsMessages;
  readonly busy: boolean;
  readonly error: string;
  readonly roleOptionsPort?: RoleOptionsPort;
  readonly onClose: () => void;
  readonly onSubmit: (command: McpFeaturedShelfUpsertCommand) => void;
}

export function FeaturedShelfFormDialog({ shelf, service, messages, busy, error, roleOptionsPort, onClose, onSubmit }: FeaturedShelfFormDialogProps) {
  const titleId = useId();
  const editing = shelf !== null;
  const [shelfCode, setShelfCode] = useState(shelf?.shelfCode ?? '');
  const [kind, setKind] = useState<'item' | 'collection'>(shelf?.kind ?? 'collection');
  const [title, setTitle] = useState(shelf?.title ?? '');
  const [description, setDescription] = useState(shelf?.description ?? '');
  const [artworkUrl, setArtworkUrl] = useState(shelf?.artworkUrl ?? '');
  const [sortOrder, setSortOrder] = useState(shelf !== null ? String(shelf.sortOrder) : '');
  const [visibility, setVisibility] = useState(shelf?.visibility ?? 'organization');
  const [allowedRoleCodes, setAllowedRoleCodes] = useState<readonly string[]>(shelf?.allowedRoleCodes ?? []);
  const [roleVisibilityMode, setRoleVisibilityMode] = useState<RoleVisibilityMode>(() => roleVisibilityModeForCodes(shelf?.allowedRoleCodes));
  const [members, setMembers] = useState<readonly ShelfMemberFormValue[]>(
    shelf !== null && shelf.items.length > 0
      ? shelf.items.map((item) => ({ itemKey: item.itemKey, installWithCollection: item.installWithCollection }))
      : [{ itemKey: '', installWithCollection: true }],
  );
  const [options, setOptions] = useState<readonly McpServer[] | null>(null);
  const [optionsError, setOptionsError] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  useEffect(() => {
    let current = true;
    void (async (): Promise<void> => {
      try {
        const collected: McpServer[] = [];
        for (let page = 1; page <= 5; page += 1) {
          const result = await service.listServers({ page, pageSize: 200 });
          collected.push(...result.items);
          if (collected.length >= result.total || result.items.length === 0) break;
        }
        if (current) setOptions(collected);
      } catch (reason) {
        if (current) setOptionsError(connectorsErrorMessage(reason, messages));
      }
    })();
    return () => { current = false; };
  }, [messages, service]);
  const submit = (event: FormEvent): void => {
    event.preventDefault();
    const code = shelfCode.trim();
    if (editing) {
      if (code.length === 0) { setFormError(messages.requiredShelfCode); return; }
      if (!/^[a-z0-9][a-z0-9_-]{0,127}$/u.test(code)) { setFormError(messages.invalidShelfCode); return; }
    }
    if (title.trim().length === 0) { setFormError(messages.requiredShelfTitle); return; }
    if (members.length === 0 || members.some((member) => member.itemKey.length === 0)) { setFormError(messages.requiredShelfMember); return; }
    if (kind === 'item' && members.length !== 1) { setFormError(messages.itemShelfSingleMember); return; }
    if (validateRoleVisibilitySelection(roleVisibilityMode, allowedRoleCodes) === 'SELECTION_REQUIRED') { setFormError(messages.roleVisibilitySelectRequired); return; }
    if (validateRoleVisibilitySelection(roleVisibilityMode, allowedRoleCodes) === 'TOO_MANY_CODES') { setFormError(messages.validationFailed); return; }
    onSubmit({
      ...(editing && shelf !== null ? { shelfCode: code, previousShelfCode: shelf.shelfCode } : {}),
      kind,
      title: title.trim(),
      ...(description.trim().length > 0 ? { description: description.trim() } : {}),
      ...(artworkUrl.trim().length > 0 ? { artworkUrl: artworkUrl.trim() } : {}),
      ...(sortOrder.trim().length > 0 ? { sortOrder: Number(sortOrder.trim()) } : {}),
      visibility,
      allowedRoleCodes: roleVisibilityCodesForMode(roleVisibilityMode, allowedRoleCodes),
      members: members.map((member, index) => ({
        itemKey: member.itemKey,
        sortOrder: index,
        installWithCollection: member.installWithCollection,
      })),
    });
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
          <h2 id={titleId}>{editing ? messages.editFeaturedShelf : messages.createFeaturedShelf}</h2>
        </div>
        <button className="ea-icon-button" type="button" aria-label={messages.close} disabled={busy} onClick={onClose}>×</button>
      </header>
      <form className="ea-drawer-form" onSubmit={submit} aria-busy={busy}>
        <div className="ea-drawer-body">
          <p className="ea-drawer-hint">{messages.shelfFormHint}</p>
          {combinedError.length > 0 ? <div className="ea-message is-error" role="alert"><p>{combinedError}</p></div> : null}
          <label className="ea-form-field">
            <span>{messages.shelfTitle}</span>
            <input value={title} disabled={busy} onChange={(event) => { setFormError(null); setTitle(event.target.value); }} />
          </label>
          {editing ? (
            <label className="ea-form-field">
              <span>{messages.shelfCode}</span>
              <input value={shelfCode} maxLength={128} disabled={busy} onChange={(event) => { setFormError(null); setShelfCode(event.target.value); }} />
              <small>{messages.shelfCodeHint}</small>
            </label>
          ) : null}
          <label className="ea-form-field">
            <span>{messages.shelfDescription}</span>
            <textarea value={description} rows={3} disabled={busy} onChange={(event) => setDescription(event.target.value)} />
          </label>
          <div className="ea-form-grid">
            <label className="ea-form-field">
              <span>{messages.shelfKind}</span>
              <select value={kind} disabled={busy} onChange={(event) => setKind(event.target.value as 'item' | 'collection')}>
                <option value="collection">{messages.shelfKindCollection}</option>
                <option value="item">{messages.shelfKindItem}</option>
              </select>
            </label>
            <label className="ea-form-field">
              <span>{messages.shelfSortOrder}</span>
              <input value={sortOrder} inputMode="numeric" disabled={busy} onChange={(event) => setSortOrder(event.target.value)} />
            </label>
          </div>
          <div className="ea-form-grid">
            <label className="ea-form-field">
              <span>{messages.visibility}</span>
              <select value={visibility} disabled={busy} onChange={(event) => setVisibility(event.target.value)}>
                <option value="private">{messages.visibilityPrivate}</option>
                <option value="tenant">{messages.visibilityTenant}</option>
                <option value="organization">{messages.visibilityOrganization}</option>
                <option value="public">{messages.visibilityPublic}</option>
              </select>
            </label>
            <label className="ea-form-field">
              <span>{messages.shelfArtworkUrl}</span>
              <input value={artworkUrl} disabled={busy} onChange={(event) => setArtworkUrl(event.target.value)} />
            </label>
          </div>
          <RoleVisibilityField
            mode={roleVisibilityMode}
            codes={allowedRoleCodes}
            busy={busy}
            labels={connectorsRoleVisibilityLabels(messages)}
            {...(roleOptionsPort === undefined ? {} : { roleOptionsPort })}
            onChange={(mode, codes) => { setFormError(null); setRoleVisibilityMode(mode); setAllowedRoleCodes(codes); }}
          />
          <h3>{messages.shelfMembers}</h3>
          {options === null ? (
            <p className="ea-connectors-muted">{optionsError.length > 0 ? optionsError : messages.shelfMembersLoading}</p>
          ) : null}
          {members.map((member, index) => (
            <div key={index}>
              <label className="ea-form-field">
                <span>{messages.shelfMemberKey}</span>
                <select
                  value={member.itemKey}
                  disabled={busy || options === null}
                  onChange={(event) => {
                    setFormError(null);
                    setMembers((current) => current.map((entry, entryIndex) => (entryIndex === index ? { ...entry, itemKey: event.target.value } : entry)));
                  }}
                >
                  <option value="">{''}</option>
                  {(options ?? []).map((entry) => (
                    <option key={entry.id} value={entry.serverKey}>{entry.name} · {entry.serverKey}</option>
                  ))}
                </select>
              </label>
              <label className="ea-connectors-tool-toggle">
                <input
                  type="checkbox"
                  checked={member.installWithCollection}
                  disabled={busy}
                  onChange={(event) => setMembers((current) => current.map((entry, entryIndex) => (entryIndex === index ? { ...entry, installWithCollection: event.currentTarget.checked } : entry)))}
                />
                <span>{messages.shelfInstallWithCollection}</span>
              </label>
              {members.length > 1 ? (
                <button className="ea-text-button" type="button" disabled={busy} onClick={() => setMembers((current) => current.filter((_, entryIndex) => entryIndex !== index))}>{messages.removeShelfMember}</button>
              ) : null}
            </div>
          ))}
          <button className="ea-button" type="button" disabled={busy} onClick={() => setMembers((current) => [...current, { itemKey: '', installWithCollection: true }])}>+ {messages.addShelfMember}</button>
        </div>
        <footer className="ea-drawer-footer">
          <button className="ea-button" type="button" disabled={busy} onClick={onClose}>{messages.cancel}</button>
          <button className="ea-button is-primary" type="submit" disabled={busy}>{busy ? messages.saving : messages.save}</button>
        </footer>
      </form>
    </AccessibleDialog>
  );
}

export function McpVisibilityPolicyDialog({ service, messages, busy, error, onClose, onSubmit }: {
  readonly service: EnterpriseAdminConnectorsService;
  readonly messages: ConnectorsMessages;
  readonly busy: boolean;
  readonly error: string;
  readonly onClose: () => void;
  readonly onSubmit: (enabled: boolean) => void;
}) {
  const titleId = useId();
  const [enabled, setEnabled] = useState<boolean | null>(null);
  const [loadError, setLoadError] = useState('');
  useEffect(() => {
    let current = true;
    void service.retrieveVisibilityPolicy().then((policy) => {
      if (current) setEnabled(policy.roleRestrictionEnabled);
    }).catch((reason: unknown) => {
      if (current) setLoadError(connectorsErrorMessage(reason, messages));
    });
    return () => { current = false; };
  }, [messages, service]);
  const submit = (event: FormEvent): void => {
    event.preventDefault();
    if (enabled !== null) onSubmit(enabled);
  };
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
          <h2 id={titleId}>{messages.visibilityPolicyTitle}</h2>
        </div>
        <button className="ea-icon-button" type="button" aria-label={messages.close} disabled={busy} onClick={onClose}>×</button>
      </header>
      <form className="ea-drawer-form" onSubmit={submit} aria-busy={busy}>
        <div className="ea-drawer-body">
          <p className="ea-drawer-hint">{messages.visibilityPolicyHint}</p>
          {error.length > 0 ? <div className="ea-message is-error" role="alert"><p>{error}</p></div> : null}
          {loadError.length > 0 ? <div className="ea-message is-error" role="alert"><p>{messages.visibilityFailed} {loadError}</p></div> : null}
          {enabled === null && loadError.length === 0 ? (
            <p className="ea-connectors-muted">{messages.visibilityLoading}</p>
          ) : (
            <label className="ea-connectors-tool-toggle">
              <input type="checkbox" checked={enabled ?? false} disabled={busy} onChange={(event) => setEnabled(event.currentTarget.checked)} />
              <span>{messages.roleRestrictionEnabled}</span>
            </label>
          )}
        </div>
        <footer className="ea-drawer-footer">
          <button className="ea-button" type="button" disabled={busy} onClick={onClose}>{messages.cancel}</button>
          <button className="ea-button is-primary" type="submit" disabled={busy || enabled === null}>{busy ? messages.saving : messages.save}</button>
        </footer>
      </form>
    </AccessibleDialog>
  );
}

export function McpBulkConfirmDialog({ title, hint, busy, error, messages, onClose, onConfirm }: {
  readonly title: string;
  readonly hint: string;
  readonly busy: boolean;
  readonly error: string;
  readonly messages: ConnectorsMessages;
  readonly onClose: () => void;
  readonly onConfirm: () => void;
}) {
  const titleId = useId();
  const descriptionId = useId();
  return (
    <AccessibleDialog
      role="alertdialog"
      className="ea-confirm-dialog"
      labelledBy={titleId}
      describedBy={descriptionId}
      busy={busy}
      onClose={onClose}
    >
      <h2 id={titleId}>{title}</h2>
      <p id={descriptionId}>{hint}</p>
      {error.length > 0 ? <div className="ea-message is-error" role="alert"><p>{error}</p></div> : null}
      <div className="ea-confirm-actions">
        <button className="ea-button" type="button" disabled={busy} onClick={onClose}>{messages.cancel}</button>
        <button className="ea-button is-danger" type="button" disabled={busy} onClick={onConfirm}>{busy ? messages.saving : messages.save}</button>
      </div>
    </AccessibleDialog>
  );
}
