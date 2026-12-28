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
  readonly kindPadApp: string;
  readonly kindDockerApp: string;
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
  readonly providerSelectLabel: string;
  readonly identityTitle: string;
  readonly identityAppIdLabel: string;
  readonly identityIdHint: string;
  readonly identityRegisterTitle: string;
  readonly identityRegisterHint: string;
  readonly identityAppIdInputLabel: string;
  readonly identityAppIdPlaceholderWechat: string;
  readonly identityAppIdPlaceholderAlipay: string;
  readonly identityAppIdPlaceholderGeneric: string;
  readonly identityRegisterAction: string;
  readonly identityRegistering: string;
  readonly identityRegisterSuccess: string;
  readonly identityRequired: string;
  readonly boundTitle: string;
  readonly boundEmpty: string;
  readonly bindingLoading: string;
  readonly bindingLoadFailed: string;
  readonly bindMerchantAction: string;
  readonly bindMerchantLabel: string;
  readonly bindMerchantPlaceholder: string;
  readonly bindMerchantRequires: string;
  readonly bindProductsLabel: string;
  readonly bindProductsRequired: string;
  readonly bindConfirmedLabel: string;
  readonly saveBindingAction: string;
  readonly savingBinding: string;
  readonly bindConfirmedSuccess: string;
  readonly bindPendingSuccess: string;
  readonly confirmEnableAction: string;
  readonly disableAction: string;
  readonly enableAction: string;
  readonly deleteAction: string;
  readonly bindingConfirmedBadge: string;
  readonly bindingPendingBadge: string;
  readonly bindingStatusActive: string;
  readonly bindingStatusInactive: string;
  readonly bindingProductsLine: string;
  readonly merchantNoLine: string;
  readonly bindingConfirmedSuccess: string;
  readonly bindingDisabledSuccess: string;
  readonly bindingEnabledSuccess: string;
  readonly bindingDeletedSuccess: string;
  readonly noAvailableMerchants: string;
  readonly noPaymentMethods: string;
  readonly openPaymentConfig: string;
  readonly payEnvDevelopment: string;
  readonly payEnvSandbox: string;
  readonly payEnvProduction: string;
  readonly providerStripe: string;
  readonly providerAlipay: string;
  readonly providerWechatPay: string;
  readonly providerSandbox: string;
  readonly providerUnknown: string;
}

export const appCenterZhCn: AppCenterMessages = {
  locale: 'zh-CN',
  title: '部署应用',
  subtitle: '管理组织自己部署的应用，并为应用登记支付应用身份、关联支付商户。',
  search: '搜索',
  searchPlaceholder: '搜索应用名称或 slug',
  kindFilter: '应用类型',
  allKinds: '全部类型',
  refresh: '刷新',
  loading: '正在加载部署应用…',
  loadFailed: '部署应用加载失败',
  retry: '重试',
  empty: '暂无已部署的应用',
  emptyHint: '该组织尚未部署任何应用。部署应用后会显示在这里，并可配置应用支付关联。',
  noResults: '没有符合条件的应用',
  resetFilters: '重置筛选',
  colApplication: '应用',
  colKind: '类型',
  colStatus: '状态',
  colEnvironment: '默认环境',
  colDomain: '访问域名',
  colUpdatedAt: '更新时间',
  colActions: '操作',
  actionManage: '支付设置',
  totalCount: '共 {count} 个应用',
  loadedCount: '当前页 {count} 个应用',
  pageSizeLabel: '每页',
  previousPage: '上一页',
  nextPage: '下一页',
  operationFailed: '操作失败',
  authRequired: '当前登录已失效，请重新登录。',
  permissionDenied: '当前账号没有部署应用管理权限。',
  notFound: '部署应用或支付绑定不存在。',
  validationFailed: '请求内容不合法，请检查后重试。',
  conflict: '支付绑定已被其他操作修改，请刷新后重试。',
  networkFailed: '无法连接部署或支付服务，请检查网络后重试。',
  timeout: '部署或支付服务响应超时，请稍后重试。',
  serverFailed: '部署或支付服务暂时不可用，请稍后重试。',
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
  kindPadApp: '平板应用',
  kindDockerApp: 'Docker 应用',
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
  bindingsTitle: '支付设置',
  bindingsIntro: '应用直连支付商户。公众号和小程序的支付关联请在各自账号的“关联支付账号”中维护。',
  bindingsLoading: '正在加载支付设置…',
  bindingsLoadFailed: '支付设置加载失败',
  providerSelectLabel: '支付渠道',
  identityTitle: '支付应用身份',
  identityAppIdLabel: '支付应用 AppID',
  identityIdHint: '支付应用身份 ID（下单时可通过 paymentAppId 指定）：{id}',
  identityRegisterTitle: '登记应用的支付身份',
  identityRegisterHint: '应用发起支付时使用自己的应用身份。请填写开放平台或支付平台为该应用分配的应用标识。',
  identityAppIdInputLabel: '支付应用 AppID',
  identityAppIdPlaceholderWechat: '微信开放平台移动应用/网站应用 AppID',
  identityAppIdPlaceholderAlipay: '支付宝开放平台 App ID',
  identityAppIdPlaceholderGeneric: '支付平台应用 AppID',
  identityRegisterAction: '登记支付身份',
  identityRegistering: '登记中…',
  identityRegisterSuccess: '已登记应用的支付身份，可以继续关联支付商户。',
  identityRequired: '请填写支付应用 AppID。',
  boundTitle: '已关联支付账号',
  boundEmpty: '尚未关联支付账号。请先在支付配置中配置已启用的支付商户。',
  bindingLoading: '正在加载支付商户关联…',
  bindingLoadFailed: '支付商户关联加载失败',
  bindMerchantAction: '关联支付账号',
  bindMerchantLabel: '支付商户',
  bindMerchantPlaceholder: '请选择支付商户',
  bindMerchantRequires: '请选择支付商户并至少选择一个支付产品。',
  bindProductsLabel: '支持的支付产品',
  bindProductsRequired: '至少选择一个支付产品。',
  bindConfirmedLabel: '我已在支付渠道侧完成该商户号与当前应用的授权确认',
  saveBindingAction: '保存关联',
  savingBinding: '保存中…',
  bindConfirmedSuccess: '支付商户关联已保存并启用。',
  bindPendingSuccess: '已保存待确认关联，请在支付渠道侧确认后再启用。',
  confirmEnableAction: '确认并启用',
  disableAction: '停用',
  enableAction: '重新启用',
  deleteAction: '删除',
  bindingConfirmedBadge: '已确认',
  bindingPendingBadge: '待确认',
  bindingStatusActive: '已启用',
  bindingStatusInactive: '已停用',
  bindingProductsLine: '产品：{products}',
  merchantNoLine: '商户号 {merchantNo} · {environment}',
  bindingConfirmedSuccess: '支付商户关联已确认并启用。',
  bindingDisabledSuccess: '支付商户关联已停用。',
  bindingEnabledSuccess: '支付商户关联已重新启用。',
  bindingDeletedSuccess: '支付商户关联已删除。',
  noAvailableMerchants: '当前渠道没有可关联的已启用支付商户。请先在支付配置中创建并启用商户。',
  noPaymentMethods: '当前渠道没有可用的支付产品。',
  openPaymentConfig: '前往支付配置',
  payEnvDevelopment: '开发',
  payEnvSandbox: '沙箱',
  payEnvProduction: '生产',
  providerStripe: 'Stripe',
  providerAlipay: '支付宝',
  providerWechatPay: '微信支付',
  providerSandbox: '沙箱',
  providerUnknown: '未知服务商',
};
