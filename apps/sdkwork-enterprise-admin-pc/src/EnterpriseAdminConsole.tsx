import { useEffect, useState, useSyncExternalStore } from 'react';
import { EnterpriseAdminApp, useConsoleLocale, type EnterpriseAdminAccount } from '@sdkwork/enterprise-admin-pc-shell';
import { AgentsPage } from '@sdkwork/enterprise-admin-pc-admin-agents/agents';
import { AgentEditorPage } from '@sdkwork/enterprise-admin-pc-admin-agents/editor';
import { ConversationLogsPage } from '@sdkwork/enterprise-admin-pc-admin-agents/conversation-logs';
import { AdminClientDownloadsPage } from '@sdkwork/enterprise-admin-pc-admin-appstore/page';
import { AdminConnectorsPage } from '@sdkwork/enterprise-admin-pc-admin-connectors/page';
import { AdminExpertsPage } from '@sdkwork/enterprise-admin-pc-admin-experts/page';
import { OpenPlatformPage } from '@sdkwork/enterprise-admin-pc-admin-iam/open-platform';
import { OrdersPage } from '@sdkwork/enterprise-admin-pc-admin-iam/orders';
import { SubscriptionPage } from '@sdkwork/enterprise-admin-pc-admin-iam/subscription';
import { RolesPage } from '@sdkwork/enterprise-admin-pc-admin-iam/roles';
import { SeatsPage } from '@sdkwork/enterprise-admin-pc-admin-iam/seats';
import { AdminModelsPage } from '@sdkwork/enterprise-admin-pc-admin-models/page';
import { AdminObservabilityPage } from '@sdkwork/enterprise-admin-pc-admin-observability/page';
import { AdminOverviewPage } from '@sdkwork/enterprise-admin-pc-admin-overview/page';
import { AdminInstructionsPage } from '@sdkwork/enterprise-admin-pc-admin-prompts/page';
import { AdminSkillsPage } from '@sdkwork/enterprise-admin-pc-admin-skills/page';
import { AdminAnalyticsPage } from '@sdkwork/enterprise-admin-pc-admin-usage/analytics';
import { AdminAnalyticsDetailsPage } from '@sdkwork/enterprise-admin-pc-admin-usage/analytics-details';
import { AdminApplicationUsagePage } from '@sdkwork/enterprise-admin-pc-admin-usage/application';
import { AdminOrganizationUsagePage } from '@sdkwork/enterprise-admin-pc-admin-usage/organization';
import { AdminUsagePage } from '@sdkwork/enterprise-admin-pc-admin-usage/page';
import { AdminUsageDetailsPage } from '@sdkwork/enterprise-admin-pc-admin-usage/usage-details';
import { getSessionSnapshot, subscribeSession } from '@sdkwork/enterprise-admin-pc-core/session';
import {
  createEnterpriseAdminConsoleComposition,
  localizeEnterpriseAdminRuntimeStatus,
  type EnterpriseAdminConsoleComposition,
} from './composition/enterpriseAdminRuntime';
import { createEnterpriseAdminConsoleClients } from './composition/enterpriseAdminConsoleClients';
import type { EnterpriseAdminAuthComposition } from './composition/enterpriseAdminAuth';
import { AuthStatus } from './auth/EnterpriseAdminAuthRoot';
import { authEnUs } from './i18n/en-US/enterprise/app/auth';
import { authZhCn } from './i18n/zh-CN/enterprise/app/auth';

