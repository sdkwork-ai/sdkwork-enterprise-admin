export type ConsolePageId =
  | 'overview'
  | 'workspace'
  | 'accounts'
  | 'account-visibility'
  | 'account-egress'
  | 'roles'
  | 'seats'
  | 'models'
  | 'playbooks'
  | 'skills'
  | 'plugins'
  | 'suites'
  | 'experts'
  | 'instructions'
  | 'connectors'
  | 'knowledge-bases'
  | 'memories'
  | 'apps'
  | 'app-center'
  | 'oauth-official-accounts'
  | 'oauth-mini-program-accounts'
  | 'agents'
  | 'observability'
  | 'client-capabilities'
  | 'client-customization'
  | 'client-landing'
  | 'client-assistant'
  | 'client-sharing'
  | 'client-packaging'
  | 'client-features'
  | 'client-downloads'
  | 'subscription'
  | 'member-usage'
  | 'organization-usage'
  | 'application-usage'
  | 'usage-details'
  | 'analytics'
  | 'analytics-details'
  | 'admin-logs'
  | 'conversation-logs'
  | 'session-management'
  | 'security'
  | 'client-security'
  | 'company-info'
  | 'appearance'
  | 'proxy'
  | 'network'
  | 'metering'
  | 'open-platform'
  | 'orders'
  | 'payment-config'
  | 'commerce';

export type ConsoleIconId =
  | 'overview'
  | 'accounts'
  | 'roles'
  | 'seats'
  | 'ai-resources'
  | 'agents'
  | 'observability'
  | 'client-config'
  | 'client-download'
  | 'subscription'
  | 'analytics'
  | 'logs'
  | 'security'
  | 'settings'
  | 'open-platform'
  | 'development'
  | 'orders';

export interface ConsoleNavigationItem {
  readonly id: ConsolePageId;
  readonly label: string;
  readonly description: string;
  readonly keywords: readonly string[];
}

export interface ConsoleNavigationGroup {
  readonly id: string;
  readonly label: string;
  readonly icon: ConsoleIconId;
  readonly pageId?: ConsolePageId;
  readonly children: readonly ConsoleNavigationItem[];
}

export interface ResolvedConsoleNavigation {
  readonly group: ConsoleNavigationGroup;
  readonly item: ConsoleNavigationItem;
}

export interface ConsoleModule {
  readonly id: string;
  readonly label: string;
  readonly description: string;
  readonly icon: ConsoleIconId;
  readonly landingPage: ConsolePageId;
  readonly pageIds: readonly ConsolePageId[];
}

const item = (
  id: ConsolePageId,
  label: string,
  description: string,
  ...keywords: string[]
): ConsoleNavigationItem => ({ id, label, description, keywords });

/**
 * Canonical navigation topology with locale-neutral English fallback copy.
 *
 * This module owns page ids, group structure, icons, routing and search
 * keywords only. The shell resolves user-facing text from its
 * `src/i18n/<locale>/enterprise/shell/navigation.ts` catalogs; the English
 * defaults here are the documented fallback and must stay Han-free so a
 * non-i18n module never carries localized copy (see `I18N_SPEC.md` §1).
 */
