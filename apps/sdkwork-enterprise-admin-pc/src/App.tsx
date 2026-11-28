import { useEffect, useSyncExternalStore } from 'react';
import { EnterpriseAdminApp } from '@sdkwork/enterprise-admin-pc-shell';
import { createEnterpriseAdminComposition } from './composition/enterpriseAdminRuntime';
import { getSessionSnapshot, subscribeSession } from '@sdkwork/enterprise-admin-pc-core/session';

const composition = createEnterpriseAdminComposition();

export default function App() {
  const sessionAuthenticated = useSyncExternalStore(subscribeSession, getSessionSnapshot, getSessionSnapshot);

  useEffect(() => {
    if (composition.authRuntime !== null) {
      void composition.authRuntime.runtime.hydrateTokenManager();
    }
  }, []);

  return (
    <EnterpriseAdminApp
      runtime={composition.runtime}
      uploadPort={composition.uploadPort}
      sessionAuthenticated={sessionAuthenticated}
      consolePort={composition.consolePort}
    />
  );
}
