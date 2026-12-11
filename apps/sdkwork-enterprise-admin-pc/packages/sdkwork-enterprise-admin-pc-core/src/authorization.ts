import type { ConsoleNavigationGroup, ConsolePageId } from './navigation.ts';

export interface ConsolePageAuthorization {
  readonly requiredPermission?: string;
  readonly anyOfPermissions?: readonly string[];
  readonly allOfPermissions?: readonly string[];
}

export interface ConsoleAuthorizationProjection {
  readonly revision: string;
  readonly permissionScopes: readonly string[];
}

const pageAuthorization: Readonly<Record<ConsolePageId, ConsolePageAuthorization>> = {
  overview: { anyOfPermissions: ['iam.organizations.read', 'agent.business.list', 'iam.enterprise_orders.read'] },
  workspace: { requiredPermission: 'iam:self' },
  accounts: { requiredPermission: 'iam.organizations.read' },
  'account-visibility': { requiredPermission: 'enterprise.settings.read' },
  'account-egress': { requiredPermission: 'iam:self' },
  roles: { requiredPermission: 'iam.roles.read' },
  seats: { requiredPermission: 'iam.enterprise_orders.read' },
  models: { requiredPermission: 'intelligence.models.read' },
  playbooks: { requiredPermission: 'agent.business.task.list' },
  skills: { requiredPermission: 'skills.marketplace.read' },
  suites: { requiredPermission: 'iam:self' },
  experts: { requiredPermission: 'ai.agents.read' },
  instructions: { requiredPermission: 'prompts.admin.templates.read' },
  connectors: { requiredPermission: 'mcp.admin.marketplace.read' },
  'knowledge-bases': { requiredPermission: 'knowledge.platform.manage' },
  memories: { allOfPermissions: ['memory.backend.spaces.read', 'memory.backend.records.read'] },
  'buddy-apps': { requiredPermission: 'iam:self' },
  agents: { requiredPermission: 'agent.business.list' },
  observability: { requiredPermission: 'log.tenant.read' },
  'client-capabilities': { requiredPermission: 'iam:self' },
  'client-customization': { requiredPermission: 'enterprise.settings.read' },
  'client-landing': { requiredPermission: 'enterprise.settings.read' },
  'client-assistant': { requiredPermission: 'enterprise.settings.read' },
  'client-sharing': { requiredPermission: 'enterprise.settings.read' },
  'client-packaging': { requiredPermission: 'enterprise.settings.read' },
  'client-features': { requiredPermission: 'enterprise.settings.read' },
  'client-downloads': { requiredPermission: 'appstore.releases.read' },
  subscription: { requiredPermission: 'iam.enterprise_orders.read' },
  'member-usage': { requiredPermission: 'ai.agents.read' },
  'organization-usage': { requiredPermission: 'ai.agents.read' },
  'application-usage': { requiredPermission: 'ai.agents.read' },
  'usage-details': { requiredPermission: 'ai.agents.read' },
  analytics: { requiredPermission: 'ai.agents.read' },
  'analytics-details': { requiredPermission: 'ai.agents.read' },
  'admin-logs': { requiredPermission: 'iam.audit_events.read' },
  'conversation-logs': { requiredPermission: 'agent.business.session.list' },
  security: { requiredPermission: 'enterprise.settings.read' },
  'client-security': { requiredPermission: 'enterprise.settings.read' },
  'company-info': { requiredPermission: 'enterprise.settings.read' },
  appearance: { requiredPermission: 'iam:self' },
  proxy: { requiredPermission: 'enterprise.settings.read' },
  network: { requiredPermission: 'enterprise.settings.read' },
  metering: { requiredPermission: 'enterprise.settings.read' },
  'open-platform': { anyOfPermissions: ['iam.oauth.read', 'iam.api_keys.read'] },
  orders: { requiredPermission: 'iam.enterprise_orders.read' },
  commerce: { anyOfPermissions: ['commerce.orders.read', 'commerce.accountValue.read', 'commerce.payments.attempts.read', 'commerce.memberships.read', 'commerce.marketing.read'] },
};

export function permissionMatches(granted: string, required: string): boolean {
  const normalizedGranted = granted.trim().toLowerCase();
  const normalizedRequired = required.trim().toLowerCase();
  if (normalizedGranted.length === 0 || normalizedRequired.length === 0) return false;
  if (normalizedGranted === '*' || normalizedGranted === normalizedRequired) return true;
  if (normalizedGranted.endsWith('.*')) {
    const prefix = normalizedGranted.slice(0, -2).replace(/\.$/, '');
    return normalizedRequired === prefix || normalizedRequired.startsWith(`${prefix}.`);
  }
  if (normalizedGranted.startsWith('*.')) {
    const action = normalizedGranted.slice(2).replace(/^\./, '');
    return normalizedRequired.endsWith(action) && normalizedRequired.split('.').at(-1) === action;
  }
  return false;
}

export function hasConsolePermission(
  projection: ConsoleAuthorizationProjection | null,
  requirement: ConsolePageAuthorization | undefined,
): boolean {
  if (projection === null || requirement === undefined) return false;
  if (requirement.requiredPermission !== undefined) {
    return projection.permissionScopes.some((scope) => permissionMatches(scope, requirement.requiredPermission!));
  }
  if (requirement.allOfPermissions !== undefined) {
    return requirement.allOfPermissions.every((required) =>
      projection.permissionScopes.some((scope) => permissionMatches(scope, required)),
    );
  }
  return requirement.anyOfPermissions?.some((required) =>
    projection.permissionScopes.some((scope) => permissionMatches(scope, required)),
  ) ?? false;
}

export function isConsolePageAuthorized(
  projection: ConsoleAuthorizationProjection | null,
  pageId: ConsolePageId,
): boolean {
  return hasConsolePermission(projection, pageAuthorization[pageId]);
}

export function filterAuthorizedConsoleNavigation(
  groups: readonly ConsoleNavigationGroup[],
  projection: ConsoleAuthorizationProjection | null,
): readonly ConsoleNavigationGroup[] {
  return groups.flatMap((group) => {
    const children = group.children.filter((entry) => isConsolePageAuthorized(projection, entry.id));
    if (children.length === 0) return [];
    return [{ ...group, children }];
  });
}

export function createConsoleAuthorizationProjection(
  revision: string,
  permissionScopes: readonly string[],
): ConsoleAuthorizationProjection {
  return { revision, permissionScopes: [...new Set(permissionScopes)] };
}