export const consoleNavigation: readonly ConsoleNavigationGroup[] = [
  {
    id: 'overview',
    label: 'Organization overview',
    icon: 'overview',
    pageId: 'overview',
    children: [item('overview', 'Organization overview', 'Subscription, usage and product status', 'home', 'dashboard')],
  },
  {
    id: 'accounts',
    label: 'Members & accounts',
    icon: 'accounts',
    children: [
      item('accounts', 'Organization & members', 'Manage organization structure, departments and members', 'members', 'directory', 'department', 'organization'),
      item('account-visibility', 'Visibility settings', 'Configure directory visibility and rule priority', 'directory', 'department', 'member'),
      item('account-egress', 'Server egress IPs', 'View identity and data source allowlist addresses', 'SSO', 'IP', 'allowlist'),
    ],
  },
  {
    id: 'roles',
    label: 'Role management',
    icon: 'roles',
    pageId: 'roles',
    children: [item('roles', 'Role management', 'Manage administrator roles, permissions and department scope', 'permission', 'administrator')],
  },
  {
    id: 'seats',
    label: 'Seat management',
    icon: 'seats',
    pageId: 'seats',
    children: [item('seats', 'Seat management', 'Assign, reclaim and audit enterprise seats', 'license', 'licence', 'allocation')],
  },
  {
    id: 'ai-resources',
    label: 'AI resources',
    icon: 'ai-resources',
    children: [
      item('models', 'Model management', 'Connect, test and distribute enterprise models', 'model', 'provider', 'API'),
      item('skills', 'Skill management', 'Upload and distribute enterprise skills', 'skill'),
      item('plugins', 'Plugin management', 'Create and distribute enterprise plugins', 'plugin'),
      item('suites', 'Suite management', 'Combine and distribute capability suites', 'suite', 'plugin'),
      item('experts', 'Expert management', 'Manage enterprise experts and the built-in marketplace', 'expert', 'team'),
      item('connectors', 'Connector management', 'Securely connect external services and MCP', 'connector', 'MCP', 'OAuth'),
      item('apps', 'Application management', 'Manage published storefront applications and visibility', 'application', 'published', 'storefront', 'listing'),
      item('knowledge-bases', 'Knowledge bases', 'Govern enterprise knowledge spaces, sources and members', 'knowledge', 'space', 'source', 'OKF'),
      item('memories', 'Memories', 'Review enterprise memory spaces and records', 'memory', 'record', 'space'),
      item('instructions', 'Custom instructions', 'Configure reusable team prompt instructions', 'instruction', 'prompt'),
      item('playbooks', 'Automations', 'Scheduled agent tasks and run history', 'automation', 'schedule', 'task', 'workflow'),
    ],
  },
  {
    id: 'agents',
    label: 'Enterprise agents',
    icon: 'agents',
    pageId: 'agents',
    children: [item('agents', 'Enterprise agents', 'Create, publish and operate enterprise agents', 'Agent', 'Runtime')],
  },
  {
    id: 'observability',
    label: 'Observability',
    icon: 'observability',
    pageId: 'observability',
    children: [item('observability', 'Observability center', 'Track calls, performance, quality and cost', 'monitoring', 'Trace', 'metrics')],
  },
  {
    id: 'client-config',
    label: 'Client configuration',
    icon: 'client-config',
    children: [
      item('client-capabilities', 'Capabilities', 'Explore enterprise client configuration options', 'overview', 'introduction'),
      item('client-customization', 'Client customization', 'Configure navigation, branding and welcome copy', 'menu', 'brand'),
      item('client-landing', 'Default landing page', 'Set the default page after member sign-in', 'landing', 'home'),
      item('client-assistant', 'Assistant settings', 'Configure the default assistant and capabilities', 'assistant'),
      item('client-sharing', 'Sharing & collaboration', 'Manage external sharing and collaboration policies', 'sharing', 'collaboration'),
      item('client-packaging', 'Packaging & updates', 'Manage client packages and update policies', 'package', 'update', 'version'),
      item('client-features', 'Client features', 'Control feature access by member and version', 'feature', 'rollout'),
    ],
  },
  {
    id: 'client-downloads',
    label: 'Get the client',
    icon: 'client-download',
    pageId: 'client-downloads',
    children: [item('client-downloads', 'Get the client', 'Download clients and view deployment guidance', 'download', 'install', 'Windows', 'macOS')],
  },
  {
    id: 'subscription',
    label: 'Subscription & usage',
    icon: 'subscription',
    children: [
      item('subscription', 'Subscription management', 'View plans, validity periods and resource quotas', 'subscription', 'renewal', 'expansion'),
      item('member-usage', 'Member usage', 'View member Credit and feature usage', 'member', 'Credit'),
      item('organization-usage', 'Organization usage', 'Analyze resource consumption by organization', 'organization', 'department'),
      item('application-usage', 'Application usage', 'View resource usage rankings by application', 'application', 'ranking'),
      item('usage-details', 'Usage details', 'Query usage records with server-side filters and pagination; audited CSV export available', 'detail', 'export'),
    ],
  },
  {
    id: 'analytics',
    label: 'Analytics',
    icon: 'analytics',
    children: [
      item('analytics', 'Productivity dashboard', 'Understand enterprise AI adoption and productivity', 'dashboard', 'trend', 'productivity'),
      item('analytics-details', 'Detailed analytics', 'View statistics and dimensional breakdowns', 'detail', 'dimension'),
    ],
  },
  {
    id: 'logs',
    label: 'Logs',
    icon: 'logs',
    children: [
      item('admin-logs', 'Administrator logs', 'Audit administrator actions and changes', 'audit', 'action'),
      item('conversation-logs', 'Conversation logs', 'Search conversations and tool calls within authorized scope', 'conversation', 'session'),
      item('session-management', 'Session management', 'Browse member sessions and render professional message timelines', 'session', 'message', 'conversation', 'member'),
    ],
  },
  {
    id: 'security',
    label: 'Security center',
    icon: 'security',
    children: [
      item('security', 'General management', 'Manage security policies and risk controls', 'security', 'policy', 'risk'),
      item('client-security', 'Client security', 'Manage endpoints, watermarks and data protection', 'watermark', 'endpoint', 'DLP'),
    ],
  },
  {
    id: 'settings',
    label: 'Enterprise settings',
    icon: 'settings',
    children: [
      item('workspace', 'Personal workspace', 'Personalize favorites, recent pages and display density', 'personal', 'favorite', 'recent', 'workspace'),
      item('company-info', 'Company information', 'Maintain company profile and identity information', 'company', 'authentication'),
      item('appearance', 'Theme & appearance', 'Configure color mode, theme color and page background', 'theme', 'color', 'background'),
      item('proxy', 'Proxy settings', 'Configure proxies for external service access', 'proxy', 'Proxy'),
      item('network', 'Network settings', 'Manage access networks and private connections', 'network', 'private'),
      item('metering', 'Metering settings', 'Configure metering, billing and quota policies', 'metering', 'billing', 'quota'),
    ],
  },
  {
    id: 'open-platform',
    label: 'Open platform',
    icon: 'open-platform',
    pageId: 'open-platform',
    children: [item('open-platform', 'Custom applications', 'Manage custom apps, credentials and API permissions', 'application', 'API', 'credential')],
  },
  {
    id: 'development',
    label: 'Development management',
    icon: 'development',
    children: [
      item('app-center', 'Deployed applications', 'Manage organization-deployed applications and their payment account bindings', 'application', 'deployed', 'payment account', 'deployment'),
      item('oauth-official-accounts', 'Official accounts', 'Manage official account login authorization accounts (AppID / AppSecret)', 'oauth', 'official account', 'AppID', 'AppSecret', 'WeChat login'),
      item('oauth-mini-program-accounts', 'Mini programs', 'Manage mini program login authorization accounts (AppID / AppSecret)', 'oauth', 'mini program', 'AppID', 'AppSecret', 'WeChat login'),
      item('payment-config', 'Payment configuration', 'Configure enterprise payment accounts, credentials and connectivity', 'payment', 'provider account', 'credential', 'configuration'),
    ],
  },
  {
    id: 'orders',
    label: 'Order management',
    icon: 'orders',
    pageId: 'orders',
    children: [
      item('orders', 'Order management', 'View enterprise authorization orders and lifecycle events', 'order', 'authorization', 'enterprise'),
      item('commerce', 'Commerce and payments', 'Review product orders, payment attempts and refunds', 'commerce', 'payment', 'refund'),
    ],
  },
];

