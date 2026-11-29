export interface ClientDownloadsMessages {
  readonly eyebrow: string;
  readonly title: string;
  readonly description: string;
  readonly capabilityNoticeTitle: string;
  readonly capabilityNoticeBody: string;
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
  readonly artifactsUnavailable: string;
  readonly artifactsUnavailableHint: string;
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
  description: '查看 sdkwork-appstore 发布的客户端发行记录、渠道分发状态与发布时间。发行包下载由发布端 App API 提供。',
  capabilityNoticeTitle: '发行包下载暂不可用',
  capabilityNoticeBody: '后端管理 API 目前仅提供市场发行投影查询（appstore.marketReleases.list）与渠道查询，未提供发行包清单、校验和或下载地址解析接口（appstore.releases.retrieve、appstore.releases.artifacts.create 仅存在于 App API）。因此本页不展示下载按钮，也不会推测下载地址或校验和。',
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
  noResults: '没有匹配的发行记录',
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
  detailsTitle: '发行详情',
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
  artifactsTitle: '发行包与下载',
  artifactsUnavailable: '后端管理 API 未提供发行包信息',
  artifactsUnavailableHint: '缺少发行包清单与下载地址解析操作，因此无法展示文件名、大小、校验和或下载入口。请通过 Appstore 发布端 App API 处理发行包下载。',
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
