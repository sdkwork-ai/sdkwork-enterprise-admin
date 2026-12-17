export interface OAuthAccountsMessages {
  readonly locale: string;
  readonly titleOfficial: string;
  readonly titleMiniProgram: string;
  readonly subtitleOfficial: string;
  readonly subtitleMiniProgram: string;
  readonly search: string;
  readonly searchPlaceholder: string;
  readonly statusFilter: string;
  readonly allStatuses: string;
  readonly statusEnabled: string;
  readonly statusDisabled: string;
  readonly refresh: string;
  readonly createOfficial: string;
  readonly createMiniProgram: string;
  readonly loading: string;
  readonly loadFailed: string;
  readonly retry: string;
  readonly emptyOfficial: string;
  readonly emptyMiniProgram: string;
  readonly emptyHintOfficial: string;
  readonly emptyHintMiniProgram: string;
  readonly noResults: string;
  readonly resetFilters: string;
  readonly colAccount: string;
  readonly colAppId: string;
  readonly colType: string;
  readonly colStatus: string;
  readonly colAuthorization: string;
  readonly colLastVerified: string;
  readonly colUpdatedAt: string;
  readonly colActions: string;
  readonly actionEdit: string;
  readonly actionEnable: string;
  readonly actionDisable: string;
  readonly actionDelete: string;
  readonly updating: string;
  readonly accountTypeService: string;
  readonly accountTypeSubscription: string;
  readonly accountTypeUnset: string;
  readonly kindOfficial: string;
  readonly kindMiniProgram: string;
  readonly authorizationPending: string;
  readonly authorizationAuthorized: string;
  readonly authorizationRevoked: string;
  readonly authorizationFailed: string;
  readonly authorizationExpired: string;
  readonly totalCount: string;
  readonly loadedCount: string;
  readonly pageSizeLabel: string;
  readonly previousPage: string;
  readonly nextPage: string;
  readonly truncatedHint: string;
  readonly operationFailed: string;
  readonly authRequired: string;
  readonly permissionDenied: string;
  readonly notFound: string;
  readonly validationFailed: string;
  readonly conflict: string;
  readonly duplicateAppId: string;
  readonly networkFailed: string;
  readonly timeout: string;
  readonly serverFailed: string;
  readonly close: string;
  readonly createTitleOfficial: string;
  readonly createTitleMiniProgram: string;
  readonly editTitleOfficial: string;
  readonly editTitleMiniProgram: string;
  readonly createSubtitle: string;
  readonly editSubtitle: string;
  readonly integrationHint: string;
  readonly editCredentialsHint: string;
  readonly fieldDisplayName: string;
  readonly hintDisplayName: string;
  readonly fieldAppId: string;
  readonly hintAppIdOfficial: string;
  readonly hintAppIdMiniProgram: string;
  readonly placeholderAppId: string;
  readonly fieldAppSecret: string;
  readonly hintAppSecretCreate: string;
  readonly hintAppSecretEdit: string;
  readonly fieldAccountType: string;
  readonly hintAccountType: string;
  readonly fieldOriginalId: string;
  readonly hintOriginalId: string;
  readonly placeholderOriginalId: string;
  readonly fieldRedirectUri: string;
  readonly hintRedirectUri: string;
  readonly placeholderRedirectUri: string;
  readonly fieldEnabled: string;
  readonly fieldEnabledEdit: string;
  readonly hintEnabled: string;
  readonly validationDisplayNameRequired: string;
  readonly validationAppIdRequired: string;
  readonly validationAppSecretRequired: string;
  readonly validationOriginalIdFormat: string;
  readonly createdSuccess: string;
  readonly updatedSuccess: string;
  readonly deletedSuccess: string;
  readonly enabledSuccess: string;
  readonly disabledSuccess: string;
  readonly deleteTitle: string;
  readonly deleteDescription: string;
  readonly deleteConfirm: string;
  readonly deleting: string;
  readonly saving: string;
  readonly save: string;
  readonly cancel: string;
  readonly lastVerifiedNever: string;
  readonly originalIdLabel: string;
}

