export interface AuditLogsMessages {
  readonly eyebrow: string;
  readonly title: string;
  readonly description: string;
  readonly searchPlaceholder: string;
  readonly action: string;
  readonly resourceType: string;
  readonly resourceId: string;
  readonly actor: string;
  readonly actorId: string;
  readonly environment: string;
  readonly createdAt: string;
  readonly actions: string;
  readonly viewDetails: string;
  readonly loading: string;
  readonly loadFailed: string;
  readonly retry: string;
  readonly noLogs: string;
  readonly noLogsHint: string;
  readonly noResults: string;
  readonly total: string;
  readonly previousPage: string;
  readonly nextPage: string;
  readonly perPage: string;
  readonly jumpToPage: string;
  readonly goToPage: string;
  readonly detailsTitle: string;
  readonly detailLoading: string;
  readonly detailLoadFailed: string;
  readonly eventId: string;
  readonly payloadTitle: string;
  readonly close: string;
  readonly operationFailed: string;
  readonly authRequired: string;
  readonly permissionDenied: string;
  readonly conflict: string;
  readonly notFound: string;
  readonly validationFailed: string;
  readonly networkFailed: string;
  readonly timeout: string;
  readonly serverFailed: string;
  readonly organizationLoginRequired: string;
}

export const auditLogsZhCn: AuditLogsMessages = {
  eyebrow: '安全与合规',
  title: '审计日志',
  description: '查看 IAM 记录的审计事件，按关键字检索服务端分页结果，并打开单条事件查看完整载荷。',
  searchPlaceholder: '搜索操作、资源或操作人',
  action: '操作',
  resourceType: '资源类型',
  resourceId: '资源标识',
  actor: '操作人',
  actorId: '操作人 ID',
  environment: '环境',
  createdAt: '发生时间',
  actions: '操作',
  viewDetails: '详情',
  loading: '正在加载审计事件…',
  loadFailed: '审计事件加载失败，请重试。',
  retry: '重试',
  noLogs: '暂无审计事件',
  noLogsHint: 'IAM 记录审计事件后，事件会在此展示。',
  noResults: '没有匹配的审计事件',
  total: '共 {total} 条事件',
  previousPage: '上一页',
  nextPage: '下一页',
  perPage: '/ 页',
  jumpToPage: '跳转到指定页',
  goToPage: '跳转',
  detailsTitle: '审计事件详情',
  detailLoading: '正在加载事件详情…',
  detailLoadFailed: '事件详情加载失败，请重试。',
  eventId: '事件标识',
  payloadTitle: '事件载荷',
  close: '关闭',
  operationFailed: '操作失败，请稍后重试。',
  authRequired: '当前会话缺少有效访问令牌，请重新登录后重试。',
  permissionDenied: '当前账号没有查看审计日志的权限。',
  conflict: '数据状态已变化，请刷新后重试。',
  notFound: '该审计事件不存在或已被移除。',
  validationFailed: '提交内容无效，请检查后重试。',
  networkFailed: '无法连接 IAM 服务，请检查网络后重试。',
  timeout: 'IAM 服务响应超时，请稍后重试。',
  serverFailed: 'IAM 服务暂时不可用，请稍后重试。',
  organizationLoginRequired: '该审计操作需要组织账号登录，请使用组织账号登录后重试。',
};
