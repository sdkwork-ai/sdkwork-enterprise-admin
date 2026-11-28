import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { Route, Routes } from 'react-router-dom';
import { Moon, ServerCog, Sun } from 'lucide-react';
import {
  SDKWORK_AUTH_I18N_CATALOG,
  SdkworkAuthGate,
  SdkworkAuthOAuthCallbackPage,
  SdkworkAuthPage,
  mergeSdkworkAuthClassNames,
  useSdkworkAuthControllerState,
  type SdkworkAuthAppearanceConfig,
  type SdkworkAuthController,
  type SdkworkAuthHeaderSlotProps,
  type SdkworkAuthUser,
} from '@sdkwork/auth-pc-react';
import { SdkworkI18nProvider } from '@sdkwork/i18n-pc-react';
import {
  useConsoleLocale,
  useConsoleThemeContext,
  type ConsoleLocale,
} from '@sdkwork/enterprise-admin-pc-shell/providers';
import type { EnterpriseAdminAccount } from '@sdkwork/enterprise-admin-pc-shell';
import { authEnUs } from '../i18n/en-US/enterprise/app/auth';
import { authZhCn } from '../i18n/zh-CN/enterprise/app/auth';

const AUTH_APPEARANCE: SdkworkAuthAppearanceConfig = {
  asidePanelClassName: 'ea-auth-aside',
  contentContainerClassName: 'ea-auth-content',
  headerClassName: 'ea-auth-header',
  pageClassName: 'ea-auth-page',
  shellClassName: 'ea-auth-shell',
  slots: { Header: AuthHeader },
  theme: {
    asideCardBackgroundColor: 'var(--ea-surface)',
    asideCardBorderColor: 'var(--ea-line)',
    asideIconWellBackgroundColor: 'var(--ea-accent-soft)',
    asideIconWellColor: 'var(--ea-accent)',
    asidePanelBackgroundColor: 'var(--ea-sidebar)',
    asidePanelBorderColor: 'var(--ea-line)',
    asidePanelColor: 'var(--ea-text)',
    badgeBackgroundColor: 'var(--ea-accent-soft)',
    badgeTextColor: 'var(--ea-accent)',
    callbackBackgroundColor: 'var(--ea-bg)',
    callbackTextColor: 'var(--ea-text)',
    contentBackgroundColor: 'var(--ea-surface)',
    contentBorderColor: 'var(--ea-line)',
    contentTextColor: 'var(--ea-text)',
    descriptionColor: 'var(--ea-muted)',
    dividerColor: 'var(--ea-line)',
    fieldBackgroundColor: 'var(--ea-surface-soft)',
    fieldBorderColor: 'var(--ea-line-strong)',
    fieldPlaceholderColor: 'var(--ea-muted)',
    fieldTextColor: 'var(--ea-text)',
    formMutedTextColor: 'var(--ea-muted)',
    iconMutedColor: 'var(--ea-muted)',
    labelColor: 'var(--ea-text-secondary)',
    oauthProviderCardActionColor: 'var(--ea-accent)',
    oauthProviderCardBackgroundColor: 'var(--ea-surface-soft)',
    oauthProviderCardBorderColor: 'var(--ea-line)',
    oauthProviderCardHintColor: 'var(--ea-muted)',
    oauthProviderCardIconBackgroundColor: 'var(--ea-accent-soft)',
    oauthProviderCardIconColor: 'var(--ea-accent)',
    oauthProviderCardTitleColor: 'var(--ea-text)',
    pageBackgroundColor: 'var(--ea-bg)',
    qrFrameBackgroundColor: 'var(--ea-surface)',
    qrFrameBorderColor: 'var(--ea-line)',
    shellBackgroundColor: 'var(--ea-surface)',
    shellBorderColor: 'var(--ea-line)',
    tabActiveBackgroundColor: 'var(--ea-surface)',
    tabActiveTextColor: 'var(--ea-text)',
    tabBackgroundColor: 'transparent',
    tabInactiveTextColor: 'var(--ea-muted)',
    titleColor: 'var(--ea-text)',
    validationMessageColor: '#dc2626',
  },
};

