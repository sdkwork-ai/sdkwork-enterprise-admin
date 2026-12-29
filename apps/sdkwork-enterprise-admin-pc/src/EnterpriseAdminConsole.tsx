import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  DEFAULT_CONSOLE_BRAND,
  EnterpriseAdminApp,
  type ConsolePageRenderContext,
  type EnterpriseAdminAccount,
} from '@sdkwork/enterprise-admin-pc-shell';
import { ConsoleLocaleProvider, useConsoleLocale } from '@sdkwork/enterprise-admin-pc-shell/providers';
import { useConsoleMenuVisibilityPolicy, useWorkspacePreferences } from '@sdkwork/enterprise-admin-pc-console-personalization';
import { isConsolePageAuthorized, mergeConsoleMenuVisibilityPolicies } from '@sdkwork/enterprise-admin-pc-core';
import {
  createConsoleServiceRegistry,
  type ConsoleServiceRegistry,
} from './composition/consoleServiceRegistry';
import { localizeEnterpriseAdminRuntimeStatus } from './composition/runtimeStatus';
import { readAppBrandIdentity } from './appbase/runtime';
import type { EnterpriseAdminAuthComposition } from './composition/enterpriseAdminAuth';
import { AuthStatus } from './components/AuthStatus';
import { authEnUs } from './i18n/en-US/enterprise/app/auth';
import { authZhCn } from './i18n/zh-CN/enterprise/app/auth';
import { brandLogoUrl } from 'virtual:oem-branding';

/**
 * Pages whose owning operations are contractually bound to one non-zero
 * organization. A TENANT (personal) session cannot satisfy them, so the
 * console renders an honest organization-login-required state instead of
 * querying with a sentinel target or presenting an empty success.
 */
const ORGANIZATION_REQUIRED_PAGES = [
  'overview',
  'accounts',
  'seats',
  'subscription',
  'app-center',
  'account-visibility',
  'client-customization',
  'client-landing',
  'client-assistant',
  'client-sharing',
  'client-packaging',
  'client-features',
  'security',
  'client-security',
  'company-info',
  'proxy',
  'network',
  'metering',
  'session-management',
] as const;

