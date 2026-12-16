import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import type { IamLocale, RolesMessages } from '../i18n.ts';
export { rolesErrorMessage as toErrorMessage } from '../iamErrors.ts';

export const PAGE_SIZES = [10, 20, 50, 100] as const;

export function formatRoleMessage(template: string, values: Readonly<Record<string, string | number>>): string {
  return Object.entries(values).reduce((text, [key, value]) => text.replaceAll(`{${key}}`, String(value)), template);
}

export function formatRoleNumber(locale: IamLocale, value: number): string {
  return new Intl.NumberFormat(locale).format(value);
}

export function TableState({ title, description, loading = false, alert = false, action }: {
  readonly title: string;
  readonly description?: string;
  readonly loading?: boolean;
  readonly alert?: boolean;
  readonly action?: ReactNode;
}) {
  return <div className={`ea-table-state${loading ? ' is-loading' : ''}`} role={alert ? 'alert' : 'status'}><strong>{title}</strong>{description ? <p>{description}</p> : null}{action}</div>;
}

export function Pagination({ page, pageSize, total, totalLabel, loading, messages, locale, onPage, onPageSize, compact = false, interactionDisabled = false }: {
  readonly page: number;
  readonly pageSize: number;
  readonly total: number;
  readonly totalLabel?: string;
  readonly loading: boolean;
  readonly interactionDisabled?: boolean;
  readonly messages: RolesMessages;
  readonly locale: IamLocale;
  readonly onPage: (page: number) => void;
  readonly onPageSize?: (pageSize: number) => void;
  readonly compact?: boolean;
}) {
  const pageCount = Math.max(1, Math.ceil(total / pageSize));
  const disabled = loading || interactionDisabled;
  const [jump, setJump] = useState(String(page));
  useEffect(() => setJump(String(page)), [page]);
  const submitJump = (event: FormEvent<HTMLFormElement>): void => {
    event.preventDefault();
    const target = Number(jump);
    if (Number.isInteger(target) && target >= 1) onPage(Math.min(pageCount, target));
  };
  return (
    <div className={`ea-pagination${compact ? ' is-compact' : ''}`}>
      <div className="ea-pagination-summary"><span>{totalLabel ?? formatRoleMessage(messages.totalRoles, { count: formatRoleNumber(locale, total) })}</span>{onPageSize !== undefined ? <label className="ea-page-size-field"><span>{messages.pageSize}</span><select value={pageSize} disabled={disabled} aria-label={messages.pageSize} onChange={(event) => onPageSize(Number(event.target.value))}>{PAGE_SIZES.map((size) => <option key={size} value={size}>{formatRoleNumber(locale, size)}</option>)}</select></label> : null}</div>
      <div className="ea-pagination-controls">
        <div className="ea-pagination-pages">
          <button className="ea-button ea-pagination-edge" type="button" aria-label={messages.first} disabled={disabled || page <= 1} onClick={() => onPage(1)}>«</button>
          <button className="ea-button" type="button" disabled={disabled || page <= 1} onClick={() => onPage(page - 1)}>{messages.previous}</button>
          {paginationItems(page, pageCount).map((item) => typeof item === 'number'
            ? <button key={item} data-page-number="true" className={`ea-button${item === page ? ' is-primary' : ''}`} type="button" aria-current={item === page ? 'page' : undefined} disabled={disabled} onClick={() => onPage(item)}>{formatRoleNumber(locale, item)}</button>
            : <span key={item}>…</span>)}
          <button className="ea-button" type="button" disabled={disabled || page >= pageCount} onClick={() => onPage(page + 1)}>{messages.next}</button>
          <button className="ea-button ea-pagination-edge" type="button" aria-label={messages.last} disabled={disabled || page >= pageCount} onClick={() => onPage(pageCount)}>»</button>
        </div>
        <form className="ea-page-jump" onSubmit={(event) => submitJump(event)}><span>{messages.jump}</span><input type="number" min={1} max={pageCount} value={jump} disabled={disabled} aria-label={messages.jump} onChange={(event) => setJump(event.target.value)} /><span>{messages.pageUnit}</span><button className="ea-button" type="submit" disabled={disabled}>{messages.go}</button><span>{formatRoleNumber(locale, page)} / {formatRoleNumber(locale, pageCount)}</span></form>
      </div>
    </div>
  );
}

function paginationItems(page: number, pageCount: number): readonly (number | 'left' | 'right')[] {
  if (pageCount <= 7) return Array.from({ length: pageCount }, (_, index) => index + 1);
  const items: (number | 'left' | 'right')[] = [1];
  if (page > 4) items.push('left');
  const start = Math.max(2, page - 1);
  const end = Math.min(pageCount - 1, page + 1);
  for (let value = start; value <= end; value += 1) items.push(value);
  if (page < pageCount - 3) items.push('right');
  items.push(pageCount);
  return items;
}

export function RoleIdentity({ role, secondaryName }: {
  readonly role: { readonly name: string; readonly code: string };
  /** The other authored locale's name, shown after the code when it differs. */
  readonly secondaryName?: string | undefined;
}) {
  const secondary = secondaryName !== undefined && secondaryName.trim().length > 0 && secondaryName !== role.name
    ? secondaryName
    : null;
  return <div className="ea-member-identity"><span className="ea-member-avatar">{role.name.slice(0, 1).toUpperCase()}</span><span><strong>{role.name}</strong><small>{role.code}{secondary !== null ? ` · ${secondary}` : ''}</small></span></div>;
}

