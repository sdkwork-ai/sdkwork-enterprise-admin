import type { TeamSubscriptionOverview } from '@sdkwork/membership-app-sdk';
import type { TeamSubscriptionMessages } from '../i18n/index.ts';

export interface TeamSubscriptionSummaryProps {
  readonly overview: TeamSubscriptionOverview;
  readonly messages: TeamSubscriptionMessages;
  readonly locale: string;
}

export function TeamSubscriptionSummary({ overview, messages, locale }: TeamSubscriptionSummaryProps) {
  const anomaly = allocationAnomalyMessage(overview, messages);
  const serviceAvailabilityBlocked = overview.serviceAvailability !== 'available'
    && overview.serviceAvailability !== 'byok';
  return (
    <section className="ea-panel" aria-label={messages.currentPlan}>
      <div className="ea-metric-grid ea-metric-grid-four">
        <div className="ea-metric-card">
          <small>{messages.currentPlan}</small>
          <strong>{overview.planName ?? overview.planId ?? messages.statusNone}</strong>
        </div>
        <div className="ea-metric-card">
          <small>{messages.status}</small>
          <strong>
            <span className={`ea-status-badge ${statusTone(overview.subscriptionStatus ?? overview.status)}`}><i />{statusLabel(overview, messages)}</span>
          </strong>
        </div>
        <div className="ea-metric-card">
          <small>{messages.seatsPurchased}</small>
          <strong>{overview.seatsPurchased}</strong>
        </div>
        <div className="ea-metric-card">
          <small>{messages.seatsUsed}</small>
          <strong>{overview.seatsUsed}</strong>
        </div>
        <div className="ea-metric-card">
          <small>{messages.seatsAvailable}</small>
          <strong>{overview.seatsAvailable}</strong>
        </div>
        <div className="ea-metric-card">
          <small>{messages.utilization}</small>
          <strong>{formatUtilization(overview, messages, locale)}</strong>
        </div>
        <div className="ea-metric-card">
          <small>{messages.expiresAt}</small>
          <strong>{formatDate(overview.subscriptionExpiresAt ?? overview.expiresAt ?? undefined, locale)}</strong>
        </div>
        <div className="ea-metric-card">
          <small>{messages.seatPolicy}</small>
          <strong>{overview.seatPolicy === 'flex_overflow' ? messages.policyFlex : messages.policyStrict}</strong>
        </div>
        <div className="ea-metric-card">
          <small>{messages.autoAssignSeat}</small>
          <strong>{overview.autoAssignSeat ? messages.autoAssignOn : messages.autoAssignOff}</strong>
        </div>
        <div className="ea-metric-card">
          <small>{messages.dataUpdatedAt}</small>
          <strong>{formatDate(overview.dataUpdatedAt ?? undefined, locale)}</strong>
        </div>
        <div className="ea-metric-card">
          <small>{messages.serviceAvailability}</small>
          <strong>{serviceAvailabilityLabel(overview.serviceAvailability, messages)}</strong>
          {overview.serviceUnavailableReason !== null && overview.serviceUnavailableReason !== undefined ? (
            <small>{formatCopy(messages.serviceUnavailableReasonValue, { reason: overview.serviceUnavailableReason })}</small>
          ) : null}
        </div>
      </div>
      {serviceAvailabilityBlocked ? (
        <div className="ea-message is-warning" role="note">{messages.serviceAvailabilityBlocked}</div>
      ) : null}
      {anomaly === undefined ? null : (
        <div className="ea-message is-warning" role="note">
          <strong>{messages.allocationBlocked}</strong>
          <span> {anomaly}</span>
        </div>
      )}
    </section>
  );
}

export function serviceAvailabilityLabel(
  availability: TeamSubscriptionOverview['serviceAvailability'] | undefined,
  messages: TeamSubscriptionMessages,
): string {
  switch (availability) {
    case 'available': return messages.serviceAvailabilityAvailable;
    case 'byok': return messages.serviceAvailabilityByok;
    case 'unavailable': return messages.serviceAvailabilityUnavailable;
    case 'unknown': return messages.serviceAvailabilityUnknown;
    default: return messages.serviceAvailabilityNone;
  }
}

export function subscriptionStatusLabel(
  status: string | null | undefined,
  hasSubscription: boolean,
  messages: TeamSubscriptionMessages,
): string {
  if (!hasSubscription) return messages.statusNone;
  switch ((status ?? '').toLowerCase()) {
    case 'active': return messages.statusActive;
    case 'grace':
    case 'grace_period': return messages.statusGrace;
    case 'expired': return messages.statusExpired;
    case 'pending':
    case 'pending_payment':
    case 'pending_activation': return messages.statusPending;
    case 'cancelled':
    case 'canceled': return messages.statusCancelled;
    default: return messages.statusUnknown;
  }
}

/** N/A when the owning service reports no utilization (including a zero licensed total). */
export function formatUtilization(
  overview: Pick<TeamSubscriptionOverview, 'utilization'>,
  messages: TeamSubscriptionMessages,
  locale: string,
): string {
  const utilization = overview.utilization;
  if (utilization === null || utilization === undefined || !Number.isFinite(utilization)) {
    return messages.utilizationNa;
  }
  return new Intl.NumberFormat(locale === 'zh-CN' ? 'zh-CN' : 'en-US', {
    style: 'percent',
    maximumFractionDigits: 1,
  }).format(utilization);
}

/** Stable anomaly copy derived from the server-returned flag/code, never from a local count guess. */
export function allocationAnomalyMessage(
  overview: Pick<TeamSubscriptionOverview, 'allocationBlocked' | 'anomalyCode'>,
  messages: TeamSubscriptionMessages,
): string | undefined {
  if (overview.anomalyCode === 'seats_purchased_zero') return messages.anomalySeatsPurchasedZero;
  if (overview.anomalyCode === 'seats_over_capacity') return messages.anomalySeatsOverCapacity;
  if (overview.allocationBlocked) return messages.anomalyAllocationBlocked;
  return undefined;
}

export function statusLabel(overview: TeamSubscriptionOverview, messages: TeamSubscriptionMessages): string {
  return subscriptionStatusLabel(overview.subscriptionStatus ?? overview.status, overview.hasSubscription, messages);
}

function statusTone(status: string | undefined): string {
  switch ((status ?? '').toLowerCase()) {
    case 'active': return 'is-success';
    case 'grace':
    case 'grace_period':
    case 'pending':
    case 'pending_payment': return 'is-warning';
    case 'expired':
    case 'cancelled':
    case 'canceled': return 'is-error';
    default: return '';
  }
}

export function formatDate(value: string | undefined, locale: string): string {
  if (value === undefined || value.trim().length === 0) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat(locale === 'zh-CN' ? 'zh-CN' : 'en-US', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

export function formatCopy(template: string, values: Readonly<Record<string, string | number>>): string {
  return Object.entries(values).reduce(
    (text, [key, value]) => text.replaceAll(`{${key}}`, String(value)),
    template,
  );
}
