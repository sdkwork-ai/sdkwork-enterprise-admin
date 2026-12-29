import { Suspense, lazy, useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { DEFAULT_CONSOLE_BRAND, EnterpriseAdminApp, type EnterpriseAdminAccount } from '@sdkwork/enterprise-admin-pc-shell';
import { ConsoleLocaleProvider, useConsoleLocale } from '@sdkwork/enterprise-admin-pc-shell/providers';
import { useConsoleMenuVisibilityPolicy, useWorkspacePreferences } from '@sdkwork/enterprise-admin-pc-console-personalization';
import { isConsolePageAuthorized, mergeConsoleMenuVisibilityPolicies } from '@sdkwork/enterprise-admin-pc-core';
import {
  createEnterpriseAdminConsoleComposition,
  localizeEnterpriseAdminRuntimeStatus,
  type EnterpriseAdminConsoleComposition,
} from './composition/enterpriseAdminRuntime';
import { createEnterpriseAdminConsoleClients } from './composition/enterpriseAdminConsoleClients';
import { readAppBrandIdentity } from './appbase/runtime';
import type { EnterpriseAdminAuthComposition } from './composition/enterpriseAdminAuth';
import { AuthStatus } from './auth/EnterpriseAdminAuthRoot';
import { teamSubscriptionMessagesFor } from '@sdkwork/enterprise-admin-pc-admin-subscription';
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

// Admin pages and their owning-module SDK graphs are code-split per route so the
// console shell does not statically pull every module SDK into the first load.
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
  const [composition, setComposition] = useState<EnterpriseAdminConsoleComposition | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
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
  const preferences = useWorkspacePreferences(composition?.personalizationService ?? null, account.authorization.revision, isConsolePageAuthorized(account.authorization, 'workspace'));
  const menuVisibility = useConsoleMenuVisibilityPolicy(composition?.menuVisibilityService ?? null, account.authorization.revision, isConsolePageAuthorized(account.authorization, 'workspace'));
  // Role policy (IAM session, organizational intent) merges under the
  // caller's personal presentation preference; role-hidden targets stay hard.
  const effectiveMenuVisibilityPolicy = mergeConsoleMenuVisibilityPolicies(account.authorization.menuVisibility, menuVisibility.policy);
  // The authorization projection is rebuilt on every render (the scope array is
  // fresh), so key the effect on a stable signature instead of the array
  // identity. A role grant/revoke changes the signature and rebuilds the
  // composition so teamSeatCapabilities and the team subscription port can
  // never stay stale until a full page reload.
  const permissionScopesRef = useRef(account.authorization.permissionScopes);
  permissionScopesRef.current = account.authorization.permissionScopes;
  const authorizationSignature = `${account.authorization.revision}\u0000${[...account.authorization.permissionScopes].sort().join('\u0000')}`;

  useEffect(() => {
    let active = true;
    setComposition(null);
    setFailed(false);
    if (authRuntime === null) {
      setFailed(true);
      return;
    }
    void createEnterpriseAdminConsoleClients(authRuntime, auth.messagingClient)
      .then((clients) => {
        if (active) {
          setComposition(createEnterpriseAdminConsoleComposition(
            clients,
            auth.runtime,
            organizationId ?? '0',
            tenantId,
            organizationName ?? undefined,
            permissionScopesRef.current,
          ));
        }
      })
      .catch(() => {
        if (active) setFailed(true);
      });
    return () => {
      active = false;
    };
  }, [attempt, auth.messagingClient, auth.runtime, authRuntime, authorizationSignature, organizationId, organizationName, tenantId]);

  const authMessages = locale === 'zh-CN' ? authZhCn : authEnUs;
  if (failed) {
    return <AuthStatus
      actionLabel={authMessages.retry}
      hint={authMessages.unavailableHint}
      message={authMessages.unavailable}
      onRetry={() => setAttempt((current) => current + 1)}
    />;
  }
  if (composition === null) {
    return <AuthStatus message={authMessages.connecting} />;
  }

  const uploadPort = composition.uploadPort;
  const modelsService = composition.modelsService;
  const skillsService = composition.skillsService;
  const pluginsService = composition.pluginsService;
  const connectorsService = composition.connectorsService;
  const agentsSessionService = composition.agentsSessionService;
  const sessionManagementService = composition.sessionManagementService;
  const promptsService = composition.promptsService;
  const observabilityService = composition.observabilityService;
  const overviewService = composition.overviewService;
  const clientDownloadsService = composition.clientDownloadsService;
  const applicationsService = composition.applicationsService;
  const usageService = composition.usageService;
  const expertsService = composition.expertsService;
  const knowledgeService = composition.knowledgeService;
  const memoryService = composition.memoryService;
  const iamCommerceService = composition.iamCommerceService;
  const commerceService = composition.commerceService;
  const appCenterService = composition.appCenterService;
  const paymentConfigService = composition.paymentConfigService;
  const oauthAccountService = composition.oauthAccountService;
  const brandIdentity = readAppBrandIdentity();
  const brand = brandIdentity === undefined && brandLogoUrl === undefined
    ? undefined
    : {
        brandName: brandIdentity?.brandName ?? DEFAULT_CONSOLE_BRAND.brandName,
        ...(brandIdentity?.brandNames === undefined ? {} : { brandNames: brandIdentity.brandNames }),
        ...(brandLogoUrl === undefined ? {} : { logoUrl: brandLogoUrl }),
      };

  return (
    <EnterpriseAdminApp
      runtime={localizeEnterpriseAdminRuntimeStatus(composition.runtime, locale)}
      uploadPort={uploadPort}
      account={account}
      preferences={preferences}
      {...(brand === undefined ? {} : { brand })}
      consolePort={composition.consolePort}
      organizationPort={composition.organizationPort}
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
        roles: ({ locale: pageLocale, navigationPages }) => (
          <RolesPage
            service={composition.iamService}
            organizationPort={composition.organizationPort}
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
        ),
        seats: ({ locale: pageLocale, onNavigate }) => (
          <TeamSubscriptionServiceBoundary available={composition.teamSubscriptionService !== null} locale={pageLocale}>
            <TeamSeatsPage
              service={composition.teamSubscriptionService!}
              organizationPort={composition.organizationPort}
              capabilities={composition.teamSeatCapabilities}
              locale={pageLocale}
              onOpenSubscription={() => onNavigate('subscription')}
              seatUsageReader={composition.seatConsumptionService}
              {...(composition.seatConsumptionService === null ? {} : {
                renderSeatConsumption: (seat, displayName) => (
                  <Suspense fallback={<p className="ea-muted">{teamSubscriptionMessagesFor(pageLocale).loading}</p>}>
                    <SeatConsumptionPanel
                      service={composition.seatConsumptionService!}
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
        subscription: ({ locale: pageLocale }) => (
          <TeamSubscriptionServiceBoundary available={composition.teamSubscriptionPort !== null} locale={pageLocale}>
            <TeamSubscriptionPage
              couponRedemptionService={composition.teamSubscriptionCommerce?.couponRedemption ?? null}
              port={composition.teamSubscriptionPort!}
              seatCapabilities={composition.teamSeatCapabilities}
              pointsRechargeService={composition.teamSubscriptionCommerce?.pointsRecharge ?? null}
              readPointsBalance={composition.readTeamSubscriptionPointsBalance}
              locale={pageLocale}
            />
          </TeamSubscriptionServiceBoundary>
        ),
        playbooks: ({ locale: pageLocale }) => (
          <PlaybooksPage service={composition.automationsService} locale={pageLocale} />
        ),
        ...(knowledgeService === null ? {} : {
          'knowledge-bases': ({ locale: pageLocale }) => <KnowledgeBasesPage service={knowledgeService} locale={pageLocale} />,
        }),
        ...(memoryService === null ? {} : {
          memories: ({ locale: pageLocale, route, onOpenMemory, onNavigate }) => (
            route.memoryId === undefined || route.memorySpaceId === undefined
              ? <MemoriesPage service={memoryService} locale={pageLocale} onOpenMemory={onOpenMemory} />
              : <MemoryDetailPage
                  service={memoryService}
                  locale={pageLocale}
                  spaceId={route.memorySpaceId}
                  memoryId={route.memoryId}
                  onBack={() => onNavigate('memories')}
                />
          ),
        }),
        agents: ({ locale: pageLocale, route, onOpenAgent, onNavigate }) => (
          route.agentId === undefined
            ? <AgentsPage
                service={composition.agentsService}
                locale={pageLocale}
                roleOptionsPort={composition.roleOptionsPort}
                {...(uploadPort === null ? {} : { uploadPort })}
                onOpenEditor={onOpenAgent}
              />
            : <AgentEditorPage
                service={composition.agentsService}
                agentId={route.agentId}
                locale={pageLocale}
                roleOptionsPort={composition.roleOptionsPort}
                catalogs={composition.agentEditorCatalogs}
                {...(uploadPort === null ? {} : { uploadPort })}
                onBack={() => onNavigate('agents')}
              />
        ),
        ...(overviewService === null ? {} : {
          overview: ({ locale: pageLocale, onNavigate }) => (
            <AdminOverviewPage service={overviewService} locale={pageLocale} onNavigate={onNavigate} />
          ),
        }),
        ...(clientDownloadsService === null ? {} : {
          'client-downloads': ({ locale: pageLocale }) => (
            <AdminClientDownloadsPage service={clientDownloadsService} locale={pageLocale} />
          ),
        }),
        ...(applicationsService === null ? {} : {
          'apps': ({ locale: pageLocale }) => (
            <AdminApplicationsPage
              service={applicationsService}
              locale={pageLocale}
              roleOptionsPort={composition.roleOptionsPort}
            />
          ),
        }),
        ...(modelsService === null ? {} : {
          models: ({ locale: pageLocale }) => (
            <AdminModelsPage
              service={modelsService}
              groupsService={composition.modelGroupsService ?? undefined}
              locale={pageLocale}
              {...(organizationId === null ? {} : { organizationId })}
            />
          ),
        }),        ...(skillsService === null ? {} : {
          skills: ({ locale: pageLocale }) => <AdminSkillsPage service={skillsService} locale={pageLocale} roleOptionsPort={composition.roleOptionsPort} {...(composition.drivePickerPort === null ? {} : { drivePickerPort: composition.drivePickerPort })} {...(uploadPort === null ? {} : { uploadPort })} />,
        }),
        ...(pluginsService === null ? {} : {
          plugins: ({ locale: pageLocale }) => <AdminPluginsPage service={pluginsService} locale={pageLocale} roleOptionsPort={composition.roleOptionsPort} {...(composition.drivePickerPort === null ? {} : { drivePickerPort: composition.drivePickerPort })} {...(uploadPort === null ? {} : { uploadPort })} />,
        }),
        ...(connectorsService === null ? {} : {
          connectors: ({ locale: pageLocale }) => <AdminConnectorsPage service={connectorsService} locale={pageLocale} roleOptionsPort={composition.roleOptionsPort} />,
        }),
        ...(agentsSessionService === null ? {} : {
          'conversation-logs': ({ locale: pageLocale }) => <ConversationLogsPage service={agentsSessionService} locale={pageLocale} />,
        }),
        ...(sessionManagementService === null ? {} : {
          'session-management': ({ locale: pageLocale }) => (
            <SessionManagementPage
              service={sessionManagementService}
              organizationPort={composition.organizationPort}
              locale={pageLocale}
            />
          ),
        }),
        ...(promptsService === null ? {} : {
          instructions: ({ locale: pageLocale }) => <AdminInstructionsPage service={promptsService} locale={pageLocale} />,
        }),
        ...(observabilityService === null ? {} : {
          observability: ({ locale: pageLocale }) => <AdminObservabilityPage service={observabilityService} locale={pageLocale} />,
        }),
        ...(iamCommerceService === null ? {} : {
          orders: ({ locale: pageLocale }) => <OrdersPage service={iamCommerceService} locale={pageLocale} permissionScopes={account.authorization.permissionScopes} />,
          'open-platform': ({ locale: pageLocale }) => <OpenPlatformPage service={iamCommerceService} locale={pageLocale} />,
        }),
        ...(commerceService === null ? {} : {
          commerce: ({ locale: pageLocale }) => <CommercePage service={commerceService} locale={pageLocale} />,
        }),
        ...(paymentConfigService === null ? {} : {
          'payment-config': ({ locale: pageLocale }) => (
            <AdminPaymentConfigPage service={paymentConfigService} locale={pageLocale} />
          ),
        }),
        ...(appCenterService === null ? {} : {
          'app-center': ({ locale: pageLocale, onNavigate }) => (
            <AdminAppCenterPage
              service={appCenterService}
              locale={pageLocale}
              onOpenPaymentConfig={() => onNavigate('payment-config')}
            />
          ),
        }),
        ...(oauthAccountService === null ? {} : {
          'oauth-official-accounts': ({ locale: pageLocale }) => (
            <AdminOAuthAccountsPage service={oauthAccountService} locale={pageLocale} kind="official_account" />
          ),
          'oauth-mini-program-accounts': ({ locale: pageLocale }) => (
            <AdminOAuthAccountsPage service={oauthAccountService} locale={pageLocale} kind="mini_program" />
          ),
        }),
        'admin-logs': ({ locale: pageLocale }) => (
          <AuditLogsPage service={composition.iamService} locale={pageLocale} />
        ),
        ...(expertsService === null ? {} : {
          experts: ({ locale: pageLocale, route, onNavigate, onOpenExpert }) => (
            <>
              <AdminExpertsPage
                service={expertsService}
                locale={pageLocale}
                roleOptionsPort={composition.roleOptionsPort}
                onOpenExpertEditor={onOpenExpert}
                {...(uploadPort === null ? {} : { uploadPort })}
              />
              {route.agentId === undefined ? null : (
                <ExpertEditorPage
                  service={expertsService}
                  agentId={route.agentId}
                  locale={pageLocale}
                  roleOptionsPort={composition.roleOptionsPort}
                  catalogs={composition.agentEditorCatalogs}
                  {...(uploadPort === null ? {} : { uploadPort })}
                  onBack={() => onNavigate('experts')}
                />
              )}
            </>
          ),
        }),
        ...(usageService === null ? {} : {
          'member-usage': ({ locale: pageLocale }) => <AdminUsagePage service={usageService} locale={pageLocale} />,
          'organization-usage': ({ locale: pageLocale }) => <AdminOrganizationUsagePage service={usageService} locale={pageLocale} />,
          'application-usage': ({ locale: pageLocale }) => <AdminApplicationUsagePage service={usageService} locale={pageLocale} />,
          'usage-details': ({ locale: pageLocale }) => <AdminUsageDetailsPage service={usageService} locale={pageLocale} />,
          analytics: ({ locale: pageLocale }) => <AdminAnalyticsPage service={usageService} locale={pageLocale} />,
          'analytics-details': ({ locale: pageLocale }) => <AdminAnalyticsDetailsPage service={usageService} locale={pageLocale} />,
        }),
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
  const messages = teamSubscriptionMessagesFor(locale);
  return (
    <div className="ea-page-stack ea-fill-page">
      <div className="ea-message is-error" role="alert">
        <strong>{messages.loadFailed}</strong>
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
