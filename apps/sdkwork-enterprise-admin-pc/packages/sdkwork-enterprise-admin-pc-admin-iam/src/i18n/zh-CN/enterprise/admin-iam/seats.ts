export interface SeatsMessages {
  readonly eyebrow: string;
  readonly title: string;
  readonly description: string;
  readonly assign: string;
  readonly release: string;
  readonly releaseTitle: string;
  readonly releaseHint: string;
  readonly releasing: string;
  readonly cancel: string;
  readonly close: string;
  readonly save: string;
  readonly saving: string;
  readonly order: string;
  readonly chooseOrder: string;
  readonly noOrders: string;
  readonly noOrdersHint: string;
  readonly noActiveOrder: string;
  readonly activeSeatOrderHint: string;
  readonly capacity: string;
  readonly assigned: string;
  readonly remaining: string;
  readonly duration: string;
  readonly months: string;
  readonly enterprise: string;
  readonly search: string;
  readonly member: string;
  readonly department: string;
  readonly status: string;
  readonly assignedAt: string;
  readonly operator: string;
  readonly actions: string;
  readonly active: string;
  readonly released: string;
  readonly loading: string;
  readonly loadFailed: string;
  readonly retry: string;
  readonly noSeats: string;
  readonly noSeatsHint: string;
  readonly noResults: string;
  readonly resetFilters: string;
  readonly total: string;
  readonly assignedSuccess: string;
  readonly releasedSuccess: string;
  readonly operationFailed: string;
  readonly authRequired: string;
  readonly permissionDenied: string;
  readonly conflict: string;
  readonly notFound: string;
  readonly validationFailed: string;
  readonly requiredMember: string;
  readonly selectMember: string;
  readonly searchMembers: string;
  readonly noMembers: string;
  readonly organizationOptional: string;
  readonly full: string;
  readonly perPage: string;
  readonly previousPage: string;
  readonly nextPage: string;
  readonly jumpToPage: string;
  readonly goToPage: string;
  readonly membersLoadFailed: string;
  readonly enterpriseWide: string;
  readonly expired: string;
  readonly pendingAuthorization: string;
  readonly pendingTermination: string;
  readonly terminated: string;
  readonly cancelled: string;
  readonly seatName: string;
  readonly unnamedSeat: string;
  readonly changeCapacity: string;
  readonly capacityTitle: string;
  readonly capacityHint: string;
  readonly capacityValidation: string;
  readonly saveSuccess: string;
  readonly membersTab: string;
  readonly policiesTab: string;
  readonly blacklist: string;
  readonly blacklistTitle: string;
  readonly blacklistHint: string;
  readonly blacklistReason: string;
  readonly blacklistReasonPlaceholder: string;
  readonly addBlacklist: string;
  readonly removeBlacklist: string;
  readonly blacklistAdded: string;
  readonly blacklistRemoved: string;
  readonly blacklisted: string;
  readonly blacklistConflict: string;
  readonly export: string;
  readonly exporting: string;
  readonly exported: string;
  readonly exportFailed: string;
  readonly selectAll: string;
  readonly selectedCount: string;
  readonly batchRelease: string;
  readonly batchReleaseTitle: string;
  readonly batchReleaseHint: string;
  readonly batchReleasePolicyHint: string;
  readonly batchReleaseSuccess: string;
  readonly batchReleaseSelection: string;
  readonly policyTitle: string;
  readonly policyDescription: string;
  readonly addPolicy: string;
  readonly editPolicy: string;
  readonly policyDepartment: string;
  readonly policyType: string;
  readonly policyAuto: string;
  readonly policyLogin: string;
  readonly policyAutoHint: string;
  readonly policyLoginHint: string;
  readonly policyEmpty: string;
  readonly policyEmptyHint: string;
  readonly policyCreated: string;
  readonly policyUpdated: string;
  readonly policyDeleted: string;
  readonly deletePolicyTitle: string;
  readonly deletePolicyHint: string;
  readonly releaseMembers: string;
  readonly keepMembers: string;
  readonly releaseMembersHint: string;
  readonly keepMembersHint: string;
  readonly createdAt: string;
  readonly createdBy: string;
  readonly oneId: string;
  readonly allocationMethod: string;
  readonly manualAllocation: string;
  readonly autoAllocation: string;
  readonly loginAllocation: string;
  readonly remainingSeats: string;
  readonly clear: string;
  readonly allMembers: string;
  readonly selectDepartment: string;
  readonly chooseDepartment: string;
  readonly assignTitle: string;
  readonly assignHint: string;
  readonly assignCapacity: string;
  readonly noAvailableMembers: string;
  readonly unavailable: string;
  readonly retryLater: string;
  readonly closeDialog: string;
  readonly policyConflict: string;
  readonly deletePolicy: string;
  readonly validUntil: string;
}