const AUTH_PROFILE_REQUESTS = new WeakMap<SdkworkAuthController, {
  key: string;
  promise: ReturnType<SdkworkAuthController['service']['getCurrentUser']>;
}>();

interface AuthRuntimeHydrator {
  runtime: { hydrateTokenManager(): Promise<unknown> };
}

export function EnterpriseAdminAuthRoot({
  authRuntime,
  children,
  controller,
  locale,
}: {
  readonly authRuntime: AuthRuntimeHydrator | null;
  readonly children: (account: EnterpriseAdminAccount) => ReactNode;
  readonly controller: SdkworkAuthController;
  readonly locale: ConsoleLocale;
}) {
  const [attempt, setAttempt] = useState(0);
  const [status, setStatus] = useState<'connecting' | 'ready' | 'unavailable'>('connecting');
  const messages = locale === 'zh-CN' ? authZhCn : authEnUs;

  useEffect(() => {
    let active = true;
    setStatus('connecting');
    if (authRuntime === null) {
      setStatus('unavailable');
      return () => { active = false; };
    }
    void authRuntime.runtime.hydrateTokenManager().then(
      () => { if (active) setStatus('ready'); },
      () => { if (active) setStatus('unavailable'); },
    );
    return () => { active = false; };
  }, [attempt, authRuntime]);

  if (status !== 'ready') {
    return (
      <AuthStatus
        message={status === 'connecting' ? messages.connecting : messages.unavailable}
        {...(status === 'connecting'
          ? {}
          : { actionLabel: messages.retry, hint: messages.unavailableHint, onRetry: () => setAttempt((value) => value + 1) })}
      />
    );
  }

  const commonProps = {
    appearance: AUTH_APPEARANCE,
    basePath: '/auth',
    controller,
    homePath: '/overview',
  };

  return (
    <SdkworkI18nProvider catalogs={[SDKWORK_AUTH_I18N_CATALOG]} locale={locale}>
      <Routes>
        <Route path="/auth/oauth/callback/*" element={
          <>
            <AuthThemeToggle className="ea-auth-callback-theme-toggle" locale={locale} />
            <SdkworkAuthOAuthCallbackPage {...commonProps} />
          </>
        } />
        <Route path="/auth/*" element={
          <SdkworkAuthGate
            authBasePath="/auth"
            controller={controller}
            fallback={<AuthStatus message={messages.connecting} />}
            homePath="/overview"
            protectedPrefixes={[]}
            renderAuthRoutes={<SdkworkAuthPage {...commonProps} />}
          >
            {null}
          </SdkworkAuthGate>
        } />
        <Route path="*" element={
          <SdkworkAuthGate
            authBasePath="/auth"
            controller={controller}
            fallback={<AuthStatus message={messages.connecting} />}
            homePath="/overview"
            protectedPrefixes={['/']}
          >
            <AuthenticatedConsole controller={controller}>{(account) => children(account)}</AuthenticatedConsole>
          </SdkworkAuthGate>
        } />
      </Routes>
    </SdkworkI18nProvider>
  );
}

export function AuthStatus({
  actionLabel,
  hint,
  message,
  onRetry,
}: {
  readonly actionLabel?: string;
  readonly hint?: string;
  readonly message: string;
  readonly onRetry?: () => void;
}) {
  return (
    <main className="ea-auth-status" role={onRetry ? 'alert' : 'status'}>
      <strong>{message}</strong>
      {hint ? <p>{hint}</p> : null}
      {actionLabel && onRetry ? <button type="button" onClick={onRetry}>{actionLabel}</button> : null}
    </main>
  );
}

