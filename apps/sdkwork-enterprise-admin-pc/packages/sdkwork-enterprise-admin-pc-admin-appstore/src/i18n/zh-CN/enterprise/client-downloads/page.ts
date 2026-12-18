export interface ClientDownloadsMessages {
  readonly eyebrow: string;
  readonly title: string;
  readonly description: string;
  readonly heroPointPublished: string;
  readonly heroPointVerified: string;
  readonly heroPointShortLived: string;
  readonly downloadNoticeTitle: string;
  readonly downloadNoticeBody: string;
  readonly latestTitle: string;
  readonly latestDescription: string;
  readonly latestVersionMeta: string;
  readonly recommendedForDevice: string;
  readonly downloadForPlatform: string;
  readonly startDownload: string;
  readonly getNewLink: string;
  readonly fileDetailsTitle: string;
  readonly exactSize: string;
  readonly notAvailableForDownload: string;
  readonly artifactUnavailableHint: string;
  readonly publishedLoading: string;
  readonly publishedLoadFailed: string;
  readonly publishedEmpty: string;
  readonly publishedEmptyHint: string;
  readonly artifactsLoading: string;
  readonly otherVersionsTitle: string;
  readonly otherVersionsDescription: string;
  readonly noOtherVersions: string;
  readonly loadMoreVersions: string;
  readonly viewInstallers: string;
  readonly versionPublishedOn: string;
  readonly technicalDetailsTitle: string;
  readonly adminToolsTitle: string;
  readonly adminToolsDescription: string;
  readonly showAdminTools: string;
  readonly hideAdminTools: string;
  readonly sizeBytes: string;
  readonly sizeKilobytes: string;
  readonly sizeMegabytes: string;
  readonly sizeGigabytes: string;
  readonly sizeTerabytes: string;
  readonly platformWindows: string;
  readonly platformMacos: string;
  readonly platformLinux: string;
  readonly platformAndroid: string;
  readonly platformIos: string;
  readonly archX64: string;
  readonly archArm64: string;
  readonly archX86: string;
  readonly archUniversal: string;
  readonly clientReleasesTitle: string;
  readonly clientReleasesDescription: string;
  readonly marketDistributionTitle: string;
  readonly marketDistributionDescription: string;
  readonly clientSearchLabel: string;
  readonly clientSearchPlaceholder: string;
  readonly clientStatusFilter: string;
  readonly platformFilter: string;
  readonly platformPlaceholder: string;
  readonly listingIdFilter: string;
  readonly listingIdPlaceholder: string;
  readonly clientChannelIdFilter: string;
  readonly clientChannelIdPlaceholder: string;
  readonly versionName: string;
  readonly versionCode: string;
  readonly releaseNo: string;
  readonly releaseStatus: string;
  readonly createdAt: string;
  readonly publishedAt: string;
  readonly clientTotal: string;
  readonly clientLoadedCount: string;
  readonly clientListLoadFailed: string;
  readonly clientListEmpty: string;
  readonly clientListEmptyHint: string;
  readonly clientListNoResults: string;
  readonly clientListNoResultsHint: string;
  readonly releaseDetailsTitle: string;
  readonly detailReleaseNo: string;
  readonly detailVersionName: string;
  readonly detailVersionCode: string;
  readonly detailReleaseStatus: string;
  readonly detailBuildNumber: string;
  readonly detailMinimumOsVersion: string;
  readonly detailPublishedAt: string;
  readonly detailRetiredAt: string;
  readonly artifactEmpty: string;
  readonly artifactEmptyHint: string;
  readonly artifactLoadFailed: string;
  readonly loadMoreArtifacts: string;
  readonly artifactName: string;
  readonly artifactPlatform: string;
  readonly artifactArchitecture: string;
  readonly artifactFormat: string;
  readonly artifactSize: string;
  readonly artifactChecksum: string;
  readonly artifactStatus: string;
  readonly artifactCreatedAt: string;
  readonly download: string;
  readonly downloading: string;
  readonly downloadReady: string;
  readonly downloadExpiresAt: string;
  readonly downloadFailed: string;
  readonly statusPending: string;
  readonly statusVerified: string;
  readonly releaseIdFilter: string;
  readonly releaseIdPlaceholder: string;
  readonly channelIdFilter: string;
  readonly channelIdPlaceholder: string;
  readonly marketStatusFilter: string;
  readonly allStatuses: string;
  readonly pageSizeLabel: string;
  readonly resetFilters: string;
  readonly total: string;
  readonly loadedCount: string;
  readonly channelDirectoryFailed: string;
  readonly loadFailed: string;
  readonly loading: string;
  readonly retry: string;
  readonly emptyList: string;
  readonly emptyListHint: string;
  readonly noResults: string;
  readonly noResultsHint: string;
  readonly marketReleaseNo: string;
  readonly releaseId: string;
  readonly listingId: string;
  readonly appId: string;
  readonly channel: string;
  readonly marketStatus: string;
  readonly rolloutPercent: string;
  readonly countries: string;
  readonly releasedAt: string;
  readonly updatedAt: string;
  readonly actions: string;
  readonly viewDetails: string;
  readonly notAvailable: string;
  readonly statusDraft: string;
  readonly statusSubmitted: string;
  readonly statusInReview: string;
  readonly statusApproved: string;
  readonly statusRejected: string;
  readonly statusPublished: string;
  readonly statusRetired: string;
  readonly pageLabel: string;
  readonly previousPage: string;
  readonly nextPage: string;
  readonly detailsTitle: string;
  readonly close: string;
  readonly detailMarketReleaseId: string;
  readonly detailReleaseId: string;
  readonly detailListingId: string;
  readonly detailAppId: string;
  readonly detailChannelId: string;
  readonly detailMarketStatus: string;
  readonly detailRolloutPercent: string;
  readonly detailCountries: string;
  readonly detailStoreUrl: string;
  readonly detailExternalReleaseId: string;
  readonly detailSubmittedAt: string;
  readonly detailApprovedAt: string;
  readonly detailReleasedAt: string;
  readonly detailRejectedAt: string;
  readonly detailLastSyncedAt: string;
  readonly detailCreatedAt: string;
  readonly detailUpdatedAt: string;
  readonly artifactsTitle: string;
  readonly operationFailed: string;
  readonly authRequired: string;
  readonly permissionDenied: string;
  readonly notFound: string;
  readonly validationFailed: string;
  readonly conflict: string;
  readonly networkFailed: string;
  readonly timeout: string;
  readonly serverFailed: string;
}

