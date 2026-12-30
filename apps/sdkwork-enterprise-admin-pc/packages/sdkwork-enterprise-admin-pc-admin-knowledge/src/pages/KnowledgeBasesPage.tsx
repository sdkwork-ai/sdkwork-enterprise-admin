import { useCallback, useEffect, useId, useRef, useState, type FormEvent, type KeyboardEvent, type ReactNode } from 'react';
import { showSuccessToast, type ConsoleLocale } from '@sdkwork/enterprise-admin-pc-core';
import { knowledgeMessages, type KnowledgeMessages } from '../i18n.ts';
import { KnowledgeSpaceDetailDialog } from './KnowledgeSpaceDetailDialog.tsx';
import './memories.css';
import {
  EnterpriseAdminKnowledgeServiceError,
  KNOWLEDGE_DEFAULT_PROVIDER_IMPLEMENTATION_ID,
  type EnterpriseAdminKnowledgeService,
  type KnowledgeMemberDirectory,
  type KnowledgeProviderCredentialReference,
  type KnowledgeProviderCredentialRotationState,
  type KnowledgeProviderDefault,
  type KnowledgeProviderHealth,
  type KnowledgeProviderImplementation,
  type KnowledgeProviderKnowledgeMode,
  type KnowledgeSpaceScope,
  type KnowledgeSpaceSummary,
} from '../services/knowledgeService.ts';

export interface KnowledgeBasesPageProps {
  readonly service: EnterpriseAdminKnowledgeService;
  readonly locale: ConsoleLocale;
  readonly memberDirectory?: KnowledgeMemberDirectory;
}

type LoadState =
  | { readonly status: 'loading' }
  | { readonly status: 'ready' }
  | { readonly status: 'error'; readonly reason: unknown };

const PAGE_SIZE = 20;
const KNOWLEDGE_DEFAULT_AVATAR = '📘';
const KNOWLEDGE_AVATAR_OPTIONS: readonly string[] = [
  '📘', '📗', '📕', '📙', '📓', '📁', '🌟', '🚀', '💡', '🔥', '⚙️', '📊',
];
const KNOWLEDGE_SCOPES: readonly KnowledgeSpaceScope[] = ['personal', 'team', 'public', 'enterprise'];
type KnowledgeBasesTab = KnowledgeSpaceScope | 'settings';
const KNOWLEDGE_TABS: readonly KnowledgeBasesTab[] = [...KNOWLEDGE_SCOPES, 'settings'];
const RAGFLOW_LABEL = 'RAGFlow';
const EXTERNAL_PROVIDER_PREFIX = 'engine.knowledge.external.';
const CREDENTIAL_PAGE_SIZE = 50;

function failureText(reason: unknown, messages: KnowledgeMessages): string {
  if (reason instanceof EnterpriseAdminKnowledgeServiceError) {
    const errors: Readonly<Record<EnterpriseAdminKnowledgeServiceError['code'], string>> = {
      AUTH_REQUIRED: messages.authRequired,
      PERMISSION_DENIED: messages.permissionDeniedKnowledge,
      ORGANIZATION_LOGIN_REQUIRED: messages.organizationLoginRequired,
      NOT_FOUND: messages.notFoundKnowledge,
      VALIDATION_FAILED: messages.validationFailed,
      REQUEST_FAILED: messages.requestFailed,
      INVALID_RESPONSE: messages.invalid,
    };
    return errors[reason.code];
  }
  return messages.operationFailed;
}

function spaceStatusLabel(status: KnowledgeSpaceSummary['status'], messages: KnowledgeMessages): string {
  const labels: Readonly<Record<KnowledgeSpaceSummary['status'], string>> = {
    provisioning: messages.provisioning,
    active: messages.active,
    archived: messages.archived,
    deleted: messages.deleted,
  };
  return labels[status];
}

function scopeLabel(scope: KnowledgeSpaceScope, messages: KnowledgeMessages): string {
  const labels: Readonly<Record<KnowledgeSpaceScope, string>> = {
    personal: messages.kbScopePersonal,
    team: messages.kbScopeTeam,
    public: messages.kbScopePublic,
    enterprise: messages.kbScopeEnterprise,
  };
  return labels[scope];
}

function tabLabel(tab: KnowledgeBasesTab, messages: KnowledgeMessages): string {
  return tab === 'settings' ? messages.kbSettingsTab : scopeLabel(tab, messages);
}

function knowledgeModeLabel(mode: KnowledgeProviderKnowledgeMode, messages: KnowledgeMessages): string {
  const labels: Readonly<Record<KnowledgeProviderKnowledgeMode, string>> = {
    okf_bundle: messages.kbKnowledgeModeOkfBundle,
    rag: messages.kbKnowledgeModeRag,
    external: messages.kbKnowledgeModeExternal,
  };
  return labels[mode];
}

interface KnowledgeProviderOption {
  readonly implementationId: string;
  readonly label: string;
}

function providerOptions(
  providers: readonly KnowledgeProviderImplementation[],
  providerDefault: KnowledgeProviderDefault,
): readonly KnowledgeProviderOption[] {
  const options: KnowledgeProviderOption[] = providers.map((provider) => ({
    implementationId: provider.implementationId,
    label: provider.displayName,
  }));
  const addOption = (implementationId: string, label: string): void => {
    if (options.some((option) => option.implementationId === implementationId)) return;
    options.push({ implementationId, label });
  };
  addOption(KNOWLEDGE_DEFAULT_PROVIDER_IMPLEMENTATION_ID, RAGFLOW_LABEL);
  addOption(providerDefault.implementationId, providerDefault.implementationId);
  return options;
}

