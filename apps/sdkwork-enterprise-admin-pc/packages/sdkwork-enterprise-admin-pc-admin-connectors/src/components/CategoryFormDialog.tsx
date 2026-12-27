import { useId, useState, type FormEvent } from 'react';
import type {
  McpServerCategory,
  McpWritableLifecycleStatus,
} from '../services/enterpriseAdminConnectorsService.ts';
import {
  generateUniqueEntityCode,
} from '@sdkwork/enterprise-admin-pc-core';
import { TagsInput } from '@sdkwork/enterprise-admin-pc-ui';
import type { ConnectorsMessages } from '../i18n.ts';
import { lifecycleLabel } from '../connectorsView.ts';
import { AccessibleDialog } from './AccessibleDialog.tsx';

export interface CategoryFormValues {
  readonly categoryCode: string;
  readonly name: string;
  readonly description: string;
  readonly parentId: string;
  readonly sortOrder: string;
  readonly iconRef: string;
  readonly tags: readonly string[];
  readonly attributes: string;
  readonly lifecycleStatus: McpWritableLifecycleStatus;
}

interface CategoryFormDialogProps {
  readonly category: McpServerCategory | null;
  readonly categories: readonly McpServerCategory[];
  readonly messages: ConnectorsMessages;
  readonly busy: boolean;
  readonly error: string;
  readonly onClose: () => void;
  readonly onSubmit: (values: CategoryFormValues) => void;
}

const CATEGORY_CODE_PATTERN = /^[a-z0-9][a-z0-9_-]{1,127}$/u;
const WRITABLE_STATUSES: readonly McpWritableLifecycleStatus[] = ['draft', 'active', 'disabled', 'archived'];

/** Parses `key=value` lines into the attributes record; returns null on the first malformed line. */
export function parseCategoryAttributesInput(value: string): Readonly<Record<string, string>> | null {
  const record: Record<string, string> = {};
  for (const line of value.split('\n')) {
    const trimmed = line.trim();
    if (trimmed.length === 0) continue;
    const separator = trimmed.indexOf('=');
    if (separator <= 0) return null;
    const key = trimmed.slice(0, separator).trim();
    if (key.length === 0) return null;
    record[key] = trimmed.slice(separator + 1).trim();
  }
  return record;
}

export function formatCategoryAttributesInput(attributes: Readonly<Record<string, string>>): string {
  return Object.entries(attributes)
    .map(([key, value]) => `${key}=${value}`)
    .join('\n');
}

export function categoryFormValidationError(
  values: CategoryFormValues,
  messages: ConnectorsMessages,
  editing: boolean,
): string | null {
  if (!editing) {
    const code = values.categoryCode.trim();
    if (code.length === 0) return messages.requiredCategoryCode;
    if (!CATEGORY_CODE_PATTERN.test(code)) return messages.invalidCategoryCode;
  }
  if (values.name.trim().length === 0) return messages.requiredName;
  const sortOrder = values.sortOrder.trim();
  if (sortOrder.length > 0 && !/^[0-9]+$/u.test(sortOrder)) return messages.invalidSortOrder;
  if (parseCategoryAttributesInput(values.attributes) === null) return messages.invalidAttributes;
  return null;
}

function initialValues(category: McpServerCategory | null): CategoryFormValues {
  return {
    categoryCode: category?.categoryCode ?? '',
    name: category?.name ?? '',
    description: category?.description ?? '',
    parentId: category?.parentId ?? '',
    sortOrder: category?.sortOrder === null || category?.sortOrder === undefined ? '' : String(category.sortOrder),
    iconRef: category?.iconRef ?? '',
    tags: category?.tags ?? [],
    attributes: category === null ? '' : formatCategoryAttributesInput(category.attributes),
    lifecycleStatus: category !== null && WRITABLE_STATUSES.includes(category.lifecycleStatus as McpWritableLifecycleStatus)
      ? (category.lifecycleStatus as McpWritableLifecycleStatus)
      : 'active',
  };
}

/** Category ids that cannot become the parent of `category`: itself and every descendant. */
function descendantIds(
  categories: readonly McpServerCategory[],
  category: McpServerCategory,
): ReadonlySet<string> {
  const excluded = new Set<string>([category.id]);
  let frontier = [category.id];
  while (frontier.length > 0) {
    const next: string[] = [];
    for (const entry of categories) {
      if (!excluded.has(entry.id) && entry.parentId !== null && frontier.includes(entry.parentId)) {
        excluded.add(entry.id);
        next.push(entry.id);
      }
    }
    frontier = next;
  }
  return excluded;
}

