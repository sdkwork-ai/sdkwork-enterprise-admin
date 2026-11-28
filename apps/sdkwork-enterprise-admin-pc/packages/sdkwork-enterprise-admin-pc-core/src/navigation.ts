export type ConsolePageId =
  | 'overview'
  | 'accounts'
  | 'account-visibility'
  | 'account-egress'
  | 'roles'
  | 'seats'
  | 'models'
  | 'playbooks'
  | 'skills'
  | 'suites'
  | 'experts'
  | 'instructions'
  | 'connectors'
  | 'buddy-apps'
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
  | 'security'
  | 'client-security'
  | 'company-info'
  | 'appearance'
  | 'proxy'
  | 'network'
  | 'metering'
  | 'open-platform'
  | 'orders';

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

export const consoleNavigation: readonly ConsoleNavigationGroup[] = [
  {
    id: 'overview',
    label: '组织概览',
    icon: 'overview',
    pageId: 'overview',
    children: [item('overview', '组织概览', '订阅、用量与产品状态', '首页', 'dashboard')],
  },
  {
    id: 'accounts',
    label: '成员与账号',
    icon: 'accounts',
    children: [
      item('accounts', '组织与成员', '管理组织架构、部门与成员关系', '成员', '通讯录', '部门', '组织'),
      item('account-visibility', '可见范围设置', '配置通讯录可见范围与优先级', '通讯录', '部门', '成员'),
      item('account-egress', '服务器出口 IP', '查看身份与数据源白名单地址', 'SSO', 'IP', '白名单'),
    ],
  },
  {
    id: 'roles',
    label: '角色管理',
    icon: 'roles',
    pageId: 'roles',
    children: [item('roles', '角色管理', '管理管理员角色、权限与部门范围', '权限', '管理员')],
  },
  {
    id: 'seats',
    label: '席位管理',
    icon: 'seats',
    pageId: 'seats',
    children: [item('seats', '席位管理', '分配、回收与审计企业席位', '许可证', '许可', '分配')],
  },
  {
    id: 'ai-resources',
    label: 'AI 资源管理',
    icon: 'ai-resources',
    children: [
      item('models', '模型管理', '统一接入、测试和分发企业模型', '模型', '供应商', 'API'),
      item('playbooks', 'Playbook', '使用可复用的工作流模板', '模板', '工作流'),
      item('skills', '技能管理', '上传、分类和下发企业技能', '技能', '分类'),
      item('suites', '套件管理', '组合并统一分发能力套件', '套件', '插件'),
      item('experts', '专家管理', '管理企业专家与内置专家市场', '专家', '专家团'),
      item('instructions', '自定义指令', '配置团队可复用的提示词指令', '指令', '提示词'),
      item('connectors', '连接器管理', '安全连接外部服务与 MCP', '连接器', 'MCP', 'OAuth'),
      item('buddy-apps', 'Buddy 应用管理', '管理合作伙伴应用的可见范围', '应用', ' Buddy'),
    ],
  },
  {
    id: 'agents',
    label: '企业智能体',
    icon: 'agents',
    pageId: 'agents',
    children: [item('agents', '企业智能体', '创建、发布和运营企业智能体', 'Agent', '智能体', 'Runtime')],
  },
  {
    id: 'observability',
    label: '可观测中心',
    icon: 'observability',
    pageId: 'observability',
    children: [item('observability', '可观测中心', '追踪调用、性能、质量与成本', '监控', 'Trace', '指标')],
  },
  {
    id: 'client-config',
    label: '客户端配置',
    icon: 'client-config',
    children: [
      item('client-capabilities', '能力简介', '了解企业客户端配置能力', '简介'),
      item('client-customization', '客户端定制', '配置导航、品牌与欢迎语', '菜单', '品牌'),
      item('client-landing', '默认落地页', '设置成员登录后的默认页面', '落地页', '首页'),
      item('client-assistant', '助理设置', '配置默认助理与助理能力', '助理', '助手'),
      item('client-sharing', '分享与协作', '管理外部分享与协作策略', '分享', '协作'),
      item('client-packaging', '打包与升级', '管理客户端安装包与升级策略', '打包', '升级', '版本'),
      item('client-features', '客户端功能管理', '按成员和版本控制功能开放', '功能', '灰度'),
    ],
  },
  {
    id: 'client-downloads',
    label: '客户端获取',
    icon: 'client-download',
    pageId: 'client-downloads',
    children: [item('client-downloads', '客户端获取', '下载客户端并获取部署指引', '下载', '安装', 'Windows', 'macOS')],
  },
  {
    id: 'subscription',
    label: '订阅与用量',
    icon: 'subscription',
    children: [
      item('subscription', '订阅管理', '查看版本、有效期与资源配额', '订阅', '续费', '扩容'),
      item('member-usage', '成员用量', '查看成员 Credit 与功能使用情况', '成员', 'Credit'),
      item('organization-usage', '组织用量', '按组织维度分析资源消耗', '组织', '部门'),
      item('application-usage', '应用用量', '查看各应用的资源使用排行', '应用', '排行'),
      item('usage-details', '用量明细', '查询和导出逐条用量记录', '明细', '导出'),
    ],
  },
  {
    id: 'analytics',
    label: '数据统计',
    icon: 'analytics',
    children: [
      item('analytics', '研效看板', '洞察企业 AI 使用趋势与效能', '看板', '趋势', '效能'),
      item('analytics-details', '明细数据', '查看统计数据与维度拆解', '明细', '维度'),
    ],
  },
  {
    id: 'logs',
    label: '日志管理',
    icon: 'logs',
    children: [
      item('admin-logs', '管理员日志', '审计管理员操作与变更记录', '审计', '操作'),
      item('conversation-logs', '对话日志', '按授权范围检索对话与工具调用', '对话', '会话'),
    ],
  },
  {
    id: 'security',
    label: '安全中心',
    icon: 'security',
    children: [
      item('security', '综合管理', '统一管理安全策略与风险控制', '安全', '策略', '风险'),
      item('client-security', '客户端安全', '管理终端、水印与数据防护', '水印', '终端', 'DLP'),
    ],
  },
  {
    id: 'settings',
    label: '企业设置',
    icon: 'settings',
    children: [
      item('company-info', '企业信息', '维护企业资料与身份认证信息', '企业', '认证'),
      item('appearance', '主题与外观', '配置明暗模式、主题色与页面背景', '主题', '颜色', '背景'),
      item('proxy', '系统代理设置', '配置服务访问外部网络的代理', '代理', 'Proxy'),
      item('network', '网络设置', '管理访问网络与私域连接', '网络', '私域'),
      item('metering', '计量设置', '配置用量计量、账单与配额策略', '计量', '账单', '配额'),
    ],
  },
  {
    id: 'open-platform',
    label: '开放平台',
    icon: 'open-platform',
    pageId: 'open-platform',
    children: [item('open-platform', '自建应用', '管理自建应用、凭证与 API 权限', '应用', 'API', '凭证')],
  },
  {
    id: 'orders',
    label: '订单管理',
    icon: 'orders',
    pageId: 'orders',
    children: [item('orders', '订单管理', '查询订单、发票与支付状态', '订单', '发票', '支付')],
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
  label: '首页',
  description: '组织概览与管理工作空间',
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
  label: '组织概览',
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
      description: '订阅、用量与产品状态',
      keywords: [],
    },
  };
}

