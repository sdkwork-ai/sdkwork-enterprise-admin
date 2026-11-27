import { SdkworkMiniProgramOptionPickerModel } from "@sdkwork/appbase-mini-program";
import { mpMessage } from "@sdkwork/enterprise-admin-mp-commons";
import {
  ENTERPRISE_ADMIN_MP_HOME_PAGE_PATH,
  ENTERPRISE_ADMIN_MP_LOGIN_PAGE_PATH,
  ENTERPRISE_ADMIN_MP_ROUTES,
  resolveMpRoutePagePath,
  type DriveUploadPort,
  type MpMediaHost,
  type MpNavigationHost,
  type MpRuntimeConfig,
  type MpSessionService,
} from "@sdkwork/enterprise-admin-mp-core";
interface MpPageData {
  account: string;
  authenticated: boolean;
  busy: boolean;
  componentQuery: string;
  components: string[];
  environment: string;
  errorText: string;
  nodeId: string;
  password: string;
  profileId: string;
  title: string;
  uploadStatus: "idle" | "uploading" | "completed" | "failed";
  uploadText: string;
}

export interface MpPageInstance {
  readonly data: MpPageData;
  setData(data: Partial<MpPageData>): void;
}

export interface MpShellRuntime {
  readonly config: MpRuntimeConfig;
  readonly media: MpMediaHost;
  readonly navigation: MpNavigationHost;
  readonly sessionService: MpSessionService;
  readonly uploadPort: DriveUploadPort;
}

interface MpNavigationEvent {
  readonly currentTarget: {
    readonly dataset: { readonly routeId?: string };
  };
}

export function createMpPageFactory(runtime: MpShellRuntime) {
  return function createMpPage(routeId: string) {
    const route = ENTERPRISE_ADMIN_MP_ROUTES.find((candidate) => candidate.id === routeId);
    if (!route) {
      throw new Error(`Unknown mini program page route: ${routeId}`);
    }
    const resolvedRoute = route;

    const componentPicker = new SdkworkMiniProgramOptionPickerModel({
      options: [
        { label: "IAM", value: "iam" },
        { label: "Appbase", value: "appbase" },
        { label: "Drive", value: "drive" },
      ],
    });

    function render(page: MpPageInstance): void {
      const pickerState = componentPicker.getState();
      page.setData({
        authenticated: runtime.sessionService.isAuthenticated(),
        componentQuery: pickerState.query,
        components: pickerState.visible.map((option) => option.label),
        environment: runtime.config.environment,
        profileId: runtime.config.profileId,
        title: mpMessage(resolvedRoute.titleKey),
      });
    }

    return {
      data: {
        account: "",
        authenticated: false,
        busy: false,
        componentQuery: "",
        components: componentPicker.getState().visible.map((option) => option.label),
        environment: runtime.config.environment,
        errorText: "",
        nodeId: "",
        password: "",
        profileId: runtime.config.profileId,
        title: mpMessage(resolvedRoute.titleKey),
        uploadStatus: "idle",
        uploadText: "",
      },
      onLoad(this: MpPageInstance) {
        render(this);
      },
      onShow(this: MpPageInstance) {
        render(this);
        if (resolvedRoute.auth === "required" && !runtime.sessionService.isAuthenticated()) {
          runtime.navigation.reLaunch(ENTERPRISE_ADMIN_MP_LOGIN_PAGE_PATH);
        }
      },
      onComponentQuery(this: MpPageInstance, event: { detail: { value: string } }) {
        componentPicker.setQuery(event.detail.value);
        this.setData({
          componentQuery: event.detail.value,
          components: componentPicker.getState().visible.map((option) => option.label),
        });
      },
      onAccountInput(this: MpPageInstance, event: { detail: { value: string } }) {
        this.setData({ account: event.detail.value });
      },
      onPasswordInput(this: MpPageInstance, event: { detail: { value: string } }) {
        this.setData({ password: event.detail.value });
      },
      async onLogin(this: MpPageInstance) {
        if (this.data.busy) return;
        this.setData({ busy: true, errorText: "" });
        try {
          await runtime.sessionService.login(this.data.account, this.data.password);
          this.setData({ password: "" });
          runtime.navigation.reLaunch(ENTERPRISE_ADMIN_MP_HOME_PAGE_PATH);
        } catch {
          this.setData({ errorText: mpMessage("enterprise.admin.mp.login.failed") });
        } finally {
          this.setData({ busy: false });
        }
      },
      async onWechatLogin(this: MpPageInstance) {
        if (this.data.busy) return;
        this.setData({ busy: true, errorText: "" });
        try {
          await runtime.sessionService.loginWithWechatCode();
          runtime.navigation.reLaunch(ENTERPRISE_ADMIN_MP_HOME_PAGE_PATH);
        } catch {
          this.setData({ errorText: mpMessage("enterprise.admin.mp.login.wechatFailed") });
        } finally {
          this.setData({ busy: false });
        }
      },
      async onSignOut(this: MpPageInstance) {
        this.setData({ busy: true, errorText: "" });
        try {
          await runtime.sessionService.logout();
        } catch {
          this.setData({ errorText: mpMessage("enterprise.admin.mp.common.signoutFailed") });
        } finally {
          this.setData({ authenticated: false, busy: false });
          runtime.navigation.reLaunch(ENTERPRISE_ADMIN_MP_LOGIN_PAGE_PATH);
        }
      },
      async onChooseImage(this: MpPageInstance) {
        if (this.data.busy) return;
        this.setData({ busy: true, errorText: "", nodeId: "", uploadStatus: "uploading", uploadText: mpMessage("enterprise.admin.mp.files.uploading") });
        try {
          const file = await runtime.media.chooseImage();
          const result = await runtime.uploadPort.uploadAttachment({
            file,
            originalFileName: file.name,
          });
          this.setData({
            nodeId: result.nodeId ?? result.uploadItemId,
            uploadStatus: "completed",
            uploadText: mpMessage("enterprise.admin.mp.files.completed"),
          });
        } catch {
          this.setData({
            errorText: mpMessage("enterprise.admin.mp.files.failed"),
            uploadStatus: "failed",
            uploadText: mpMessage("enterprise.admin.mp.files.failed"),
          });
        } finally {
          this.setData({ busy: false });
        }
      },
      onRetry(this: MpPageInstance) {
        this.setData({ errorText: "", uploadStatus: "idle", uploadText: "" });
      },
      onNavigate(this: MpPageInstance, event: MpNavigationEvent) {
        const targetRouteId = event.currentTarget.dataset.routeId;
        if (!targetRouteId) return;
        runtime.navigation.navigateTo(resolveMpRoutePagePath(targetRouteId));
      },
    };
  };
}
