import { useCallback, useEffect, useMemo, useState } from 'react';
import { showConsoleToast, showErrorToast, showSuccessToast } from '@sdkwork/enterprise-admin-pc-core';
import {
  SdkworkTeamSurfaceProvider,
  SdkworkTeamSubscriptionSurface,
  type SdkworkTeamSubscriptionPort,
  type SdkworkTeamSurfaceRuntime,
} from '@sdkwork/membership-pc-subscription/team';
import type {
  SdkworkCouponRedemptionResult,
  SdkworkCouponRedemptionService,
  SdkworkPointsRechargePayment,
  SdkworkPointsRechargeService,
} from '@sdkwork/order-pc-recharge';
import {
  teamCommerceMessagesFor,
  teamSubscriptionMessagesFor,
  teamSurfaceMessagesFor,
  type TeamSubscriptionLocale,
} from '../i18n/index.ts';
import {
  TeamSurfaceCheckoutModal,
  type TeamSurfaceCheckoutModalProps,
} from '../components/TeamSurfaceCheckoutModal.tsx';
import { SubscriptionCommerceDialogs } from '../components/SubscriptionCommerceDialogs.tsx';
import {
  NO_TEAM_SEAT_CAPABILITIES,
  type TeamSeatCapabilities,
} from '../teamSeatCapabilities.ts';

export interface TeamSubscriptionPageProps {
  readonly port: SdkworkTeamSubscriptionPort;
  readonly locale: TeamSubscriptionLocale;
  /** Order-owned membership-points recharge service (same as Cloud Router's Token Plan). */
  readonly pointsRechargeService?: SdkworkPointsRechargeService | null;
  /** Order-owned coupon redemption service (points, cash, Token Bank or subscription). */
  readonly couponRedemptionService?: SdkworkCouponRedemptionService | null;
  /** Reads the current membership-points balance; omitted leaves the balance hidden. */
  readonly readPointsBalance?: (() => Promise<number | null>) | null;
  /** Session-derived seat permissions; omitted keeps the shared seat roster hidden. */
  readonly seatCapabilities?: TeamSeatCapabilities;
}

type BoundCheckoutModalProps = Omit<TeamSurfaceCheckoutModalProps, 'messages' | 'commerce'>;

/**
 * Token Plan enterprise subscription page.
 *
 * Renders the shared membership team subscription surface that Cloud Router
 * uses: the same billing-cycle tabs (continuous monthly/quarterly/annual and
 * single month), the same per-plan/per-seat package catalog, the same
 * organization-bound subscription overview and the same membership checkout.
 * The enterprise is already fixed by the verified session, so the port exposes
 * exactly one organization and the shared surface never asks to choose one.
 */
