export interface OrdersMessages {
  readonly eyebrow: string;
  readonly title: string;
  readonly description: string;
  readonly searchPlaceholder: string;
  readonly statusFilter: string;
  readonly allStatuses: string;
  readonly orderNo: string;
  readonly enterprise: string;
  readonly authorizationMode: string;
  readonly seatUsage: string;
  readonly status: string;
  readonly expiresAt: string;
  readonly actions: string;
  readonly viewDetails: string;
  readonly cancelOrder: string;
  readonly terminateOrder: string;
  readonly editOrder: string;
  readonly loading: string;
  readonly loadFailed: string;
  readonly retry: string;
  readonly noOrders: string;
  readonly noOrdersHint: string;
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
  readonly eventsTitle: string;
  readonly eventsLoading: string;
  readonly eventsEmpty: string;
  readonly eventsLoadFailed: string;
  readonly eventActor: string;
  readonly actorPublisher: string;
  readonly actorEnterpriseAdmin: string;
  readonly actorSystem: string;
  readonly eventCreated: string;
  readonly eventLinkIssued: string;
  readonly eventAuthorized: string;
  readonly eventTerminationRequested: string;
  readonly eventTerminationConfirmed: string;
  readonly eventExpired: string;
  readonly eventCancelled: string;
  readonly eventSeatAssigned: string;
  readonly eventSeatReleased: string;
  readonly eventOrderResized: string;
  readonly eventSeatPolicyCreated: string;
  readonly eventSeatPolicyUpdated: string;
  readonly eventSeatPolicyDeleted: string;
  readonly eventSeatBlacklistAdded: string;
  readonly eventSeatBlacklistRemoved: string;
  readonly eventSeatsBulkReleased: string;
  readonly eventSeatsExported: string;
  readonly eventUnknown: string;
  readonly orderId: string;
  readonly applicationId: string;
  readonly enterpriseTenant: string;
  readonly managementScope: string;
  readonly seatName: string;
  readonly duration: string;
  readonly months: string;
  readonly createdAt: string;
  readonly authorizedAt: string;
  readonly terminatedAt: string;
  readonly terminationReason: string;
  readonly active: string;
  readonly expired: string;
  readonly pendingAuthorization: string;
  readonly pendingTermination: string;
  readonly terminated: string;
  readonly cancelled: string;
  readonly allMembers: string;
  readonly seatBased: string;
  readonly close: string;
  readonly cancel: string;
  readonly save: string;
  readonly saving: string;
  readonly confirmCancel: string;
  readonly cancelTitle: string;
  readonly cancelHint: string;
  readonly cancelReason: string;
  readonly cancelReasonPlaceholder: string;
  readonly cancellationReason: string;
  readonly cancelSuccess: string;
  readonly terminateTitle: string;
  readonly terminateHint: string;
  readonly terminateReason: string;
  readonly terminateReasonPlaceholder: string;
  readonly requiredReason: string;
  readonly confirmTerminate: string;
  readonly terminateSuccess: string;
  readonly editTitle: string;
  readonly editHint: string;
  readonly seatCapacity: string;
  readonly updateSuccess: string;
  readonly operationFailed: string;
  readonly authRequired: string;
  readonly permissionDenied: string;
  readonly conflict: string;
  readonly notFound: string;
  readonly validationFailed: string;
  readonly networkFailed: string;
  readonly timeout: string;
  readonly serverFailed: string;
}

