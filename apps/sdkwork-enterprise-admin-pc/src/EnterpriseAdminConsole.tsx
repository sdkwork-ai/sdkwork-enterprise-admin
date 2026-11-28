import { useState, useSyncExternalStore } from 'react';
import { EnterpriseAdminApp, useConsoleLocale, type EnterpriseAdminAccount } from '@sdkwork/enterprise-admin-pc-shell';
import { AgentsPage } from '@sdkwork/enterprise-admin-pc-admin-agents/agents';
import { AgentEditorPage } from '@sdkwork/enterprise-admin-pc-admin-agents/editor';
import { RolesPage } from '@sdkwork/enterprise-admin-pc-admin-iam/roles';
import { SeatsPage } from '@sdkwork/enterprise-admin-pc-admin-iam/seats';
import { getSessionSnapshot, subscribeSession } from '@sdkwork/enterprise-admin-pc-core/session';
import {
  createEnterpriseAdminConsoleComposition,
  localizeEnterpriseAdminRuntimeStatus,
} from './composition/enterpriseAdminRuntime';
import type { EnterpriseAdminAuthComposition } from './composition/enterpriseAdminAuth';

export default function EnterpriseAdminConsole({
  account,
  auth,
}: {
  readonly account: EnterpriseAdminAccount;
  readonly auth: EnterpriseAdminAuthComposition;
}) {
  const { locale } = useConsoleLocale();
  const sessionAuthenticated = useSyncExternalStore(subscribeSession, getSessionSnapshot, getSessionSnapshot);
  const [composition] = useState(() => createEnterpriseAdminConsoleComposition(auth, auth.runtime));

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
