import { useCallback, useEffect, useId, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import { AccessibleDialog } from '../components/AccessibleDialog.tsx';
import { openPlatformMessagesFor, type IamLocale } from '../i18n.ts';
import { commerceErrorMessage, formatCommerceDateTime, formatCommerceMessage } from '../commerceView.ts';
import type {
  EnterpriseAdminIamCommerceService,
  IamApiKey,
  IamApiKeySecret,
  IamInstallation,
  IamOauthClient,
} from '../services/enterpriseAdminIamCommerceService.ts';
import type { IamPageResult } from '../services/enterpriseAdminIamService.ts';

export interface OpenPlatformPageProps {
  readonly service: EnterpriseAdminIamCommerceService;
  readonly locale: IamLocale;
}

type OpenPlatformTab = 'clients' | 'keys' | 'installations';
type NoticeKey = 'clientCreated' | 'clientDeleted' | 'apiKeyCreated' | 'apiKeyRotated' | 'keyRevoked' | 'keyRotated';
type DialogState =
  | { readonly kind: 'createClient' }
  | { readonly kind: 'deleteClient'; readonly client: IamOauthClient }
  | { readonly kind: 'createKey' }
  | { readonly kind: 'revokeKey'; readonly key: IamApiKey }
  | { readonly kind: 'rotateKey'; readonly key: IamApiKey }
  | null;

const PAGE_SIZE = 8;
const TABS: readonly OpenPlatformTab[] = ['clients', 'keys', 'installations'];

export function OpenPlatformPage({ service, locale }: OpenPlatformPageProps) {
  const messages = openPlatformMessagesFor(locale);
  const [activeTab, setActiveTab] = useState<OpenPlatformTab>('clients');
  const [clients, setClients] = useState<IamPageResult<IamOauthClient> | null>(null);
  const [clientsLoading, setClientsLoading] = useState(true);
  const [clientsError, setClientsError] = useState<unknown>(null);
  const [clientsPage, setClientsPage] = useState(1);
  const [clientsRevision, setClientsRevision] = useState(0);
  const [keys, setKeys] = useState<IamPageResult<IamApiKey> | null>(null);
  const [keysLoading, setKeysLoading] = useState(false);
  const [keysError, setKeysError] = useState<unknown>(null);
  const [keysPage, setKeysPage] = useState(1);
  const [keysRevision, setKeysRevision] = useState(0);
  const [installations, setInstallations] = useState<IamPageResult<IamInstallation> | null>(null);
  const [installationsLoading, setInstallationsLoading] = useState(false);
  const [installationsError, setInstallationsError] = useState<unknown>(null);
  const [installationsPage, setInstallationsPage] = useState(1);
  const [installationsRevision, setInstallationsRevision] = useState(0);
  const [dialog, setDialog] = useState<DialogState>(null);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<unknown>(null);
  const [notice, setNotice] = useState<{ readonly key: NoticeKey; readonly secret: IamApiKeySecret | null } | null>(null);
  const [integrationId, setIntegrationId] = useState('');
  const [providerCode, setProviderCode] = useState('');
  const [clientCode, setClientCode] = useState('');
  const [clientDisplayName, setClientDisplayName] = useState('');
  const [providerClientId, setProviderClientId] = useState('');
  const [providerTenantId, setProviderTenantId] = useState('');
  const [keyName, setKeyName] = useState('');
  const [keyAppId, setKeyAppId] = useState('');
  const [keyScope, setKeyScope] = useState('');
  const clientsRequest = useRef(0);
  const keysRequest = useRef(0);
  const installationsRequest = useRef(0);
  const baseId = useId();
  const clientTitleId = `${baseId}-client-title`;
  const createKeyTitleId = `${baseId}-create-key-title`;
  const confirmTitleId = `${baseId}-confirm-title`;

  useEffect(() => {
    if (activeTab !== 'clients') return;
    const request = ++clientsRequest.current;
    setClientsLoading(true);
    setClientsError(null);
    void service.listOauthClients({ page: clientsPage, pageSize: PAGE_SIZE }).then((next) => {
      if (request !== clientsRequest.current) return;
      setClients(next);
      const lastPage = Math.max(1, Math.ceil(next.total / next.pageSize));
      if (clientsPage > lastPage) setClientsPage(lastPage);
    }).catch((reason: unknown) => {
      if (request === clientsRequest.current) setClientsError(reason);
    }).finally(() => {
      if (request === clientsRequest.current) setClientsLoading(false);
    });
  }, [activeTab, clientsPage, clientsRevision, service]);

  useEffect(() => {
    if (activeTab !== 'keys') return;
    const request = ++keysRequest.current;
    setKeysLoading(true);
    setKeysError(null);
    void service.listApiKeys({ page: keysPage, pageSize: PAGE_SIZE }).then((next) => {
      if (request !== keysRequest.current) return;
      setKeys(next);
      const lastPage = Math.max(1, Math.ceil(next.total / next.pageSize));
      if (keysPage > lastPage) setKeysPage(lastPage);
    }).catch((reason: unknown) => {
      if (request === keysRequest.current) setKeysError(reason);
    }).finally(() => {
      if (request === keysRequest.current) setKeysLoading(false);
    });
  }, [activeTab, keysPage, keysRevision, service]);

  useEffect(() => {
    if (activeTab !== 'installations') return;
    const request = ++installationsRequest.current;
    setInstallationsLoading(true);
    setInstallationsError(null);
    void service.listInstallations({ page: installationsPage, pageSize: PAGE_SIZE }).then((next) => {
      if (request !== installationsRequest.current) return;
      setInstallations(next);
      const lastPage = Math.max(1, Math.ceil(next.total / next.pageSize));
      if (installationsPage > lastPage) setInstallationsPage(lastPage);
    }).catch((reason: unknown) => {
      if (request === installationsRequest.current) setInstallationsError(reason);
    }).finally(() => {
      if (request === installationsRequest.current) setInstallationsLoading(false);
    });
  }, [activeTab, installationsPage, installationsRevision, service]);

  useEffect(() => {
    if (notice === null) return;
    const timer = window.setTimeout(() => setNotice(null), 6000);
    return () => window.clearTimeout(timer);
  }, [notice]);

  const refreshClients = useCallback((): void => setClientsRevision((value) => value + 1), []);
  const refreshKeys = useCallback((): void => setKeysRevision((value) => value + 1), []);

  const openDialog = (next: Exclude<DialogState, null>): void => {
    setActionError(null);
    if (next.kind === 'createClient') {
      setIntegrationId('');
      setProviderCode('');
      setClientCode('');
      setClientDisplayName('');
      setProviderClientId('');
      setProviderTenantId('');
    }
    if (next.kind === 'createKey') {
      setKeyName('');
      setKeyAppId('');
      setKeyScope('');
    }
    setDialog(next);
  };

  const closeDialog = (): void => {
    if (!busy) setDialog(null);
  };

  const runAction = async (action: () => Promise<void>): Promise<void> => {
    setBusy(true);
    setActionError(null);
    try {
      await action();
      setDialog(null);
    } catch (reason) {
      setActionError(reason);
    } finally {
      setBusy(false);
    }
  };

  const submitCreateClient = (event: FormEvent<HTMLFormElement>): void => {
    event.preventDefault();
    if ([integrationId, providerCode, clientCode, clientDisplayName, providerClientId].some((value) => value.trim().length === 0)) return;
    const tenant = providerTenantId.trim();
    void runAction(async () => {
      await service.createOauthClient({
        integrationId: integrationId.trim(),
        providerCode: providerCode.trim(),
        clientCode: clientCode.trim(),
        displayName: clientDisplayName.trim(),
        providerClientId: providerClientId.trim(),
        ...(tenant.length > 0 ? { providerTenantId: tenant } : {}),
      });
      refreshClients();
      setNotice({ key: 'clientCreated', secret: null });
    });
  };

  const submitCreateKey = (event: FormEvent<HTMLFormElement>): void => {
    event.preventDefault();
    const permissionScope = keyScope.split(',').map((scope) => scope.trim()).filter((scope) => scope.length > 0);
    if (keyName.trim().length === 0 || keyAppId.trim().length === 0 || permissionScope.length === 0) return;
    void runAction(async () => {
      const created = await service.createApiKey({
        name: keyName.trim(),
        appId: keyAppId.trim(),
        permissionScope,
      });
      refreshKeys();
      setNotice({ key: 'apiKeyCreated', secret: created });
    });
  };

  const handleTabKey = (event: KeyboardEvent<HTMLButtonElement>, id: OpenPlatformTab): void => {
    const index = TABS.indexOf(id);
    const target = event.key === 'ArrowRight' ? TABS[(index + 1) % TABS.length]
      : event.key === 'ArrowLeft' ? TABS[(index - 1 + TABS.length) % TABS.length]
        : event.key === 'Home' ? TABS[0]
          : event.key === 'End' ? TABS[TABS.length - 1]
            : null;
    if (target === null || target === undefined) return;
    event.preventDefault();
    setActiveTab(target);
    window.requestAnimationFrame(() => document.getElementById(`ea-open-platform-tab-${target}`)?.focus());
  };

  const clientItems = clients?.items ?? [];
  const clientTotalPages = Math.max(1, Math.ceil((clients?.total ?? 0) / PAGE_SIZE));
  const keyItems = keys?.items ?? [];
  const keyTotalPages = Math.max(1, Math.ceil((keys?.total ?? 0) / PAGE_SIZE));
  const installationItems = installations?.items ?? [];
  const installationTotalPages = Math.max(1, Math.ceil((installations?.total ?? 0) / PAGE_SIZE));
  const clientsErrorText = clientsError === null ? '' : commerceErrorMessage(clientsError, messages);
  const keysErrorText = keysError === null ? '' : commerceErrorMessage(keysError, messages);
  const installationsErrorText = installationsError === null ? '' : commerceErrorMessage(installationsError, messages);
  const actionErrorText = actionError === null ? '' : commerceErrorMessage(actionError, messages);

  return (
    <div className="ea-page-stack ea-open-platform-page">
      <section className="ea-page-intro ea-page-intro-row">
        <div>
          <p className="ea-eyebrow">{messages.eyebrow}</p>
          <h2>{messages.title}</h2>
          <p>{messages.description}</p>
        </div>
        <div className="ea-page-actions">
          {activeTab === 'clients' ? <button className="ea-button is-primary" type="button" onClick={() => openDialog({ kind: 'createClient' })}>+ {messages.createClient}</button> : null}
          {activeTab === 'keys' ? <button className="ea-button is-primary" type="button" onClick={() => openDialog({ kind: 'createKey' })}>+ {messages.createKey}</button> : null}
        </div>
      </section>

      {notice !== null ? (
        <div className="ea-message is-success" role="status">
          <strong>{messages[notice.key]}</strong>
          {notice.secret !== null ? (
            <>
              <p>{messages.secretNoticeTitle} · {messages.secretNoticeHint}</p>
              <p>{messages.secretLabel}: <code>{notice.secret.apiKey}</code></p>
            </>
          ) : null}
          <button className="ea-text-button" type="button" onClick={() => setNotice(null)}>{messages.close}</button>
        </div>
      ) : null}

      <div className="ea-tabs" role="tablist" aria-label={messages.title}>
        {TABS.map((tab) => {
          const label = tab === 'clients' ? messages.tabsClients : tab === 'keys' ? messages.tabsKeys : messages.tabsInstallations;
          return (
            <button
              key={tab}
              id={`ea-open-platform-tab-${tab}`}
              className={`ea-tab${activeTab === tab ? ' is-active' : ''}`}
              type="button"
              role="tab"
              aria-selected={activeTab === tab}
              aria-controls={`ea-open-platform-panel-${tab}`}
              tabIndex={activeTab === tab ? 0 : -1}
              onClick={() => setActiveTab(tab)}
              onKeyDown={(event) => handleTabKey(event, tab)}
            >
              {label}
            </button>
          );
        })}
      </div>

      {activeTab === 'clients' ? (
        <section id="ea-open-platform-panel-clients" role="tabpanel" aria-labelledby="ea-open-platform-tab-clients" className="ea-panel ea-table-panel" aria-label={messages.clientsTableLabel}>
          {clientsError !== null && clients === null ? (
            <div className="ea-message is-error" role="alert"><strong>{messages.loadFailed}</strong><p>{clientsErrorText}</p><button className="ea-button" type="button" onClick={refreshClients}>{messages.retry}</button></div>
          ) : null}
          {clientsLoading && clients === null ? <div className="ea-table-state" role="status"><span className="ea-spinner" /><p>{messages.loading}</p></div> : null}
          {!clientsLoading && clients !== null && clientItems.length === 0 ? <div className="ea-table-state"><strong>{messages.noClients}</strong><p>{messages.noClientsHint}</p></div> : null}
          {clientItems.length > 0 ? (
            <div className="ea-table-scroll">
              <table className="ea-table" aria-label={messages.clientsTableLabel}>
                <thead>
                  <tr>
                    <th scope="col">{messages.displayName}</th>
                    <th scope="col">{messages.clientCode}</th>
                    <th scope="col">{messages.providerCode}</th>
                    <th scope="col">{messages.providerClientId}</th>
                    <th scope="col">{messages.clientStatus}</th>
                    <th scope="col">{messages.clientCreatedAt}</th>
                    <th scope="col">{messages.keyActions}</th>
                  </tr>
                </thead>
                <tbody>
                  {clientItems.map((client) => (
                    <tr key={client.id}>
                      <td><strong>{client.displayName}</strong></td>
                      <td>{client.clientCode}</td>
                      <td>{client.providerCode}</td>
                      <td>{client.providerClientId}</td>
                      <td><span className="ea-status-badge"><i />{client.status}</span></td>
                      <td>{formatCommerceDateTime(client.createdAt, locale)}</td>
                      <td className="ea-action-cell"><button className="ea-text-button" type="button" onClick={() => openDialog({ kind: 'deleteClient', client })}>{messages.deleteClient}</button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : null}
          {clientItems.length > 0 ? (
            <div className="ea-pagination">
              <span>{formatCommerceMessage(messages.total, { total: clients?.total ?? 0 })}</span>
              <div className="ea-pagination-controls ea-order-pagination">
                <button className="ea-button" type="button" disabled={clientsLoading || clientsPage <= 1} onClick={() => setClientsPage((value) => Math.max(1, value - 1))}>{messages.previousPage}</button>
                <span>{clientsPage} / {clientTotalPages}</span>
                <button className="ea-button" type="button" disabled={clientsLoading || clientsPage >= clientTotalPages} onClick={() => setClientsPage((value) => value + 1)}>{messages.nextPage}</button>
              </div>
            </div>
          ) : null}
        </section>
      ) : null}

      {activeTab === 'keys' ? (
        <section id="ea-open-platform-panel-keys" role="tabpanel" aria-labelledby="ea-open-platform-tab-keys" className="ea-panel ea-table-panel" aria-label={messages.keysTableLabel}>
          {keysError !== null && keys === null ? (
            <div className="ea-message is-error" role="alert"><strong>{messages.loadFailed}</strong><p>{keysErrorText}</p><button className="ea-button" type="button" onClick={refreshKeys}>{messages.retry}</button></div>
          ) : null}
          {keysLoading && keys === null ? <div className="ea-table-state" role="status"><span className="ea-spinner" /><p>{messages.loading}</p></div> : null}
          {!keysLoading && keys !== null && keyItems.length === 0 ? <div className="ea-table-state"><strong>{messages.noKeys}</strong><p>{messages.noKeysHint}</p></div> : null}
          {keyItems.length > 0 ? (
            <div className="ea-table-scroll">
              <table className="ea-table" aria-label={messages.keysTableLabel}>
                <thead>
                  <tr>
                    <th scope="col">{messages.keyName}</th>
                    <th scope="col">{messages.keyPrefix}</th>
                    <th scope="col">{messages.keyStatus}</th>
                    <th scope="col">{messages.keyExpiresAt}</th>
                    <th scope="col">{messages.keyActions}</th>
                  </tr>
                </thead>
                <tbody>
                  {keyItems.map((key) => (
                    <tr key={key.id}>
                      <td><strong>{key.name}</strong></td>
                      <td>{key.keyPrefix.length > 0 ? `${key.keyPrefix}…` : '—'}</td>
                      <td><span className={`ea-status-badge ${key.status === 'active' ? 'is-active' : 'is-inactive'}`}><i />{key.status}</span></td>
                      <td>{formatCommerceDateTime(key.expiresAt, locale)}</td>
                      <td className="ea-action-cell">
                        {key.status === 'active' ? <button className="ea-text-button" type="button" onClick={() => openDialog({ kind: 'rotateKey', key })}>{messages.rotateKey}</button> : null}
                        {key.status === 'active' ? <button className="ea-text-button" type="button" onClick={() => openDialog({ kind: 'revokeKey', key })}>{messages.revokeKey}</button> : null}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : null}
          {keyItems.length > 0 ? (
            <div className="ea-pagination">
              <span>{formatCommerceMessage(messages.total, { total: keys?.total ?? 0 })}</span>
              <div className="ea-pagination-controls ea-order-pagination">
                <button className="ea-button" type="button" disabled={keysLoading || keysPage <= 1} onClick={() => setKeysPage((value) => Math.max(1, value - 1))}>{messages.previousPage}</button>
                <span>{keysPage} / {keyTotalPages}</span>
                <button className="ea-button" type="button" disabled={keysLoading || keysPage >= keyTotalPages} onClick={() => setKeysPage((value) => value + 1)}>{messages.nextPage}</button>
              </div>
            </div>
          ) : null}
        </section>
      ) : null}

      {activeTab === 'installations' ? (
        <section id="ea-open-platform-panel-installations" role="tabpanel" aria-labelledby="ea-open-platform-tab-installations" className="ea-panel ea-table-panel" aria-label={messages.installationsTableLabel}>
          {installationsError !== null && installations === null ? (
            <div className="ea-message is-error" role="alert"><strong>{messages.loadFailed}</strong><p>{installationsErrorText}</p><button className="ea-button" type="button" onClick={() => setInstallationsRevision((value) => value + 1)}>{messages.retry}</button></div>
          ) : null}
          {installationsLoading && installations === null ? <div className="ea-table-state" role="status"><span className="ea-spinner" /><p>{messages.loading}</p></div> : null}
          {!installationsLoading && installations !== null && installationItems.length === 0 ? <div className="ea-table-state"><strong>{messages.noInstallations}</strong><p>{messages.noInstallationsHint}</p></div> : null}
          {installationItems.length > 0 ? (
            <div className="ea-table-scroll">
              <table className="ea-table" aria-label={messages.installationsTableLabel}>
                <thead>
                  <tr>
                    <th scope="col">{messages.installationName}</th>
                    <th scope="col">{messages.installationId}</th>
                    <th scope="col">{messages.installationAppId}</th>
                    <th scope="col">{messages.applicationType}</th>
                    <th scope="col">{messages.environment}</th>
                    <th scope="col">{messages.installationStatus}</th>
                    <th scope="col">{messages.primaryDomain}</th>
                    <th scope="col">{messages.updatedAt}</th>
                  </tr>
                </thead>
                <tbody>
                  {installationItems.map((installation) => (
                    <tr key={installation.id}>
                      <td><strong>{installation.displayName}</strong></td>
                      <td>{installation.id}</td>
                      <td>{installation.appId}</td>
                      <td>{installation.applicationType ?? '—'}</td>
                      <td>{installation.environment.length > 0 ? installation.environment : '—'}</td>
                      <td><span className="ea-status-badge">{installation.status}</span></td>
                      <td>{installation.primaryDomain ?? '—'}</td>
                      <td>{formatCommerceDateTime(installation.updatedAt, locale)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : null}
          {installationItems.length > 0 ? (
            <div className="ea-pagination">
              <span>{formatCommerceMessage(messages.total, { total: installations?.total ?? 0 })}</span>
              <div className="ea-pagination-controls ea-order-pagination">
                <button className="ea-button" type="button" disabled={installationsLoading || installationsPage <= 1} onClick={() => setInstallationsPage((value) => Math.max(1, value - 1))}>{messages.previousPage}</button>
                <span>{installationsPage} / {installationTotalPages}</span>
                <button className="ea-button" type="button" disabled={installationsLoading || installationsPage >= installationTotalPages} onClick={() => setInstallationsPage((value) => value + 1)}>{messages.nextPage}</button>
              </div>
            </div>
          ) : null}
        </section>
      ) : null}

      {dialog?.kind === 'createClient' ? (
        <AccessibleDialog labelledBy={clientTitleId} busy={busy} onClose={closeDialog}>
          <h2 id={clientTitleId}>{messages.createClientTitle}</h2>
          <p>{messages.createClientHint}</p>
          <form onSubmit={submitCreateClient}>
            <label className="ea-form-field"><span>{messages.integrationId}</span><input value={integrationId} onChange={(event) => setIntegrationId(event.target.value)} required /><small>{messages.integrationIdHint}</small></label>
            <label className="ea-form-field"><span>{messages.providerCode}</span><input value={providerCode} onChange={(event) => setProviderCode(event.target.value)} required /><small>{messages.providerCodeHint}</small></label>
            <label className="ea-form-field"><span>{messages.clientCode}</span><input value={clientCode} onChange={(event) => setClientCode(event.target.value)} required /><small>{messages.clientCodeHint}</small></label>
            <label className="ea-form-field"><span>{messages.displayName}</span><input value={clientDisplayName} onChange={(event) => setClientDisplayName(event.target.value)} required /></label>
            <label className="ea-form-field"><span>{messages.providerClientId}</span><input value={providerClientId} onChange={(event) => setProviderClientId(event.target.value)} required /><small>{messages.providerClientIdHint}</small></label>
            <label className="ea-form-field"><span>{messages.providerTenantId}</span><input value={providerTenantId} onChange={(event) => setProviderTenantId(event.target.value)} /><small>{messages.providerTenantIdHint}</small></label>
            {actionError !== null ? <div className="ea-message is-error" role="alert">{actionErrorText}</div> : null}
            <div className="ea-drawer-footer">
              <button className="ea-button" type="button" disabled={busy} onClick={closeDialog}>{messages.cancel}</button>
              <button className="ea-button is-primary" type="submit" disabled={busy}>{busy ? messages.creating : messages.create}</button>
            </div>
          </form>
        </AccessibleDialog>
      ) : null}

      {dialog?.kind === 'createKey' ? (
        <AccessibleDialog labelledBy={createKeyTitleId} busy={busy} onClose={closeDialog}>
          <h2 id={createKeyTitleId}>{messages.createKeyTitle}</h2>
          <p>{messages.createKeyHint}</p>
          <form onSubmit={submitCreateKey}>
            <label className="ea-form-field"><span>{messages.keyName}</span><input value={keyName} onChange={(event) => setKeyName(event.target.value)} required /></label>
            <label className="ea-form-field"><span>{messages.keyAppId}</span><input value={keyAppId} onChange={(event) => setKeyAppId(event.target.value)} required /><small>{messages.keyAppIdHint}</small></label>
            <label className="ea-form-field"><span>{messages.permissionScope}</span><textarea value={keyScope} rows={3} placeholder={messages.scopePlaceholder} onChange={(event) => setKeyScope(event.target.value)} required /><small>{messages.permissionScopeHint}</small></label>
            {actionError !== null ? <div className="ea-message is-error" role="alert">{actionErrorText}</div> : null}
            <div className="ea-drawer-footer">
              <button className="ea-button" type="button" disabled={busy} onClick={closeDialog}>{messages.cancel}</button>
              <button className="ea-button is-primary" type="submit" disabled={busy}>{busy ? messages.creating : messages.create}</button>
            </div>
          </form>
        </AccessibleDialog>
      ) : null}

      {dialog?.kind === 'deleteClient' ? (
        <AccessibleDialog role="alertdialog" labelledBy={confirmTitleId} busy={busy} onClose={closeDialog}>
          <h2 id={confirmTitleId}>{messages.deleteClientTitle}</h2>
          <p>{messages.deleteClientHint}</p>
          <p><strong>{dialog.client.displayName}</strong></p>
          {actionError !== null ? <div className="ea-message is-error" role="alert">{actionErrorText}</div> : null}
          <div className="ea-drawer-footer">
            <button className="ea-button" type="button" disabled={busy} onClick={closeDialog}>{messages.cancel}</button>
            <button className="ea-button is-danger" type="button" disabled={busy} onClick={() => void runAction(async () => {
              await service.deleteOauthClient(dialog.client.id);
              refreshClients();
              setNotice({ key: 'clientDeleted', secret: null });
            })}>{busy ? messages.deleting : messages.confirmDelete}</button>
          </div>
        </AccessibleDialog>
      ) : null}

      {dialog?.kind === 'revokeKey' ? (
        <AccessibleDialog role="alertdialog" labelledBy={confirmTitleId} busy={busy} onClose={closeDialog}>
          <h2 id={confirmTitleId}>{messages.revokeKeyTitle}</h2>
          <p>{messages.revokeKeyHint}</p>
          <p><strong>{dialog.key.name}</strong></p>
          {actionError !== null ? <div className="ea-message is-error" role="alert">{actionErrorText}</div> : null}
          <div className="ea-drawer-footer">
            <button className="ea-button" type="button" disabled={busy} onClick={closeDialog}>{messages.cancel}</button>
            <button className="ea-button is-danger" type="button" disabled={busy} onClick={() => void runAction(async () => {
              await service.revokeApiKey(dialog.key.id);
              refreshKeys();
              setNotice({ key: 'keyRevoked', secret: null });
            })}>{busy ? messages.revoking : messages.confirmRevoke}</button>
          </div>
        </AccessibleDialog>
      ) : null}

      {dialog?.kind === 'rotateKey' ? (
        <AccessibleDialog role="alertdialog" labelledBy={confirmTitleId} busy={busy} onClose={closeDialog}>
          <h2 id={confirmTitleId}>{messages.rotateKeyTitle}</h2>
          <p>{messages.rotateKeyHint}</p>
          <p><strong>{dialog.key.name}</strong></p>
          {actionError !== null ? <div className="ea-message is-error" role="alert">{actionErrorText}</div> : null}
          <div className="ea-drawer-footer">
            <button className="ea-button" type="button" disabled={busy} onClick={closeDialog}>{messages.cancel}</button>
            <button className="ea-button is-primary" type="button" disabled={busy} onClick={() => void runAction(async () => {
              const rotated = await service.rotateApiKey(dialog.key.id);
              refreshKeys();
              setNotice({ key: 'apiKeyRotated', secret: rotated });
            })}>{busy ? messages.rotating : messages.confirmRotate}</button>
          </div>
        </AccessibleDialog>
      ) : null}
    </div>
  );
}
