import { SdkworkMiniProgramOptionPickerModel } from "@sdkwork/appbase-mini-program";
import { mpMessage } from "@sdkwork/enterprise-admin-mp-commons";
import type { DriveCapability } from "@sdkwork/enterprise-admin-mp-drive";
import {
  ENTERPRISE_ADMIN_MP_HOME_PAGE_PATH,
  ENTERPRISE_ADMIN_MP_LOGIN_PAGE_PATH,
  ENTERPRISE_ADMIN_MP_ROUTES,
  MP_ORGANIZATION_LOGIN_REQUIRED_CODE,
  createMpOverviewModel,
  resolveMpAllowedLoginScopes,
  resolveMpLoginMode,
  resolveMpRoutePagePath,
  type DriveFileEntry,
  type DriveFilesPort,
  type MpLoginResult,
  type MpNavigationHost,
  type MpOrganizationChoice,
  type MpRuntimeConfig,
  type MpSessionService,
} from "@sdkwork/enterprise-admin-mp-core";

const FILES_ROUTE_ID = "app.enterprise.admin.files";
const LOGIN_ROUTE_ID = "app.enterprise.admin.login";
const FILES_PAGE_SIZE = 20;

interface MpOverviewRow {
  label: string;
  value: string;
}

interface MpFileRow {
  id: string;
  name: string;
  kindText: string;
  sizeText: string;
  updatedText: string;
}

function formatFileSize(size: number | null): string {
  if (size === null) return mpMessage("enterprise.admin.mp.files.unknownSize");
  if (size < 1024) return `${size} B`;
  if (size < 1024 * 1024) return `${(size / 1024).toFixed(1)} KB`;
  if (size < 1024 * 1024 * 1024) return `${(size / (1024 * 1024)).toFixed(1)} MB`;
  return `${(size / (1024 * 1024 * 1024)).toFixed(1)} GB`;
}

function formatUpdatedAt(updatedAt: string): string {
  const date = new Date(updatedAt);
  return Number.isNaN(date.getTime()) ? updatedAt : date.toISOString().slice(0, 10);
}

function mapFileRows(entries: readonly DriveFileEntry[]): MpFileRow[] {
  return entries.map((entry) => ({
    id: entry.id,
    name: entry.name,
    kindText: entry.kind === "folder"
      ? mpMessage("enterprise.admin.mp.files.kindFolder")
      : mpMessage("enterprise.admin.mp.files.kindFile"),
    sizeText: formatFileSize(entry.size),
    updatedText: formatUpdatedAt(entry.updatedAt),
  }));
}

function appendFileRows(current: readonly MpFileRow[], entries: readonly DriveFileEntry[]): MpFileRow[] {
  const known = new Set(current.map((row) => row.id));
  return [...current, ...mapFileRows(entries).filter((row) => !known.has(row.id))];
}

function buildOverviewRows(runtime: MpShellRuntime): MpOverviewRow[] {
  const model = createMpOverviewModel(runtime.config, runtime.sessionService.getContext());
  const unavailable = mpMessage("enterprise.admin.mp.overview.unavailable");
  return [
    { label: mpMessage("enterprise.admin.mp.overview.member"), value: model.userId || unavailable },
    { label: mpMessage("enterprise.admin.mp.overview.organization"), value: model.organizationId || unavailable },
    { label: mpMessage("enterprise.admin.mp.overview.tenant"), value: model.tenantId || unavailable },
    { label: mpMessage("enterprise.admin.mp.overview.session"), value: model.sessionId || unavailable },
    { label: mpMessage("enterprise.admin.mp.overview.profile"), value: model.profileId || unavailable },
    { label: mpMessage("enterprise.admin.mp.overview.environment"), value: model.environment || unavailable },
  ];
}
interface MpPageData {
  account: string;
  accountType: "enterprise" | "personal";
  accountScopeUnavailable: boolean;
  accountTypeEnterpriseText: string;
  accountTypeLabel: string;
  accountTypePersonalText: string;
  allowPersonalLogin: boolean;
  accountPlaceholder: string;
  authenticated: boolean;
  busy: boolean;
  cancelOrganizationText: string;
  componentQuery: string;
  componentEmptyText: string;
  components: string[];
  continueOrganizationText: string;
  continuePersonalText: string;
  environment: string;
  errorText: string;
  files: MpFileRow[];
  filesEmptyText: string;
  filesError: string;
  filesLoading: boolean;
  filesLoadingText: string;
  filesLoadMoreText: string;
  filesNextPageToken: string;
  filesRetryText: string;
  filesTitleText: string;
  forgotBackText: string;
  forgotCode: string;
  forgotCodeText: string;
  forgotConfirmPassword: string;
  forgotConfirmPasswordText: string;
  forgotDoneText: string;
  forgotFailedText: string;
  forgotMismatchText: string;
  forgotNewPassword: string;
  forgotNewPasswordText: string;
  forgotSentText: string;
  forgotSubmitText: string;
  forgotText: string;
  forgotTitle: string;
  nodeId: string;
  organizationDescription: string;
  organizationEmptyText: string;
  organizationSelectionRequired: boolean;
  organizationTitle: string;
  organizations: MpOrganizationChoice[];
  overviewRows: MpOverviewRow[];
  password: string;
  passwordPlaceholder: string;
  profileId: string;
  selectedOrganizationId: string;
  showAccountTypeChoices: boolean;
  submitText: string;
  newPassword: string;
  confirmPassword: string;
  recoveryMode: boolean;
  recoveryNotice: string;
  resetCode: string;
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
  readonly driveFiles: DriveFilesPort;
  readonly navigation: MpNavigationHost;
  readonly sessionService: MpSessionService;
}

