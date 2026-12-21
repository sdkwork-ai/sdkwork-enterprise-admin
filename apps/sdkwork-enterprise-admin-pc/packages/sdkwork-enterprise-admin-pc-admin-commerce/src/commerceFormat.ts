import type { CommerceMessages } from './i18n.ts';

export interface CommerceSeatUsage {
  readonly percent: number;
  readonly exceedsPurchased: boolean;
}

export interface CommerceStatusPresentation {
  readonly label: string;
  readonly tone: '' | 'is-active' | 'is-inactive' | 'is-expired' | 'is-pending' | 'is-error';
}

/** Returns a bounded visual percentage without converting int64 seat counters to numbers for storage or display. */
export function commerceSeatUsage(used: string, purchased: string): CommerceSeatUsage | null {
  if (!/^\d+$/u.test(used) || !/^\d+$/u.test(purchased)) return null;
  const usedValue = BigInt(used);
  const purchasedValue = BigInt(purchased);
  if (purchasedValue <= 0n) return null;
  const exceedsPurchased = usedValue > purchasedValue;
  const boundedUsed = exceedsPurchased ? purchasedValue : usedValue;
  const percent = Number((boundedUsed * 10000n) / purchasedValue) / 100;
  return { percent: Math.min(100, Math.max(0, percent)), exceedsPurchased };
}

export function teamSubscriptionStatusPresentation(
  status: string,
  messages: CommerceMessages,
): CommerceStatusPresentation {
  switch (status) {
    case 'pending_activation':
      return { label: messages.subscriptionPendingActivation, tone: 'is-pending' };
    case 'active':
      return { label: messages.subscriptionActive, tone: 'is-active' };
    case 'grace_period':
      return { label: messages.subscriptionGracePeriod, tone: 'is-pending' };
    case 'expired':
      return { label: messages.subscriptionExpired, tone: 'is-expired' };
    case 'cancelled':
      return { label: messages.subscriptionCancelled, tone: 'is-inactive' };
    default:
      return { label: status, tone: '' };
  }
}

export function membershipPlanStatusPresentation(
  status: string,
  messages: CommerceMessages,
): CommerceStatusPresentation {
  switch (status) {
    case 'active':
      return { label: messages.planStatusActive, tone: 'is-active' };
    case 'inactive':
      return { label: messages.planStatusInactive, tone: 'is-inactive' };
    case 'disabled':
      return { label: messages.planStatusDisabled, tone: 'is-error' };
    default:
      return { label: status, tone: '' };
  }
}

export function promotionCampaignStatusPresentation(
  status: string,
  messages: CommerceMessages,
): CommerceStatusPresentation {
  switch (status) {
    case 'draft':
      return { label: messages.campaignStatusDraft, tone: 'is-inactive' };
    case 'scheduled':
      return { label: messages.campaignStatusScheduled, tone: 'is-pending' };
    case 'active':
      return { label: messages.campaignStatusActive, tone: 'is-active' };
    case 'paused':
      return { label: messages.campaignStatusPaused, tone: 'is-pending' };
    case 'ended':
      return { label: messages.campaignStatusEnded, tone: 'is-expired' };
    case 'cancelled':
      return { label: messages.campaignStatusCancelled, tone: 'is-inactive' };
    case 'archived':
      return { label: messages.campaignStatusArchived, tone: 'is-inactive' };
    default:
      return { label: status, tone: '' };
  }
}

export function promotionOfferStatusPresentation(
  status: string,
  messages: CommerceMessages,
): CommerceStatusPresentation {
  switch (status) {
    case 'active':
      return { label: messages.offerStatusActive, tone: 'is-active' };
    case 'disabled':
      return { label: messages.offerStatusDisabled, tone: 'is-inactive' };
    default:
      return { label: status, tone: '' };
  }
}