// Every admin route is its own dynamic import boundary. Only the active route's
// page module, feature service module, and generated SDK chunks are fetched.
const AdminWorkspacePage = lazy(() => import('@sdkwork/enterprise-admin-pc-console-personalization/page').then((module) => ({ default: module.AdminWorkspacePage })));
const CommercePage = lazy(() => import('@sdkwork/enterprise-admin-pc-admin-commerce').then((module) => ({ default: module.CommercePage })));
const AgentsPage = lazy(() => import('@sdkwork/enterprise-admin-pc-admin-agents/agents').then((module) => ({ default: module.AgentsPage })));
const PlaybooksPage = lazy(() => import('@sdkwork/enterprise-admin-pc-admin-agents/playbooks').then((module) => ({ default: module.PlaybooksPage })));
const KnowledgeBasesPage = lazy(() => import('@sdkwork/enterprise-admin-pc-admin-knowledge/knowledge-bases').then((module) => ({ default: module.KnowledgeBasesPage })));
const MemoriesPage = lazy(() => import('@sdkwork/enterprise-admin-pc-admin-knowledge/memories').then((module) => ({ default: module.MemoriesPage })));
const MemoryDetailPage = lazy(() => import('@sdkwork/enterprise-admin-pc-admin-knowledge/memory-detail').then((module) => ({ default: module.MemoryDetailPage })));
const AgentEditorPage = lazy(() => import('@sdkwork/enterprise-admin-pc-admin-agents/editor').then((module) => ({ default: module.AgentEditorPage })));
const ConversationLogsPage = lazy(() => import('@sdkwork/enterprise-admin-pc-admin-agents/conversation-logs').then((module) => ({ default: module.ConversationLogsPage })));
const SessionManagementPage = lazy(() => import('@sdkwork/enterprise-admin-pc-admin-agents/session-management').then((module) => ({ default: module.SessionManagementPage })));
const AdminClientDownloadsPage = lazy(() => import('@sdkwork/enterprise-admin-pc-admin-appstore/page').then((module) => ({ default: module.AdminClientDownloadsPage })));
const AdminApplicationsPage = lazy(() => import('@sdkwork/enterprise-admin-pc-admin-appstore/applications').then((module) => ({ default: module.AdminApplicationsPage })));
const AdminAppCenterPage = lazy(() => import('@sdkwork/enterprise-admin-pc-admin-app-center/page').then((module) => ({ default: module.AdminAppCenterPage })));
const AdminPaymentConfigPage = lazy(() => import('@sdkwork/enterprise-admin-pc-admin-payment-config/page').then((module) => ({ default: module.AdminPaymentConfigPage })));
const AdminOAuthAccountsPage = lazy(() => import('@sdkwork/enterprise-admin-pc-admin-oauth-accounts/page').then((module) => ({ default: module.AdminOAuthAccountsPage })));
const AdminConnectorsPage = lazy(() => import('@sdkwork/enterprise-admin-pc-admin-connectors/page').then((module) => ({ default: module.AdminConnectorsPage })));
const AdminExpertsPage = lazy(() => import('@sdkwork/enterprise-admin-pc-admin-experts/page').then((module) => ({ default: module.AdminExpertsPage })));
const ExpertEditorPage = lazy(() => import('@sdkwork/enterprise-admin-pc-admin-experts/editor').then((module) => ({ default: module.ExpertEditorPage })));
const OpenPlatformPage = lazy(() => import('@sdkwork/enterprise-admin-pc-admin-iam/open-platform').then((module) => ({ default: module.OpenPlatformPage })));
const OrdersPage = lazy(() => import('@sdkwork/enterprise-admin-pc-admin-iam/orders').then((module) => ({ default: module.OrdersPage })));
const TeamSubscriptionPage = lazy(() => import('@sdkwork/enterprise-admin-pc-admin-subscription/subscription').then((module) => ({ default: module.TeamSubscriptionPage })));
const TeamSeatsPage = lazy(() => import('@sdkwork/enterprise-admin-pc-admin-subscription/seats').then((module) => ({ default: module.TeamSeatsPage })));
const SeatConsumptionPanel = lazy(() => import('@sdkwork/enterprise-admin-pc-admin-cloudrouter').then((module) => ({ default: module.SeatConsumptionPanel })));
const AuditLogsPage = lazy(() => import('@sdkwork/enterprise-admin-pc-admin-iam/audit-logs').then((module) => ({ default: module.AuditLogsPage })));
const RolesPage = lazy(() => import('@sdkwork/enterprise-admin-pc-admin-iam/roles').then((module) => ({ default: module.RolesPage })));
const AdminModelsPage = lazy(() => import('@sdkwork/enterprise-admin-pc-admin-models/page').then((module) => ({ default: module.AdminModelsPage })));
const AdminObservabilityPage = lazy(() => import('@sdkwork/enterprise-admin-pc-admin-observability/page').then((module) => ({ default: module.AdminObservabilityPage })));
const AdminOverviewPage = lazy(() => import('@sdkwork/enterprise-admin-pc-admin-overview/page').then((module) => ({ default: module.AdminOverviewPage })));
const AdminInstructionsPage = lazy(() => import('@sdkwork/enterprise-admin-pc-admin-prompts/page').then((module) => ({ default: module.AdminInstructionsPage })));
const AdminSkillsPage = lazy(() => import('@sdkwork/enterprise-admin-pc-admin-skills/page').then((module) => ({ default: module.AdminSkillsPage })));
const AdminPluginsPage = lazy(() => import('@sdkwork/enterprise-admin-pc-admin-plugins/page').then((module) => ({ default: module.AdminPluginsPage })));
const AdminAnalyticsPage = lazy(() => import('@sdkwork/enterprise-admin-pc-admin-usage/analytics').then((module) => ({ default: module.AdminAnalyticsPage })));
const AdminAnalyticsDetailsPage = lazy(() => import('@sdkwork/enterprise-admin-pc-admin-usage/analytics-details').then((module) => ({ default: module.AdminAnalyticsDetailsPage })));
const AdminApplicationUsagePage = lazy(() => import('@sdkwork/enterprise-admin-pc-admin-usage/application').then((module) => ({ default: module.AdminApplicationUsagePage })));
const AdminOrganizationUsagePage = lazy(() => import('@sdkwork/enterprise-admin-pc-admin-usage/organization').then((module) => ({ default: module.AdminOrganizationUsagePage })));
const AdminUsagePage = lazy(() => import('@sdkwork/enterprise-admin-pc-admin-usage/page').then((module) => ({ default: module.AdminUsagePage })));
const AdminUsageDetailsPage = lazy(() => import('@sdkwork/enterprise-admin-pc-admin-usage/usage-details').then((module) => ({ default: module.AdminUsageDetailsPage })));

