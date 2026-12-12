import type { FormEvent } from 'react';
import type { SeatsMessages } from '../i18n.ts';
import { formatSeatMessage } from '../seatView.ts';

const PAGE_SIZES = [10, 20, 50, 100] as const;

export function SeatPagination({ page, pageSize, total, loading, messages, onPage, onPageSize }: {
  readonly page: number;
  readonly pageSize: number;
  readonly total: number;
  readonly loading: boolean;
  readonly messages: SeatsMessages;
  readonly onPage: (page: number) => void;
  readonly onPageSize: (size: number) => void;
}) {
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const pages = [...new Set([1, page - 1, page, page + 1, totalPages])]
    .filter((value) => value >= 1 && value <= totalPages)
    .sort((a, b) => a - b);
  return (
    <div className="ea-pagination">
      <span>{formatSeatMessage(messages.total, { total })}</span>
      <div className="ea-pagination-controls">
        <label className="ea-page-size-field"><select aria-label={messages.perPage} value={pageSize} onChange={(event) => onPageSize(Number(event.target.value))}>{PAGE_SIZES.map((size) => <option key={size} value={size}>{size} {messages.perPage}</option>)}</select></label>
        <button className="ea-button" type="button" aria-label={messages.previousPage} disabled={loading || page <= 1} onClick={() => onPage(page - 1)}>‹</button>
        <div className="ea-pagination-pages">{pages.map((value, index) => <span key={value} className="ea-pagination-page-wrap">{index > 0 && value - (pages[index - 1] ?? value) > 1 ? <i className="ea-pagination-ellipsis">…</i> : null}<button className={`ea-page-number${value === page ? ' is-active' : ''}`} type="button" aria-current={value === page ? 'page' : undefined} disabled={loading} onClick={() => onPage(value)}>{value}</button></span>)}</div>
        <button className="ea-button" type="button" aria-label={messages.nextPage} disabled={loading || page >= totalPages} onClick={() => onPage(page + 1)}>›</button>
        <SeatPageJump totalPages={totalPages} disabled={loading} onPage={onPage} messages={messages} />
      </div>
    </div>
  );
}

function SeatPageJump({ totalPages, disabled, onPage, messages }: {
  readonly totalPages: number;
  readonly disabled: boolean;
  readonly onPage: (page: number) => void;
  readonly messages: SeatsMessages;
}) {
  const submit = (event: FormEvent<HTMLFormElement>): void => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const target = Number(data.get('page'));
    if (Number.isSafeInteger(target) && target >= 1 && target <= totalPages) onPage(target);
    event.currentTarget.reset();
  };
  return <form className="ea-page-jump" onSubmit={submit}><input name="page" aria-label={messages.jumpToPage} inputMode="numeric" /><button className="ea-button" type="submit" disabled={disabled}>{messages.goToPage}</button></form>;
}
