import { useId, useRef, useState, type KeyboardEvent } from 'react';
import type { EnterpriseAdminIamService, IamRole } from '../services/enterpriseAdminIamService.ts';
import type { IamLocale, RoleNotice, RolesMessages } from '../i18n.ts';
import { RoleMembersPanel } from './RoleMembersPanel.tsx';
import { RolePermissionsPanel } from './RolePermissionsPanel.tsx';
import { RoleResourcesPanel } from './RoleResourcesPanel.tsx';
import { nextRoleWorkspaceTab, ROLE_WORKSPACE_TABS, type RoleActionPermissions, type RoleNavigationLabels, type RolePanelError, type RoleWorkspaceTab } from './roleWorkspaceModel.ts';

export type { RoleWorkspaceTab } from './roleWorkspaceModel.ts';

interface RoleWorkspaceProps {
  readonly role: IamRole;
  readonly service: EnterpriseAdminIamService;
  readonly messages: RolesMessages;
  readonly locale: IamLocale;
  readonly permissions: RoleActionPermissions;
  readonly activeTab: RoleWorkspaceTab;
  readonly onTabChange: (tab: RoleWorkspaceTab) => void;
  readonly navigationLabels?: RoleNavigationLabels;
  readonly onAuthorizationChange?: () => void;
  readonly onNotice: (notice: RoleNotice) => void;
  readonly onError: (error: RolePanelError) => void;
}

export function RoleWorkspace({ role, service, messages, locale, permissions, activeTab, onTabChange, navigationLabels, onAuthorizationChange, onNotice, onError }: RoleWorkspaceProps) {
  const id = useId();
  const tabs = useRef<HTMLDivElement>(null);
  const [visitedTabs, setVisitedTabs] = useState<ReadonlySet<RoleWorkspaceTab>>(() => new Set([activeTab]));
  const [authorizationRevision, setAuthorizationRevision] = useState(0);
  const refreshAuthorization = (): void => {
    setAuthorizationRevision((value) => value + 1);
    onAuthorizationChange?.();
  };
  const selectTab = (tab: RoleWorkspaceTab): void => {
    setVisitedTabs((current) => current.has(tab) ? current : new Set([...current, tab]));
    onTabChange(tab);
  };
  const tabsConfig = [
    { value: 'members', label: messages.membersTab },
    { value: 'resources', label: messages.resourcesTab },
    { value: 'permissions', label: messages.permissionsTab },
  ] as const;

  const handleKeys = (event: KeyboardEvent<HTMLDivElement>): void => {
    const next = nextRoleWorkspaceTab(activeTab, event.key);
    if (next === null) return;
    event.preventDefault();
    selectTab(next);
    tabs.current?.querySelectorAll<HTMLButtonElement>('[role="tab"]')[ROLE_WORKSPACE_TABS.indexOf(next)]?.focus();
  };

  return (
    <section className="ea-panel ea-table-panel ea-role-workspace" aria-label={role.name}>
      <header className="ea-role-workspace-header">
        <div><div className="ea-role-members-meta"><h3>{role.name}</h3><span className={`ea-status-badge is-${role.status === 'disabled' ? 'inactive' : 'active'}`}><i />{role.status === 'disabled' ? messages.disabled : messages.active}</span></div><p className="ea-role-member-code">{role.code}</p></div>
        <div className="ea-role-tabs" role="tablist" aria-label={messages.roleConfiguration} ref={tabs} onKeyDown={handleKeys}>
          {tabsConfig.map((tab) => <button key={tab.value} id={`${id}-${tab.value}-tab`} type="button" role="tab" aria-selected={activeTab === tab.value} aria-controls={`${id}-${tab.value}-panel`} tabIndex={activeTab === tab.value ? 0 : -1} onClick={() => selectTab(tab.value)}>{tab.label}</button>)}
        </div>
      </header>
      <div key={role.id} className="ea-role-workspace-content">
        {tabsConfig.map((tab) => <div key={tab.value} id={`${id}-${tab.value}-panel`} role="tabpanel" aria-labelledby={`${id}-${tab.value}-tab`} hidden={activeTab !== tab.value} className="ea-role-tabpanel">
          {visitedTabs.has(tab.value) && (tab.value === 'members' ? <RoleMembersPanel role={role} service={service} locale={locale} permissions={permissions} onAuthorizationChange={refreshAuthorization} onNotice={onNotice} onError={onError} />
            : tab.value === 'resources' ? <RoleResourcesPanel role={role} service={service} locale={locale} permissions={permissions} authorizationRevision={authorizationRevision} onAuthorizationChange={refreshAuthorization} onNotice={onNotice} onError={onError} />
              : <RolePermissionsPanel role={role} service={service} locale={locale} permissions={permissions} authorizationRevision={authorizationRevision} {...(navigationLabels === undefined ? {} : { navigationLabels })} onAuthorizationChange={refreshAuthorization} onNotice={onNotice} onError={onError} />)}
        </div>)}
      </div>
    </section>
  );
}