const navigationIndex = new Map<string, ResolvedConsoleNavigation>(
  consoleNavigation.flatMap((group) =>
    group.children.map((entry) => [entry.id, { group, item: entry }] as const),
  ),
);

export const defaultConsolePage: ConsolePageId = 'overview';

const homeConsoleModule: ConsoleModule = {
  id: 'home',
  label: 'Home',
  description: 'Organization overview and admin workspace',
  icon: 'overview',
  landingPage: defaultConsolePage,
  pageIds: consoleNavigation.flatMap((group) => group.children.map((entry) => entry.id)),
};

export const consoleModules: readonly ConsoleModule[] = [homeConsoleModule];

export function resolveConsoleModule(pageId: ConsolePageId): ConsoleModule {
  return consoleModules.find((module) => module.pageIds.includes(pageId)) ?? homeConsoleModule;
}

const overviewGroup = consoleNavigation.find((group) => group.id === 'overview') ?? {
  id: 'overview',
  label: 'Organization overview',
  icon: 'overview',
  pageId: defaultConsolePage,
  children: [],
} satisfies ConsoleNavigationGroup;

export function resolveConsoleNavigation(pageId: ConsolePageId): ResolvedConsoleNavigation {
  return navigationIndex.get(pageId) ?? {
    group: overviewGroup,
    item: overviewGroup.children[0] ?? {
      id: defaultConsolePage,
      label: overviewGroup.label,
      description: 'Subscription, usage and product status',
      keywords: [],
    },
  };
}

export function isConsolePageId(value: string): value is ConsolePageId {
  return navigationIndex.has(value);
}

