import { useCallback, useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { EnterpriseAdminModal } from '../components/EnterpriseAdminModal.tsx';
import { modelsMessagesFor, type ModelsPageMessages } from '../i18n/index.ts';
import {
  ENTERPRISE_ADMIN_MODEL_CREATE_TYPES,
  EnterpriseAdminModelsServiceError,
  EnterpriseAdminModelsValidationError,
  type EnterpriseAdminModel,
  type EnterpriseAdminModelCreateType,
  type EnterpriseAdminModelStatus,
  type EnterpriseAdminModelType,
  type EnterpriseAdminModelsListQuery,
  type EnterpriseAdminModelsPage,
  type EnterpriseAdminModelsService,
  type EnterpriseAdminModelVendor,
} from '../services/enterpriseAdminModelsService.ts';

const DEFAULT_PAGE_SIZE = 20;
const PAGE_SIZES = [10, 20, 50, 100] as const;
const SEARCH_DEBOUNCE_MS = 220;
const TOKEN_PATTERN = /^[1-9][0-9]*$/u;

type PageNotice = 'createdSuccess' | 'updatedSuccess' | 'deletedSuccess';
type MessageIssue = { readonly key: keyof ModelsPageMessages } | { readonly reason: unknown };

export function formatMessage(template: string, values: Readonly<Record<string, string | number>>): string {
  return Object.entries(values).reduce((text, [key, value]) => text.replaceAll(`{${key}}`, String(value)), template);
}

export function modelsFailureMessage(reason: unknown, messages: ModelsPageMessages): string {
  if (reason instanceof EnterpriseAdminModelsServiceError) {
    const messagesByCode: Readonly<Record<EnterpriseAdminModelsServiceError['code'], string>> = {
      AUTH_REQUIRED: messages.authRequired,
      PERMISSION_DENIED: messages.permissionDenied,
      NOT_FOUND: messages.notFound,
      VALIDATION_FAILED: messages.validationFailed,
      CONFLICT: messages.conflict,
      NETWORK_FAILED: messages.networkFailed,
      TIMEOUT: messages.timeout,
      SERVER_FAILED: messages.serverFailed,
    };
    return messagesByCode[reason.code];
  }
  if (reason instanceof EnterpriseAdminModelsValidationError) return messages.validationFailed;
  return messages.operationFailed;
}

function issueMessage(issue: MessageIssue | null, messages: ModelsPageMessages): string {
  if (issue === null) return '';
  return 'reason' in issue ? modelsFailureMessage(issue.reason, messages) : messages[issue.key];
}

export function modelStatusLabel(status: EnterpriseAdminModelStatus, messages: ModelsPageMessages): string {
  return status === 'active' ? messages.statusActive : messages.statusInactive;
}

export function modelTypeLabel(
  type: EnterpriseAdminModelType | EnterpriseAdminModelCreateType,
  messages: ModelsPageMessages,
): string {
  const labels: Readonly<Record<EnterpriseAdminModelType | EnterpriseAdminModelCreateType, string>> = {
    chat: messages.typeChat,
    image: messages.typeImage,
    audio: messages.typeAudio,
    embedding: messages.typeEmbedding,
    music: messages.typeMusic,
    'sound-effect': messages.typeSoundEffect,
    video: messages.typeVideo,
    rerank: messages.typeRerank,
    moderation: messages.typeModeration,
  };
  return labels[type];
}

/**
 * Map a model's published read type onto the closest creatable wire type.
 *
 * The admin read contract keeps its pre-existing label enum, so legacy
 * `music` / `sound-effect` models have no dedicated create value; `audio` is
 * the family they normalize into. The edit dialog only submits a type when the
 * operator actually changes it, so opening such a model never rewrites its
 * capability.
 */
function createTypeForModel(type: EnterpriseAdminModelType): EnterpriseAdminModelCreateType {
  switch (type) {
    case 'music':
    case 'sound-effect':
      return 'audio';
    default:
      return type;
  }
}

function TableState({
  title,
  description,
  loading = false,
  alert = false,
  action,
}: {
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
      {description === undefined ? null : <p>{description}</p>}
      {action}
    </div>
  );
}

function Pagination({
  page,
  pageSize,
  totalPages,
  total,
  loading,
  messages,
  locale,
  onPage,
  onPageSize,
}: {
  readonly page: number;
  readonly pageSize: number;
  readonly totalPages: number;
  readonly total: number;
  readonly loading: boolean;
  readonly messages: ModelsPageMessages;
  readonly locale: 'zh-CN' | 'en-US';
  readonly onPage: (page: number) => void;
  readonly onPageSize: (size: number) => void;
}) {
  const [jump, setJump] = useState('');
  const formatNumber = (value: number): string => new Intl.NumberFormat(locale).format(value);
  const pages = [...new Set([1, page - 1, page, page + 1, totalPages])]
    .filter((value) => value >= 1 && value <= totalPages)
    .sort((left, right) => left - right);
  return (
    <div className="ea-pagination">
      <span className="ea-pagination-summary">{formatMessage(messages.records, { total: formatNumber(total) })}</span>
      <div className="ea-pagination-controls">
        <label className="ea-page-size-field"><select aria-label={messages.perPage} value={pageSize} disabled={loading} onChange={(event) => onPageSize(Number(event.target.value))}>{PAGE_SIZES.map((size) => <option key={size} value={size}>{formatNumber(size)} {messages.perPage}</option>)}</select></label>
        <button className="ea-button" type="button" aria-label={messages.previousPage} disabled={loading || page <= 1} onClick={() => onPage(page - 1)}>‹</button>
        <div className="ea-pagination-pages">
          {pages.map((value, index) => (
            <span className="ea-pagination-page-wrap" key={value}>
              {index > 0 && value - (pages[index - 1] ?? value) > 1 ? <i className="ea-pagination-ellipsis">…</i> : null}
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
          ))}
        </div>
        <span>{formatMessage(messages.pageIndicator, { page: formatNumber(page), totalPages: formatNumber(totalPages) })}</span>
        <button className="ea-button" type="button" aria-label={messages.nextPage} disabled={loading || page >= totalPages} onClick={() => onPage(page + 1)}>›</button>
        <form className="ea-page-jump" onSubmit={(event) => { event.preventDefault(); const target = Number(jump); if (Number.isSafeInteger(target) && target >= 1 && target <= totalPages) onPage(target); setJump(''); }}><input aria-label={messages.jumpToPage} inputMode="numeric" value={jump} disabled={loading} onChange={(event) => setJump(event.target.value)} /><button className="ea-button" type="submit" disabled={loading || jump.length === 0}>{messages.goToPage}</button></form>
      </div>
    </div>
  );
}

export function AdminModelsPage({ service, locale }: {
  readonly service: EnterpriseAdminModelsService;
  readonly locale: 'zh-CN' | 'en-US';
}) {
  const messages = modelsMessagesFor(locale);
  const formatNumber = useCallback((value: number): string => new Intl.NumberFormat(locale).format(value), [locale]);
  const [keyword, setKeyword] = useState('');
  const [debouncedKeyword, setDebouncedKeyword] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);
  const [result, setResult] = useState<EnterpriseAdminModelsPage | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<MessageIssue | null>(null);
  const [notice, setNotice] = useState<PageNotice | null>(null);
  const [revision, setRevision] = useState(0);
  const [vendors, setVendors] = useState<readonly EnterpriseAdminModelVendor[]>([]);
  const [vendorsState, setVendorsState] = useState<'loading' | 'ready' | 'failed'>('loading');
  const [vendorRevision, setVendorRevision] = useState(0);
  const [detail, setDetail] = useState<EnterpriseAdminModel | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [editing, setEditing] = useState<EnterpriseAdminModel | null>(null);
  const [pendingDelete, setPendingDelete] = useState<EnterpriseAdminModel | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const requestRevision = useRef(0);
  const errorMessage = issueMessage(error, messages);
  const noticeMessage = notice === null ? '' : messages[notice];
  const models = result?.items ?? [];
  const totalPages = Math.max(1, Math.ceil((result?.total ?? 0) / (result?.pageSize ?? pageSize)));
  const refresh = useCallback((): void => setRevision((value) => value + 1), []);

  const vendorName = useCallback((model: EnterpriseAdminModel): string => {
    const vendor = vendors.find((entry) => entry.id === model.vendorId);
    return vendor?.name ?? model.vendorCode;
  }, [vendors]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedKeyword(keyword.trim());
      setPage(1);
    }, SEARCH_DEBOUNCE_MS);
    return () => window.clearTimeout(timer);
  }, [keyword]);

  useEffect(() => {
    const controller = new AbortController();
    let current = true;
    setVendorsState('loading');
    void service.listVendors(controller.signal).then((next) => {
      if (!current) return;
      setVendors(next);
      setVendorsState('ready');
    }).catch(() => {
      if (current && !controller.signal.aborted) setVendorsState('failed');
    });
    return () => {
      current = false;
      controller.abort();
    };
  }, [service, vendorRevision]);

  useEffect(() => {
    const controller = new AbortController();
    const request = ++requestRevision.current;
    setLoading(true);
    setError(null);
    const query: EnterpriseAdminModelsListQuery = {
      page,
      pageSize,
      signal: controller.signal,
      ...(debouncedKeyword.length > 0 ? { keyword: debouncedKeyword } : {}),
    };
    void service.listModels(query).then((next) => {
      if (request !== requestRevision.current || controller.signal.aborted) return;
      setResult(next);
      const lastPage = Math.max(1, Math.ceil(next.total / next.pageSize));
      if (next.page > lastPage) setPage(lastPage);
    }).catch((reason: unknown) => {
      if (request === requestRevision.current && !controller.signal.aborted) setError({ reason });
    }).finally(() => {
      if (request === requestRevision.current && !controller.signal.aborted) setLoading(false);
    });
    return () => {
      controller.abort();
    };
  }, [debouncedKeyword, page, pageSize, revision, service]);

  const openCreate = (): void => {
    setNotice(null);
    setCreateOpen(true);
  };

  const openEdit = (model: EnterpriseAdminModel): void => {
    setDetail(null);
    setNotice(null);
    setEditing(model);
  };

  const resetFilters = (): void => {
    setKeyword('');
    setPage(1);
  };

  const confirmDelete = async (): Promise<void> => {
    if (pendingDelete === null || deleteBusy) return;
    setDeleteBusy(true);
    setError(null);
    setNotice(null);
    try {
      await service.deleteModel(pendingDelete.id);
      setNotice('deletedSuccess');
      setPendingDelete(null);
      refresh();
    } catch (reason) {
      setError({ reason });
      setPendingDelete(null);
    } finally {
      setDeleteBusy(false);
    }
  };

  return (
    <div className="ea-page-stack">
      <h2 className="ea-sr-only">{messages.title}</h2>

      {errorMessage.length > 0 ? (
        <div className="ea-message is-error" role="alert">
          <strong>{messages.operationFailed}</strong>
          <p>{errorMessage}</p>
          <button className="ea-text-button" type="button" onClick={() => setError(null)}>{messages.close}</button>
        </div>
      ) : null}
      {noticeMessage.length > 0 ? (
        <div className="ea-message is-success" role="status">
          {noticeMessage}
          <button className="ea-text-button" type="button" onClick={() => setNotice(null)}>{messages.close}</button>
        </div>
      ) : null}

      <section className="ea-panel ea-table-panel">
        <div className="ea-table-toolbar">
          <label className="ea-search-field">
            <input
              value={keyword}
              placeholder={messages.searchPlaceholder}
              aria-label={messages.search}
              onChange={(event) => setKeyword(event.target.value)}
            />
            {keyword.length > 0 ? <button type="button" aria-label={messages.resetFilters} onClick={resetFilters}>×</button> : null}
          </label>
          {vendorsState === 'failed' ? (
            <button className="ea-button" type="button" onClick={() => setVendorRevision((value) => value + 1)}>{messages.retry}</button>
          ) : null}
          <span className="ea-toolbar-spacer" />
          <button className="ea-button" type="button" disabled={loading} onClick={refresh}>{messages.retry}</button>
          <button className="ea-button is-primary" type="button" onClick={openCreate}>+ {messages.create}</button>
        </div>
        <div className="ea-table-scroll">
          <table className="ea-table">
            <thead>
              <tr>
                <th>{messages.name}</th>
                <th>{messages.vendor}</th>
                <th>{messages.type}</th>
                <th>{messages.status}</th>
                <th>{messages.contextTokens}</th>
                <th className="ea-action-cell">{messages.actions}</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={6}><TableState title={messages.loading} loading /></td></tr>
              ) : errorMessage.length > 0 ? (
                <tr><td colSpan={6}><TableState alert title={messages.loadFailed} action={<button className="ea-button" type="button" onClick={refresh}>{messages.retry}</button>} /></td></tr>
              ) : models.length > 0 ? models.map((model) => (
                <tr key={model.id}>
                  <td>
                    <button className="ea-text-button" type="button" onClick={() => setDetail(model)}><strong>{model.displayName}</strong></button>
                    <br />
                    <small>{model.model}</small>
                  </td>
                  <td>{vendorName(model)}</td>
                  <td>{modelTypeLabel(model.type, messages)}</td>
                  <td>
                    <span className={`ea-status-badge is-${model.status === 'active' ? 'active' : 'inactive'}`}>
                      <i />{modelStatusLabel(model.status, messages)}
                    </span>
                  </td>
                  <td>{model.contextTokens === null ? messages.notProvided : formatNumber(model.contextTokens)}</td>
                  <td className="ea-action-cell">
                    <button type="button" onClick={() => setDetail(model)}>{messages.view}</button>
                    <button type="button" onClick={() => openEdit(model)}>{messages.edit}</button>
                    <button type="button" onClick={() => { setNotice(null); setPendingDelete(model); }}>{messages.delete}</button>
                  </td>
                </tr>
              )) : (
                <tr>
                  <td colSpan={6}>
                    <TableState
                      title={debouncedKeyword.length > 0 ? messages.noResults : messages.empty}
                      {...(debouncedKeyword.length > 0 ? { description: messages.noResultsHint } : { description: messages.emptyHint })}
                      action={debouncedKeyword.length > 0 ? <button className="ea-button" type="button" onClick={resetFilters}>{messages.resetFilters}</button> : null}
                    />
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <Pagination
          page={result?.page ?? page}
          pageSize={result?.pageSize ?? pageSize}
          totalPages={totalPages}
          total={result?.total ?? 0}
          loading={loading}
          messages={messages}
          locale={locale}
          onPage={setPage}
          onPageSize={(size) => { setPageSize(size); setPage(1); }}
        />
      </section>

      {detail !== null ? (
        <ModelDetailDrawer
          model={detail}
          vendorName={vendorName(detail)}
          messages={messages}
          locale={locale}
          onClose={() => setDetail(null)}
          onEdit={() => openEdit(detail)}
        />
      ) : null}

      {createOpen ? (
        <CreateModelDialog
          service={service}
          vendors={vendors}
          vendorsState={vendorsState}
          messages={messages}
          onClose={() => setCreateOpen(false)}
          onCreated={() => {
            setCreateOpen(false);
            setNotice('createdSuccess');
            refresh();
          }}
        />
      ) : null}

      {editing !== null ? (
        <EditModelDialog
          service={service}
          model={editing}
          messages={messages}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            setNotice('updatedSuccess');
            refresh();
          }}
        />
      ) : null}

      {pendingDelete !== null ? (
        <DeleteModelDialog
          model={pendingDelete}
          busy={deleteBusy}
          messages={messages}
          onClose={() => { if (!deleteBusy) setPendingDelete(null); }}
          onConfirm={() => void confirmDelete()}
        />
      ) : null}
    </div>
  );
}

