import { useCallback, useEffect, useId, useMemo, useRef, useState, type FormEvent } from 'react';
import { showSuccessToast } from '@sdkwork/enterprise-admin-pc-core';
import { EnterpriseAdminModal } from '../components/EnterpriseAdminModal.tsx';
import type { ModelsPageMessages } from '../i18n/index.ts';
import type {
  EnterpriseAdminModelGroupsService,
  EnterpriseAdminRelayCouponRedemption,
  EnterpriseAdminRelayRechargeOrder,
  EnterpriseAdminRelayRechargeOverview,
  EnterpriseAdminRelaySubscriptionOrder,
  EnterpriseAdminRelaySubscriptionPlan,
  EnterpriseAdminUpstreamSupplier,
} from '../services/enterpriseAdminModelGroupsService.ts';

const ORDER_POLL_INTERVAL_MS = 5_000;
const MICRO_UNITS_PER_CREDIT = 1_000_000;

function interpolate(template: string, values: Readonly<Record<string, string | number>>): string {
  return template.replace(/\{\{([a-zA-Z0-9_]+)\}\}/gu, (match, key: string) => {
    const value = values[key];
    return value === undefined ? match : String(value);
  });
}

function reasonMessage(reason: unknown, fallback: string): string {
  if (reason instanceof Error && reason.message.trim() !== '') return reason.message;
  return fallback;
}

