import { lazy, Suspense } from 'react';
import { useConsoleLocale } from '@sdkwork/enterprise-admin-pc-shell/providers';
import { createEnterpriseAdminAuthComposition } from './composition/enterpriseAdminAuth';
import { AuthStatus, EnterpriseAdminAuthRoot } from './auth/EnterpriseAdminAuthRoot';
import { authEnUs } from './i18n/en-US/enterprise/app/auth';
import { authZhCn } from './i18n/zh-CN/enterprise/app/auth';

const composition = createEnterpriseAdminAuthComposition();
const EnterpriseAdminConsole = lazy(() => import('./EnterpriseAdminConsole'));

export default function App() {
  const { locale } = useConsoleLocale();
  const authMessages = locale === 'zh-CN' ? authZhCn : authEnUs;

  if (composition.authRuntime === null || composition.authController === null) {
    return <AuthStatus hint={authMessages.unavailableHint} message={authMessages.unavailable} />;
  }

  return (
    <EnterpriseAdminAuthRoot
      authRuntime={composition.authRuntime}
      controller={composition.authController}
      getOrganization={composition.authRuntime.runtime.service.iam.organizations.retrieve}
      locale={locale}
    >
      {(account) => (
        <Suspense fallback={<AuthStatus message={authMessages.connecting} />}>
          <EnterpriseAdminConsole account={account} auth={composition} />
        </Suspense>
      )}
    </EnterpriseAdminAuthRoot>
  );
}
