import type { TeamSubscriptionOverview } from '@sdkwork/membership-app-sdk';
import type { TeamSubscriptionMessages } from '../i18n/index.ts';

export interface TeamSubscriptionSummaryProps {
  readonly overview: TeamSubscriptionOverview;
  readonly messages: TeamSubscriptionMessages;
  readonly locale: string;
}

export function TeamSubscriptionSummary({ overview, messages, locale }: TeamSubscriptionSummaryProps) {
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
            <span className={`ea-status-badge ${statusTone(overview.status)}`}><i />{statusLabel(overview, messages)}</span>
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
          <small>{messages.expiresAt}</small>
          <strong>{formatDate(overview.expiresAt, locale)}</strong>
        </div>
        <div className="ea-metric-card">
          <small>{messages.seatPolicy}</small>
          <strong>{overview.seatPolicy === 'flex_overflow' ? messages.policyFlex : messages.policyStrict}</strong>
        </div>
        <div className="ea-metric-card">
          <small>{messages.autoAssignSeat}</small>
          <strong>{overview.autoAssignSeat ? messages.autoAssignOn : messages.autoAssignOff}</strong>
        </div>
      </div>
    </section>
  );
}

export function statusLabel(overview: TeamSubscriptionOverview, messages: TeamSubscriptionMessages): string {
  if (!overview.hasSubscription) return messages.statusNone;
  switch ((overview.status ?? '').toLowerCase()) {
    case 'active': return messages.statusActive;
    case 'grace':
    case 'grace_period': return messages.statusGrace;
    case 'expired': return messages.statusExpired;
    case 'pending':
    case 'pending_payment': return messages.statusPending;
    case 'cancelled':
    case 'canceled': return messages.statusCancelled;
    default: return messages.statusNone;
  }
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
