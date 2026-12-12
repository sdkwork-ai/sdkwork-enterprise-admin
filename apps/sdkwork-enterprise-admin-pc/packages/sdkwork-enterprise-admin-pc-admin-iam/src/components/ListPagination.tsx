import { useState, type FormEvent } from 'react';

export const LIST_PAGE_SIZES = [10, 20, 50, 100] as const;

export interface ListPaginationMessages {
  readonly perPage: string;
  readonly previousPage: string;
  readonly nextPage: string;
  readonly jumpToPage: string;
  readonly goToPage: string;
}

export function ListPagination({ page, pageSize, total, totalLabel, loading, messages, onPage, onPageSize }: {
  readonly page: number;
  readonly pageSize: number;
  readonly total: number;
  readonly totalLabel: string;
  readonly loading: boolean;
  readonly messages: ListPaginationMessages;
  readonly onPage: (page: number) => void;
  readonly onPageSize: (size: number) => void;
}) {
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const pages = [...new Set([1, page - 1, page, page + 1, totalPages])]
    .filter((value) => value >= 1 && value <= totalPages)
    .sort((a, b) => a - b);
  const [jump, setJump] = useState('');
  const submitJump = (event: FormEvent<HTMLFormElement>): void => {
    event.preventDefault();
    const target = Number(jump);
    if (Number.isSafeInteger(target) && target >= 1 && target <= totalPages) onPage(target);
    setJump('');
  };
  return (
    <div className="ea-pagination">
      <span>{totalLabel}</span>
      <div className="ea-pagination-controls">
        <label className="ea-page-size-field"><select aria-label={messages.perPage} value={pageSize} disabled={loading} onChange={(event) => onPageSize(Number(event.target.value))}>{LIST_PAGE_SIZES.map((size) => <option key={size} value={size}>{size} {messages.perPage}</option>)}</select></label>
        <button className="ea-button" type="button" disabled={loading || page <= 1} onClick={() => onPage(page - 1)}>{messages.previousPage}</button>
        <div className="ea-pagination-pages">{pages.map((value, index) => <span key={value} className="ea-pagination-page-wrap">{index > 0 && value - (pages[index - 1] ?? value) > 1 ? <i className="ea-pagination-ellipsis">…</i> : null}<button className={`ea-page-number${value === page ? ' is-active' : ''}`} type="button" aria-current={value === page ? 'page' : undefined} disabled={loading} onClick={() => onPage(value)}>{value}</button></span>)}</div>
        <button className="ea-button" type="button" disabled={loading || page >= totalPages} onClick={() => onPage(page + 1)}>{messages.nextPage}</button>
        <form className="ea-page-jump" onSubmit={submitJump}><input aria-label={messages.jumpToPage} inputMode="numeric" value={jump} disabled={loading} onChange={(event) => setJump(event.target.value)} /><button className="ea-button" type="submit" disabled={loading || jump.length === 0}>{messages.goToPage}</button><span>{page} / {totalPages}</span></form>
      </div>
    </div>
  );
}
