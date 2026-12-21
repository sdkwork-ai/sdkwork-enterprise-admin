import { useId, useRef, useState, type KeyboardEvent } from 'react';
import type { OrganizationPort } from '@sdkwork/enterprise-admin-pc-core';
import { isStandardIamRole, localizedRoleName, type EnterpriseAdminIamService, type IamRole } from '../services/enterpriseAdminIamService.ts';
import { localizedText, type IamLocale, type RoleNotice, type RolesMessages } from '../i18n.ts';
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
  /** Department directory for role-member scope pickers (seat administrator). */
  readonly organizationPort?: OrganizationPort;
  /** Verified ORGANIZATION session's organization; pins role bindings to it. */
  readonly sessionOrganizationId?: string | null;
  readonly sessionLoginScope?: 'TENANT' | 'ORGANIZATION';
  readonly onTabChange: (tab: RoleWorkspaceTab) => void;
  readonly navigationLabels?: RoleNavigationLabels;
  readonly onAuthorizationChange?: () => void;
  readonly onNotice: (notice: RoleNotice) => void;
  readonly onError: (error: RolePanelError) => void;
}

export function RoleWorkspace({ role, service, messages, locale, permissions, activeTab, organizationPort, sessionOrganizationId, sessionLoginScope, onTabChange, navigationLabels, onAuthorizationChange, onNotice, onError }: RoleWorkspaceProps) {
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
    { value: 'permissions', label: messages.permissionsTab },
    { value: 'resources', label: messages.resourcesTab },
    { value: 'members', label: messages.membersTab },
  ] as const;
  const roleName = localizedRoleName(role, locale);
  const roleDescription = localizedText(role.descriptions, locale);
  const standard = isStandardIamRole(role);

  const handleKeys = (event: KeyboardEvent<HTMLDivElement>): void => {
    const next = nextRoleWorkspaceTab(activeTab, event.key);
    if (next === null) return;
    event.preventDefault();
    selectTab(next);
    tabs.current?.querySelectorAll<HTMLButtonElement>('[role="tab"]')[ROLE_WORKSPACE_TABS.indexOf(next)]?.focus();
  };

  return (
    <section className="ea-panel ea-table-panel ea-role-workspace" aria-label={roleName}>
      <header className="ea-role-workspace-header">
        <div className="ea-role-workspace-context">
          <span className="ea-role-workspace-avatar" aria-hidden="true">{roleName.slice(0, 1).toUpperCase()}</span>
          <div className="ea-role-workspace-identity">
            <div className="ea-role-workspace-title">
              <h2>{roleName}</h2>
              <span className={`ea-status-badge is-${role.status === 'disabled' ? 'inactive' : 'active'}`}><i />{role.status === 'disabled' ? messages.disabled : messages.active}</span>
              <span className="ea-status-badge">{standard ? messages.standard : messages.custom}</span>
            </div>
            <p className="ea-role-workspace-code">{role.code}</p>
            {roleDescription.length > 0 ? <p className="ea-role-workspace-description">{roleDescription}</p> : null}
          </div>
        </div>
        <div className="ea-role-tabs" role="tablist" aria-label={messages.roleConfiguration} ref={tabs} onKeyDown={handleKeys}>
          {tabsConfig.map((tab) => <button key={tab.value} id={`${id}-${tab.value}-tab`} type="button" role="tab" aria-selected={activeTab === tab.value} aria-controls={`${id}-${tab.value}-panel`} tabIndex={activeTab === tab.value ? 0 : -1} onClick={() => selectTab(tab.value)}>{tab.label}</button>)}
        </div>
      </header>
      <div key={role.id} className="ea-role-workspace-content">
        {tabsConfig.map((tab) => <div key={tab.value} id={`${id}-${tab.value}-panel`} role="tabpanel" aria-labelledby={`${id}-${tab.value}-tab`} hidden={activeTab !== tab.value} className="ea-role-tabpanel">
          {visitedTabs.has(tab.value) && (tab.value === 'members' ? <RoleMembersPanel role={role} service={service} locale={locale} permissions={permissions} {...(organizationPort !== undefined ? { organizationPort } : {})} {...(sessionOrganizationId !== undefined ? { sessionOrganizationId } : {})} {...(sessionLoginScope !== undefined ? { sessionLoginScope } : {})} onAuthorizationChange={refreshAuthorization} onNotice={onNotice} onError={onError} />
            : tab.value === 'resources' ? <RoleResourcesPanel role={role} service={service} locale={locale} permissions={permissions} authorizationRevision={authorizationRevision} onAuthorizationChange={refreshAuthorization} onNotice={onNotice} onError={onError} />
              : <RolePermissionsPanel role={role} service={service} locale={locale} permissions={permissions} authorizationRevision={authorizationRevision} {...(navigationLabels === undefined ? {} : { navigationLabels })} onAuthorizationChange={refreshAuthorization} onNotice={onNotice} onError={onError} />)}
        </div>)}
      </div>
    </section>
  );
}