function AuthenticatedConsole({
  children,
  controller,
}: {
  readonly children: (account: EnterpriseAdminAccount) => ReactNode;
  readonly controller: SdkworkAuthController;
}) {
  const state = useSdkworkAuthControllerState(controller);
  const { locale } = useConsoleLocale();
  const messages = locale === 'zh-CN' ? authZhCn : authEnUs;
  const [attempt, setAttempt] = useState(0);
  const [profileStatus, setProfileStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const sessionId = state.session?.sessionId;
  const expiresAt = state.session?.expiresAt;

  useEffect(() => {
    if (!state.isAuthenticated) {
      setProfileStatus('loading');
      return;
    }
    let active = true;
    setProfileStatus('loading');
    const requestKey = `${attempt}:${sessionId ?? ''}:${expiresAt ?? ''}`;
    const cachedRequest = AUTH_PROFILE_REQUESTS.get(controller);
    const request = cachedRequest?.key === requestKey
      ? cachedRequest.promise
      : controller.service.getCurrentUser();
    if (cachedRequest?.key !== requestKey) {
      AUTH_PROFILE_REQUESTS.set(controller, { key: requestKey, promise: request });
    }
    void request.then(
      (user) => {
        if (!active) return;
        if (user === null) {
          setProfileStatus('error');
          return;
        }
        controller.syncUserProfile(user);
        setProfileStatus('ready');
      },
      () => { if (active) setProfileStatus('error'); },
    );
    return () => { active = false; };
  }, [attempt, controller, expiresAt, sessionId, state.isAuthenticated]);

  const retry = useCallback(() => setAttempt((value) => value + 1), []);
  const avatarUrl = state.user ? resolveAvatarUrl(state.user.avatar) : undefined;
  const account: EnterpriseAdminAccount = {
    error: profileStatus === 'error',
    isSigningOut: state.isBusy,
    retry,
    signOut: () => controller.signOut(),
    status: profileStatus,
    user: state.user === null ? null : {
      ...(avatarUrl === undefined ? {} : { avatarUrl }),
      displayName: state.user.displayName,
      email: state.user.email,
      initials: state.user.initials,
      ...(state.user.username ? { username: state.user.username } : {}),
    },
  };
  if (profileStatus === 'loading') {
    return <AuthStatus message={messages.connecting} />;
  }
  if (profileStatus === 'error') {
    return (
      <AuthStatus
        actionLabel={messages.retryProfile}
        hint={messages.profileFailedHint}
        message={messages.profileFailed}
        onRetry={retry}
      />
    );
  }
  return <>{children(account)}</>;
}

function resolveAvatarUrl(avatar: SdkworkAuthUser['avatar']): string | undefined {
  const candidate = avatar?.publicUrl ?? avatar?.url ?? avatar?.uri;
  if (!candidate) return undefined;
  try {
    const url = new URL(candidate, window.location.origin);
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.toString() : undefined;
  } catch {
    return undefined;
  }
}

function AuthHeader({ badge, className, description, title }: SdkworkAuthHeaderSlotProps) {
  const { locale } = useConsoleLocale();
  const messages = locale === 'zh-CN' ? authZhCn : authEnUs;
  return (
    <header className={mergeSdkworkAuthClassNames('ea-auth-header', className)}>
      <div className="ea-auth-brand-row">
        <div className="ea-auth-brand">
          <span className="ea-auth-brand-mark" aria-hidden="true"><ServerCog size={18} /></span>
          <strong>{messages.title}</strong>
        </div>
        <AuthThemeToggle locale={locale} />
      </div>
      {badge}
      {title}
      {description}
    </header>
  );
}

function AuthThemeToggle({ className, locale }: { readonly className?: string; readonly locale: ConsoleLocale }) {
  const theme = useConsoleThemeContext();
  const messages = locale === 'zh-CN' ? authZhCn : authEnUs;
  const label = theme.resolvedMode === 'light' ? messages.switchToDark : messages.switchToLight;
  return (
    <button
      aria-label={label}
      className={mergeSdkworkAuthClassNames('ea-auth-theme-toggle', className)}
      onClick={theme.toggleTheme}
      title={label}
      type="button"
    >
      {theme.resolvedMode === 'light' ? <Moon aria-hidden="true" size={17} /> : <Sun aria-hidden="true" size={17} />}
    </button>
  );
}

