import { useCallback, useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from 'react';
import {
  EnterpriseAdminPromptsServiceError,
  type EnterpriseAdminPromptDefinition,
  type EnterpriseAdminPromptPage,
  type EnterpriseAdminPromptVersion,
  type EnterpriseAdminPromptsService,
} from '../services/enterpriseAdminPromptsService.ts';
import { messagesFor, type InstructionsLocale, type InstructionsMessages } from '../i18n/manifest.ts';
import { useDialogFocus } from '../hooks/useDialogFocus.ts';

export interface AdminInstructionsPageProps {
  readonly service: EnterpriseAdminPromptsService;
  readonly locale: InstructionsLocale;
}

type InstructionsMessageIssue =
  | { readonly key: keyof InstructionsMessages }
  | { readonly reason: unknown };

type InstructionsNotice = 'created' | 'published';

const DEFAULT_PAGE_SIZE = 20;
const PAGE_SIZES = [10, 20, 50, 100] as const;
const SEARCH_DEBOUNCE_MS = 220;

export function formatMessage(template: string, values: Readonly<Record<string, string | number>>): string {
  return Object.entries(values).reduce((text, [key, value]) => text.replaceAll(`{${key}}`, String(value)), template);
}

export function instructionsFailure(reason: unknown, messages: InstructionsMessages): string {
  if (reason instanceof EnterpriseAdminPromptsServiceError) {
    const byCode: Readonly<Record<EnterpriseAdminPromptsServiceError['code'], string>> = {
      AUTH_REQUIRED: messages.authRequired,
      PERMISSION_DENIED: messages.permissionDenied,
      NOT_FOUND: messages.notFound,
      VALIDATION_FAILED: messages.validationFailed,
      CONFLICT: messages.conflict,
      NETWORK_FAILED: messages.networkFailed,
      TIMEOUT: messages.timeout,
      SERVER_FAILED: messages.serverFailed,
    };
    return byCode[reason.code];
  }
  return messages.operationFailed;
}

function issueMessage(issue: InstructionsMessageIssue | null, messages: InstructionsMessages): string {
  if (issue === null) return '';
  return 'reason' in issue ? instructionsFailure(issue.reason, messages) : messages[issue.key];
}

function formatDateTime(value: string | null, locale: InstructionsLocale, fallback: string): string {
  if (value === null) return fallback;
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? value
    : new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short' }).format(date);
}

function statusTone(status: string): 'active' | 'inactive' {
  const normalized = status.trim().toLowerCase();
  return normalized === 'active' || normalized === 'published' || normalized === 'enabled' || normalized === '1'
    ? 'active'
    : 'inactive';
}

function isPublishedVersion(version: EnterpriseAdminPromptVersion, definition: EnterpriseAdminPromptDefinition): boolean {
  return version.lifecycleStatus.trim().toLowerCase() === 'published'
    || version.id === definition.publishedVersionId;
}

export function AdminInstructionsPage({ service, locale }: AdminInstructionsPageProps) {
  const messages = messagesFor(locale);
  const formatNumber = useCallback((value: number): string => new Intl.NumberFormat(locale).format(value), [locale]);
  const [keyword, setKeyword] = useState('');
  const [debouncedKeyword, setDebouncedKeyword] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);
  const [result, setResult] = useState<EnterpriseAdminPromptPage | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<InstructionsMessageIssue | null>(null);
  const [operationError, setOperationError] = useState<InstructionsMessageIssue | null>(null);
  const [notice, setNotice] = useState<InstructionsNotice | null>(null);
  const [revision, setRevision] = useState(0);
  const [createOpen, setCreateOpen] = useState(false);
  const [detail, setDetail] = useState<EnterpriseAdminPromptDefinition | null>(null);
  const [detailRevision, setDetailRevision] = useState(0);
  const [publishingId, setPublishingId] = useState<string | null>(null);
  const requestRevision = useRef(0);
  const errorMessage = issueMessage(error, messages);
  const operationErrorMessage = issueMessage(operationError, messages);
  const noticeMessage = notice === null ? '' : notice === 'created' ? messages.createdSuccess : messages.publishSuccess;
  const definitions = result?.items ?? [];
  const currentPage = result?.page ?? page;
  const currentPageSize = result?.pageSize ?? pageSize;
  const total = result?.total ?? 0;
  const refresh = useCallback((): void => setRevision((value) => value + 1), []);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedKeyword(keyword.trim());
      setPage(1);
    }, SEARCH_DEBOUNCE_MS);
    return () => window.clearTimeout(timer);
  }, [keyword]);

  useEffect(() => {
    const controller = new AbortController();
    const request = ++requestRevision.current;
    setLoading(true);
    setError(null);
    const query = {
      page,
      pageSize,
      ...(debouncedKeyword.length > 0 ? { keyword: debouncedKeyword } : {}),
    };
    void service.listDefinitions(query).then((next) => {
      if (request !== requestRevision.current || controller.signal.aborted) return;
      setResult(next);
      const lastPage = Math.max(1, Math.ceil(next.total / next.pageSize));
      if (next.page > lastPage) setPage(lastPage);
    }).catch((reason: unknown) => {
      if (request === requestRevision.current && !controller.signal.aborted) setError({ reason });
    }).finally(() => {
      if (request === requestRevision.current && !controller.signal.aborted) setLoading(false);
    });
    return () => controller.abort();
  }, [debouncedKeyword, page, pageSize, revision, service]);

  const publish = async (definition: EnterpriseAdminPromptDefinition, versionId: string): Promise<void> => {
    if (publishingId !== null) return;
    setPublishingId(versionId);
    setOperationError(null);
    setNotice(null);
    try {
      const published = await service.publishVersion(definition.id, versionId);
      setDetail((current) => current !== null && current.id === definition.id
        ? { ...current, latestVersionId: published.id, publishedVersionId: published.id }
        : current);
      setDetailRevision((value) => value + 1);
      setNotice('published');
      refresh();
    } catch (reason) {
      setOperationError({ reason });
    } finally {
      setPublishingId(null);
    }
  };

  return (
    <div className="ea-page-stack ea-fill-page">
      <h2 className="ea-sr-only">{messages.title}</h2>

      {operationErrorMessage ? (
        <div className="ea-message is-error" role="alert">
          <strong>{messages.operationFailed}</strong>
          <p>{operationErrorMessage}</p>
          <button className="ea-text-button" type="button" onClick={() => setOperationError(null)}>{messages.close}</button>
        </div>
      ) : null}
      {noticeMessage ? (
        <div className="ea-message is-success" role="status">
          {noticeMessage}
          <button className="ea-text-button" type="button" onClick={() => setNotice(null)}>{messages.close}</button>
        </div>
      ) : null}

      <section className="ea-panel ea-table-panel" aria-label={messages.title}>
        <div className="ea-table-toolbar">
          <label className="ea-search-field">
            <input
              value={keyword}
              onChange={(event) => setKeyword(event.target.value)}
              placeholder={messages.searchPlaceholder}
              aria-label={messages.search}
            />
            {keyword.length > 0 ? (
              <button type="button" aria-label={messages.resetFilters} onClick={() => setKeyword('')}>×</button>
            ) : null}
          </label>
          <span className="ea-toolbar-spacer" />
          <span className="ea-result-count">{formatMessage(messages.records, { total: formatNumber(total) })}</span>
          <button className="ea-button" type="button" disabled={loading} onClick={refresh}>{messages.retry}</button>
          <button className="ea-button is-primary" type="button" onClick={() => setCreateOpen(true)}>+ {messages.create}</button>
        </div>
        <div className="ea-table-scroll">
          <table className="ea-table ea-instructions-table">
            <thead>
              <tr>
                <th>{messages.name}</th>
                <th>{messages.category}</th>
                <th>{messages.status}</th>
                <th>{messages.updatedAt}</th>
                <th className="ea-action-cell">{messages.actions}</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={5}><TableState title={messages.loading} loading /></td></tr>
              ) : errorMessage ? (
                <tr><td colSpan={5}><TableState alert title={messages.loadFailed} description={errorMessage} action={<button className="ea-button" type="button" onClick={refresh}>{messages.retry}</button>} /></td></tr>
              ) : definitions.length > 0 ? definitions.map((definition) => {
                const latestVersionId = definition.latestVersionId;
                return (
                  <tr key={definition.id}>
                    <td>
                      <div className="ea-table-title">
                        <span>{definition.name}</span>
                        <small>{definition.promptKey.length > 0 ? definition.promptKey : definition.id}</small>
                      </div>
                    </td>
                    <td>{definition.categoryCode ?? definition.categoryId ?? messages.uncategorized}</td>
                    <td>
                      <span className={`ea-status-badge is-${statusTone(definition.status)}`}>
                        <i />{definition.status.length > 0 ? definition.status : messages.notAvailable}
                      </span>
                    </td>
                    <td><time dateTime={definition.updatedAt ?? undefined}>{formatDateTime(definition.updatedAt, locale, messages.notAvailable)}</time></td>
                    <td className="ea-action-cell">
                      <button type="button" onClick={() => setDetail(definition)}>{messages.open}</button>
                      {latestVersionId !== null && latestVersionId !== definition.publishedVersionId ? (
                        <button type="button" disabled={publishingId !== null} onClick={() => void publish(definition, latestVersionId)}>
                          {publishingId === latestVersionId ? messages.publishing : messages.publish}
                        </button>
                      ) : null}
                    </td>
                  </tr>
                );
              }) : (
                <tr>
                  <td colSpan={5}>
                    <TableState
                      title={debouncedKeyword.length > 0 ? messages.noResults : messages.empty}
                      action={debouncedKeyword.length > 0 ? (
                        <button className="ea-button" type="button" onClick={() => { setKeyword(''); setPage(1); }}>{messages.resetFilters}</button>
                      ) : (
                        <button className="ea-button is-primary" type="button" onClick={() => setCreateOpen(true)}>+ {messages.create}</button>
                      )}
                      {...(debouncedKeyword.length > 0 ? {} : { description: messages.emptyHint })}
                    />
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <Pagination
          page={currentPage}
          pageSize={currentPageSize}
          total={total}
          loading={loading}
          messages={messages}
          formatNumber={formatNumber}
          onPage={setPage}
          onPageSize={(size) => { setPageSize(size); setPage(1); }}
        />
      </section>

      {detail !== null ? (
        <InstructionDetailDrawer
          definition={detail}
          service={service}
          locale={locale}
          revision={detailRevision}
          publishingId={publishingId}
          messages={messages}
          onPublish={(versionId) => void publish(detail, versionId)}
          onClose={() => setDetail(null)}
        />
      ) : null}

      {createOpen ? (
        <CreateInstructionDialog
          service={service}
          messages={messages}
          onClose={() => setCreateOpen(false)}
          onCreated={() => {
            setCreateOpen(false);
            setNotice('created');
            refresh();
          }}
        />
      ) : null}
    </div>
  );
}