type RouteBoundaryState<T> =
  | { readonly status: 'loading' }
  | { readonly status: 'ready'; readonly value: T }
  | { readonly status: 'error' };

/**
 * Route-scoped service boundary. It waits only for the active route's feature
 * services and generated SDK client chunks, showing a localized loading state
 * and a retryable error state instead of blocking the console shell on every
 * admin module at once.
 */
function ConsoleRouteBoundary<T>({
  children,
  load,
  loadKey,
}: {
  readonly children: (value: T) => ReactNode;
  readonly load: () => Promise<T>;
  readonly loadKey: string;
}) {
  const { locale } = useConsoleLocale();
  const messages = locale === 'zh-CN' ? authZhCn : authEnUs;
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState<RouteBoundaryState<T>>({ status: 'loading' });
  const loadRef = useRef(load);
  loadRef.current = load;

  useEffect(() => {
    let active = true;
    setState({ status: 'loading' });
    void loadRef.current().then(
      (value) => {
        if (active) setState({ status: 'ready', value });
      },
      () => {
        if (active) setState({ status: 'error' });
      },
    );
    return () => {
      active = false;
    };
  }, [attempt, loadKey]);

  if (state.status === 'loading') {
    return (
      <section className="ea-loading" role="status" aria-live="polite">
        <span className="ea-spinner" aria-hidden="true" />
        <div>
          <strong>{messages.loading}</strong>
        </div>
      </section>
    );
  }
  if (state.status === 'error') {
    return (
      <AuthStatus
        actionLabel={messages.retryLoad}
        hint={messages.pageUnavailableHint}
        message={messages.pageUnavailable}
        onRetry={() => setAttempt((value) => value + 1)}
      />
    );
  }
  return <>{children(state.value)}</>;
}