interface MpNavigationEvent {
  readonly currentTarget: {
    readonly dataset: {
      readonly accountType?: string;
      readonly organizationId?: string;
      readonly routeId?: string;
    };
  };
}

async function loadAccountScopePolicy(
  page: MpPageInstance,
  runtime: MpShellRuntime,
): Promise<void> {
  try {
    const policy = await runtime.sessionService.getAccountScopePolicy();
    if (policy === undefined) {
      return;
    }
    if (resolveMpLoginMode(policy) === "UNAVAILABLE") {
      page.setData({
        accountScopeUnavailable: true,
        allowPersonalLogin: false,
        errorText: mpMessage("enterprise.admin.mp.login.failed"),
        showAccountTypeChoices: false,
      });
      return;
    }
    const allowedTypes = resolveMpAllowedLoginScopes(policy).map((scope) =>
      scope === "TENANT" ? "personal" as const : "enterprise" as const,
    );
    const accountType = allowedTypes.includes(page.data.accountType)
      ? page.data.accountType
      : (allowedTypes[0] ?? "enterprise");
    page.setData({
      accountScopeUnavailable: false,
      accountType,
      allowPersonalLogin: allowedTypes.includes("personal"),
      showAccountTypeChoices: allowedTypes.length > 1,
    });
  } catch {
    page.setData({
      accountScopeUnavailable: true,
      allowPersonalLogin: false,
      errorText: mpMessage("enterprise.admin.mp.login.failed"),
      showAccountTypeChoices: false,
    });
  }
}

const MP_ENTERPRISE_MEMBERSHIP_REQUIRED_CODE = "iam_enterprise_membership_required";

