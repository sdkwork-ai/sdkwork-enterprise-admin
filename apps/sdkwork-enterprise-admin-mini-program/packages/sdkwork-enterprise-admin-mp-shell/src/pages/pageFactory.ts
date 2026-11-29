import { SdkworkMiniProgramOptionPickerModel } from "@sdkwork/appbase-mini-program";
import { mpMessage } from "@sdkwork/enterprise-admin-mp-commons";
import type { DriveCapability } from "@sdkwork/enterprise-admin-mp-drive";
import {
  ENTERPRISE_ADMIN_MP_HOME_PAGE_PATH,
  ENTERPRISE_ADMIN_MP_LOGIN_PAGE_PATH,
  ENTERPRISE_ADMIN_MP_ROUTES,
  MP_ORGANIZATION_LOGIN_REQUIRED_CODE,
  resolveMpRoutePagePath,
  type MpLoginResult,
  type MpNavigationHost,
  type MpOrganizationChoice,
  type MpRuntimeConfig,
  type MpSessionService,
} from "@sdkwork/enterprise-admin-mp-core";
interface MpPageData {
  account: string;
  accountPlaceholder: string;
  authenticated: boolean;
  busy: boolean;
  cancelOrganizationText: string;
  componentQuery: string;
  componentEmptyText: string;
  components: string[];
  continueOrganizationText: string;
  environment: string;
  errorText: string;
  nodeId: string;
  organizationDescription: string;
  organizationEmptyText: string;
  organizationSelectionRequired: boolean;
  organizationTitle: string;
  organizations: MpOrganizationChoice[];
  password: string;
  passwordPlaceholder: string;
  profileId: string;
  selectedOrganizationId: string;
  submitText: string;
  title: string;
  uploadStatus: "idle" | "uploading" | "completed" | "failed";
  uploadText: string;
  wechatText: string;
}

export interface MpPageInstance {
  readonly data: MpPageData;
  setData(data: Partial<MpPageData>): void;
}

export interface MpShellRuntime {
  readonly config: MpRuntimeConfig;
  readonly drive: DriveCapability;
  readonly navigation: MpNavigationHost;
  readonly sessionService: MpSessionService;
}

interface MpNavigationEvent {
  readonly currentTarget: {
    readonly dataset: { readonly routeId?: string; readonly organizationId?: string };
  };
}

function isOrganizationLoginRequired(error: unknown): boolean {
  return typeof error === "object"
    && error !== null
    && "code" in error
    && error.code === MP_ORGANIZATION_LOGIN_REQUIRED_CODE;
}

function clearOrganizationSelection(
  page: MpPageInstance,
  runtime: MpShellRuntime,
): void {
  runtime.sessionService.cancelLogin();
  page.setData({
    organizationSelectionRequired: false,
    organizations: [],
    selectedOrganizationId: "",
  });
}

