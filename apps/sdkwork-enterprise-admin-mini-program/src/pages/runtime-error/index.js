"use strict";
var import_enterprise_admin_mp_commons = require("@sdkwork/enterprise-admin-mp-commons");
var import_enterprise_admin_mp_host = require("@sdkwork/enterprise-admin-mp-host");
var import_runtimeModule = require("../../platform/runtimeModule");
const runtimeModule = (0, import_runtimeModule.readEnterpriseAdminMpRuntimeModule)();
const runtimeEnv = require("../../runtime/runtime-env.js");
Page({
  data: {
    errorText: (0, import_enterprise_admin_mp_host.readWeixinRuntimeStatus)().runtimeError || (0, import_enterprise_admin_mp_commons.mpMessage)("enterprise.admin.mp.app.runtimeFailed"),
    retrying: false,
    retryText: (0, import_enterprise_admin_mp_commons.mpMessage)("enterprise.admin.mp.app.retry"),
    title: (0, import_enterprise_admin_mp_commons.mpMessage)("enterprise.admin.mp.app.title")
  },
  async onRetry() {
    if (this.data.retrying) return;
    this.setData({ retrying: true, errorText: "" });
    (0, import_enterprise_admin_mp_host.markWeixinRuntimeStarting)();
    try {
      const runtime = runtimeModule.bootstrapEnterpriseAdminMpRuntime(runtimeEnv);
      await runtime.sessionService.restore();
      (0, import_enterprise_admin_mp_host.markWeixinRuntimeReady)(runtime.config.profileId);
      runtime.navigation.reLaunch(
        runtimeModule.resolveEnterpriseAdminMpLaunchPagePath(runtime.sessionService.isAuthenticated())
      );
    } catch {
      const errorText = (0, import_enterprise_admin_mp_commons.mpMessage)("enterprise.admin.mp.app.runtimeFailed");
      (0, import_enterprise_admin_mp_host.markWeixinRuntimeFailed)(errorText);
      this.setData({ errorText });
    } finally {
      this.setData({ retrying: false });
    }
  }
});
