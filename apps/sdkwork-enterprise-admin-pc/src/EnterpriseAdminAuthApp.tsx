import { lazy, Suspense } from 'react';
import { useConsoleLocale } from '@sdkwork/enterprise-admin-pc-shell/providers';
import { createEnterpriseAdminAuthComposition } from './composition/enterpriseAdminAuth';
import { EnterpriseAdminAuthRoot } from './auth/EnterpriseAdminAuthRoot';
import { AuthStatus } from './components/AuthStatus';
import { authEnUs } from './i18n/en-US/enterprise/app/auth';
import { authZhCn } from './i18n/zh-CN/enterprise/app/auth';

const composition = createEnterpriseAdminAuthComposition();

const MODULE_RELOAD_PARAM = 'eaModuleReload';
const MODULE_RELOAD_WINDOW_MS = 60_000;

function isDynamicImportFailure(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error);
  return /dynamically imported module|Failed to fetch|chunk/u.test(message);
}

/**
 * The console chunk is fetched lazily after login. In dev a Vite
 * re-optimization or HMR invalidation window (and in production a redeploy
 * that removes the hashed chunk a stale tab references) can make that fetch
 * fail transiently with a 404; without recovery React.lazy wedges the whole
 * tree in the error boundary until a manual reload. Retry with backoff, then
 * reload the page once — guarded by a timestamped query param so a
 * permanently missing chunk surfaces the error instead of looping.
 */
async function importEnterpriseAdminConsole(): Promise<typeof import('./EnterpriseAdminConsole')> {
  const retryDelaysMs = [250, 750, 1500];
  let lastError: unknown;
  for (let attempt = 0; attempt <= retryDelaysMs.length; attempt += 1) {
    try {
      return await import('./EnterpriseAdminConsole');
    } catch (error) {
      lastError = error;
      if (!isDynamicImportFailure(error)) {
        throw error;
      }
      const delayMs = retryDelaysMs[attempt] ?? 0;
      if (delayMs > 0) {
        await new Promise<void>((resolve) => {
          setTimeout(resolve, delayMs);
        });
      }
    }
  }
  const url = new URL(window.location.href);
  const previousReloadAt = Number(url.searchParams.get(MODULE_RELOAD_PARAM) ?? '');
  if (Number.isFinite(previousReloadAt) && previousReloadAt > 0 && Date.now() - previousReloadAt < MODULE_RELOAD_WINDOW_MS) {
    throw lastError;
  }
  url.searchParams.set(MODULE_RELOAD_PARAM, String(Date.now()));
  window.location.replace(url.toString());
  return new Promise<never>(() => undefined);
}

const EnterpriseAdminConsole = lazy(importEnterpriseAdminConsole);

export default function EnterpriseAdminAuthApp() {
  const { locale } = useConsoleLocale();
  const authMessages = locale === 'zh-CN' ? authZhCn : authEnUs;

  if (composition.authRuntime === null || composition.authController === null) {
    return <AuthStatus hint={authMessages.unavailableHint} message={authMessages.unavailable} />;
  }

  return (
    <EnterpriseAdminAuthRoot
      authRuntime={composition.authRuntime}
      controller={composition.authController}
      getOrganization={composition.organizationReader}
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
