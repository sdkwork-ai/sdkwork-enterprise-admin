import type { WorkspaceSectionId } from '@sdkwork/enterprise-admin-pc-core';
import { workspaceNavigation } from '@sdkwork/enterprise-admin-pc-core';
import type { ReactNode } from 'react';

export interface EnterpriseAdminShellProps {
  readonly activeSection: WorkspaceSectionId;
  readonly profile: string;
  readonly environment: string;
  readonly sessionAuthenticated: boolean;
  readonly onNavigate: (section: WorkspaceSectionId) => void;
  readonly children: ReactNode;
}

export function EnterpriseAdminShell({
  activeSection,
  profile,
  environment,
  sessionAuthenticated,
  onNavigate,
  children,
}: EnterpriseAdminShellProps) {
  const activeItem = workspaceNavigation.find((item) => item.id === activeSection) ?? workspaceNavigation[0];

  return (
    <div className="ea-app">
      <a className="ea-skip-link" href="#main-content">Skip to content</a>
      <aside className="ea-sidebar" aria-label="Workspace navigation">
        <div className="ea-brand">
          <span className="ea-brand-mark" aria-hidden="true">EA</span>
          <span className="ea-brand-copy">
            <strong>SDKWork</strong>
            <span>Enterprise Admin</span>
          </span>
        </div>

        <nav className="ea-nav">
          <p className="ea-nav-label">Workspace</p>
          {workspaceNavigation.map((item) => (
            <button
              key={item.id}
              type="button"
              className="ea-nav-item"
              aria-current={activeSection === item.id ? 'page' : undefined}
              onClick={() => onNavigate(item.id)}
            >
              <span className="ea-nav-icon" aria-hidden="true">{navigationIcon(item.id)}</span>
              <span>
                <strong>{item.label}</strong>
                <small>{item.description}</small>
              </span>
            </button>
          ))}
        </nav>

        <div className="ea-sidebar-footer">
          <span className="ea-footer-dot" aria-hidden="true" />
          <div>
            <strong>{profile}</strong>
            <span>{environment} environment</span>
          </div>
        </div>
      </aside>

      <div className="ea-workspace">
        <header className="ea-topbar">
          <div>
            <p className="ea-breadcrumb">SDKWork / Enterprise / {activeItem?.label ?? 'Workspace'}</p>
            <h1>{activeItem?.label ?? 'Workspace'}</h1>
          </div>
          <div className="ea-topbar-meta">
            <span className="ea-environment-badge">{environment}</span>
            <span className={`ea-session-badge${sessionAuthenticated ? ' is-authenticated' : ''}`}>
              <span aria-hidden="true" />
              {sessionAuthenticated ? 'Authenticated' : 'Session not started'}
            </span>
          </div>
        </header>
        <main id="main-content" className="ea-content" tabIndex={-1}>
          {children}
        </main>
      </div>
    </div>
  );
}

function navigationIcon(section: WorkspaceSectionId): string {
  switch (section) {
    case 'overview':
      return '◫';
    case 'components':
      return '◇';
    case 'files':
      return '⇧';
  }
}
