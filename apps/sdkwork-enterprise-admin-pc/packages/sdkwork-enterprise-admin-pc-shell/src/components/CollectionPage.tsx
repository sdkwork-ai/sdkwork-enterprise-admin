import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react';
import type {
  ConsoleCollectionDefinition,
  ConsoleField,
  ConsoleListResult,
  ConsolePort,
  ConsoleRecord,
  ConsoleRecordStatus,
  ConsoleSettingValue,
} from '@sdkwork/enterprise-admin-pc-core';
import { ConsoleIcon } from './ConsoleIcon.js';

interface CollectionPageProps {
  readonly definition: ConsoleCollectionDefinition;
  readonly port: ConsolePort;
}

type DrawerMode = { readonly type: 'create' } | { readonly type: 'edit'; readonly record: ConsoleRecord } | { readonly type: 'detail'; readonly record: ConsoleRecord } | null;

const statusLabels: Readonly<Record<ConsoleRecordStatus, string>> = {
  active: '已启用', inactive: '已停用', pending: '待处理', error: '异常', expired: '已过期',
};

export function CollectionPage({ definition, port }: CollectionPageProps) {
  const [keyword, setKeyword] = useState('');
  const [debouncedKeyword, setDebouncedKeyword] = useState('');
  const [status, setStatus] = useState<ConsoleRecordStatus | 'all'>('all');
  const [category, setCategory] = useState('all');
  const [page, setPage] = useState(1);
  const [result, setResult] = useState<ConsoleListResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());
  const [drawer, setDrawer] = useState<DrawerMode>(null);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState('');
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
    setError('');
    try {
      const next = await port.list({ collectionId: definition.id, keyword: debouncedKeyword, status, category, page, pageSize: 8 });
      setResult(next);
      const lastPage = Math.max(1, Math.ceil(next.total / next.pageSize));
      if (next.page > lastPage) setPage(lastPage);
      setSelected((current) => new Set([...current].filter((id) => next.items.some((entry) => entry.id === id))));
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : '加载失败，请稍后重试。');
    } finally {
      setLoading(false);
    }
  }, [category, debouncedKeyword, definition.id, page, port, status]);

  useEffect(() => { void load(); }, [load]);

  const categories = useMemo(() => ['all', ...definition.categories], [definition.categories]);
  const pageCount = Math.max(1, Math.ceil((result?.total ?? 0) / (result?.pageSize ?? 8)));
  const allSelected = result !== null && result.items.length > 0 && result.items.every((entry) => selected.has(entry.id));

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
      setNotice(`已删除 ${selected.size} 条记录`);
      await load();
    } catch (reason) {
      setConfirmDelete(false);
      setError(reason instanceof Error ? reason.message : '删除失败，请稍后重试。');
    }
  };

  const exportCsv = (): void => {
    if (result === null) return;
    const escape = (value: string): string => `"${value.replaceAll('"', '""')}"`;
    const rows = [
      definition.columns.map((column) => column.label),
      ...result.items.map((entry) => definition.columns.map((column) => {
        if (column.id === 'meta') return entry.meta.join('；');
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
    setNotice(`已导出当前页 ${result.items.length} 条记录`);
  };

  const save = async (values: Readonly<Record<string, ConsoleSettingValue>>): Promise<void> => {
    if (drawer === null || drawer.type === 'detail') return;
    setSaving(true);
    setError('');
    try {
      const normalized = Object.fromEntries(Object.entries(values).map(([key, value]) => [key, String(value)]));
      if (drawer.type === 'create') await port.create(definition.id, normalized);
      else {
        const meta = definition.id === 'accounts' && normalized.email !== undefined
          ? [normalized.email.trim(), ...drawer.record.meta.slice(1)]
          : drawer.record.meta;
        await port.update({
          ...drawer.record,
          title: normalized.title ?? drawer.record.title,
          subtitle: normalized.subtitle ?? drawer.record.subtitle,
          category: normalized.category ?? drawer.record.category,
          owner: normalized.owner ?? drawer.record.owner,
          status: isStatus(normalized.status) ? normalized.status : drawer.record.status,
          meta,
        });
      }
      setDrawer(null);
      setNotice(drawer.type === 'create' ? `${definition.singularName}已创建` : '更改已保存');
      await load();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : '保存失败，请稍后重试。');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="ea-page-stack">
      <section className="ea-page-intro ea-page-intro-row">
        <div><p className="ea-eyebrow">企业管理</p><h2>{definition.title}</h2><p>{definition.description}</p></div>
        <div className="ea-page-actions">
          <button className="ea-button" type="button" onClick={exportCsv} disabled={result === null || result.items.length === 0}><ExportIcon />导出</button>
          <button className="ea-button is-primary" type="button" onClick={() => setDrawer({ type: 'create' })}><PlusIcon />{definition.createLabel}</button>
        </div>
      </section>

      <section className="ea-panel ea-table-panel" aria-label={definition.title}>
        <div className="ea-table-toolbar">
          <label className="ea-search-field">
            <SearchIcon />
            <input value={keyword} onChange={(event) => setKeyword(event.target.value)} placeholder={`搜索${definition.singularName}…`} aria-label={`搜索${definition.singularName}`} />
            {keyword.length > 0 ? <button type="button" aria-label="清空搜索" onClick={() => setKeyword('')}>×</button> : null}
          </label>
          <label className="ea-select-field"><span>状态</span><select value={status} onChange={(event) => { setStatus(event.target.value as ConsoleRecordStatus | 'all'); setPage(1); }}><option value="all">全部状态</option>{Object.entries(statusLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
          <label className="ea-select-field"><span>分类</span><select value={category} onChange={(event) => { setCategory(event.target.value); setPage(1); }}>{categories.map((value) => <option key={value} value={value}>{value === 'all' ? '全部分类' : value}</option>)}</select></label>
          {(keyword.length > 0 || status !== 'all' || category !== 'all') ? <button className="ea-text-button" type="button" onClick={() => { setKeyword(''); setStatus('all'); setCategory('all'); setPage(1); }}>重置筛选</button> : null}
          <span className="ea-toolbar-spacer" />
          <span className="ea-result-count">共 {result?.total ?? 0} 条</span>
        </div>

        {selected.size > 0 ? <div className="ea-selection-bar"><strong>已选择 {selected.size} 项</strong><button type="button" onClick={() => setSelected(new Set())}>取消选择</button><button className="is-danger" type="button" onClick={() => setConfirmDelete(true)}>批量删除</button></div> : null}
        {error ? <div className="ea-message is-error" role="alert"><strong>操作未完成</strong><p>{error}</p></div> : null}
        {notice ? <div className="ea-message is-success" role="status"><strong>操作成功</strong><p>{notice}</p><button className="ea-text-button" type="button" onClick={() => setNotice('')}>知道了</button></div> : null}

        <div className="ea-table-scroll">
          <table className="ea-table">
            <thead><tr><th className="ea-check-cell"><input type="checkbox" aria-label="选择当前页全部记录" checked={allSelected} onChange={toggleAll} /></th>{definition.columns.map((column) => <th key={column.id} style={{ width: column.width }}>{column.label}</th>)}<th className="ea-action-cell">操作</th></tr></thead>
            <tbody>
              {loading ? <tr><td colSpan={definition.columns.length + 2}><TableLoading /></td></tr> : result !== null && result.items.length > 0 ? result.items.map((entry) => (
                <tr key={entry.id} className={selected.has(entry.id) ? 'is-selected' : ''}>
                  <td className="ea-check-cell"><input type="checkbox" aria-label={`选择${entry.title}`} checked={selected.has(entry.id)} onChange={() => toggleSelected(entry.id)} /></td>
                  {definition.columns.map((column) => <td key={column.id}>{renderCell(entry, column.id)}</td>)}
                  <td className="ea-action-cell"><button type="button" onClick={() => setDrawer({ type: 'detail', record: entry })}>详情</button><button type="button" onClick={() => setDrawer({ type: 'edit', record: entry })}>编辑</button></td>
                </tr>
              )) : <tr><td colSpan={definition.columns.length + 2}><TableEmpty keyword={debouncedKeyword} onReset={() => { setKeyword(''); setStatus('all'); setCategory('all'); setPage(1); }} /></td></tr>}
            </tbody>
          </table>
        </div>
        <div className="ea-pagination">
          <span>第 {result?.page ?? page} / {pageCount} 页</span>
          <div><button className="ea-button" type="button" disabled={page <= 1 || loading} onClick={() => setPage((value) => value - 1)}>上一页</button><button className="ea-button" type="button" disabled={page >= pageCount || loading} onClick={() => setPage((value) => value + 1)}>下一页</button></div>
        </div>
      </section>
      {drawer !== null ? <RecordDrawer mode={drawer} definition={definition} saving={saving} onClose={() => setDrawer(null)} onSave={(values) => void save(values)} /> : null}
      {confirmDelete ? <DeleteConfirmation count={selected.size} onCancel={() => setConfirmDelete(false)} onConfirm={() => void removeSelected()} /> : null}
    </div>
  );
}

function renderCell(recordValue: ConsoleRecord, columnId: ConsoleCollectionDefinition['columns'][number]['id']): ReactNode {
  switch (columnId) {
    case 'title': return <span className="ea-table-title">{recordValue.title}<small>{recordValue.subtitle}</small></span>;
    case 'status': return <span className={`ea-status-badge is-${recordValue.status}`}><i />{statusLabels[recordValue.status]}</span>;
    case 'meta': return <span className="ea-meta-cell">{recordValue.meta.join(' · ')}</span>;
    case 'updatedAt': return <span className="ea-muted">{recordValue.updatedAt}</span>;
    default: return recordValue[columnId];
  }
}

function DeleteConfirmation({ count, onCancel, onConfirm }: { readonly count: number; readonly onCancel: () => void; readonly onConfirm: () => void }) {
  const cancelRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    cancelRef.current?.focus();
    const handleKey = (event: KeyboardEvent): void => { if (event.key === 'Escape') onCancel(); };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [onCancel]);
  return (
    <div className="ea-overlay ea-drawer-overlay" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onCancel(); }}>
      <section className="ea-confirm-dialog" role="alertdialog" aria-modal="true" aria-labelledby="ea-delete-title" aria-describedby="ea-delete-description">
        <span className="ea-confirm-icon" aria-hidden="true">!</span>
        <h2 id="ea-delete-title">确认删除记录</h2>
        <p id="ea-delete-description">将删除选中的 {count} 条记录，此操作无法撤销。</p>
        <div className="ea-confirm-actions"><button ref={cancelRef} className="ea-button" type="button" onClick={onCancel}>取消</button><button className="ea-button is-danger" type="button" onClick={onConfirm}>确认删除</button></div>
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

function RecordDrawer({ mode, definition, saving, onClose, onSave }: RecordDrawerProps) {
  const detailRecord = mode.type === 'detail' ? mode.record : null;
  const [values, setValues] = useState<Readonly<Record<string, ConsoleSettingValue>>>(() => Object.fromEntries(definition.fields.map((field) => {
    if (field.id === 'title') return [field.id, mode.type === 'create' ? field.defaultValue : mode.record.title];
    if (field.id === 'subtitle') return [field.id, mode.type === 'create' ? field.defaultValue : mode.record.subtitle];
    if (field.id === 'category') return [field.id, mode.type === 'create' ? field.defaultValue : mode.record.category];
    if (field.id === 'owner') return [field.id, mode.type === 'create' ? field.defaultValue : mode.record.owner];
    if (field.id === 'status') return [field.id, mode.type === 'create' ? field.defaultValue : mode.record.status];
    if (field.id === 'email' && mode.type !== 'create') return [field.id, mode.record.meta[0] ?? ''];
    return [field.id, field.defaultValue];
  })));
  const closeRef = useRef<HTMLButtonElement>(null);
  const [validationError, setValidationError] = useState('');

  useEffect(() => {
    closeRef.current?.focus();
    const handleKey = (event: KeyboardEvent): void => { if (event.key === 'Escape') onClose(); };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [onClose]);

  const submit = (event: FormEvent): void => {
    event.preventDefault();
    const missing = definition.fields.find((field) => field.required && String(values[field.id] ?? '').trim().length === 0);
    if (missing) {
      setValidationError(`请填写${missing.label}`);
      return;
    }
    setValidationError('');
    onSave(values);
  };

  return (
    <div className="ea-overlay ea-drawer-overlay" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <aside className="ea-drawer" role="dialog" aria-modal="true" aria-labelledby="ea-drawer-title">
        <header className="ea-drawer-header"><div><p className="ea-eyebrow">{definition.title}</p><h2 id="ea-drawer-title">{mode.type === 'create' ? definition.createLabel : mode.type === 'edit' ? `编辑${definition.singularName}` : `${definition.singularName}详情`}</h2></div><button ref={closeRef} className="ea-icon-button" type="button" aria-label="关闭" onClick={onClose}>×</button></header>
        {mode.type === 'detail' ? (
          <div className="ea-drawer-body ea-detail-list">
            {detailRecord === null ? null : <>
              <div><span>{definition.columns[0]?.label ?? definition.singularName}</span><strong>{detailRecord.title}</strong></div>
              <div><span>状态</span><strong><span className={`ea-status-badge is-${detailRecord.status}`}>{statusLabels[detailRecord.status]}</span></strong></div>
              <div><span>{definition.columns.find((column) => column.id === 'category')?.label ?? '分类'}</span><strong>{detailRecord.category}</strong></div>
              <div><span>{definition.columns.find((column) => column.id === 'owner')?.label ?? '负责人 / 范围'}</span><strong>{detailRecord.owner}</strong></div>
              <div><span>描述</span><strong>{detailRecord.subtitle}</strong></div>
              {detailRecord.meta.map((item, index) => <div key={`${item}-${index}`}><span>{definition.columns.find((column) => column.id === 'meta')?.label.split(' / ')[index] ?? `补充信息 ${index + 1}`}</span><strong>{item}</strong></div>)}
              <div><span>更新时间</span><strong>{detailRecord.updatedAt}</strong></div>
            </>}
            <p className="ea-detail-note">当前数据来自本地预览适配器，用于验证交互与页面结构。</p>
          </div>
        ) : (
          <form className="ea-drawer-form" onSubmit={(event) => submit(event)}>
            <div className="ea-drawer-body">
              {validationError ? <div className="ea-message is-error" role="alert">{validationError}</div> : null}
              {definition.fields.map((field) => <FieldControl key={field.id} field={field} value={values[field.id] ?? field.defaultValue} onChange={(value) => setValues((current) => ({ ...current, [field.id]: value }))} />)}
            </div>
            <footer className="ea-drawer-footer"><button className="ea-button" type="button" onClick={onClose}>取消</button><button className="ea-button is-primary" type="submit" disabled={saving}>{saving ? '保存中…' : '保存'}</button></footer>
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
  return value === 'active' || value === 'inactive' || value === 'pending' || value === 'error' || value === 'expired';
}

function TableLoading() {
  return <div className="ea-table-state"><span className="ea-spinner" /><strong>正在加载数据</strong><p>请稍候…</p></div>;
}

function TableEmpty({ keyword, onReset }: { readonly keyword: string; readonly onReset: () => void }) {
  return <div className="ea-table-state"><span className="ea-empty-icon"><ConsoleIcon id="logs" size={28} /></span><strong>{keyword.length > 0 ? '没有匹配的记录' : '暂无数据'}</strong><p>{keyword.length > 0 ? '尝试调整搜索关键词或筛选条件。' : '创建第一条记录后，将在这里显示。'}</p><button className="ea-button" type="button" onClick={onReset}>{keyword.length > 0 ? '清空筛选' : '刷新'}</button></div>;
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
