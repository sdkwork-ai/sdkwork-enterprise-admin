export interface ApplicationsMessages {
  readonly locale: string;
  readonly title: string;
  readonly previewTab: string;
  readonly listTab: string;
  readonly featuredTab: string;
  readonly categoriesTab: string;
  readonly policiesTab: string;
  readonly statsTab: string;
  readonly refresh: string;
  readonly retry: string;
  readonly close: string;
  readonly cancel: string;
  readonly save: string;
  readonly saving: string;
  readonly search: string;
  readonly searchPlaceholder: string;
  readonly loading: string;
  readonly loadFailed: string;
  readonly operationFailed: string;
  readonly empty: string;
  readonly emptyHint: string;
  readonly noResults: string;
  readonly resetFilters: string;
  readonly loadedCount: string;
  readonly totalCount: string;
  readonly metricTotalApplications: string;
  readonly metricPublished: string;
  readonly metricInReview: string;
  readonly metricFeatured: string;
  readonly summaryHint: string;
  readonly summaryLoading: string;
  readonly summaryFailed: string;
  readonly previousPage: string;
  readonly nextPage: string;
  readonly pageSizeLabel: string;
  readonly notProvided: string;
  readonly actions: string;
  readonly open: string;
  readonly authRequired: string;
  readonly permissionDenied: string;
  readonly notFound: string;
  readonly validationFailed: string;
  readonly conflict: string;
  readonly networkFailed: string;
  readonly timeout: string;
  readonly serverFailed: string;
  readonly statusDraft: string;
  readonly statusActive: string;
  readonly statusSuspended: string;
  readonly statusDelisted: string;
  readonly statusDeleted: string;
  readonly reviewNotSubmitted: string;
  readonly reviewPending: string;
  readonly reviewInReview: string;
  readonly reviewApproved: string;
  readonly reviewRejected: string;
  readonly visibilityVisible: string;
  readonly visibilityHidden: string;
  readonly visibilityFeatured: string;
  readonly typeApp: string;
  readonly typeGame: string;
  readonly typePlugin: string;
  readonly typeExtension: string;
  readonly pricingFree: string;
  readonly pricingPaid: string;
  readonly pricingFreemium: string;
  readonly pricingSubscription: string;
  readonly allStatuses: string;
  readonly allReviewStatuses: string;
  readonly statusFilter: string;
  readonly reviewStatusFilter: string;
  readonly manageIntro: string;
  readonly application: string;
  readonly category: string;
  readonly allCategories: string;
  readonly unknownCategory: string;
  readonly typePricing: string;
  readonly listingStatus: string;
  readonly reviewStatus: string;
  readonly visibility: string;
  readonly downloads: string;
  readonly updatedAt: string;
  readonly visibilityAction: string;
  readonly setVisibleRoles: string;
  readonly visibleRoles: string;
  readonly statusAction: string;
  readonly previewHint: string;
  readonly previewFeaturedTitle: string;
  readonly previewCollectionsTitle: string;
  readonly previewEmpty: string;
  readonly previewLoadedCount: string;
  readonly featuredHint: string;
  readonly addFeaturedSlot: string;
  readonly editFeaturedSlot: string;
  readonly featuredSlotTitle: string;
  readonly featuredEmpty: string;
  readonly slotCode: string;
  readonly slotCodeHint: string;
  readonly slotListing: string;
  readonly slotStatus: string;
  readonly slotStartsAt: string;
  readonly slotEndsAt: string;
  readonly featuredWindow: string;
  readonly requiredSlotCode: string;
  readonly requiredListing: string;
  readonly invalidWindow: string;
  readonly createdFeaturedSuccess: string;
  readonly updatedFeaturedSuccess: string;
  readonly collectionsTitle: string;
  readonly addCollection: string;
  readonly editCollection: string;
  readonly collectionItemsAction: string;
  readonly collectionCode: string;
  readonly collectionType: string;
  readonly audienceScope: string;
  readonly collectionStatus: string;
  readonly collectionItemsTitle: string;
  readonly collectionItemsHint: string;
  readonly collectionEmpty: string;
  readonly itemCount: string;
  readonly requiredCollectionCode: string;
  readonly requiredCollectionType: string;
  readonly noListingSelected: string;
  readonly createdCollectionSuccess: string;
  readonly updatedCollectionSuccess: string;
  readonly updatedItemsSuccess: string;
  readonly collectionItemSelectedCount: string;
  readonly typeEditorial: string;
  readonly typeAlgorithmic: string;
  readonly typeThematic: string;
  readonly audiencePublic: string;
  readonly audienceInternal: string;
  readonly audienceBeta: string;
  readonly collectionDraft: string;
  readonly collectionPublished: string;
  readonly collectionArchived: string;
  readonly listingOptionsLoading: string;
  readonly listingOptionsFailed: string;
  readonly listingOptionsEmpty: string;
  readonly categoriesHint: string;
  readonly addCategory: string;
  readonly editCategory: string;
  readonly categoryEmpty: string;
  readonly categoryCode: string;
  readonly categoryCodeHint: string;
  readonly categoryNameZh: string;
  readonly categoryNameEn: string;
  readonly categoryDescZh: string;
  readonly categoryDescEn: string;
  readonly parentCategory: string;
  readonly rootCategory: string;
  readonly categoryLevel: string;
  readonly sortOrder: string;
  readonly categoryStatusField: string;
  readonly categoryStatusActive: string;
  readonly categoryStatusInactive: string;
  readonly categoryStatusDeleted: string;
  readonly requiredCategoryName: string;
  readonly createdCategorySuccess: string;
  readonly updatedCategorySuccess: string;
  readonly deletedCategorySuccess: string;
  readonly enableCategory: string;
  readonly disableCategory: string;
  readonly deleteCategory: string;
  readonly deleteCategoryTitle: string;
  readonly deleteCategoryHint: string;
  readonly categoriesSearch: string;
  readonly categoriesNoResults: string;
  readonly categoriesLoadFailed: string;
  readonly statusActiveShort: string;
  readonly statusPaused: string;
  readonly statusExpired: string;
  readonly detailTitle: string;
  readonly detailLoading: string;
  readonly detailFailed: string;
  readonly slugLabel: string;
  readonly appKey: string;
  readonly listingNo: string;
  readonly listingId: string;
  readonly appId: string;
  readonly publisherId: string;
  readonly defaultLocale: string;
  readonly ageRating: string;
  readonly currentRelease: string;
  readonly officialWebsite: string;
  readonly supportUrl: string;
  readonly privacyPolicyUrl: string;
  readonly platforms: string;
  readonly accessUrl: string;
  readonly remixable: string;
  readonly remixableYes: string;
  readonly remixableNo: string;
  readonly featuredScore: string;
  readonly rating: string;
  readonly ratingCountValue: string;
  readonly iconMedia: string;
  readonly submittedAt: string;
  readonly publishedAt: string;
  readonly delistedAt: string;
  readonly createdAt: string;
  readonly categoriesTitle: string;
  readonly releasesTitle: string;
  readonly releasesLoading: string;
  readonly releasesEmpty: string;
  readonly releasesHint: string;
  readonly versionName: string;
  readonly versionCode: string;
  readonly releaseStatus: string;
  readonly artifactsTitle: string;
  readonly artifactsEmpty: string;
  readonly artifactPlatform: string;
  readonly artifactFormat: string;
  readonly artifactSize: string;
  readonly artifactChecksum: string;
  readonly artifactStatus: string;
  readonly download: string;
  readonly downloading: string;
  readonly downloadReady: string;
  readonly downloadExpiresAt: string;
  readonly downloadFailed: string;
  readonly visibilityTitle: string;
  readonly visibilityHint: string;
  readonly visibilityField: string;
  readonly reasonLabel: string;
  readonly reasonPlaceholder: string;
  readonly updatedVisibilitySuccess: string;
  readonly statusTitle: string;
  readonly statusHint: string;
  readonly statusField: string;
  readonly lifecycleActive: string;
  readonly lifecycleSuspended: string;
  readonly lifecycleDelisted: string;
  readonly reasonDetailLabel: string;
  readonly reasonDetailPlaceholder: string;
  readonly reasonRequired: string;
  readonly updatedStatusSuccess: string;
  readonly statsHint: string;
  readonly dashboardTitle: string;
  readonly listingCount: string;
  readonly publisherCount: string;
  readonly pendingReviewCount: string;
  readonly metricsTitle: string;
  readonly metricsSelectApplication: string;
  readonly metricsEmpty: string;
  readonly metricsLoadFailed: string;
  readonly metricsTotals: string;
  readonly impressions: string;
  readonly detailViews: string;
  readonly installs: string;
  readonly uninstalls: string;
  readonly updates: string;
  readonly conversionRate: string;
  readonly snapshotDate: string;
  readonly dateFrom: string;
  readonly dateTo: string;
  readonly statsEmpty: string;
  readonly visibleToAllRoles: string;
  readonly roleVisibilityAll: string;
  readonly roleVisibilityAllHint: string;
  readonly roleVisibilityRestricted: string;
  readonly roleVisibilityRestrictedHint: string;
  readonly roleVisibilitySelectRequired: string;
  readonly roleVisibilityPolicyEnabled: string;
  readonly roleVisibilityPolicyDisabled: string;
  readonly roleVisibilityRolesLoading: string;
  readonly roleVisibilityRolesLoadFailed: string;
  readonly roleVisibilityRolesUnavailable: string;
  readonly roleVisibilityRestrictedCount: string;
  readonly updatedRolesSuccess: string;
  readonly visibilityPolicy: string;
  readonly visibilityPolicyTitle: string;
  readonly visibilityPolicyHint: string;
  readonly roleRestrictionEnabled: string;
  readonly visibilitySavedSuccess: string;
  readonly visibilityLoading: string;
  readonly visibilityFailed: string;
  readonly policyVersion: string;
  readonly policyUpdatedBy: string;
  readonly publicMarketImportButton: string;
  readonly publicMarketSelectAll: string;
  readonly publicMarketSelectRow: string;
  readonly publicMarketSelectedCount: string;
  readonly publicMarketImportSelected: string;
  readonly publicMarketImport: string;
  readonly publicMarketImporting: string;
  readonly publicMarketSource: string;
  readonly publicMarketSourceTenant: string;
  readonly publicImportRequiresOrganization: string;
  readonly publicMarketConflict: string;
  readonly publicMarketName: string;
  readonly publicMarketCode: string;
  readonly publicMarketInfo: string;
  readonly publicMarketPageOf: string;
  readonly publicMarketTotal: string;
  readonly publicMarketItemCount: string;
  readonly publicListingTitle: string;
  readonly publicListingHint: string;
  readonly publicListingEmpty: string;
  readonly publicListingEmptyHint: string;
  readonly publicListingLoadFailed: string;
  readonly publicListingImported: string;
  readonly publicListingImportedCount: string;
  readonly publicListingAlreadyInOrganization: string;
  readonly publicCategoryTitle: string;
  readonly publicCategoryHint: string;
  readonly publicCategoryEmpty: string;
  readonly publicCategoryEmptyHint: string;
  readonly publicCategoryLoadFailed: string;
  readonly publicCategoryImported: string;
  readonly publicCategoryImportedCount: string;
  readonly publicCategoryAlreadyInOrganization: string;
  readonly publicFeaturedTitle: string;
  readonly publicFeaturedHint: string;
  readonly publicFeaturedEmpty: string;
  readonly publicFeaturedEmptyHint: string;
  readonly publicFeaturedLoadFailed: string;
  readonly publicFeaturedImported: string;
  readonly publicFeaturedImportedCount: string;
  readonly publicFeaturedAlreadyInOrganization: string;
  readonly publicCollectionTitle: string;
  readonly publicCollectionHint: string;
  readonly publicCollectionEmpty: string;
  readonly publicCollectionEmptyHint: string;
  readonly publicCollectionLoadFailed: string;
  readonly publicCollectionImported: string;
  readonly publicCollectionImportedCount: string;
  readonly publicCollectionAlreadyInOrganization: string;
}