export const seatsZhCn: SeatsMessages = {
  eyebrow: '订阅与许可', title: '席位管理', description: '在部门管理范围内，管理席位分配与释放，实时掌握已分配及剩余数量。',
  assign: '分配席位', release: '释放', releaseTitle: '释放席位', releaseHint: '释放后该成员将失去此订单的应用访问权限，历史记录会保留。', releasing: '正在释放', cancel: '取消', close: '关闭', save: '保存', saving: '正在保存',
  order: '企业授权订单', chooseOrder: '请选择按席位授权的有效订单', noOrders: '暂无企业授权订单', noOrdersHint: '席位由发布方创建的企业授权订单提供，请联系应用发布方开通。', noActiveOrder: '暂无可分配席位的有效订单', activeSeatOrderHint: '仅有效且按席位授权的订单可以分配席位。',
  capacity: '席位上限', assigned: '已分配', remaining: '剩余可用', duration: '授权期限', months: '个月', enterprise: '授权企业',
  search: '搜索名称/ID/手机号/邮箱', member: '姓名', department: '所属部门', status: '席位状态', assignedAt: '分配时间', operator: '操作人', actions: '操作', active: '使用中', released: '已释放', loading: '正在加载', loadFailed: '席位数据加载失败', retry: '重试', noSeats: '尚未分配席位', noSeatsHint: '点击“分配席位”为当前订单添加成员。', noResults: '没有匹配的席位', resetFilters: '清除搜索', total: '共 {total} 条',
  assignedSuccess: '席位分配成功。', releasedSuccess: '席位已释放。', operationFailed: '操作失败', authRequired: '会话缺少企业租户上下文，请重新登录后重试。', permissionDenied: '当前账号没有企业席位管理权限。', conflict: '席位已满或成员已持有有效席位，请刷新后重试。', notFound: '订单或席位不存在，请刷新后重试。', validationFailed: '请检查成员信息后重试。', requiredMember: '请选择要分配席位的成员。', selectMember: '选择成员', searchMembers: '搜索成员', noMembers: '没有匹配的成员', organizationOptional: '部门标识（可选）', full: '席位已满',
  perPage: '/ 页', previousPage: '上一页', nextPage: '下一页', jumpToPage: '跳转到指定页', goToPage: '跳转', membersLoadFailed: '组织成员加载失败，请重新搜索后重试。',
  enterpriseWide: '企业全员', expired: '授权已到期', pendingAuthorization: '待授权', pendingTermination: '待确认终止', terminated: '已终止', cancelled: '已取消',
  seatName: '席位名称', unnamedSeat: '默认席位', changeCapacity: '变配席位', capacityTitle: '调整席位容量', capacityHint: '缩容不会影响已有分配，但席位数不能低于已分配数。', capacityValidation: '席位数不能低于已分配数 {assigned}。', saveSuccess: '保存成功。',
  membersTab: '已分配成员名单', policiesTab: '部门策略', blacklist: '成员黑名单', blacklistTitle: '成员黑名单', blacklistHint: '将成员加入席位黑名单后，系统将自动回收其所有席位，且后续无法通过指定成员、API或部门策略为其分配席位。', blacklistReason: '加入原因', blacklistReasonPlaceholder: '请输入原因（选填）', addBlacklist: '添加黑名单', removeBlacklist: '移出黑名单', blacklistAdded: '成员已加入黑名单。', blacklistRemoved: '成员已移出黑名单。', blacklisted: '黑名单', blacklistConflict: '该成员已在黑名单中。',
  export: '导出名单', exporting: '正在导出', exported: '席位名单已导出。', exportFailed: '导出失败，请稍后重试。', selectAll: '选择本页全部席位', selectedCount: '已选 {count} 人', batchRelease: '批量释放', batchReleaseTitle: '批量释放席位', batchReleaseHint: '将释放所选成员的席位，并立即归还容量。此操作不会删除成员或组织关系。', batchReleasePolicyHint: '部门自动分配的席位不能单独释放，请先删除部门策略或将成员加入黑名单。', batchReleaseSuccess: '所选席位已释放。', batchReleaseSelection: '请至少选择一个席位。',
  policyTitle: '部门策略', policyDescription: '按部门自动或登录分配席位，成员始终只占用一个席位。', addPolicy: '添加策略', editPolicy: '编辑策略', policyDepartment: '部门名称', policyType: '策略', policyAuto: '自动分配', policyLogin: '登录分配', policyAutoHint: '系统将按所选部门内成员顺序，自动分配席位。', policyLoginHint: '部门成员将在登录应用时，自动获得席位。', policyEmpty: '暂无部门策略', policyEmptyHint: '为部门配置自动分配或登录分配。', policyCreated: '部门策略已创建。', policyUpdated: '部门策略已更新。', policyDeleted: '部门策略已删除。', deletePolicyTitle: '删除部门策略', deletePolicyHint: '请选择如何处理该策略已分配的成员。', releaseMembers: '同时释放已分配成员', keepMembers: '保留已分配成员', releaseMembersHint: '部门成员通过本部门策略分配的所有席位将被释放。', keepMembersHint: '部门成员的分配方式将更改为指定成员分配。', createdAt: '创建时间', createdBy: '创建人',
  oneId: 'OneID ID', allocationMethod: '分配方式', manualAllocation: '指定成员分配', autoAllocation: '部门策略（自动分配）', loginAllocation: '部门策略（登录分配）', remainingSeats: '剩余 {count} 席', clear: '清空', allMembers: '企业成员', selectDepartment: '选择部门', chooseDepartment: '请选择部门', assignTitle: '分配指定成员', assignHint: '选择需要获得此订单应用访问权限的成员。', assignCapacity: '当前剩余 {count} 个席位，已选 {selected} 人', noAvailableMembers: '没有可分配的成员', unavailable: '当前功能暂不可用', retryLater: '请稍后重试', closeDialog: '关闭弹窗', policyConflict: '该部门与“{department}”存在冲突：父部门已有策略时子部门不能配置；子部门已有策略时父部门只能配置不同类型。', deletePolicy: '删除策略', validUntil: '授权到期时间',
};
