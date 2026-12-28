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
  readonly paymentSectionTitle: string;
  readonly paymentSectionIntro: string;
  readonly openPaymentConfig: string;
}

export const appCenterZhCn: AppCenterMessages = {
  locale: 'zh-CN',
  title: '部署应用',
  subtitle: '管理组织自己部署的应用。',
  search: '搜索',
  searchPlaceholder: '搜索应用名称或 slug',
  kindFilter: '应用类型',
  allKinds: '全部类型',
  refresh: '刷新',
  loading: '正在加载部署应用…',
  loadFailed: '部署应用加载失败',
  retry: '重试',
  empty: '暂无已部署的应用',
  emptyHint: '该组织尚未部署任何应用。部署应用后会显示在这里。',
  noResults: '没有符合条件的应用',
  resetFilters: '重置筛选',
  colApplication: '应用',
  colKind: '类型',
  colStatus: '状态',
  colEnvironment: '默认环境',
  colDomain: '访问域名',
  colUpdatedAt: '更新时间',
  colActions: '操作',
  actionManage: '查看详情',
  totalCount: '共 {count} 个应用',
  loadedCount: '当前页 {count} 个应用',
  pageSizeLabel: '每页',
  previousPage: '上一页',
  nextPage: '下一页',
  operationFailed: '操作失败',
  authRequired: '当前登录已失效，请重新登录。',
  permissionDenied: '当前账号没有部署应用管理权限。',
  notFound: '部署应用不存在。',
  validationFailed: '请求内容不合法，请检查后重试。',
  conflict: '部署应用已被其他操作修改，请刷新后重试。',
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
  kindPadApp: 'Pad 应用',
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
  paymentSectionTitle: '支付账号',
  paymentSectionIntro: '支付账号及其与应用的绑定由支付域在支付配置中管理。',
  openPaymentConfig: '前往支付配置',
};
