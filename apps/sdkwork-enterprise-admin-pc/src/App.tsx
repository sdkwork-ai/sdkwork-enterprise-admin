import { useSyncExternalStore } from 'react';
import { EnterpriseAdminApp, useConsoleLocale } from '@sdkwork/enterprise-admin-pc-shell';
import { AgentsPage } from '@sdkwork/enterprise-admin-pc-admin-agents/agents';
import { AgentEditorPage } from '@sdkwork/enterprise-admin-pc-admin-agents/editor';
import { RolesPage } from '@sdkwork/enterprise-admin-pc-admin-iam/roles';
import { SeatsPage } from '@sdkwork/enterprise-admin-pc-admin-iam/seats';
import { createEnterpriseAdminComposition, localizeEnterpriseAdminRuntimeStatus } from './composition/enterpriseAdminRuntime';
import { getSessionSnapshot, subscribeSession } from '@sdkwork/enterprise-admin-pc-core/session';
import { AuthStatus, EnterpriseAdminAuthRoot } from './auth/EnterpriseAdminAuthRoot';
import { authEnUs } from './i18n/en-US/enterprise/app/auth';
import { authZhCn } from './i18n/zh-CN/enterprise/app/auth';

const composition = createEnterpriseAdminComposition();

export default function App() {
  const { locale } = useConsoleLocale();
  const sessionAuthenticated = useSyncExternalStore(subscribeSession, getSessionSnapshot, getSessionSnapshot);
  const authMessages = locale === 'zh-CN' ? authZhCn : authEnUs;

  if (composition.authRuntime === null || composition.authController === null) {
    return <AuthStatus hint={authMessages.unavailableHint} message={authMessages.unavailable} />;
  }

  return (
    <EnterpriseAdminAuthRoot
      authRuntime={composition.authRuntime}
      controller={composition.authController}
      locale={locale}
    >
      {(account) => (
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
      )}
    </EnterpriseAdminAuthRoot>
  );
}