function EnterpriseAdminConsoleContent({
  account,
  auth,
}: {
  readonly account: EnterpriseAdminAccount;
  readonly auth: EnterpriseAdminAuthComposition;
}) {
  const { locale } = useConsoleLocale();
  const authRuntime = auth.authRuntime;
  const organizationId = account.organization?.id ?? null;
  const loginScope: 'TENANT' | 'ORGANIZATION' = organizationId === null ? 'TENANT' : 'ORGANIZATION';
  const organizationName = account.organization?.name ?? null;
  const tenantId = account.tenantId ?? null;
  const authorizationRefresh = useRef<Promise<unknown> | null>(null);
  const authorizationRefreshQueued = useRef(false);
  const refreshAuthorization = useCallback((): void => {
    const controller = auth.authController;
    if (controller === null) return;
    if (authorizationRefresh.current !== null) {
      authorizationRefreshQueued.current = true;
      return;
    }
    const request = (async () => {
      do {
        authorizationRefreshQueued.current = false;
        try {
          await controller.bootstrap();
        } catch {
          // A later mutation retries canonical session re-reading.
        }
      } while (authorizationRefreshQueued.current);
    })().finally(() => {
      authorizationRefresh.current = null;
    });
    authorizationRefresh.current = request;
  }, [auth.authController]);

  // The authorization projection is rebuilt on every render (the scope array is
  // fresh), so key the registry on a stable signature instead of the array
  // identity. A role grant/revoke changes the signature and rebuilds the
  // lazy service registry so cached services can never stay stale until a full
  // page reload.
  const permissionScopesRef = useRef(account.authorization.permissionScopes);
  permissionScopesRef.current = account.authorization.permissionScopes;
  const authorizationSignature = `${account.authorization.revision}\u0000${[...account.authorization.permissionScopes].sort().join('\u0000')}`;
  const registry = useMemo<ConsoleServiceRegistry | null>(
    () => authRuntime === null
      ? null
      : createConsoleServiceRegistry({
          authRuntime,
          organizationId: organizationId ?? '0',
          tenantId,
          organizationName: organizationName ?? undefined,
          permissionScopes: permissionScopesRef.current,
        }),
    // `authorizationSignature` captures the permission scopes included in the registry.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [authRuntime, authorizationSignature, organizationId, organizationName, tenantId],
  );

  const preferences = useWorkspacePreferences(registry?.personalizationService ?? null, account.authorization.revision, isConsolePageAuthorized(account.authorization, 'workspace'));
  const menuVisibility = useConsoleMenuVisibilityPolicy(registry?.menuVisibilityService ?? null, account.authorization.revision, isConsolePageAuthorized(account.authorization, 'workspace'));
  // Role policy (IAM session, organizational intent) merges under the
  // caller's personal presentation preference; role-hidden targets stay hard.
  const effectiveMenuVisibilityPolicy = mergeConsoleMenuVisibilityPolicies(account.authorization.menuVisibility, menuVisibility.policy);

  const authMessages = locale === 'zh-CN' ? authZhCn : authEnUs;
  if (registry === null) {
    return <AuthStatus hint={authMessages.unavailableHint} message={authMessages.unavailable} />;
  }

  const brandIdentity = readAppBrandIdentity();
  const brand = brandIdentity === undefined && brandLogoUrl === undefined
    ? undefined
    : {
        brandName: brandIdentity?.brandName ?? DEFAULT_CONSOLE_BRAND.brandName,
        ...(brandIdentity?.brandNames === undefined ? {} : { brandNames: brandIdentity.brandNames }),
        ...(brandLogoUrl === undefined ? {} : { logoUrl: brandLogoUrl }),
      };
  const scopeKey = `${authRuntime === null ? 'no-auth' : 'auth'}:${authorizationSignature}:${organizationId ?? ''}:${tenantId ?? ''}`;
  const availability = registry.availability;

  const withBoundary = <T,>(
    context: ConsolePageRenderContext,
    key: string,
    load: () => Promise<T>,
    render: (value: T, context: ConsolePageRenderContext) => ReactNode,
  ): ReactNode => (
    <ConsoleRouteBoundary key={`${scopeKey}:${key}`} loadKey={`${scopeKey}:${key}`} load={load}>
      {(value) => render(value, context)}
    </ConsoleRouteBoundary>
  );

  return (
    <EnterpriseAdminApp
      runtime={localizeEnterpriseAdminRuntimeStatus(auth.runtime, locale)}
      uploadPort={null}
      account={account}
      preferences={preferences}
      {...(brand === undefined ? {} : { brand })}
      consolePort={registry.consolePort}
      organizationPort={registry.organizationPort}
      menuVisibilityPolicy={effectiveMenuVisibilityPolicy}
      menuVisibilityController={menuVisibility}
      {...(loginScope === 'TENANT' ? { organizationRequiredPages: ORGANIZATION_REQUIRED_PAGES } : {})}
      pageRenderers={{
        workspace: ({ locale: pageLocale, availablePages, navigationPages, menuVisibility: menuVisibilityController, onNavigate, preferences: workspacePreferences }) => (
          <AdminWorkspacePage
            controller={workspacePreferences}
            authorization={account.authorization}
            availablePages={availablePages}
            navigationPages={navigationPages}
            {...(menuVisibilityController === undefined ? {} : { menuVisibility: menuVisibilityController })}
            locale={pageLocale}
            onNavigate={onNavigate}
          />
        ),
        roles: (context) => withBoundary(context, 'roles', () => registry.iamService(), (iamService, { locale: pageLocale, navigationPages }) => (
          <RolesPage
            service={iamService}
            organizationPort={registry.organizationPort}
            sessionOrganizationId={organizationId}
            sessionLoginScope={loginScope}
            locale={pageLocale}
            permissionScopes={account.authorization.permissionScopes}
            navigationLabels={{
              pages: Object.fromEntries(navigationPages.map((page) => [page.id, page.label])),
              groups: Object.fromEntries(navigationPages.map((page) => [page.groupId, page.groupLabel])),
            }}
            onAuthorizationChange={refreshAuthorization}
          />
        )),
        seats: (context) => withBoundary(
          context,
          'seats',
          () => Promise.all([registry.subscriptionServices(), registry.seatConsumptionService()]),
          ([subscription, seatConsumptionService], { locale: pageLocale, onNavigate }) => (
            <TeamSubscriptionServiceBoundary available={subscription.teamSubscriptionService !== null} locale={pageLocale}>
              <TeamSeatsPage
                service={subscription.teamSubscriptionService!}
                organizationPort={registry.organizationPort}
                capabilities={subscription.teamSeatCapabilities}
                locale={pageLocale}
                onOpenSubscription={() => onNavigate('subscription')}
                seatUsageReader={seatConsumptionService}
                {...(seatConsumptionService === null ? {} : {
                  renderSeatConsumption: (seat, displayName) => (
                    <Suspense fallback={<p className="ea-muted">{authMessages.loading}</p>}>
                      <SeatConsumptionPanel
                        service={seatConsumptionService}
                        target={{
                          membershipSeatAssignmentId: seat.assignmentId,
                          displayName,
                          seatLabel: `#${seat.seatNo}`,
                        }}
                        locale={pageLocale}
                      />
                    </Suspense>
                  ),
                })}
              />
            </TeamSubscriptionServiceBoundary>
          ),
        ),
        subscription: (context) => withBoundary(context, 'subscription', () => registry.subscriptionServices(), (subscription, { locale: pageLocale }) => (
          <TeamSubscriptionServiceBoundary available={subscription.teamSubscriptionPort !== null} locale={pageLocale}>
            <TeamSubscriptionPage
              couponRedemptionService={subscription.teamSubscriptionCommerce?.couponRedemption ?? null}
              port={subscription.teamSubscriptionPort!}
              seatCapabilities={subscription.teamSeatCapabilities}
              pointsRechargeService={subscription.teamSubscriptionCommerce?.pointsRecharge ?? null}
              readPointsBalance={subscription.readTeamSubscriptionPointsBalance}
              locale={pageLocale}
            />
          </TeamSubscriptionServiceBoundary>
        )),
        playbooks: (context) => withBoundary(context, 'playbooks', () => registry.automationsService(), (automationsService, { locale: pageLocale }) => (
          <PlaybooksPage service={automationsService} locale={pageLocale} />
        )),
        ...(availability.knowledge ? {
          'knowledge-bases': (context) => withBoundary(context, 'knowledge-bases', () => registry.knowledgeService(), (knowledgeService, { locale: pageLocale }) => (
            knowledgeService === null
              ? null
              : (
                <KnowledgeBasesPage
                  service={knowledgeService}
                  memberDirectory={registry.knowledgeMemberDirectory}
                  locale={pageLocale}
                />
              )
          )),
        } : {}),
        ...(availability.memory ? {
          memories: (context) => withBoundary(context, 'memories', () => registry.memoryService(), (memoryService, { locale: pageLocale, route, onOpenMemory, onNavigate }) => (
            memoryService === null
              ? null
              : route.memoryId === undefined || route.memorySpaceId === undefined
                ? <MemoriesPage service={memoryService} locale={pageLocale} onOpenMemory={onOpenMemory} />
                : <MemoryDetailPage
                    service={memoryService}
                    locale={pageLocale}
                    spaceId={route.memorySpaceId}
                    memoryId={route.memoryId}
                    onBack={() => onNavigate('memories')}
                  />
          )),
        } : {}),
        agents: (context) => {
          const editor = context.route.agentId !== undefined;
          return withBoundary(
            context,
            `agents:${editor ? context.route.agentId ?? '' : 'list'}`,
            async () => {
              const [bundle, roleOptionsPort, uploadPort] = await Promise.all([
                registry.agentsBundle(),
                registry.roleOptionsPort(),
                registry.uploadPort(),
              ]);
              return { bundle, roleOptionsPort, uploadPort };
            },
            ({ bundle, roleOptionsPort, uploadPort }, { locale: pageLocale, route, onOpenAgent, onNavigate }) => (
              route.agentId === undefined
                ? <AgentsPage
                    service={bundle.agentsService}
                    locale={pageLocale}
                    roleOptionsPort={roleOptionsPort}
                    {...(uploadPort === null ? {} : { uploadPort })}
                    onOpenEditor={onOpenAgent}
                  />
                : <AgentEditorPage
                    service={bundle.agentsService}
                    agentId={route.agentId}
                    locale={pageLocale}
                    roleOptionsPort={roleOptionsPort}
                    catalogs={registry.agentEditorCatalogs}
                    {...(uploadPort === null ? {} : { uploadPort })}
                    onBack={() => onNavigate('agents')}
                  />
            ),
          );
        },
        ...(availability.overview ? {
          overview: (context) => withBoundary(context, 'overview', () => registry.overviewService(), (overviewService, { locale: pageLocale, onNavigate }) => (
            overviewService === null
              ? null
              : <AdminOverviewPage service={overviewService} locale={pageLocale} onNavigate={onNavigate} />
          )),
        } : {}),
        ...(availability.appstore ? {
          'client-downloads': (context) => withBoundary(context, 'client-downloads', () => registry.appstoreServices(), ({ clientDownloadsService }, { locale: pageLocale }) => (
            clientDownloadsService === null
              ? null
              : <AdminClientDownloadsPage service={clientDownloadsService} locale={pageLocale} />
          )),
          apps: (context) => withBoundary(
            context,
            'apps',
            async () => {
              const [appstore, roleOptionsPort] = await Promise.all([registry.appstoreServices(), registry.roleOptionsPort()]);
              return { ...appstore, roleOptionsPort };
            },
            ({ applicationsService, roleOptionsPort }, { locale: pageLocale }) => (
              applicationsService === null
                ? null
                : (
                  <AdminApplicationsPage
                    service={applicationsService}
                    locale={pageLocale}
                    roleOptionsPort={roleOptionsPort}
                  />
                )
            ),
          ),
        } : {}),
        ...(availability.models ? {
          models: (context) => withBoundary(context, 'models', () => registry.modelsServices(), ({ modelsService, modelGroupsService }, { locale: pageLocale }) => (
            modelsService === null
              ? null
              : (
                <AdminModelsPage
                  service={modelsService}
                  groupsService={modelGroupsService ?? undefined}
                  locale={pageLocale}
                  {...(organizationId === null ? {} : { organizationId })}
                />
              )
          )),
        } : {}),
        ...(availability.skills ? {
          skills: (context) => withBoundary(
            context,
            'skills',
            async () => {
              const [skillsService, roleOptionsPort, drivePickerPort, uploadPort] = await Promise.all([
                registry.skillsService(),
                registry.roleOptionsPort(),
                registry.drivePickerPort(),
                registry.uploadPort(),
              ]);
              return { skillsService, roleOptionsPort, drivePickerPort, uploadPort };
            },
            ({ skillsService, roleOptionsPort, drivePickerPort, uploadPort }, { locale: pageLocale }) => (
              skillsService === null
                ? null
                : (
                  <AdminSkillsPage
                    service={skillsService}
                    locale={pageLocale}
                    roleOptionsPort={roleOptionsPort}
                    {...(drivePickerPort === null ? {} : { drivePickerPort })}
                    {...(uploadPort === null ? {} : { uploadPort })}
                  />
                )
            ),
          ),
        } : {}),
        ...(availability.plugins ? {
          plugins: (context) => withBoundary(
            context,
            'plugins',
            async () => {
              const [pluginsService, roleOptionsPort, drivePickerPort, uploadPort] = await Promise.all([
                registry.pluginsService(),
                registry.roleOptionsPort(),
                registry.drivePickerPort(),
                registry.uploadPort(),
              ]);
              return { pluginsService, roleOptionsPort, drivePickerPort, uploadPort };
            },
            ({ pluginsService, roleOptionsPort, drivePickerPort, uploadPort }, { locale: pageLocale }) => (
              pluginsService === null
                ? null
                : (
                  <AdminPluginsPage
                    service={pluginsService}
                    locale={pageLocale}
                    roleOptionsPort={roleOptionsPort}
                    {...(drivePickerPort === null ? {} : { drivePickerPort })}
                    {...(uploadPort === null ? {} : { uploadPort })}
                  />
                )
            ),
          ),
        } : {}),
        ...(availability.connectors ? {
          connectors: (context) => withBoundary(
            context,
            'connectors',
            async () => {
              const [connectorsService, roleOptionsPort] = await Promise.all([registry.connectorsService(), registry.roleOptionsPort()]);
              return { connectorsService, roleOptionsPort };
            },
            ({ connectorsService, roleOptionsPort }, { locale: pageLocale }) => (
              connectorsService === null
                ? null
                : <AdminConnectorsPage service={connectorsService} locale={pageLocale} roleOptionsPort={roleOptionsPort} />
            ),
          ),
        } : {}),
        ...(availability.agents ? {
          'conversation-logs': (context) => withBoundary(context, 'conversation-logs', () => registry.agentsSessionService(), (agentsSessionService, { locale: pageLocale }) => (
            agentsSessionService === null
              ? null
              : <ConversationLogsPage service={agentsSessionService} locale={pageLocale} />
          )),
          'session-management': (context) => withBoundary(context, 'session-management', () => registry.sessionManagementService(), (sessionManagementService, { locale: pageLocale }) => (
            sessionManagementService === null
              ? null
              : (
                <SessionManagementPage
                  service={sessionManagementService}
                  organizationPort={registry.organizationPort}
                  locale={pageLocale}
                />
              )
          )),
        } : {}),
        ...(availability.prompts ? {
          instructions: (context) => withBoundary(context, 'instructions', () => registry.promptsService(), (promptsService, { locale: pageLocale }) => (
            promptsService === null
              ? null
              : <AdminInstructionsPage service={promptsService} locale={pageLocale} />
          )),
        } : {}),
        ...(availability.observability ? {
          observability: (context) => withBoundary(context, 'observability', () => registry.observabilityService(), (observabilityService, { locale: pageLocale }) => (
            observabilityService === null
              ? null
              : <AdminObservabilityPage service={observabilityService} locale={pageLocale} />
          )),
        } : {}),
        ...(availability.iamCommerce ? {
          orders: (context) => withBoundary(context, 'orders', () => registry.iamCommerceService(), (iamCommerceService, { locale: pageLocale }) => (
            iamCommerceService === null
              ? null
              : <OrdersPage service={iamCommerceService} locale={pageLocale} permissionScopes={account.authorization.permissionScopes} />
          )),
          'open-platform': (context) => withBoundary(context, 'open-platform', () => registry.iamCommerceService(), (iamCommerceService, { locale: pageLocale }) => (
            iamCommerceService === null
              ? null
              : <OpenPlatformPage service={iamCommerceService} locale={pageLocale} />
          )),
        } : {}),
        ...(availability.commerce ? {
          commerce: (context) => withBoundary(context, 'commerce', () => registry.commerceService(), (commerceService, { locale: pageLocale }) => (
            commerceService === null
              ? null
              : <CommercePage service={commerceService} locale={pageLocale} />
          )),
        } : {}),
        ...(availability.paymentConfig ? {
          'payment-config': (context) => withBoundary(context, 'payment-config', () => registry.paymentConfigService(), (paymentConfigService, { locale: pageLocale }) => (
            paymentConfigService === null
              ? null
              : <AdminPaymentConfigPage service={paymentConfigService} locale={pageLocale} />
          )),
        } : {}),
        ...(availability.appCenter ? {
          'app-center': (context) => withBoundary(context, 'app-center', () => registry.appCenterService(), (appCenterService, { locale: pageLocale, onNavigate }) => (
            appCenterService === null
              ? null
              : (
                <AdminAppCenterPage
                  service={appCenterService}
                  locale={pageLocale}
                  onOpenPaymentConfig={() => onNavigate('payment-config')}
                />
              )
          )),
        } : {}),
        ...(availability.oauthAccounts ? {
          'oauth-official-accounts': (context) => withBoundary(context, 'oauth-official-accounts', () => registry.oauthAccountService(), (oauthAccountService, { locale: pageLocale }) => (
            oauthAccountService === null
              ? null
              : <AdminOAuthAccountsPage service={oauthAccountService} locale={pageLocale} kind="official_account" />
          )),
          'oauth-mini-program-accounts': (context) => withBoundary(context, 'oauth-mini-program-accounts', () => registry.oauthAccountService(), (oauthAccountService, { locale: pageLocale }) => (
            oauthAccountService === null
              ? null
              : <AdminOAuthAccountsPage service={oauthAccountService} locale={pageLocale} kind="mini_program" />
          )),
        } : {}),
        'admin-logs': (context) => withBoundary(context, 'admin-logs', () => registry.iamService(), (iamService, { locale: pageLocale }) => (
          <AuditLogsPage service={iamService} locale={pageLocale} />
        )),
        ...(availability.experts ? {
          experts: (context) => {
            const editor = context.route.agentId !== undefined;
            return withBoundary(
              context,
              `experts:${editor ? context.route.agentId ?? '' : 'list'}`,
              async () => {
                const [expertsService, roleOptionsPort, uploadPort] = await Promise.all([
                  registry.expertsService(),
                  registry.roleOptionsPort(),
                  registry.uploadPort(),
                ]);
                return { expertsService, roleOptionsPort, uploadPort };
              },
              ({ expertsService, roleOptionsPort, uploadPort }, { locale: pageLocale, route, onNavigate, onOpenExpert }) => (
                expertsService === null
                  ? null
                  : (
                    <>
                      <AdminExpertsPage
                        service={expertsService}
                        locale={pageLocale}
                        roleOptionsPort={roleOptionsPort}
                        onOpenExpertEditor={onOpenExpert}
                        {...(uploadPort === null ? {} : { uploadPort })}
                      />
                      {route.agentId === undefined ? null : (
                        <ExpertEditorPage
                          service={expertsService}
                          agentId={route.agentId}
                          locale={pageLocale}
                          roleOptionsPort={roleOptionsPort}
                          catalogs={registry.agentEditorCatalogs}
                          {...(uploadPort === null ? {} : { uploadPort })}
                          onBack={() => onNavigate('experts')}
                        />
                      )}
                    </>
                  )
              ),
            );
          },
        } : {}),
        ...(availability.usage ? {
          'member-usage': (context) => withBoundary(context, 'member-usage', () => registry.usageService(), (usageService, { locale: pageLocale }) => (
            usageService === null ? null : <AdminUsagePage service={usageService} locale={pageLocale} />
          )),
          'organization-usage': (context) => withBoundary(context, 'organization-usage', () => registry.usageService(), (usageService, { locale: pageLocale }) => (
            usageService === null ? null : <AdminOrganizationUsagePage service={usageService} locale={pageLocale} />
          )),
          'application-usage': (context) => withBoundary(context, 'application-usage', () => registry.usageService(), (usageService, { locale: pageLocale }) => (
            usageService === null ? null : <AdminApplicationUsagePage service={usageService} locale={pageLocale} />
          )),
          'usage-details': (context) => withBoundary(context, 'usage-details', () => registry.usageService(), (usageService, { locale: pageLocale }) => (
            usageService === null ? null : <AdminUsageDetailsPage service={usageService} locale={pageLocale} />
          )),
          analytics: (context) => withBoundary(context, 'analytics', () => registry.usageService(), (usageService, { locale: pageLocale }) => (
            usageService === null ? null : <AdminAnalyticsPage service={usageService} locale={pageLocale} />
          )),
          'analytics-details': (context) => withBoundary(context, 'analytics-details', () => registry.usageService(), (usageService, { locale: pageLocale }) => (
            usageService === null ? null : <AdminAnalyticsDetailsPage service={usageService} locale={pageLocale} />
          )),
        } : {}),
      }}
    />
  );
}

