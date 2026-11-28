import { useEffect, useSyncExternalStore } from 'react';
import { EnterpriseAdminApp, useConsoleLocale } from '@sdkwork/enterprise-admin-pc-shell';
import { AgentsPage } from '@sdkwork/enterprise-admin-pc-admin-agents/agents';
import { AgentEditorPage } from '@sdkwork/enterprise-admin-pc-admin-agents/editor';
import { createAgentEditorHash, createConsoleHash } from '@sdkwork/enterprise-admin-pc-core';
import { RolesPage } from '@sdkwork/enterprise-admin-pc-admin-iam/roles';
import { SeatsPage } from '@sdkwork/enterprise-admin-pc-admin-iam/seats';
import { createEnterpriseAdminComposition, localizeEnterpriseAdminRuntimeStatus } from './composition/enterpriseAdminRuntime';
import { getSessionSnapshot, subscribeSession } from '@sdkwork/enterprise-admin-pc-core/session';

const composition = createEnterpriseAdminComposition();

export default function App() {
  const { locale } = useConsoleLocale();
  const sessionAuthenticated = useSyncExternalStore(subscribeSession, getSessionSnapshot, getSessionSnapshot);

  useEffect(() => {
    if (composition.authRuntime !== null) {
      void composition.authRuntime.runtime.hydrateTokenManager();
    }
  }, []);

  return (
    <EnterpriseAdminApp
      runtime={localizeEnterpriseAdminRuntimeStatus(composition.runtime, locale)}
      uploadPort={composition.uploadPort}
      sessionAuthenticated={sessionAuthenticated}
      consolePort={composition.consolePort}
      organizationPort={composition.organizationPort}
      rolesPage={(locale) => <RolesPage service={composition.iamService} locale={locale} />}
      seatsPage={(locale) => <SeatsPage service={composition.iamService} organizationPort={composition.organizationPort} locale={locale} />}
      agentsPage={(locale) => <AgentsPage
        service={composition.agentsService}
        locale={locale}
        {...(composition.uploadPort === null ? {} : { uploadPort: composition.uploadPort })}
        onOpenEditor={(agentId) => { window.location.hash = createAgentEditorHash(agentId); }}
      />}
      agentEditorPage={(agentId, locale) => <AgentEditorPage
        service={composition.agentsService}
        agentId={agentId}
        locale={locale}
        {...(composition.uploadPort === null ? {} : { uploadPort: composition.uploadPort })}
        onBack={() => { window.location.hash = createConsoleHash('agents'); }}
      />}
    />
  );
}
