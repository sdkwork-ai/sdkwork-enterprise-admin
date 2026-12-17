export interface PaymentConfigMessages {
  readonly locale: string;
  readonly title: string;
  readonly subtitle: string;
  readonly search: string;
  readonly searchPlaceholder: string;
  readonly providerFilter: string;
  readonly allProviders: string;
  readonly environmentFilter: string;
  readonly allEnvironments: string;
  readonly statusFilter: string;
  readonly allStatuses: string;
  readonly refresh: string;
  readonly createAccount: string;
  readonly loading: string;
  readonly loadFailed: string;
  readonly retry: string;
  readonly empty: string;
  readonly emptyHint: string;
  readonly noResults: string;
  readonly resetFilters: string;
  readonly colAccount: string;
  readonly colProvider: string;
  readonly colEnvironment: string;
  readonly colMode: string;
  readonly colMerchant: string;
  readonly colStatus: string;
  readonly colLastTest: string;
  readonly colUpdatedAt: string;
  readonly colActions: string;
  readonly actionEdit: string;
  readonly actionTest: string;
  readonly actionCredentials: string;
  readonly actionDelete: string;
  readonly testing: string;
  readonly providerStripe: string;
  readonly providerAlipay: string;
  readonly providerWechatPay: string;
  readonly providerSandbox: string;
  readonly envDevelopment: string;
  readonly envSandbox: string;
  readonly envProduction: string;
  readonly modeDirect: string;
  readonly modePartner: string;
  readonly statusActive: string;
  readonly statusInactive: string;
  readonly statusSuspended: string;
  readonly statusDeprecated: string;
  readonly testSuccess: string;
  readonly testFailure: string;
  readonly testUnknown: string;
  readonly testNever: string;
  readonly lastTestAt: string;
  readonly lastTestResult: string;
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
  readonly close: string;
  readonly createdSuccess: string;
  readonly updatedSuccess: string;
  readonly deletedSuccess: string;
  readonly testedSuccess: string;
  readonly testedFailure: string;
  readonly credentialsRotatedSuccess: string;
  readonly createTitle: string;
  readonly editTitle: string;
  readonly cancel: string;
  readonly save: string;
  readonly saving: string;
  readonly fieldProvider: string;
  readonly fieldEnvironment: string;
  readonly fieldAccountName: string;
  readonly fieldMerchantId: string;
  readonly fieldAccountMode: string;
  readonly fieldPartnerAccountId: string;
  readonly fieldCountryCode: string;
  readonly fieldCurrency: string;
  readonly fieldPrimarySecret: string;
  readonly fieldWebhookSecret: string;
  readonly fieldCertificate: string;
  readonly fieldStatus: string;
  readonly fieldMetadata: string;
  readonly fieldAccountNo: string;
  readonly fieldAccountNoGenerated: string;
  readonly hintAccountName: string;
  readonly hintMerchantId: string;
  readonly hintAccountMode: string;
  readonly hintPartnerAccountId: string;
  readonly hintCountryCode: string;
  readonly hintCurrency: string;
  readonly hintPrimarySecretCreate: string;
  readonly hintPrimarySecretEdit: string;
  readonly hintWebhookSecret: string;
  readonly hintCertificate: string;
  readonly hintMetadata: string;
  readonly hintProviderImmutable: string;
  readonly validationMerchantIdRequired: string;
  readonly validationCountryRequired: string;
  readonly validationCountryFormat: string;
  readonly validationCurrencyRequired: string;
  readonly validationCurrencyFormat: string;
  readonly validationPrimarySecretRequired: string;
  readonly validationPartnerRequired: string;
  readonly validationMetadataInvalid: string;
  readonly validationAccountNameTooLong: string;
  readonly deleteTitle: string;
  readonly deleteDescription: string;
  readonly deleteConfirm: string;
  readonly deleting: string;
  readonly credentialsTitle: string;
  readonly credentialsDescription: string;
  readonly credentialsLoading: string;
  readonly credentialsLoadFailed: string;
  readonly credentialPrimary: string;
  readonly credentialWebhook: string;
  readonly credentialCertificate: string;
  readonly credentialNotSet: string;
  readonly rotateTitle: string;
  readonly fieldNewPrimarySecret: string;
  readonly fieldNewWebhookSecret: string;
  readonly fieldNewCertificate: string;
  readonly fieldInvalidatePrevious: string;
  readonly hintRotateSecrets: string;
  readonly rotateSubmit: string;
  readonly rotating: string;
  readonly validationRotatePrimaryRequired: string;
  readonly testResultTitle: string;
  readonly testDiagnostic: string;
  readonly testNoDiagnostic: string;
  readonly createdSuccessWithNumber: string;
  readonly createSubtitle: string;
  readonly editSubtitle: string;
  readonly stepNavLabel: string;
  readonly stepProvider: string;
  readonly stepDetails: string;
  readonly stepCredentials: string;
  readonly stepProviderHint: string;
  readonly stepDetailsHint: string;
  readonly stepCredentialsHint: string;
  readonly nextStep: string;
  readonly previousStep: string;
  readonly submitCreate: string;
  readonly submitting: string;
  readonly summaryTitle: string;
  readonly summaryHint: string;
  readonly summaryEdit: string;
  readonly securityNoteTitle: string;
  readonly providerWriteOnlyNote: string;
  readonly providerStripeDesc: string;
  readonly providerStripeTag: string;
  readonly providerAlipayDesc: string;
  readonly providerAlipayTag: string;
  readonly providerWechatPayDesc: string;
  readonly providerWechatPayTag: string;
  readonly providerSandboxDesc: string;
  readonly providerSandboxTag: string;
  readonly envDevelopmentDesc: string;
  readonly envSandboxDesc: string;
  readonly envProductionDesc: string;
  readonly modeDirectDesc: string;
  readonly modePartnerDesc: string;
  readonly merchantIdPlaceholder: string;
  readonly merchantIdHintStripe: string;
  readonly merchantIdHintAlipay: string;
  readonly merchantIdHintWechatPay: string;
  readonly merchantIdHintSandbox: string;
  readonly accountNamePlaceholder: string;
  readonly partnerAccountSelectPlaceholder: string;
  readonly partnerAccountEmpty: string;
  readonly credentialsSectionTitle: string;
  readonly credentialsSectionHint: string;
  readonly readFromFile: string;
  readonly fileTooLarge: string;
  readonly fileReadFailed: string;
  readonly primarySecretLabelStripe: string;
  readonly primarySecretLabelAlipay: string;
  readonly primarySecretLabelWechatPay: string;
  readonly primarySecretLabelSandbox: string;
  readonly primarySecretHintStripe: string;
  readonly primarySecretHintAlipay: string;
  readonly primarySecretHintWechatPay: string;
  readonly primarySecretHintSandbox: string;
  readonly primarySecretPlaceholder: string;
  readonly webhookSecretLabelStripe: string;
  readonly webhookSecretLabelWechatPay: string;
  readonly webhookSecretHintStripe: string;
  readonly webhookSecretHintWechatPay: string;
  readonly certificateLabelAlipay: string;
  readonly certificateHintAlipay: string;
  readonly certificateLabelWechatPay: string;
  readonly certificateLabelWechatPayPlatform: string;
  readonly certificateHintWechatPay: string;
  readonly certificateHintWechatPayPlatform: string;
  readonly metadataSectionTitle: string;
  readonly metadataSectionHint: string;
  readonly fieldAppId: string;
  readonly hintAppIdAlipay: string;
  readonly hintAppIdWechatPay: string;
  readonly fieldMerchantSerialNo: string;
  readonly hintMerchantSerialNo: string;
  readonly fieldSignType: string;
  readonly hintSignType: string;
  readonly fieldSignVerifyMode: string;
  readonly hintSignVerifyMode: string;
  readonly signVerifyModeWechatPayPublicKey: string;
  readonly signVerifyModePlatformCertificate: string;
  readonly fieldWechatPayPublicKeyId: string;
  readonly hintWechatPayPublicKeyId: string;
  readonly fieldPlatformCertificateSerialNo: string;
  readonly hintPlatformCertificateSerialNo: string;
  readonly fieldNotifyUrl: string;
  readonly hintNotifyUrl: string;
  readonly fieldReturnUrl: string;
  readonly hintReturnUrl: string;
  readonly advancedTitle: string;
  readonly advancedHint: string;
  readonly fieldCapabilities: string;
  readonly hintCapabilities: string;
  readonly capPay: string;
  readonly capRefund: string;
  readonly capClose: string;
  readonly capQuery: string;
  readonly capReconcile: string;
  readonly capDownload: string;
  readonly fieldExtraMetadata: string;
  readonly hintExtraMetadata: string;
  readonly statusHint: string;
}