/**
 * Renders the Token Plan surfaces only when the owning membership/order clients
 * are composed. An absent client is an honest unavailable state, never the
 * removed IAM application-order subscription flow.
 */
function TeamSubscriptionServiceBoundary({
  available,
  locale,
  children,
}: {
  readonly available: boolean;
  readonly locale: 'zh-CN' | 'en-US';
  readonly children: ReactNode;
}) {
  if (available) {
    return <>{children}</>;
  }
  const messages = locale === 'zh-CN' ? authZhCn : authEnUs;
  return (
    <div className="ea-page-stack ea-fill-page">
      <div className="ea-message is-error" role="alert">
        <strong>{messages.pageUnavailable}</strong>
        <p>{messages.pageUnavailableHint}</p>
      </div>
    </div>
  );
}

/**
 * Locale boundary for the console composition. The hook and the provider are
 * imported from the same `/providers` entry the app entry uses, and the
 * provider is stateless over the core locale store, so this local boundary is
 * harmless when the entry already provides one — and it guarantees the hook
 * above never observes a foreign context instance (dev pre-bundling can split
 * barrel vs subpath module graphs, which previously surfaced as
 * "useConsoleLocale must be used within ConsoleLocaleProvider").
 */
export default function EnterpriseAdminConsole(props: {
  readonly account: EnterpriseAdminAccount;
  readonly auth: EnterpriseAdminAuthComposition;
}) {
  return (
    <ConsoleLocaleProvider>
      <EnterpriseAdminConsoleContent {...props} />
    </ConsoleLocaleProvider>
  );
}
