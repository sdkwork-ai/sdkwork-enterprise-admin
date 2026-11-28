import type {
  ConsoleCollectionId,
  ConsoleListQuery,
  ConsoleListResult,
  ConsolePort,
  ConsoleRecord,
  ConsoleRecordStatus,
  ConsoleSettings,
  ConsoleSettingValue,
} from '@sdkwork/enterprise-admin-pc-core';

const STORAGE_KEY = 'sdkwork.enterprise-admin.preview.v1';
const SETTINGS_KEY = 'sdkwork.enterprise-admin.settings.v1';

const statusCycle: readonly ConsoleRecordStatus[] = ['active', 'active', 'active', 'pending', 'active', 'inactive', 'active', 'error'];

const record = (
  collectionId: ConsoleCollectionId,
  index: number,
  title: string,
  subtitle: string,
  category: string,
  owner: string,
  meta: readonly string[],
  status: ConsoleRecordStatus = statusCycle[index % statusCycle.length] ?? 'active',
): ConsoleRecord => ({
  id: `${collectionId}-${index + 1}`,
  title,
  subtitle,
  status,
  category,
  owner,
  meta,
  updatedAt: `2026-11-${String(28 - (index % 12)).padStart(2, '0')} ${String(10 + (index % 8)).padStart(2, '0')}:${String((index * 7 + 16) % 60).padStart(2, '0')}`,
});