export function CategoryFormDialog({
  category,
  categories,
  messages,
  busy,
  error,
  onClose,
  onSubmit,
}: CategoryFormDialogProps) {
  const titleId = useId();
  const errorId = useId();
  const editing = category !== null;
  const [values, setValues] = useState<CategoryFormValues>(() => initialValues(category));
  const [formError, setFormError] = useState<string | null>(null);
  const update = (patch: Partial<CategoryFormValues>): void => {
    setFormError(null);
    setValues((current) => ({ ...current, ...patch }));
  };
  const submit = (event: FormEvent): void => {
    event.preventDefault();
    const nextValues = editing
      ? values
      : {
          ...values,
          categoryCode: generateUniqueEntityCode(
            values.name,
            categories.map((entry) => entry.categoryCode),
            { fallback: 'category', maxBaseLength: 40 },
          ),
        };
    const validation = categoryFormValidationError(nextValues, messages, editing);
    if (validation !== null) {
      setFormError(validation);
      return;
    }
    onSubmit(nextValues);
  };
  const excluded = editing ? descendantIds(categories, category) : new Set<string>();
  const parentOptions = categories.filter((entry) => !excluded.has(entry.id));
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
          <h2 id={titleId}>{editing ? messages.editCategory : messages.createCategory}</h2>
        </div>
        <button className="ea-icon-button" type="button" aria-label={messages.close} disabled={busy} onClick={onClose}>×</button>
      </header>
      <form className="ea-drawer-form" onSubmit={submit} aria-busy={busy}>
        <div className="ea-drawer-body">
          <p className="ea-drawer-hint">{messages.categoryFormHint}</p>
          {combinedError.length > 0 ? <div className="ea-message is-error" role="alert" id={errorId}><p>{combinedError}</p></div> : null}
          <label className="ea-form-field">
            <span>{messages.name}</span>
            <input value={values.name} maxLength={200} required disabled={busy} onChange={(event) => update({ name: event.target.value })} />
          </label>
          <label className="ea-form-field">
            <span>{messages.descriptionField}</span>
            <textarea value={values.description} rows={3} maxLength={2000} disabled={busy} onChange={(event) => update({ description: event.target.value })} />
          </label>
          <div className="ea-form-grid">
            <label className="ea-form-field">
              <span>{messages.categoryParent}</span>
              <select value={values.parentId} disabled={busy} onChange={(event) => update({ parentId: event.target.value })}>
                <option value="">{messages.categoryTopLevel}</option>
                {parentOptions.map((entry) => (
                  <option key={entry.id} value={entry.id}>{entry.name} ({entry.categoryCode})</option>
                ))}
              </select>
            </label>
            <label className="ea-form-field">
              <span>{messages.lifecycleStatus}</span>
              <select
                value={values.lifecycleStatus}
                disabled={busy}
                onChange={(event) => update({ lifecycleStatus: event.target.value as McpWritableLifecycleStatus })}
              >
                {WRITABLE_STATUSES.map((status) => (
                  <option key={status} value={status}>{lifecycleLabel(status, messages)}</option>
                ))}
              </select>
            </label>
          </div>
          <div className="ea-form-grid">
            <label className="ea-form-field">
              <span>{messages.sortWeightField}</span>
              <input
                type="number"
                min={0}
                step={1}
                inputMode="numeric"
                value={values.sortOrder}
                disabled={busy}
                onChange={(event) => update({ sortOrder: event.target.value })}
              />
            </label>
            <label className="ea-form-field">
              <span>{messages.categoryIconRef}</span>
              <input value={values.iconRef} disabled={busy} onChange={(event) => update({ iconRef: event.target.value })} />
            </label>
          </div>
          <TagsInput
            label={messages.tags}
            hint={messages.tagsHint}
            placeholder={messages.tagPlaceholder}
            removeTagLabel={messages.removeTag}
            duplicateMessage={messages.duplicateTag}
            values={values.tags}
            disabled={busy}
            onChange={(tags) => update({ tags })}
          />
          <label className="ea-form-field">
            <span>{messages.categoryAttributes}</span>
            <textarea value={values.attributes} rows={3} disabled={busy} onChange={(event) => update({ attributes: event.target.value })} />
          </label>
        </div>
        <footer className="ea-drawer-footer">
          <button className="ea-button" type="button" disabled={busy} onClick={onClose}>{messages.cancel}</button>
          <button className="ea-button is-primary" type="submit" disabled={busy}>{busy ? messages.saving : messages.save}</button>
        </footer>
      </form>
    </AccessibleDialog>
  );
}
