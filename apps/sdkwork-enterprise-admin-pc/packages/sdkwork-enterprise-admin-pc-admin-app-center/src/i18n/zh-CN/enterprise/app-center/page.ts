export interface AppCenterMessages {
  readonly locale: string;
  readonly title: string;
  readonly subtitle: string;
  readonly search: string;
  readonly searchPlaceholder: string;
  readonly kindFilter: string;
  readonly allKinds: string;
  readonly refresh: string;
  readonly loading: string;
  readonly loadFailed: string;
  readonly retry: string;
  readonly empty: string;
  readonly emptyHint: string;
  readonly noResults: string;
  readonly resetFilters: string;
  readonly colApplication: string;
  readonly colKind: string;
  readonly colStatus: string;
  readonly colEnvironment: string;
  readonly colDomain: string;
  readonly colUpdatedAt: string;
  readonly colActions: string;
  readonly actionManage: string;
  readonly totalCount: string;
  readonly loadedCount: string;
  readonly pageSizeLabel: string;
  readonly previousPage: string;
  readonly nextPage: string;
  readonly operationFailed: string;
  readonly authRequired: string;
  readonly permissionDenied: string;
  readonly notFound: string;
  readonly validationFailed: string;
  readonly conflict: string;
  readonly networkFailed: string;
  readonly timeout: string;
  readonly serverFailed: string;
  readonly organizationLoginRequired: string;
  readonly close: string;
  readonly cancel: string;
  readonly kindStaticWeb: string;
  readonly kindSpaWeb: string;
  readonly kindH5Web: string;
  readonly kindPcWeb: string;
  readonly kindApiService: string;
  readonly kindWechatMiniProgram: string;
  readonly kindDouyinMiniProgram: string;
  readonly kindIosApp: string;
  readonly kindAndroidApp: string;
  readonly kindHarmonyosApp: string;
  readonly kindFlutterApp: string;
  readonly kindDesktopApp: string;
  readonly kindUnknown: string;
  readonly appStatusDraft: string;
  readonly appStatusReady: string;
  readonly appStatusActive: string;
  readonly appStatusPaused: string;
  readonly appStatusArchived: string;
  readonly appStatusFailed: string;
  readonly appStatusUnknown: string;
  readonly ownerOrganization: string;
  readonly ownerTenant: string;
  readonly ownerPlatform: string;
  readonly ownerUser: string;
  readonly ownerUnknown: string;
  readonly envDevelopment: string;
  readonly envTest: string;
  readonly envStaging: string;
  readonly envDemo: string;
  readonly envProduction: string;
  readonly detailKind: string;
  readonly detailStatus: string;
  readonly detailOwner: string;
  readonly detailEnvironment: string;
  readonly detailDomain: string;
  readonly detailUpdatedAt: string;
  readonly detailSlug: string;
  readonly detailDescriptionEmpty: string;
  readonly bindingsTitle: string;
  readonly bindingsIntro: string;
  readonly bindingsLoading: string;
  readonly bindingsLoadFailed: string;
  readonly bindingsEmpty: string;
  readonly environmentSelectLabel: string;
  readonly noLifecycleEnvironment: string;
  readonly boundTitle: string;
  readonly boundEmpty: string;
  readonly defaultBadge: string;
  readonly unbindAction: string;
  readonly unbinding: string;
  readonly availableTitle: string;
  readonly availableEmpty: string;
  readonly availableNoActive: string;
  readonly bindAction: string;
  readonly binding: string;
  readonly bindAccountLabel: string;
  readonly bindAccountPlaceholder: string;
  readonly bindDefaultLabel: string;
  readonly bindRequiresAccount: string;
  readonly paymentAccountsLoading: string;
  readonly paymentAccountsLoadFailed: string;
  readonly paymentAccountsTruncated: string;
  readonly openPaymentConfig: string;
  readonly paymentAccountsEmpty: string;
  readonly bindSuccess: string;
  readonly unbindSuccess: string;
  readonly payEnvDevelopment: string;
  readonly payEnvSandbox: string;
  readonly payEnvProduction: string;
  readonly payStatusActive: string;
  readonly payStatusInactive: string;
  readonly payStatusSuspended: string;
  readonly payStatusDeprecated: string;
  readonly linkedAccountUnknown: string;
  readonly providerStripe: string;
  readonly providerAlipay: string;
  readonly providerWechatPay: string;
  readonly providerSandbox: string;
  readonly providerUnknown: string;
}

