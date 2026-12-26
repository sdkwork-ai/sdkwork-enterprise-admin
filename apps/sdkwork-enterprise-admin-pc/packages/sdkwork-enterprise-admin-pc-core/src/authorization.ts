import {
  consoleNavigation,
  resolveConsolePageId,
  type ConsoleNavigationGroup,
  type ConsoleNavigationItem,
  type ConsolePageId,
} from './navigation.ts';

export interface ConsolePageAuthorization {
  readonly requiredPermission?: string;
  readonly anyOfPermissions?: readonly string[];
  readonly allOfPermissions?: readonly string[];
}

export interface ConsoleAuthorizationProjection {
  readonly revision: string;
  readonly permissionScopes: readonly string[];
  /**
   * Effective role menu-visibility policy resolved by the IAM session
   * (org/role authoritative). Absent on older sessions; consumers fall back
   * to the personal preference policy merge result.
   */
  readonly menuVisibility?: ConsoleMenuVisibilityPolicy;
}

/**
 * Page → required-permission authority for the console. Every dotted code here
 * (except the `iam:self` bootstrap session scope) MUST exist in the federated
 * IAM permission catalog or its owning module's backend contract; the core
 * alignment test (`tests/permissionCatalog.test.mjs`) enforces that against a
 * reviewed snapshot.
 */
export const consolePageAuthorization: Readonly<Record<ConsolePageId, ConsolePageAuthorization>> = {
  overview: { anyOfPermissions: ['iam.organizations.read', 'agent.business.list', 'iam.enterprise_orders.read'] },
  workspace: { requiredPermission: 'iam:self' },
  accounts: { requiredPermission: 'iam.organizations.read' },
  'account-visibility': { requiredPermission: 'enterprise.settings.read' },
  'account-egress': { requiredPermission: 'iam:self' },
  roles: { requiredPermission: 'iam.roles.read' },
  // Token Plan enterprise subscriptions and seats are owned by membership.
  // IAM application-order permission is a different product and must not
  // reveal the commercial team-seat entry.
  // Commercial team seats are membership-owned and independently exportable.
  // Only the dedicated seat permissions open the management page; the generic
  // membership read, IAM application-order permissions and purchase rights do
  // not imply seat management eligibility.
  seats: {
    anyOfPermissions: [
      'commerce.memberships.seats.read',
      'commerce.memberships.seats.export',
    ],
  },
  models: { requiredPermission: 'intelligence.models.read' },
  playbooks: { requiredPermission: 'agent.business.task.list' },
  skills: { requiredPermission: 'skills.marketplace.read' },
  plugins: { requiredPermission: 'plugins.admin.plugin.read' },
  suites: { requiredPermission: 'iam:self' },
  experts: { requiredPermission: 'ai.agents.read' },
  instructions: { requiredPermission: 'prompts.admin.templates.read' },
  connectors: { requiredPermission: 'mcp.admin.marketplace.read' },
  // Read-only enterprise lane listing: enterprise administrators hold the
  // fine-grained `knowledge.spaces.read` permission (the backend scopes rows
  // to the caller's organization), while platform operators keep access via
  // `knowledge.platform.manage`.
  'knowledge-bases': { anyOfPermissions: ['knowledge.spaces.read', 'knowledge.platform.manage'] },
  memories: { allOfPermissions: ['memory.backend.spaces.read', 'memory.backend.records.read'] },
  'apps': { requiredPermission: 'appstore.listings.admin.read' },
  'app-center': { requiredPermission: 'deploy.apps.read' },
  'oauth-official-accounts': { requiredPermission: 'iam:self' },
  'oauth-mini-program-accounts': { requiredPermission: 'iam:self' },
  agents: { requiredPermission: 'agent.business.list' },
  observability: { requiredPermission: 'log.tenant.read' },
  'client-capabilities': { requiredPermission: 'iam:self' },
  'client-customization': { requiredPermission: 'enterprise.settings.read' },
  'client-landing': { requiredPermission: 'enterprise.settings.read' },
  'client-assistant': { requiredPermission: 'enterprise.settings.read' },
  'client-sharing': { requiredPermission: 'enterprise.settings.read' },
  'client-packaging': { requiredPermission: 'enterprise.settings.read' },
  'client-features': { requiredPermission: 'enterprise.settings.read' },
  'client-downloads': { requiredPermission: 'appstore.listings.admin.read' },
  subscription: { requiredPermission: 'commerce.memberships.read' },
  'member-usage': { requiredPermission: 'ai.agents.read' },
  'organization-usage': { requiredPermission: 'ai.agents.read' },
  'application-usage': { requiredPermission: 'ai.agents.read' },
  'usage-details': { requiredPermission: 'ai.agents.read' },
  analytics: { requiredPermission: 'ai.agents.read' },
  'analytics-details': { requiredPermission: 'ai.agents.read' },
  'admin-logs': { requiredPermission: 'iam.audit_events.read' },
  'conversation-logs': { requiredPermission: 'agent.business.session.list' },
  'session-management': { requiredPermission: 'agent.business.session.list' },
  security: { requiredPermission: 'enterprise.settings.read' },
  'client-security': { requiredPermission: 'enterprise.settings.read' },
  'company-info': { requiredPermission: 'enterprise.settings.read' },
  appearance: { requiredPermission: 'iam:self' },
  proxy: { requiredPermission: 'enterprise.settings.read' },
  network: { requiredPermission: 'enterprise.settings.read' },
  metering: { requiredPermission: 'enterprise.settings.read' },
  'open-platform': { anyOfPermissions: ['iam.oauth.read', 'iam.api_keys.read'] },
  orders: { requiredPermission: 'iam.enterprise_orders.read' },
  'payment-config': { requiredPermission: 'commerce.payments.provider_accounts.read' },
  commerce: { anyOfPermissions: ['commerce.orders.read', 'commerce.accountValue.read', 'commerce.payments.attempts.read', 'commerce.memberships.read', 'commerce.marketing.read'] },
};

