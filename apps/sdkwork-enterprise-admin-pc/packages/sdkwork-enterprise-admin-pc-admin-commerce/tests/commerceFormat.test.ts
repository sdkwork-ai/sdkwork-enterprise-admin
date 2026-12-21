import { describe, expect, it } from 'vitest';
import {
  commerceSeatUsage,
  membershipPlanStatusPresentation,
  promotionCampaignStatusPresentation,
  promotionOfferStatusPresentation,
  teamSubscriptionStatusPresentation,
} from '../src/commerceFormat.ts';
import { commerceMessages } from '../src/i18n.ts';

describe('commerce membership formatting', () => {
  it('computes a bounded visual percentage without rounding int64 seat counters', () => {
    expect(commerceSeatUsage('3', '10')).toEqual({ percent: 30, exceedsPurchased: false });
    expect(commerceSeatUsage('1', '3')).toEqual({ percent: 33.33, exceedsPurchased: false });
    expect(commerceSeatUsage('12', '10')).toEqual({ percent: 100, exceedsPurchased: true });
    expect(commerceSeatUsage('9007199254740993', '90071992547409930')).toEqual({ percent: 10, exceedsPurchased: false });
    expect(commerceSeatUsage('0', '0')).toBeNull();
    expect(commerceSeatUsage('1', '0')).toBeNull();
    expect(commerceSeatUsage('1.5', '10')).toBeNull();
  });

  it('localizes known membership statuses and preserves unknown values verbatim', () => {
    const zh = commerceMessages('zh-CN');
    const en = commerceMessages('en-US');

    expect(teamSubscriptionStatusPresentation('active', zh)).toEqual({ label: '生效中', tone: 'is-active' });
    expect(teamSubscriptionStatusPresentation('grace_period', zh)).toEqual({ label: '宽限期', tone: 'is-pending' });
    expect(teamSubscriptionStatusPresentation('cancelled', en)).toEqual({ label: 'Cancelled', tone: 'is-inactive' });
    expect(teamSubscriptionStatusPresentation('future_state', en)).toEqual({ label: 'future_state', tone: '' });

    expect(membershipPlanStatusPresentation('active', zh)).toEqual({ label: '启用', tone: 'is-active' });
    expect(membershipPlanStatusPresentation('inactive', en)).toEqual({ label: 'Inactive', tone: 'is-inactive' });
    expect(membershipPlanStatusPresentation('disabled', zh)).toEqual({ label: '已禁用', tone: 'is-error' });

    expect(promotionCampaignStatusPresentation('active', zh)).toEqual({ label: '进行中', tone: 'is-active' });
    expect(promotionCampaignStatusPresentation('draft', en)).toEqual({ label: 'Draft', tone: 'is-inactive' });
    expect(promotionCampaignStatusPresentation('scheduled', zh)).toEqual({ label: '已排期', tone: 'is-pending' });
    expect(promotionCampaignStatusPresentation('archived', en)).toEqual({ label: 'Archived', tone: 'is-inactive' });
    expect(promotionOfferStatusPresentation('active', zh)).toEqual({ label: '生效中', tone: 'is-active' });
    expect(promotionOfferStatusPresentation('disabled', en)).toEqual({ label: 'Disabled', tone: 'is-inactive' });
  });
});