function TableState({ title, description, loading = false, alert = false, action }: {
  readonly title: string;
  readonly description?: string;
  readonly loading?: boolean;
  readonly alert?: boolean;
  readonly action?: ReactNode;
}) {
  return (
    <div className="ea-table-state" role={alert ? 'alert' : undefined}>
      {loading ? <span className="ea-loading-dot" /> : null}
      <strong>{title}</strong>
      {description !== undefined ? <p>{description}</p> : null}
      {action}
    </div>
  );
}

function Pagination({ page, pageSize, total, loading, messages, formatNumber, onPage, onPageSize }: {
  readonly page: number;
  readonly pageSize: number;
  readonly total: number;
  readonly loading: boolean;
  readonly messages: InstructionsMessages;
  readonly formatNumber: (value: number) => string;
  readonly onPage: (page: number) => void;
  readonly onPageSize: (size: number) => void;
}) {
  const [jump, setJump] = useState('');
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const pages = [...new Set([1, page - 1, page, page + 1, totalPages])]
    .filter((value) => value >= 1 && value <= totalPages)
    .sort((left, right) => left - right);
  return (
    <footer className="ea-pagination">
      <span>{formatMessage(messages.records, { total: formatNumber(total) })}</span>
      <div className="ea-pagination-controls">
        <label className="ea-page-size-field"><select aria-label={messages.perPage} value={pageSize} disabled={loading} onChange={(event) => onPageSize(Number(event.target.value))}>{PAGE_SIZES.map((size) => <option key={size} value={size}>{formatNumber(size)} {messages.perPage}</option>)}</select></label>
        <span>{formatMessage(messages.pageSummary, { page: formatNumber(page), totalPages: formatNumber(totalPages) })}</span>
        <button className="ea-button" type="button" aria-label={messages.previousPage} disabled={loading || page <= 1} onClick={() => onPage(page - 1)}>‹</button>
        <div className="ea-pagination-pages">
          {pages.map((value, index) => {
            const previous = pages[index - 1];
            return (
              <span className="ea-pagination-page-wrap" key={value}>
                {previous !== undefined && value - previous > 1 ? <i className="ea-pagination-ellipsis">…</i> : null}
                <button
                  className={`ea-page-number${value === page ? ' is-active' : ''}`}
                  type="button"
                  aria-current={value === page ? 'page' : undefined}
                  disabled={loading}
                  onClick={() => onPage(value)}
                >
                  {formatNumber(value)}
                </button>
              </span>
            );
          })}
        </div>
        <button className="ea-button" type="button" aria-label={messages.nextPage} disabled={loading || page >= totalPages} onClick={() => onPage(page + 1)}>›</button>
        <form className="ea-page-jump" onSubmit={(event) => { event.preventDefault(); const target = Number(jump); if (Number.isSafeInteger(target) && target >= 1 && target <= totalPages) onPage(target); setJump(''); }}><input aria-label={messages.jumpToPage} inputMode="numeric" value={jump} disabled={loading} onChange={(event) => setJump(event.target.value)} /><button className="ea-button" type="submit" disabled={loading || jump.length === 0}>{messages.goToPage}</button></form>
      </div>
    </footer>
  );
}