function ModelDetailDrawer({
  model,
  vendorName,
  messages,
  locale,
  onClose,
  onEdit,
}: {
  readonly model: EnterpriseAdminModel;
  readonly vendorName: string;
  readonly messages: ModelsPageMessages;
  readonly locale: 'zh-CN' | 'en-US';
  readonly onClose: () => void;
  readonly onEdit: () => void;
}) {
  const titleId = useId();
  const closeRef = useRef<HTMLButtonElement>(null);
  const formatNumber = (value: number): string => new Intl.NumberFormat(locale).format(value);
  const regionPrices = model.regionPrices.length === 0
    ? messages.regionPricesEmpty
    : model.regionPrices.map((price) => `${price.regionCode}/${price.currency}: ${price.priceIn} → ${price.priceOut}`).join('; ');
  return (
    <EnterpriseAdminModal
      role="dialog"
      labelledBy={titleId}
      className="ea-drawer"
      overlayClassName="ea-drawer-overlay"
      initialFocusRef={closeRef}
      onClose={onClose}
    >
      <header className="ea-drawer-header">
        <div>
          <h2 id={titleId}>{model.displayName}</h2>
        </div>
        <button ref={closeRef} className="ea-icon-button" type="button" aria-label={messages.close} onClick={onClose}>×</button>
      </header>
      <div className="ea-drawer-body">
        <div className="ea-detail-list">
          <div><span>{messages.modelIdLabel}</span><strong>{model.model}</strong></div>
          <div><span>{messages.vendor}</span><strong>{vendorName} ({model.vendorCode})</strong></div>
          <div><span>{messages.type}</span><strong>{modelTypeLabel(model.type, messages)}</strong></div>
          <div><span>{messages.status}</span><strong>{modelStatusLabel(model.status, messages)}</strong></div>
          <div><span>{messages.contextTokens}</span><strong>{model.contextTokens === null ? messages.notProvided : formatNumber(model.contextTokens)}</strong></div>
          <div><span>{messages.maxOutputTokens}</span><strong>{model.maxOutputTokens === null ? messages.notProvided : formatNumber(model.maxOutputTokens)}</strong></div>
          <div><span>{messages.apiFormat}</span><strong>{model.apiFormat ?? messages.notProvided}</strong></div>
          <div><span>{messages.calls}</span><strong>{formatNumber(model.calls)}</strong></div>
          <div><span>{messages.supportsStreaming}</span><strong>{model.supportsStreaming ? messages.yes : messages.no}</strong></div>
          <div><span>{messages.supportsTools}</span><strong>{model.supportsTools ? messages.yes : messages.no}</strong></div>
          <div><span>{messages.supportsJsonSchema}</span><strong>{model.supportsJsonSchema ? messages.yes : messages.no}</strong></div>
          <div><span>{messages.regionPrices}</span><strong>{regionPrices}</strong></div>
          <div><span>{messages.descriptionLabel}</span><strong>{model.description.length > 0 ? model.description : messages.descriptionEmpty}</strong></div>
        </div>
      </div>
      <footer className="ea-drawer-footer">
        <button className="ea-button" type="button" onClick={onClose}>{messages.close}</button>
        <button className="ea-button is-primary" type="button" onClick={onEdit}>{messages.edit}</button>
      </footer>
    </EnterpriseAdminModal>
  );
}