export const oauthAccountsZhCn: OAuthAccountsMessages = {
  locale: 'zh-CN',
  titleOfficial: '公众号账号',
  titleMiniProgram: '小程序账号',
  subtitleOfficial: '管理企业公众号的登录授权账号（AppID / AppSecret）。保存时会自动创建或复用对应的微信登录集成。',
  subtitleMiniProgram: '管理企业小程序的登录授权账号（AppID / AppSecret）。保存时会自动创建或复用对应的微信登录集成。',
  search: '搜索',
  searchPlaceholder: '搜索账号名称、AppID 或原始 ID',
  statusFilter: '状态',
  allStatuses: '全部状态',
  statusEnabled: '已启用',
  statusDisabled: '已停用',
  refresh: '刷新',
  createOfficial: '新增公众号',
  createMiniProgram: '新增小程序',
  loading: '正在加载 OAuth 账号…',
  loadFailed: 'OAuth 账号加载失败',
  retry: '重试',
  emptyOfficial: '还没有公众号账号',
  emptyMiniProgram: '还没有小程序账号',
  emptyHintOfficial: '新增公众号后，可直接用于微信登录、网页授权与 JSAPI 支付。',
  emptyHintMiniProgram: '新增小程序后，可直接用于微信小程序登录与小程序支付。',
  noResults: '没有符合条件的账号',
  resetFilters: '重置筛选',
  colAccount: '账号',
  colAppId: 'AppID',
  colType: '类型',
  colStatus: '状态',
  colAuthorization: '授权状态',
  colLastVerified: '最近验证',
  colUpdatedAt: '更新时间',
  colActions: '操作',
  actionEdit: '编辑',
  actionEnable: '启用',
  actionDisable: '停用',
  actionDelete: '删除',
  updating: '处理中…',
  accountTypeService: '服务号',
  accountTypeSubscription: '订阅号',
  accountTypeUnset: '未设置类型',
  kindOfficial: '公众号',
  kindMiniProgram: '小程序',
  authorizationPending: '待授权',
  authorizationAuthorized: '已授权',
  authorizationRevoked: '已取消授权',
  authorizationFailed: '授权失败',
  authorizationExpired: '授权已过期',
  totalCount: '共 {count} 个账号',
  loadedCount: '当前页 {count} 个账号',
  pageSizeLabel: '每页',
  previousPage: '上一页',
  nextPage: '下一页',
  truncatedHint: '账号数量超过一次可加载的上限，当前仅显示前 2000 条，请使用搜索缩小范围。',
  operationFailed: '操作失败',
  authRequired: '当前登录已失效，请重新登录。',
  permissionDenied: '当前账号无权管理 OAuth 账号。',
  notFound: 'OAuth 账号不存在或已被删除。',
  validationFailed: '请求内容不合法，请检查后重试。',
  conflict: '账号已存在或已被其他操作修改，请检查 AppID 并刷新后重试。',
  duplicateAppId: '该 AppID 已存在对应的 OAuth 账号，请直接编辑已有账号。',
  networkFailed: '无法连接 IAM 服务，请检查网络后重试。',
  timeout: 'IAM 服务响应超时，请稍后重试。',
  serverFailed: 'IAM 服务暂时不可用，请稍后重试。',
  close: '关闭',
  createTitleOfficial: '新增公众号',
  createTitleMiniProgram: '新增小程序',
  editTitleOfficial: '编辑公众号',
  editTitleMiniProgram: '编辑小程序',
  createSubtitle: '填写微信后台的 AppID 与 AppSecret，系统会自动完成登录集成与账号配置。',
  editSubtitle: '修改账号资料、凭据或启用状态；账号类型在创建后不可更改。',
  integrationHint: '保存时会自动创建或复用对应的微信登录集成（官网授权或小程序登录），无需手动配置 OAuth 客户端。',
  editCredentialsHint: '修改 AppID 或填写新的 AppSecret 会同步到登录集成与 OAuth 客户端；AppSecret 留空表示保持不变。',
  fieldDisplayName: '账号名称',
  hintDisplayName: '用于后台识别该账号，可随时修改。',
  fieldAppId: 'AppID',
  hintAppIdOfficial: '公众号后台「设置与开发 → 基本配置」中的开发者 ID（AppID）。',
  hintAppIdMiniProgram: '小程序后台「开发管理 → 开发设置」中的 AppID（通常以 wx 开头）。',
  placeholderAppId: '例如 wx1234567890abcdef',
  fieldAppSecret: 'AppSecret',
  hintAppSecretCreate: '公众号 / 小程序后台的开发者密码（AppSecret），保存后不再回显。',
  hintAppSecretEdit: '留空保持不变；填写后将替换已保存的 AppSecret。',
  fieldAccountType: '账号类型',
  hintAccountType: '公众号支持服务号与订阅号；不同类型可用的接口能力不同。',
  fieldOriginalId: '原始 ID',
  hintOriginalId: '公众号「账号详情」中的原始 ID，例如 gh_xxxxxxxxxxxx；可留空。',
  placeholderOriginalId: 'gh_xxxxxxxxxxxx',
  fieldRedirectUri: '授权回调地址',
  hintRedirectUri: '可选。留空时使用平台为该登录集成配置的默认回调地址。',
  placeholderRedirectUri: 'https://your-domain.com/oauth/callback',
  fieldEnabled: '创建后立即启用',
  fieldEnabledEdit: '启用账号',
  hintEnabled: '启用后账号可立即用于登录与授权；也可以稍后在列表中启用。',
  validationDisplayNameRequired: '请填写账号名称。',
  validationAppIdRequired: '请填写 AppID。',
  validationAppSecretRequired: '请填写 AppSecret。',
  validationOriginalIdFormat: '原始 ID 格式应类似 gh_xxxxxxxxxxxx。',
  createdSuccess: 'OAuth 账号已创建。',
  updatedSuccess: 'OAuth 账号已更新。',
  deletedSuccess: 'OAuth 账号已删除。',
  enabledSuccess: 'OAuth 账号已启用。',
  disabledSuccess: 'OAuth 账号已停用。',
  deleteTitle: '删除 OAuth 账号',
  deleteDescription: '确定删除「{name}」吗？只会移除账号配置，登录集成与 OAuth 客户端会保留。',
  deleteConfirm: '删除',
  deleting: '删除中…',
  saving: '保存中…',
  save: '保存',
  cancel: '取消',
  lastVerifiedNever: '尚未验证',
  originalIdLabel: '原始 ID',
};
