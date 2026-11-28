import { mpMessage } from "@sdkwork/enterprise-admin-mp-commons";
import type { MpRuntimeEnvironment } from "@sdkwork/enterprise-admin-mp-core";
import { createWeixinNavigationHost } from "@sdkwork/enterprise-admin-mp-host";
import { readEnterpriseAdminMpRuntimeModule } from "./platform/runtimeModule";

declare const require: (moduleId: string) => unknown;

const runtimeModule = readEnterpriseAdminMpRuntimeModule();
const runtimeEnv = require("./runtime/runtime-env.js") as MpRuntimeEnvironment;
const globalData = {
  runtimeReady: false,
  runtimeError: "",
  sdkworkProfileId: runtimeEnv.SDKWORK_PROFILE_ID,
};

App({
  globalData,
  async onLaunch() {
    try {
      const runtime = runtimeModule.bootstrapEnterpriseAdminMpRuntime(runtimeEnv);
      await runtime.sessionService.restore();
      globalData.runtimeReady = true;
      globalData.sdkworkProfileId = runtime.config.profileId;
      runtime.navigation.reLaunch(
        runtimeModule.resolveEnterpriseAdminMpLaunchPagePath(runtime.sessionService.isAuthenticated()),
      );
    } catch {
      globalData.runtimeError = mpMessage("enterprise.admin.mp.app.runtimeFailed");
      createWeixinNavigationHost().reLaunch("pages/login/index");
    }
  },
});
