import { Suspense, lazy, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { h5Message } from '@sdkwork/enterprise-admin-h5-commons';
import {
  ENTERPRISE_ADMIN_H5_ROUTES,
  createH5RouteController,
  resolveH5BrandNameForLanguages,
  type DriveFilesPort,
  type DriveUploadPort,
  type H5RuntimeConfig,
  type H5SessionService,
} from '@sdkwork/enterprise-admin-h5-core';

import { ToastViewport } from './ToastViewport.js';

export interface EnterpriseAdminH5DrivePorts {
  readonly filesPort: DriveFilesPort;
  readonly uploadPort: DriveUploadPort;
}

export interface EnterpriseAdminShellProps {
  readonly config: H5RuntimeConfig;
  readonly ensureDriveRuntime: () => Promise<EnterpriseAdminH5DrivePorts>;
  readonly sessionService: H5SessionService;
  readonly brandLogoUrl?: string;
}

// Every H5 route is a lazy boundary. Feature pages and the Drive runtime stay
// outside the initial shell graph (APP_PERFORMANCE_ARCHITECTURE_SPEC.md §3).
const OverviewPage = lazy(() => import('./pages/OverviewPage.js').then((module) => ({ default: module.OverviewPage })));
const ComponentsPage = lazy(() => import('./pages/ComponentsPage.js').then((module) => ({ default: module.ComponentsPage })));
const LoginPage = lazy(() => import('./pages/LoginPage.js').then((module) => ({ default: module.LoginPage })));
const FilesPage = lazy(() => import('@sdkwork/enterprise-admin-h5-drive').then((module) => ({ default: module.FilesPage })));

function routeFallbackLabel(): string {
  return h5Message('enterprise.admin.h5.common.loading');
}

export function EnterpriseAdminShell({
  config,
  ensureDriveRuntime,
  sessionService,
  brandLogoUrl,
}: EnterpriseAdminShellProps) {
  const [signedIn, setSignedIn] = useState(() => sessionService.current() !== null);
  const [routeController] = useState(() => createH5RouteController(window));
  const tab = useSyncExternalStore(
    routeController.subscribe,
    routeController.getSnapshot,
    routeController.getSnapshot,
  );
  const [visitedTabs, setVisitedTabs] = useState<ReadonlySet<string>>(() => new Set([tab]));
  const [drivePorts, setDrivePorts] = useState<EnterpriseAdminH5DrivePorts | null>(null);
  const [driveStatus, setDriveStatus] = useState<'idle' | 'loading' | 'error'>('idle');
  const [driveAttempt, setDriveAttempt] = useState(0);

  useEffect(() => {
    routeController.connect();
    return () => routeController.disconnect();
  }, [routeController]);

  useEffect(() => {
    setVisitedTabs((current) => current.has(tab) ? current : new Set([...current, tab]));
  }, [tab]);

  useEffect(() => {
    if (tab !== 'files') return;
    // Start loading the Drive page chunk in parallel with its SDK runtime.
    void import('@sdkwork/enterprise-admin-h5-drive');
    if (drivePorts !== null) return;
    let active = true;
    setDriveStatus('loading');
    void ensureDriveRuntime().then(
      (ports) => {
        if (!active) return;
        setDrivePorts(ports);
        setDriveStatus('idle');
      },
      () => {
        if (!active) return;
        setDriveStatus('error');
      },
    );
    return () => {
      active = false;
    };
  }, [driveAttempt, drivePorts, ensureDriveRuntime, tab]);

  const pageViewportRef = useRef<HTMLElement | null>(null);

  // The page viewport is the scroll container; a tab switch mounts a new
  // page in the same element, so start it scrolled to the top.
  useEffect(() => {
    if (pageViewportRef.current !== null) pageViewportRef.current.scrollTop = 0;
  }, [tab]);

  const brandName = resolveH5BrandNameForLanguages(
    config,
    typeof navigator === 'undefined'
      ? undefined
      : (navigator.languages?.length ? navigator.languages : [navigator.language]),
  );

  if (!signedIn) {
    return (
      <Suspense
        fallback={(
          <main className="login-page">
            <p className="empty-copy" role="status">{routeFallbackLabel()}</p>
          </main>
        )}
      >
        <LoginPage
          sessionService={sessionService}
          brandName={brandName}
          {...(brandLogoUrl === undefined ? {} : { brandLogoUrl })}
          onSignedIn={() => setSignedIn(true)}
        />
      </Suspense>
    );
  }

  return (
    <div className="mobile-shell">
      <header className="app-header">
        <div>
          {brandLogoUrl ? <img className="app-brand-logo" src={brandLogoUrl} alt="" aria-hidden="true" /> : null}
          <p className="eyebrow">{brandName}</p>
          <h1>{h5Message('enterprise.admin.h5.app.title')}</h1>
          <p>{h5Message('enterprise.admin.h5.app.subtitle')}</p>
        </div>
        <button
          className="text-button"
          type="button"
          onClick={() => {
            void sessionService.logout()
              .catch(() => undefined)
              .finally(() => setSignedIn(false));
          }}
        >
          {h5Message('enterprise.admin.h5.auth.signout')}
        </button>
      </header>
      <main className="page-viewport" ref={pageViewportRef}>
        <Suspense
          fallback={<p className="empty-copy" role="status">{routeFallbackLabel()}</p>}
        >
          {visitedTabs.has('overview') ? (
            <div hidden={tab !== 'overview'}>
              <OverviewPage config={config} session={sessionService.current()} />
            </div>
          ) : null}
          {visitedTabs.has('components') ? (
            <div hidden={tab !== 'components'}>
              <ComponentsPage />
            </div>
          ) : null}
          {visitedTabs.has('files') ? (
            <div hidden={tab !== 'files'}>
              {drivePorts !== null
                ? <FilesPage uploadPort={drivePorts.uploadPort} filesPort={drivePorts.filesPort} />
                : driveStatus === 'error'
                  ? (
                      <div className="error-copy" role="alert">
                        <p>{h5Message('enterprise.admin.h5.files.loadFailed')}</p>
                        <button
                          type="button"
                          onClick={() => {
                            setDriveStatus('idle');
                            setDriveAttempt((current) => current + 1);
                          }}
                        >
                          {h5Message('enterprise.admin.h5.files.retry')}
                        </button>
                      </div>
                    )
                  : <p className="empty-copy" role="status">{routeFallbackLabel()}</p>}
            </div>
          ) : null}
        </Suspense>
      </main>
      <nav className="bottom-tabs" aria-label="Primary">
        {ENTERPRISE_ADMIN_H5_ROUTES.map((route) => (
          <button
            key={route.id}
            type="button"
            aria-current={tab === route.tab ? 'page' : undefined}
            onClick={() => routeController.navigate(route.tab)}
          >
            <span aria-hidden="true">{route.tab === 'overview' ? '◉' : route.tab === 'components' ? '◇' : '⇧'}</span>
            {h5Message(`enterprise.admin.h5.nav.${route.tab}`)}
          </button>
        ))}
      </nav>
      <ToastViewport />
    </div>
  );
}