export const applicationsZhCn: ApplicationsMessages = {
  locale: 'zh-CN',
  title: '应用管理',
  previewTab: '客户端预览',
  listTab: '应用列表',
  featuredTab: '精选应用管理',
  categoriesTab: '分类管理',
  policiesTab: '下发策略',
  statsTab: '使用统计',
  refresh: '刷新',
  retry: '重试',
  close: '关闭',
  cancel: '取消',
  save: '保存',
  saving: '正在保存',
  search: '搜索',
  searchPlaceholder: '搜索应用名称标识、发布编号或应用键',
  loading: '正在加载应用',
  loadFailed: '应用列表加载失败',
  operationFailed: '操作失败，请稍后重试。',
  empty: '暂无已发布应用',
  emptyHint: 'Appstore 发布应用后，这里会显示已上架的应用库存。',
  noResults: '没有匹配的应用',
  resetFilters: '清除筛选',
  loadedCount: '本页 {count} 个应用',
  totalCount: '共 {count} 个应用',
  metricTotalApplications: '应用总数',
  metricPublished: '已发布',
  metricInReview: '审核中',
  metricFeatured: '商店推荐',
  summaryHint: '全部筛选结果',
  summaryLoading: '正在加载汇总…',
  summaryFailed: '汇总加载失败',
  previousPage: '上一页',
  nextPage: '下一页',
  pageSizeLabel: '每页',
  notProvided: '未提供',
  actions: '操作',
  open: '查看详情',
  authRequired: '当前会话缺少有效访问令牌，请重新登录后重试。',
  permissionDenied: '当前账号没有管理已发布应用的权限。',
  notFound: '应用不存在或已被移除。',
  validationFailed: '请求参数无效，请检查后重试。',
  conflict: '应用状态已被其他操作更新，请刷新后重试。',
  networkFailed: '无法连接 Appstore 服务，请检查网络后重试。',
  timeout: 'Appstore 服务响应超时，请稍后重试。',
  serverFailed: 'Appstore 服务暂时不可用，请稍后重试。',
  statusDraft: '草稿',
  statusActive: '已发布',
  statusSuspended: '已暂停',
  statusDelisted: '已下架',
  statusDeleted: '已删除',
  reviewNotSubmitted: '未提交审核',
  reviewPending: '待提交',
  reviewInReview: '审核中',
  reviewApproved: '审核通过',
  reviewRejected: '审核驳回',
  visibilityVisible: '商店可见',
  visibilityHidden: '商店隐藏',
  visibilityFeatured: '商店精选',
  typeApp: '应用',
  typeGame: '游戏',
  typePlugin: '插件',
  typeExtension: '扩展',
  pricingFree: '免费',
  pricingPaid: '付费',
  pricingFreemium: '免费增值',
  pricingSubscription: '订阅',
  allStatuses: '全部发布状态',
  allReviewStatuses: '全部审核状态',
  statusFilter: '发布状态',
  reviewStatusFilter: '审核状态',
  manageIntro: '已发布应用来自 Appstore 上架清单；商店可见范围与生命周期状态由运营侧维护，变更会同步到客户端展示。',
  application: '应用',
  category: '分类',
  allCategories: '全部分类',
  unknownCategory: '未分类',
  typePricing: '类型 / 定价',
  listingStatus: '发布状态',
  reviewStatus: '审核状态',
  visibility: '可见范围',
  downloads: '下载量',
  updatedAt: '更新时间',
  visibilityAction: '可见范围',
  setVisibleRoles: '设置可见角色',
  visibleRoles: '可见角色',
  statusAction: '状态管理',
  previewHint: '按当前已发布库存渲染客户端：精选位与编辑合集展示在顶部，分类即成员端筛选标签。',
  previewFeaturedTitle: '精选应用',
  previewCollectionsTitle: '编辑合集',
  previewEmpty: '该分类暂无已发布应用。',
  previewLoadedCount: '当前预览已加载 {count} 个已发布应用',
  featuredHint: '配置客户端顶部展示的精选位与编辑合集。精选位按时间窗单应用投放；合集按排序组织多个应用。',
  addFeaturedSlot: '新建精选位',
  editFeaturedSlot: '编辑精选位',
  featuredSlotTitle: '精选位',
  featuredEmpty: '暂无精选位',
  slotCode: '精选位编码',
  slotCodeHint: '客户端投放位编码，创建后不可修改。',
  slotListing: '投放应用',
  slotStatus: '精选位状态',
  slotStartsAt: '开始时间',
  slotEndsAt: '结束时间',
  featuredWindow: '投放时间窗',
  requiredSlotCode: '请填写精选位编码。',
  requiredListing: '请选择要投放的应用。',
  invalidWindow: '结束时间必须晚于开始时间。',
  createdFeaturedSuccess: '精选位已保存。',
  updatedFeaturedSuccess: '精选位已更新。',
  collectionsTitle: '编辑合集',
  addCollection: '新建合集',
  editCollection: '编辑合集',
  collectionItemsAction: '编辑成员',
  collectionCode: '合集编码',
  collectionType: '合集类型',
  audienceScope: '受众范围',
  collectionStatus: '合集状态',
  collectionItemsTitle: '合集成员',
  collectionItemsHint: '勾选要放入合集的应用，保存后按勾选顺序写入排序。',
  collectionEmpty: '暂无编辑合集',
  itemCount: '{count} 个应用',
  requiredCollectionCode: '请填写合集编码。',
  requiredCollectionType: '请选择合集类型。',
  noListingSelected: '请至少选择一个应用加入合集。',
  createdCollectionSuccess: '合集已创建。',
  updatedCollectionSuccess: '合集已更新。',
  updatedItemsSuccess: '合集成员已更新。',
  collectionItemSelectedCount: '已选 {count} 个应用',
  typeEditorial: '编辑精选',
  typeAlgorithmic: '算法推荐',
  typeThematic: '专题',
  audiencePublic: '公开',
  audienceInternal: '内部',
  audienceBeta: '测试',
  collectionDraft: '草稿',
  collectionPublished: '已发布',
  collectionArchived: '已归档',
  listingOptionsLoading: '正在加载应用选项…',
  listingOptionsFailed: '应用选项加载失败，当前无法选择应用。',
  listingOptionsEmpty: '暂无可选应用。',
  categoriesHint: '分类由 Appstore 目录按当前登录范围维护：组织登录显示本组织配置的分类，租户登录显示租户级分类。在此可新建分类、修改名称与层级、设置启停状态。',
  addCategory: '新建分类',
  editCategory: '编辑分类',
  categoryEmpty: '暂无分类',
  categoryCode: '分类编码',
  categoryCodeHint: '留空由后端根据名称生成唯一编码。',
  categoryNameZh: '中文名称',
  categoryNameEn: '英文名称',
  categoryDescZh: '中文描述',
  categoryDescEn: '英文描述',
  parentCategory: '父级分类',
  rootCategory: '无父级（顶级分类）',
  categoryLevel: '层级',
  sortOrder: '排序权重',
  categoryStatusField: '分类状态',
  categoryStatusActive: '启用',
  categoryStatusInactive: '停用',
  categoryStatusDeleted: '删除（软删除）',
  requiredCategoryName: '请至少填写一个语言的名称。',
  createdCategorySuccess: '分类已创建。',
  updatedCategorySuccess: '分类已更新。',
  deletedCategorySuccess: '分类已删除。',
  enableCategory: '开启分类',
  disableCategory: '关闭分类',
  deleteCategory: '删除分类',
  deleteCategoryTitle: '删除分类',
  deleteCategoryHint: '删除后该分类以软删除状态保留在目录中，不再对客户端可见；可随时重新开启恢复。',
  categoriesSearch: '搜索分类',
  categoriesNoResults: '没有符合筛选条件的分类',
  categoriesLoadFailed: '分类加载失败。',
  statusActiveShort: '启用中',
  statusPaused: '已暂停',
  statusExpired: '已过期',
  detailTitle: '应用详情',
  detailLoading: '正在加载应用详情',
  detailFailed: '应用详情加载失败。',
  slugLabel: '应用标识',
  appKey: '应用键',
  listingNo: '上架编号',
  listingId: '上架 ID',
  appId: '应用 ID',
  publisherId: '发布者 ID',
  defaultLocale: '默认语言',
  ageRating: '年龄分级',
  currentRelease: '当前版本',
  officialWebsite: '官网',
  supportUrl: '支持页',
  privacyPolicyUrl: '隐私政策',
  platforms: '平台',
  accessUrl: '直达地址',
  remixable: '可二创',
  remixableYes: '支持',
  remixableNo: '不支持',
  featuredScore: '精选分',
  rating: '评分',
  ratingCountValue: '{count} 人评分',
  iconMedia: '图标媒体引用',
  submittedAt: '提交时间',
  publishedAt: '发布时间',
  delistedAt: '下架时间',
  createdAt: '创建时间',
  categoriesTitle: '所属分类',
  releasesTitle: '发布版本',
  releasesLoading: '正在加载发布版本',
  releasesEmpty: '该应用暂无发布版本。持久化发布后，这里会显示版本与安装包。',
  releasesHint: '版本与安装包来自 Appstore 发布库存；下载始终通过服务端签发的短期授权链接获取。',
  versionName: '版本号',
  versionCode: '版本代码',
  releaseStatus: '版本状态',
  artifactsTitle: '安装包',
  artifactsEmpty: '该版本暂无安装包。',
  artifactPlatform: '平台',
  artifactFormat: '格式',
  artifactSize: '大小',
  artifactChecksum: 'SHA-256',
  artifactStatus: '校验状态',
  download: '下载',
  downloading: '正在获取下载授权…',
  downloadReady: '下载链接已签发',
  downloadExpiresAt: '链接有效期至 {expiresAt}',
  downloadFailed: '下载授权签发失败，请重试。',
  visibilityTitle: '设置商店可见范围',
  visibilityHint: '可见范围决定应用是否在客户端商店展示；精选位投放不改变此处设置。',
  visibilityField: '可见范围',
  reasonLabel: '变更原因（可选）',
  reasonPlaceholder: '填写本次可见范围变更的原因',
  updatedVisibilitySuccess: '可见范围已更新。',
  statusTitle: '管理应用状态',
  statusHint: '暂停或下架会将应用从客户端商店隐藏；恢复发布将清除下架标记。所有变更记入运营操作台账。',
  statusField: '目标状态',
  lifecycleActive: '恢复发布',
  lifecycleSuspended: '暂停应用',
  lifecycleDelisted: '下架应用',
  reasonDetailLabel: '变更原因',
  reasonDetailPlaceholder: '暂停或下架必须填写原因',
  reasonRequired: '暂停或下架应用时必须填写变更原因。',
  updatedStatusSuccess: '应用状态已更新。',
  statsHint: '运营概览来自 Appstore 运营统计；单应用指标为每日快照（曝光、详情查看、安装、卸载、更新与转化率），合计为快照求和。',
  dashboardTitle: '运营概览',
  listingCount: '上架应用',
  publisherCount: '发布者',
  pendingReviewCount: '待审核',
  metricsTitle: '单应用指标',
  metricsSelectApplication: '选择应用',
  metricsEmpty: '该应用暂无指标快照。',
  metricsLoadFailed: '应用指标加载失败。',
  metricsTotals: '合计（快照求和）',
  impressions: '曝光',
  detailViews: '详情查看',
  installs: '安装',
  uninstalls: '卸载',
  updates: '更新',
  conversionRate: '转化率',
  snapshotDate: '日期',
  dateFrom: '开始日期',
  dateTo: '结束日期',
  statsEmpty: '暂无运营统计数据。',
  visibleToAllRoles: '全部角色',
  roleVisibilityAll: '所有角色可看',
  roleVisibilityAllHint: '所有成员均可看到该应用，包括未分配任何角色的成员。',
  roleVisibilityRestricted: '指定角色可看',
  roleVisibilityRestrictedHint: '仅持有已选角色的成员可看到该应用。',
  roleVisibilitySelectRequired: '指定角色模式至少选择一个角色。',
  roleVisibilityPolicyEnabled: '目录角色限制已启用：受限应用仅已选角色成员可见。',
  roleVisibilityPolicyDisabled: '目录角色限制尚未启用：设置会保存但暂不生效，请先在下发策略中启用。',
  roleVisibilityRolesLoading: '正在加载角色…',
  roleVisibilityRolesLoadFailed: '角色列表加载失败，仅可管理该应用已设置的角色。',
  roleVisibilityRolesUnavailable: '当前组合未提供角色目录。',
  roleVisibilityRestrictedCount: '指定角色 · {count}',
  updatedRolesSuccess: '可见角色已保存。',
  visibilityPolicy: '可见性策略',
  visibilityPolicyTitle: '应用可见性策略',
  visibilityPolicyHint: '开启后，仅持有对应角色的成员能看到设置了角色限制的应用；保存的可见角色授予仅在策略开启时生效。',
  roleRestrictionEnabled: '启用角色限制',
  visibilitySavedSuccess: '可见性策略已保存。',
  visibilityLoading: '正在加载可见性策略',
  visibilityFailed: '可见性策略加载失败。',
  policyVersion: '策略版本',
  policyUpdatedBy: '更新人',
  publicMarketImportButton: '从公共市场导入',
  publicMarketSelectAll: '全选当前页',
  publicMarketSelectRow: '选择 {name}',
  publicMarketSelectedCount: '已选 {count} 项',
  publicMarketImportSelected: '导入所选',
  publicMarketImport: '导入',
  publicMarketImporting: '导入中',
  publicMarketSource: '来源',
  publicMarketSourceTenant: '公共市场',
  publicImportRequiresOrganization: '当前登录为租户级视图，无法导入到组织。可浏览公共市场，但导入需要组织账号登录。',
  publicMarketConflict: '该条目已存在于当前组织，无法重复导入。',
  publicMarketName: '名称',
  publicMarketCode: '编码',
  publicMarketInfo: '详情',
  publicMarketPageOf: '第 {page} / {totalPages} 页',
  publicMarketTotal: '共 {total} 条',
  publicMarketItemCount: '{count} 个应用',
  publicListingTitle: '从公共市场导入应用',
  publicListingHint: '公共市场是当前租户的全局已上架应用（TENANT 视图数据）；导入会将副本及其版本、安装包、媒体与分类归属克隆到当前组织，公共原件保持不变。',
  publicListingEmpty: '公共市场暂无应用',
  publicListingEmptyHint: '租户管理员上架公共应用后，可导入的应用会显示在这里。',
  publicListingLoadFailed: '公共市场应用加载失败',
  publicListingImported: '应用「{name}」已从公共市场导入。',
  publicListingImportedCount: '已从公共市场导入 {count} 个应用。',
  publicListingAlreadyInOrganization: '该应用已存在于当前组织，无法重复导入。',
  publicCategoryTitle: '从公共市场导入分类',
  publicCategoryHint: '公共市场是当前租户的全局分类（TENANT 视图数据）；导入会将分类（含公共祖先链）克隆到当前组织，公共原件保持不变。',
  publicCategoryEmpty: '公共市场暂无分类',
  publicCategoryEmptyHint: '租户管理员创建公共分类后，可导入的分类会显示在这里。',
  publicCategoryLoadFailed: '公共市场分类加载失败',
  publicCategoryImported: '分类「{name}」已从公共市场导入。',
  publicCategoryImportedCount: '已从公共市场导入 {count} 个分类。',
  publicCategoryAlreadyInOrganization: '该分类编码已存在于当前组织，无法重复导入。',
  publicFeaturedTitle: '从公共市场导入精选位',
  publicFeaturedHint: '公共市场是当前租户的全局精选位（TENANT 视图数据）；导入会将精选位克隆到当前组织，并解析或克隆其投放应用。',
  publicFeaturedEmpty: '公共市场暂无精选位',
  publicFeaturedEmptyHint: '租户管理员配置公共精选位后，可导入的精选位会显示在这里。',
  publicFeaturedLoadFailed: '公共市场精选位加载失败',
  publicFeaturedImported: '精选位「{name}」已从公共市场导入。',
  publicFeaturedImportedCount: '已从公共市场导入 {count} 个精选位。',
  publicFeaturedAlreadyInOrganization: '该精选位编码已存在于当前组织，无法重复导入。',
  publicCollectionTitle: '从公共市场导入编辑合集',
  publicCollectionHint: '公共市场是当前租户的全局编辑合集（TENANT 视图数据）；导入会将合集克隆到当前组织，并解析或克隆其成员应用。',
  publicCollectionEmpty: '公共市场暂无编辑合集',
  publicCollectionEmptyHint: '租户管理员配置公共编辑合集后，可导入的合集会显示在这里。',
  publicCollectionLoadFailed: '公共市场编辑合集加载失败',
  publicCollectionImported: '编辑合集「{name}」已从公共市场导入。',
  publicCollectionImportedCount: '已从公共市场导入 {count} 个编辑合集。',
  publicCollectionAlreadyInOrganization: '该合集编码已存在于当前组织，无法重复导入。',
};