export function createConsoleSeedRecords(): Readonly<Record<ConsoleCollectionId, readonly ConsoleRecord[]>> {
  return {
    accounts: [
      record('accounts', 0, '林知远', '产品技术中心 · 企业管理员', '研发', '超级管理员', ['lin.zhiyuan@acme.cn', '今天 09:42']),
      record('accounts', 1, '陈雨桐', '品牌市场部 · 内容运营', '市场', '成员', ['chen.yutong@acme.cn', '今天 09:18']),
      record('accounts', 2, '周子昂', '研发效能部 · 前端工程师', '研发', '成员', ['zhou.ziang@acme.cn', '昨天 18:36']),
      record('accounts', 3, '苏念', '客户成功部 · 客户成功经理', '销售', '部门管理员', ['su.nian@acme.cn', '昨天 17:20']),
      record('accounts', 4, '许清和', '数据平台部 · 数据分析师', '研发', '成员', ['xu.qinghe@acme.cn', '昨天 16:04']),
      record('accounts', 5, '沈星野', '设计中心 · 产品设计师', '设计', '成员', ['shen.xingye@acme.cn', '11 月 25 日'], 'inactive'),
      record('accounts', 6, '顾言', '人力资源部 · HRBP', '人事', '成员', ['gu.yan@acme.cn', '11 月 25 日']),
      record('accounts', 7, '唐可', '销售事业部 · 大客户经理', '销售', '成员', ['tang.ke@acme.cn', '11 月 24 日'], 'pending'),
    ],
    roles: [
      record('roles', 0, '超级管理员', '拥有企业全部配置与成员管理权限', '系统预置', '全公司', ['2 位成员', '48 项权限']),
      record('roles', 1, '企业管理员', '管理成员、客户端与订阅资源', '系统预置', '全公司', ['6 位成员', '32 项权限']),
      record('roles', 2, '部门管理员', '仅管理授权部门内的成员和席位', '自定义', '产品技术中心', ['12 位成员', '14 项权限']),
      record('roles', 3, '安全审计员', '只读查看安全策略、日志与审计记录', '自定义', '全公司', ['3 位成员', '9 项权限']),
      record('roles', 4, '应用管理员', '管理自建应用与开放平台凭证', '应用管理', '全公司', ['4 位成员', '11 项权限']),
    ],
    'seat-members': [
      record('seat-members', 0, '林知远', '旗舰版 · 产品技术中心', '指定成员', '研发', ['旗舰版席位', '2026-11-01 分配']),
      record('seat-members', 1, '陈雨桐', '旗舰版 · 品牌市场部', '指定成员', '市场', ['旗舰版席位', '2026-11-02 分配']),
      record('seat-members', 2, '周子昂', '旗舰版 · 研发效能部', '自动分配', '研发', ['旗舰版席位', '2026-11-03 分配']),
      record('seat-members', 3, '苏念', '旗舰版 · 客户成功部', '登录分配', '销售', ['旗舰版席位', '2026-11-05 分配']),
      record('seat-members', 4, '许清和', '旗舰版 · 数据平台部', '自动分配', '研发', ['旗舰版席位', '2026-11-08 分配']),
      record('seat-members', 5, '沈星野', '旗舰版 · 设计中心', '指定成员', '设计', ['席位已回收', '2026-11-20 回收'], 'inactive'),
    ],
    models: [
      record('models', 0, 'Claude Sonnet 4.5', '平衡推理能力与响应速度，适用于日常研发与办公', '内置模型', 'Anthropic', ['claude-sonnet-4-5', '全员可见']),
      record('models', 1, 'GPT-5.1', '通用推理与多模态模型', '内置模型', 'OpenAI', ['gpt-5.1', '全员可见']),
      record('models', 2, 'Gemini 3 Pro', '长上下文与多模态分析模型', '内置模型', 'Google', ['gemini-3-pro', '全员可见']),
      record('models', 3, 'DeepSeek V3.2', '企业私有部署的代码与推理模型', '自定义模型', '企业算力平台', ['deepseek-v3-2', '研发部门'], 'active'),
      record('models', 4, 'Qwen3-Coder', '代码生成与仓库理解模型', '自定义模型', '企业算力平台', ['qwen3-coder', '研发部门'], 'active'),
    ],
    playbooks: [
      record('playbooks', 0, '需求评审助手', '汇总需求背景、验收标准与风险项', '产品', '全员可见', ['Claude Sonnet 4.5', 'workflow_prd_review']),
      record('playbooks', 1, '代码评审', '检查变更质量、潜在缺陷与测试覆盖', '研发', '研发部门', ['GPT-5.1', 'workflow_code_review']),
      record('playbooks', 2, '周报生成', '从工作记录中生成结构化团队周报', '运营', '全员可见', ['Claude Sonnet 4.5', 'workflow_weekly']),
      record('playbooks', 3, '客户洞察分析', '整理客户反馈并提炼产品机会', '市场', '市场与销售', ['Gemini 3 Pro', 'workflow_customer_insight']),
    ],
    skills: [
      record('skills', 0, 'PDF 文档处理', '读取、总结和提取 PDF 文档内容', '内置', '全员可见', ['pdf-processor', 'v2.4.1']),
      record('skills', 1, '企业知识检索', '检索经过授权的企业内部知识库', '企业技能', '全员可见', ['enterprise-knowledge', 'v1.8.0']),
      record('skills', 2, 'SQL 数据分析', '生成查询、解释结果并输出可视化建议', '企业技能', '研发与数据', ['sql-analyst', 'v3.1.2']),
      record('skills', 3, '品牌文案规范', '按照企业品牌语调撰写与润色文案', 'SkillHub', '市场部门', ['brand-copy', 'v1.2.0']),
      record('skills', 4, '会议纪要', '从会议记录中提取决策、待办与负责人', '内置', '全员可见', ['meeting-notes', 'v2.0.0']),
    ],
    suites: [
      record('suites', 0, '研发效能套件', '代码评审、测试生成与仓库问答能力组合', '企业套件', '研发部门', ['8 项能力', 'v2.6.0']),
      record('suites', 1, '市场增长套件', '品牌文案、竞品分析与素材生成', '企业套件', '市场部门', ['6 项能力', 'v1.9.0']),
      record('suites', 2, '数据分析套件', 'SQL、可视化和经营分析工作流', '企业套件', '数据团队', ['5 项能力', 'v3.0.1']),
      record('suites', 3, '全员办公套件', '文档、会议与知识管理基础能力', '内置套件', '全员可见', ['12 项能力', 'v4.2.0']),
    ],
    experts: [
      record('experts', 0, '架构评审专家', '从稳定性、扩展性与成本角度评审系统设计', '企业自建', '技术架构', ['单专家', 'v1.4.0']),
      record('experts', 1, '商业分析师', '经营指标拆解、归因与策略建议', '企业自建', '战略运营', ['单专家', 'v2.0.0']),
      record('experts', 2, '产品体验专家', '产品体验走查与可用性评估', '内置市场', '产品设计', ['单专家', 'v1.0.0']),
      record('experts', 3, '安全合规专家', '安全威胁建模与合规检查', '内置市场', '安全', ['单专家', 'v1.3.0']),
    ],
    instructions: [
      record('instructions', 0, '/commit-message', '根据当前变更生成符合团队规范的提交信息', '研发', '研发部门', ['斜杠触发', '仓库上下文']),
      record('instructions', 1, '/weekly-report', '生成本周结构化工作汇报', '通用', '全员可见', ['斜杠触发', '无']),
      record('instructions', 2, '/api-review', '检查 API 契约、错误码与兼容性', '研发', '研发部门', ['斜杠触发', 'OpenAPI 上下文']),
      record('instructions', 3, '/brand-check', '检查文案是否符合企业品牌规范', '产品', '市场部门', ['斜杠触发', '品牌知识库']),
    ],
    connectors: [
      record('connectors', 0, 'Jira Cloud', '同步项目、Issue 与迭代数据', '官方连接器', 'OAuth 2.0', ['https://acme.atlassian.net', '研发部门']),
      record('connectors', 1, 'GitHub', '检索仓库、Pull Request 与代码评审信息', '官方连接器', 'OAuth 2.0', ['https://api.github.com', '研发部门']),
      record('connectors', 2, '企业 CRM', '查询授权的客户与商机数据', '自定义连接器', 'API Key', ['https://crm.acme.internal', '销售部门']),
      record('connectors', 3, '内部数据服务', '通过 MCP 访问企业指标与报表', '自定义连接器', 'MCP OAuth 2.1', ['https://mcp.acme.internal', '全员可见']),
    ],
    'buddy-apps': [
      record('buddy-apps', 0, '飞书', '文档、日历与协作消息集成', '效率', '全员可见', ['官方合作', '客户端展示']),
      record('buddy-apps', 1, 'GitHub', '在会话中查询与操作代码仓库', '研发', '研发部门', ['官方合作', '客户端展示']),
      record('buddy-apps', 2, 'Jira', '在会话中处理项目事项与迭代', '研发', '研发部门', ['官方合作', '客户端展示']),
      record('buddy-apps', 3, 'Salesforce', '客户与销售数据助手', '客户服务', '销售部门', ['合作伙伴', '客户端展示'], 'pending'),
    ],
    agents: [
      record('agents', 0, '研发效能助手', '理解代码仓库、生成测试并辅助故障排查', '研发助手', '研发效能部', ['Claude Sonnet 4.5', 'v2.8 · 已发布']),
      record('agents', 1, '经营分析助手', '连接数据平台并生成经营分析报告', '数据分析', '战略运营部', ['Gemini 3 Pro', 'v1.6 · 已发布']),
      record('agents', 2, '客户成功助手', '检索客户历史并提供服务建议', '客户服务', '客户成功部', ['GPT-5.1', 'v3.2 · 已发布']),
      record('agents', 3, '企业知识助手', '回答企业制度、流程与产品知识问题', '知识助手', '产品技术中心', ['Claude Sonnet 4.5', 'v2.1 · 已发布']),
      record('agents', 4, '流程自动化助手', '跨系统执行审批、通知与数据同步', '自动化', '数字化办公室', ['GPT-5.1', 'v0.9 · 测试中'], 'pending'),
    ],
    usage: [
      record('usage', 0, '林知远', '公共 Credit', '公共 Credit', '产品技术中心', ['1,284 Credits', '研发效能助手']),
      record('usage', 1, '周子昂', '模型调用', '模型调用', '研发效能部', ['846 Credits', '代码评审']),
      record('usage', 2, '陈雨桐', '公共 Credit', '公共 Credit', '品牌市场部', ['692 Credits', '品牌文案']),
      record('usage', 3, '许清和', '企业智能体', '企业智能体', '数据平台部', ['518 Credits', '经营分析助手']),
      record('usage', 4, '苏念', '公共 Credit', '公共 Credit', '客户成功部', ['436 Credits', '客户成功助手']),
      record('usage', 5, '产品技术中心', '网盘容量', '网盘容量', '产品技术中心', ['2.4 TB / 5 TB', '企业网盘']),
    ],
    'admin-logs': [
      record('admin-logs', 0, '更新角色权限', '角色管理 · 部门管理员', '权限变更', '林知远', ['部门管理员', '203.0.113.24']),
      record('admin-logs', 1, '分配旗舰版席位', '席位管理 · 陈雨桐', '成员管理', '林知远', ['陈雨桐', '203.0.113.24']),
      record('admin-logs', 2, '启用客户端水印', '客户端安全 · 全局水印', '安全策略', '苏念', ['全局策略', '203.0.113.31']),
      record('admin-logs', 3, '更新默认落地页', '客户端配置 · AI 助理', '客户端配置', '林知远', ['默认落地页', '203.0.113.24']),
      record('admin-logs', 4, '新增自定义模型', 'AI 资源 · DeepSeek V3.2', '客户端配置', '周子昂', ['DeepSeek V3.2', '198.51.100.18']),
    ],
    'conversation-logs': [
      record('conversation-logs', 0, '分析本月产品试用转化趋势', '日常办公 · 12 条消息', '数据分析', '林知远', ['经营分析助手', '4 次工具调用']),
      record('conversation-logs', 1, '审查支付回调幂等实现', '研发 · 8 条消息', '研发', '周子昂', ['研发效能助手', '6 次工具调用']),
      record('conversation-logs', 2, '整理客户反馈并分类', '客户服务 · 16 条消息', '客户服务', '苏念', ['客户成功助手', '3 次工具调用']),
      record('conversation-logs', 3, '生成十一月品牌活动方案', '日常办公 · 9 条消息', '日常办公', '陈雨桐', ['品牌文案专家', '2 次工具调用']),
    ],
    applications: [
      record('applications', 0, '企业数据门户', '内部经营数据与自助分析', '数据服务', '数据平台部', ['ea_app_portal', 'analytics:read']),
      record('applications', 1, '流程自动化平台', '连接企业系统并执行自动化流程', '自动化', '数字化办公室', ['ea_app_flow', 'workflow:run']),
      record('applications', 2, '移动办公门户', '面向成员的移动端统一入口', '内部系统', '产品技术中心', ['ea_app_mobile', 'profile:read']),
    ],
    orders: [
      record('orders', 0, 'EA202611010028', '旗舰版 · 200 席位 · 一年', '新购', '星海科技有限公司', ['旗舰版', '¥ 1,280,000.00']),
      record('orders', 1, 'EA202611150041', '企业智能体资源包 · 100 万 Credits', '增购', '星海科技有限公司', ['资源包', '¥ 86,000.00']),
      record('orders', 2, 'EA202610120016', '旗舰版 · 50 席位扩容', '扩容', '星海科技有限公司', ['席位扩容', '¥ 320,000.00']),
    ],
  };
}

