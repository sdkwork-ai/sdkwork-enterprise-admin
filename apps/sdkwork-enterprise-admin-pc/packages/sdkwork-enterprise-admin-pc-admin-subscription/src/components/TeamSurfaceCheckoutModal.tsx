import {
  SdkworkOrderCheckoutDialog,
  type SdkworkOrderCheckoutDialogCopy,
  type SdkworkOrderCheckoutPayment,
  type SdkworkOrderCheckoutSummary,
} from '@sdkwork/order-pc-checkout';
import type {
  TeamCommerceMessages,
  TeamSubscriptionMessages,
} from '../i18n/index.ts';

/**
 * Payment presentation for the shared team subscription surface.
 *
 * This is the exact shared order checkout Modal Cloud Router's Token Plan
 * renders — same `Modal` chrome, summary card, countdown, QR presentation and
 * polling behavior. The enterprise console only supplies localized copy and
 * adapts the shared surface's checkout callbacks to the modal driver. The order
 * is owned by sdkwork-order; this component never creates one itself.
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
  readonly commerce: TeamCommerceMessages;
}

export function TeamSurfaceCheckoutModal({
  isOpen,
  onClose,
  onPaymentCompleted,
  onPaymentStatus,
  onPurchase,
  plan,
  messages,
  commerce,
}: TeamSurfaceCheckoutModalProps) {
  const summary: SdkworkOrderCheckoutSummary | null = plan === null
    ? null
    : {
        id: plan.id,
        name: plan.name,
        ...(plan.originalPrice === undefined ? {} : { originalPriceLabel: plan.originalPrice }),
        ...(plan.packagePeriodLabel === undefined ? {} : { periodLabel: plan.packagePeriodLabel }),
        priceLabel: plan.priceLabel,
      };
  const copy: SdkworkOrderCheckoutDialogCopy = {
    activationDescription: commerce.paymentActivationDescription,
    activationTitle: commerce.paymentActivationTitle,
    close: messages.close,
    completed: messages.paymentCompleted,
    creatingPayment: messages.paymentCreating,
    expired: messages.paymentExpired,
    expiredDescription: commerce.paymentExpiredDescription,
    expiresIn: commerce.paymentExpiresIn,
    openPaymentLink: messages.paymentOpenLink,
    paymentUnavailable: messages.paymentUnavailable,
    paymentUnavailableDescription: messages.paymentUnavailableHint,
    payByQr: commerce.paymentPayByQr,
    price: commerce.paymentPrice,
    retry: messages.paymentRetry,
    scanPrompt: commerce.paymentScanPrompt,
    secureDescription: commerce.paymentSecureDescription,
    secureTitle: commerce.paymentSecureTitle,
    selectedItem: commerce.paymentSelectedItem,
    title: messages.paymentTitle,
  };

  return (
    <SdkworkOrderCheckoutDialog
      copy={copy}
      driver={{
        createPayment: onPurchase,
        ...(onPaymentStatus === undefined
          ? {}
          : {
            getPaymentStatus: (payment: SdkworkOrderCheckoutPayment) => payment.orderId
              ? onPaymentStatus(payment.orderId)
              : Promise.resolve({ ...payment, status: 'failed' }),
          }),
        ...(onPaymentCompleted === undefined ? {} : { onPaymentCompleted }),
      }}
      isOpen={isOpen}
      onClose={onClose}
      summary={summary}
    />
  );
}
