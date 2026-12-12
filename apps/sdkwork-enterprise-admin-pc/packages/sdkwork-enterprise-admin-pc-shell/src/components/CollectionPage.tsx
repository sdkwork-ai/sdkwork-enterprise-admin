import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react';
import type {
  ConsoleCollectionCapabilities,
  ConsoleCollectionDefinition,
  ConsoleField,
  ConsoleListResult,
  ConsoleLocale,
  ConsolePort,
  ConsoleRecord,
  ConsoleRecordStatus,
  ConsoleSettingValue,
} from '@sdkwork/enterprise-admin-pc-core';
import { UnavailablePage } from './UnavailablePage.js';
import { ConsoleIcon } from './ConsoleIcon.js';
import { useConsoleLocale } from './ConsoleLocaleContext.js';
import { localizeConsoleCategory, localizeConsoleCollection, localizeConsoleOwner, localizeConsoleRecordStatus } from '../data/collectionDefinitions.js';
import { shellCommonUiZhCn, type ShellCommonUiMessageKey } from '../i18n/zh-CN/enterprise/shell/common-ui.js';
import { shellCommonUiEnUs } from '../i18n/en-US/enterprise/shell/common-ui.js';
import { consoleErrorKey } from '../services/consoleErrors.js';

interface CollectionPageProps {
  readonly definition: ConsoleCollectionDefinition;
  readonly port: ConsolePort;
}

type DrawerMode = { readonly type: 'create' } | { readonly type: 'edit'; readonly record: ConsoleRecord } | { readonly type: 'detail'; readonly record: ConsoleRecord } | null;
type CommonUiMessages = Readonly<Record<ShellCommonUiMessageKey, string>>;
type ErrorState = { readonly fallback: ShellCommonUiMessageKey } | null;
type NoticeState = { readonly type: 'deleted' | 'exported'; readonly count: number } | { readonly type: 'created' | 'saved' } | null;

const recordStatuses: readonly ConsoleRecordStatus[] = ['unknown', 'active', 'inactive', 'pending', 'error', 'expired'];
const PAGE_SIZES = [10, 20, 50, 100] as const;

function commonUiMessages(locale: ConsoleLocale): CommonUiMessages {
  return locale === 'zh-CN' ? shellCommonUiZhCn : shellCommonUiEnUs;
}

function formatMessage(messages: CommonUiMessages, key: ShellCommonUiMessageKey, values: Readonly<Record<string, string>> = {}): string {
  return Object.entries(values).reduce((text, [name, value]) => text.replaceAll(`{${name}}`, value), messages[key]);
}

function availableStatuses(definition: ConsoleCollectionDefinition, locale: ConsoleLocale): readonly { readonly value: ConsoleRecordStatus; readonly label: string }[] {
  const options = definition.fields.find((field) => field.id === 'status')?.options;
  if (options !== undefined) {
    return options.flatMap((option) => isStatus(option.value) ? [{ value: option.value, label: option.label }] : []);
  }
  return recordStatuses
    .filter((value) => value !== 'unknown')
    .map((value) => ({ value, label: localizeConsoleRecordStatus(definition.id, value, locale) }));
}

export function CollectionPage({ definition: sourceDefinition, port }: CollectionPageProps) {
  const { locale } = useConsoleLocale();
  const definition = localizeConsoleCollection(sourceDefinition.id, locale);
  const capabilities = port.describeCollection?.(definition.id);
  if (capabilities === undefined || capabilities.source !== 'backend') {
    return <UnavailablePage title={definition.title} />;
  }
  return <ConnectedCollectionPage definition={sourceDefinition} port={port} capabilities={capabilities} />;
}