const collectionIds: readonly ConsoleCollectionId[] = [
  'accounts', 'roles', 'seat-members', 'models', 'playbooks', 'skills', 'suites', 'experts',
  'instructions', 'connectors', 'buddy-apps', 'agents', 'usage', 'admin-logs', 'conversation-logs',
  'applications', 'orders',
];

function isRecordStatus(value: unknown): value is ConsoleRecordStatus {
  return value === 'active' || value === 'inactive' || value === 'pending' || value === 'error' || value === 'expired';
}

function isConsoleRecord(value: unknown): value is ConsoleRecord {
  if (typeof value !== 'object' || value === null) return false;
  const candidate = value as Readonly<Record<string, unknown>>;
  return typeof candidate.id === 'string'
    && typeof candidate.title === 'string'
    && typeof candidate.subtitle === 'string'
    && typeof candidate.category === 'string'
    && typeof candidate.owner === 'string'
    && typeof candidate.updatedAt === 'string'
    && isRecordStatus(candidate.status)
    && Array.isArray(candidate.meta)
    && candidate.meta.every((entry) => typeof entry === 'string');
}

function isRecordStore(value: unknown): value is Partial<Record<ConsoleCollectionId, readonly ConsoleRecord[]>> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isSettings(value: unknown): value is ConsoleSettings {
  if (typeof value !== 'object' || value === null) return false;
  const values = (value as Readonly<Record<string, unknown>>).values;
  return typeof values === 'object' && values !== null && !Array.isArray(values)
    && Object.values(values).every((entry) => typeof entry === 'string' || typeof entry === 'number' || typeof entry === 'boolean'
      || (Array.isArray(entry) && entry.every((item) => typeof item === 'string')));
}

