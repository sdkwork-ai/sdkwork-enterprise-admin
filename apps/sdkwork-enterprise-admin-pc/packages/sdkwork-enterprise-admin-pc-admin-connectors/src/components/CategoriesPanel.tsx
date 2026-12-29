import { useEffect, useRef, useState } from 'react';
import { BulkSelectionBar } from '@sdkwork/enterprise-admin-pc-ui';
import type {
  McpServerCategory,
  McpServerCategoryMoveDirection,
} from '../services/enterpriseAdminConnectorsService.ts';
import { formatConnectorsMessage, type ConnectorsLocale, type ConnectorsMessages } from '../i18n.ts';
import {
  formatConnectorsNumber,
  lifecycleLabel,
  lifecycleTone,
} from '../connectorsView.ts';

interface CategoriesPanelProps {
  readonly categories: readonly McpServerCategory[];
  readonly loading: boolean;
  readonly errorText: string;
  readonly locale: ConnectorsLocale;
  readonly messages: ConnectorsMessages;
  readonly busy: boolean;
  readonly onRetry: () => void;
  readonly onOpenCategoryTemplate: () => void;
  readonly onCreate: () => void;
  readonly onEdit: (category: McpServerCategory) => void;
  readonly onDelete: (category: McpServerCategory) => void;
  readonly onMove: (category: McpServerCategory, direction: McpServerCategoryMoveDirection) => void;
  readonly onToggleStatus: (category: McpServerCategory) => void;
  readonly onViewServers: (categoryCode: string) => void;
  readonly onBulkEnable: () => void;
  readonly onBulkDisable: () => void;
  readonly onSelectedStatus: (
    categories: readonly McpServerCategory[],
    status: 'active' | 'disabled',
  ) => void;
}

/**
 * Resolved-scope category administration over `mcpAdmin` category operations:
 * search/status filtering over the fully loaded login-scope taxonomy,
 * create/edit, per-row enable/disable, sibling move, delete, scope-wide bulk
 * flips, and jump-to-category-filtered server list. An ORGANIZATION login
 * reads and edits its own organization categories; a TENANT login reads and
 * edits the tenant-global categories. Every served row is editable.
 */
