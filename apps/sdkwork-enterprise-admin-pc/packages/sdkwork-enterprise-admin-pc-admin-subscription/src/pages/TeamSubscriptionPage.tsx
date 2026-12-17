import { useCallback, useEffect, useRef, useState } from 'react';
import type { TeamSubscriptionOverview } from '@sdkwork/membership-app-sdk';
import { teamSubscriptionMessagesFor, type TeamSubscriptionLocale } from '../i18n/index.ts';
import type { EnterpriseAdminTeamSubscriptionService } from '../services/teamSubscriptionService.ts';
import { TeamPurchaseDialog } from '../components/TeamPurchaseDialog.tsx';
import { TeamSubscriptionSummary } from '../components/TeamSubscriptionSummary.tsx';

export interface TeamSubscriptionPageProps {
  readonly service: EnterpriseAdminTeamSubscriptionService;
  readonly locale: TeamSubscriptionLocale;
  /** Opens the seat management page of the same console. */
  readonly onManageSeats?: () => void;
}

/**
 * Token Plan enterprise subscription surface for the console's organization.
 * The subscription subject is the enterprise organization resolved from the
 * verified session; the operator tenant provides the service.
 */
export function TeamSubscriptionPage({ service, locale, onManageSeats }: TeamSubscriptionPageProps) {
  const messages = teamSubscriptionMessagesFor(locale);
  const [overview, setOverview] = useState<TeamSubscriptionOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [revision, setRevision] = useState(0);
  const [purchaseOpen, setPurchaseOpen] = useState(false);
  const request = useRef(0);

  useEffect(() => {
    const id = ++request.current;
    setLoading(true);
    setError(false);
    void service.getSubscription().then((next) => {
      if (id === request.current) setOverview(next);
    }).catch(() => {
      if (id === request.current) setError(true);
    }).finally(() => {
      if (id === request.current) setLoading(false);
    });
  }, [revision, service]);

  const refresh = useCallback((): void => {
    setRevision((value) => value + 1);
  }, []);

  const hasSubscription = overview?.hasSubscription === true;

  return (
    <div className="ea-page-stack ea-seats-page ea-fill-page">
      <header className="ea-seats-page-header">
        <div>
          <h2>{messages.titleSubscription}</h2>
          <p>{messages.descriptionSubscription}</p>
        </div>
        <span className="ea-toolbar-spacer" />
        {hasSubscription && onManageSeats ? (
          <button className="ea-button" type="button" onClick={onManageSeats}>{messages.titleSeats}</button>
        ) : null}
        {!loading && !error && overview !== null ? (
          <button className="ea-button is-primary" type="button" onClick={() => setPurchaseOpen(true)}>
            {hasSubscription ? messages.buyMoreSeats : messages.subscribeNow}
          </button>
        ) : null}
      </header>

      {loading && overview === null ? (
        <div className="ea-table-state" role="status"><span className="ea-spinner" /><p>{messages.loading}</p></div>
      ) : null}

      {error && overview === null ? (
        <div className="ea-message is-error" role="alert">
          <strong>{messages.loadFailed}</strong>
          <button className="ea-button" type="button" onClick={refresh}>{messages.retry}</button>
        </div>
      ) : null}

      {error && overview !== null ? (
        <div className="ea-message is-error" role="alert">
          <strong>{messages.loadFailed}</strong>
          <button className="ea-button" type="button" onClick={refresh}>{messages.retry}</button>
        </div>
      ) : null}

      {!loading && !error && overview !== null && !overview.hasSubscription ? (
        <section className="ea-seat-empty-card">
          <h3>{messages.noSubscriptionTitle}</h3>
          <p>{messages.noSubscriptionHint}</p>
          <button className="ea-button is-primary" type="button" onClick={() => setPurchaseOpen(true)}>{messages.subscribeNow}</button>
        </section>
      ) : null}

      {overview !== null && overview.hasSubscription ? (
        <TeamSubscriptionSummary overview={overview} messages={messages} locale={locale} />
      ) : null}

      {purchaseOpen && overview !== null ? (
        <TeamPurchaseDialog
          service={service}
          messages={messages}
          mode={overview.hasSubscription ? 'add_seats' : 'purchase'}
          currentSeats={overview.hasSubscription ? overview.seatsPurchased : undefined}
          onClose={() => setPurchaseOpen(false)}
          onCompleted={refresh}
        />
      ) : null}
    </div>
  );
}