function readStore(): Readonly<Record<ConsoleCollectionId, readonly ConsoleRecord[]>> {
  const seed = createConsoleSeedRecords();
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw === null) return seed;
    const parsed: unknown = JSON.parse(raw);
    if (!isRecordStore(parsed)) return seed;
    return Object.fromEntries(collectionIds.map((id) => {
      const records = parsed[id];
      return [id, Array.isArray(records) && records.every(isConsoleRecord) ? records : seed[id]];
    })) as Record<ConsoleCollectionId, readonly ConsoleRecord[]>;
  } catch {
    return seed;
  }
}

function writeStore(store: Readonly<Record<ConsoleCollectionId, readonly ConsoleRecord[]>>): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
}

function cloneRecord(recordValue: ConsoleRecord): ConsoleRecord {
  return { ...recordValue, meta: [...recordValue.meta] };
}

function normalize(value: string): string {
  return value.trim().toLocaleLowerCase();
}

function currentTimestamp(): string {
  return new Intl.DateTimeFormat('zh-CN', {
    year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false,
  }).format(new Date()).replaceAll('/', '-');
}

const defaultSettings: Readonly<Record<string, ConsoleSettingValue>> = {
  companyName: '星海科技有限公司', companyDomain: 'acme.cn', contactEmail: 'admin@acme.cn',
  defaultLanding: 'assistant', defaultAssistant: 'knowledge', allowExternalShare: false, requireApproval: true,
  desktopWatermark: true, mobileWatermark: false, clipboardRestriction: 'readonly', sessionTimeout: '480',
  proxyEnabled: false, proxyHost: '', proxyPort: '8080', networkMode: 'public',
  meteringMode: 'credits', monthlyBudget: '1000000', budgetAlert: true,
  emailNotification: true, securityNotification: true, usageNotification: false,
};

