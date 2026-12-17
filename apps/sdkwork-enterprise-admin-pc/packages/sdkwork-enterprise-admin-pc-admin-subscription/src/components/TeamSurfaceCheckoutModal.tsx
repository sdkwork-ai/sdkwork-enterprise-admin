import { useCallback, useEffect, useRef, useState } from 'react';
import { toDataURL } from 'qrcode';
import type { TeamSubscriptionMessages } from '../i18n/index.ts';

/**
 * Payment presentation for the shared team subscription surface.
 *
 * The order is already created by the shared surface through the console's
 * organization-bound team checkout port (the same order-owned membership
 * checkout Cloud Router uses). This dialog only displays the payment, polls its
 * status and reports completion back to the shared surface.
 */

export interface TeamSurfaceCheckoutPayment {
  readonly status: 'completed' | 'failed' | 'pending';
  readonly orderId?: string;
  readonly qrCode?: string;
  readonly cashierUrl?: string;
  readonly amountCny?: number | null;
  readonly expiresAt?: string;
}

export interface TeamSurfaceCheckoutPurchaseResult extends TeamSurfaceCheckoutPayment {
  readonly durationDays?: number | null;
  readonly packageId?: number | null;
  readonly packageName?: string;
}

export interface TeamSurfaceCheckoutPlan {
  readonly id: string;
  readonly name: string;
  readonly originalPrice?: string;
  readonly packagePeriodLabel?: string;
  readonly priceLabel: string;
}

export interface TeamSurfaceCheckoutModalProps {
  readonly isOpen: boolean;
  readonly onClose: () => void;
  readonly onPaymentCompleted?: (payment: TeamSurfaceCheckoutPayment) => Promise<void> | void;
  readonly onPaymentStatus?: (orderId: string) => Promise<TeamSurfaceCheckoutPayment>;
  readonly onPurchase: () => Promise<TeamSurfaceCheckoutPurchaseResult>;
  readonly plan: TeamSurfaceCheckoutPlan | null;
  readonly messages: TeamSubscriptionMessages;
}

export function TeamSurfaceCheckoutModal({
  isOpen,
  onClose,
  onPaymentCompleted,
  onPaymentStatus,
  onPurchase,
  plan,
  messages,
}: TeamSurfaceCheckoutModalProps) {
  const [payment, setPayment] = useState<TeamSurfaceCheckoutPayment | null>(null);
  const [failed, setFailed] = useState(false);
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [qrError, setQrError] = useState(false);
  const completedRef = useRef(false);
  const onCompletedRef = useRef(onPaymentCompleted);
  onCompletedRef.current = onPaymentCompleted;

  useEffect(() => {
    if (!isOpen) {
      setPayment(null);
      setFailed(false);
      setQrDataUrl(null);
      setQrError(false);
      completedRef.current = false;
      return undefined;
    }
    let active = true;
    void onPurchase().then((next) => {
      if (active) setPayment(next);
    }).catch(() => {
      if (active) setFailed(true);
    });
    return () => {
      active = false;
    };
    // `onPurchase` is the shared surface's stable handlePurchase.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  const source = payment?.qrCode ?? payment?.cashierUrl ?? null;
  const paymentStatus = payment?.status;

  useEffect(() => {
    let active = true;
    setQrError(false);
    setQrDataUrl(null);
    if (source === null) {
      if (paymentStatus === 'pending') setQrError(true);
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
    return () => {
      active = false;
    };
  }, [paymentStatus, source]);

  const orderId = payment?.orderId;
  const currentStatus = payment?.status;

  const refreshStatus = useCallback((): void => {
    if (orderId === undefined || onPaymentStatus === undefined) return;
    void onPaymentStatus(orderId).then((next) => {
      setPayment((current) => (current === null ? next : { ...current, ...next }));
    }).catch(() => undefined);
  }, [onPaymentStatus, orderId]);

  useEffect(() => {
    if (!isOpen || orderId === undefined || onPaymentStatus === undefined) return undefined;
    if (currentStatus !== 'pending') return undefined;
    const handle = window.setInterval(refreshStatus, 3000);
    return () => window.clearInterval(handle);
  }, [currentStatus, isOpen, onPaymentStatus, orderId, refreshStatus]);

  useEffect(() => {
    if (payment === null || payment.status !== 'completed' || completedRef.current) return;
    completedRef.current = true;
    void Promise.resolve(onCompletedRef.current?.(payment)).catch(() => undefined);
  }, [payment]);

  if (!isOpen) {
    return null;
  }

  const status = payment?.status ?? 'pending';
  const link = isHttpUrl(payment?.cashierUrl) ? payment?.cashierUrl
    : isHttpUrl(payment?.qrCode) ? payment?.qrCode : null;

  return (
    <div className="ea-overlay ea-drawer-overlay" role="presentation">
      <section className="ea-drawer ea-subscribe-dialog" role="dialog" aria-modal="true" aria-labelledby="ea-team-surface-payment-title">
        <header className="ea-drawer-header">
          <div><h2 id="ea-team-surface-payment-title">{messages.paymentTitle}</h2></div>
          <button className="ea-icon-button" type="button" aria-label={messages.close} onClick={onClose}>×</button>
        </header>
        <div className="ea-drawer-body ea-subscribe-body">
          {plan !== null ? (
            <div className="ea-message" role="note">
              <strong>{plan.name}</strong>
              <p>
                {`${plan.priceLabel}${plan.packagePeriodLabel ? ` · ${plan.packagePeriodLabel}` : ''}`}
              </p>
            </div>
          ) : null}
          {status === 'completed' ? (
            <div className="ea-message" role="status"><strong>{messages.paymentCompleted}</strong></div>
          ) : status === 'failed' ? (
            <div className="ea-message is-error" role="alert"><strong>{messages.paymentFailed}</strong></div>
          ) : failed ? (
            <div className="ea-message is-error" role="alert"><strong>{messages.paymentUnavailable}</strong></div>
          ) : (
            <>
              <p className="ea-drawer-hint">{messages.paymentHint}</p>
              {payment?.amountCny !== null && payment?.amountCny !== undefined ? (
                <p><strong>{messages.paymentAmount}: ¥{formatAmount(payment.amountCny)}</strong></p>
              ) : null}
              {qrDataUrl !== null ? (
                <div className="ea-team-payment-qr">
                  <img src={qrDataUrl} alt={messages.paymentQrAlt} width={240} height={240} />
                </div>
              ) : qrError ? (
                <div className="ea-message is-warning" role="alert">
                  <strong>{messages.paymentUnavailable}</strong>
                  <p>{messages.paymentUnavailableHint}</p>
                </div>
              ) : payment === null ? (
                <div className="ea-table-state" role="status"><span className="ea-spinner" /><p>{messages.paymentCreating}</p></div>
              ) : null}
              {link !== null ? (
                <p><a className="ea-text-button" href={link} target="_blank" rel="noreferrer noopener">{messages.paymentOpenLink}</a></p>
              ) : null}
              <p className="ea-muted" role="status">{status === 'pending' ? messages.paymentPending : ''}</p>
            </>
          )}
        </div>
        <footer className="ea-drawer-footer">
          {status === 'pending' && onPaymentStatus !== undefined ? (
            <button className="ea-button" type="button" onClick={refreshStatus}>{messages.paymentRetry}</button>
          ) : null}
          <button className="ea-button is-primary" type="button" onClick={onClose}>{messages.close}</button>
        </footer>
      </section>
    </div>
  );
}

function formatAmount(value: number): string {
  if (!Number.isFinite(value)) return String(value);
  return value.toLocaleString('en-US', { maximumFractionDigits: 2 });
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