function CreateInstructionDialog({ service, messages, onClose, onCreated }: {
  readonly service: EnterpriseAdminPromptsService;
  readonly messages: InstructionsMessages;
  readonly onClose: () => void;
  readonly onCreated: () => void;
}) {
  const titleId = useId();
  const dialogRef = useRef<HTMLElement | null>(null);
  const nameRef = useRef<HTMLInputElement | null>(null);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [content, setContent] = useState('');
  const [category, setCategory] = useState('');
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState<InstructionsMessageIssue | null>(null);
  useDialogFocus(true, () => { if (!busy) onClose(); }, dialogRef, nameRef);

  const submit = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();
    if (busy) return;
    if (name.trim().length === 0) {
      setFormError({ key: 'nameRequired' });
      nameRef.current?.focus();
      return;
    }
    if (content.trim().length === 0) {
      setFormError({ key: 'contentRequired' });
      return;
    }
    setBusy(true);
    setFormError(null);
    try {
      const trimmedDescription = description.trim();
      const trimmedCategory = category.trim();
      await service.createDefinition({
        name: name.trim(),
        content: content.trim(),
        ...(trimmedDescription.length > 0 ? { description: trimmedDescription } : {}),
        ...(trimmedCategory.length > 0 ? { category: trimmedCategory } : {}),
      });
      onCreated();
    } catch (reason) {
      setFormError({ reason });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="ea-overlay"
      role="presentation"
      onMouseDown={(event) => { if (event.target === event.currentTarget && !busy) onClose(); }}
    >
      <section ref={dialogRef} className="ea-confirm-dialog" role="dialog" aria-modal="true" aria-labelledby={titleId}>
        <header className="ea-drawer-header">
          <div>
            <h2 id={titleId}>{messages.createTitle}</h2>
          </div>
          <button className="ea-icon-button" type="button" aria-label={messages.close} disabled={busy} onClick={onClose}>×</button>
        </header>
        <form className="ea-drawer-form" onSubmit={(event) => void submit(event)}>
          <div className="ea-drawer-body">
            <p className="ea-drawer-hint">{messages.createDescription}</p>
            {formError ? <div className="ea-message is-error" role="alert">{issueMessage(formError, messages)}</div> : null}
            <label className="ea-form-field">
              <span className="ea-form-label">{messages.name} <em>*</em></span>
              <input
                ref={nameRef}
                value={name}
                maxLength={120}
                placeholder={messages.namePlaceholder}
                onChange={(event) => setName(event.target.value)}
              />
            </label>
            <label className="ea-form-field">
              <span className="ea-form-label">{messages.descriptionLabel}</span>
              <textarea
                value={description}
                maxLength={2000}
                rows={3}
                placeholder={messages.descriptionPlaceholder}
                onChange={(event) => setDescription(event.target.value)}
              />
            </label>
            <label className="ea-form-field">
              <span className="ea-form-label">{messages.contentLabel} <em>*</em></span>
              <textarea
                value={content}
                rows={8}
                placeholder={messages.contentPlaceholder}
                onChange={(event) => setContent(event.target.value)}
              />
            </label>
            <label className="ea-form-field">
              <span className="ea-form-label">{messages.categoryLabel}</span>
              <input
                value={category}
                maxLength={120}
                placeholder={messages.categoryPlaceholder}
                onChange={(event) => setCategory(event.target.value)}
              />
            </label>
          </div>
          <footer className="ea-confirm-actions">
            <button className="ea-button" type="button" disabled={busy} onClick={onClose}>{messages.cancel}</button>
            <button className="ea-button is-primary" type="submit" disabled={busy}>{busy ? messages.creating : messages.create}</button>
          </footer>
        </form>
      </section>
    </div>
  );
}

