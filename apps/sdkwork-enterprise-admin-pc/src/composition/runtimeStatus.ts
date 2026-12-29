import type { ConsoleLocale, EnterpriseAdminRuntimeStatus } from '@sdkwork/enterprise-admin-pc-core';
import { appRuntimeZhCn } from '../i18n/zh-CN/enterprise/app/runtime.js';
import { appRuntimeEnUs } from '../i18n/en-US/enterprise/app/runtime.js';

export function localizeEnterpriseAdminRuntimeStatus(
  runtime: EnterpriseAdminRuntimeStatus,
  locale: ConsoleLocale,
): EnterpriseAdminRuntimeStatus {
  const messages = locale === 'zh-CN' ? appRuntimeZhCn : appRuntimeEnUs;
  const details: Readonly<Record<string, readonly [string, string]>> = {
    iam: [messages.iamConfigured, messages.iamUnconfigured],
    'iam-backend': [messages.iamBackendConfigured, messages.iamBackendUnconfigured],
    'agents-backend': [messages.agentsBackendConfigured, messages.agentsBackendUnconfigured],
    'models-backend': [messages.modelsBackendConfigured, messages.modelsBackendUnconfigured],
    'skills-backend': [messages.skillsBackendConfigured, messages.skillsBackendUnconfigured],
    'plugins-backend': [messages.pluginsBackendConfigured, messages.pluginsBackendUnconfigured],
    'mcp-backend': [messages.mcpBackendConfigured, messages.mcpBackendUnconfigured],
    'prompts-backend': [messages.promptsBackendConfigured, messages.promptsBackendUnconfigured],
    'appstore-backend': [messages.appstoreBackendConfigured, messages.appstoreBackendUnconfigured],
    'log-backend': [messages.logBackendConfigured, messages.logBackendUnconfigured],
    messaging: [messages.messagingConfigured, messages.messagingUnconfigured],
    'settings-backend': [messages.settingsBackendConfigured, messages.settingsBackendUnconfigured],
    appbase: [messages.appbaseConfigured, messages.appbaseUnconfigured],
    drive: [messages.driveConfigured, messages.driveUnconfigured],
  };
  return {
    ...runtime,
    components: runtime.components.map((component) => {
      const detail = details[component.id];
      if (detail === undefined) return component;
      return { ...component, detail: component.availability === 'ready' ? detail[0] : detail[1] };
    }),
  };
}
