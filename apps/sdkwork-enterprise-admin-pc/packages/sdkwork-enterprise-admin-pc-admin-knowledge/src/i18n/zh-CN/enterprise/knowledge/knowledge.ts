export const knowledgeZhCn = {
  loading: '正在加载', retry: '重试', close: '关闭', error: '加载失败', invalid: '返回数据格式异常', validation: '查询条件无效', empty: '暂无记录', loadMore: '加载更多', operationFailed: '操作失败。',
  authRequired: '登录已过期，请重新登录。', permissionDeniedKnowledge: '您没有知识库治理权限（knowledge.platform.manage）。', permissionDeniedMemory: '您没有记忆治理权限。', notFoundKnowledge: '知识空间不存在。', notFoundMemory: '记忆空间或记录不存在。', validationFailed: '请求参数不合法。', requestFailed: '请求失败，请稍后重试。',
  kbEyebrow: '知识治理', kbTitle: '知识库空间', kbDescription: '只读查看企业知识空间、来源与成员。空间与来源的变更由知识平台负责，本页不提供写操作。',
  spaceName: '名称', spaceStatus: '状态', description: '描述', okf: 'OKF 词条', okfInitialized: '已初始化', okfNotInitialized: '未初始化',
  provisioning: '准备中', active: '运行中', archived: '已归档', deleted: '已删除',
  members: '成员', sources: '来源', subject: '主体', subjectId: '主体 ID', role: '角色', inherited: '继承', direct: '直接',
  sourceType: '来源类型', provider: '提供方', spaceId: '空间 ID', selectSpace: '请选择空间', noMembers: '暂无成员。', noSources: '已加载页中暂无来源。', sourcesScopeHint: '全局最近加载的一页来源，不代表所选空间的完整清单；按空间筛选与翻页尚待知识平台接口支持。',
  memEyebrow: '记忆治理', memTitle: '记忆空间', memDescription: '只读查看企业的记忆空间与记忆记录。记忆内容为个人数据，仅供获授权的管理员审阅，本页不提供修改或导出。',
  displayName: '显示名', spaceType: '空间类型', lifecycleStatus: '生命周期', owner: '负责人', createdAt: '创建时间', updatedAt: '更新时间',
  memories: '记忆记录', memoryType: '类型', memoryStatus: '状态', scope: '范围', subjectLabel: '主题', summary: '摘要', canonicalText: '正文', confidence: '置信度', sensitivity: '敏感度',
  detail: '详情', noMemories: '暂无记忆记录。', searchMemories: '搜索记忆正文', selectSpaceFirst: '请选择记忆空间以查看其记录。', noSpaces: '暂无记忆空间。',
  memCandidate: '候选', memActive: '有效', memInactive: '停用', memSuperseded: '已替代', memDeleted: '已删除', memRejected: '已拒绝',
} as const;
