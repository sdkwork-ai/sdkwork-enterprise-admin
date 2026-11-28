import type { ConsolePort, ConsoleSettingValue } from '@sdkwork/enterprise-admin-pc-core';
import type { EnterpriseAdminPreferencesApi } from './enterpriseAdminSettingsService.ts';
import { createEnterpriseAdminSettingsService } from './enterpriseAdminSettingsService.ts';

export function createEnterpriseAdminSettingsConsolePort(
  delegate: ConsolePort,
  preferencesApi: EnterpriseAdminPreferencesApi,
): ConsolePort {
  const settings = createEnterpriseAdminSettingsService(preferencesApi);
  return {
    list: (query) => delegate.list(query),
    create: (collectionId, values) => delegate.create(collectionId, values),
    update: (record, values) => delegate.update(record, values),
    remove: (collectionId, ids) => delegate.remove(collectionId, ids),
    async readSettings() {
      const preferences = await settings.retrieve();
      return {
        values: Object.fromEntries(
          Object.entries(preferences.values).map(([key, value]) => [key, toConsoleSettingValue(value)]),
        ),
      };
    },
    async saveSettings(values) {
      const preferences = await settings.save(values);
      return {
        values: Object.fromEntries(
          Object.entries(preferences.values).map(([key, value]) => [key, toConsoleSettingValue(value)]),
        ),
      };
    },
    describeCollection: (collectionId) => delegate.describeCollection?.(collectionId),
  };
}

function toConsoleSettingValue(value: string | number | boolean | string[]): ConsoleSettingValue {
  return Array.isArray(value) ? [...value] : value;
}