function formatMoney(amount: string, currencyCode: string): string {
  const value = Number(amount);
  if (!Number.isFinite(value)) return `${amount} ${currencyCode}`.trim();
  try {
    return new Intl.NumberFormat(undefined, {
      style: 'currency',
      currency: currencyCode || 'CNY',
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(value);
  } catch {
    return `${amount} ${currencyCode}`.trim();
  }
}

function formatCredits(microUnits: number, unit: string): string {
  const credits = microUnits / MICRO_UNITS_PER_CREDIT;
  const formatted = Number.isFinite(credits)
    ? new Intl.NumberFormat(undefined, { maximumFractionDigits: 6 }).format(credits)
    : String(microUnits);
  return unit.trim() === '' ? formatted : `${formatted} ${unit}`;
}

function formatBalance(amount: string, unit: string): string {
  const trimmed = amount.trim();
  const microUnits = Number(trimmed);
  if (trimmed === '' || !Number.isFinite(microUnits)) {
    return `${trimmed} ${unit}`.trim();
  }
  return formatCredits(microUnits, unit);
}

function orderIsOpen(status: string): boolean {
  return !['paid', 'failed', 'cancelled', 'canceled'].includes(status.trim().toLowerCase());
}

function orderStatusLabel(status: string, messages: ModelsPageMessages, scope: 'recharge' | 'subscription'): string {
  const normalized = status.trim().toLowerCase();
  if (normalized === 'paid') {
    return scope === 'recharge' ? messages.relayRechargeOrderStatusPaid : messages.relaySubscriptionOrderStatusPaid;
  }
  if (normalized === 'failed') {
    return scope === 'recharge' ? messages.relayRechargeOrderStatusFailed : messages.relaySubscriptionOrderStatusFailed;
  }
  if (normalized === 'cancelled' || normalized === 'canceled') {
    return scope === 'recharge' ? messages.relayRechargeOrderStatusCancelled : messages.relaySubscriptionOrderStatusCancelled;
  }
  return scope === 'recharge' ? messages.relayRechargeOrderStatusPending : messages.relaySubscriptionOrderStatusPending;
}

function rechargeUnitLabel(overview: EnterpriseAdminRelayRechargeOverview, messages: ModelsPageMessages): string {
  const unit = overview.balance.unit.trim().toUpperCase() || overview.pointsUnit.trim().toUpperCase();
  if (unit === 'POINTS') return messages.relayRechargeUnitPoints;
  if (unit === 'TOKEN_BANK') return messages.relayRechargeUnitTokenBank;
  return overview.balance.unit.trim() || overview.pointsUnit.trim();
}

function couponBenefitText(
  redemption: EnterpriseAdminRelayCouponRedemption,
  messages: ModelsPageMessages,
): string {
  const benefit = redemption.benefit;
  if (benefit.kind === 'token_bank_credit') {
    const amount = benefit.grantAmount === null || benefit.grantAmount === undefined
      ? ''
      : formatCredits(Number(benefit.grantAmount), messages.relayRechargeUnitTokenBank);
    return interpolate(messages.relayCouponBenefitTokenBank, { amount });
  }
  if (benefit.kind === 'points_credit') {
    return interpolate(messages.relayCouponBenefitPoints, { amount: benefit.grantPoints ?? '' });
  }
  if (benefit.kind === 'cash_credit') {
    const amount = formatMoney(benefit.grantAmount ?? '', benefit.currencyCode ?? 'CNY');
    return interpolate(messages.relayCouponBenefitCash, { amount });
  }
  if (benefit.kind === 'subscription') {
    return interpolate(messages.relayCouponBenefitSubscription, {
      name: benefit.packageId ?? benefit.skuId ?? '',
      days: benefit.durationDays ?? '',
    });
  }
  return messages.relayCouponSuccess;
}

function useDialogTitleId(): string {
  return useId();
}

export function RelayRechargeDialog({
  service,
  supplier,
  accountLabel,
  messages,
  onClose,
  onCompleted,
}: {
  readonly service: EnterpriseAdminModelGroupsService;
  readonly supplier: EnterpriseAdminUpstreamSupplier;
  readonly accountLabel: string;
  readonly messages: ModelsPageMessages;
  readonly onClose: () => void;
  readonly onCompleted: () => void;
}) {
  const titleId = useDialogTitleId();
  const [overview, setOverview] = useState<EnterpriseAdminRelayRechargeOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedPackageId, setSelectedPackageId] = useState<string | null>(null);
  const [customAmount, setCustomAmount] = useState('');
  const [agreed, setAgreed] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [order, setOrder] = useState<EnterpriseAdminRelayRechargeOrder | null>(null);
  const [orderError, setOrderError] = useState<string | null>(null);
  const orderRefreshInFlight = useRef(false);
  const completedOrderId = useRef<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const value = await service.getRelayRechargeOverview(supplier.id);
      setOverview(value);
      setSelectedPackageId(value.options[0]?.packageId ?? null);
      setOrder(null);
      setAgreed(false);
      setCustomAmount('');
    } catch (reason) {
      setError(reasonMessage(reason, messages.relayRechargeErrorLoad));
    } finally {
      setLoading(false);
    }
  }, [messages.relayRechargeErrorLoad, service, supplier.id]);

  useEffect(() => { void load(); }, [load]);

  const pointsUnit = useMemo(
    () => overview === null ? '' : rechargeUnitLabel(overview, messages),
    [messages, overview],
  );
  const selectedOption = useMemo(
    () => overview?.options.find((option) => option.packageId === selectedPackageId) ?? null,
    [overview, selectedPackageId],
  );
  const usingCustomAmount = selectedPackageId === null;
  const payableAmount = usingCustomAmount ? customAmount.trim() : selectedOption?.priceAmount ?? '';
  const currencyCode = overview?.currencyCode ?? selectedOption?.currencyCode ?? 'CNY';
  const estimatedPoints = useMemo(() => {
    if (overview === null) return 0;
    if (selectedOption !== null) return selectedOption.grantAmount;
    const amount = Number(customAmount);
    if (!Number.isFinite(amount) || amount <= 0) return 0;
    const reference = overview.options.find((option) => Number(option.priceAmount) > 0);
    if (reference === undefined) return 0;
    return Math.floor(amount * (reference.grantAmount / Number(reference.priceAmount)));
  }, [customAmount, overview, selectedOption]);
  const canPay = Boolean(
    overview !== null
    && agreed
    && payableAmount !== ''
    && Number(payableAmount) > 0
    && !submitting
    && (overview.customAmountSupported || !usingCustomAmount),
  );

  const refreshOrder = useCallback(async () => {
    if (order === null || orderRefreshInFlight.current) return;
    orderRefreshInFlight.current = true;
    try {
      const next = await service.getRelayRechargeOrder(supplier.id, order.orderId);
      setOrder(next);
      setOrderError(null);
      if (!orderIsOpen(next.status)) {
        if (next.status.trim().toLowerCase() === 'paid' && completedOrderId.current !== order.orderId) {
          completedOrderId.current = order.orderId;
          showSuccessToast(messages.relayRechargePaidSuccess);
          onCompleted();
          void service.getRelayRechargeOverview(supplier.id).then(setOverview).catch(() => undefined);
        }
      }
    } catch (reason) {
      setOrderError(reasonMessage(reason, messages.relayRechargeErrorOrder));
    } finally {
      orderRefreshInFlight.current = false;
    }
  }, [messages.relayRechargeErrorOrder, messages.relayRechargePaidSuccess, onCompleted, order, service, supplier.id]);

  useEffect(() => {
    if (order === null || !orderIsOpen(order.status)) return undefined;
    const timer = window.setInterval(() => { void refreshOrder(); }, ORDER_POLL_INTERVAL_MS);
    return () => window.clearInterval(timer);
  }, [order, refreshOrder]);

  const submitOrder = async () => {
    if (!overview || !canPay) return;
    const input = usingCustomAmount
      ? { amount: customAmount.trim() }
      : selectedOption === null ? null : { packageId: selectedOption.packageId };
    if (input === null) return;
    setSubmitting(true);
    setOrderError(null);
    try {
      const created = await service.createRelayRechargeOrder(supplier.id, input);
      setOrder(created);
    } catch (reason) {
      setOrderError(reasonMessage(reason, messages.relayRechargeErrorCreate));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <EnterpriseAdminModal
      labelledBy={titleId}
      className="ea-commerce-dialog"
      overlayClassName="ea-commerce-overlay"
      busy={submitting}
      onClose={onClose}
    >
      <header className="ea-drawer-header">
        <div>
          <h2 id={titleId}>{messages.relayRechargeTitle}</h2>
          <small>{interpolate(messages.relayRechargeSubtitle, { name: supplier.displayName || supplier.supplierName })}</small>
        </div>
        <button className="ea-icon-button" type="button" aria-label={messages.relayCommerceClose} disabled={submitting} onClick={onClose}>×</button>
      </header>
      <div className="ea-drawer-body">
        {loading ? (
          <div className="ea-table-state"><span className="ea-loading-dot" /><strong>{messages.relayRechargeLoading}</strong></div>
        ) : error !== null ? (
          <div className="ea-message is-error" role="alert">
            <strong>{error}</strong>
            <button className="ea-button" type="button" onClick={() => void load()}>{messages.relayRechargeRetry}</button>
          </div>
        ) : overview !== null ? (
          <>
            <div className="ea-commerce-summary">
              <div><span>{messages.relayCommerceAccountLabel}</span><strong>{accountLabel}</strong></div>
              <div><span>{messages.relayCommerceBalanceLabel}</span><strong>{formatBalance(overview.balance.amount, pointsUnit)}</strong></div>
            </div>
            <div className="ea-commerce-layout">
              <div className="ea-commerce-main">
                <h3>{messages.relayRechargePackagesTitle}</h3>
                {overview.options.length === 0 && !overview.customAmountSupported ? (
                  <p className="ea-commerce-empty">{messages.relayRechargeEmpty}</p>
                ) : (
                  <div className="ea-commerce-packages" role="group" aria-label={messages.relayRechargePackagesTitle}>
                    {overview.options.map((option) => {
                      const selected = !usingCustomAmount && option.packageId === selectedPackageId;
                      return (
                        <button
                          key={option.packageId}
                          type="button"
                          aria-pressed={selected}
                          className={`ea-commerce-package${selected ? ' is-selected' : ''}`}
                          onClick={() => setSelectedPackageId(option.packageId)}
                        >
                          <strong>{formatCredits(option.grantAmount, pointsUnit)}</strong>
                          <span>{formatMoney(option.priceAmount, option.currencyCode)}</span>
                          {option.bonusPoints > 0 ? <small>+{formatCredits(option.bonusPoints, pointsUnit)}</small> : null}
                        </button>
                      );
                    })}
                    {overview.customAmountSupported ? (
                      <div className={`ea-commerce-package ea-commerce-custom${usingCustomAmount ? ' is-selected' : ''}`}>
                        <button type="button" aria-pressed={usingCustomAmount} onClick={() => setSelectedPackageId(null)}>
                          {messages.relayRechargeCustomAmount}
                        </button>
                        <input
                          aria-label={messages.relayRechargeCustomAmount}
                          inputMode="decimal"
                          value={customAmount}
                          placeholder={messages.relayRechargeCustomPlaceholder}
                          onFocus={() => setSelectedPackageId(null)}
                          onChange={(event) => {
                            setSelectedPackageId(null);
                            setCustomAmount(event.target.value.replace(/[^0-9.]/g, ''));
                          }}
                        />
                        {overview.minAmount !== null || overview.maxAmount !== null ? (
                          <small>{interpolate(messages.relayRechargeCustomRange, {
                            min: overview.minAmount ?? '-',
                            max: overview.maxAmount ?? '-',
                          })}</small>
                        ) : null}
                      </div>
                    ) : null}
                  </div>
                )}
                <p className="ea-commerce-hint">{messages.relayRechargeBalanceHint}</p>
              </div>
              <aside className="ea-commerce-side">
                {order !== null ? (
                  <div className="ea-commerce-order">
                    <h3>{messages.relayRechargeOrderTitle}</h3>
                    <dl>
                      <div><dt>{messages.relayRechargeOrderAmount}</dt><dd>{formatMoney(order.amount, order.currencyCode)}</dd></div>
                      <div><dt>{messages.relayRechargeOrderPoints}</dt><dd>{formatCredits(order.points, pointsUnit)}</dd></div>
                      <div><dt>{messages.relayRechargeOrderStatus}</dt><dd>{orderStatusLabel(order.status, messages, 'recharge')}</dd></div>
                      <div><dt>{messages.relayRechargeOrderNumber}</dt><dd><code>{order.orderNo}</code></dd></div>
                    </dl>
                    {orderIsOpen(order.status) ? <p className="ea-commerce-qr-hint">{messages.relayRechargeQrHint}</p> : null}
                    {order.cashierUrl !== '' ? (
                      <a className="ea-button is-primary" href={order.cashierUrl} target="_blank" rel="noreferrer">
                        {messages.relayRechargeOpenCashier}
                      </a>
                    ) : null}
                    <button className="ea-button" type="button" onClick={() => void refreshOrder()}>{messages.relayRechargeRefreshOrder}</button>
                    {orderError !== null ? <div className="ea-message is-error" role="alert">{orderError}</div> : null}
                  </div>
                ) : (
                  <div className="ea-commerce-order">
                    <dl>
                      <div><dt>{messages.relayRechargePointsPreview}</dt><dd>{formatCredits(estimatedPoints, pointsUnit)}</dd></div>
                      <div><dt>{messages.relayRechargeAmountPreview}</dt><dd>{payableAmount ? formatMoney(payableAmount, currencyCode) : '-'}</dd></div>
                    </dl>
                    <label className="ea-commerce-agreement">
                      <input type="checkbox" checked={agreed} onChange={(event) => setAgreed(event.currentTarget.checked)} />
                      <span>{overview.agreement.trim() || messages.relayRechargeAgreement}</span>
                    </label>
                    <button
                      className="ea-button is-primary"
                      type="button"
                      disabled={!canPay}
                      onClick={() => void submitOrder()}
                    >
                      {submitting ? messages.relayRechargeSubmitting : messages.relayRechargeSubmit}
                    </button>
                    {orderError !== null ? <div className="ea-message is-error" role="alert">{orderError}</div> : null}
                  </div>
                )}
              </aside>
            </div>
          </>
        ) : null}
      </div>
    </EnterpriseAdminModal>
  );
}