function ConnectedCollectionPage({ definition: sourceDefinition, port, capabilities }: CollectionPageProps & { readonly capabilities: ConsoleCollectionCapabilities }) {
  const { locale, formatNumber, formatDate } = useConsoleLocale();
  const messages = commonUiMessages(locale);
  const definition = useMemo(() => localizeConsoleCollection(sourceDefinition.id, locale), [locale, sourceDefinition.id]);
  const [keyword, setKeyword] = useState('');
  const [debouncedKeyword, setDebouncedKeyword] = useState('');
  const [status, setStatus] = useState<ConsoleRecordStatus | 'all'>('all');
  const [category, setCategory] = useState('all');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [jump, setJump] = useState('');
  const [result, setResult] = useState<ConsoleListResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [error, setError] = useState<ErrorState>(null);
  const statusOptions = availableStatuses(definition, locale);
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());
  const [drawer, setDrawer] = useState<DrawerMode>(null);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<NoticeState>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedKeyword(keyword.trim());
      setPage(1);
    }, 220);
    return () => window.clearTimeout(timer);
  }, [keyword]);

  const load = useCallback(async (): Promise<void> => {
    setLoading(true);
    setLoadFailed(false);
    setError(null);
    try {
      const next = await port.list({
        collectionId: definition.id,
        keyword: capabilities.canSearch ? debouncedKeyword : '',
        status: capabilities.canFilterStatus ? status : 'all',
        category: capabilities.canFilterCategory ? category : 'all',
        page,
        pageSize,
      });
      setResult(next);
      setDrawer((current) => {
        if (current === null || current.type === 'create') return current;
        const record = next.items.find((entry) => entry.id === current.record.id);
        return record === undefined ? current : { ...current, record };
      });
      const lastPage = Math.max(1, Math.ceil(next.total / next.pageSize));
      if (next.page > lastPage) setPage(lastPage);
      setSelected((current) => new Set([...current].filter((id) => next.items.some((entry) => entry.id === id))));
    } catch (reason) {
      setLoadFailed(true);
      setError({ fallback: consoleErrorKey(reason, 'loadError') });
    } finally {
      setLoading(false);
    }
  }, [capabilities, category, debouncedKeyword, definition.id, page, pageSize, port, status]);

  useEffect(() => { void load(); }, [load]);

  const categories = useMemo(() => ['all', ...definition.categories], [definition.categories]);
  const pageCount = Math.max(1, Math.ceil((result?.total ?? 0) / (result?.pageSize ?? pageSize)));
  const pageNumbers = [...new Set([1, page - 1, page, page + 1, pageCount])]
    .filter((value) => value >= 1 && value <= pageCount)
    .sort((left, right) => left - right);
  const allSelected = result !== null && result.items.length > 0 && result.items.every((entry) => selected.has(entry.id));
  const tableColumnCount = definition.columns.length + (capabilities.canRemove ? 2 : 1);
  const filtered = (capabilities.canSearch && keyword.length > 0) || (capabilities.canFilterStatus && status !== 'all') || (capabilities.canFilterCategory && category !== 'all');

  const toggleSelected = (id: string): void => {
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleAll = (): void => {
    if (result === null) return;
    setSelected((current) => {
      const next = new Set(current);
      for (const entry of result.items) {
        if (allSelected) next.delete(entry.id);
        else next.add(entry.id);
      }
      return next;
    });
  };

  const removeSelected = async (): Promise<void> => {
    if (selected.size === 0) return;
    try {
      await port.remove(definition.id, [...selected]);
      setSelected(new Set());
      setConfirmDelete(false);
      setNotice({ type: 'deleted', count: selected.size });
      await load();
    } catch (reason) {
      setConfirmDelete(false);
      setError({ fallback: consoleErrorKey(reason, 'deleteError') });
    }
  };

  const exportCsv = (): void => {
    if (result === null) return;
    const escape = (value: string): string => `"${value.replaceAll('"', '""')}"`;
    const rows = [
      definition.columns.map((column) => column.label),
      ...(result?.items ?? []).map((entry) => definition.columns.map((column) => {
        if (column.id === 'meta') return recordMeta(entry, definition.id, locale, messages).join(messages.csvSeparator);
        if (column.id === 'category') return localizeConsoleCategory(definition.id, entry.category, locale);
        if (column.id === 'owner') return localizeConsoleOwner(definition.id, entry.owner, locale);
        if (column.id === 'status') return localizeConsoleRecordStatus(definition.id, entry.status, locale);
        if (column.id === 'updatedAt') return formatRecordDate(entry.updatedAt, formatDate);
        return entry[column.id];
      })),
    ];
    const blob = new Blob([`\uFEFF${rows.map((row) => row.map(escape).join(',')).join('\r\n')}`], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${definition.title}-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
    setNotice({ type: 'exported', count: result.items.length });
  };

  const save = async (values: Readonly<Record<string, ConsoleSettingValue>>): Promise<void> => {
    if (drawer === null || drawer.type === 'detail') return;
    setSaving(true);
    setError(null);
    try {
      const normalized = Object.fromEntries(Object.entries(values).map(([key, value]) => [key, String(value)]));
      if (drawer.type === 'create') await port.create(definition.id, normalized);
      else {
        const meta = [...drawer.record.meta];
        if (definition.id === 'accounts' && normalized.email !== undefined) meta[0] = normalized.email.trim();
        if (definition.id === 'accounts' && normalized.meta1 !== undefined) meta[1] = normalized.meta1.trim();
        await port.update({
          ...drawer.record,
          title: normalized.title ?? drawer.record.title,
          subtitle: normalized.subtitle ?? drawer.record.subtitle,
          category: normalized.category ?? drawer.record.category,
          owner: normalized.owner ?? drawer.record.owner,
          status: isStatus(normalized.status) ? normalized.status : drawer.record.status,
          meta,
        }, normalized);
      }
      setDrawer(null);
      setNotice({ type: drawer.type === 'create' ? 'created' : 'saved' });
      await load();
    } catch (reason) {
      setError({ fallback: consoleErrorKey(reason, 'saveError') });
    } finally {
      setSaving(false);
    }
  };

  const noticeText = notice === null ? '' : notice.type === 'deleted'
    ? formatMessage(messages, 'deletedNotice', { count: formatNumber(notice.count) })
    : notice.type === 'exported'
      ? formatMessage(messages, 'exportedNotice', { count: formatNumber(notice.count) })
      : notice.type === 'created'
        ? formatMessage(messages, 'createdNotice', { singularName: definition.singularName })
        : messages.savedNotice;

  return (
    <div className="ea-page-stack">
      <h2 className="ea-sr-only">{definition.title}</h2>

      <section className="ea-panel ea-table-panel" aria-label={definition.title}>
        <div className="ea-table-toolbar">
          {capabilities.canSearch ? <label className="ea-search-field">
            <SearchIcon />
            <input value={keyword} onChange={(event) => setKeyword(event.target.value)} placeholder={formatMessage(messages, 'searchPlaceholder', { singularName: definition.singularName })} aria-label={formatMessage(messages, 'searchLabel', { singularName: definition.singularName })} />
            {keyword.length > 0 ? <button type="button" aria-label={messages.clearSearch} onClick={() => setKeyword('')}>×</button> : null}
          </label> : null}
          {capabilities.canFilterStatus ? <label className="ea-select-field"><span>{messages.filterStatus}</span><select value={status} onChange={(event) => { const next = event.target.value; setStatus(next === 'all' || isStatus(next) ? next : 'all'); setPage(1); }}><option value="all">{messages.allStatuses}</option>{statusOptions.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}</select></label> : null}
          {capabilities.canFilterCategory ? <label className="ea-select-field"><span>{messages.filterCategory}</span><select value={category} onChange={(event) => { setCategory(event.target.value); setPage(1); }}>{categories.map((value) => <option key={value} value={value}>{value === 'all' ? messages.allCategories : localizeConsoleCategory(definition.id, value, locale)}</option>)}</select></label> : null}
          {filtered ? <button className="ea-text-button" type="button" onClick={() => { setKeyword(''); setStatus('all'); setCategory('all'); setPage(1); }}>{messages.resetFilters}</button> : null}
          <span className="ea-toolbar-spacer" />
          <span className="ea-result-count">{formatMessage(messages, 'resultCount', { count: formatNumber(result?.total ?? 0) })}</span>
          <button className="ea-button" type="button" onClick={exportCsv} disabled={result === null || result.items.length === 0}><ExportIcon />{messages.export}</button>
          {capabilities.canCreate ? <button className="ea-button is-primary" type="button" onClick={() => setDrawer({ type: 'create' })}><PlusIcon />{definition.createLabel}</button> : null}
        </div>

        {capabilities.canRemove && selected.size > 0 ? <div className="ea-selection-bar"><strong>{formatMessage(messages, 'selectedCount', { count: formatNumber(selected.size) })}</strong><button type="button" onClick={() => setSelected(new Set())}>{messages.clearSelection}</button><button className="is-danger" type="button" onClick={() => setConfirmDelete(true)}>{messages.deleteSelected}</button></div> : null}
        {error ? <div className="ea-message is-error" role="alert"><strong>{messages.operationFailed}</strong><p>{messages[error.fallback]}</p></div> : null}
        {notice ? <div className="ea-message is-success" role="status"><strong>{messages.operationSuccess}</strong><p>{noticeText}</p><button className="ea-text-button" type="button" onClick={() => setNotice(null)}>{messages.dismiss}</button></div> : null}

        <div className="ea-table-scroll">
          <table className="ea-table">
            <thead><tr>{capabilities.canRemove ? <th className="ea-check-cell"><input type="checkbox" aria-label={messages.selectAll} checked={allSelected} onChange={toggleAll} /></th> : null}{definition.columns.map((column) => <th key={column.id} style={{ width: column.width }}>{column.label}</th>)}<th className="ea-action-cell">{messages.actions}</th></tr></thead>
            <tbody>
              {loading ? <tr><td colSpan={tableColumnCount}><TableLoading /></td></tr> : loadFailed ? <tr><td colSpan={tableColumnCount}><TableUnavailable onRetry={() => void load()} /></td></tr> : result !== null && result.items.length > 0 ? result.items.map((entry) => (
                <tr key={entry.id} className={selected.has(entry.id) ? 'is-selected' : ''}>
                  {capabilities.canRemove ? <td className="ea-check-cell"><input type="checkbox" aria-label={formatMessage(messages, 'selectRecord', { title: entry.title })} checked={selected.has(entry.id)} onChange={() => toggleSelected(entry.id)} /></td> : null}
                  {definition.columns.map((column) => <td key={column.id}>{renderCell(entry, column.id, definition, locale, formatDate, messages)}</td>)}
                  <td className="ea-action-cell"><button type="button" onClick={() => setDrawer({ type: 'detail', record: entry })}>{messages.details}</button>{capabilities.canUpdate ? <button type="button" onClick={() => setDrawer({ type: 'edit', record: entry })}>{messages.edit}</button> : null}</td>
                </tr>
              )) : <tr><td colSpan={tableColumnCount}><TableEmpty filtered={filtered} readOnly={!capabilities.canCreate} onReset={() => { setKeyword(''); setStatus('all'); setCategory('all'); setPage(1); }} onRetry={() => void load()} /></td></tr>}
            </tbody>
          </table>
        </div>
        <div className="ea-pagination">
          <span>{formatMessage(messages, 'pagination', { page: formatNumber(result?.page ?? page), pageCount: formatNumber(pageCount) })}</span>
          <div className="ea-pagination-controls">
            <label className="ea-page-size-field"><select aria-label={messages.perPage} value={pageSize} disabled={loading} onChange={(event) => { setPageSize(Number(event.target.value)); setPage(1); }}>{PAGE_SIZES.map((size) => <option key={size} value={size}>{formatNumber(size)} {messages.perPage}</option>)}</select></label>
            <button className="ea-button" type="button" disabled={page <= 1 || loading} onClick={() => setPage((value) => value - 1)}>{messages.previousPage}</button>
            <div className="ea-pagination-pages">{pageNumbers.map((value, index) => <span key={value} className="ea-pagination-page-wrap">{index > 0 && value - (pageNumbers[index - 1] ?? value) > 1 ? <i className="ea-pagination-ellipsis">…</i> : null}<button className={`ea-page-number${value === page ? ' is-active' : ''}`} type="button" aria-current={value === page ? 'page' : undefined} disabled={loading} onClick={() => setPage(value)}>{formatNumber(value)}</button></span>)}</div>
            <button className="ea-button" type="button" disabled={page >= pageCount || loading} onClick={() => setPage((value) => value + 1)}>{messages.nextPage}</button>
            <form className="ea-page-jump" onSubmit={(event) => { event.preventDefault(); const target = Number(jump); if (Number.isSafeInteger(target) && target >= 1 && target <= pageCount) setPage(target); setJump(''); }}><input aria-label={messages.jumpToPage} inputMode="numeric" value={jump} disabled={loading} onChange={(event) => setJump(event.target.value)} /><button className="ea-button" type="submit" disabled={loading || jump.length === 0}>{messages.goToPage}</button></form>
          </div>
        </div>
      </section>
      {drawer !== null ? <RecordDrawer mode={drawer} definition={definition} saving={saving} onClose={() => setDrawer(null)} onSave={(values) => void save(values)} /> : null}
      {confirmDelete ? <DeleteConfirmation count={selected.size} onCancel={() => setConfirmDelete(false)} onConfirm={() => void removeSelected()} /> : null}
    </div>
  );
}

function formatRecordDate(value: string, formatDate: (value: Date | string, options?: Intl.DateTimeFormatOptions) => string): string {
  const date = new Date(value);
  return value.trim().length > 0 && !Number.isNaN(date.getTime())
    ? formatDate(date, { dateStyle: 'medium', timeStyle: 'short' })
    : value;
}

function recordMeta(record: ConsoleRecord, collectionId: ConsoleCollectionDefinition['id'], locale: ConsoleLocale, messages: CommonUiMessages): readonly string[] {
  if (collectionId !== 'accounts') return record.meta.map((value) => value === 'iam-role' ? localizeConsoleCategory(collectionId, value, locale) : value);
  const fallbacks = [messages.missingEmail, messages.missingPhone, messages.notLoggedIn];
  return record.meta.map((value, index) => value.trim().length > 0 ? value : fallbacks[index] ?? value);
}

function renderCell(
  recordValue: ConsoleRecord,
  columnId: ConsoleCollectionDefinition['columns'][number]['id'],
  definition: ConsoleCollectionDefinition,
  locale: ConsoleLocale,
  formatDate: (value: Date | string, options?: Intl.DateTimeFormatOptions) => string,
  messages: CommonUiMessages,
): ReactNode {
  switch (columnId) {
    case 'title': return <span className="ea-table-title">{recordValue.title}<small>{recordValue.subtitle}</small></span>;
    case 'status': return <span className={`ea-status-badge is-${recordValue.status}`}><i />{localizeConsoleRecordStatus(definition.id, recordValue.status, locale)}</span>;
    case 'category': return localizeConsoleCategory(definition.id, recordValue.category, locale);
    case 'meta': return <span className="ea-meta-cell">{recordMeta(recordValue, definition.id, locale, messages).join(' · ')}</span>;
    case 'updatedAt': return <span className="ea-muted">{formatRecordDate(recordValue.updatedAt, formatDate)}</span>;
    default: return columnId === 'owner' ? localizeConsoleOwner(definition.id, String(recordValue[columnId]), locale) : recordValue[columnId];
  }
}

function DeleteConfirmation({ count, onCancel, onConfirm }: { readonly count: number; readonly onCancel: () => void; readonly onConfirm: () => void }) {
  const { locale, formatNumber } = useConsoleLocale();
  const messages = commonUiMessages(locale);
  const cancelRef = useRef<HTMLButtonElement>(null);
  const onCancelRef = useRef(onCancel);
  useEffect(() => { onCancelRef.current = onCancel; }, [onCancel]);
  useEffect(() => {
    cancelRef.current?.focus();
    const handleKey = (event: KeyboardEvent): void => { if (event.key === 'Escape') onCancelRef.current(); };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, []);
  return (
    <div className="ea-overlay ea-drawer-overlay" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onCancel(); }}>
      <section className="ea-confirm-dialog" role="alertdialog" aria-modal="true" aria-labelledby="ea-delete-title" aria-describedby="ea-delete-description">
        <span className="ea-confirm-icon" aria-hidden="true">!</span>
        <h2 id="ea-delete-title">{messages.deleteTitle}</h2>
        <p id="ea-delete-description">{formatMessage(messages, 'deleteDescription', { count: formatNumber(count) })}</p>
        <div className="ea-confirm-actions"><button ref={cancelRef} className="ea-button" type="button" onClick={onCancel}>{messages.cancel}</button><button className="ea-button is-danger" type="button" onClick={onConfirm}>{messages.confirmDelete}</button></div>
      </section>
    </div>
  );
}

