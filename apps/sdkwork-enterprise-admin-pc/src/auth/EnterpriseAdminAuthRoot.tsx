import { Fragment, lazy, Suspense, useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { Route, Routes } from 'react-router-dom';
import {
  SdkworkAuthGate,
  useSdkworkAuthControllerState,
  type SdkworkAuthController,
  type SdkworkAuthControllerState,
  type SdkworkAuthUser,
} from '@sdkwork/auth-pc-react';
import { resolveSessionLoginScope, resolveSessionOrganizationId } from '@sdkwork/auth-runtime-pc-react';
import {
  normalizeConsoleMenuVisibilityPolicy,
  setProjectedSessionTenantId,
} from '@sdkwork/enterprise-admin-pc-core';
import type { OrganizationReader } from '../composition/authOrganization';
import {
  useConsoleDocumentTitle,
  useConsoleLocale,
  type ConsoleLocale,
} from '@sdkwork/enterprise-admin-pc-shell/providers';
import type { EnterpriseAdminAccount } from '@sdkwork/enterprise-admin-pc-shell';
import { AuthStatus } from '../components/AuthStatus';
import { authEnUs } from '../i18n/en-US/enterprise/app/auth';
import { authZhCn } from '../i18n/zh-CN/enterprise/app/auth';

// The sign-in / callback page graph (forms, OAuth grid, QR panel, Appbase auth
// UI) is fetched only when an unauthenticated `/auth/*` route actually renders.
const EnterpriseAdminAuthPage = lazy(() => import('./EnterpriseAdminAuthPage').then((module) => ({ default: module.EnterpriseAdminAuthPage })));
const EnterpriseAdminOAuthCallbackRoute = lazy(() => import('./EnterpriseAdminAuthPage').then((module) => ({ default: module.EnterpriseAdminOAuthCallbackRoute })));

const AUTH_PROFILE_REQUESTS = new WeakMap<SdkworkAuthController, {
  key: string;
  promise: Promise<[SdkworkAuthUser | null, unknown]>;
}>();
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
  // Route-aware auth gates may re-render on navigation; the session guard must
  // perform one authoritative bootstrap per controller and share concurrent
  // calls instead of issuing a current-session request per route render.
  const gateController = useMemo(
    () => createSingleFlightBootstrappedAuthController(controller),
    [controller],
  );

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

  return (
    <Routes>
      <Route path="/auth/oauth/callback/*" element={
        <Suspense fallback={<AuthStatus message={messages.connecting} />}>
          <EnterpriseAdminOAuthCallbackRoute controller={gateController} />
        </Suspense>
      } />
      <Route path="/auth/*" element={
        <SdkworkAuthGate
          authBasePath="/auth"
          controller={gateController}
          fallback={<AuthStatus message={messages.connecting} />}
          homePath="/overview"
          protectedPrefixes={[]}
          renderAuthRoutes={
            <Suspense fallback={<AuthStatus message={messages.connecting} />}>
              <EnterpriseAdminAuthPage controller={gateController} />
            </Suspense>
          }
        >
          {null}
        </SdkworkAuthGate>
      } />
      <Route path="*" element={
        <SdkworkAuthGate
          authBasePath="/auth"
          controller={gateController}
          fallback={<AuthStatus message={messages.connecting} />}
          homePath="/overview"
          protectedPrefixes={['/']}
        >
          <AuthenticatedConsole controller={controller} getOrganization={getOrganization}>{(account) => children(account)}</AuthenticatedConsole>
        </SdkworkAuthGate>
      } />
    </Routes>
  );
}

function createSingleFlightBootstrappedAuthController(
  controller: SdkworkAuthController,
): SdkworkAuthController {
  let pending: Promise<SdkworkAuthControllerState> | null = null;
  return {
    ...controller,
    bootstrap(): Promise<SdkworkAuthControllerState> {
      if (pending !== null) {
        return pending;
      }
      const current = controller.getState();
      if (current.isBootstrapped) {
        return Promise.resolve(current);
      }
      const request = controller.bootstrap();
      pending = request;
      const clear = (): void => {
        if (pending === request) {
          pending = null;
        }
      };
      void request.then(clear, clear);
      return request;
    },
  };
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
  const [profileStatus, setProfileStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [organizationName, setOrganizationName] = useState<string>();
  useConsoleDocumentTitle(profileStatus === 'ready' ? organizationName : undefined);
  const sessionId = state.session?.sessionId;
  const expiresAt = state.session?.expiresAt;
  const sessionContext = state.session?.context;
  const loginScope = sessionContext === undefined ? undefined : resolveSessionLoginScope(sessionContext);
  const organizationId = loginScope === 'ORGANIZATION' && sessionContext !== undefined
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
    let active = true;
    setProfileStatus('loading');
    setOrganizationName(undefined);
    const requestKey = `${attempt}:${sessionId ?? ''}:${expiresAt ?? ''}:${loginScope ?? ''}:${organizationId ?? ''}`;
    const cachedRequest = AUTH_PROFILE_REQUESTS.get(controller);
    const request = cachedRequest?.key === requestKey
      ? cachedRequest.promise
      : Promise.all([
          controller.service.getCurrentUser(),
          // The organization name is presentation data: the session already
          // verified the organization scope server-side. A missing name must
          // degrade to the organization id instead of blocking the console.
          // A TENANT session has no organization and never fabricates one.
          organizationId === null
            ? Promise.resolve(undefined)
            : getOrganization(organizationId).catch(() => undefined),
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
  }, [attempt, controller, expiresAt, getOrganization, loginScope, organizationId, sessionId, state.isAuthenticated]);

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
      revision: `${sessionId ?? ''}:${expiresAt ?? ''}:${loginScope ?? ''}:${organizationId ?? ''}:${permissionScopes.join(',')}:${sessionMenuVisibility === undefined ? '' : JSON.stringify(sessionMenuVisibility)}`,
      permissionScopes,
      ...(sessionMenuVisibility === undefined ? {} : { menuVisibility: sessionMenuVisibility }),
    },
    error: profileStatus === 'error',
    isSigningOut: state.isBusy,
    ...(loginScope === undefined ? {} : { loginScope }),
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
    <Fragment key={`${sessionId ?? ''}:${loginScope ?? ''}:${organizationId ?? ''}`}>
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