export const ordersZhCn: OrdersMessages = {
  eyebrow: '订阅与许可',
  title: '企业订单',
  description: '查看企业授权订单的授权模式、席位容量与生命周期事件，并按权限取消、终止或调整订单。',
  searchPlaceholder: '搜索订单号、企业或席位名称',
  statusFilter: '订单状态',
  allStatuses: '全部状态',
  orderNo: '订单号',
  enterprise: '授权企业',
  authorizationMode: '授权模式',
  seatUsage: '席位（已用 / 上限）',
  status: '状态',
  expiresAt: '到期时间',
  actions: '操作',
  viewDetails: '详情',
  cancelOrder: '取消订单',
  terminateOrder: '终止订单',
  editOrder: '调整订单',
  loading: '正在加载订单…',
  loadFailed: '订单加载失败，请重试。',
  retry: '重试',
  noOrders: '暂无企业授权订单',
  noOrdersHint: '为应用创建企业授权订单后，订单会在此展示。',
  noResults: '没有匹配的订单',
  total: '共 {total} 条订单',
  previousPage: '上一页',
  nextPage: '下一页',
  perPage: '/ 页',
  jumpToPage: '跳转到指定页',
  goToPage: '跳转',
  detailsTitle: '订单详情',
  detailLoading: '正在加载订单详情…',
  detailLoadFailed: '订单详情加载失败，请重试。',
  eventsTitle: '订单事件',
  eventsLoading: '正在加载订单事件…',
  eventsEmpty: '暂无订单事件',
  eventsLoadFailed: '订单事件加载失败，请重试。',
  eventActor: '操作方',
  actorPublisher: '发布方',
  actorEnterpriseAdmin: '企业管理员',
  actorSystem: '系统',
  eventCreated: '订单已创建',
  eventLinkIssued: '授权链接已签发',
  eventAuthorized: '企业已确认授权',
  eventTerminationRequested: '已申请终止',
  eventTerminationConfirmed: '终止已确认',
  eventExpired: '授权已到期',
  eventCancelled: '订单已取消',
  eventSeatAssigned: '席位已分配',
  eventSeatReleased: '席位已回收',
  eventOrderResized: '席位容量已调整',
  eventSeatPolicyCreated: '部门策略已创建',
  eventSeatPolicyUpdated: '部门策略已更新',
  eventSeatPolicyDeleted: '部门策略已删除',
  eventSeatBlacklistAdded: '成员已加入黑名单',
  eventSeatBlacklistRemoved: '成员已移出黑名单',
  eventSeatsBulkReleased: '席位已批量回收',
  eventSeatsExported: '席位名单已导出',
  eventUnknown: '订单事件',
  orderId: '订单标识',
  applicationId: '应用标识',
  enterpriseTenant: '企业租户',
  managementScope: '管理范围',
  seatName: '席位名称',
  duration: '授权期限',
  months: '个月',
  createdAt: '创建时间',
  authorizedAt: '授权时间',
  terminatedAt: '终止时间',
  terminationReason: '终止原因',
  active: '生效中',
  expired: '已到期',
  pendingAuthorization: '待授权',
  pendingTermination: '待确认终止',
  terminated: '已终止',
  cancelled: '已取消',
  allMembers: '企业全员',
  seatBased: '按席位',
  close: '关闭',
  cancel: '取消',
  save: '保存',
  saving: '正在保存',
  confirmCancel: '确认取消',
  cancelTitle: '取消该订单？',
  cancelHint: '取消后该订单将失效，未使用的授权立即释放；已授权记录会保留。',
  cancelReason: '取消原因',
  cancelReasonPlaceholder: '可填写取消原因（选填，最多 200 字）',
  cancellationReason: '取消原因',
  cancelSuccess: '订单已取消。',
  terminateTitle: '终止该订单？',
  terminateHint: '终止请求会进入待确认状态；确认后企业成员将失去该应用访问权限。',
  terminateReason: '终止原因',
  terminateReasonPlaceholder: '请输入终止原因',
  requiredReason: '请填写终止原因。',
  confirmTerminate: '提交终止',
  terminateSuccess: '终止请求已提交。',
  editTitle: '调整席位配置',
  editHint: '席位数不能低于已分配席位数。',
  seatCapacity: '席位上限',
  updateSuccess: '订单已更新。',
  operationFailed: '操作失败，请稍后重试。',
  authRequired: '当前会话缺少企业租户上下文，请重新登录后重试。',
  permissionDenied: '当前账号没有企业订单管理权限。',
  conflict: '订单状态已变化，请刷新后重试。',
  notFound: '订单不存在或已被移除。',
  validationFailed: '提交内容无效，请检查后重试。',
  networkFailed: '无法连接 IAM 服务，请检查网络后重试。',
  timeout: 'IAM 服务响应超时，请稍后重试。',
  serverFailed: 'IAM 服务暂时不可用，请稍后重试。',
};