export const clientDownloadsZhCn: ClientDownloadsMessages = {
  eyebrow: '客户端获取',
  title: '下载客户端',
  description: '选择适合你设备的安装包，下载并完成安装。',
  heroPointPublished: '仅展示已正式发布的版本',
  heroPointVerified: '安装包通过校验后才可下载',
  heroPointShortLived: '下载链接短时有效，可随时重新获取',
  downloadNoticeTitle: '下载前请知悉',
  downloadNoticeBody: '每次下载都会生成一个新的专属下载链接，链接仅在短时间内有效。过期后重新点击“下载”即可。请勿将下载链接分享给他人。',
  latestTitle: '最新版本',
  latestDescription: '选择适合你设备的安装包，点击即可下载。',
  latestVersionMeta: '版本 {version} · 发布于 {date}',
  recommendedForDevice: '推荐你的设备',
  downloadForPlatform: '下载 {platform} 版',
  startDownload: '开始下载',
  getNewLink: '重新获取链接',
  fileDetailsTitle: '文件信息',
  exactSize: '精确大小：{bytes} 字节',
  notAvailableForDownload: '暂不可下载',
  artifactUnavailableHint: '该安装包当前不可下载。',
  publishedLoading: '正在加载可下载的客户端…',
  publishedLoadFailed: '暂时无法加载客户端下载信息，请重试。',
  publishedEmpty: '暂无可下载的客户端',
  publishedEmptyHint: '管理员发布客户端版本后，安装包会显示在这里。',
  artifactsLoading: '正在加载安装包…',
  otherVersionsTitle: '其他版本',
  otherVersionsDescription: '需要旧版本或其他安装包？选择对应版本查看。',
  noOtherVersions: '目前只有这一个已发布版本。',
  loadMoreVersions: '加载更多版本',
  viewInstallers: '查看安装包',
  versionPublishedOn: '发布于 {date}',
  technicalDetailsTitle: '技术信息',
  adminToolsTitle: '管理与排障',
  adminToolsDescription: '供管理员查看全部发行状态（含草稿与已下线）以及应用商店分发记录。',
  showAdminTools: '展开管理视图',
  hideAdminTools: '收起管理视图',
  sizeBytes: '{value} B',
  sizeKilobytes: '{value} KB',
  sizeMegabytes: '{value} MB',
  sizeGigabytes: '{value} GB',
  sizeTerabytes: '{value} TB',
  platformWindows: 'Windows',
  platformMacos: 'macOS',
  platformLinux: 'Linux',
  platformAndroid: 'Android',
  platformIos: 'iOS',
  archX64: 'x64',
  archArm64: 'ARM64',
  archX86: '32 位 (x86)',
  archUniversal: '通用',
  clientReleasesTitle: '全部发行记录',
  clientReleasesDescription: '查看包括草稿、审核中和已下线在内的所有发行记录，可按状态、平台等条件筛选。',
  marketDistributionTitle: '应用商店分发记录',
  marketDistributionDescription: '查看发布到应用商店渠道的版本、灰度比例与上架状态。',
  clientSearchLabel: '关键字',
  clientSearchPlaceholder: '搜索版本名称、版本号或发行编号',
  clientStatusFilter: '发行状态',
  platformFilter: '平台',
  platformPlaceholder: '按安装包平台筛选',
  listingIdFilter: '上架记录',
  listingIdPlaceholder: '按上架记录标识筛选',
  clientChannelIdFilter: '发行渠道',
  clientChannelIdPlaceholder: '按发行渠道标识筛选',
  versionName: '版本名称',
  versionCode: '版本号',
  releaseNo: '发行编号',
  releaseStatus: '发行状态',
  createdAt: '创建时间',
  publishedAt: '发布时间',
  clientTotal: '共 {total} 个发行版本',
  clientLoadedCount: '当前页显示 {count} 个发行版本',
  clientListLoadFailed: '发行记录加载失败，请重试。',
  clientListEmpty: '暂无发行记录',
  clientListEmptyHint: '发布端提交发行版本后，记录会在此展示。',
  clientListNoResults: '没有匹配的发行记录',
  clientListNoResultsHint: '请调整关键字、发行状态、平台、上架记录或渠道筛选。',
  releaseDetailsTitle: '版本详情',
  detailReleaseNo: '发行编号',
  detailVersionName: '版本名称',
  detailVersionCode: '版本号',
  detailReleaseStatus: '状态',
  detailBuildNumber: '构建号',
  detailMinimumOsVersion: '最低系统版本',
  detailPublishedAt: '发布时间',
  detailRetiredAt: '下线时间',
  artifactEmpty: '该版本暂未提供安装包',
  artifactEmptyHint: '安装包上传并通过校验后会显示在这里。',
  artifactLoadFailed: '安装包加载失败，请重试。',
  loadMoreArtifacts: '显示更多安装包',
  artifactName: '安装包编号',
  artifactPlatform: '平台',
  artifactArchitecture: '架构',
  artifactFormat: '包格式',
  artifactSize: '文件大小',
  artifactChecksum: 'SHA-256 校验和',
  artifactStatus: '校验状态',
  artifactCreatedAt: '创建时间',
  download: '下载',
  downloading: '正在准备下载…',
  downloadReady: '下载已准备好',
  downloadExpiresAt: '链接有效期至 {expiresAt}',
  downloadFailed: '无法生成下载链接，请稍后重试。',
  statusPending: '待校验',
  statusVerified: '已校验',
  releaseIdFilter: '发行标识',
  releaseIdPlaceholder: '按发行标识筛选',
  channelIdFilter: '渠道标识',
  channelIdPlaceholder: '按渠道标识筛选',
  marketStatusFilter: '分发状态',
  allStatuses: '全部状态',
  pageSizeLabel: '每页条数',
  resetFilters: '清除筛选',
  total: '共 {total} 条分发记录',
  loadedCount: '当前页显示 {count} 条记录',
  channelDirectoryFailed: '渠道名称暂时无法加载，渠道列显示渠道标识。',
  loadFailed: '分发记录加载失败，请重试。',
  loading: '正在加载发行记录…',
  retry: '重试',
  emptyList: '暂无分发记录',
  emptyListHint: '发布端将版本分发到商店渠道后，记录会在此展示。',
  noResults: '没有匹配的分发记录',
  noResultsHint: '请调整发行标识、渠道标识或分发状态筛选。',
  marketReleaseNo: '发行编号',
  releaseId: '发行标识',
  listingId: '上架记录',
  appId: '应用标识',
  channel: '分发渠道',
  marketStatus: '分发状态',
  rolloutPercent: '灰度比例',
  countries: '分发国家/地区',
  releasedAt: '发布时间',
  updatedAt: '更新时间',
  actions: '操作',
  viewDetails: '详情',
  notAvailable: '—',
  statusDraft: '草稿',
  statusSubmitted: '已提交',
  statusInReview: '审核中',
  statusApproved: '已通过',
  statusRejected: '已驳回',
  statusPublished: '已发布',
  statusRetired: '已下线',
  pageLabel: '第 {page} 页',
  previousPage: '上一页',
  nextPage: '下一页',
  detailsTitle: '分发详情',
  close: '关闭',
  detailMarketReleaseId: '发行记录标识',
  detailReleaseId: '发行标识',
  detailListingId: '上架记录',
  detailAppId: '应用标识',
  detailChannelId: '渠道标识',
  detailMarketStatus: '分发状态',
  detailRolloutPercent: '灰度比例',
  detailCountries: '分发国家/地区',
  detailStoreUrl: '市场地址',
  detailExternalReleaseId: '外部发行标识',
  detailSubmittedAt: '提交时间',
  detailApprovedAt: '审核通过时间',
  detailReleasedAt: '发布时间',
  detailRejectedAt: '驳回时间',
  detailLastSyncedAt: '最近同步时间',
  detailCreatedAt: '创建时间',
  detailUpdatedAt: '更新时间',
  artifactsTitle: '安装包与下载',
  operationFailed: '操作失败，请稍后重试。',
  authRequired: '登录状态已失效，请重新登录后再试。',
  permissionDenied: '当前账号没有查看客户端下载的权限。',
  notFound: '该版本或安装包不存在，可能已被移除。',
  validationFailed: '操作未完成，请刷新页面后重试。',
  conflict: '内容刚刚发生了变化，请刷新页面后重试。',
  networkFailed: '网络连接不稳定，请检查网络后重试。',
  timeout: '请求超时，请稍后重试。',
  serverFailed: '服务暂时不可用，请稍后重试。',
};
