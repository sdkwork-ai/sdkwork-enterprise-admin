import { mpMessage } from "@sdkwork/enterprise-admin-mp-commons";
import type { MpRuntimeEnvironment } from "@sdkwork/enterprise-admin-mp-core";
import {
  markWeixinRuntimeFailed,
  markWeixinRuntimeReady,
  markWeixinRuntimeStarting,
  readWeixinRuntimeStatus,
} from "@sdkwork/enterprise-admin-mp-host";
import { readEnterpriseAdminMpRuntimeModule } from "../../platform/runtimeModule";

declare const require: (moduleId: string) => unknown;

const runtimeModule = readEnterpriseAdminMpRuntimeModule();
const runtimeEnv = require("../../runtime/runtime-env.js") as MpRuntimeEnvironment;

interface RuntimeErrorPage {
  readonly data: {
    readonly errorText: string;
    readonly retrying: boolean;
    readonly retryText: string;
    readonly title: string;
  };
  setData(data: Partial<RuntimeErrorPage["data"]>): void;
}

Page({
  data: {
    errorText: readWeixinRuntimeStatus().runtimeError || mpMessage("enterprise.admin.mp.app.runtimeFailed"),
    retrying: false,
    retryText: mpMessage("enterprise.admin.mp.app.retry"),
    title: mpMessage("enterprise.admin.mp.app.title"),
  },
  async onRetry(this: RuntimeErrorPage) {
    if (this.data.retrying) return;
    this.setData({ retrying: true, errorText: "" });
    markWeixinRuntimeStarting();
    try {
      const runtime = runtimeModule.bootstrapEnterpriseAdminMpRuntime(runtimeEnv);
      await runtime.sessionService.restore();
      markWeixinRuntimeReady(runtime.config.profileId);
      runtime.navigation.reLaunch(
        runtimeModule.resolveEnterpriseAdminMpLaunchPagePath(runtime.sessionService.isAuthenticated()),
      );
    } catch {
      const errorText = mpMessage("enterprise.admin.mp.app.runtimeFailed");
      markWeixinRuntimeFailed(errorText);
      this.setData({ errorText });
    } finally {
      this.setData({ retrying: false });
    }
  },
});