export function CategoriesPanel({
  categories,
  loading,
  errorText,
  locale,
  messages,
  busy,
  onRetry,
  onOpenCategoryTemplate,
  onCreate,
  onEdit,
  onDelete,
  onMove,
  onToggleStatus,
  onViewServers,
  onBulkEnable,
  onBulkDisable,
  onSelectedStatus,
}: CategoriesPanelProps) {
  const [keyword, setKeyword] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [selectedIds, setSelectedIds] = useState<ReadonlySet<string>>(() => new Set());
  const selectAllRef = useRef<HTMLInputElement>(null);
  const needle = keyword.trim().toLowerCase();
  const parentName = (category: McpServerCategory): string => {
    if (category.parentId === null) return messages.categoryTopLevel;
    const parent = categories.find((entry) => entry.id === category.parentId);
    return parent === undefined
      ? formatConnectorsMessage(messages.unknownValue, { value: category.parentId })
      : parent.name;
  };
  const visible = categories.filter((category) => {
    if (statusFilter.length > 0 && category.lifecycleStatus !== statusFilter) return false;
    if (needle.length === 0) return true;
    const haystack = [
      category.name,
      category.categoryCode,
      category.description ?? '',
      parentName(category),
      ...category.tags,
    ].join(' ').toLowerCase();
    return haystack.includes(needle);
  });
  const siblingIndex = (category: McpServerCategory): { readonly index: number; readonly count: number } => {
    const siblings = categories.filter((entry) => entry.parentId === category.parentId);
    return { index: siblings.findIndex((entry) => entry.id === category.id), count: siblings.length };
  };
  const selectedCategories = visible.filter((category) => selectedIds.has(category.id));
  const allVisibleSelected = visible.length > 0 && visible.every((category) => selectedIds.has(category.id));
  useEffect(() => {
    setSelectedIds(new Set());
  }, [keyword, statusFilter]);
  useEffect(() => {
    if (selectAllRef.current !== null) {
      selectAllRef.current.indeterminate = selectedCategories.length > 0 && !allVisibleSelected;
    }
  }, [allVisibleSelected, selectedCategories.length]);
  const toggleCategorySelection = (id: string, checked: boolean): void => {
    setSelectedIds((current) => {
      const next = new Set(current);
      if (checked) next.add(id);
      else next.delete(id);
      return next;
    });
  };
  const toggleVisibleSelection = (checked: boolean): void => {
    setSelectedIds((current) => {
      const next = new Set(current);
      for (const category of visible) {
        if (checked) next.add(category.id);
        else next.delete(category.id);
      }
      return next;
    });
  };

  return (
    <>
      <div className="ea-table-toolbar">
        <label className="ea-search-field">
          <input
            value={keyword}
            placeholder={messages.categoriesSearch}
            aria-label={messages.categoriesSearch}
            onChange={(event) => setKeyword(event.target.value)}
          />
          {keyword ? (
            <button type="button" aria-label={messages.categoryFilter} onClick={() => setKeyword('')}>×</button>
          ) : null}
        </label>
        <label className="ea-select-field">
          <span>{messages.lifecycleStatus}</span>
          <select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)}>
            <option value="">{messages.allStatuses}</option>
            {(['draft', 'active', 'disabled', 'archived'] as const).map((status) => (
              <option key={status} value={status}>{lifecycleLabel(status, messages)}</option>
            ))}
          </select>
        </label>
        <span className="ea-toolbar-spacer" />
        <button className="ea-button" type="button" disabled={busy} onClick={onOpenCategoryTemplate}>{messages.importCategoryTemplate}</button>
        <button className="ea-button is-primary" type="button" disabled={busy} onClick={onCreate}>+ {messages.createCategory}</button>
      </div>
      {!loading && errorText.length === 0 ? (
        <BulkSelectionBar
          selectedCount={selectedCategories.length}
          selectedLabel={formatConnectorsMessage(messages.bulkSelectedCount, { count: selectedCategories.length })}
          enableAllLabel={messages.bulkEnableCategories}
          disableAllLabel={messages.bulkDisableCategories}
          enableSelectedLabel={messages.bulkEnableSelected}
          disableSelectedLabel={messages.bulkDisableSelected}
          busy={busy}
          onEnableAll={onBulkEnable}
          onDisableAll={onBulkDisable}
          onEnableSelected={() => {
            onSelectedStatus(selectedCategories, 'active');
            setSelectedIds(new Set());
          }}
          onDisableSelected={() => {
            onSelectedStatus(selectedCategories, 'disabled');
            setSelectedIds(new Set());
          }}
        />
      ) : null}
      <div className="ea-table-scroll">
        <table className="ea-table ea-connectors-categories-table" aria-label={messages.categoriesTab}>
          <thead>
            <tr>
              <th className="ea-check-cell">
                <input
                  ref={selectAllRef}
                  type="checkbox"
                  aria-label={messages.selectAllRows}
                  checked={allVisibleSelected}
                  disabled={visible.length === 0 || busy}
                  onChange={(event) => toggleVisibleSelection(event.currentTarget.checked)}
                />
              </th>
              <th>{messages.category}</th>
              <th>{messages.categoryParent}</th>
              <th>{messages.descriptionField}</th>
              <th>{messages.tags}</th>
              <th>{messages.sortWeightField}</th>
              <th>{messages.lifecycleStatus}</th>
              <th className="ea-action-cell">{messages.actions}</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan={8}><div className="ea-table-state" role="status"><strong>{messages.loading}</strong></div></td></tr>
            ) : errorText.length > 0 ? (
              <tr>
                <td colSpan={8}>
                  <div className="ea-table-state" role="alert">
                    <strong>{messages.loadFailed}</strong>
                    <p>{errorText}</p>
                    <button className="ea-text-button" type="button" onClick={onRetry}>{messages.retry}</button>
                  </div>
                </td>
              </tr>
            ) : categories.length === 0 ? (
              <tr><td colSpan={8}><div className="ea-table-state"><strong>{messages.emptyCategories}</strong></div></td></tr>
            ) : visible.length === 0 ? (
              <tr><td colSpan={8}><div className="ea-table-state"><strong>{messages.noResults}</strong><p>{messages.noResultsHint}</p></div></td></tr>
            ) : visible.map((category) => {
              const siblings = siblingIndex(category);
              const tone = lifecycleTone(category.lifecycleStatus);
              return (
                <tr key={category.id}>
                  <td className="ea-check-cell">
                    <input
                      type="checkbox"
                      aria-label={formatConnectorsMessage(messages.selectRow, { name: category.name })}
                      checked={selectedIds.has(category.id)}
                      disabled={busy}
                      onChange={(event) => toggleCategorySelection(category.id, event.currentTarget.checked)}
                    />
                  </td>
                  <td>
                    <span className="ea-table-title">
                      <strong>{category.name}</strong>
                      <small title={category.categoryCode}>{category.categoryCode}</small>
                    </span>
                  </td>
                  <td>{parentName(category)}</td>
                  <td>{category.description ?? messages.categoryNone}</td>
                  <td>{category.tags.length > 0 ? category.tags.join(', ') : messages.categoryNone}</td>
                  <td>{category.sortOrder === null ? messages.categoryNone : formatConnectorsNumber(category.sortOrder, locale)}</td>
                  <td><span className={`ea-status-badge is-${tone}`}><i aria-hidden="true" />{lifecycleLabel(category.lifecycleStatus, messages)}</span></td>
                  <td className="ea-action-cell">
                    <div className="ea-connectors-row-actions">
                      <button className="ea-text-button" type="button" disabled={busy} aria-label={`${messages.viewServersInCategory} ${category.name}`} onClick={() => onViewServers(category.categoryCode)}>{messages.viewServersInCategory}</button>
                      <button className="ea-text-button" type="button" disabled={busy} aria-label={`${messages.editCategory} ${category.name}`} onClick={() => onEdit(category)}>{messages.edit}</button>
                      <button
                        className="ea-text-button"
                        type="button"
                        disabled={busy}
                        aria-label={`${category.lifecycleStatus === 'active' ? messages.disableCategory : messages.enableCategory} ${category.name}`}
                        onClick={() => onToggleStatus(category)}
                      >{category.lifecycleStatus === 'active' ? messages.disableCategory : messages.enableCategory}</button>
                      <button
                        className="ea-text-button"
                        type="button"
                        disabled={busy || siblings.index <= 0}
                        aria-label={`${messages.moveCategoryUp} ${category.name}`}
                        onClick={() => onMove(category, 'up')}
                      >{messages.moveCategoryUp}</button>
                      <button
                        className="ea-text-button"
                        type="button"
                        disabled={busy || siblings.index < 0 || siblings.index >= siblings.count - 1}
                        aria-label={`${messages.moveCategoryDown} ${category.name}`}
                        onClick={() => onMove(category, 'down')}
                      >{messages.moveCategoryDown}</button>
                      <button className="ea-text-button" type="button" disabled={busy} aria-label={`${messages.deleteCategoryTitle} ${category.name}`} onClick={() => onDelete(category)}>{messages.delete}</button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </>
  );
}
