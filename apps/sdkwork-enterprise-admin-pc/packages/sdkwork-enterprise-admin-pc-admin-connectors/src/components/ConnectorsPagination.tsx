import {
  formatConnectorsMessage,
  type ConnectorsLocale,
  type ConnectorsMessages,
} from '../i18n.ts';
import { formatConnectorsNumber, pageCount } from '../connectorsView.ts';

interface ConnectorsPaginationProps {
  readonly page: number;
  readonly pageSize: number;
  readonly total: number;
  readonly locale: ConnectorsLocale;
  readonly messages: ConnectorsMessages;
  readonly loading: boolean;
  readonly onPage: (page: number) => void;
}

export function ConnectorsPagination({ page, pageSize, total, locale, messages, loading, onPage }: ConnectorsPaginationProps) {
  const pages = pageCount(total, pageSize);
  return (
    <div className="ea-pagination">
      <div className="ea-pagination-summary">
        <span>{formatConnectorsMessage(messages.total, { total: formatConnectorsNumber(total, locale) })}</span>
      </div>
      <div className="ea-pagination-controls">
        <button className="ea-button" type="button" disabled={loading || page <= 1} onClick={() => onPage(page - 1)}>{messages.previousPage}</button>
        <span aria-live="polite">{formatConnectorsMessage(messages.pageIndicator, {
          page: formatConnectorsNumber(page, locale),
          pageCount: formatConnectorsNumber(pages, locale),
        })}</span>
        <button className="ea-button" type="button" disabled={loading || page >= pages} onClick={() => onPage(page + 1)}>{messages.nextPage}</button>
      </div>
    </div>
  );
}
