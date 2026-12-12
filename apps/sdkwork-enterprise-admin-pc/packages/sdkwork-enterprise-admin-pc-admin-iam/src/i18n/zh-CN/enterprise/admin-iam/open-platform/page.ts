export interface OpenPlatformMessages {
  readonly eyebrow: string;
  readonly title: string;
  readonly description: string;
  readonly tabsClients: string;
  readonly tabsKeys: string;
  readonly tabsInstallations: string;
  readonly createClient: string;
  readonly createClientTitle: string;
  readonly createClientHint: string;
  readonly integrationId: string;
  readonly integrationIdHint: string;
  readonly providerCode: string;
  readonly providerCodeHint: string;
  readonly clientCode: string;
  readonly clientCodeHint: string;
  readonly displayName: string;
  readonly providerClientId: string;
  readonly providerClientIdHint: string;
  readonly providerTenantId: string;
  readonly providerTenantIdHint: string;
  readonly clientStatus: string;
  readonly clientCreatedAt: string;
  readonly secretConfigStatus: string;
  readonly create: string;
  readonly creating: string;
  readonly cancel: string;
  readonly close: string;
  readonly clientCreated: string;
  readonly deleteClient: string;
  readonly deleteClientTitle: string;
  readonly deleteClientHint: string;
  readonly confirmDelete: string;
  readonly deleting: string;
  readonly clientDeleted: string;
  readonly noClients: string;
  readonly noClientsHint: string;
  readonly loading: string;
  readonly loadFailed: string;
  readonly retry: string;
  readonly total: string;
  readonly previousPage: string;
  readonly nextPage: string;
  readonly perPage: string;
  readonly jumpToPage: string;
  readonly goToPage: string;
  readonly clientsTableLabel: string;
  readonly createKey: string;
  readonly createKeyTitle: string;
  readonly createKeyHint: string;
  readonly keyName: string;
  readonly keyAppId: string;
  readonly keyAppIdHint: string;
  readonly permissionScope: string;
  readonly permissionScopeHint: string;
  readonly scopePlaceholder: string;
  readonly scopesRequired: string;
  readonly keyPrefix: string;
  readonly keyStatus: string;
  readonly keyExpiresAt: string;
  readonly keyCreatedAt: string;
  readonly keyActions: string;
  readonly revokeKey: string;
  readonly revokeKeyTitle: string;
  readonly revokeKeyHint: string;
  readonly confirmRevoke: string;
  readonly revoking: string;
  readonly keyRevoked: string;
  readonly rotateKey: string;
  readonly rotateKeyTitle: string;
  readonly rotateKeyHint: string;
  readonly confirmRotate: string;
  readonly rotating: string;
  readonly keyRotated: string;
  readonly apiKeyCreated: string;
  readonly apiKeyRotated: string;
  readonly secretNoticeTitle: string;
  readonly secretNoticeHint: string;
  readonly secretLabel: string;
  readonly noKeys: string;
  readonly noKeysHint: string;
  readonly keysTableLabel: string;
  readonly installationsTableLabel: string;
  readonly installationId: string;
  readonly installationAppId: string;
  readonly installationName: string;
  readonly applicationType: string;
  readonly environment: string;
  readonly installationStatus: string;
  readonly primaryDomain: string;
  readonly updatedAt: string;
  readonly noInstallations: string;
  readonly noInstallationsHint: string;
  readonly requiredField: string;
  readonly operationFailed: string;
  readonly authRequired: string;
  readonly permissionDenied: string;
  readonly conflict: string;
  readonly notFound: string;
  readonly validationFailed: string;
  readonly networkFailed: string;
  readonly timeout: string;
  readonly serverFailed: string;
}