export const paymentConfigZhCn: PaymentConfigMessages = {
  locale: 'zh-CN',
  title: '支付配置',
  subtitle: '配置企业自己的支付账号（服务商机构账户）。支付通道与路由会引用这些账号；凭据只写不读，保存后仅返回掩码预览。',
  search: '搜索',
  searchPlaceholder: '搜索账号名称、账号编号或商户号',
  providerFilter: '服务商',
  allProviders: '全部服务商',
  environmentFilter: '环境',
  allEnvironments: '全部环境',
  statusFilter: '状态',
  allStatuses: '全部状态',
  refresh: '刷新',
  createAccount: '新增支付账号',
  loading: '正在加载支付账号…',
  loadFailed: '支付账号加载失败',
  retry: '重试',
  empty: '暂无支付账号',
  emptyHint: '新增一个支付账号后，即可在部署应用中为应用关联收款账号。',
  noResults: '没有符合条件的支付账号',
  resetFilters: '重置筛选',
  colAccount: '账号',
  colProvider: '服务商',
  colEnvironment: '环境',
  colMode: '模式',
  colMerchant: '商户号',
  colStatus: '状态',
  colLastTest: '最近校验',
  colUpdatedAt: '更新时间',
  colActions: '操作',
  actionEdit: '编辑',
  actionTest: '测试',
  actionCredentials: '凭据',
  actionDelete: '删除',
  testing: '测试中…',
  providerStripe: 'Stripe',
  providerAlipay: '支付宝',
  providerWechatPay: '微信支付',
  providerSandbox: '沙箱',
  envDevelopment: '开发',
  envSandbox: '沙箱',
  envProduction: '生产',
  modeDirect: '直连',
  modePartner: '合作伙伴（ISV）',
  statusActive: '已启用',
  statusInactive: '未启用',
  statusSuspended: '已暂停',
  statusDeprecated: '已弃用',
  testSuccess: '通过',
  testFailure: '失败',
  testUnknown: '未知',
  testNever: '尚未校验',
  lastTestAt: '校验时间',
  lastTestResult: '校验结果',
  totalCount: '共 {count} 个账号',
  loadedCount: '当前页 {count} 个账号',
  pageSizeLabel: '每页',
  previousPage: '上一页',
  nextPage: '下一页',
  operationFailed: '操作失败',
  authRequired: '当前登录已失效，请重新登录。',
  permissionDenied: '当前账号没有支付账号管理权限。',
  notFound: '支付账号不存在或已被删除。',
  validationFailed: '请求内容不合法，请检查后重试。',
  conflict: '支付账号已被其他操作修改，请刷新后重试。',
  networkFailed: '无法连接支付服务，请检查网络后重试。',
  timeout: '支付服务响应超时，请稍后重试。',
  serverFailed: '支付服务暂时不可用，请稍后重试。',
  close: '关闭',
  createdSuccess: '支付账号已创建。',
  updatedSuccess: '支付账号已更新。',
  deletedSuccess: '支付账号已删除。',
  testedSuccess: '支付账号连通性测试通过。',
  testedFailure: '支付账号连通性测试未通过。',
  credentialsRotatedSuccess: '支付账号凭据已更新。',
  createTitle: '新增支付账号',
  editTitle: '编辑支付账号',
  cancel: '取消',
  save: '保存',
  saving: '保存中…',
  fieldProvider: '服务商',
  fieldEnvironment: '环境',
  fieldAccountName: '账号名称',
  fieldMerchantId: '商户号',
  fieldAccountMode: '账户模式',
  fieldPartnerAccountId: '父级合作伙伴账号',
  fieldCountryCode: '国家/地区代码',
  fieldCurrency: '结算币种',
  fieldPrimarySecret: '主密钥',
  fieldWebhookSecret: 'Webhook 密钥',
  fieldCertificate: '证书 / 公钥',
  fieldStatus: '状态',
  fieldMetadata: '服务商扩展元数据（JSON）',
  fieldAccountNo: '账号编号',
  fieldAccountNoGenerated: '创建后由服务端生成，不可修改。',
  hintAccountName: '用于管理后台展示；留空时显示账号编号。',
  hintMerchantId: '服务商分配的商户号（如微信商户号、Stripe 账户）。',
  hintAccountMode: '直连为商户自连；合作伙伴（ISV）模式可管理子商户。',
  hintPartnerAccountId: '合作伙伴模式必填：父级合作伙伴账号的编号或 ID。',
  hintCountryCode: '两位大写国家/地区代码，例如 CN、US。',
  hintCurrency: '三位大写结算币种，例如 CNY、USD。',
  hintPrimarySecretCreate: '主密钥只写不读，保存后仅显示掩码后四位预览。',
  hintPrimarySecretEdit: '留空表示保留当前主密钥；填写后将替换。',
  hintWebhookSecret: '可选。Stripe webhook secret 或微信 API v3 密钥。',
  hintCertificate: '可选。支付宝公钥、微信平台证书或微信支付公钥 PEM。',
  hintMetadata: '可选。必须是 JSON 对象，例如 {"appId":"wx..."}。',
  hintProviderImmutable: '服务商创建后不可修改。',
  validationMerchantIdRequired: '请填写商户号。',
  validationCountryRequired: '请填写国家/地区代码。',
  validationCountryFormat: '国家/地区代码必须是两位大写字母。',
  validationCurrencyRequired: '请填写结算币种。',
  validationCurrencyFormat: '结算币种必须是三位大写字母。',
  validationPrimarySecretRequired: '请填写主密钥。',
  validationPartnerRequired: '合作伙伴模式必须填写父级合作伙伴账号。',
  validationMetadataInvalid: '扩展元数据必须是合法的 JSON 对象。',
  validationAccountNameTooLong: '账号名称不能超过 128 个字符。',
  deleteTitle: '删除支付账号',
  deleteDescription: '确定删除支付账号「{name}」吗？仍被支付通道或应用绑定的账号可能无法删除。',
  deleteConfirm: '删除',
  deleting: '删除中…',
  credentialsTitle: '凭据管理',
  credentialsDescription: '已安装凭据仅以掩码预览展示；替换凭据时会写入新版本，旧版本可同时失效。',
  credentialsLoading: '正在读取凭据掩码预览…',
  credentialsLoadFailed: '凭据预览加载失败',
  credentialPrimary: '主密钥',
  credentialWebhook: 'Webhook 密钥',
  credentialCertificate: '证书 / 公钥',
  credentialNotSet: '未设置',
  rotateTitle: '更换凭据',
  fieldNewPrimarySecret: '新的主密钥',
  fieldNewWebhookSecret: '新的 Webhook 密钥',
  fieldNewCertificate: '新的证书 / 公钥',
  fieldInvalidatePrevious: '使旧版本凭据失效',
  hintRotateSecrets: '只需填写要更换的项；主密钥必填。',
  rotateSubmit: '更换凭据',
  rotating: '更换中…',
  validationRotatePrimaryRequired: '请填写新的主密钥。',
  testResultTitle: '连通性测试结果',
  testDiagnostic: '诊断信息',
  testNoDiagnostic: '服务商未返回诊断信息。',
  createdSuccessWithNumber: '支付账号已创建，编号 {accountNo}。',
  createSubtitle: '选择服务商并填写商户信息，几步即可完成企业支付账号配置。',
  editSubtitle: '修改商户信息、凭据或能力；账号编号与服务商不可修改。',
  stepNavLabel: '配置步骤',
  stepProvider: '选择服务商',
  stepDetails: '商户与环境',
  stepCredentials: '凭据与确认',
  stepProviderHint: '先选择支付服务商；不同服务商会展示对应的商户字段与凭据要求。',
  stepDetailsHint: '填写商户识别信息与部署环境；这些信息之后仍可修改。',
  stepCredentialsHint: '填写凭据并确认账号信息。凭据只写不读，保存后不会回显。',
  nextStep: '下一步',
  previousStep: '上一步',
  submitCreate: '创建账号',
  submitting: '提交中…',
  summaryTitle: '确认账号信息',
  summaryHint: '请确认将要创建或保存的账号信息；凭据内容不会在摘要中显示。',
  summaryEdit: '修改',
  securityNoteTitle: '凭据安全说明',
  providerWriteOnlyNote: '凭据只写入加密存储，保存后仅显示 **** 后四位掩码预览；丢失的密钥无法找回，只能更换。',
  providerStripeDesc: '全球收单与订阅结算',
  providerStripeTag: 'Secret Key + Webhook 签名密钥',
  providerAlipayDesc: '支付宝人民币收单',
  providerAlipayTag: '应用私钥 + 支付宝公钥',
  providerWechatPayDesc: '微信支付 API v3 收单',
  providerWechatPayTag: '商户私钥 + API v3 密钥 + 公钥/证书',
  providerSandboxDesc: '联调测试专用，不产生真实扣款',
  providerSandboxTag: '任意测试凭据',
  envDevelopmentDesc: '内部开发联调',
  envSandboxDesc: '服务商沙箱环境',
  envProductionDesc: '真实资金收款',
  modeDirectDesc: '商户自行签约与结算，适用于大多数企业',
  modePartnerDesc: '服务商模式，可继续管理子商户',
  merchantIdPlaceholder: '例如 merchant_001 或 acct_xxx',
  merchantIdHintStripe: 'Stripe 账户 ID（acct_…）或商户编号',
  merchantIdHintAlipay: '支付宝开放平台分配的商户 PID（通常以 2088 开头）',
  merchantIdHintWechatPay: '微信支付商户号 mch_id',
  merchantIdHintSandbox: '任意测试商户号，仅用于联调',
  accountNamePlaceholder: '例如：支付宝生产收款',
  partnerAccountSelectPlaceholder: '选择父级合作伙伴账号',
  partnerAccountEmpty: '暂无可选的合作伙伴账号，可手动填写账号 ID。',
  credentialsSectionTitle: '凭据配置',
  credentialsSectionHint: '只需填写当前服务商要求的凭据；可选凭据可稍后通过“凭据”补充或更换。',
  readFromFile: '从文件读取',
  fileTooLarge: '文件大小超过限制。',
  fileReadFailed: '文件读取失败，请重试或手动粘贴。',
  primarySecretLabelStripe: 'Stripe Secret Key',
  primarySecretLabelAlipay: '支付宝应用私钥',
  primarySecretLabelWechatPay: '微信商户 API 私钥',
  primarySecretLabelSandbox: '沙箱凭据',
  primarySecretHintStripe: 'Dashboard → Developers → API keys 的 Secret key（sk_live_… 或 sk_test_…），用于签名所有 API 请求。',
  primarySecretHintAlipay: '支付宝开放平台的应用私钥（RSA2 PKCS#8 PEM），用于签名支付请求。',
  primarySecretHintWechatPay: '商户平台 → API 安全 → 商户 API 证书中的 apiclient_key.pem 私钥，用于签名 API v3 请求。',
  primarySecretHintSandbox: '沙箱环境接受任意非空凭据值，仅用于本地或自动化测试。',
  primarySecretPlaceholder: '粘贴私钥或 Secret Key',
  webhookSecretLabelStripe: 'Stripe Webhook 签名密钥',
  webhookSecretLabelWechatPay: '微信 API v3 密钥',
  webhookSecretHintStripe: 'Webhook 端点详情页的 whsec_…，用于校验 Stripe 回调签名。',
  webhookSecretHintWechatPay: '32 位 APIv3 密钥（商户平台 → API 安全），用于解密回调资源。',
  certificateLabelAlipay: '支付宝公钥',
  certificateHintAlipay: '支付宝开放平台应用控制台展示的支付宝公钥（PEM），用于验证支付宝回调签名。',
  certificateLabelWechatPay: '微信支付公钥',
  certificateLabelWechatPayPlatform: '微信平台证书',
  certificateHintWechatPay: '从商户平台下载的微信支付公钥 pub_key.pem；公钥 ID 需与回调 Wechatpay-Serial 匹配。',
  certificateHintWechatPayPlatform: '微信平台证书 wechatpay_cert.pem（有效期 5 年，到期前请轮换）；序列号需与 Wechatpay-Serial 匹配。',
  metadataSectionTitle: '服务商扩展信息',
  metadataSectionHint: '用于回调验签或服务商侧识别；不熟悉可留空，之后仍可补充。',
  fieldAppId: 'App ID',
  hintAppIdAlipay: '支付宝开放平台的应用 App ID',
  hintAppIdWechatPay: '微信小程序或公众号的 App ID',
  fieldMerchantSerialNo: '商户证书序列号',
  hintMerchantSerialNo: '微信支付商户 API 证书序列号（不是商户号）',
  fieldSignType: '签名算法',
  hintSignType: '支付宝推荐 RSA2。',
  fieldSignVerifyMode: '验签方式',
  hintSignVerifyMode: '微信支付公钥无需过期轮换；平台证书有效期 5 年。',
  signVerifyModeWechatPayPublicKey: '微信支付公钥（推荐）',
  signVerifyModePlatformCertificate: '平台证书',
  fieldWechatPayPublicKeyId: '微信支付公钥 ID',
  hintWechatPayPublicKeyId: '以 PUB_KEY_ID_ 开头的公钥 ID，需与 Wechatpay-Serial 匹配。',
  fieldPlatformCertificateSerialNo: '平台证书序列号',
  hintPlatformCertificateSerialNo: '平台证书的序列号，需与 Wechatpay-Serial 匹配。',
  fieldNotifyUrl: '回调通知地址',
  hintNotifyUrl: '可选。覆盖平台的默认支付回调地址。',
  fieldReturnUrl: '回跳地址',
  hintReturnUrl: '可选。支付完成后用户回跳的地址。',
  advancedTitle: '高级设置',
  advancedHint: '状态、支付能力与扩展元数据；默认值适用于大多数场景。',
  fieldCapabilities: '支付能力',
  hintCapabilities: '启用的能力会写入支付路由与收银台；请至少保留收款能力。',
  capPay: '收款',
  capRefund: '退款',
  capClose: '关单',
  capQuery: '查询',
  capReconcile: '对账',
  capDownload: '账单下载',
  fieldExtraMetadata: '扩展元数据（JSON，可选）',
  hintExtraMetadata: '保留服务商特有字段；必须是 JSON 对象。通常无需填写。',
  statusHint: '新账号默认启用；启用前请先完成连通性测试。',
};
