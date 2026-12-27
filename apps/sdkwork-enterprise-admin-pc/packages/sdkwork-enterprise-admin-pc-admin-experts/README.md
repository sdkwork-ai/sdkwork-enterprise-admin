# @sdkwork/enterprise-admin-pc-admin-experts

专家目录服务与企业控制台专家管理页。业务数据、鉴权、租户范围由注入的 `sdkwork-agents` 后端管理能力提供；本包不创建 HTTP 客户端、不缓存业务记录，也不提供本地业务持久化。

## 配置、专家团与专区

- 配置、分类和专家团使用现有目录及角色端口。租户专家通过专家创建流程生成唯一标识；平台目录专家保持只读。专家团头像支持已存储的 Drive/HTTPS 地址，通过 `DriveUploadPort` 更新。
- **精选专家**只呈现一张专区表，新建和编辑共用抽屉。单选专家专区只允许一个成员，多选专区最多 20 个；列表中的每个成员可独立移除、配置「随专区安装」。创建时专区编码由系统自动生成（`collection-` 前缀 + 名称令牌 + 随机后缀）并对照组织现有专区保证唯一，抽屉默认隐藏编码输入，高级设置中仅说明规则；编辑时可自定义专区编码，保存时先写入新编码并校验唯一性，再删除旧编码。创建提交前校验标题、类型和成员。专家团标识与专家分部编码同样由系统按名称自动生成（`team-`/分部编码），不再要求手动填写。
- 专家选择使用独立的 `@sdkwork/agents-pc-agent-selector` 包中的 `AgentSelectionDialog`：数据与文案由页面注入，默认多选，单选专家专区传 `multiple={false}`。搜索支持当前显示语言及另一语言的名称、描述与标识；弹层内的选择仅暂存，确认后写回表单，取消和关闭保留表单原值。加载失败可重试，仍可保存、移除已有成员或保留原成员；错误不能作为成功提交的替代。
- 专区使用 `ai.agents.featuredShelves.list/update/delete`，成员以专家 `agentId` 引用。

## 接口与入口

- `.`：`createEnterpriseAdminExpertsService`、带类型的错误与目录视图、响应校验及 `EnterpriseAdminExpertsApis` 注入端口；包含会话专家的 managed-agent 编辑读/写、发布与真实预览能力。
- `./page`：`AdminExpertsPage`，需要注入服务和语言环境；文件上传支持 `uploadPort`，可见角色配置支持 `roleOptionsPort`，宿主传入 `onOpenExpertEditor` 后对话类专家创建完成会进入专家设置页。
- `./editor`：`ExpertEditorPage`，对齐 CloudRouter `/console/agents/editor/:agentId` 的三栏专家设置页（人设与回复逻辑 / 模型与策略 / 记忆与上下文 / 扩展能力 / 高级配置 / 对话体验配置 / 预览与调试）；目录选择器通过 `catalogs`（`EnterpriseExpertEditorCatalogs`）注入，未注入的目录不渲染对应选择器。控制台装配边界使用生成的 `@sdkwork/agents-backend-sdk` 提供目录和管理操作。
- 规范以 [组件契约](<specs/component.spec.json>) 为准；页面和 SDK 操作以[页面集成矩阵](<../../../docs/engineering/reviews/REVIEW-20261129-enterprise-admin-page-sdk-matrix.md>) 为准。

## 验证

- `pnpm --filter @sdkwork/enterprise-admin-pc-admin-experts typecheck`：本包及其测试的严格检查。
- `pnpm --dir apps/sdkwork-enterprise-admin-pc exec vitest run packages/sdkwork-enterprise-admin-pc-admin-experts/tests/featuredExpertsPage.ui.test.tsx packages/sdkwork-enterprise-admin-pc-admin-experts/tests/expertPickerDialog.ui.test.tsx`：专区流程与选择器适配。测试用结构兼容的服务替身，不接真实后端。
- `pnpm --dir apps/sdkwork-enterprise-admin-pc exec node --test packages/sdkwork-enterprise-admin-pc-admin-experts/tests/enterpriseAdminExpertsService.test.mjs packages/sdkwork-enterprise-admin-pc-admin-experts/tests/expertsCreateDialogLayout.test.mjs`：服务与布局约定。

应用级严格检查、生产构建与浏览器端验证需实际服务、登录上下文和域名构建配置；组件单元测试不能替代这些验证。
