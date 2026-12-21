import { useCallback, useEffect, useId, useRef, useState, type FormEvent, type KeyboardEvent, type ReactNode } from 'react';
import type { ConsoleLocale } from '@sdkwork/enterprise-admin-pc-core';
import { knowledgeMessages, type KnowledgeMessages } from '../i18n.ts';
import {
  EnterpriseAdminKnowledgeServiceError,
  type EnterpriseAdminKnowledgeService,
  type KnowledgeSpaceScope,
  type KnowledgeSpaceSummary,
} from '../services/knowledgeService.ts';

export interface KnowledgeBasesPageProps {
  readonly service: EnterpriseAdminKnowledgeService;
  readonly locale: ConsoleLocale;
}

type LoadState =
  | { readonly status: 'loading' }
  | { readonly status: 'ready' }
  | { readonly status: 'error'; readonly reason: unknown };

const PAGE_SIZE = 20;
const KNOWLEDGE_SCOPES: readonly KnowledgeSpaceScope[] = ['personal', 'team', 'public', 'enterprise'];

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

export function KnowledgeBasesPage({ service, locale }: KnowledgeBasesPageProps) {
  const messages = knowledgeMessages(locale);
  const [scope, setScope] = useState<KnowledgeSpaceScope>('personal');
  const [spaces, setSpaces] = useState<readonly KnowledgeSpaceSummary[] | null>(null);
  const [spacesState, setSpacesState] = useState<LoadState>({ status: 'loading' });
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const [revision, setRevision] = useState(0);
  const [createOpen, setCreateOpen] = useState(false);
  const spacesRequest = useRef(0);
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const refresh = useCallback(() => setRevision((value) => value + 1), []);

  useEffect(() => {
    const current = ++spacesRequest.current;
    setSpacesState({ status: 'loading' });
    void service.listSpaces({ pageSize: PAGE_SIZE, scope }).then((page) => {
      if (current !== spacesRequest.current) return;
      setSpaces(page.items);
      setNextCursor(page.nextCursor);
      setHasMore(page.hasMore);
      setSpacesState({ status: 'ready' });
    }).catch((reason: unknown) => {
      if (current === spacesRequest.current) setSpacesState({ status: 'error', reason });
    });
  }, [revision, scope, service]);

  const loadMore = async (): Promise<void> => {
    if (nextCursor === null) return;
    try {
      const page = await service.listSpaces({ cursor: nextCursor, pageSize: PAGE_SIZE, scope });
      setSpaces((current) => [...(current ?? []), ...page.items]);
      setNextCursor(page.nextCursor);
      setHasMore(page.hasMore);
    } catch {
      setSpacesState({ status: 'error', reason: new Error('load more failed') });
    }
  };

  const handleTabKeyDown = (index: number) => (event: KeyboardEvent<HTMLButtonElement>): void => {
    const lastIndex = KNOWLEDGE_SCOPES.length - 1;
    let nextIndex: number | null = null;
    if (event.key === 'ArrowRight') nextIndex = index === lastIndex ? 0 : index + 1;
    if (event.key === 'ArrowLeft') nextIndex = index === 0 ? lastIndex : index - 1;
    if (event.key === 'Home') nextIndex = 0;
    if (event.key === 'End') nextIndex = lastIndex;
    if (nextIndex === null) return;
    event.preventDefault();
    const nextScope = KNOWLEDGE_SCOPES[nextIndex];
    if (nextScope !== undefined) setScope(nextScope);
    tabRefs.current[nextIndex]?.focus();
  };

  return (
    <div className="ea-page-stack ea-knowledge-page ea-fill-page">
      <h2 className="ea-sr-only">{messages.kbTitle}</h2>
      <div className="ea-tabs" role="tablist" aria-label={messages.kbTitle}>
        {KNOWLEDGE_SCOPES.map((value, index) => (
          <button
            ref={(node) => { tabRefs.current[index] = node; }}
            key={value}
            id={`ea-knowledge-tab-${value}`}
            className={`ea-tab${scope === value ? ' is-active' : ''}`}
            type="button"
            role="tab"
            tabIndex={scope === value ? 0 : -1}
            aria-selected={scope === value}
            aria-controls="ea-knowledge-panel"
            onClick={() => setScope(value)}
            onKeyDown={handleTabKeyDown(index)}
          >
            {scopeLabel(value, messages)}
          </button>
        ))}
        <div className="ea-tabs-actions">
          <button className="ea-button is-primary" type="button" onClick={() => setCreateOpen(true)}>+ {messages.kbNew}</button>
        </div>
      </div>
      <section
        id="ea-knowledge-panel"
        className="ea-panel ea-table-panel"
        role="tabpanel"
        aria-labelledby={`ea-knowledge-tab-${scope}`}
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
            <table className="ea-table ea-knowledge-bases-table" aria-label={scopeLabel(scope, messages)}>
              <thead><tr>
                <th scope="col">{messages.spaceId}</th>
                <th scope="col">{messages.spaceName}</th>
                <th scope="col">{messages.spaceStatus}</th>
                <th scope="col">{messages.description}</th>
                <th scope="col">{messages.okf}</th>
              </tr></thead>
              <tbody>
                {spaces.map((space) => (
                  <tr key={space.id}>
                    <td>{space.id}</td>
                    <td><strong>{space.name}</strong></td>
                    <td>{spaceStatusLabel(space.status, messages)}</td>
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
      {createOpen ? (
        <CreateKnowledgeSpaceDialog
          service={service}
          scope={scope}
          messages={messages}
          onClose={() => setCreateOpen(false)}
          onCreated={() => {
            setCreateOpen(false);
            refresh();
          }}
        />
      ) : null}
    </div>
  );
}
