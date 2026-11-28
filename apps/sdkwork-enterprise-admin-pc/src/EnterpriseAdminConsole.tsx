import { useEffect, useState, useSyncExternalStore } from 'react';
import { EnterpriseAdminApp, useConsoleLocale, type EnterpriseAdminAccount } from '@sdkwork/enterprise-admin-pc-shell';
import { AgentsPage } from '@sdkwork/enterprise-admin-pc-admin-agents/agents';
import { AgentEditorPage } from '@sdkwork/enterprise-admin-pc-admin-agents/editor';
import { RolesPage } from '@sdkwork/enterprise-admin-pc-admin-iam/roles';
import { SeatsPage } from '@sdkwork/enterprise-admin-pc-admin-iam/seats';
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

  return (
    <EnterpriseAdminApp
      runtime={localizeEnterpriseAdminRuntimeStatus(composition.runtime, locale)}
      uploadPort={composition.uploadPort}
      sessionAuthenticated={sessionAuthenticated}
      account={account}
      consolePort={composition.consolePort}
      organizationPort={composition.organizationPort}
      rolesPage={(locale) => <RolesPage service={composition.iamService} locale={locale} />}
      seatsPage={(locale) => <SeatsPage service={composition.iamService} organizationPort={composition.organizationPort} locale={locale} />}
      agentsPage={(locale, onOpenEditor) => <AgentsPage
        service={composition.agentsService}
        locale={locale}
        {...(composition.uploadPort === null ? {} : { uploadPort: composition.uploadPort })}
        onOpenEditor={onOpenEditor}
      />}
      agentEditorPage={(agentId, locale, onBack) => <AgentEditorPage
        service={composition.agentsService}
        agentId={agentId}
        locale={locale}
        {...(composition.uploadPort === null ? {} : { uploadPort: composition.uploadPort })}
        onBack={onBack}
      />}
    />
  );
}
