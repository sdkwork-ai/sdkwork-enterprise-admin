import type {
  ConsoleCollectionDefinition,
  ConsoleCollectionId,
  ConsoleField,
} from '@sdkwork/enterprise-admin-pc-core';

const nameField: ConsoleField = {
  id: 'title', label: '名称', type: 'text', required: true, placeholder: '请输入名称', defaultValue: '',
};
const descriptionField: ConsoleField = {
  id: 'subtitle', label: '描述', type: 'textarea', placeholder: '请输入描述', defaultValue: '',
};
const accountEmailField: ConsoleField = {
  id: 'email', label: '企业邮箱', type: 'email', required: true, placeholder: 'name@company.com', defaultValue: '',
};
const accountPositionField: ConsoleField = {
  id: 'subtitle', label: '职位 / 部门', type: 'text', placeholder: '例如：研发效能部 · 前端工程师', defaultValue: '',
};
const categoryField = (options: readonly string[]): ConsoleField => ({
  id: 'category', label: '分类', type: 'select', options: options.map((value) => ({ value, label: value })), defaultValue: options[0] ?? '默认',
});
const ownerField: ConsoleField = {
  id: 'owner', label: '负责人 / 范围', type: 'text', required: true, placeholder: '请输入负责人或可见范围', defaultValue: '全员',
};
const accountRoleField: ConsoleField = {
  ...ownerField, label: '角色', placeholder: '例如：成员、部门管理员', defaultValue: '成员',
};
const statusField: ConsoleField = {
  id: 'status', label: '状态', type: 'select', defaultValue: 'active',
  options: [
    { value: 'active', label: '已启用' },
    { value: 'inactive', label: '已停用' },
    { value: 'pending', label: '待处理' },
    { value: 'error', label: '异常' },
  ],
};

const standardFields = (categories: readonly string[]): readonly ConsoleField[] => [
  nameField, descriptionField, categoryField(categories), ownerField, statusField,
];

const defineCollection = (
  definition: ConsoleCollectionDefinition,
): ConsoleCollectionDefinition => definition;