export function isConsolePageId(value: string): value is ConsolePageId {
  return navigationIndex.has(value);
}

export interface ConsoleRoute {
  readonly pageId: ConsolePageId;
  readonly agentId?: string;
}

export function parseConsolePath(path: string): ConsolePageId {
  return parseConsoleRoute(path).pageId;
}

export function parseConsoleRoute(path: string): ConsoleRoute {
  const hashRouteIndex = path.indexOf('#/');
  const routePath = hashRouteIndex >= 0 ? path.slice(hashRouteIndex + 1) : path;
  const rawPath = routePath.split(/[?#]/u)[0] ?? '';
  const segments = rawPath.split('/').filter((segment) => segment.length > 0);
  const pageId = segments[0] ?? '';
  const normalizedAgentId = segments[1]?.trim() ?? '';
  if (!isConsolePageId(pageId)) return { pageId: defaultConsolePage };
  if (pageId !== 'agents' || normalizedAgentId.length === 0) return { pageId };
  try {
    return { pageId, agentId: decodeURIComponent(normalizedAgentId) };
  } catch {
    return { pageId: defaultConsolePage };
  }
}

export function createConsolePath(pageId: ConsolePageId): string {
  return `/${pageId}`;
}

export function createAgentEditorPath(agentId: string): string {
  return `/agents/${encodeURIComponent(agentId)}`;
}
