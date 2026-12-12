import { useState } from 'react';
import {
  formatConnectorsMessage,
  type ConnectorsLocale,
  type ConnectorsMessages,
} from '../i18n.ts';
import { formatConnectorsNumber, pageCount } from '../connectorsView.ts';

const PAGE_SIZES = [10, 20, 50, 100] as const;

interface ConnectorsPaginationProps {
  readonly page: number;
  readonly pageSize: number;
  readonly total: number;
  readonly locale: ConnectorsLocale;
  readonly messages: ConnectorsMessages;
  readonly loading: boolean;
  readonly onPage: (page: number) => void;
  readonly onPageSize?: (size: number) => void;
}

export function ConnectorsPagination({ page, pageSize, total, locale, messages, loading, onPage, onPageSize }: ConnectorsPaginationProps) {
  const pages = pageCount(total, pageSize);
  const pageNumbers = [...new Set([1, page - 1, page, page + 1, pages])]
    .filter((value) => value >= 1 && value <= pages)
    .sort((left, right) => left - right);
  const [jump, setJump] = useState('');
  return (
    <div className="ea-pagination">
      <div className="ea-pagination-summary">
        <span>{formatConnectorsMessage(messages.total, { total: formatConnectorsNumber(total, locale) })}</span>
      </div>
      <div className="ea-pagination-controls">
        {onPageSize !== undefined ? <label className="ea-page-size-field"><select aria-label={messages.pageSizeLabel} value={pageSize} disabled={loading} onChange={(event) => onPageSize(Number(event.target.value))}>{PAGE_SIZES.map((size) => <option key={size} value={size}>{formatConnectorsNumber(size, locale)} {messages.pageSizeLabel}</option>)}</select></label> : null}
        <button className="ea-button" type="button" disabled={loading || page <= 1} onClick={() => onPage(page - 1)}>{messages.previousPage}</button>
        <div className="ea-pagination-pages">{pageNumbers.map((value, index) => <span key={value} className="ea-pagination-page-wrap">{index > 0 && value - (pageNumbers[index - 1] ?? value) > 1 ? <i className="ea-pagination-ellipsis">…</i> : null}<button className={`ea-page-number${value === page ? ' is-active' : ''}`} type="button" aria-current={value === page ? 'page' : undefined} disabled={loading} onClick={() => onPage(value)}>{formatConnectorsNumber(value, locale)}</button></span>)}</div>
        <span aria-live="polite">{formatConnectorsMessage(messages.pageIndicator, {
          page: formatConnectorsNumber(page, locale),
          pageCount: formatConnectorsNumber(pages, locale),
        })}</span>
        <button className="ea-button" type="button" disabled={loading || page >= pages} onClick={() => onPage(page + 1)}>{messages.nextPage}</button>
        <form className="ea-page-jump" onSubmit={(event) => { event.preventDefault(); const target = Number(jump); if (Number.isSafeInteger(target) && target >= 1 && target <= pages) onPage(target); setJump(''); }}><input aria-label={messages.jumpToPage} inputMode="numeric" value={jump} disabled={loading} onChange={(event) => setJump(event.target.value)} /><button className="ea-button" type="submit" disabled={loading || jump.length === 0}>{messages.goToPage}</button></form>
      </div>
    </div>
  );
}
