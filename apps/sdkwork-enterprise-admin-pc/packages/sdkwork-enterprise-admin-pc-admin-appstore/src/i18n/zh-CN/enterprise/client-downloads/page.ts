export interface ClientDownloadsMessages {
  readonly eyebrow: string;
  readonly title: string;
  readonly description: string;
  readonly downloadNoticeTitle: string;
  readonly downloadNoticeBody: string;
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
  eyebrow: '客户端分发',
  title: '客户端发行与下载',
  description: '查看 sdkwork-appstore 发布的客户端发行版本、安装包清单与渠道分发状态，并为终端用户下载经过签名的安装包。',
  downloadNoticeTitle: '下载地址由 Appstore 服务端签发',
  downloadNoticeBody: '点击“下载”后，控制台会调用 appstore.downloadGrants.create 申请一次性下载授权，由 Appstore 服务端返回短时有效的签名地址。控制台不拼接下载地址、不生成校验和。',
  clientReleasesTitle: '客户端发行版本',
  clientReleasesDescription: '后端管理接口 appstore.releases.list 返回租户内全部发行状态（含草稿与已下线版本），可按关键字、状态、平台、上架记录与渠道筛选。',
  marketDistributionTitle: '市场分发记录',
  marketDistributionDescription: 'appstore.marketReleases.list 与 appstore.marketChannels.list 返回外部市场渠道的发行投影与渠道目录。',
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
  clientListLoadFailed: '客户端发行版本加载失败，请重试。',
  clientListEmpty: '暂无客户端发行版本',
  clientListEmptyHint: '发布端提交发行版本后，记录会在此展示。',
  clientListNoResults: '没有匹配的客户端发行版本',
  clientListNoResultsHint: '请调整关键字、发行状态、平台、上架记录或渠道筛选。',
  releaseDetailsTitle: '发行版本详情',
  detailReleaseNo: '发行编号',
  detailVersionName: '版本名称',
  detailVersionCode: '版本号',
  detailReleaseStatus: '发行状态',
  detailBuildNumber: '构建号',
  detailMinimumOsVersion: '最低系统版本',
  detailPublishedAt: '发布时间',
  detailRetiredAt: '下线时间',
  artifactEmpty: '该发行版本暂无安装包',
  artifactEmptyHint: '发布端附加安装包后，安装包清单会在此展示。',
  artifactLoadFailed: '安装包清单加载失败，请重试。',
  loadMoreArtifacts: '加载更多安装包',
  artifactName: '安装包编号',
  artifactPlatform: '平台',
  artifactArchitecture: '架构',
  artifactFormat: '包格式',
  artifactSize: '文件大小',
  artifactChecksum: 'SHA-256 校验和',
  artifactStatus: '校验状态',
  artifactCreatedAt: '创建时间',
  download: '下载',
  downloading: '正在申请下载…',
  downloadReady: '下载地址已签发',
  downloadExpiresAt: '下载地址有效期至 {expiresAt}',
  downloadFailed: '下载授权申请失败，请重试。',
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
  loadFailed: '发行记录加载失败，请重试。',
  loading: '正在加载发行记录…',
  retry: '重试',
  emptyList: '暂无客户端发行记录',
  emptyListHint: '发布端将发行版本提交到市场渠道后，记录会在此展示。',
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
  authRequired: '当前会话缺少有效访问令牌，请重新登录后重试。',
  permissionDenied: '当前账号没有 Appstore 发行记录查看权限。',
  notFound: '请求的发行记录不存在或已被移除。',
  validationFailed: '请求参数无效，请检查筛选条件后重试。',
  conflict: '数据状态已变化，请刷新后重试。',
  networkFailed: '无法连接 Appstore 服务，请检查网络后重试。',
  timeout: 'Appstore 服务响应超时，请稍后重试。',
  serverFailed: 'Appstore 服务暂时不可用，请稍后重试。',
};
