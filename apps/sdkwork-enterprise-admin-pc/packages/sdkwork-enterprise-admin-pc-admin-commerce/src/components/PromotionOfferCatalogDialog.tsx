import { useId } from 'react';
import type { ConsoleLocale } from '@sdkwork/enterprise-admin-pc-core';
import type { PromotionOffer } from '@sdkwork/promotion-backend-sdk';
import { promotionOfferStatusPresentation } from '../commerceFormat.ts';
import { formatCommerceText, type CommerceMessages } from '../i18n.ts';
import { formatCommerceDateTime } from '../labels.ts';
import type { CommercePage } from '../services/commerceService.ts';
import { CommerceDialog } from './OrderDetailDialog.tsx';

export interface PromotionOfferCatalogDialogProps {
  readonly state: 'loading' | 'ready' | 'error';
  readonly offers: CommercePage<PromotionOffer> | null;
  readonly locale: ConsoleLocale;
  readonly messages: CommerceMessages;
  readonly onRetry: () => void;
  readonly onClose: () => void;
}

/** Read-only offer reference; campaigns stay the single primary table on the promotions page. */
export function PromotionOfferCatalogDialog({
  state,
  offers,
  locale,
  messages,
  onRetry,
  onClose,
}: PromotionOfferCatalogDialogProps) {
  const titleId = useId();
  return (
    <CommerceDialog
      titleId={titleId}
      title={messages.offerCatalog}
      subtitle={messages.offerCatalogHint}
      closeLabel={messages.close}
      className="ea-modal is-wide ea-commerce-offers-dialog"
      onClose={onClose}
    >
      <div className="ea-commerce-offer-catalog">
        {state === 'loading'
          ? <div className="ea-table-state" role="status"><span className="ea-spinner" /><p>{messages.loading}</p></div>
          : null}
        {state === 'error'
          ? (
              <div className="ea-table-state">
                <div className="ea-message is-error" role="alert">
                  <strong>{messages.error}</strong>
                  <button className="ea-button" type="button" onClick={onRetry}>{messages.retry}</button>
                </div>
              </div>
            )
          : null}
        {state === 'ready' && (offers === null || offers.items.length === 0)
          ? <div className="ea-table-state"><strong>{messages.empty}</strong></div>
          : null}
        {state === 'ready' && offers !== null && offers.items.length > 0
          ? (
              <>
                <div className="ea-commerce-catalog-summary">
                  <strong>{formatCommerceText(messages.offerCatalogCount, { total: offers.total })}</strong>
                  {offers.total > offers.items.length
                    ? <small>{formatCommerceText(messages.offerCatalogPartial, { shown: offers.items.length, total: offers.total })}</small>
                    : null}
                </div>
                <ul className="ea-commerce-plan-cards">
                  {offers.items.map((offer) => {
                    const status = promotionOfferStatusPresentation(offer.status, messages);
                    const description = offer.description?.trim();
                    const discount = offer.discountType && offer.discountValue
                      ? `${offer.discountType} ${offer.discountValue}${offer.currencyCode ? ` ${offer.currencyCode}` : ''}`
                      : '—';
                    const reference = offer.offerCode ? `${offer.offerNo} · ${offer.offerCode}` : offer.offerNo;
                    return (
                      <li key={offer.id}>
                        <article className="ea-commerce-plan-card ea-commerce-offer-card">
                          <header>
                            <div>
                              <h3>{offer.displayName}</h3>
                              <code>{reference}</code>
                            </div>
                            <span className={`ea-status-badge${status.tone === '' ? '' : ` ${status.tone}`}`}>
                              <i aria-hidden="true" />{status.label}
                            </span>
                          </header>
                          {description === undefined || description === ''
                            ? null
                            : <p className="ea-commerce-plan-description">{description}</p>}
                          <dl>
                            <div><dt>{messages.discount}</dt><dd>{discount}</dd></div>
                            <div><dt>{messages.priority}</dt><dd>{offer.priority}</dd></div>
                            <div className="is-wide">
                              <dt>{messages.startsAt}</dt>
                              <dd><time dateTime={offer.startsAt} title={offer.startsAt}>{formatCommerceDateTime(offer.startsAt, locale)}</time></dd>
                            </div>
                          </dl>
                          <footer>
                            <span>{messages.updatedAt}</span>
                            <time dateTime={offer.updatedAt} title={offer.updatedAt}>{formatCommerceDateTime(offer.updatedAt, locale)}</time>
                          </footer>
                        </article>
                      </li>
                    );
                  })}
                </ul>
              </>
            )
          : null}
        <div className="ea-commerce-catalog-actions">
          <button className="ea-button" type="button" onClick={onClose}>{messages.close}</button>
        </div>
      </div>
    </CommerceDialog>
  );
}