export const openPlatformZhCn: OpenPlatformMessages = {
  eyebrow: '开放平台',
  title: '自建应用与凭据',
  description: '管理企业自建应用的 OAuth 客户端、API 密钥与已安装实例，控制开放接口的访问凭据与权限范围。',
  tabsClients: 'OAuth 客户端',
  tabsKeys: 'API 密钥',
  tabsInstallations: '已安装实例',
  createClient: '新建客户端',
  createClientTitle: '新建 OAuth 客户端',
  createClientHint: '客户端绑定到 IAM 中已登记的集成与供应商应用，凭据由 IAM 统一托管。',
  integrationId: '集成标识',
  integrationIdHint: 'IAM OAuth 集成记录标识。',
  providerCode: '供应商编码',
  providerCodeHint: '例如企业微信、钉钉等供应商编码。',
  clientCode: '客户端编码',
  clientCodeHint: '企业内唯一的客户端编码。',
  displayName: '客户端名称',
  providerClientId: '供应商应用 ID',
  providerClientIdHint: '供应商侧的应用标识（AppID / Client ID）。',
  providerTenantId: '供应商租户标识',
  providerTenantIdHint: '供应商侧租户或组织标识（选填）。',
  clientStatus: '状态',
  clientCreatedAt: '创建时间',
  secretConfigStatus: '密钥状态',
  create: '创建',
  creating: '正在创建',
  cancel: '取消',
  close: '关闭',
  clientCreated: 'OAuth 客户端已创建。',
  deleteClient: '删除客户端',
  deleteClientTitle: '删除该 OAuth 客户端？',
  deleteClientHint: '删除后该客户端无法继续发起授权；已签发的令牌将随供应商会话失效。',
  confirmDelete: '确认删除',
  deleting: '正在删除',
  clientDeleted: 'OAuth 客户端已删除。',
  noClients: '暂无 OAuth 客户端',
  noClientsHint: '为自建应用创建客户端后，即可在开放接口中发起授权。',
  loading: '正在加载…',
  loadFailed: '数据加载失败，请重试。',
  retry: '重试',
  total: '共 {total} 条',
  previousPage: '上一页',
  nextPage: '下一页',
  perPage: '/ 页',
  jumpToPage: '跳转到指定页',
  goToPage: '跳转',
  clientsTableLabel: 'OAuth 客户端列表',
  createKey: '创建密钥',
  createKeyTitle: '创建 API 密钥',
  createKeyHint: '密钥只在创建时展示一次，请立即安全保存。',
  keyName: '密钥名称',
  keyAppId: '应用 ID',
  keyAppIdHint: '密钥绑定的已启用租户应用标识。',
  permissionScope: '权限范围',
  permissionScopeHint: '权限范围不能超出当前账号的授权范围，多个范围以逗号分隔。',
  scopePlaceholder: '例如 iam.users.read, iam.roles.read',
  scopesRequired: '请至少填写一个权限范围。',
  keyPrefix: '密钥前缀',
  keyStatus: '状态',
  keyExpiresAt: '到期时间',
  keyCreatedAt: '创建时间',
  keyActions: '操作',
  revokeKey: '吊销密钥',
  revokeKeyTitle: '吊销该 API 密钥？',
  revokeKeyHint: '吊销后使用该密钥的调用会立即失败，且无法恢复。',
  confirmRevoke: '确认吊销',
  revoking: '正在吊销',
  keyRevoked: 'API 密钥已吊销。',
  rotateKey: '轮换密钥',
  rotateKeyTitle: '轮换该 API 密钥？',
  rotateKeyHint: '轮换会立即生成新密钥并废止旧密钥，请更新所有调用方。',
  confirmRotate: '确认轮换',
  rotating: '正在轮换',
  keyRotated: 'API 密钥已轮换。',
  apiKeyCreated: 'API 密钥已创建。',
  apiKeyRotated: 'API 密钥已轮换，请更新调用方配置。',
  secretNoticeTitle: '请立即保存密钥',
  secretNoticeHint: '该密钥仅展示一次，关闭后将无法再次查看。',
  secretLabel: '密钥',
  noKeys: '暂无 API 密钥',
  noKeysHint: '创建密钥后即可通过开放接口访问企业 IAM 资源。',
  keysTableLabel: 'API 密钥列表',
  installationsTableLabel: '已安装实例列表',
  installationId: '实例标识',
  installationAppId: '应用标识',
  installationName: '实例名称',
  applicationType: '应用类型',
  environment: '环境',
  installationStatus: '状态',
  primaryDomain: '主域名',
  updatedAt: '更新时间',
  noInstallations: '暂无已安装实例',
  noInstallationsHint: '应用在租户完成安装后会在此展示。',
  requiredField: '请填写所有必填字段。',
  operationFailed: '操作失败，请稍后重试。',
  authRequired: '当前会话缺少企业租户上下文，请重新登录后重试。',
  permissionDenied: '当前账号没有开放平台管理权限。',
  conflict: '数据状态已变化，请刷新后重试。',
  notFound: '记录不存在或已被移除。',
  validationFailed: '提交内容无效，请检查后重试。',
  networkFailed: '无法连接 IAM 服务，请检查网络后重试。',
  timeout: 'IAM 服务响应超时，请稍后重试。',
  serverFailed: 'IAM 服务暂时不可用，请稍后重试。',
};
