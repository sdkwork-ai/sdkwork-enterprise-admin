export const commerceZhCn = {
  eyebrow: '商业化', title: '商业订单与支付', description: '只读核对商品订单、支付尝试与退款记录；企业授权订单仍在订单管理中查看。',
  orders: '商品订单', attempts: '支付尝试', refunds: '退款记录', search: '搜索订单号或交易号', allStatuses: '全部状态', previous: '上一页', next: '下一页', retry: '重试', loading: '正在加载', empty: '暂无记录', error: '加载失败', invalid: '返回数据格式异常', validation: '查询条件无效', total: '共 {total} 条', page: '第 {page} / {totalPages} 页',
  orderNo: '订单号', subject: '商品', scene: '来源', amount: '金额', paid: '实付', status: '状态', createdAt: '创建时间', paymentMethod: '支付方式', detail: '订单详情', items: '商品明细', transaction: '支付交易', outTradeNo: '商户交易号', transactionId: '支付平台交易号', close: '关闭', events: '订单事件', noEvents: '暂无订单事件', event: '事件', actor: '操作者', message: '说明',
  attemptNo: '尝试次数', provider: '支付渠道', providerAccount: '渠道编号', paymentIntent: '支付意图', paidAt: '支付时间', refundNo: '退款单号', refundAmount: '退款金额', currency: '币种', reason: '退款原因', requestedBy: '发起方', updatedAt: '更新时间', unavailableId: '未提供标识', minorUnits: '最小货币单位',
  refundStatus: '退款状态', refunding: '退款中', refunded: '已退款', refund_failed: '退款失败', reconciliation_required: '需要对账',
  refundReconciliationNotice: '支付渠道已退款成功，但订单权益返还或结算尚未完成。此状态不能视为订单退款成功，请核对差异后再处理。',
} as const;
