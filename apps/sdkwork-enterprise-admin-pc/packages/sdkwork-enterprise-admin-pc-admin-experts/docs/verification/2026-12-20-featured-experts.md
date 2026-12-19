# 精选专区管理验证

日期：2026-12-20。验证对象为企业控制台专家管理及同级仓库中的共享选择弹窗。

## 已完成的验证

- 选择器真实交互：6 个用例通过，包含多选顺序、单选替换、上限与禁用、搜索、确认与失败重试。用例经应用级 Vitest/jsdom 宿主导入实际同级包，覆盖多选和单选两种模式，并在应用工具箱测试层保留共享选择器的适配验证。
- 专区新增流程以 DOM 操作为主集成验证：新建入口、空表单校验和中文按钮标题在测试中检查；新建、取消草稿与保留表单字段、单选/多选切换及拉取失败时保留已有成员另有独立用例。工作在此处收尾，未宣称该新流程用例全部通过；尚需在真实浏览器或修正后的挂载测试环境中完成完整验收。已有旧流程测试包含 `jsdom` 原生对话框可见性和异步批处理差异，不能将全文件通过作为本次证据。
- 服务与布局：在 PC 应用目录执行 `node --test packages/sdkwork-enterprise-admin-pc-admin-experts/tests/enterpriseAdminExpertsService.test.mjs packages/sdkwork-enterprise-admin-pc-admin-experts/tests/expertsCreateDialogLayout.test.mjs`，54 项通过。
- 包类型检查：从 PC 应用目录执行 `node node_modules/typescript/bin/tsc --noEmit -p packages/sdkwork-enterprise-admin-pc-admin-experts/tsconfig.json --pretty false`，通过；从同级选择器包目录执行 `node ../../node_modules/typescript/bin/tsc --noEmit --project tsconfig.json --pretty false`，通过。
- 同级选择器契约 2 项通过；PC 包命名与共享分层契约 4 项通过。使用兼容的结构化服务替身，未发起真实后端调用。
- 浏览器 SDK 消费及契约：`repository-contract.test.mjs` 41 项通过。
- 打包验证：设置已物化运行时品牌 `VITE_SDKWORK_OEM=sdkwork` 后，从 PC 应用目录运行 `pnpm exec vite build --mode cloud.production`，工具返回 0，转换 4899 个模块，并输出带 `sdkwork-selection-dialog` 样式的 CSS 资源。此项验证 Vite 打包兼容性，不是完整 OEM 发布验收。

## 未完成的全量验收

- 未进行带真实登录、租户数据、在线 API 的浏览器端到端验收，也未将局部套件结果等同于整站验收。
- 带应用预检查的 `build:prod:cloud` 在应用类型检查阶段失败；报错位于并发加入的专家/角色模板预览临时夹具中，涉及隐式 `any` 回调及浏览器本地路径导入。本任务未修改这些并发文件；随后单独的 Vite 打包通过。运行时配置物化产生的并发修改保留，未回退其他工作。
- 未提交、合并、实施运行时安装或部署。