function InstructionDetailDrawer({ definition, service, locale, revision, publishingId, messages, onPublish, onClose }: {
  readonly definition: EnterpriseAdminPromptDefinition;
  readonly service: EnterpriseAdminPromptsService;
  readonly locale: InstructionsLocale;
  readonly revision: number;
  readonly publishingId: string | null;
  readonly messages: InstructionsMessages;
  readonly onPublish: (versionId: string) => void;
  readonly onClose: () => void;
}) {
  const titleId = useId();
  const dialogRef = useRef<HTMLElement | null>(null);
  const closeRef = useRef<HTMLButtonElement | null>(null);
  const [versions, setVersions] = useState<readonly EnterpriseAdminPromptVersion[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<InstructionsMessageIssue | null>(null);
  const [versionRevision, setVersionRevision] = useState(0);
  const errorMessage = issueMessage(error, messages);
  useDialogFocus(true, onClose, dialogRef, closeRef);

  useEffect(() => {
    let current = true;
    setLoading(true);
    setError(null);
    void service.listVersions(definition.id).then((next) => {
      if (current) setVersions(next);
    }).catch((reason: unknown) => {
      if (current) setError({ reason });
    }).finally(() => {
      if (current) setLoading(false);
    });
    return () => { current = false; };
  }, [definition.id, revision, service, versionRevision]);

  const latestVersion = versions.find((version) => version.id === definition.latestVersionId) ?? versions[0];

  return (
    <div
      className="ea-overlay ea-drawer-overlay"
      role="presentation"
      onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}
    >
      <aside ref={dialogRef} className="ea-drawer" role="dialog" aria-modal="true" aria-labelledby={titleId}>
        <header className="ea-drawer-header">
          <div>
            <h2 id={titleId}>{definition.name}</h2>
          </div>
          <button ref={closeRef} className="ea-icon-button" type="button" aria-label={messages.close} onClick={onClose}>×</button>
        </header>
        <div className="ea-drawer-body">
          {errorMessage ? (
            <div className="ea-message is-error" role="alert">
              {errorMessage}
              <button className="ea-text-button" type="button" onClick={() => setVersionRevision((value) => value + 1)}>{messages.retry}</button>
            </div>
          ) : null}
          <div className="ea-detail-list">
            <div><span>{messages.promptKey}</span><strong>{definition.promptKey.length > 0 ? definition.promptKey : definition.id}</strong></div>
            <div><span>{messages.descriptionLabel}</span><strong>{definition.description ?? messages.descriptionValue}</strong></div>
            <div><span>{messages.category}</span><strong>{definition.categoryCode ?? definition.categoryId ?? messages.uncategorized}</strong></div>
            <div><span>{messages.status}</span><strong>{definition.status.length > 0 ? definition.status : messages.notAvailable}</strong></div>
            <div><span>{messages.latestVersion}</span><strong>{definition.latestVersionId ?? messages.noVersion}</strong></div>
            <div><span>{messages.publishedVersion}</span><strong>{definition.publishedVersionId ?? messages.noVersion}</strong></div>
            <div><span>{messages.createdAt}</span><strong>{formatDateTime(definition.createdAt, locale, messages.notAvailable)}</strong></div>
            <div><span>{messages.updatedAt}</span><strong>{formatDateTime(definition.updatedAt, locale, messages.notAvailable)}</strong></div>
          </div>
          <h3>{messages.latestContent}</h3>
          <pre className="ea-detail-note">
            {loading ? messages.loadingVersions : latestVersion !== undefined && latestVersion.content.length > 0 ? latestVersion.content : messages.contentEmpty}
          </pre>
          <h3>{messages.versionsTitle}</h3>
          {loading ? (
            <TableState title={messages.loadingVersions} loading />
          ) : versions.length === 0 ? (
            <TableState title={messages.versionsEmpty} />
          ) : (
            <div className="ea-table-scroll">
              <table className="ea-table ea-instruction-versions-table">
                <thead>
                  <tr>
                    <th>{messages.versionNumber}</th>
                    <th>{messages.versionTitle}</th>
                    <th>{messages.lifecycle}</th>
                    <th>{messages.publishedAt}</th>
                    <th className="ea-action-cell">{messages.actions}</th>
                  </tr>
                </thead>
                <tbody>
                  {versions.map((version) => (
                    <tr key={version.id}>
                      <td>{version.versionNo}</td>
                      <td>{version.title.length > 0 ? version.title : messages.notAvailable}</td>
                      <td>
                        <span className={`ea-status-badge is-${isPublishedVersion(version, definition) ? 'active' : 'inactive'}`}>
                          <i />{version.lifecycleStatus.length > 0 ? version.lifecycleStatus : messages.notAvailable}
                        </span>
                      </td>
                      <td>{formatDateTime(version.publishedAt, locale, messages.notAvailable)}</td>
                      <td className="ea-action-cell">
                        <button
                          type="button"
                          disabled={isPublishedVersion(version, definition) || publishingId !== null}
                          onClick={() => onPublish(version.id)}
                        >
                          {publishingId === version.id ? messages.publishing : messages.publish}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
        <footer className="ea-drawer-footer">
          <button className="ea-button" type="button" onClick={onClose}>{messages.close}</button>
        </footer>
      </aside>
    </div>
  );
}
