import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { toDataURL } from 'qrcode';
import type {
  EnterpriseAdminTeamSubscriptionService,
  TeamSubscriptionCheckoutAction,
  TeamSubscriptionCheckoutPayment,
  TeamSubscriptionPackageOption,
} from '../services/teamSubscriptionService.ts';
import type { TeamSubscriptionMessages } from '../i18n/index.ts';

export interface TeamPurchaseDialogProps {
  readonly service: EnterpriseAdminTeamSubscriptionService;
  readonly messages: TeamSubscriptionMessages;
  readonly mode: TeamSubscriptionCheckoutAction;
  readonly currentSeats?: number | undefined;
  readonly onClose: () => void;
  /** Called after a completed payment so the page refreshes its subscription and seats. */
  readonly onCompleted: () => void;
}

const DEFAULT_MAX_SEATS = 1_000_000;

export function TeamPurchaseDialog({
  service,
  messages,
  mode,
  currentSeats,
  onClose,
  onCompleted,
}: TeamPurchaseDialogProps) {
  const [packages, setPackages] = useState<readonly TeamSubscriptionPackageOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [revision, setRevision] = useState(0);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [seats, setSeats] = useState(mode === 'add_seats' ? '1' : '');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [payment, setPayment] = useState<TeamSubscriptionCheckoutPayment | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setLoadError(false);
    void service.listTeamPackages().then((next) => {
      if (!active) return;
      setPackages(next);
      const initial = next.find((pkg) => pkg.recommended) ?? next[0];
      if (initial !== undefined) {
        setSelectedId(initial.id);
        setSeats((current) => {
          if (current.trim().length > 0) return current;
          const minimum = seatBound(initial.seatMin, 1);
          return mode === 'add_seats' ? '1' : String(minimum);
        });
      }
    }).catch(() => {
      if (active) {
        setPackages([]);
        setLoadError(true);
      }
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, [mode, revision, service]);

  const selected = packages.find((pkg) => pkg.id === selectedId) ?? null;
  const parsedSeats = Number(seats);
  // Adding seats buys a delta: the plan's minimum applies to the first
  // purchase's total seat count, not to the extra quantity.
  const minimum = selected === null || mode === 'add_seats' ? 1 : seatBound(selected.seatMin, 1);
  const maximum = selected === null ? DEFAULT_MAX_SEATS : seatBound(selected.seatMax, DEFAULT_MAX_SEATS);
  const seatsValid = Number.isSafeInteger(parsedSeats) && parsedSeats >= minimum && parsedSeats <= maximum;
  const valid = selected !== null && seatsValid && !loading && !loadError;
  const total = useMemo(() => {
    if (selected === null || !Number.isFinite(parsedSeats) || parsedSeats <= 0) return null;
    const price = Number(selected.price);
    return Number.isFinite(price) ? price * parsedSeats : null;
  }, [parsedSeats, selected]);

  const submit = (event: FormEvent<HTMLFormElement>): void => {
    event.preventDefault();
    if (!valid || selected === null || submitting) return;
    setSubmitting(true);
    setError('');
    void service.startCheckout({ action: mode, packageId: selected.id, seats: parsedSeats }).then((next) => {
      if (next.status === 'completed') {
        onCompleted();
        onClose();
        return;
      }
      setPayment(next);
    }).catch(() => {
      setError(messages.checkoutFailed);
    }).finally(() => {
      setSubmitting(false);
    });
  };

  const closePayment = (): void => {
    setPayment(null);
    onClose();
  };

  return (
    <>
      <div className="ea-overlay ea-drawer-overlay" role="presentation">
        <section className="ea-drawer ea-subscribe-dialog" role="dialog" aria-modal="true" aria-labelledby="ea-team-purchase-title">
          <header className="ea-drawer-header">
            <div>
              <h2 id="ea-team-purchase-title">{mode === 'add_seats' ? messages.expandTitle : messages.purchaseTitle}</h2>
            </div>
            <button className="ea-icon-button" type="button" aria-label={messages.close} disabled={submitting} onClick={onClose}>×</button>
          </header>
          <form onSubmit={submit}>
            <div className="ea-drawer-body ea-subscribe-body">
              <p className="ea-drawer-hint">{mode === 'add_seats' ? messages.expandHint : messages.purchaseHint}</p>
              {error ? <div className="ea-message is-error" role="alert">{error}</div> : null}
              <div className="ea-form-field">
                <span>{messages.planLabel}</span>
                {loading ? (
                  <div className="ea-table-state" role="status"><span className="ea-spinner" /><p>{messages.loading}</p></div>
                ) : loadError ? (
                  <div className="ea-table-state" role="alert">
                    <strong>{messages.loadFailed}</strong>
                    <button type="button" className="ea-button" onClick={() => setRevision((value) => value + 1)}>{messages.retry}</button>
                  </div>
                ) : packages.length === 0 ? (
                  <div className="ea-table-state"><strong>{messages.noPlans}</strong><p>{messages.noPlansHint}</p></div>
                ) : (
                  <div className="ea-subscribe-options" role="radiogroup" aria-label={messages.planLabel}>
                    {packages.map((pkg) => (
                      <label key={pkg.id} className={`ea-seat-candidate${selectedId === pkg.id ? ' is-selected' : ''}`}>
                        <input
                          type="radio"
                          name="team-package"
                          checked={selectedId === pkg.id}
                          disabled={submitting}
                          onChange={() => {
                            setSelectedId(pkg.id);
                            const min = mode === 'add_seats' ? 1 : seatBound(pkg.seatMin, 1);
                            const max = seatBound(pkg.seatMax, DEFAULT_MAX_SEATS);
                            setSeats((current) => {
                              const n = Number(current);
                              return Number.isSafeInteger(n) && n >= min && n <= max ? current : String(min);
                            });
                          }}
                        />
                        <span>
                          <strong>{pkg.name}{pkg.recommended ? ` · ${messages.recommended}` : ''}</strong>
                          <small>
                            {`¥${formatAmount(pkg.price)} ${messages.perSeat} · ${periodLabel(pkg.recurrenceCycle, messages)} · `}
                            {formatMessage(messages.seatMin, { count: minimum })}
                            {' – '}
                            {formatMessage(messages.seatMax, { count: maximum })}
                          </small>
                        </span>
                      </label>
                    ))}
                  </div>
                )}
              </div>
              <label className="ea-form-field">
                <span>{messages.seatsLabel}</span>
                <input
                  type="number"
                  min={minimum}
                  max={maximum}
                  step={1}
                  value={seats}
                  disabled={submitting || selected === null}
                  onChange={(event) => setSeats(event.target.value)}
                  required
                />
              </label>
              {selected !== null && seats.trim().length > 0 && !seatsValid ? (
                <p className="ea-form-error" role="alert">{formatMessage(messages.validationSeats, { count: parsedSeats })}</p>
              ) : null}
              {total !== null && selected !== null ? (
                <div className="ea-message" role="note">
                  <strong>{messages.totalLabel}: ¥{formatAmount(String(total))}</strong>
                  <p>{`${selected.name} · ${parsedSeats} ${messages.seatUnit} · ${periodLabel(selected.recurrenceCycle, messages)}`}</p>
                </div>
              ) : null}
              {mode === 'add_seats' && currentSeats !== undefined ? (
                <p className="ea-muted">{`${messages.seatsPurchased}: ${currentSeats}`}</p>
              ) : null}
            </div>
            <footer className="ea-drawer-footer">
              <button className="ea-button" type="button" disabled={submitting} onClick={onClose}>{messages.cancel}</button>
              <button className="ea-button is-primary" type="submit" disabled={submitting || !valid}>
                {submitting ? messages.submitting : messages.submitPurchase}
              </button>
            </footer>
          </form>
        </section>
      </div>
      {payment !== null ? (
        <TeamPaymentDialog
          service={service}
          messages={messages}
          payment={payment}
          onClose={closePayment}
          onCompleted={() => {
            onCompleted();
            onClose();
          }}
        />
      ) : null}
    </>
  );
}

interface TeamPaymentDialogProps {
  readonly service: EnterpriseAdminTeamSubscriptionService;
  readonly messages: TeamSubscriptionMessages;
  readonly payment: TeamSubscriptionCheckoutPayment;
  readonly onClose: () => void;
  readonly onCompleted: () => void;
}

function TeamPaymentDialog({ service, messages, payment, onClose, onCompleted }: TeamPaymentDialogProps) {
  const [current, setCurrent] = useState<TeamSubscriptionCheckoutPayment>(payment);
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [qrError, setQrError] = useState(false);
  const completedRef = useRef(false);
  const onCompletedRef = useRef(onCompleted);
  onCompletedRef.current = onCompleted;

  const source = current.qrCode ?? current.cashierUrl ?? null;

  useEffect(() => {
    let active = true;
    setQrError(false);
    setQrDataUrl(null);
    if (source === null) {
      setQrError(true);
      return () => { active = false; };
    }
    if (source.startsWith('data:image/')) {
      setQrDataUrl(source);
      return () => { active = false; };
    }
    void Promise.resolve().then(() => toDataURL(source, { margin: 1, width: 240 })).then((url) => {
      if (active) setQrDataUrl(url);
    }).catch(() => {
      if (active) setQrError(true);
    });
    return () => { active = false; };
  }, [source]);

  const refreshStatus = useCallback((): void => {
    if (current.orderId === undefined) return;
    void service.getCheckoutStatus(current.orderId).then((next) => {
      setCurrent(next);
    }).catch(() => undefined);
  }, [current.orderId, service]);

  useEffect(() => {
    if (current.orderId === undefined) return undefined;
    if (current.status === 'completed' || current.status === 'failed') return undefined;
    const handle = window.setInterval(refreshStatus, 3000);
    return () => window.clearInterval(handle);
  }, [current.orderId, current.status, refreshStatus]);

  useEffect(() => {
    if (current.status !== 'completed' || completedRef.current) return;
    completedRef.current = true;
    onCompletedRef.current();
  }, [current.status]);

  const status = current.status;
  const link = isHttpUrl(current.cashierUrl) ? current.cashierUrl : isHttpUrl(current.qrCode) ? current.qrCode : null;

  return (
    <div className="ea-overlay ea-drawer-overlay ea-team-payment-overlay" role="presentation">
      <section className="ea-drawer ea-subscribe-dialog" role="dialog" aria-modal="true" aria-labelledby="ea-team-payment-title">
        <header className="ea-drawer-header">
          <div><h2 id="ea-team-payment-title">{messages.paymentTitle}</h2></div>
          <button className="ea-icon-button" type="button" aria-label={messages.close} onClick={onClose}>×</button>
        </header>
        <div className="ea-drawer-body ea-subscribe-body">
          {status === 'completed' ? (
            <div className="ea-message" role="status"><strong>{messages.paymentCompleted}</strong></div>
          ) : status === 'failed' ? (
            <div className="ea-message is-error" role="alert"><strong>{messages.paymentFailed}</strong></div>
          ) : (
            <>
              <p className="ea-drawer-hint">{messages.paymentHint}</p>
              {current.amountCny !== null && current.amountCny !== undefined ? (
                <p><strong>{messages.paymentAmount}: ¥{formatAmount(String(current.amountCny))}</strong></p>
              ) : null}
              {qrDataUrl !== null ? (
                <div className="ea-team-payment-qr">
                  <img src={qrDataUrl} alt={messages.paymentQrAlt} width={240} height={240} />
                </div>
              ) : qrError || source === null ? (
                <div className="ea-message is-warning" role="alert">
                  <strong>{messages.paymentUnavailable}</strong>
                  <p>{messages.paymentUnavailableHint}</p>
                </div>
              ) : (
                <div className="ea-table-state" role="status"><span className="ea-spinner" /><p>{messages.paymentCreating}</p></div>
              )}
              {link !== null ? (
                <p><a className="ea-text-button" href={link} target="_blank" rel="noreferrer noopener">{messages.paymentOpenLink}</a></p>
              ) : null}
              <p className="ea-muted" role="status">{status === 'pending' ? messages.paymentPending : ''}</p>
            </>
          )}
        </div>
        <footer className="ea-drawer-footer">
          {status === 'pending' ? (
            <button className="ea-button" type="button" onClick={refreshStatus}>{messages.paymentRetry}</button>
          ) : null}
          <button className="ea-button is-primary" type="button" onClick={onClose}>{messages.close}</button>
        </footer>
      </section>
    </div>
  );
}

function formatAmount(value: string): string {
  const amount = Number(value);
  if (!Number.isFinite(amount)) return value;
  return amount.toLocaleString('en-US', { maximumFractionDigits: 2 });
}

function formatMessage(template: string, values: Readonly<Record<string, string | number>>): string {
  return Object.entries(values).reduce(
    (text, [key, value]) => text.replaceAll(`{${key}}`, String(value)),
    template,
  );
}

function seatBound(value: string, fallback: number): number {
  const parsed = Number.parseInt(value, 10);
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : fallback;
}

function periodLabel(cycle: string | null, messages: TeamSubscriptionMessages): string {
  switch (cycle) {
    case 'once': return messages.periodOnce;
    case 'day': return messages.periodDay;
    case 'week': return messages.periodWeek;
    case 'month': return messages.periodMonth;
    case 'quarter': return messages.periodQuarter;
    case 'year': return messages.periodYear;
    default: return messages.periodUnknown;
  }
}

function isHttpUrl(value: string | undefined): value is string {
  if (value === undefined) return false;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' || url.protocol === 'http:';
  } catch {
    return false;
  }
}