export default function EnterpriseAdminConsole({
  account,
  auth,
}: {
  readonly account: EnterpriseAdminAccount;
  readonly auth: EnterpriseAdminAuthComposition;
}) {
  const { locale } = useConsoleLocale();
  const sessionAuthenticated = useSyncExternalStore(subscribeSession, getSessionSnapshot, getSessionSnapshot);
  const authRuntime = auth.authRuntime;
  const organizationId = account.organization?.id ?? null;
  const [composition, setComposition] = useState<EnterpriseAdminConsoleComposition | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    setComposition(null);
    setFailed(false);
    if (authRuntime === null || organizationId === null) {
      setFailed(true);
      return;
    }
    void createEnterpriseAdminConsoleClients(authRuntime, auth.messagingClient)
      .then((clients) => {
        if (active) setComposition(createEnterpriseAdminConsoleComposition(clients, auth.runtime, organizationId));
      })
      .catch(() => {
        if (active) setFailed(true);
      });
    return () => {
      active = false;
    };
  }, [attempt, auth.messagingClient, auth.runtime, authRuntime, organizationId]);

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
  const connectorsService = composition.connectorsService;
  const agentsSessionService = composition.agentsSessionService;
  const promptsService = composition.promptsService;
  const observabilityService = composition.observabilityService;
  const overviewService = composition.overviewService;
  const clientDownloadsService = composition.clientDownloadsService;
  const usageService = composition.usageService;
  const expertsService = composition.expertsService;
  const iamCommerceService = composition.iamCommerceService;

  return (
    <EnterpriseAdminApp
      runtime={localizeEnterpriseAdminRuntimeStatus(composition.runtime, locale)}
      uploadPort={uploadPort}
      sessionAuthenticated={sessionAuthenticated}
      account={account}
      consolePort={composition.consolePort}
      organizationPort={composition.organizationPort}
      pageRenderers={{
        roles: ({ locale: pageLocale }) => (
          <RolesPage service={composition.iamService} locale={pageLocale} />
        ),
        seats: ({ locale: pageLocale }) => (
          <SeatsPage
            service={composition.iamService}
            organizationPort={composition.organizationPort}
            locale={pageLocale}
          />
        ),
        agents: ({ locale: pageLocale, route, onOpenAgent, onNavigate }) => (
          route.agentId === undefined
            ? <AgentsPage
                service={composition.agentsService}
                locale={pageLocale}
                {...(uploadPort === null ? {} : { uploadPort })}
                onOpenEditor={onOpenAgent}
              />
            : <AgentEditorPage
                service={composition.agentsService}
                agentId={route.agentId}
                locale={pageLocale}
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
        ...(modelsService === null ? {} : {
          models: ({ locale: pageLocale }) => <AdminModelsPage service={modelsService} locale={pageLocale} />,
        }),        ...(skillsService === null ? {} : {
          skills: ({ locale: pageLocale }) => <AdminSkillsPage service={skillsService} locale={pageLocale} />,
        }),
        ...(connectorsService === null ? {} : {
          connectors: ({ locale: pageLocale }) => <AdminConnectorsPage service={connectorsService} locale={pageLocale} />,
        }),
        ...(agentsSessionService === null ? {} : {
          'conversation-logs': ({ locale: pageLocale }) => <ConversationLogsPage service={agentsSessionService} locale={pageLocale} />,
        }),
        ...(promptsService === null ? {} : {
          instructions: ({ locale: pageLocale }) => <AdminInstructionsPage service={promptsService} locale={pageLocale} />,
        }),
        ...(observabilityService === null ? {} : {
          observability: ({ locale: pageLocale }) => <AdminObservabilityPage service={observabilityService} locale={pageLocale} />,
        }),
        ...(iamCommerceService === null ? {} : {
          orders: ({ locale: pageLocale }) => <OrdersPage service={iamCommerceService} locale={pageLocale} />,
          subscription: ({ locale: pageLocale }) => <SubscriptionPage service={iamCommerceService} locale={pageLocale} />,
          'open-platform': ({ locale: pageLocale }) => <OpenPlatformPage service={iamCommerceService} locale={pageLocale} />,
        }),
        ...(expertsService === null ? {} : {
          experts: ({ locale: pageLocale }) => <AdminExpertsPage service={expertsService} locale={pageLocale} />,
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