/**
 * Reviewed catalog permissions consumed by a capability-gated console surface
 * but deliberately never a standalone page-entry grant.
 *
 * `seats.manage` gates mutations on the seat page, while the page itself needs
 * seat read (directory/policy) or export (server CSV panel); admitting a
 * manage-only session would only render an honest read-required dead end.
 */
export const consoleCapabilityPermissionCodes = [
  'commerce.memberships.seats.manage',
] as const;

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
  return hasConsolePermission(projection, consolePageAuthorization[pageId]);
}

/**
 * Presentation state of a console page for the current account:
 * - `allowed`: the account holds the page permission; the page opens normally.
 * - `locked`: the account lacks the page permission, but the menu entry stays
 *   visible (locked affordance); activating it renders the access-denied state.
 * - `hidden`: a visibility policy hides the entry; the page never renders and
 *   a direct URL still lands on the access-denied state.
 *
 * Menu visibility is presentation only — backend authorization in the owning
 * module remains authoritative for every data operation.
 */
export type ConsolePageAccess = 'allowed' | 'locked' | 'hidden';

/** Presentation fallback for pages without an explicit policy override. */
export type ConsoleMenuVisibility = 'locked' | 'hidden';

export interface ConsoleMenuVisibilityPolicy {
  /** Visibility applied when no page/group override matches. */
  readonly defaultVisibility: ConsoleMenuVisibility;
  /** Page-level overrides; take precedence over group overrides. */
  readonly pages?: Readonly<Partial<Record<ConsolePageId, ConsoleMenuVisibility>>>;
  /** Navigation-group-level overrides (group id from `consoleNavigation`). */
  readonly groups?: Readonly<Partial<Record<string, ConsoleMenuVisibility>>>;
}

/** Default policy: every unauthorized page stays discoverable but locked. */
export const DEFAULT_CONSOLE_MENU_VISIBILITY_POLICY: ConsoleMenuVisibilityPolicy = {
  defaultVisibility: 'locked',
};

/**
 * Pages withdrawn from the console menu by product decision. The page id,
 * route, and registry entry stay declared (the page/SDK matrix and registry
 * coverage contracts still track them), but menu presentation is
 * hard-hidden: no role or personal menu-visibility policy can unhide them,
 * and a direct URL lands on the access-denied state. `suites` has no owning
 * module (confirmed no-owner in the page/SDK matrix); its menu entry is
 * hidden until an owning module publishes a contract. `agents` is hidden by
 * product decision (2026-12-26) while its route and SDK wiring stay declared.
 */
export const CONSOLE_MENU_HIDDEN_PAGE_IDS: ReadonlySet<ConsolePageId> = new Set<ConsolePageId>(['suites', 'agents']);