/**
 * URL/persistence aliases kept after a page-id rename. They are read-only:
 * no alias is ever a `ConsolePageId`, so every consumer canonicalizes first.
 * `/buddy-apps` (the former published-applications route) lands on `/apps`.
 * `/oauth-accounts` predates the split of the former tabbed OAuth account
 * center into two menu pages; it lands on the official-account page, which
 * was the former default tab.
 */
const legacyConsolePageIdAliases: Readonly<Record<string, ConsolePageId>> = {
  'buddy-apps': 'apps',
  'oauth-accounts': 'oauth-official-accounts',
};

/**
 * Resolves a requested or persisted page id to its canonical page id, or
 * `null` when the value names no page. Unknown values stay unknown; callers
 * never coerce them to the default page on their own.
 */
export function resolveConsolePageId(value: string): ConsolePageId | null {
  const alias = legacyConsolePageIdAliases[value];
  if (alias !== undefined) return alias;
  return isConsolePageId(value) ? value : null;
}

export interface ConsoleRoute {
  readonly pageId: ConsolePageId;
  /** Agent detail segment (`/agents/{agentId}`) or expert editor segment (`/experts/editor/{agentId}`). */
  readonly agentId?: string;
  /** Memory-space segment of a memory detail route (`/memories/{spaceId}/{memoryId}`). */
  readonly memorySpaceId?: string;
  /** Memory-record segment of a memory detail route (`/memories/{spaceId}/{memoryId}`). */
  readonly memoryId?: string;
}

export function parseConsolePath(path: string): ConsolePageId {
  return parseConsoleRoute(path).pageId;
}

export function parseConsoleRoute(path: string): ConsoleRoute {
  const hashRouteIndex = path.indexOf('#/');
  const routePath = hashRouteIndex >= 0 ? path.slice(hashRouteIndex + 1) : path;
  const rawPath = routePath.split(/[?#]/u)[0] ?? '';
  const segments = rawPath.split('/').filter((segment) => segment.length > 0);
  const pageId = resolveConsolePageId(segments[0] ?? '');
  if (pageId === null) return { pageId: defaultConsolePage };
  if (pageId === 'agents') {
    const normalizedAgentId = segments[1]?.trim() ?? '';
    if (normalizedAgentId.length === 0) return { pageId };
    try {
      return { pageId, agentId: decodeURIComponent(normalizedAgentId) };
    } catch {
      return { pageId: defaultConsolePage };
    }
  }
  if (pageId === 'experts') {
    if (segments[1] !== 'editor') return { pageId };
    const normalizedExpertAgentId = segments[2]?.trim() ?? '';
    if (normalizedExpertAgentId.length === 0) return { pageId };
    try {
      return { pageId, agentId: decodeURIComponent(normalizedExpertAgentId) };
    } catch {
      return { pageId: defaultConsolePage };
    }
  }
  if (pageId === 'memories') {
    const memorySpaceId = segments[1]?.trim() ?? '';
    const memoryId = segments[2]?.trim() ?? '';
    if (memorySpaceId.length === 0 || memoryId.length === 0) return { pageId };
    try {
      return {
        pageId,
        memorySpaceId: decodeURIComponent(memorySpaceId),
        memoryId: decodeURIComponent(memoryId),
      };
    } catch {
      return { pageId: defaultConsolePage };
    }
  }
  return { pageId };
}

export function createConsolePath(pageId: ConsolePageId): string {
  return `/${pageId}`;
}

/**
 * Rewrites a path whose first segment is a legacy page-id alias onto its
 * canonical console path, preserving trailing segments and the query/hash
 * suffix. Canonical paths (and paths naming no page) are returned unchanged,
 * so this is safe to call on every navigation.
 */
export function canonicalizeConsolePath(path: string): string {
  const boundary = path.search(/[?#]/u);
  const pathname = boundary === -1 ? path : path.slice(0, boundary);
  const suffix = boundary === -1 ? '' : path.slice(boundary);
  const segments = pathname.split('/').filter((segment) => segment.length > 0);
  if (segments.length === 0) return path;
  const pageId = resolveConsolePageId(segments[0] ?? '');
  if (pageId === null || pageId === segments[0]) return path;
  return `/${[pageId, ...segments.slice(1)].join('/')}${suffix}`;
}

export function createAgentEditorPath(agentId: string): string {
  return `/agents/${encodeURIComponent(agentId)}`;
}

export function createExpertEditorPath(agentId: string): string {
  return `/experts/editor/${encodeURIComponent(agentId)}`;
}

export function createMemoryDetailPath(spaceId: string, memoryId: string): string {
  return `/memories/${encodeURIComponent(spaceId)}/${encodeURIComponent(memoryId)}`;
}