export function createMpPageFactory(runtime: MpShellRuntime) {
  return function createMpPage(routeId: string) {
    const route = ENTERPRISE_ADMIN_MP_ROUTES.find((candidate) => candidate.id === routeId);
    if (!route) {
      throw new Error(`Unknown mini program page route: ${routeId}`);
    }
    const resolvedRoute = route;

    function presentLoginResult(page: MpPageInstance, result: MpLoginResult): void {
      if (result.status === "authenticated") {
        page.setData({ authenticated: true });
        runtime.navigation.reLaunch(ENTERPRISE_ADMIN_MP_HOME_PAGE_PATH);
        return;
      }
      page.setData({
        organizationSelectionRequired: true,
        organizations: [...result.organizations],
        selectedOrganizationId: "",
      });
    }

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
        componentEmptyText: mpMessage("enterprise.admin.mp.components.empty"),
        components: pickerState.visible.map((option) => option.label),
        environment: runtime.config.environment,
        profileId: runtime.config.profileId,
        title: mpMessage(resolvedRoute.titleKey),
      });
    }

    async function chooseAndUploadImage(page: MpPageInstance, runtime: MpShellRuntime): Promise<void> {
      if (page.data.busy) return;
      page.setData({ busy: true, errorText: "", nodeId: "", uploadStatus: "uploading", uploadText: mpMessage("enterprise.admin.mp.files.uploading") });
      try {
        const result = await runtime.drive.uploadImage();
        page.setData({
          nodeId: result.nodeId ?? result.uploadItemId,
          uploadStatus: "completed",
          uploadText: mpMessage("enterprise.admin.mp.files.completed"),
        });
      } catch {
        page.setData({
          errorText: mpMessage("enterprise.admin.mp.files.failed"),
          uploadStatus: "failed",
          uploadText: mpMessage("enterprise.admin.mp.files.failed"),
        });
      } finally {
        page.setData({ busy: false });
      }
    }

    return {
      data: {
        account: "",
        accountPlaceholder: mpMessage("enterprise.admin.mp.login.account"),
        authenticated: false,
        busy: false,
        cancelOrganizationText: mpMessage("enterprise.admin.mp.login.cancelOrganization"),
        componentQuery: "",
        componentEmptyText: mpMessage("enterprise.admin.mp.components.empty"),
        components: componentPicker.getState().visible.map((option) => option.label),
        continueOrganizationText: mpMessage("enterprise.admin.mp.login.continueOrganization"),
        environment: runtime.config.environment,
        errorText: "",
        nodeId: "",
        organizationDescription: mpMessage("enterprise.admin.mp.login.organizationDescription"),
        organizationEmptyText: mpMessage("enterprise.admin.mp.login.organizationEmpty"),
        organizationSelectionRequired: false,
        organizationTitle: mpMessage("enterprise.admin.mp.login.organizationTitle"),
        organizations: [],
        password: "",
        passwordPlaceholder: mpMessage("enterprise.admin.mp.login.password"),
        profileId: runtime.config.profileId,
        selectedOrganizationId: "",
        submitText: mpMessage("enterprise.admin.mp.login.submit"),
        title: mpMessage(resolvedRoute.titleKey),
        uploadStatus: "idle",
        uploadText: "",
        wechatText: mpMessage("enterprise.admin.mp.login.wechat"),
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
        if (event.detail.value !== this.data.account && this.data.organizationSelectionRequired) {
          clearOrganizationSelection(this, runtime);
        }
        this.setData({ account: event.detail.value });
      },
      onPasswordInput(this: MpPageInstance, event: { detail: { value: string } }) {
        this.setData({ password: event.detail.value });
      },
      onSelectOrganization(this: MpPageInstance, event: MpNavigationEvent) {
        const organizationId = event.currentTarget.dataset.organizationId;
        if (
          this.data.busy
          || !organizationId
          || !this.data.organizations.some((organization) => organization.organizationId === organizationId)
        ) {
          return;
        }
        this.setData({ errorText: "", selectedOrganizationId: organizationId });
      },
      onCancelOrganizationSelection(this: MpPageInstance) {
        clearOrganizationSelection(this, runtime);
        this.setData({ errorText: "", password: "" });
      },
      async onContinueOrganization(this: MpPageInstance) {
        if (this.data.busy || !this.data.organizationSelectionRequired || !this.data.selectedOrganizationId) {
          return;
        }
        this.setData({ busy: true, errorText: "" });
        try {
          await runtime.sessionService.continueOrganizationLogin(this.data.selectedOrganizationId);
          this.setData({ authenticated: true, password: "" });
          runtime.navigation.reLaunch(ENTERPRISE_ADMIN_MP_HOME_PAGE_PATH);
        } catch (error: unknown) {
          if (isOrganizationLoginRequired(error)) {
            clearOrganizationSelection(this, runtime);
          }
          this.setData({
            errorText: mpMessage(isOrganizationLoginRequired(error)
              ? "enterprise.admin.mp.login.organizationRequired"
              : "enterprise.admin.mp.login.organizationSelectionFailed"),
          });
        } finally {
          this.setData({ busy: false });
        }
      },
      async onLogin(this: MpPageInstance) {
        if (this.data.busy) return;
        clearOrganizationSelection(this, runtime);
        this.setData({ busy: true, errorText: "" });
        try {
          const result = await runtime.sessionService.login(this.data.account, this.data.password);
          this.setData({ password: "" });
          presentLoginResult(this, result);
        } catch (error: unknown) {
          this.setData({
            errorText: mpMessage(isOrganizationLoginRequired(error)
              ? "enterprise.admin.mp.login.organizationRequired"
              : "enterprise.admin.mp.login.failed"),
          });
        } finally {
          this.setData({ busy: false });
        }
      },
      async onWechatLogin(this: MpPageInstance) {
        if (this.data.busy) return;
        clearOrganizationSelection(this, runtime);
        this.setData({ busy: true, errorText: "" });
        try {
          const result = await runtime.sessionService.loginWithWechatCode();
          presentLoginResult(this, result);
        } catch (error: unknown) {
          this.setData({
            errorText: mpMessage(isOrganizationLoginRequired(error)
              ? "enterprise.admin.mp.login.organizationRequired"
              : "enterprise.admin.mp.login.wechatFailed"),
          });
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
      onChooseImage(this: MpPageInstance) {
        return chooseAndUploadImage(this, runtime);
      },
      async onRetry(this: MpPageInstance) {
        await chooseAndUploadImage(this, runtime);
      },
      onNavigate(this: MpPageInstance, event: MpNavigationEvent) {
        const targetRouteId = event.currentTarget.dataset.routeId;
        if (!targetRouteId) return;
        runtime.navigation.navigateTo(resolveMpRoutePagePath(targetRouteId));
      },
    };
  };
}
