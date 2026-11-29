export const seatConsumptionZhCn = {
  title: '席位消耗', description: '按席位及企业授权订单精确汇总全部请求与资源使用，包含重试请求，不按当前分页推算。',
  close: '关闭消耗面板', loading: '正在加载席位消耗', retry: '重试', empty: '该席位暂无请求', emptyHint: '产生请求后，这里会展示实际资源消耗和费用。',
  error: '席位消耗加载失败', validation: '席位标识无效', invalidResponse: '席位消耗数据格式异常',
  requests: '请求次数', totalTokens: '总 Token', inputTokens: '输入 Token', cacheReadTokens: '缓存读取 Token', outputTokens: '输出 Token', points: '消耗积分', costs: '费用（按币种）',
  firstRequest: '首次请求', lastRequest: '最近请求', resolvedRequests: '已归属请求', unresolvedRequests: '未归属请求', unresolvedWarning: '未归属请求无法完整追踪到席位，请检查历史数据与归属配置。', order: '企业授权订单',
} as const;