export interface LocalConsoleServiceOptions {
  readonly now?: () => string;
}

export function createLocalConsoleService(options: LocalConsoleServiceOptions = {}): ConsolePort {
  const now = options.now ?? currentTimestamp;
  return {
    async list(query: ConsoleListQuery): Promise<ConsoleListResult> {
      const store = readStore();
      const keyword = normalize(query.keyword);
      const filtered = (store[query.collectionId] ?? []).filter((entry) => {
        const matchesKeyword = keyword.length === 0 || normalize([entry.title, entry.subtitle, entry.owner, ...entry.meta].join(' ')).includes(keyword);
        return matchesKeyword
          && (query.status === 'all' || entry.status === query.status)
          && (query.category === 'all' || entry.category === query.category);
      });
      const safePageSize = Math.min(100, Math.max(1, Math.floor(query.pageSize)));
      const safePage = Math.max(1, Math.floor(query.page));
      const start = (safePage - 1) * safePageSize;
      return {
        items: filtered.slice(start, start + safePageSize).map(cloneRecord),
        total: filtered.length,
        page: safePage,
        pageSize: safePageSize,
      };
    },
    async create(collectionId, values): Promise<ConsoleRecord> {
      const store = readStore();
      const status = values.status;
      const created: ConsoleRecord = {
        id: `${collectionId}-${crypto.randomUUID()}`,
        title: values.title?.trim() || '未命名记录',
        subtitle: values.subtitle?.trim() || '尚未填写描述',
        category: values.category?.trim() || '默认',
        owner: values.owner?.trim() || '全员',
        status: isRecordStatus(status) ? status : 'active',
        meta: collectionId === 'accounts' ? [values.email?.trim() || '未设置账号', '尚未登录'] : ['本地预览', now()],
        updatedAt: now(),
      };
      writeStore({ ...store, [collectionId]: [created, ...(store[collectionId] ?? [])] });
      return cloneRecord(created);
    },
    async update(recordValue): Promise<ConsoleRecord> {
      const store = readStore();
      let updated: ConsoleRecord | null = null;
      for (const collectionId of collectionIds) {
        if (!store[collectionId]?.some((entry) => entry.id === recordValue.id)) continue;
        updated = { ...cloneRecord(recordValue), updatedAt: now() };
        writeStore({
          ...store,
          [collectionId]: (store[collectionId] ?? []).map((entry) => entry.id === recordValue.id ? updated : entry),
        });
        break;
      }
      if (updated === null) throw new Error('记录不存在或已被移除');
      return cloneRecord(updated);
    },
    async remove(collectionId, ids): Promise<void> {
      const store = readStore();
      const targetIds = new Set(ids);
      writeStore({ ...store, [collectionId]: (store[collectionId] ?? []).filter((entry) => !targetIds.has(entry.id)) });
    },
    async readSettings(): Promise<ConsoleSettings> {
      try {
        const raw = localStorage.getItem(SETTINGS_KEY);
        if (raw === null) return { values: { ...defaultSettings } };
        const parsed: unknown = JSON.parse(raw);
        return isSettings(parsed) ? parsed : { values: { ...defaultSettings } };
      } catch {
        return { values: { ...defaultSettings } };
      }
    },
    async saveSettings(values): Promise<ConsoleSettings> {
      const current = await this.readSettings();
      const next = { values: { ...current.values, ...values } };
      localStorage.setItem(SETTINGS_KEY, JSON.stringify(next));
      return next;
    },
  };
}