export const consoleCollections = {
  accounts: defineCollection({
    id: 'accounts', title: '账号管理', singularName: '成员', createLabel: '添加成员',
    description: '管理企业通讯录、成员状态与账号信息。',
    categories: ['产品', '研发', '设计', '市场', '销售', '人事'],
    columns: [
      { id: 'title', label: '成员' }, { id: 'category', label: '部门' },
      { id: 'owner', label: '角色' }, { id: 'status', label: '状态' },
      { id: 'meta', label: '账号 / 最近登录' }, { id: 'updatedAt', label: '更新时间' },
    ],
    fields: [nameField, accountEmailField, accountPositionField, categoryField(['产品', '研发', '设计', '市场', '销售', '人事']), accountRoleField, statusField],
  }),
  roles: defineCollection({
    id: 'roles', title: '角色管理', singularName: '角色', createLabel: '添加角色',
    description: '按职责组合权限，并限定管理员可管理的部门范围。',
    categories: ['系统预置', '自定义', '应用管理'],
    columns: [
      { id: 'title', label: '角色名称' }, { id: 'category', label: '类型' },
      { id: 'owner', label: '部门范围' }, { id: 'status', label: '状态' },
      { id: 'meta', label: '成员数 / 权限数' }, { id: 'updatedAt', label: '更新时间' },
    ],
    fields: standardFields(['系统预置', '自定义', '应用管理']),
  }),
  'seat-members': defineCollection({
    id: 'seat-members', title: '席位分配明细', singularName: '席位', createLabel: '分配席位',
    description: '统一查看指定成员与部门策略产生的席位分配记录。',
    categories: ['指定成员', '自动分配', '登录分配'],
    columns: [
      { id: 'title', label: '成员' }, { id: 'category', label: '获取方式' },
      { id: 'owner', label: '部门' }, { id: 'status', label: '席位状态' },
      { id: 'meta', label: '席位名称 / 分配时间' }, { id: 'updatedAt', label: '更新时间' },
    ],
    fields: standardFields(['指定成员', '自动分配', '登录分配']),
  }),
  models: defineCollection({
    id: 'models', title: '模型管理', singularName: '模型', createLabel: '新增自定义模型',
    description: '接入企业模型，配置可见范围并在客户端统一分发。',
    categories: ['内置模型', '自定义模型'],
    columns: [
      { id: 'title', label: '模型名称' }, { id: 'category', label: '类型' },
      { id: 'owner', label: '供应商' }, { id: 'status', label: '状态' },
      { id: 'meta', label: '模型 ID / 可见范围' }, { id: 'updatedAt', label: '更新时间' },
    ],
    fields: standardFields(['内置模型', '自定义模型']),
  }),
  playbooks: defineCollection({
    id: 'playbooks', title: 'Playbook', singularName: 'Playbook', createLabel: '创建 Playbook',
    description: '将上下文、工具和指令打包为可复用的工作流模板。',
    categories: ['数据分析', '研发', '市场', '设计', '运营'],
    columns: [
      { id: 'title', label: '名称' }, { id: 'category', label: '分类' },
      { id: 'owner', label: '可见范围' }, { id: 'status', label: '状态' },
      { id: 'meta', label: '模型 / Agent ID' }, { id: 'updatedAt', label: '更新时间' },
    ],
    fields: standardFields(['数据分析', '研发', '市场', '设计', '运营']),
  }),
  skills: defineCollection({
    id: 'skills', title: '技能管理', singularName: '技能', createLabel: '上传技能',
    description: '统一分发企业技能，并通过策略控制成员可用范围。',
    categories: ['内置', '企业技能', 'SkillHub', '套件'],
    columns: [
      { id: 'title', label: '技能名称' }, { id: 'category', label: '分类' },
      { id: 'owner', label: '可见范围' }, { id: 'status', label: '状态' },
      { id: 'meta', label: '标识 / 版本' }, { id: 'updatedAt', label: '更新时间' },
    ],
    fields: standardFields(['内置', '企业技能', 'SkillHub', '套件']),
  }),
  suites: defineCollection({
    id: 'suites', title: '套件管理', singularName: '套件', createLabel: '上传套件',
    description: '将技能、命令、智能体与连接组合为统一分发的套件。',
    categories: ['内置套件', '企业套件'],
    columns: [
      { id: 'title', label: '套件名称' }, { id: 'category', label: '来源' },
      { id: 'owner', label: '可见范围' }, { id: 'status', label: '状态' },
      { id: 'meta', label: '能力项 / 版本' }, { id: 'updatedAt', label: '更新时间' },
    ],
    fields: standardFields(['内置套件', '企业套件']),
  }),
  experts: defineCollection({
    id: 'experts', title: '专家管理', singularName: '专家', createLabel: '新增专家',
    description: '管理企业自建专家、专家团与内置专家市场。',
    categories: ['企业自建', '内置市场'],
    columns: [
      { id: 'title', label: '专家' }, { id: 'category', label: '来源' },
      { id: 'owner', label: '分类' }, { id: 'status', label: '状态' },
      { id: 'meta', label: '形态 / 版本' }, { id: 'updatedAt', label: '更新时间' },
    ],
    fields: standardFields(['企业自建', '内置市场']),
  }),
  instructions: defineCollection({
    id: 'instructions', title: '自定义指令', singularName: '指令', createLabel: '创建指令',
    description: '配置可通过斜杠快捷调用的团队标准化指令。',
    categories: ['研发', '产品', '设计', '通用'],
    columns: [
      { id: 'title', label: '指令名称' }, { id: 'category', label: '分类' },
      { id: 'owner', label: '可见范围' }, { id: 'status', label: '状态' },
      { id: 'meta', label: '触发方式 / 上下文' }, { id: 'updatedAt', label: '更新时间' },
    ],
    fields: standardFields(['研发', '产品', '设计', '通用']),
  }),
  connectors: defineCollection({
    id: 'connectors', title: '连接器管理', singularName: '连接器', createLabel: '新建连接器',
    description: '通过受控凭证与 MCP 服务端连接外部系统。',
    categories: ['官方连接器', '自定义连接器'],
    columns: [
      { id: 'title', label: '连接器' }, { id: 'category', label: '类型' },
      { id: 'owner', label: '认证方式' }, { id: 'status', label: '状态' },
      { id: 'meta', label: '服务地址 / 可见范围' }, { id: 'updatedAt', label: '更新时间' },
    ],
    fields: standardFields(['官方连接器', '自定义连接器']),
  }),
  'buddy-apps': defineCollection({
    id: 'buddy-apps', title: 'Buddy 应用管理', singularName: '应用', createLabel: '配置分发',
    description: '管理已同步的合作伙伴应用在客户端的展示与可见范围。',
    categories: ['效率', '研发', '客户服务', '数据'],
    columns: [
      { id: 'title', label: '应用' }, { id: 'category', label: '分类' },
      { id: 'owner', label: '可见范围' }, { id: 'status', label: '授权状态' },
      { id: 'meta', label: '来源 / 客户端展示' }, { id: 'updatedAt', label: '更新时间' },
    ],
    fields: standardFields(['效率', '研发', '客户服务', '数据']),
  }),
  agents: defineCollection({
    id: 'agents', title: '企业智能体', singularName: '智能体', createLabel: '创建智能体',
    description: '创建、配置、发布和运营企业级 AI 智能体。',
    categories: ['研发助手', '数据分析', '客户服务', '知识助手', '自动化'],
    columns: [
      { id: 'title', label: '智能体' }, { id: 'category', label: '场景' },
      { id: 'owner', label: '负责人' }, { id: 'status', label: '运行状态' },
      { id: 'meta', label: '模型 / 版本' }, { id: 'updatedAt', label: '更新时间' },
    ],
    fields: standardFields(['研发助手', '数据分析', '客户服务', '知识助手', '自动化']),
  }),
  usage: defineCollection({
    id: 'usage', title: '用量明细', singularName: '用量记录', createLabel: '导出明细',
    description: '按成员、应用与时间查询 Credit 和功能调用记录。',
    categories: ['公共 Credit', '模型调用', '企业智能体', '网盘容量'],
    columns: [
      { id: 'title', label: '成员 / 资源' }, { id: 'category', label: '资源类型' },
      { id: 'owner', label: '所属组织' }, { id: 'status', label: '状态' },
      { id: 'meta', label: '用量 / 应用' }, { id: 'updatedAt', label: '发生时间' },
    ],
    fields: standardFields(['公共 Credit', '模型调用', '企业智能体', '网盘容量']),
  }),
  'admin-logs': defineCollection({
    id: 'admin-logs', title: '管理员日志', singularName: '日志', createLabel: '导出日志',
    description: '审计企业控制台中的配置变更与敏感操作。',
    categories: ['成员管理', '权限变更', '客户端配置', '安全策略', '订阅管理'],
    columns: [
      { id: 'title', label: '操作' }, { id: 'category', label: '模块' },
      { id: 'owner', label: '操作人' }, { id: 'status', label: '结果' },
      { id: 'meta', label: '对象 / IP' }, { id: 'updatedAt', label: '操作时间' },
    ],
    fields: standardFields(['成员管理', '权限变更', '客户端配置', '安全策略', '订阅管理']),
  }),
  'conversation-logs': defineCollection({
    id: 'conversation-logs', title: '对话日志', singularName: '对话', createLabel: '导出日志',
    description: '在授权范围内检索对话、模型调用与工具执行记录。',
    categories: ['日常办公', '研发', '数据分析', '客户服务'],
    columns: [
      { id: 'title', label: '会话' }, { id: 'category', label: '场景' },
      { id: 'owner', label: '成员' }, { id: 'status', label: '状态' },
      { id: 'meta', label: '智能体 / 工具调用' }, { id: 'updatedAt', label: '开始时间' },
    ],
    fields: standardFields(['日常办公', '研发', '数据分析', '客户服务']),
  }),
  applications: defineCollection({
    id: 'applications', title: '自建应用', singularName: '应用', createLabel: '创建应用',
    description: '管理企业自建应用、客户端凭证与 API 权限范围。',
    categories: ['内部系统', '数据服务', '自动化', '第三方集成'],
    columns: [
      { id: 'title', label: '应用' }, { id: 'category', label: '类型' },
      { id: 'owner', label: '负责人' }, { id: 'status', label: '状态' },
      { id: 'meta', label: 'Client ID / 权限' }, { id: 'updatedAt', label: '更新时间' },
    ],
    fields: standardFields(['内部系统', '数据服务', '自动化', '第三方集成']),
  }),
  orders: defineCollection({
    id: 'orders', title: '订单管理', singularName: '订单', createLabel: '导出订单',
    description: '查询企业订阅、扩容与增购订单及支付状态。',
    categories: ['新购', '续费', '扩容', '增购'],
    columns: [
      { id: 'title', label: '订单号' }, { id: 'category', label: '订单类型' },
      { id: 'owner', label: '购买方' }, { id: 'status', label: '支付状态' },
      { id: 'meta', label: '套餐 / 金额' }, { id: 'updatedAt', label: '创建时间' },
    ],
    fields: standardFields(['新购', '续费', '扩容', '增购']),
  }),
} satisfies Readonly<Record<ConsoleCollectionId, ConsoleCollectionDefinition>>;

export function getConsoleCollection(id: ConsoleCollectionId): ConsoleCollectionDefinition {
  return consoleCollections[id];
}
