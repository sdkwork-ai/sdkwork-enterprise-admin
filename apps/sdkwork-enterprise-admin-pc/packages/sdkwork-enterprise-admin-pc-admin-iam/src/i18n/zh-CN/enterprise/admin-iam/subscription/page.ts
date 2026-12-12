export interface SubscriptionMessages {
  readonly eyebrow: string;
  readonly title: string;
  readonly description: string;
  readonly summaryTitle: string;
  readonly summaryHint: string;
  readonly grantsTitle: string;
  readonly grantsHint: string;
  readonly readOnlyHint: string;
  readonly loading: string;
  readonly loadFailed: string;
  readonly retry: string;
  readonly noOrders: string;
  readonly noOrdersHint: string;
  readonly noGrants: string;
  readonly noGrantsHint: string;
  readonly enterprise: string;
  readonly authorizationMode: string;
  readonly seatUsage: string;
  readonly activeSeats: string;
  readonly duration: string;
  readonly months: string;
  readonly status: string;
  readonly expiresAt: string;
  readonly orderNo: string;
  readonly applicationId: string;
  readonly managementScope: string;
  readonly seatName: string;
  readonly total: string;
  readonly previousPage: string;
  readonly nextPage: string;
  readonly perPage: string;
  readonly jumpToPage: string;
  readonly goToPage: string;
  readonly currentOrders: string;
  readonly expiringSoon: string;
  readonly expiredNotice: string;
  readonly active: string;
  readonly expired: string;
  readonly pendingAuthorization: string;
  readonly pendingTermination: string;
  readonly terminated: string;
  readonly cancelled: string;
  readonly allMembers: string;
  readonly seatBased: string;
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

export const subscriptionZhCn: SubscriptionMessages = {
  eyebrow: '订阅与许可',
  title: '企业订阅',
  description: '汇总当前企业的授权订单与权益授予，查看授权模式、席位使用、授权期限和到期提醒。',
  summaryTitle: '当前订阅概览',
  summaryHint: '来自 IAM 企业授权订单的实时数据。',
  grantsTitle: '权益授予记录',
  grantsHint: '企业获得的全部授权订单，包括已到期、已终止与已取消的记录。',
  readOnlyHint: '订阅与权益为只读数据，如需变更请前往企业订单页面或联系应用发布方。',
  loading: '正在加载企业订阅…',
  loadFailed: '企业订阅加载失败，请重试。',
  retry: '重试',
  noOrders: '暂无生效中的企业订阅',
  noOrdersHint: '企业授权订单生效后会在此展示授权概览。',
  noGrants: '暂无权益授予记录',
  noGrantsHint: '应用发布方为企业开通授权后会在此展示。',
  enterprise: '授权企业',
  authorizationMode: '授权模式',
  seatUsage: '席位（已用 / 上限）',
  activeSeats: '生效席位数',
  duration: '授权期限',
  months: '个月',
  status: '状态',
  expiresAt: '到期时间',
  orderNo: '订单号',
  applicationId: '应用标识',
  managementScope: '管理范围',
  seatName: '席位名称',
  total: '共 {total} 条记录',
  previousPage: '上一页',
  nextPage: '下一页',
  perPage: '/ 页',
  jumpToPage: '跳转到指定页',
  goToPage: '跳转',
  currentOrders: '生效订单',
  expiringSoon: '{orderNo} 将于 {days} 天后到期',
  expiredNotice: '{orderNo} 已于 {date} 到期',
  active: '生效中',
  expired: '已到期',
  pendingAuthorization: '待授权',
  pendingTermination: '待确认终止',
  terminated: '已终止',
  cancelled: '已取消',
  allMembers: '企业全员',
  seatBased: '按席位',
  operationFailed: '操作失败，请稍后重试。',
  authRequired: '当前会话缺少企业租户上下文，请重新登录后重试。',
  permissionDenied: '当前账号没有企业订阅查看权限。',
  conflict: '订阅数据已变化，请刷新后重试。',
  notFound: '订阅记录不存在或已被移除。',
  validationFailed: '请求参数无效，请刷新后重试。',
  networkFailed: '无法连接 IAM 服务，请检查网络后重试。',
  timeout: 'IAM 服务响应超时，请稍后重试。',
  serverFailed: 'IAM 服务暂时不可用，请稍后重试。',
};