export function RelayCouponRedeemDialog({
  service,
  supplier,
  accountLabel,
  messages,
  onClose,
  onCompleted,
}: {
  readonly service: EnterpriseAdminModelGroupsService;
  readonly supplier: EnterpriseAdminUpstreamSupplier;
  readonly accountLabel: string;
  readonly messages: ModelsPageMessages;
  readonly onClose: () => void;
  readonly onCompleted: () => void;
}) {
  const titleId = useDialogTitleId();
  const [couponCode, setCouponCode] = useState('');
  const [cityCode, setCityCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [redemption, setRedemption] = useState<EnterpriseAdminRelayCouponRedemption | null>(null);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (busy) return;
    const code = couponCode.trim();
    if (code === '') {
      setError(messages.relayCouponCodeRequired);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const result = await service.redeemRelayCoupon(supplier.id, {
        couponCode: code,
        ...(cityCode.trim() === '' ? {} : { cityCode: cityCode.trim() }),
      });
      setRedemption(result);
      onCompleted();
    } catch (reason) {
      setError(reasonMessage(reason, messages.relayCouponError));
    } finally {
      setBusy(false);
    }
  };

  return (
    <EnterpriseAdminModal
      labelledBy={titleId}
      className="ea-commerce-dialog ea-commerce-dialog-narrow"
      overlayClassName="ea-commerce-overlay"
      busy={busy}
      onClose={onClose}
    >
      <header className="ea-drawer-header">
        <div>
          <h2 id={titleId}>{messages.relayCouponTitle}</h2>
          <small>{interpolate(messages.relayCouponSubtitle, { name: supplier.displayName || supplier.supplierName })}</small>
        </div>
        <button className="ea-icon-button" type="button" aria-label={messages.relayCommerceClose} disabled={busy} onClick={onClose}>×</button>
      </header>
      <div className="ea-drawer-body">
        <div className="ea-commerce-summary">
          <div><span>{messages.relayCommerceAccountLabel}</span><strong>{accountLabel}</strong></div>
        </div>
        {redemption !== null ? (
          <div className="ea-commerce-result" role="status">
            <div className="ea-message is-success">
              <strong>{messages.relayCouponSuccess}</strong>
              <p>{couponBenefitText(redemption, messages)}</p>
            </div>
            <dl>
              <div><dt>{messages.relayRechargeOrderNumber}</dt><dd><code>{redemption.orderNo}</code></dd></div>
            </dl>
            <button
              className="ea-button"
              type="button"
              onClick={() => {
                setRedemption(null);
                setCouponCode('');
                setCityCode('');
              }}
            >
              {messages.relayCouponRedeemAnother}
            </button>
          </div>
        ) : (
          <form className="ea-commerce-form" onSubmit={(event) => void submit(event)}>
            <p className="ea-commerce-hint">{messages.relayCouponDescription}</p>
            {error !== null ? <div className="ea-message is-error" role="alert">{error}</div> : null}
            <label className="ea-form-field">
              <span>{messages.relayCouponCodeLabel}</span>
              <input
                value={couponCode}
                disabled={busy}
                placeholder={messages.relayCouponCodePlaceholder}
                onChange={(event) => setCouponCode(event.currentTarget.value)}
              />
            </label>
            <label className="ea-form-field">
              <span>{messages.relayCouponCityLabel}</span>
              <input
                value={cityCode}
                disabled={busy}
                placeholder={messages.relayCouponCityPlaceholder}
                onChange={(event) => setCityCode(event.currentTarget.value)}
              />
            </label>
            <button className="ea-button is-primary" type="submit" disabled={busy}>
              {busy ? messages.relayCouponSubmitting : messages.relayCouponSubmit}
            </button>
          </form>
        )}
      </div>
    </EnterpriseAdminModal>
  );
}

