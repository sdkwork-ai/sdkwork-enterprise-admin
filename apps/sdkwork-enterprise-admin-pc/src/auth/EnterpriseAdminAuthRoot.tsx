import { Fragment, useCallback, useEffect, useState, type CSSProperties, type ReactNode } from 'react';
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
import { resolveSessionLoginScope, resolveSessionOrganizationId } from '@sdkwork/auth-runtime-pc-react';
import {
  normalizeConsoleMenuVisibilityPolicy,
  setProjectedSessionTenantId,
} from '@sdkwork/enterprise-admin-pc-core';
import { ENTERPRISE_ADMIN_REQUIRED_LOGIN_SCOPE } from '../composition/authSession';
import type { OrganizationReader } from '../composition/authOrganization';
import {
  useConsoleLocale,
  useConsoleThemeContext,
  type ConsoleLocale,
} from '@sdkwork/enterprise-admin-pc-shell/providers';
import type { EnterpriseAdminAccount } from '@sdkwork/enterprise-admin-pc-shell';
import { authEnUs } from '../i18n/en-US/enterprise/app/auth';
import { authZhCn } from '../i18n/zh-CN/enterprise/app/auth';
import { brandLogoUrl } from 'virtual:oem-branding';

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
    validationMessageColor: 'var(--ea-error)',
  },
};

const AUTH_PROFILE_REQUESTS = new WeakMap<SdkworkAuthController, {
  key: string;
  promise: Promise<[SdkworkAuthUser | null, unknown]>;
}>();
const ORGANIZATION_SESSION_SIGN_OUTS = new WeakSet<SdkworkAuthController>();

interface AuthRuntimeHydrator {
  runtime: { hydrateTokenManager(): Promise<unknown> };
}

export function EnterpriseAdminAuthRoot({
  authRuntime,
  children,
  controller,
  getOrganization,
  locale,
}: {
  readonly authRuntime: AuthRuntimeHydrator | null;
  readonly children: (account: EnterpriseAdminAccount) => ReactNode;
  readonly controller: SdkworkAuthController;
  readonly getOrganization: OrganizationReader;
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
    // The console is enterprise-only, matching the backend per-application
    // login policy it is deployed with: advertise the resolved switches so
    // the auth surface and the server enforce the same mode.
    runtimeConfig: {
      requiredLoginScope: ENTERPRISE_ADMIN_REQUIRED_LOGIN_SCOPE,
      accountScopePolicy: {
        personalLoginEnabled: false,
        enterpriseLoginEnabled: true,
        personalRegistrationEnabled: false,
        enterpriseRegistrationEnabled: true,
      },
    },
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
            <AuthenticatedConsole controller={controller} getOrganization={getOrganization}>{(account) => children(account)}</AuthenticatedConsole>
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
  onSecondaryAction,
  secondaryActionLabel,
}: {
  readonly actionLabel?: string;
  readonly hint?: string;
  readonly message: string;
  readonly onRetry?: () => void;
  readonly onSecondaryAction?: () => void;
  readonly secondaryActionLabel?: string;
}) {
  const hasActions = Boolean((actionLabel && onRetry) || (secondaryActionLabel && onSecondaryAction));
  return (
    <main className="ea-auth-status" role={hasActions ? 'alert' : 'status'}>
      <strong>{message}</strong>
      {hint ? <p>{hint}</p> : null}
      {hasActions ? (
        <div className="ea-auth-status-actions">
          {actionLabel && onRetry ? <button type="button" onClick={onRetry}>{actionLabel}</button> : null}
          {secondaryActionLabel && onSecondaryAction ? (
            <button className="ea-auth-status-secondary" type="button" onClick={onSecondaryAction}>
              {secondaryActionLabel}
            </button>
          ) : null}
        </div>
      ) : null}
    </main>
  );
}