function isOrganizationLoginRequired(error: unknown): boolean {
  if (typeof error !== "object" || error === null) {
    return false;
  }
  const record = error as Record<string, unknown>;
  const code = typeof record.code === "string" ? record.code.trim() : "";
  const message = error instanceof Error ? error.message : "";
  // The client-side organization gate, the backend enterprise-login
  // rejection (no active organization membership), and the backend
  // personal-login refusal on an enterprise-only application surface the
  // same prompt.
  return code === MP_ORGANIZATION_LOGIN_REQUIRED_CODE
    || code === MP_ENTERPRISE_MEMBERSHIP_REQUIRED_CODE
    || code === "iam_personal_login_disabled"
    || message.includes(MP_ENTERPRISE_MEMBERSHIP_REQUIRED_CODE)
    || message.includes("iam_personal_login_disabled");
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
        overviewRows: buildOverviewRows(runtime),
        profileId: runtime.config.profileId,
        title: mpMessage(resolvedRoute.titleKey),
      });
    }

    async function loadFiles(page: MpPageInstance, append: boolean): Promise<void> {
      if (page.data.filesLoading) return;
      const pageToken = append ? page.data.filesNextPageToken : "";
      if (append && !pageToken) return;
      page.setData({ filesError: "", filesLoading: true });
      try {
        const result = await runtime.driveFiles.list({
          pageSize: FILES_PAGE_SIZE,
          ...(pageToken ? { pageToken } : {}),
        });
        page.setData({
          files: append ? appendFileRows(page.data.files, result.items) : mapFileRows(result.items),
          filesLoading: false,
          filesNextPageToken: result.nextPageToken ?? "",
        });
      } catch {
        page.setData({
          filesError: mpMessage("enterprise.admin.mp.files.loadFailed"),
          filesLoading: false,
          ...(append
            ? {}
            : { files: [], filesNextPageToken: "" }),
        });
      }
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
        if (resolvedRoute.id === FILES_ROUTE_ID) {
          await loadFiles(page, false);
        }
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
        accountType: "enterprise",
        accountScopeUnavailable: false,
        accountTypeEnterpriseText: mpMessage("enterprise.admin.mp.login.accountTypeEnterprise"),
        accountTypeLabel: mpMessage("enterprise.admin.mp.login.accountType"),
        accountTypePersonalText: mpMessage("enterprise.admin.mp.login.accountTypePersonal"),
        allowPersonalLogin: true,
        accountPlaceholder: mpMessage("enterprise.admin.mp.login.account"),
        authenticated: false,
        busy: false,
        cancelOrganizationText: mpMessage("enterprise.admin.mp.login.cancelOrganization"),
        componentQuery: "",
        componentEmptyText: mpMessage("enterprise.admin.mp.components.empty"),
        components: componentPicker.getState().visible.map((option) => option.label),
        continueOrganizationText: mpMessage("enterprise.admin.mp.login.continueOrganization"),
        continuePersonalText: mpMessage("enterprise.admin.mp.login.continuePersonal"),
        environment: runtime.config.environment,
        errorText: "",
        files: [],
        filesEmptyText: mpMessage("enterprise.admin.mp.files.empty"),
        filesError: "",
        filesLoading: false,
        filesLoadingText: mpMessage("enterprise.admin.mp.files.loading"),
        filesLoadMoreText: mpMessage("enterprise.admin.mp.files.loadMore"),
        filesNextPageToken: "",
        filesRetryText: mpMessage("enterprise.admin.mp.files.retry"),
        filesTitleText: mpMessage("enterprise.admin.mp.files.listTitle"),
        forgotBackText: mpMessage("enterprise.admin.mp.login.forgotBack"),
        forgotCode: "",
        forgotCodeText: mpMessage("enterprise.admin.mp.login.forgotCode"),
        forgotConfirmPassword: "",
        forgotConfirmPasswordText: mpMessage("enterprise.admin.mp.login.forgotConfirmPassword"),
        forgotDoneText: mpMessage("enterprise.admin.mp.login.forgotDone"),
        forgotFailedText: mpMessage("enterprise.admin.mp.login.forgotFailed"),
        forgotMismatchText: mpMessage("enterprise.admin.mp.login.forgotMismatch"),
        forgotNewPassword: "",
        forgotNewPasswordText: mpMessage("enterprise.admin.mp.login.forgotNewPassword"),
        forgotSentText: mpMessage("enterprise.admin.mp.login.forgotSent"),
        forgotSubmitText: mpMessage("enterprise.admin.mp.login.forgotSubmit"),
        forgotText: mpMessage("enterprise.admin.mp.login.forgot"),
        forgotTitle: mpMessage("enterprise.admin.mp.login.forgotTitle"),
        nodeId: "",
        organizationDescription: mpMessage("enterprise.admin.mp.login.organizationDescription"),
        organizationEmptyText: mpMessage("enterprise.admin.mp.login.organizationEmpty"),
        organizationSelectionRequired: false,
        organizationTitle: mpMessage("enterprise.admin.mp.login.organizationTitle"),
        organizations: [],
        overviewRows: buildOverviewRows(runtime),
        newPassword: "",
        confirmPassword: "",
        password: "",
        passwordPlaceholder: mpMessage("enterprise.admin.mp.login.password"),
        profileId: runtime.config.profileId,
        selectedOrganizationId: "",
        showAccountTypeChoices: true,
        submitText: mpMessage("enterprise.admin.mp.login.submit"),
        recoveryMode: false,
        recoveryNotice: "",
        resetCode: "",
        title: mpMessage(resolvedRoute.titleKey),
        uploadStatus: "idle",
        uploadText: "",
        wechatText: mpMessage("enterprise.admin.mp.login.wechat"),
      },
      onLoad(this: MpPageInstance) {
        // onShow always follows onLoad; the account-scope policy is loaded
        // there once so opening the login page does not read it twice.
        render(this);
      },
      onShow(this: MpPageInstance) {
        render(this);
        if (resolvedRoute.id === LOGIN_ROUTE_ID) {
          void loadAccountScopePolicy(this, runtime);
        }
        if (resolvedRoute.auth === "required" && !runtime.sessionService.isAuthenticated()) {
          runtime.navigation.reLaunch(ENTERPRISE_ADMIN_MP_LOGIN_PAGE_PATH);
          return;
        }
        if (resolvedRoute.id === FILES_ROUTE_ID && runtime.sessionService.isAuthenticated()) {
          void loadFiles(this, false);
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
      onSelectAccountType(this: MpPageInstance, event: MpNavigationEvent) {
        const accountType = event.currentTarget.dataset.accountType;
        if (this.data.busy || (accountType !== "enterprise" && accountType !== "personal")) return;
        if (accountType === "personal" && !this.data.allowPersonalLogin) return;
        if (accountType === "enterprise" && !this.data.showAccountTypeChoices && this.data.accountType !== "enterprise") return;
        this.setData({ accountType, errorText: "" });
      },
      onPasswordInput(this: MpPageInstance, event: { detail: { value: string } }) {
        this.setData({ password: event.detail.value });
      },
      onOpenForgotPassword(this: MpPageInstance) {
        if (this.data.busy) return;
        this.setData({
          errorText: "",
          recoveryMode: true,
          recoveryNotice: "",
          resetCode: "",
          forgotNewPassword: "",
          forgotConfirmPassword: "",
        });
      },
      onCloseForgotPassword(this: MpPageInstance) {
        if (this.data.busy) return;
        this.setData({ errorText: "", recoveryMode: false });
      },
      onResetCodeInput(this: MpPageInstance, event: { detail: { value: string } }) {
        this.setData({ resetCode: event.detail.value });
      },
      onForgotNewPasswordInput(this: MpPageInstance, event: { detail: { value: string } }) {
        this.setData({ forgotNewPassword: event.detail.value });
      },
      onForgotConfirmPasswordInput(this: MpPageInstance, event: { detail: { value: string } }) {
        this.setData({ forgotConfirmPassword: event.detail.value });
      },
      async onRequestResetCode(this: MpPageInstance) {
        if (this.data.busy || !this.data.account.trim()) return;
        this.setData({ busy: true, errorText: "", recoveryNotice: "" });
        try {
          await runtime.sessionService.requestPasswordReset(this.data.account);
          this.setData({ recoveryNotice: this.data.forgotSentText });
        } catch {
          this.setData({ errorText: this.data.forgotFailedText });
        } finally {
          this.setData({ busy: false });
        }
      },
      async onResetPassword(this: MpPageInstance) {
        if (this.data.busy) return;
        if (!this.data.resetCode.trim() || !this.data.forgotNewPassword) {
          this.setData({ errorText: this.data.forgotFailedText });
          return;
        }
        if (this.data.forgotNewPassword !== this.data.forgotConfirmPassword) {
          this.setData({ errorText: this.data.forgotMismatchText });
          return;
        }
        this.setData({ busy: true, errorText: "", recoveryNotice: "" });
        try {
          await runtime.sessionService.resetPassword({
            account: this.data.account,
            code: this.data.resetCode,
            confirmPassword: this.data.forgotConfirmPassword,
            newPassword: this.data.forgotNewPassword,
          });
          this.setData({
            errorText: "",
            password: "",
            recoveryMode: false,
            recoveryNotice: this.data.forgotDoneText,
            resetCode: "",
            forgotNewPassword: "",
            forgotConfirmPassword: "",
          });
        } catch {
          this.setData({ errorText: this.data.forgotFailedText });
        } finally {
          this.setData({ busy: false });
        }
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
      async onContinuePersonal(this: MpPageInstance) {
        if (this.data.busy || !this.data.organizationSelectionRequired || !this.data.allowPersonalLogin) {
          return;
        }
        this.setData({ busy: true, errorText: "" });
        try {
          await runtime.sessionService.continuePersonalLogin();
          this.setData({ authenticated: true, password: "" });
          runtime.navigation.reLaunch(ENTERPRISE_ADMIN_MP_HOME_PAGE_PATH);
        } catch (error: unknown) {
          if (isOrganizationLoginRequired(error)) {
            clearOrganizationSelection(this, runtime);
          }
          this.setData({
            errorText: mpMessage("enterprise.admin.mp.login.organizationSelectionFailed"),
          });
        } finally {
          this.setData({ busy: false });
        }
      },
      async onLogin(this: MpPageInstance) {
        if (this.data.busy || this.data.accountScopeUnavailable) return;
        clearOrganizationSelection(this, runtime);
        this.setData({ busy: true, errorText: "" });
        try {
          const result = await runtime.sessionService.login(
            this.data.account,
            this.data.password,
            this.data.accountType === "personal" ? "TENANT" : "ORGANIZATION",
          );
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
        if (this.data.busy || this.data.accountScopeUnavailable) return;
        clearOrganizationSelection(this, runtime);
        this.setData({ busy: true, errorText: "" });
        try {
          const result = await runtime.sessionService.loginWithWechatCode(
            this.data.accountType === "personal" ? "TENANT" : "ORGANIZATION",
          );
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
      onLoadFiles(this: MpPageInstance) {
        return loadFiles(this, false);
      },
      onLoadMoreFiles(this: MpPageInstance) {
        return loadFiles(this, true);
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