function CreateModelDialog({
  service,
  vendors,
  vendorsState,
  messages,
  onClose,
  onCreated,
}: {
  readonly service: EnterpriseAdminModelsService;
  readonly vendors: readonly EnterpriseAdminModelVendor[];
  readonly vendorsState: 'loading' | 'ready' | 'failed';
  readonly messages: ModelsPageMessages;
  readonly onClose: () => void;
  readonly onCreated: () => void;
}) {
  const titleId = useId();
  const nameRef = useRef<HTMLInputElement>(null);
  const [displayName, setDisplayName] = useState('');
  const [model, setModel] = useState('');
  const [vendorId, setVendorId] = useState(vendors[0]?.id ?? '');
  const [type, setType] = useState<EnterpriseAdminModelCreateType>('chat');
  const [contextTokens, setContextTokens] = useState('');
  const [description, setDescription] = useState('');
  const [busy, setBusy] = useState(false);
  const [formIssue, setFormIssue] = useState<MessageIssue | null>(null);
  const formErrorMessage = issueMessage(formIssue, messages);
  const vendorHint = vendorsState === 'loading'
    ? messages.vendorLoading
    : vendorsState === 'failed'
      ? messages.vendorLoadFailed
      : vendors.length === 0 ? messages.vendorEmpty : '';

  const submit = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();
    if (busy) return;
    if (displayName.trim().length === 0) {
      setFormIssue({ key: 'nameRequired' });
      nameRef.current?.focus();
      return;
    }
    if (model.trim().length === 0) {
      setFormIssue({ key: 'modelRequired' });
      return;
    }
    if (vendorId.length === 0) {
      setFormIssue({ key: 'vendorRequired' });
      return;
    }
    if (!TOKEN_PATTERN.test(contextTokens.trim())) {
      setFormIssue({ key: 'contextTokensInvalid' });
      return;
    }
    setBusy(true);
    setFormIssue(null);
    try {
      await service.createModel({
        vendorId,
        model: model.trim(),
        displayName: displayName.trim(),
        type,
        contextTokens: contextTokens.trim(),
        ...(description.trim().length > 0 ? { description: description.trim() } : {}),
      });
      onCreated();
    } catch (reason) {
      setFormIssue({ reason });
    } finally {
      setBusy(false);
    }
  };

  return (
    <EnterpriseAdminModal
      role="dialog"
      labelledBy={titleId}
      className="ea-drawer"
      overlayClassName="ea-drawer-overlay"
      busy={busy}
      initialFocusRef={nameRef}
      onClose={onClose}
    >
      <header className="ea-drawer-header">
        <div>
          <h2 id={titleId}>{messages.createTitle}</h2>
        </div>
        <button className="ea-icon-button" type="button" aria-label={messages.close} disabled={busy} onClick={onClose}>×</button>
      </header>
      <form className="ea-drawer-form" onSubmit={(event) => void submit(event)}>
        <div className="ea-drawer-body">
          <p className="ea-drawer-hint">{messages.createDescription}</p>
          {formErrorMessage.length > 0 ? <div className="ea-message is-error" role="alert">{formErrorMessage}</div> : null}
          <label className="ea-form-field">
            <span>{messages.displayNameLabel} <em>*</em></span>
            <input ref={nameRef} value={displayName} maxLength={128} disabled={busy} placeholder={messages.displayNamePlaceholder} onChange={(event) => setDisplayName(event.target.value)} />
          </label>
          <label className="ea-form-field">
            <span>{messages.modelIdentifierLabel} <em>*</em></span>
            <input value={model} maxLength={128} disabled={busy} placeholder={messages.modelIdentifierPlaceholder} onChange={(event) => setModel(event.target.value)} />
          </label>
          <label className="ea-form-field">
            <span>{messages.vendorLabel} <em>*</em></span>
            <select value={vendorId} disabled={busy || vendorsState === 'loading' || vendors.length === 0} onChange={(event) => setVendorId(event.target.value)}>
              <option value="">{messages.vendorPlaceholder}</option>
              {vendors.map((vendor) => <option key={vendor.id} value={vendor.id}>{vendor.name}</option>)}
            </select>
            {vendorHint.length > 0 ? <small>{vendorHint}</small> : null}
          </label>
          <label className="ea-form-field">
            <span>{messages.typeLabel} <em>*</em></span>
            <select value={type} disabled={busy} onChange={(event) => setType(event.target.value as EnterpriseAdminModelCreateType)}>
              <option value="">{messages.typePlaceholder}</option>
              {ENTERPRISE_ADMIN_MODEL_CREATE_TYPES.map((value) => <option key={value} value={value}>{modelTypeLabel(value, messages)}</option>)}
            </select>
          </label>
          <label className="ea-form-field">
            <span>{messages.contextTokensLabel} <em>*</em></span>
            <input value={contextTokens} inputMode="numeric" disabled={busy} placeholder={messages.contextTokensPlaceholder} onChange={(event) => setContextTokens(event.target.value)} />
            <small>{messages.contextTokensHint}</small>
          </label>
          <label className="ea-form-field">
            <span>{messages.descriptionLabel}</span>
            <textarea value={description} rows={4} maxLength={2048} disabled={busy} placeholder={messages.descriptionPlaceholder} onChange={(event) => setDescription(event.target.value)} />
          </label>
        </div>
        <footer className="ea-drawer-footer">
          <button className="ea-button" type="button" disabled={busy} onClick={onClose}>{messages.cancel}</button>
          <button className="ea-button is-primary" type="submit" disabled={busy}>{busy ? messages.creating : messages.create}</button>
        </footer>
      </form>
    </EnterpriseAdminModal>
  );
}