const consolePageGroupIds: ReadonlyMap<ConsolePageId, string> = new Map(
  consoleNavigation.flatMap((group) => group.children.map((entry) => [entry.id, group.id] as const)),
);

function resolvePolicyVisibility(
  pageId: ConsolePageId,
  policy: ConsoleMenuVisibilityPolicy,
): ConsoleMenuVisibility {
  return policy.pages?.[pageId]
    ?? policy.groups?.[consolePageGroupIds.get(pageId) ?? '']
    ?? policy.defaultVisibility;
}

/**
 * Resolves the three-state menu access for one page. A `hidden` policy entry
 * always wins (even over a granted permission); otherwise the permission
 * projection decides between `allowed` and `locked`. Fail-closed: a missing
 * projection resolves to `locked` (never `allowed`).
 */
export function resolveConsolePageAccess(
  projection: ConsoleAuthorizationProjection | null,
  pageId: ConsolePageId,
  policy: ConsoleMenuVisibilityPolicy = DEFAULT_CONSOLE_MENU_VISIBILITY_POLICY,
): ConsolePageAccess {
  // Product-hidden pages stay hidden regardless of permission or policy.
  if (CONSOLE_MENU_HIDDEN_PAGE_IDS.has(pageId)) return 'hidden';
  if (resolvePolicyVisibility(pageId, policy) === 'hidden') return 'hidden';
  return isConsolePageAuthorized(projection, pageId) ? 'allowed' : 'locked';
}

export interface ResolvedConsoleNavigationEntry {
  readonly entry: ConsoleNavigationItem;
  readonly access: ConsolePageAccess;
}

export interface ResolvedConsoleNavigationGroup {
  readonly group: ConsoleNavigationGroup;
  readonly entries: readonly ResolvedConsoleNavigationEntry[];
}

/**
 * Annotates navigation groups with per-entry access, dropping `hidden`
 * entries and groups left with nothing visible. The single source for
 * sidebar, command palette, and role menu previews so every surface agrees.
 */
export function resolveConsoleNavigationVisibility(
  groups: readonly ConsoleNavigationGroup[],
  projection: ConsoleAuthorizationProjection | null,
  policy: ConsoleMenuVisibilityPolicy = DEFAULT_CONSOLE_MENU_VISIBILITY_POLICY,
): readonly ResolvedConsoleNavigationGroup[] {
  return groups.flatMap((group) => {
    const entries = group.children.flatMap((entry) => {
      const access = resolveConsolePageAccess(projection, entry.id, policy);
      return access === 'hidden' ? [] : [{ entry, access }];
    });
    return entries.length === 0 ? [] : [{ group, entries }];
  });
}

const menuVisibilityValues: ReadonlySet<string> = new Set(['locked', 'hidden']);
const navigationGroupIds: ReadonlySet<string> = new Set(consoleNavigation.map((group) => group.id));

function normalizeVisibilityOverrides<T extends string>(
  value: unknown,
  isValidKey: (key: string) => key is T,
): Partial<Record<T, ConsoleMenuVisibility>> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return {};
  const normalized: Partial<Record<T, ConsoleMenuVisibility>> = {};
  for (const [key, entry] of Object.entries(value)) {
    if (!isValidKey(key) || typeof entry !== 'string' || !menuVisibilityValues.has(entry)) continue;
    normalized[key] = entry as ConsoleMenuVisibility;
  }
  return normalized;
}

/**
 * Sanitizes an untrusted persisted menu-visibility value (e.g. loaded from a
 * preferences entry) into a typed policy. Unknown pages/groups and unknown
 * visibility values are dropped; anything unrecognized falls back to the
 * default policy (`locked`), never to a permission-granting state.
 */
export function normalizeConsoleMenuVisibilityPolicy(value: unknown): ConsoleMenuVisibilityPolicy {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return DEFAULT_CONSOLE_MENU_VISIBILITY_POLICY;
  }
  const record = value as Readonly<Record<string, unknown>>;
  const candidate = isRecord(record.menuVisibility) ? record.menuVisibility : record;
  return {
    defaultVisibility: candidate.defaultVisibility === 'hidden' ? 'hidden' : 'locked',
    pages: normalizePageVisibilityOverrides(candidate.pages),
    groups: normalizeVisibilityOverrides<string>(candidate.groups, (key): key is string => navigationGroupIds.has(key)),
  };
}