interface RecordDrawerProps {
  readonly mode: Exclude<DrawerMode, null>;
  readonly definition: ConsoleCollectionDefinition;
  readonly saving: boolean;
  readonly onClose: () => void;
  readonly onSave: (values: Readonly<Record<string, ConsoleSettingValue>>) => void;
}

function drawerValues(definition: ConsoleCollectionDefinition, mode: Exclude<DrawerMode, null>): Readonly<Record<string, ConsoleSettingValue>> {
  return Object.fromEntries(definition.fields.map((field) => {
    if (field.id === 'title') return [field.id, mode.type === 'create' ? field.defaultValue : mode.record.title];
    if (field.id === 'subtitle') return [field.id, mode.type === 'create' ? field.defaultValue : mode.record.subtitle];
    if (field.id === 'category') return [field.id, mode.type === 'create' ? field.defaultValue : mode.record.category];
    if (field.id === 'owner') return [field.id, mode.type === 'create' ? field.defaultValue : mode.record.owner];
    if (field.id === 'status') return [field.id, mode.type === 'create' ? field.defaultValue : mode.record.status];
    if (field.id === 'email' && mode.type !== 'create') return [field.id, mode.record.meta[0] ?? ''];
    if (field.id === 'meta1' && mode.type !== 'create') return [field.id, mode.record.meta[1] ?? ''];
    return [field.id, field.defaultValue];
  }));
}

