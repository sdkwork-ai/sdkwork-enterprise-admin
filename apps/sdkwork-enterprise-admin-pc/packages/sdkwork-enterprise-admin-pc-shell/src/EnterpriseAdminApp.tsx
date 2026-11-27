import { lazy, Suspense, useState } from 'react';
import type {
  DriveUploadPort,
  EnterpriseAdminRuntimeStatus,
  WorkspaceSectionId,
} from '@sdkwork/enterprise-admin-pc-core';
import { EnterpriseAdminShell } from './EnterpriseAdminShell';
import { PageLoading } from './components/PageLoading';
import './styles.css';

const OverviewPage = lazy(() => import('./pages/OverviewPage').then((module) => ({ default: module.OverviewPage })));
const ComponentsPage = lazy(() => import('./pages/ComponentsPage').then((module) => ({ default: module.ComponentsPage })));
const FilesPage = lazy(() => import('./pages/FilesPage').then((module) => ({ default: module.FilesPage })));

export interface EnterpriseAdminAppProps {
  readonly runtime: EnterpriseAdminRuntimeStatus;
  readonly uploadPort: DriveUploadPort | null;
  readonly sessionAuthenticated: boolean;
}

export function EnterpriseAdminApp({ runtime, uploadPort, sessionAuthenticated }: EnterpriseAdminAppProps) {
  const [activeSection, setActiveSection] = useState<WorkspaceSectionId>('overview');

  return (
    <EnterpriseAdminShell
      activeSection={activeSection}
      profile={runtime.profile}
      environment={runtime.environment}
      sessionAuthenticated={sessionAuthenticated}
      onNavigate={setActiveSection}
    >
      <Suspense fallback={<PageLoading />}>
        {activeSection === 'overview' && <OverviewPage runtime={runtime} sessionAuthenticated={sessionAuthenticated} />}
        {activeSection === 'components' && <ComponentsPage runtime={runtime} />}
        {activeSection === 'files' && <FilesPage uploadPort={uploadPort} />}
      </Suspense>
    </EnterpriseAdminShell>
  );
}