/** Canonicalizes legacy page-id aliases so a persisted override survives a rename. */
function normalizePageVisibilityOverrides(value: unknown): Partial<Record<ConsolePageId, ConsoleMenuVisibility>> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return {};
  const normalized: Partial<Record<ConsolePageId, ConsoleMenuVisibility>> = {};
  for (const [key, entry] of Object.entries(value)) {
    const pageId = resolveConsolePageId(key);
    if (pageId === null || typeof entry !== 'string' || !menuVisibilityValues.has(entry)) continue;
    normalized[pageId] = entry as ConsoleMenuVisibility;
  }
  return normalized;
}

function isRecord(value: unknown): value is Readonly<Record<string, unknown>> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export type ConsoleMenuVisibilityStatus = 'loading' | 'ready' | 'error';
export type ConsoleMenuVisibilityErrorCode = 'UNAVAILABLE' | 'NETWORK' | 'SERVER' | 'VALIDATION' | 'PERMISSION';

/**
 * Runtime controller for the effective menu-visibility policy, supplied by the
 * composition root (backed by the settings preferences service). The editor
 * surface (personal workspace) mutates through `update`; rendering surfaces
 * only read `policy`.
 */
export interface ConsoleMenuVisibilityController {
  readonly status: ConsoleMenuVisibilityStatus;
  readonly errorCode: ConsoleMenuVisibilityErrorCode | null;
  readonly policy: ConsoleMenuVisibilityPolicy;
  readonly saving: boolean;
  readonly retry: () => void;
  readonly update: (policy: ConsoleMenuVisibilityPolicy) => Promise<boolean>;
}

export function filterAuthorizedConsoleNavigation(
  groups: readonly ConsoleNavigationGroup[],
  projection: ConsoleAuthorizationProjection | null,
): readonly ConsoleNavigationGroup[] {
  return groups.flatMap((group) => {
    // Menu-hidden pages never surface, even when the caller is authorized.
    const children = group.children.filter((entry) => !CONSOLE_MENU_HIDDEN_PAGE_IDS.has(entry.id) && isConsolePageAuthorized(projection, entry.id));
    if (children.length === 0) return [];
    return [{ ...group, children }];
  });
}

export function createConsoleAuthorizationProjection(
  revision: string,
  permissionScopes: readonly string[],
  menuVisibility?: ConsoleMenuVisibilityPolicy,
): ConsoleAuthorizationProjection {
  return {
    revision,
    permissionScopes: [...new Set(permissionScopes)],
    ...(menuVisibility === undefined ? {} : { menuVisibility }),
  };
}

/**
 * Merges the IAM session's role menu policy (organizational intent) with the
 * caller's personal presentation preference into the effective policy:
 * - a role-policy `hidden` entry is hard: the personal preference cannot
 *   unhide it;
 * - otherwise the personal entry (page/group) wins, so a member may hide
 *   locked entries for themselves;
 * - the default is `hidden` when either layer hides by default, else
 *   `locked`.
 * With no role policy the personal policy applies unchanged.
 */
export function mergeConsoleMenuVisibilityPolicies(
  rolePolicy: ConsoleMenuVisibilityPolicy | undefined,
  personalPolicy: ConsoleMenuVisibilityPolicy,
): ConsoleMenuVisibilityPolicy {
  if (rolePolicy === undefined) return personalPolicy;
  const mergeOverrides = (
    roleOverrides: Readonly<Partial<Record<string, ConsoleMenuVisibility>>> | undefined,
    personalOverrides: Readonly<Partial<Record<string, ConsoleMenuVisibility>>> | undefined,
  ): Partial<Record<string, ConsoleMenuVisibility>> => {
    const merged: Partial<Record<string, ConsoleMenuVisibility>> = { ...roleOverrides };
    for (const [key, value] of Object.entries(personalOverrides ?? {})) {
      if (value === undefined) continue;
      if (merged[key] === 'hidden') continue;
      if (value !== undefined) merged[key] = value;
    }
    return merged;
  };
  return {
    defaultVisibility: personalPolicy.defaultVisibility === 'hidden' || rolePolicy.defaultVisibility === 'hidden'
      ? 'hidden'
      : 'locked',
    pages: mergeOverrides(rolePolicy.pages, personalPolicy.pages),
    groups: mergeOverrides(rolePolicy.groups, personalPolicy.groups),
  };
}
