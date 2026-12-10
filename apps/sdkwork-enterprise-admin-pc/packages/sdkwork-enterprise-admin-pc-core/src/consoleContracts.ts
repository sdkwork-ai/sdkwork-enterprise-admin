export type ConsoleRecordStatus = 'unknown' | 'active' | 'inactive' | 'pending' | 'error' | 'expired';

export type ConsoleCollectionId =
  | 'accounts'
  | 'roles'
  | 'seat-members'
  | 'models'
  | 'playbooks'
  | 'skills'
  | 'suites'
  | 'experts'
  | 'instructions'
  | 'connectors'
  | 'buddy-apps'
  | 'agents'
  | 'usage'
  | 'admin-logs'
  | 'conversation-logs'
  | 'applications'
  | 'orders';

export interface ConsoleRecord {
  readonly id: string;
  readonly title: string;
  readonly subtitle: string;
  readonly status: ConsoleRecordStatus;
  readonly category: string;
  readonly owner: string;
  readonly meta: readonly string[];
  readonly updatedAt: string;
}

export interface ConsoleListQuery {
  readonly collectionId: ConsoleCollectionId;
  readonly keyword: string;
  readonly status: ConsoleRecordStatus | 'all';
  readonly category: string;
  readonly page: number;
  readonly pageSize: number;
}

export interface ConsoleListResult {
  readonly items: readonly ConsoleRecord[];
  readonly total: number;
  readonly page: number;
  readonly pageSize: number;
}

export type ConsoleSettingValue = string | number | boolean | readonly string[];

export interface ConsoleSettings {
  readonly values: Readonly<Record<string, ConsoleSettingValue>>;
}

export interface ConsoleCollectionCapabilities {
  readonly source: 'preview' | 'backend';
  readonly canCreate: boolean;
  readonly canUpdate: boolean;
  readonly canRemove: boolean;
  readonly canSearch: boolean;
  readonly canFilterStatus: boolean;
  readonly canFilterCategory: boolean;
}

export interface ConsolePort {
  list(query: ConsoleListQuery): Promise<ConsoleListResult>;
  create(collectionId: ConsoleCollectionId, values: Readonly<Record<string, string>>): Promise<ConsoleRecord>;
  update(record: ConsoleRecord, values?: Readonly<Record<string, string>>): Promise<ConsoleRecord>;
  remove(collectionId: ConsoleCollectionId, ids: readonly string[]): Promise<void>;
  readSettings(): Promise<ConsoleSettings>;
  saveSettings(values: Readonly<Record<string, ConsoleSettingValue>>): Promise<ConsoleSettings>;
  describeCollection?(collectionId: ConsoleCollectionId): ConsoleCollectionCapabilities | undefined;
}

export interface ConsoleField {
  readonly id: string;
  readonly label: string;
  readonly type: 'text' | 'email' | 'url' | 'password' | 'textarea' | 'select' | 'switch';
  readonly description?: string;
  readonly placeholder?: string;
  readonly required?: boolean;
  readonly options?: readonly { readonly value: string; readonly label: string }[];
  readonly defaultValue: ConsoleSettingValue;
  /**
   * Evidence for what saving changes. `verified` requires a runtime consumer
   * and integration coverage; `profile` is display/reference data. Absent
   * means no enforcement consumer has been verified in this delivery.
   */
  readonly runtimeEffect?: 'verified' | 'unverified' | 'profile';
}

export interface ConsoleSettingsSection {
  readonly id: string;
  readonly title: string;
  readonly description: string;
  readonly fields: readonly ConsoleField[];
}

export interface ConsoleColumn {
  readonly id: 'title' | 'category' | 'owner' | 'status' | 'meta' | 'updatedAt';
  readonly label: string;
  readonly width?: string;
}

export interface ConsoleCollectionDefinition {
  readonly id: ConsoleCollectionId;
  readonly title: string;
  readonly description: string;
  readonly singularName: string;
  readonly createLabel: string;
  readonly categories: readonly string[];
  readonly columns: readonly ConsoleColumn[];
  readonly fields: readonly ConsoleField[];
}