export function RelaySubscriptionDialog({
  service,
  supplier,
  accountLabel,
  messages,
  onClose,
  onCompleted,
}: {
  readonly service: EnterpriseAdminModelGroupsService;
  readonly supplier: EnterpriseAdminUpstreamSupplier;
  readonly accountLabel: string;
  readonly messages: ModelsPageMessages;
  readonly onClose: () => void;
  readonly onCompleted: () => void;
}) {
  const titleId = useDialogTitleId();
  const [plans, setPlans] = useState<readonly EnterpriseAdminRelaySubscriptionPlan[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedPackageId, setSelectedPackageId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [order, setOrder] = useState<EnterpriseAdminRelaySubscriptionOrder | null>(null);
  const [orderError, setOrderError] = useState<string | null>(null);
  const orderRefreshInFlight = useRef(false);
  const completedOrderId = useRef<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await service.listRelaySubscriptionPlans(supplier.id);
      setPlans(result.items);
      setSelectedPackageId(result.items[0]?.packageId ?? null);
      setOrder(null);
    } catch (reason) {
      setError(reasonMessage(reason, messages.relaySubscriptionErrorLoad));
    } finally {
      setLoading(false);
    }
  }, [messages.relaySubscriptionErrorLoad, service, supplier.id]);

  useEffect(() => { void load(); }, [load]);

  const selectedPlan = useMemo(
    () => plans.find((plan) => plan.packageId === selectedPackageId) ?? null,
    [plans, selectedPackageId],
  );

  const refreshOrder = useCallback(async () => {
    if (order === null || orderRefreshInFlight.current) return;
    orderRefreshInFlight.current = true;
    try {
      const next = await service.getRelaySubscriptionOrder(supplier.id, order.orderId);
      setOrder({ ...next, action: next.action || order.action, packageId: next.packageId || order.packageId, packageName: next.packageName || order.packageName });
      setOrderError(null);
      if (!orderIsOpen(next.status) && next.status.trim().toLowerCase() === 'paid' && completedOrderId.current !== order.orderId) {
        completedOrderId.current = order.orderId;
        showSuccessToast(messages.relaySubscriptionPaidSuccess);
        onCompleted();
      }
    } catch (reason) {
      setOrderError(reasonMessage(reason, messages.relaySubscriptionErrorOrder));
    } finally {
      orderRefreshInFlight.current = false;
    }
  }, [messages.relaySubscriptionErrorOrder, messages.relaySubscriptionPaidSuccess, onCompleted, order, service, supplier.id]);

  useEffect(() => {
    if (order === null || !orderIsOpen(order.status)) return undefined;
    const timer = window.setInterval(() => { void refreshOrder(); }, ORDER_POLL_INTERVAL_MS);
    return () => window.clearInterval(timer);
  }, [order, refreshOrder]);

  const submit = async () => {
    if (selectedPlan === null || busy) return;
    setBusy(true);
    setOrderError(null);
    try {
      const created = await service.createRelaySubscriptionOrder(supplier.id, {
        packageId: selectedPlan.packageId,
        action: 'purchase',
      });
      setOrder(created);
    } catch (reason) {
      setOrderError(reasonMessage(reason, messages.relaySubscriptionErrorCreate));
    } finally {
      setBusy(false);
    }
  };

  const selectedDisplay = order !== null && order.packageName !== ''
    ? order.packageName
    : selectedPlan?.name ?? '';

  return (
    <EnterpriseAdminModal
      labelledBy={titleId}
      className="ea-commerce-dialog"
      overlayClassName="ea-commerce-overlay"
      busy={busy}
      onClose={onClose}
    >
      <header className="ea-drawer-header">
        <div>
          <h2 id={titleId}>{messages.relaySubscriptionTitle}</h2>
          <small>{interpolate(messages.relaySubscriptionSubtitle, { name: supplier.displayName || supplier.supplierName })}</small>
        </div>
        <button className="ea-icon-button" type="button" aria-label={messages.relayCommerceClose} disabled={busy} onClick={onClose}>×</button>
      </header>
      <div className="ea-drawer-body">
        {loading ? (
          <div className="ea-table-state"><span className="ea-loading-dot" /><strong>{messages.relaySubscriptionLoading}</strong></div>
        ) : error !== null ? (
          <div className="ea-message is-error" role="alert">
            <strong>{error}</strong>
            <button className="ea-button" type="button" onClick={() => void load()}>{messages.relayRechargeRetry}</button>
          </div>
        ) : (
          <>
            <div className="ea-commerce-summary">
              <div><span>{messages.relayCommerceAccountLabel}</span><strong>{accountLabel}</strong></div>
              <div><span>{messages.relaySubscriptionSelected}</span><strong>{selectedDisplay || '-'}</strong></div>
            </div>
            <div className="ea-commerce-layout">
              <div className="ea-commerce-main">
                <h3>{messages.relaySubscriptionPlansTitle}</h3>
                <p className="ea-commerce-hint">{messages.relaySubscriptionDescription}</p>
                {plans.length === 0 ? (
                  <p className="ea-commerce-empty">{messages.relaySubscriptionEmpty}</p>
                ) : (
                  <div className="ea-commerce-packages" role="group" aria-label={messages.relaySubscriptionPlansTitle}>
                    {plans.map((plan) => {
                      const selected = plan.packageId === selectedPackageId;
                      return (
                        <button
                          key={plan.packageId}
                          type="button"
                          aria-pressed={selected}
                          className={`ea-commerce-package ea-commerce-plan${selected ? ' is-selected' : ''}`}
                          onClick={() => setSelectedPackageId(plan.packageId)}
                        >
                          {plan.recommended ? <small>{messages.relaySubscriptionRecommended}</small> : null}
                          <strong>{plan.name}</strong>
                          <span>{formatMoney(plan.priceAmount, plan.currencyCode)}</span>
                          <small>{interpolate(messages.relaySubscriptionDuration, { days: plan.durationDays })}</small>
                          <small>{interpolate(messages.relaySubscriptionPoints, { points: plan.points })}</small>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
              <aside className="ea-commerce-side">
                {order !== null ? (
                  <div className="ea-commerce-order">
                    <h3>{messages.relaySubscriptionOrderTitle}</h3>
                    <dl>
                      <div><dt>{messages.relaySubscriptionOrderPackage}</dt><dd>{selectedDisplay || '-'}</dd></div>
                      <div><dt>{messages.relaySubscriptionOrderAmount}</dt><dd>{formatMoney(order.amount, order.currencyCode)}</dd></div>
                      <div><dt>{messages.relaySubscriptionOrderStatus}</dt><dd>{orderStatusLabel(order.status, messages, 'subscription')}</dd></div>
                      <div><dt>{messages.relaySubscriptionOrderNumber}</dt><dd><code>{order.orderNo}</code></dd></div>
                    </dl>
                    {order.cashierUrl !== '' ? (
                      <a className="ea-button is-primary" href={order.cashierUrl} target="_blank" rel="noreferrer">
                        {messages.relaySubscriptionOpenCashier}
                      </a>
                    ) : null}
                    <button className="ea-button" type="button" onClick={() => void refreshOrder()}>{messages.relaySubscriptionRefreshOrder}</button>
                    {orderError !== null ? <div className="ea-message is-error" role="alert">{orderError}</div> : null}
                  </div>
                ) : (
                  <div className="ea-commerce-order">
                    <dl>
                      <div><dt>{messages.relaySubscriptionSelected}</dt><dd>{selectedPlan?.name ?? '-'}</dd></div>
                      <div><dt>{messages.relaySubscriptionOrderAmount}</dt><dd>{selectedPlan === null ? '-' : formatMoney(selectedPlan.priceAmount, selectedPlan.currencyCode)}</dd></div>
                    </dl>
                    <button
                      className="ea-button is-primary"
                      type="button"
                      disabled={selectedPlan === null || busy}
                      onClick={() => void submit()}
                    >
                      {busy ? messages.relaySubscriptionSubmitting : messages.relaySubscriptionSubmit}
                    </button>
                    {orderError !== null ? <div className="ea-message is-error" role="alert">{orderError}</div> : null}
                  </div>
                )}
              </aside>
            </div>
          </>
        )}
      </div>
    </EnterpriseAdminModal>
  );
}
