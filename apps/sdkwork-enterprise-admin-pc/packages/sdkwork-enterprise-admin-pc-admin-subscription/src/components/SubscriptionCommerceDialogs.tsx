import {
  SdkworkCouponRedemptionDialog,
  SdkworkPointsRechargeDialog,
  type SdkworkCouponRedemptionResult,
  type SdkworkCouponRedemptionService,
  type SdkworkPointsRechargePayment,
  type SdkworkPointsRechargeService,
} from '@sdkwork/order-pc-recharge';
import type { TeamCommerceMessages } from '../i18n/index.ts';

export interface SubscriptionCommerceDialogsProps {
  readonly isPointsOpen: boolean;
  readonly isCouponOpen: boolean;
  readonly onClosePoints: () => void;
  readonly onCloseCoupon: () => void;
  readonly messages: TeamCommerceMessages;
  readonly pointsBalance: number | null;
  readonly pointsRechargeService?: SdkworkPointsRechargeService | null;
  readonly couponRedemptionService?: SdkworkCouponRedemptionService | null;
  readonly onPointsCompleted?: (payment: SdkworkPointsRechargePayment) => void;
  readonly onCouponCompleted?: (result: SdkworkCouponRedemptionResult) => void;
}

/**
 * The Cloud Router Token Plan's membership-points top-up and coupon-redemption
 * dialogs, reused verbatim as Modals with the console's localized copy.
 *
 * Both are owned by sdkwork-order: this component only supplies the injected
 * order service and completion refreshes, so the enterprise console never
 * creates recharge orders or redeems coupons itself.
 */
export function SubscriptionCommerceDialogs({
  isPointsOpen,
  isCouponOpen,
  onClosePoints,
  onCloseCoupon,
  messages,
  pointsBalance,
  pointsRechargeService,
  couponRedemptionService,
  onPointsCompleted,
  onCouponCompleted,
}: SubscriptionCommerceDialogsProps) {
  return (
    <>
      {pointsRechargeService ? (
        <SdkworkPointsRechargeDialog
          copy={{
            account: messages.pointsDialogAccount,
            agreement: messages.pointsDialogAgreement,
            agreementAccepted: messages.pointsDialogAgreementAccepted,
            agreementRequired: messages.pointsDialogAgreementRequired,
            close: messages.pointsDialogClose,
            completed: messages.pointsDialogCompleted,
            confirmPayment: messages.pointsDialogConfirmPayment,
            creatingPayment: messages.pointsDialogCreatingPayment,
            customAmount: messages.pointsDialogCustomAmount,
            customAmountHint: messages.pointsDialogCustomAmountHint,
            customAmountInvalid: messages.pointsDialogCustomAmountInvalid,
            customAmountPlaceholder: messages.pointsDialogCustomAmountPlaceholder,
            customAmountPreview: messages.pointsDialogCustomAmountPreview,
            emptyPackages: messages.pointsDialogEmptyPackages,
            expired: messages.pointsDialogExpired,
            expiredDescription: messages.pointsDialogExpiredDescription,
            expiresIn: messages.pointsDialogExpiresIn,
            loadFailed: messages.pointsDialogLoadFailed,
            loadingPackages: messages.pointsDialogLoadingPackages,
            myPoints: messages.pointsDialogMyPoints,
            notice: messages.pointsDialogNotice,
            paymentUnavailable: messages.pointsDialogPaymentUnavailable,
            paymentUnavailableDescription: messages.pointsDialogPaymentUnavailableDescription,
            pointsUnit: messages.pointsDialogUnit,
            retry: messages.pointsDialogRetry,
            retryPayment: messages.pointsDialogRetryPayment,
            scanPrompt: messages.pointsDialogScanPrompt,
            title: messages.pointsDialogTitle,
          }}
          currentPoints={pointsBalance}
          isOpen={isPointsOpen}
          onClose={onClosePoints}
          {...(onPointsCompleted === undefined ? {} : { onCompleted: onPointsCompleted })}
          service={pointsRechargeService}
        />
      ) : null}
      {couponRedemptionService ? (
        <SdkworkCouponRedemptionDialog
          copy={{
            cashCredited: messages.couponDialogCashCredited,
            cityLabel: messages.couponDialogCityLabel,
            cityPlaceholder: messages.couponDialogCityPlaceholder,
            close: messages.couponDialogClose,
            codeLabel: messages.couponDialogCodeLabel,
            codePlaceholder: messages.couponDialogCodePlaceholder,
            couponErrors: {
              audience_not_eligible: messages.couponErrorAudienceNotEligible,
              already_redeemed: messages.couponErrorAlreadyRedeemed,
              already_redeemed_by_subject: messages.couponErrorAlreadyRedeemedBySubject,
              benefit_changed: messages.couponErrorBenefitChanged,
              benefit_delivery_failed: messages.couponErrorBenefitDeliveryFailed,
              benefit_invalid: messages.couponErrorBenefitInvalid,
              city_not_eligible: messages.couponErrorCityNotEligible,
              city_required: messages.couponErrorCityRequired,
              code_unavailable: messages.couponErrorCodeUnavailable,
              coupon_expired: messages.couponErrorCouponExpired,
              coupon_not_redeemable: messages.couponErrorCouponNotRedeemable,
              disabled: messages.couponErrorDisabled,
              expired: messages.couponErrorExpired,
              idempotency_conflict: messages.couponErrorIdempotencyConflict,
              issue_limit_reached: messages.couponErrorIssueLimitReached,
              not_started: messages.couponErrorNotStarted,
              organization_mismatch: messages.couponErrorOrganizationMismatch,
              per_user_limit_reached: messages.couponErrorPerUserLimitReached,
              rate_limited: messages.couponErrorRateLimited,
              redemption_in_progress: messages.couponErrorRedemptionInProgress,
              request_failed: messages.couponErrorRequestFailed,
            },
            dailyQuota: messages.couponDialogDailyQuota,
            description: messages.couponDialogDescription,
            errorCodeLabel: messages.couponDialogErrorCodeLabel,
            expiresAt: messages.couponDialogExpiresAt,
            invalidCode: messages.couponDialogCodeRequired,
            pointsCredited: messages.couponDialogPointsCredited,
            redeem: messages.couponDialogSubmit,
            redeeming: messages.couponDialogRedeeming,
            subscriptionActivated: messages.couponDialogSubscriptionActivated,
            title: messages.couponDialogTitle,
            tokenBankCredited: messages.couponDialogTokenBankCredited,
            totalQuota: messages.couponDialogTotalQuota,
            traceIdLabel: messages.couponDialogTraceIdLabel,
          }}
          isOpen={isCouponOpen}
          onClose={onCloseCoupon}
          {...(onCouponCompleted === undefined ? {} : { onCompleted: onCouponCompleted })}
          service={couponRedemptionService}
        />
      ) : null}
    </>
  );
}