function EditModelDialog({
  service,
  model,
  messages,
  onClose,
  onSaved,
}: {
  readonly service: EnterpriseAdminModelsService;
  readonly model: EnterpriseAdminModel;
  readonly messages: ModelsPageMessages;
  readonly onClose: () => void;
  readonly onSaved: () => void;
}) {
  const titleId = useId();
  const nameRef = useRef<HTMLInputElement>(null);
  const [displayName, setDisplayName] = useState(model.displayName);
  const [description, setDescription] = useState(model.description);
  const [status, setStatus] = useState<EnterpriseAdminModelStatus>(model.status);
  const initialType = createTypeForModel(model.type);
  const [type, setType] = useState<EnterpriseAdminModelCreateType>(initialType);
  const [busy, setBusy] = useState(false);
  const [formIssue, setFormIssue] = useState<MessageIssue | null>(null);
  const formErrorMessage = issueMessage(formIssue, messages);

  const submit = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();
    if (busy) return;
    if (displayName.trim().length === 0) {
      setFormIssue({ key: 'nameRequired' });
      nameRef.current?.focus();
      return;
    }
    setBusy(true);
    setFormIssue(null);
    try {
      await service.updateModel(model.id, {
        displayName: displayName.trim(),
        description: description.trim(),
        status,
        // Only submit the type when the operator changed it: the published read
        // label is lossy for rerank/moderation/legacy alias models, so an
        // unchanged select must never rewrite the stored capability.
        ...(type === initialType ? {} : { type }),
      });
      onSaved();
    } catch (reason) {
      setFormIssue({ reason });
    } finally {
      setBusy(false);
    }
  };

  return (
    <EnterpriseAdminModal
      role="dialog"
      labelledBy={titleId}
      className="ea-drawer"
      overlayClassName="ea-drawer-overlay"
      busy={busy}
      initialFocusRef={nameRef}
      onClose={onClose}
    >
      <header className="ea-drawer-header">
        <div>
          <h2 id={titleId}>{messages.editTitle}</h2>
        </div>
        <button className="ea-icon-button" type="button" aria-label={messages.close} disabled={busy} onClick={onClose}>×</button>
      </header>
      <form className="ea-drawer-form" onSubmit={(event) => void submit(event)}>
        <div className="ea-drawer-body">
          <p className="ea-drawer-hint">{messages.editDescription}</p>
          {formErrorMessage.length > 0 ? <div className="ea-message is-error" role="alert">{formErrorMessage}</div> : null}
          <label className="ea-form-field">
            <span>{messages.displayNameLabel} <em>*</em></span>
            <input ref={nameRef} value={displayName} maxLength={128} disabled={busy} placeholder={messages.displayNamePlaceholder} onChange={(event) => setDisplayName(event.target.value)} />
          </label>
          <label className="ea-form-field">
            <span>{messages.typeLabel}</span>
            <select value={type} disabled={busy} onChange={(event) => setType(event.target.value as EnterpriseAdminModelCreateType)}>
              {ENTERPRISE_ADMIN_MODEL_CREATE_TYPES.map((value) => <option key={value} value={value}>{modelTypeLabel(value, messages)}</option>)}
            </select>
          </label>
          <label className="ea-form-field">
            <span>{messages.statusLabel}</span>
            <select value={status} disabled={busy} onChange={(event) => setStatus(event.target.value === 'active' ? 'active' : 'inactive')}>
              <option value="active">{messages.statusActive}</option>
              <option value="inactive">{messages.statusInactive}</option>
            </select>
          </label>
          <label className="ea-form-field">
            <span>{messages.descriptionLabel}</span>
            <textarea value={description} rows={4} maxLength={2048} disabled={busy} placeholder={messages.descriptionPlaceholder} onChange={(event) => setDescription(event.target.value)} />
          </label>
        </div>
        <footer className="ea-drawer-footer">
          <button className="ea-button" type="button" disabled={busy} onClick={onClose}>{messages.cancel}</button>
          <button className="ea-button is-primary" type="submit" disabled={busy}>{busy ? messages.saving : messages.save}</button>
        </footer>
      </form>
    </EnterpriseAdminModal>
  );
}

function DeleteModelDialog({
  model,
  busy,
  messages,
  onClose,
  onConfirm,
}: {
  readonly model: EnterpriseAdminModel;
  readonly busy: boolean;
  readonly messages: ModelsPageMessages;
  readonly onClose: () => void;
  readonly onConfirm: () => void;
}) {
  const titleId = useId();
  const cancelRef = useRef<HTMLButtonElement>(null);
  return (
    <EnterpriseAdminModal role="alertdialog" labelledBy={titleId} busy={busy} initialFocusRef={cancelRef} onClose={onClose}>
      <h2 id={titleId}>{messages.deleteTitle}</h2>
      <p><strong>{model.displayName}</strong></p>
      <p>{messages.deleteHint}</p>
      <div className="ea-confirm-actions">
        <button ref={cancelRef} className="ea-button" type="button" disabled={busy} onClick={onClose}>{messages.cancel}</button>
        <button className="ea-button is-danger" type="button" disabled={busy} onClick={onConfirm}>{busy ? messages.deleting : messages.confirmDelete}</button>
      </div>
    </EnterpriseAdminModal>
  );
}
