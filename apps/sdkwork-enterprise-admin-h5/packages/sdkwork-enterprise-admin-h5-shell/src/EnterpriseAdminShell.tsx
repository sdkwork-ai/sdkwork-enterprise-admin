import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { h5Message } from '@sdkwork/enterprise-admin-h5-commons';
import {
  ENTERPRISE_ADMIN_H5_ROUTES,
  createH5RouteController,
  resolveH5BrandNameForLanguages,
  type DriveFilesPort,
  type DriveUploadPort,
  type H5SessionService,
} from '@sdkwork/enterprise-admin-h5-core';
import { FilesPage } from '@sdkwork/enterprise-admin-h5-drive';

import { ComponentsPage } from './pages/ComponentsPage.js';
import { ToastViewport } from './ToastViewport.js';
import { LoginPage } from './pages/LoginPage.js';
import { OverviewPage } from './pages/OverviewPage.js';
import type { H5RuntimeConfig } from '@sdkwork/enterprise-admin-h5-core';

export interface EnterpriseAdminShellProps {
  readonly config: H5RuntimeConfig;
  readonly filesPort: DriveFilesPort;
  readonly sessionService: H5SessionService;
  readonly uploadPort: DriveUploadPort;
  readonly brandLogoUrl?: string;
}

export function EnterpriseAdminShell({ config, filesPort, sessionService, uploadPort, brandLogoUrl }: EnterpriseAdminShellProps) {
  const [signedIn, setSignedIn] = useState(() => sessionService.current() !== null);
  const [routeController] = useState(() => createH5RouteController(window));
  const tab = useSyncExternalStore(
    routeController.subscribe,
    routeController.getSnapshot,
    routeController.getSnapshot,
  );

  useEffect(() => {
    routeController.connect();
    return () => routeController.disconnect();
  }, [routeController]);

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
      <LoginPage
        sessionService={sessionService}
        brandName={brandName}
        {...(brandLogoUrl === undefined ? {} : { brandLogoUrl })}
        onSignedIn={() => setSignedIn(true)}
      />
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
        {tab === 'overview' ? <OverviewPage config={config} session={sessionService.current()} /> : null}
        {tab === 'components' ? <ComponentsPage /> : null}
        {tab === 'files' ? <FilesPage uploadPort={uploadPort} filesPort={filesPort} /> : null}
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