export function TeamSubscriptionPage({
  port,
  locale,
  pointsRechargeService = null,
  couponRedemptionService = null,
  readPointsBalance = null,
  seatCapabilities = NO_TEAM_SEAT_CAPABILITIES,
}: TeamSubscriptionPageProps) {
  const messages = teamSubscriptionMessagesFor(locale);
  const commerceMessages = teamCommerceMessagesFor(locale);
  const surfaceCopy = teamSurfaceMessagesFor(locale);
  const [isPointsDialogOpen, setIsPointsDialogOpen] = useState(false);
  const [isCouponDialogOpen, setIsCouponDialogOpen] = useState(false);
  const [pointsBalance, setPointsBalance] = useState<number | null>(null);
  const [commerceRefreshToken, setCommerceRefreshToken] = useState(0);

  const reloadPointsBalance = useCallback(async (): Promise<void> => {
    if (!readPointsBalance) {
      setPointsBalance(null);
      return;
    }
    const next = await readPointsBalance().catch(() => null);
    setPointsBalance(next !== null && Number.isFinite(next) ? next : null);
  }, [readPointsBalance]);

  useEffect(() => {
    void reloadPointsBalance();
  }, [reloadPointsBalance]);

  const translate = useCallback(
    (key: string, defaultValue?: string): string => surfaceCopy[key] ?? defaultValue ?? key,
    [surfaceCopy],
  );
  const onNotify = useCallback((message: string, tone: 'error' | 'info' | 'success'): void => {
    // Operation feedback is a toast so it never shifts or occupies the page flow.
    if (tone === 'error') showErrorToast(message, undefined, { durationMs: 0 });
    else if (tone === 'info') showConsoleToast('info', message);
    else showSuccessToast(message);
  }, []);
  const onLoginRequired = useCallback((): void => undefined, []);

  const CheckoutModal = useMemo(() => {
    return function ConsoleTeamCheckoutModal(props: BoundCheckoutModalProps) {
      return (
        <TeamSurfaceCheckoutModal
          {...props}
          messages={messages}
          commerce={commerceMessages}
        />
      );
    };
  }, [commerceMessages, messages]);

  const handlePointsCompleted = useCallback((_payment: SdkworkPointsRechargePayment): void => {
    void reloadPointsBalance();
  }, [reloadPointsBalance]);

  const handleCouponCompleted = useCallback((result: SdkworkCouponRedemptionResult): void => {
    void reloadPointsBalance();
    if (result.benefitKind === 'subscription') {
      // A coupon can activate a subscription; re-read the team overview so the
      // page reflects the new plan/term without a browser reload.
      setCommerceRefreshToken((current) => current + 1);
    }
  }, [reloadPointsBalance]);

  const hasCommerceActions = Boolean(
    pointsRechargeService || couponRedemptionService || readPointsBalance,
  );

  const runtime = useMemo<SdkworkTeamSurfaceRuntime>(() => ({
    port,
    translate,
    onLoginRequired,
    onNotify,
    checkoutModal: CheckoutModal,
    signedIn: true,
    // The console page already renders its own title/description header; the
    // shared surface's organization header ("Organization / … / Retry") is omitted.
    showOrganizationHeader: false,
    locale,
    seatPermissions: {
      read: seatCapabilities.read,
      manage: seatCapabilities.manage,
      export: seatCapabilities.export,
      subscriptionRead: seatCapabilities.subscriptionRead,
    },
    // The shared surface skips the seat ledger and IAM roster reads unless the
    // host explicitly opts in and also grants seat read or manage.
    // The shared surface's roster and policy reads are authorized by seat
    // *read*; a manage-only session must not trigger them (and would fail the
    // whole subscription surface with a 403). The subscription summary and
    // billing flows remain available.
    includeSeatRoster: seatCapabilities.read,
  }), [CheckoutModal, locale, onLoginRequired, onNotify, port, seatCapabilities, translate]);

  return (
    <div className="ea-page-stack ea-subscription-page">
      <header className="ea-seats-page-header ea-subscription-page-header">
        <div>
          <h2>{messages.titleSubscription}</h2>
          <p>{messages.descriptionSubscription}</p>
        </div>
        {hasCommerceActions ? (
          <div className="ea-subscription-commerce-actions">
            {readPointsBalance ? (
              <span className="ea-subscription-points" aria-live="polite">
                {commerceMessages.pointsBalance}
                <strong>
                  {pointsBalance === null
                    ? commerceMessages.pointsDialogInvalidBalance
                    : pointsBalance.toLocaleString(locale === 'zh-CN' ? 'zh-CN' : 'en-US')}
                </strong>
              </span>
            ) : null}
            {pointsRechargeService ? (
              <button
                className="ea-button is-primary"
                onClick={() => { setIsPointsDialogOpen(true) }}
                type="button"
              >
                {commerceMessages.pointsRecharge}
              </button>
            ) : null}
            {couponRedemptionService ? (
              <button
                className="ea-button"
                onClick={() => { setIsCouponDialogOpen(true) }}
                type="button"
              >
                {commerceMessages.couponRedeem}
              </button>
            ) : null}
          </div>
        ) : null}
      </header>
      <SdkworkTeamSurfaceProvider value={runtime}>
        <SdkworkTeamSubscriptionSurface refreshToken={commerceRefreshToken} />
      </SdkworkTeamSurfaceProvider>
      <SubscriptionCommerceDialogs
        couponRedemptionService={couponRedemptionService}
        isCouponOpen={isCouponDialogOpen}
        isPointsOpen={isPointsDialogOpen}
        messages={commerceMessages}
        onCloseCoupon={() => { setIsCouponDialogOpen(false) }}
        onClosePoints={() => { setIsPointsDialogOpen(false) }}
        onCouponCompleted={handleCouponCompleted}
        onPointsCompleted={handlePointsCompleted}
        pointsBalance={pointsBalance}
        pointsRechargeService={pointsRechargeService}
      />
    </div>
  );
}