export const appCenterZhCn: AppCenterMessages = {
  locale: 'zh-CN',
  title: '部署应用',
  subtitle: '管理组织自己部署的应用，并为每个部署环境关联企业支付配置中的支付账号（收款账户）。',
  search: '搜索',
  searchPlaceholder: '搜索应用名称或 slug',
  kindFilter: '应用类型',
  allKinds: '全部类型',
  refresh: '刷新',
  loading: '正在加载部署应用…',
  loadFailed: '部署应用加载失败',
  retry: '重试',
  empty: '暂无已部署的应用',
  emptyHint: '该组织尚未部署任何应用。部署应用后会显示在这里，并可关联支付账号。',
  noResults: '没有符合条件的应用',
  resetFilters: '重置筛选',
  colApplication: '应用',
  colKind: '类型',
  colStatus: '状态',
  colEnvironment: '默认环境',
  colDomain: '访问域名',
  colUpdatedAt: '更新时间',
  colActions: '操作',
  actionManage: '管理支付账号',
  totalCount: '共 {count} 个应用',
  loadedCount: '当前页 {count} 个应用',
  pageSizeLabel: '每页',
  previousPage: '上一页',
  nextPage: '下一页',
  operationFailed: '操作失败',
  authRequired: '当前登录已失效，请重新登录。',
  permissionDenied: '当前账号没有部署应用管理权限。',
  notFound: '部署应用或支付账号不存在。',
  validationFailed: '请求内容不合法，请检查后重试。',
  conflict: '应用绑定已被其他操作修改，请刷新后重试。',
  networkFailed: '无法连接部署服务，请检查网络后重试。',
  timeout: '部署服务响应超时，请稍后重试。',
  serverFailed: '部署服务暂时不可用，请稍后重试。',
  organizationLoginRequired: '部署应用管理需要组织账号登录，请使用组织账号登录后重试。',
  close: '关闭',
  cancel: '取消',
  kindStaticWeb: '静态站点',
  kindSpaWeb: '单页应用',
  kindH5Web: 'H5 应用',
  kindPcWeb: 'PC 应用',
  kindApiService: 'API 服务',
  kindWechatMiniProgram: '微信小程序',
  kindDouyinMiniProgram: '抖音小程序',
  kindIosApp: 'iOS 应用',
  kindAndroidApp: 'Android 应用',
  kindHarmonyosApp: 'HarmonyOS 应用',
  kindFlutterApp: 'Flutter 应用',
  kindDesktopApp: '桌面应用',
  kindUnknown: '未知类型',
  appStatusDraft: '草稿',
  appStatusReady: '就绪',
  appStatusActive: '运行中',
  appStatusPaused: '已暂停',
  appStatusArchived: '已归档',
  appStatusFailed: '失败',
  appStatusUnknown: '未知状态',
  ownerOrganization: '组织',
  ownerTenant: '租户共享',
  ownerPlatform: '平台',
  ownerUser: '个人',
  ownerUnknown: '未知归属',
  envDevelopment: '开发',
  envTest: '测试',
  envStaging: '预发布',
  envDemo: '演示',
  envProduction: '生产',
  detailKind: '应用类型',
  detailStatus: '应用状态',
  detailOwner: '归属',
  detailEnvironment: '默认环境',
  detailDomain: '访问域名',
  detailUpdatedAt: '更新时间',
  detailSlug: 'Slug',
  detailDescriptionEmpty: '该应用没有填写描述。',
  bindingsTitle: '支付账号绑定',
  bindingsIntro: '按部署环境管理应用可用的支付账号；同一服务商在一个环境内只能有一个默认账号。',
  bindingsLoading: '正在加载支付账号绑定…',
  bindingsLoadFailed: '支付账号绑定加载失败',
  bindingsEmpty: '该应用尚未绑定任何支付账号。',
  environmentSelectLabel: '部署环境',
  noLifecycleEnvironment: '该应用没有可绑定的生命周期环境。',
  boundTitle: '已绑定支付账号',
  boundEmpty: '当前环境尚未绑定支付账号。',
  defaultBadge: '默认',
  unbindAction: '解绑',
  unbinding: '解绑中…',
  availableTitle: '可添加的支付账号',
  availableEmpty: '当前环境已绑定全部可用支付账号。',
  availableNoActive: '没有已启用的支付账号。请先在支付配置中创建并启用账号。',
  bindAction: '绑定',
  binding: '绑定中…',
  bindAccountLabel: '选择支付账号',
  bindAccountPlaceholder: '请选择支付账号',
  bindDefaultLabel: '设为该服务商在当前环境的默认账号',
  bindRequiresAccount: '请选择要绑定的支付账号。',
  paymentAccountsLoading: '正在加载支付账号…',
  paymentAccountsLoadFailed: '支付账号加载失败',
  paymentAccountsTruncated: '仅显示前 200 个支付账号。',
  openPaymentConfig: '前往支付配置',
  paymentAccountsEmpty: '尚未配置支付账号。请先在支付配置中创建账号。',
  bindSuccess: '支付账号已绑定到应用。',
  unbindSuccess: '支付账号已解绑。',
  payEnvDevelopment: '开发',
  payEnvSandbox: '沙箱',
  payEnvProduction: '生产',
  payStatusActive: '已启用',
  payStatusInactive: '未启用',
  payStatusSuspended: '已暂停',
  payStatusDeprecated: '已弃用',
  linkedAccountUnknown: '该绑定引用的支付账号已不在当前支付配置中。',
  providerStripe: 'Stripe',
  providerAlipay: '支付宝',
  providerWechatPay: '微信支付',
  providerSandbox: '沙箱',
  providerUnknown: '未知服务商',
};