function RecordDrawer({ mode, definition, saving, onClose, onSave }: RecordDrawerProps) {
  const { locale, formatNumber, formatDate } = useConsoleLocale();
  const messages = commonUiMessages(locale);
  const detailRecord = mode.type === 'detail' ? mode.record : null;
  const [values, setValues] = useState<Readonly<Record<string, ConsoleSettingValue>>>(() => drawerValues(definition, mode));
  const dirtyFieldsRef = useRef(new Set<string>());
  const closeRef = useRef<HTMLButtonElement>(null);
  const onCloseRef = useRef(onClose);
  const [validationFieldId, setValidationFieldId] = useState<string | null>(null);

  useEffect(() => { onCloseRef.current = onClose; }, [onClose]);

  useEffect(() => {
    const next = drawerValues(definition, mode);
    setValues((current) => Object.fromEntries(definition.fields.map((field) => [
      field.id,
      dirtyFieldsRef.current.has(field.id) ? current[field.id] ?? field.defaultValue : next[field.id] ?? field.defaultValue,
    ])));
  }, [definition, mode]);

  useEffect(() => {
    closeRef.current?.focus();
    const handleKey = (event: KeyboardEvent): void => { if (event.key === 'Escape') onCloseRef.current(); };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, []);

  const submit = (event: FormEvent): void => {
    event.preventDefault();
    const missing = definition.fields.find((field) => field.required && String(values[field.id] ?? '').trim().length === 0);
    if (missing) {
      setValidationFieldId(missing.id);
      return;
    }
    setValidationFieldId(null);
    onSave(values);
  };

  const missingLabel = definition.fields.find((field) => field.id === validationFieldId)?.label;

  return (
    <div className="ea-overlay ea-drawer-overlay" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <aside className="ea-drawer" role="dialog" aria-modal="true" aria-labelledby="ea-drawer-title">
        <header className="ea-drawer-header"><div><p className="ea-eyebrow">{definition.title}</p><h2 id="ea-drawer-title">{mode.type === 'create' ? definition.createLabel : mode.type === 'edit' ? formatMessage(messages, 'editRecord', { singularName: definition.singularName }) : formatMessage(messages, 'recordDetails', { singularName: definition.singularName })}</h2></div><button ref={closeRef} className="ea-icon-button" type="button" aria-label={messages.close} onClick={onClose}>×</button></header>
        {mode.type === 'detail' ? (
          <div className="ea-drawer-body ea-detail-list">
            {detailRecord === null ? null : <>
              <div><span>{definition.columns[0]?.label ?? definition.singularName}</span><strong>{detailRecord.title}</strong></div>
              {definition.columns.some((column) => column.id === 'status') ? <div><span>{messages.filterStatus}</span><strong><span className={`ea-status-badge is-${detailRecord.status}`}>{localizeConsoleRecordStatus(definition.id, detailRecord.status, locale)}</span></strong></div> : null}
              <div><span>{definition.columns.find((column) => column.id === 'category')?.label ?? messages.category}</span><strong>{localizeConsoleCategory(definition.id, detailRecord.category, locale)}</strong></div>
              {definition.columns.some((column) => column.id === 'owner') ? <div><span>{definition.columns.find((column) => column.id === 'owner')?.label ?? messages.ownerScope}</span><strong>{localizeConsoleOwner(definition.id, detailRecord.owner, locale)}</strong></div> : null}
              <div><span>{definition.fields.find((field) => field.id === 'subtitle')?.label ?? messages.description}</span><strong>{detailRecord.subtitle}</strong></div>
              {recordMeta(detailRecord, definition.id, locale, messages).map((item, index) => <div key={`${item}-${index}`}><span>{definition.columns.find((column) => column.id === 'meta')?.label.split(' / ')[index] ?? formatMessage(messages, 'additionalInfo', { number: formatNumber(index + 1) })}</span><strong>{item}</strong></div>)}
              <div><span>{messages.updatedAt}</span><strong>{formatRecordDate(detailRecord.updatedAt, formatDate)}</strong></div>
            </>}
            <p className="ea-detail-note">{messages.backendNote}</p>
          </div>
        ) : (
          <form className="ea-drawer-form" onSubmit={(event) => submit(event)}>
            <div className="ea-drawer-body">
              {missingLabel === undefined ? null : <div className="ea-message is-error" role="alert">{formatMessage(messages, 'required', { label: missingLabel })}</div>}
              {definition.fields.map((field) => <FieldControl key={field.id} field={field} value={values[field.id] ?? field.defaultValue} onChange={(value) => { dirtyFieldsRef.current.add(field.id); setValues((current) => ({ ...current, [field.id]: value })); }} />)}
            </div>
            <footer className="ea-drawer-footer"><button className="ea-button" type="button" onClick={onClose}>{messages.cancel}</button><button className="ea-button is-primary" type="submit" disabled={saving}>{saving ? messages.saving : messages.save}</button></footer>
          </form>
        )}
      </aside>
    </div>
  );
}

interface FieldControlProps {
  readonly field: ConsoleField;
  readonly value: ConsoleSettingValue;
  readonly onChange: (value: ConsoleSettingValue) => void;
}

function FieldControl({ field, value, onChange }: FieldControlProps) {
  const id = `ea-field-${field.id}`;
  return (
    <label className={`ea-form-field${field.type === 'switch' ? ' is-switch' : ''}`} htmlFor={id}>
      <span className="ea-form-label">{field.label}{field.required ? <em>*</em> : null}</span>
      {field.type === 'select' ? <select id={id} value={String(value)} onChange={(event) => onChange(event.target.value)}>{field.options?.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}</select>
        : field.type === 'textarea' ? <textarea id={id} value={String(value)} placeholder={field.placeholder} rows={4} onChange={(event) => onChange(event.target.value)} />
          : field.type === 'switch' ? <input id={id} type="checkbox" checked={Boolean(value)} onChange={(event) => onChange(event.target.checked)} />
            : <input id={id} type={field.type} value={String(value)} placeholder={field.placeholder} onChange={(event) => onChange(event.target.value)} />}
      {field.description ? <small>{field.description}</small> : null}
    </label>
  );
}

function isStatus(value: string | undefined): value is ConsoleRecordStatus {
  return value === 'unknown' || value === 'active' || value === 'inactive' || value === 'pending' || value === 'error' || value === 'expired';
}

function TableLoading() {
  const { locale } = useConsoleLocale();
  const messages = commonUiMessages(locale);
  return <div className="ea-table-state"><span className="ea-spinner" /><strong>{messages.loading}</strong><p>{messages.loadingHint}</p></div>;
}

function TableUnavailable({ onRetry }: { readonly onRetry: () => void }) {
  const { locale } = useConsoleLocale();
  const messages = commonUiMessages(locale);
  return <div className="ea-table-state"><span className="ea-empty-icon"><ConsoleIcon id="logs" size={28} /></span><strong>{messages.unavailable}</strong><p>{messages.unavailableHint}</p><button className="ea-button" type="button" onClick={onRetry}>{messages.retry}</button></div>;
}

function TableEmpty({ filtered, readOnly, onReset, onRetry }: { readonly filtered: boolean; readonly readOnly: boolean; readonly onReset: () => void; readonly onRetry: () => void }) {
  const { locale } = useConsoleLocale();
  const messages = commonUiMessages(locale);
  return <div className="ea-table-state"><span className="ea-empty-icon"><ConsoleIcon id="logs" size={28} /></span><strong>{filtered ? messages.emptyFiltered : messages.empty}</strong><p>{filtered ? messages.emptyFilteredHint : readOnly ? messages.emptyReadOnly : messages.emptyCreateHint}</p><button className="ea-button" type="button" onClick={filtered ? onReset : onRetry}>{filtered ? messages.clearFilters : messages.refresh}</button></div>;
}

function SearchIcon() {
  return <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5" /><path d="m16 16 4.5 4.5" /></svg>;
}
function PlusIcon() {
  return <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg>;
}
function ExportIcon() {
  return <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d="M12 3v12m-4-4 4 4 4-4M4 16v4h16v-4" /></svg>;
}