function credentialStateLabel(state: KnowledgeProviderCredentialRotationState, messages: KnowledgeMessages): string {
  const labels: Readonly<Record<KnowledgeProviderCredentialRotationState, string>> = {
    current: messages.kbProviderCredentialStateCurrent,
    rotation_due: messages.kbProviderCredentialStateRotationDue,
    revoked: messages.kbProviderCredentialStateRevoked,
  };
  return labels[state];
}

function providerHealthLabel(status: string, messages: KnowledgeMessages): string {
  if (status === 'ok') return messages.kbProviderHealthOk;
  if (status === 'degraded') return messages.kbProviderHealthDegraded;
  return status;
}

function TableState({ title, description, loading = false, action }: {
  readonly title: string;
  readonly description?: string;
  readonly loading?: boolean;
  readonly action?: ReactNode;
}) {
  return (
    <div className="ea-table-state">
      {loading ? <span className="ea-spinner" /> : null}
      <strong>{title}</strong>
      {description ? <p>{description}</p> : null}
      {action}
    </div>
  );
}

function CreateKnowledgeSpaceDialog({ service, scope, messages, onClose, onCreated }: {
  readonly service: EnterpriseAdminKnowledgeService;
  readonly scope: KnowledgeSpaceScope;
  readonly messages: KnowledgeMessages;
  readonly onClose: () => void;
  readonly onCreated: () => void;
}) {
  const titleId = useId();
  const dialogRef = useRef<HTMLElement | null>(null);
  const nameRef = useRef<HTMLInputElement>(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [icon, setIcon] = useState(KNOWLEDGE_DEFAULT_AVATAR);
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(busy);
  busyRef.current = busy;
  const [formIssue, setFormIssue] = useState<string | null>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    nameRef.current?.focus();
    const focusableSelector = [
      'button:not(:disabled)',
      'input:not(:disabled):not([tabindex="-1"])',
      'select:not(:disabled)',
      'textarea:not(:disabled)',
      '[tabindex]:not([tabindex="-1"])',
    ].join(', ');
    const onKeyDown = (event: globalThis.KeyboardEvent): void => {
      if (event.key === 'Escape') {
        event.preventDefault();
        if (!busyRef.current) closeRef.current();
        return;
      }
      if (event.key !== 'Tab' || dialog === null) return;
      const focusable = [...dialog.querySelectorAll<HTMLElement>(focusableSelector)];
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
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = previousOverflow;
      if (previousFocus?.isConnected) previousFocus.focus();
    };
  }, []);

  const submit = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();
    if (busy) return;
    if (name.trim().length === 0) {
      setFormIssue(messages.kbNameRequired);
      nameRef.current?.focus();
      return;
    }
    setBusy(true);
    setFormIssue(null);
    try {
      await service.createSpace({
        name: name.trim(),
        ...(description.trim().length > 0 ? { description: description.trim() } : {}),
        icon,
        scope,
      });
      onCreated();
    } catch (reason) {
      setFormIssue(failureText(reason, messages));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="ea-overlay ea-drawer-overlay"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !busy) onClose();
      }}
    >
      <section
        ref={dialogRef}
        className="ea-drawer"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-busy={busy}
        tabIndex={-1}
      >
        <header className="ea-drawer-header">
          <div>
            <h2 id={titleId}>{messages.kbNew}</h2>
          </div>
          <button className="ea-icon-button" type="button" aria-label={messages.close} disabled={busy} onClick={onClose}>×</button>
        </header>
        <form className="ea-drawer-form" onSubmit={(event) => void submit(event)}>
          <div className="ea-drawer-body">
            <p className="ea-drawer-hint">{messages.scope}: {scopeLabel(scope, messages)}</p>
            {formIssue !== null ? <div className="ea-message is-error" role="alert">{formIssue}</div> : null}
            <label className="ea-form-field">
              <span>{messages.spaceName} <em>*</em></span>
              <input ref={nameRef} value={name} disabled={busy} placeholder={messages.kbNamePlaceholder} onChange={(event) => setName(event.target.value)} />
            </label>
            <label className="ea-form-field">
              <span>{messages.description}</span>
              <textarea value={description} rows={4} disabled={busy} placeholder={messages.kbDescriptionPlaceholder} onChange={(event) => setDescription(event.target.value)} />
            </label>
            <div className="ea-form-field ea-knowledge-avatar-field">
              <span>{messages.kbAvatar}</span>
              <div className="ea-knowledge-avatar-picker">
                <span className="ea-knowledge-avatar ea-knowledge-avatar-preview" aria-hidden="true">{icon}</span>
                <div className="ea-knowledge-avatar-options" role="group" aria-label={messages.kbAvatarSelectLabel}>
                  {KNOWLEDGE_AVATAR_OPTIONS.map((option) => (
                    <button
                      key={option}
                      type="button"
                      className={`ea-knowledge-avatar-option${option === icon ? ' is-selected' : ''}`}
                      aria-label={`${messages.kbAvatarSelectLabel}: ${option}`}
                      aria-pressed={option === icon}
                      disabled={busy}
                      onClick={() => setIcon(option)}
                    >
                      {option}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>
          <footer className="ea-drawer-footer">
            <button className="ea-button" type="button" disabled={busy} onClick={onClose}>{messages.cancel}</button>
            <button className="ea-button is-primary" type="submit" disabled={busy}>{busy ? messages.kbCreating : messages.kbCreateSubmit}</button>
          </footer>
        </form>
      </section>
    </div>
  );
}

function KnowledgeSettingsPanel({ service, messages }: {
  readonly service: EnterpriseAdminKnowledgeService;
  readonly messages: KnowledgeMessages;
}) {
  const [loadState, setLoadState] = useState<
    | { readonly status: 'loading' }
    | {
        readonly status: 'ready';
        readonly providerDefault: KnowledgeProviderDefault;
        readonly providers: readonly KnowledgeProviderImplementation[];
      }
    | { readonly status: 'error'; readonly reason: unknown }
  >({ status: 'loading' });
  const [reloadToken, setReloadToken] = useState(0);
  const [selectedImplementationId, setSelectedImplementationId] = useState(
    KNOWLEDGE_DEFAULT_PROVIDER_IMPLEMENTATION_ID,
  );
  const [selectedCredentialReferenceId, setSelectedCredentialReferenceId] = useState('');
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [credentialState, setCredentialState] = useState<
    | { readonly status: 'idle' }
    | { readonly status: 'loading' }
    | {
        readonly status: 'ready';
        readonly items: readonly KnowledgeProviderCredentialReference[];
        readonly nextCursor: string | null;
        readonly hasMore: boolean;
      }
    | { readonly status: 'error'; readonly reason: unknown }
  >({ status: 'idle' });
  const [credentialRevision, setCredentialRevision] = useState(0);
  const [loadingMoreCredentials, setLoadingMoreCredentials] = useState(false);
  const [credentialDisplayName, setCredentialDisplayName] = useState('');
  const [credentialLocator, setCredentialLocator] = useState('');
  const [credentialBusy, setCredentialBusy] = useState(false);
  const [credentialError, setCredentialError] = useState<string | null>(null);
  const [editingCredentialId, setEditingCredentialId] = useState<string | null>(null);
  const [editingLocator, setEditingLocator] = useState('');
  const [credentialRowBusyId, setCredentialRowBusyId] = useState<string | null>(null);
  const [healthState, setHealthState] = useState<
    | { readonly status: 'idle' }
    | { readonly status: 'loading' }
    | { readonly status: 'ready'; readonly health: KnowledgeProviderHealth }
    | { readonly status: 'error'; readonly reason: unknown }
  >({ status: 'idle' });
  const loadRequest = useRef(0);
  const credentialRequest = useRef(0);

  useEffect(() => {
    const current = ++loadRequest.current;
    let cancelled = false;
    const controller = new AbortController();
    setLoadState({ status: 'loading' });
    setSaveError(null);
    setCredentialError(null);
    setCredentialDisplayName('');
    setCredentialLocator('');
    setEditingCredentialId(null);
    setEditingLocator('');
    setHealthState({ status: 'idle' });
    void Promise.all([
      service.getProviderDefault(controller.signal),
      service.listProviderCatalog(controller.signal),
    ]).then(([providerDefault, providers]) => {
      if (cancelled || current !== loadRequest.current) return;
      setLoadState({ status: 'ready', providerDefault, providers });
      setSelectedImplementationId(
        providerDefault.configured
          ? providerDefault.implementationId
          : KNOWLEDGE_DEFAULT_PROVIDER_IMPLEMENTATION_ID,
      );
      setSelectedCredentialReferenceId(
        providerDefault.configured ? providerDefault.credentialReferenceId ?? '' : '',
      );
    }).catch((reason: unknown) => {
      if (!cancelled && current === loadRequest.current) {
        setLoadState({ status: 'error', reason });
      }
    });
    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [reloadToken, service]);

  const selectedProvider = loadState.status === 'ready'
    ? loadState.providers.find((provider) => provider.implementationId === selectedImplementationId)
    : undefined;
  const externalProvider = selectedImplementationId.startsWith(EXTERNAL_PROVIDER_PREFIX)
    || selectedProvider?.knowledgeMode === 'external';

  useEffect(() => {
    if (loadState.status !== 'ready' || !externalProvider) {
      setCredentialState(externalProvider ? { status: 'loading' } : { status: 'idle' });
      return;
    }
    const current = ++credentialRequest.current;
    let cancelled = false;
    const controller = new AbortController();
    setCredentialState({ status: 'loading' });
    setLoadingMoreCredentials(false);
    void service.listProviderCredentials({
      implementationId: selectedImplementationId,
      pageSize: CREDENTIAL_PAGE_SIZE,
      signal: controller.signal,
    }).then((page) => {
      if (cancelled || current !== credentialRequest.current) return;
      const visibleItems = page.items.filter((item) => item.rotationState !== 'revoked');
      setCredentialState({
        status: 'ready',
        items: visibleItems,
        nextCursor: page.nextCursor,
        hasMore: page.hasMore,
      });
      setSelectedCredentialReferenceId((value) => (
        value.length > 0 && visibleItems.some((item) => item.id === value) ? value : ''
      ));
    }).catch((reason: unknown) => {
      if (!cancelled && current === credentialRequest.current) {
        setCredentialState({ status: 'error', reason });
      }
    });
    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [credentialRevision, externalProvider, loadState.status, selectedImplementationId, service]);

  const changeProvider = (implementationId: string): void => {
    setSelectedImplementationId(implementationId);
    setSelectedCredentialReferenceId('');
    setCredentialError(null);
    setEditingCredentialId(null);
    setEditingLocator('');
    setHealthState({ status: 'idle' });
    setSaveError(null);
  };

  const save = async (providerDefault: KnowledgeProviderDefault): Promise<void> => {
    if (saving) return;
    const implementationId = selectedImplementationId.trim();
    if (implementationId.length === 0) {
      setSaveError(messages.kbDefaultProviderRequired);
      return;
    }
    const credentialReferenceId = selectedCredentialReferenceId.trim();
    setSaving(true);
    setSaveError(null);
    try {
      const updated = await service.updateProviderDefault({
        implementationId,
        expectedVersion: providerDefault.version,
        ...(credentialReferenceId.length === 0
          ? { clearCredentialReference: true }
          : { credentialReferenceId, clearCredentialReference: false }),
      });
      setLoadState((current) => current.status === 'ready'
        ? { status: 'ready', providerDefault: updated, providers: current.providers }
        : current);
      setSelectedImplementationId(updated.implementationId);
      setSelectedCredentialReferenceId(updated.credentialReferenceId ?? '');
      showSuccessToast(messages.kbDefaultProviderSaved);
    } catch (reason) {
      setSaveError(failureText(reason, messages));
    } finally {
      setSaving(false);
    }
  };

  const loadMoreCredentials = async (): Promise<void> => {
    if (
      loadingMoreCredentials
      || credentialState.status !== 'ready'
      || credentialState.nextCursor === null
    ) {
      return;
    }
    const requestId = credentialRequest.current;
    setLoadingMoreCredentials(true);
    setCredentialError(null);
    try {
      const page = await service.listProviderCredentials({
        implementationId: selectedImplementationId,
        cursor: credentialState.nextCursor,
        pageSize: CREDENTIAL_PAGE_SIZE,
      });
      if (requestId !== credentialRequest.current) return;
      const moreItems = page.items.filter((item) => item.rotationState !== 'revoked');
      setCredentialState((current) => current.status === 'ready'
        ? {
            status: 'ready',
            items: [...current.items, ...moreItems.filter((item) => !current.items.some((existing) => existing.id === item.id))],
            nextCursor: page.nextCursor,
            hasMore: page.hasMore,
          }
        : current);
    } catch (reason) {
      if (requestId === credentialRequest.current) {
        setCredentialError(failureText(reason, messages));
      }
    } finally {
      setLoadingMoreCredentials(false);
    }
  };

  const createCredential = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();
    if (credentialBusy) return;
    const displayName = credentialDisplayName.trim();
    const referenceLocator = credentialLocator.trim();
    if (displayName.length === 0) {
      setCredentialError(messages.kbProviderCredentialNameRequired);
      return;
    }
    if (referenceLocator.length === 0) {
      setCredentialError(messages.kbProviderCredentialLocatorRequired);
      return;
    }
    setCredentialBusy(true);
    setCredentialError(null);
    try {
      const created = await service.createProviderCredential({
        implementationId: selectedImplementationId,
        displayName,
        referenceLocator,
      });
      setCredentialDisplayName('');
      setCredentialLocator('');
      setSelectedCredentialReferenceId(created.id);
      showSuccessToast(messages.kbProviderCredentialCreateSuccess);
      setCredentialRevision((value) => value + 1);
    } catch (reason) {
      setCredentialError(failureText(reason, messages));
    } finally {
      setCredentialBusy(false);
    }
  };

  const beginRotateCredential = (credential: KnowledgeProviderCredentialReference): void => {
    setEditingCredentialId(credential.id);
    setEditingLocator('');
    setCredentialError(null);
  };

  const rotateCredential = async (
    event: FormEvent<HTMLFormElement>,
    credential: KnowledgeProviderCredentialReference,
  ): Promise<void> => {
    event.preventDefault();
    if (credentialRowBusyId !== null) return;
    const referenceLocator = editingLocator.trim();
    if (referenceLocator.length === 0) {
      setCredentialError(messages.kbProviderCredentialLocatorRequired);
      return;
    }
    setCredentialRowBusyId(credential.id);
    setCredentialError(null);
    try {
      await service.rotateProviderCredential({
        credentialReferenceId: credential.id,
        referenceLocator,
        expectedVersion: credential.version,
      });
      setEditingCredentialId(null);
      setEditingLocator('');
      showSuccessToast(messages.kbProviderCredentialRotateSuccess);
      setCredentialRevision((value) => value + 1);
    } catch (reason) {
      setCredentialError(failureText(reason, messages));
    } finally {
      setCredentialRowBusyId(null);
    }
  };

  const revokeCredential = async (credential: KnowledgeProviderCredentialReference): Promise<void> => {
    if (credentialRowBusyId !== null) return;
    if (!window.confirm(messages.kbProviderCredentialRevokeConfirm)) return;
    setCredentialRowBusyId(credential.id);
    setCredentialError(null);
    try {
      await service.revokeProviderCredential({
        credentialReferenceId: credential.id,
        expectedVersion: credential.version,
      });
      if (selectedCredentialReferenceId === credential.id) setSelectedCredentialReferenceId('');
      if (editingCredentialId === credential.id) {
        setEditingCredentialId(null);
        setEditingLocator('');
      }
      showSuccessToast(messages.kbProviderCredentialRevokeSuccess);
      setCredentialRevision((value) => value + 1);
    } catch (reason) {
      setCredentialError(failureText(reason, messages));
    } finally {
      setCredentialRowBusyId(null);
    }
  };

  const testConnection = async (): Promise<void> => {
    if (healthState.status === 'loading') return;
    setHealthState({ status: 'loading' });
    try {
      const health = await service.retrieveProviderHealth();
      setHealthState({ status: 'idle' });
      showSuccessToast(
        `${messages.kbProviderHealthStatus}: ${providerHealthLabel(health.status, messages)}`
        + ` · ${messages.kbProviderHealthProvider}: ${health.providerId || '—'}`
        + ` · ${messages.kbProviderHealthCheckedAt}: ${health.checkedAt ?? '—'}`,
      );
    } catch (reason) {
      setHealthState({ status: 'error', reason });
    }
  };

  if (loadState.status === 'loading') {
    return (
      <section
        id="ea-knowledge-panel"
        className="ea-panel ea-table-panel"
        role="tabpanel"
        aria-labelledby="ea-knowledge-tab-settings"
        aria-label={messages.kbSettingsTab}
      >
        <TableState title={messages.loading} loading />
      </section>
    );
  }

  if (loadState.status === 'error') {
    return (
      <section
        id="ea-knowledge-panel"
        className="ea-panel"
        role="tabpanel"
        aria-labelledby="ea-knowledge-tab-settings"
        aria-label={messages.kbSettingsTab}
      >
        <div className="ea-message is-error" role="alert">
          <strong>{messages.error}</strong><p>{failureText(loadState.reason, messages)}</p>
          <button className="ea-button" type="button" onClick={() => setReloadToken((value) => value + 1)}>
            {messages.retry}
          </button>
        </div>
      </section>
    );
  }

  const { providerDefault, providers } = loadState;
  const options = [...providerOptions(providers, providerDefault)];
  if (!options.some((option) => option.implementationId === selectedImplementationId)) {
    options.push({ implementationId: selectedImplementationId, label: selectedImplementationId });
  }
  const credentialItems = credentialState.status === 'ready' ? credentialState.items : [];
  const credentialOptions = credentialItems.map((credential) => ({
    id: credential.id,
    label: `${credential.displayName} · ${credential.id}`,
  }));
  if (
    selectedCredentialReferenceId.length > 0
    && !credentialOptions.some((option) => option.id === selectedCredentialReferenceId)
  ) {
    credentialOptions.push({ id: selectedCredentialReferenceId, label: selectedCredentialReferenceId });
  }
  const editingCredential = credentialItems.find((credential) => credential.id === editingCredentialId);

  return (
    <section
      id="ea-knowledge-panel"
      className="ea-panel"
      role="tabpanel"
      aria-labelledby="ea-knowledge-tab-settings"
      aria-label={messages.kbSettingsTab}
    >
      <div className="ea-panel-heading">
        <div>
          <h3>{messages.kbDefaultProviderLabel}</h3>
          <p>{messages.kbDefaultProviderHint}</p>
        </div>
      </div>
      {saveError !== null ? <div className="ea-message is-error" role="alert">{saveError}</div> : null}
      <div className="ea-form-section">
        <p className="ea-drawer-hint">
          {messages.kbDefaultProviderCurrent}: {providerDefault.configured ? providerDefault.implementationId : RAGFLOW_LABEL}
          {' · '}{messages.kbDefaultProviderSource}: {providerDefault.configured ? messages.kbDefaultProviderSourceConfigured : messages.kbDefaultProviderSourceSystem}
          {' · '}{messages.kbVersion}: {providerDefault.version}
        </p>
        <label className="ea-form-field">
          <span>{messages.kbDefaultProviderLabel}</span>
          <select
            aria-label={messages.kbDefaultProviderLabel}
            value={selectedImplementationId}
            disabled={saving || credentialBusy}
            onChange={(event) => changeProvider(event.target.value)}
          >
            {options.map((option) => (
              <option key={option.implementationId} value={option.implementationId}>
                {option.label} · {option.implementationId}
              </option>
            ))}
          </select>
          {selectedProvider !== undefined ? (
            <small>
              {messages.kbKnowledgeMode}: {knowledgeModeLabel(selectedProvider.knowledgeMode, messages)}
              {' · '}{messages.kbProviderCapabilities}: {selectedProvider.capabilities.length > 0
                ? selectedProvider.capabilities.join(', ')
                : messages.kbProviderNoCapabilities}
            </small>
          ) : null}
        </label>
        {externalProvider ? (
          <label className="ea-form-field">
            <span>{messages.kbProviderCredentialSelectLabel}</span>
            <select
              aria-label={messages.kbProviderCredentialSelectLabel}
              value={selectedCredentialReferenceId}
              disabled={saving || credentialBusy || credentialState.status === 'loading'}
              onChange={(event) => {
                setSelectedCredentialReferenceId(event.target.value);
                setSaveError(null);
              }}
            >
              <option value="">{messages.kbProviderCredentialSelectOptional}</option>
              {credentialOptions.map((option) => (
                <option key={option.id} value={option.id}>{option.label}</option>
              ))}
            </select>
            <small>{messages.kbProviderCredentialOptionalHint}</small>
          </label>
        ) : null}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <button
            className="ea-button"
            type="button"
            disabled={healthState.status === 'loading' || saving}
            onClick={() => void testConnection()}
          >
            {healthState.status === 'loading' ? messages.kbTestingProvider : messages.kbTestProvider}
          </button>
          <button
            className="ea-button is-primary"
            type="button"
            disabled={saving || credentialBusy}
            onClick={() => void save(providerDefault)}
          >
            {saving ? messages.kbSavingDefaultProvider : messages.kbSaveDefaultProvider}
          </button>
        </div>
        {healthState.status === 'error' ? (
          <div className="ea-message is-error" role="alert">{failureText(healthState.reason, messages)}</div>
        ) : null}
      </div>

      {externalProvider ? (
        <div className="ea-form-section">
          <h3 className="ea-form-section-title">{messages.kbProviderCredentialsSection}</h3>
          <p className="ea-drawer-hint">{messages.kbProviderCredentialsHint}</p>
          {credentialError !== null ? <div className="ea-message is-error" role="alert">{credentialError}</div> : null}
          <form onSubmit={(event) => void createCredential(event)}>
            <label className="ea-form-field">
              <span>{messages.kbProviderCredentialDisplayName}</span>
              <input
                aria-label={messages.kbProviderCredentialDisplayName}
                value={credentialDisplayName}
                disabled={credentialBusy}
                placeholder={messages.kbProviderCredentialDisplayNamePlaceholder}
                onChange={(event) => setCredentialDisplayName(event.target.value)}
              />
            </label>
            <label className="ea-form-field">
              <span>{messages.kbProviderCredentialLocator}</span>
              <input
                aria-label={messages.kbProviderCredentialLocator}
                type="password"
                autoComplete="off"
                value={credentialLocator}
                disabled={credentialBusy}
                placeholder={messages.kbProviderCredentialLocatorPlaceholder}
                onChange={(event) => setCredentialLocator(event.target.value)}
              />
              <small>{messages.kbProviderCredentialLocatorHint}</small>
            </label>
            <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
              <button className="ea-button is-primary" type="submit" disabled={credentialBusy}>
                {credentialBusy ? messages.kbProviderCredentialCreating : messages.kbProviderCredentialCreate}
              </button>
            </div>
          </form>
        </div>
      ) : null}

      {externalProvider ? (
        <div className="ea-form-section">
          <h3 className="ea-form-section-title">{messages.kbProviderCredentialListTitle}</h3>
          {credentialState.status === 'loading' ? (
            <div className="ea-table-state" role="status">
              <span className="ea-spinner" /><strong>{messages.loading}</strong>
            </div>
          ) : null}
          {credentialState.status === 'error' ? (
            <div className="ea-message is-error" role="alert">
              <strong>{messages.error}</strong><p>{failureText(credentialState.reason, messages)}</p>
              <button
                className="ea-button"
                type="button"
                onClick={() => setCredentialRevision((value) => value + 1)}
              >
                {messages.retry}
              </button>
            </div>
          ) : null}
          {credentialState.status === 'ready' && credentialItems.length === 0 ? (
            <p className="ea-drawer-hint">{messages.kbProviderCredentialEmpty}</p>
          ) : null}
          {credentialState.status === 'ready' && credentialItems.length > 0 ? (
            <div className="ea-table-scroll">
              <table className="ea-table ea-kb-provider-credentials-table" aria-label={messages.kbProviderCredentialListTitle}>
                <thead><tr>
                  <th scope="col">{messages.kbProviderCredentialColumnName}</th>
                  <th scope="col">{messages.kbProviderCredentialColumnId}</th>
                  <th scope="col">{messages.kbProviderCredentialColumnState}</th>
                  <th scope="col">{messages.kbProviderCredentialColumnRotated}</th>
                  <th scope="col">{messages.kbProviderCredentialColumnActions}</th>
                </tr></thead>
                <tbody>
                  {credentialItems.map((credential) => (
                    <tr key={credential.id}>
                      <td><strong>{credential.displayName}</strong></td>
                      <td>{credential.id}</td>
                      <td>{credentialStateLabel(credential.rotationState, messages)}</td>
                      <td>{credential.lastRotatedAt ?? '—'}</td>
                      <td className="ea-table-actions">
                        <button
                          className="ea-button"
                          type="button"
                          disabled={credentialRowBusyId !== null}
                          onClick={() => beginRotateCredential(credential)}
                        >
                          {messages.kbProviderCredentialRotate}
                        </button>
                        <button
                          className="ea-button"
                          type="button"
                          disabled={credentialRowBusyId !== null}
                          onClick={() => void revokeCredential(credential)}
                        >
                          {messages.kbProviderCredentialRevoke}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : null}
          {credentialState.status === 'ready' && credentialState.hasMore && credentialState.nextCursor !== null ? (
            <div className="ea-pagination">
              <span />
              <button
                className="ea-button"
                type="button"
                disabled={loadingMoreCredentials}
                onClick={() => void loadMoreCredentials()}
              >
                {loadingMoreCredentials ? messages.loading : messages.loadMore}
              </button>
            </div>
          ) : null}
          {editingCredential !== undefined ? (
            <form onSubmit={(event) => void rotateCredential(event, editingCredential)}>
              <p className="ea-drawer-hint">
                {messages.kbProviderCredentialRotateTitle}: {editingCredential.displayName}
              </p>
              <label className="ea-form-field">
                <span>{messages.kbProviderCredentialNewSecret}</span>
                <input
                  aria-label={messages.kbProviderCredentialNewSecret}
                  type="password"
                  autoComplete="off"
                  value={editingLocator}
                  disabled={credentialRowBusyId !== null}
                  placeholder={messages.kbProviderCredentialLocatorPlaceholder}
                  onChange={(event) => setEditingLocator(event.target.value)}
                />
                <small>{messages.kbProviderCredentialLocatorHint}</small>
              </label>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
                <button
                  className="ea-button"
                  type="button"
                  disabled={credentialRowBusyId !== null}
                  onClick={() => {
                    setEditingCredentialId(null);
                    setEditingLocator('');
                  }}
                >
                  {messages.cancel}
                </button>
                <button className="ea-button is-primary" type="submit" disabled={credentialRowBusyId !== null}>
                  {credentialRowBusyId === editingCredential.id
                    ? messages.kbProviderCredentialRotating
                    : messages.kbProviderCredentialRotateSubmit}
                </button>
              </div>
            </form>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}

export function KnowledgeBasesPage({ service, locale, memberDirectory }: KnowledgeBasesPageProps) {
  const messages = knowledgeMessages(locale);
  const [activeTab, setActiveTab] = useState<KnowledgeBasesTab>('personal');
  const [settingsVisited, setSettingsVisited] = useState(false);
  const selectTab = (tab: KnowledgeBasesTab): void => {
    if (tab === 'settings') setSettingsVisited(true);
    setActiveTab(tab);
  };
  const [spaces, setSpaces] = useState<readonly KnowledgeSpaceSummary[] | null>(null);
  const spacesCache = useRef(new Map<KnowledgeSpaceScope, {
    readonly revision: number;
    readonly spaces: readonly KnowledgeSpaceSummary[];
    readonly nextCursor: string | null;
    readonly hasMore: boolean;
  }>());
  const [creatorNames, setCreatorNames] = useState<ReadonlyMap<string, string>>(new Map());
  const requestedCreatorIds = useRef(new Set<string>());
  const [spacesState, setSpacesState] = useState<LoadState>({ status: 'loading' });
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const [revision, setRevision] = useState(0);
  const [createOpen, setCreateOpen] = useState(false);
  const [detailSpaceId, setDetailSpaceId] = useState<string | null>(null);
  const spacesRequest = useRef(0);
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const activeScope: KnowledgeSpaceScope | null = activeTab === 'settings' ? null : activeTab;

  const refresh = useCallback(() => setRevision((value) => value + 1), []);

  // Resolve creator display names once per displayed page in a single batch;
  // never fetch members per row. A directory failure degrades to the unknown
  // member label while the space list stays usable.
  useEffect(() => {
    if (memberDirectory === undefined || spaces === null) return undefined;
    const ids = [...new Set(
      spaces
        .map((space) => space.createdBy)
        .filter((id): id is string => id !== null && !creatorNames.has(id) && !requestedCreatorIds.current.has(id)),
    )];
    if (ids.length === 0) return undefined;
    for (const id of ids) requestedCreatorIds.current.add(id);
    let active = true;
    void memberDirectory.resolveNames(ids).then((names) => {
      if (!active || names.size === 0) return;
      setCreatorNames((current) => {
        let changed = false;
        const next = new Map(current);
        for (const [id, name] of names) {
          if (!next.has(id) && name.trim().length > 0) {
            next.set(id, name);
            changed = true;
          }
        }
        return changed ? next : current;
      });
    }).catch(() => undefined);
    return () => { active = false; };
  }, [creatorNames, memberDirectory, spaces]);

  useEffect(() => {
    if (activeScope === null) return;
    const cached = spacesCache.current.get(activeScope);
    if (cached !== undefined && cached.revision === revision) {
      setSpaces(cached.spaces);
      setNextCursor(cached.nextCursor);
      setHasMore(cached.hasMore);
      setSpacesState({ status: 'ready' });
      return;
    }
    const current = ++spacesRequest.current;
    setSpacesState({ status: 'loading' });
    void service.listSpaces({ pageSize: PAGE_SIZE, scope: activeScope }).then((page) => {
      if (current !== spacesRequest.current) return;
      spacesCache.current.set(activeScope, {
        revision,
        spaces: page.items,
        nextCursor: page.nextCursor,
        hasMore: page.hasMore,
      });
      setSpaces(page.items);
      setNextCursor(page.nextCursor);
      setHasMore(page.hasMore);
      setSpacesState({ status: 'ready' });
    }).catch((reason: unknown) => {
      if (current === spacesRequest.current) setSpacesState({ status: 'error', reason });
    });
  }, [activeScope, revision, service]);

  const loadMore = async (): Promise<void> => {
    if (nextCursor === null || activeScope === null) return;
    try {
      const page = await service.listSpaces({ cursor: nextCursor, pageSize: PAGE_SIZE, scope: activeScope });
      const mergedSpaces = [...(spaces ?? []), ...page.items];
      spacesCache.current.set(activeScope, {
        revision,
        spaces: mergedSpaces,
        nextCursor: page.nextCursor,
        hasMore: page.hasMore,
      });
      setSpaces(mergedSpaces);
      setNextCursor(page.nextCursor);
      setHasMore(page.hasMore);
    } catch {
      setSpacesState({ status: 'error', reason: new Error('load more failed') });
    }
  };

  const handleTabKeyDown = (index: number) => (event: KeyboardEvent<HTMLButtonElement>): void => {
    const lastIndex = KNOWLEDGE_TABS.length - 1;
    let nextIndex: number | null = null;
    if (event.key === 'ArrowRight') nextIndex = index === lastIndex ? 0 : index + 1;
    if (event.key === 'ArrowLeft') nextIndex = index === 0 ? lastIndex : index - 1;
    if (event.key === 'Home') nextIndex = 0;
    if (event.key === 'End') nextIndex = lastIndex;
    if (nextIndex === null) return;
    event.preventDefault();
    const nextTab = KNOWLEDGE_TABS[nextIndex];
    if (nextTab !== undefined) selectTab(nextTab);
    tabRefs.current[nextIndex]?.focus();
  };

  return (
    <div className="ea-page-stack ea-knowledge-page ea-fill-page">
      <h2 className="ea-sr-only">{messages.kbTitle}</h2>
      <div className="ea-tabs" role="tablist" aria-label={messages.kbTitle}>
        {KNOWLEDGE_TABS.map((value, index) => (
          <button
            ref={(node) => { tabRefs.current[index] = node; }}
            key={value}
            id={`ea-knowledge-tab-${value}`}
            className={`ea-tab${activeTab === value ? ' is-active' : ''}`}
            type="button"
            role="tab"
            tabIndex={activeTab === value ? 0 : -1}
            aria-selected={activeTab === value}
            aria-controls="ea-knowledge-panel"
            onClick={() => selectTab(value)}
            onKeyDown={handleTabKeyDown(index)}
          >
            {tabLabel(value, messages)}
          </button>
        ))}
        {activeScope !== null ? (
          <div className="ea-tabs-actions">
            <button className="ea-button is-primary" type="button" onClick={() => setCreateOpen(true)}>+ {messages.kbNew}</button>
          </div>
        ) : null}
      </div>
      {settingsVisited ? (
        <div className="ea-knowledge-view" hidden={activeScope !== null}>
          <KnowledgeSettingsPanel service={service} messages={messages} />
        </div>
      ) : null}
      {activeScope !== null ? (
        <section
          id="ea-knowledge-panel"
          className="ea-panel ea-table-panel"
          role="tabpanel"
          aria-labelledby={`ea-knowledge-tab-${activeScope}`}
          aria-label={messages.kbTitle}
        >
          {spacesState.status === 'loading' ? <TableState title={messages.loading} loading /> : null}
          {spacesState.status === 'error' ? (
            <div className="ea-message is-error" role="alert">
              <strong>{messages.error}</strong><p>{failureText(spacesState.reason, messages)}</p>
              <button className="ea-button" type="button" onClick={refresh}>{messages.retry}</button>
            </div>
          ) : null}
          {spacesState.status === 'ready' && (spaces?.length ?? 0) === 0 ? <TableState title={messages.empty} /> : null}
          {spacesState.status === 'ready' && spaces !== null && spaces.length > 0 ? (
            <div className="ea-table-scroll">
              <table className="ea-table ea-knowledge-bases-table" aria-label={scopeLabel(activeScope, messages)}>
                <thead><tr>
                  <th scope="col">{messages.kbAvatar}</th>
                  <th scope="col">{messages.spaceId}</th>
                  <th scope="col">{messages.spaceName}</th>
                  <th scope="col">{messages.spaceStatus}</th>
                  <th scope="col">{messages.kbCreator}</th>
                  <th scope="col">{messages.description}</th>
                  <th scope="col">{messages.okf}</th>
                </tr></thead>
                <tbody>
                  {spaces.map((space) => (
                    <tr
                      key={space.id}
                      className="ea-knowledge-detail-row"
                      onClick={() => setDetailSpaceId(space.id)}
                    >
                      <td><span className="ea-knowledge-avatar" aria-hidden="true">{space.icon ?? KNOWLEDGE_DEFAULT_AVATAR}</span></td>
                      <td>{space.id}</td>
                      <td>
                        <button
                          type="button"
                          className="ea-text-button ea-knowledge-detail-link"
                          onClick={(event) => {
                            event.stopPropagation();
                            setDetailSpaceId(space.id);
                          }}
                        >
                          {space.name}
                        </button>
                      </td>
                      <td>{spaceStatusLabel(space.status, messages)}</td>
                      <td>{space.createdBy === null ? '—' : (creatorNames.get(space.createdBy) ?? messages.kbCreatorUnknown)}</td>
                      <td>{space.description ?? '—'}</td>
                      <td>{space.okfBundleInitialized ? messages.okfInitialized : messages.okfNotInitialized}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : null}
          {hasMore && nextCursor !== null ? (
            <div className="ea-pagination">
              <span />
              <button className="ea-button" type="button" onClick={() => void loadMore()}>{messages.loadMore}</button>
            </div>
          ) : null}
        </section>
      ) : null}
      {createOpen && activeScope !== null ? (
        <CreateKnowledgeSpaceDialog
          service={service}
          scope={activeScope}
          messages={messages}
          onClose={() => setCreateOpen(false)}
          onCreated={() => {
            setCreateOpen(false);
            refresh();
          }}
        />
      ) : null}
      {detailSpaceId !== null ? (
        <KnowledgeSpaceDetailDialog
          service={service}
          spaceId={detailSpaceId}
          memberDirectory={memberDirectory}
          messages={messages}
          onClose={() => setDetailSpaceId(null)}
        />
      ) : null}
    </div>
  );
}
