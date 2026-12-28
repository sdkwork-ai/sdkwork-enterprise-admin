import { lazy, Suspense } from 'react';
import { useConsoleLocale } from '@sdkwork/enterprise-admin-pc-shell/providers';
import { authEnUs } from './i18n/en-US/enterprise/app/auth';
import { authZhCn } from './i18n/zh-CN/enterprise/app/auth';

/**
 * The authentication runtime (IAM auth packages, Appbase runtime and the
 * initial auth screens) is a lazy boundary. The initial document paints the
 * localized connecting state immediately; the auth composition is fetched as
 * its own chunk graph and only then hydrates the session. The authenticated
 * console remains a second lazy boundary inside that chunk.
 */
const EnterpriseAdminAuthApp = lazy(() => import('./EnterpriseAdminAuthApp'));

export default function App() {
  const { locale } = useConsoleLocale();
  const messages = locale === 'zh-CN' ? authZhCn : authEnUs;
  return (
    <Suspense
      fallback={(
        <main className="ea-auth-status" role="status">
          <strong>{messages.connecting}</strong>
        </main>
      )}
    >
      <EnterpriseAdminAuthApp />
    </Suspense>
  );
}