function AuthenticatedConsole({
  children,
  controller,
  getOrganization,
}: {
  readonly children: (account: EnterpriseAdminAccount) => ReactNode;
  readonly controller: SdkworkAuthController;
  readonly getOrganization: OrganizationReader;
}) {
  const state = useSdkworkAuthControllerState(controller);
  const { locale } = useConsoleLocale();
  const messages = locale === 'zh-CN' ? authZhCn : authEnUs;
  const [attempt, setAttempt] = useState(0);
  const [profileStatus, setProfileStatus] = useState<'loading' | 'ready' | 'error' | 'organization-required'>('loading');
  const [organizationName, setOrganizationName] = useState<string>();
  const sessionId = state.session?.sessionId;
  const expiresAt = state.session?.expiresAt;
  const sessionContext = state.session?.context;
  const organizationId = sessionContext !== undefined
    && resolveSessionLoginScope(sessionContext) === 'ORGANIZATION'
    ? resolveSessionOrganizationId(sessionContext)
    : null;
  const tenantId = typeof sessionContext?.tenantId === 'string'
    && sessionContext.tenantId.trim().length > 0
    ? sessionContext.tenantId.trim()
    : undefined;
  useEffect(() => {
    setProjectedSessionTenantId(tenantId ?? null);
    return () => setProjectedSessionTenantId(null);
  }, [tenantId]);

  useEffect(() => {
    if (!state.isAuthenticated) {
      setProfileStatus('loading');
      return;
    }
    if (organizationId === null) {
      setProfileStatus('organization-required');
      if (ORGANIZATION_SESSION_SIGN_OUTS.has(controller)) return;
      ORGANIZATION_SESSION_SIGN_OUTS.add(controller);
      void controller.signOut().catch(() => undefined);
      return;
    }
    ORGANIZATION_SESSION_SIGN_OUTS.delete(controller);
    let active = true;
    setProfileStatus('loading');
    setOrganizationName(undefined);
    const requestKey = `${attempt}:${sessionId ?? ''}:${expiresAt ?? ''}:${organizationId}`;
    const cachedRequest = AUTH_PROFILE_REQUESTS.get(controller);
    const request = cachedRequest?.key === requestKey
      ? cachedRequest.promise
      : Promise.all([
          controller.service.getCurrentUser(),
          // The organization name is presentation data: the session already
          // verified the organization scope server-side. A missing name must
          // degrade to the organization id instead of blocking the console.
          getOrganization(organizationId).catch(() => undefined),
        ]);
    if (cachedRequest?.key !== requestKey) {
      AUTH_PROFILE_REQUESTS.set(controller, { key: requestKey, promise: request });
    }
    void request.then(
      ([user, organization]) => {
        if (!active) return;
        if (user === null) {
          setProfileStatus('error');
          return;
        }
        controller.syncUserProfile(user);
        setOrganizationName(readOptionalTextField(organization, 'name') ?? readOptionalTextField(organization, 'displayName'));
        setProfileStatus('ready');
      },
      () => { if (active) setProfileStatus('error'); },
    );
    return () => { active = false; };
  }, [attempt, controller, expiresAt, getOrganization, organizationId, sessionId, state.isAuthenticated]);

  const retry = useCallback(() => setAttempt((value) => value + 1), []);
  const returnToSignIn = useCallback(() => {
    void controller.signOut().catch(() => undefined);
  }, [controller]);
  const avatarUrl = state.user ? resolveAvatarUrl(state.user.avatar) : undefined;
  const permissionScopes = [...new Set(sessionContext?.permissionScope ?? [])].sort();
  const sessionMenuVisibility = sessionContext === undefined
    ? undefined
    : normalizeConsoleMenuVisibilityPolicy((sessionContext as Readonly<Record<string, unknown>>).menuVisibility);
  const account: EnterpriseAdminAccount = {
    authorization: {
      revision: `${sessionId ?? ''}:${expiresAt ?? ''}:${organizationId ?? ''}:${permissionScopes.join(',')}:${sessionMenuVisibility === undefined ? '' : JSON.stringify(sessionMenuVisibility)}`,
      permissionScopes,
      ...(sessionMenuVisibility === undefined ? {} : { menuVisibility: sessionMenuVisibility }),
    },
    error: profileStatus === 'error',
    isSigningOut: state.isBusy,
    ...(tenantId === undefined ? {} : { tenantId }),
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
    organization: organizationId === null ? null : {
      id: organizationId,
      ...(organizationName === undefined ? {} : { name: organizationName }),
    },
  };
  if (profileStatus === 'organization-required') {
    return (
      <AuthStatus
        actionLabel={messages.returnToSignIn}
        message={messages.organizationLoginRequired}
        onRetry={returnToSignIn}
      />
    );
  }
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
        onSecondaryAction={returnToSignIn}
        secondaryActionLabel={messages.signOut}
      />
    );
  }
  return (
    <Fragment key={`${sessionId ?? ''}:${organizationId ?? ''}`}>
      {children(account)}
    </Fragment>
  );
}

function readOptionalTextField(value: unknown, key: string): string | undefined {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return undefined;
  const candidate: unknown = Reflect.get(value, key);
  if (typeof candidate !== 'string') return undefined;
  const normalized = candidate.trim();
  return normalized.length === 0 ? undefined : normalized;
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

function AuthHeader({ badge, className, description, style, title }: SdkworkAuthHeaderSlotProps) {
  const { locale } = useConsoleLocale();
  const messages = locale === 'zh-CN' ? authZhCn : authEnUs;
  // Federated auth packages resolve a separate csstype version.
  return (
    <header className={mergeSdkworkAuthClassNames('ea-auth-header', className)} style={style as CSSProperties}>
      <div className="ea-auth-brand-row">
        <div className="ea-auth-brand">
          {brandLogoUrl
            ? <img className="ea-auth-brand-mark ea-auth-brand-logo" src={brandLogoUrl} alt="" aria-hidden="true" />
            : <span className="ea-auth-brand-mark" aria-hidden="true"><ServerCog size={18} /></span>}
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
