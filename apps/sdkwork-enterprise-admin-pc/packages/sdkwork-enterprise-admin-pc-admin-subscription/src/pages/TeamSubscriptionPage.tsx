import { useCallback, useMemo, useState } from 'react';
import {
  SdkworkTeamSurfaceProvider,
  SdkworkTeamSubscriptionSurface,
  type SdkworkTeamSubscriptionPort,
  type SdkworkTeamSurfaceRuntime,
} from '@sdkwork/membership-pc-subscription/team';
import {
  teamSubscriptionMessagesFor,
  teamSurfaceMessagesFor,
  type TeamSubscriptionLocale,
} from '../i18n/index.ts';
import {
  TeamSurfaceCheckoutModal,
  type TeamSurfaceCheckoutModalProps,
} from '../components/TeamSurfaceCheckoutModal.tsx';

export interface TeamSubscriptionPageProps {
  readonly port: SdkworkTeamSubscriptionPort;
  readonly locale: TeamSubscriptionLocale;
}

type BoundCheckoutModalProps = Omit<TeamSurfaceCheckoutModalProps, 'messages'>;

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
export function TeamSubscriptionPage({ port, locale }: TeamSubscriptionPageProps) {
  const messages = teamSubscriptionMessagesFor(locale);
  const surfaceCopy = teamSurfaceMessagesFor(locale);
  const [notice, setNotice] = useState<{ readonly message: string; readonly tone: 'error' | 'info' | 'success' } | null>(null);

  const translate = useCallback(
    (key: string, defaultValue?: string): string => surfaceCopy[key] ?? defaultValue ?? key,
    [surfaceCopy],
  );
  const onNotify = useCallback((message: string, tone: 'error' | 'info' | 'success'): void => {
    setNotice({ message, tone });
  }, []);
  const onLoginRequired = useCallback((): void => undefined, []);

  const CheckoutModal = useMemo(() => {
    return function ConsoleTeamCheckoutModal(props: BoundCheckoutModalProps) {
      return <TeamSurfaceCheckoutModal {...props} messages={messages} />;
    };
  }, [messages]);

  const runtime = useMemo<SdkworkTeamSurfaceRuntime>(() => ({
    port,
    translate,
    onLoginRequired,
    onNotify,
    checkoutModal: CheckoutModal,
    signedIn: true,
    // The console page already renders its own title/description header; the
    // shared surface's organization header ("所属组织 / … / 重试") is omitted.
    showOrganizationHeader: false,
    locale,
  }), [CheckoutModal, locale, onLoginRequired, onNotify, port, translate]);

  return (
    <div className="ea-page-stack">
      <header className="ea-seats-page-header">
        <div>
          <h2>{messages.titleSubscription}</h2>
          <p>{messages.descriptionSubscription}</p>
        </div>
      </header>
      {notice === null ? null : (
        <div
          className={`ea-message${notice.tone === 'error' ? ' is-error' : notice.tone === 'info' ? '' : ''}`}
          role={notice.tone === 'error' ? 'alert' : 'status'}
        >
          {notice.message}
        </div>
      )}
      <SdkworkTeamSurfaceProvider value={runtime}>
        <SdkworkTeamSubscriptionSurface />
      </SdkworkTeamSurfaceProvider>
    </div>
  );
}
