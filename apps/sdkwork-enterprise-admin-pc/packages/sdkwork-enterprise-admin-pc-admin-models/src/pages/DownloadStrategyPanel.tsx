import { useCallback, useEffect, useId, useMemo, useState } from 'react'
import { showErrorToast, showSuccessToast } from '@sdkwork/enterprise-admin-pc-core'
import type { ModelsPageMessages } from '../i18n/index.ts'
import {
  ENTERPRISE_ADMIN_MAX_MODEL_PROVIDER_GROUP_NAMES,
  ENTERPRISE_ADMIN_ORGANIZATION_POOL_PROVIDER_KEY,
  EnterpriseAdminModelGroupsServiceError,
  EnterpriseAdminModelGroupsValidationError,
  type EnterpriseAdminModelDownloadStrategy,
  type EnterpriseAdminModelGroupsService,
  type EnterpriseAdminModelProviderGroupName,
  type EnterpriseAdminUpstreamAccount,
  type EnterpriseAdminUpstreamAccountGroup,
  type EnterpriseAdminUpstreamSupplier,
} from '../services/enterpriseAdminModelGroupsService.ts'
import {
  EnterpriseAdminModelsServiceError,
  EnterpriseAdminModelsValidationError,
  type EnterpriseAdminModelsService,
} from '../services/enterpriseAdminModelsService.ts'
import {
  buildModelProviderPreview,
  type ModelProviderPreviewCatalogModel,
} from '../services/modelProviderPreview.ts'

function formatMessage(template: string, values: Readonly<Record<string, string | number>>): string {
  return Object.entries(values).reduce((text, [key, value]) => text.replaceAll(`{${key}}`, String(value)), template)
}

function strategyFailureMessage(reason: unknown, messages: ModelsPageMessages): string {
  if (reason instanceof EnterpriseAdminModelGroupsServiceError) {
    const byCode: Readonly<Record<EnterpriseAdminModelGroupsServiceError['code'], string>> = {
      AUTH_REQUIRED: messages.authRequired,
      PERMISSION_DENIED: messages.permissionDenied,
      NOT_FOUND: messages.groupsNotFound,
      VALIDATION_FAILED: messages.validationFailed,
      CONFLICT: messages.groupsConflict,
      UPSTREAM_FAILED: messages.upstreamRequestFailed,
      NETWORK_FAILED: messages.networkFailed,
      TIMEOUT: messages.timeout,
      SERVER_FAILED: messages.serverFailed,
    }
    return byCode[reason.code]
  }
  if (reason instanceof EnterpriseAdminModelsServiceError) {
    const byCode: Readonly<Record<EnterpriseAdminModelsServiceError['code'], string>> = {
      AUTH_REQUIRED: messages.authRequired,
      PERMISSION_DENIED: messages.permissionDenied,
      NOT_FOUND: messages.notFound,
      VALIDATION_FAILED: messages.validationFailed,
      CONFLICT: messages.conflict,
      NETWORK_FAILED: messages.networkFailed,
      TIMEOUT: messages.timeout,
      SERVER_FAILED: messages.serverFailed,
    }
    return byCode[reason.code]
  }
  if (reason instanceof EnterpriseAdminModelGroupsValidationError) return messages.validationFailed
  if (reason instanceof EnterpriseAdminModelsValidationError) return messages.validationFailed
  return messages.operationFailed
}

interface GroupNameDraft {
  readonly displayName: string
  readonly enUs: string
  readonly zhCn: string
}

interface GroupNameDefinition {
  readonly providerKey: string
  readonly label: string
  readonly fallbackName: string
}

function supplierFallbackName(supplier: EnterpriseAdminUpstreamSupplier): string {
  return supplier.displayName.trim()
    || supplier.supplierName.trim()
    || supplier.supplierCode.trim()
    || supplier.id
}

function supplierProviderKey(supplier: EnterpriseAdminUpstreamSupplier): string {
  const code = supplier.supplierCode.trim().toLowerCase()
  return code.length > 0 ? code : `upstream-${supplier.id.toLowerCase()}`
}

function buildGroupDefinitions(
  suppliers: readonly EnterpriseAdminUpstreamSupplier[],
  messages: ModelsPageMessages,
): readonly GroupNameDefinition[] {
  const definitions: GroupNameDefinition[] = [{
    providerKey: ENTERPRISE_ADMIN_ORGANIZATION_POOL_PROVIDER_KEY,
    label: messages.downloadStrategyPoolGroupTitle,
    fallbackName: messages.downloadStrategyPreviewPoolName,
  }];
  const seen = new Set<string>([ENTERPRISE_ADMIN_ORGANIZATION_POOL_PROVIDER_KEY]);
  const sorted = [...suppliers].sort((left, right) => (
    left.sortOrder - right.sortOrder || left.id.localeCompare(right.id)
  ));
  for (const supplier of sorted) {
    if (supplier.status !== 'active') continue;
    const providerKey = supplierProviderKey(supplier);
    if (seen.has(providerKey)) continue;
    seen.add(providerKey);
    definitions.push({
      providerKey,
      label: supplierFallbackName(supplier),
      fallbackName: supplierFallbackName(supplier),
    });
    if (definitions.length >= ENTERPRISE_ADMIN_MAX_MODEL_PROVIDER_GROUP_NAMES) break;
  }
  return definitions;
}

function savedOverridesMap(
  groups: readonly EnterpriseAdminModelProviderGroupName[],
): ReadonlyMap<string, EnterpriseAdminModelProviderGroupName> {
  return new Map(groups.map((group) => [group.providerKey.trim().toLowerCase(), group]));
}

function localeValue(
  group: EnterpriseAdminModelProviderGroupName | undefined,
  locale: string,
): string {
  if (group === undefined) return '';
  const match = Object.entries(group.displayNameI18n)
    .find(([key]) => key.toLowerCase() === locale.toLowerCase());
  return match?.[1] ?? '';
}

function createGroupDrafts(
  definitions: readonly GroupNameDefinition[],
  overrides: ReadonlyMap<string, EnterpriseAdminModelProviderGroupName>,
): Record<string, GroupNameDraft> {
  const drafts: Record<string, GroupNameDraft> = {};
  for (const definition of definitions) {
    const override = overrides.get(definition.providerKey);
    drafts[definition.providerKey] = {
      displayName: override?.displayName ?? definition.fallbackName,
      enUs: localeValue(override, 'en-US'),
      zhCn: localeValue(override, 'zh-CN'),
    };
  }
  return drafts;
}

function buildLiveGroupNames(
  definitions: readonly GroupNameDefinition[],
  drafts: Readonly<Record<string, GroupNameDraft>>,
): readonly EnterpriseAdminModelProviderGroupName[] {
  const result: EnterpriseAdminModelProviderGroupName[] = [];
  for (const definition of definitions) {
    const draft = drafts[definition.providerKey] ?? {
      displayName: definition.fallbackName,
      enUs: '',
      zhCn: '',
    };
    const displayNameI18n: Record<string, string> = {};
    const enUs = draft.enUs.trim();
    const zhCn = draft.zhCn.trim();
    if (enUs.length > 0) displayNameI18n['en-US'] = enUs;
    if (zhCn.length > 0) displayNameI18n['zh-CN'] = zhCn;
    result.push({
      providerKey: definition.providerKey,
      displayName: draft.displayName.trim() || definition.fallbackName,
      displayNameI18n,
    });
  }
  return result;
}

function buildGroupsCommand(
  definitions: readonly GroupNameDefinition[],
  drafts: Readonly<Record<string, GroupNameDraft>>,
  saved: ReadonlyMap<string, EnterpriseAdminModelProviderGroupName>,
): readonly EnterpriseAdminModelProviderGroupName[] | null {
  const result: EnterpriseAdminModelProviderGroupName[] = [];
  const includedKeys = new Set<string>();
  for (const definition of definitions) {
    const draft = drafts[definition.providerKey];
    if (draft === undefined) continue;
    const displayName = draft.displayName.trim();
    const enUs = draft.enUs.trim();
    const zhCn = draft.zhCn.trim();
    if (displayName.length === 0
      || displayName.length > 128
      || enUs.length > 128
      || zhCn.length > 128) {
      return null;
    }
    const existing = saved.get(definition.providerKey);
    const displayNameI18n: Record<string, string> = {};
    for (const [locale, text] of Object.entries(existing?.displayNameI18n ?? {})) {
      if (locale.toLowerCase() !== 'en-us' && locale.toLowerCase() !== 'zh-cn') {
        displayNameI18n[locale] = text;
      }
    }
    if (enUs.length > 0) displayNameI18n['en-US'] = enUs;
    if (zhCn.length > 0) displayNameI18n['zh-CN'] = zhCn;
    const unchangedDefault = displayName === definition.fallbackName
      && enUs.length === 0
      && zhCn.length === 0
      && Object.keys(displayNameI18n).length === 0;
    if (unchangedDefault) continue;
    result.push({ providerKey: definition.providerKey, displayName, displayNameI18n });
    includedKeys.add(definition.providerKey);
  }
  for (const [providerKey, override] of saved) {
    if (includedKeys.has(providerKey)) continue;
    if (definitions.some((definition) => definition.providerKey === providerKey)) continue;
    result.push(override);
  }
  if (result.length > ENTERPRISE_ADMIN_MAX_MODEL_PROVIDER_GROUP_NAMES) return null;
  return result;
}

/**
 * Client download strategy tab: switches how the organization publishes its
 * enabled upstreams to BirdCoder (one organization-pool provider or one
 * provider per upstream), customizes each client model-group display name
 * (with base and localized names), and previews the resulting model selector.
 *
 * The preview mirrors the Cloud Router app-api provider projection: it reads
 * the organization's accounts, groups and published model catalog in addition
 * to its suppliers so the allow-list → group/member declaration → vendor
 * catalog fallback (with deny-list filtering) matches what the client downloads.
 */
export function DownloadStrategyPanel({
  service,
  modelsService,
  messages,
  organizationId,
}: {
  readonly service: EnterpriseAdminModelGroupsService
  readonly modelsService: EnterpriseAdminModelsService
  readonly messages: ModelsPageMessages
  readonly organizationId?: string
}) {
  const [strategy, setStrategy] = useState<EnterpriseAdminModelDownloadStrategy>('organization_pool')
  const [savedStrategy, setSavedStrategy] = useState<EnterpriseAdminModelDownloadStrategy>('organization_pool')
  const [suppliers, setSuppliers] = useState<readonly EnterpriseAdminUpstreamSupplier[]>([])
  const [accounts, setAccounts] = useState<readonly EnterpriseAdminUpstreamAccount[]>([])
  const [groups, setGroups] = useState<readonly EnterpriseAdminUpstreamAccountGroup[]>([])
  const [catalog, setCatalog] = useState<readonly ModelProviderPreviewCatalogModel[]>([])
  const [savedGroupNames, setSavedGroupNames] = useState<readonly EnterpriseAdminModelProviderGroupName[]>([])
  const [groupDrafts, setGroupDrafts] = useState<Readonly<Record<string, GroupNameDraft>>>({})
  const [groupsDirty, setGroupsDirty] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [revision, setRevision] = useState(0)
  const strategyGroupName = useId()
  const groupFieldPrefix = useId()
  const refresh = useCallback((): void => setRevision((value) => value + 1), [])

  useEffect(() => {
    const controller = new AbortController()
    let current = true
    setLoading(true)
    setLoadError(null)
    setFormError(null)
    Promise.all([
      service.getModelProviderSettings(controller.signal),
      (async (): Promise<readonly EnterpriseAdminUpstreamSupplier[]> => {
        const collected: EnterpriseAdminUpstreamSupplier[] = []
        for (let page = 1; page <= 5; page += 1) {
          const result = await service.listSuppliers({ page, pageSize: 200, signal: controller.signal })
          collected.push(...result.items)
          if (result.items.length === 0 || collected.length >= result.total) break
        }
        return collected
      })(),
      (async (): Promise<readonly EnterpriseAdminUpstreamAccount[]> => {
        const collected: EnterpriseAdminUpstreamAccount[] = []
        for (let page = 1; page <= 10; page += 1) {
          const result = await service.listAccounts({ page, pageSize: 200, signal: controller.signal })
          collected.push(...result.items)
          if (result.items.length === 0 || collected.length >= result.total) break
        }
        return collected
      })(),
      (async (): Promise<readonly EnterpriseAdminUpstreamAccountGroup[]> => {
        const collected: EnterpriseAdminUpstreamAccountGroup[] = []
        for (let page = 1; page <= 10; page += 1) {
          const result = await service.listAccountGroups({ page, pageSize: 200, signal: controller.signal })
          collected.push(...result.items)
          if (result.items.length === 0 || collected.length >= result.total) break
        }
        return collected
      })(),
      (async (): Promise<readonly ModelProviderPreviewCatalogModel[]> => {
        const collected: ModelProviderPreviewCatalogModel[] = []
        for (let page = 1; page <= 10; page += 1) {
          const result = await modelsService.listModels({ page, pageSize: 200, signal: controller.signal })
          for (const model of result.items) {
            collected.push({
              vendorCode: model.vendorCode,
              model: model.model,
              displayName: model.displayName.trim().length > 0 ? model.displayName : model.name,
            })
          }
          if (result.items.length === 0 || collected.length >= result.total) break
        }
        return collected
      })(),
    ]).then(([settings, nextSuppliers, nextAccounts, nextGroups, nextCatalog]) => {
      if (!current || controller.signal.aborted) return
      setStrategy(settings.downloadStrategy)
      setSavedStrategy(settings.downloadStrategy)
      setSuppliers(nextSuppliers)
      setAccounts(nextAccounts)
      setGroups(nextGroups)
      setCatalog(nextCatalog)
      setSavedGroupNames(settings.groups)
      setGroupDrafts(createGroupDrafts(
        buildGroupDefinitions(nextSuppliers, messages),
        savedOverridesMap(settings.groups),
      ))
      setGroupsDirty(false)
      setFormError(null)
      setLoading(false)
    }).catch((reason: unknown) => {
      if (!current || controller.signal.aborted) return
      setLoadError(strategyFailureMessage(reason, messages))
      setLoading(false)
    })
    return () => {
      current = false
      controller.abort()
    }
  }, [messages, modelsService, revision, service])

  const groupDefinitions = useMemo(
    () => buildGroupDefinitions(suppliers, messages),
    [messages, suppliers],
  )
  const savedByName = useMemo(
    () => savedOverridesMap(savedGroupNames),
    [savedGroupNames],
  )
  const previewGroupNames = useMemo(
    () => buildLiveGroupNames(groupDefinitions, groupDrafts),
    [groupDefinitions, groupDrafts],
  )

  const previewProviders = useMemo(
    () => buildModelProviderPreview({
      strategy,
      suppliers,
      accounts,
      groups,
      catalog,
      poolId: organizationId?.trim() || 'organization',
      poolName: messages.downloadStrategyPreviewPoolName,
      groupNames: previewGroupNames,
      locale: messages.locale,
    }),
    [
      accounts,
      catalog,
      groups,
      messages.downloadStrategyPreviewPoolName,
      messages.locale,
      organizationId,
      previewGroupNames,
      strategy,
      suppliers,
    ],
  )
  const previewModels = useMemo(
    () => previewProviders.flatMap((provider) => provider.models),
    [previewProviders],
  )

  const updateDraft = (providerKey: string, field: keyof GroupNameDraft, value: string): void => {
    setGroupDrafts((current) => {
      const definition = groupDefinitions.find((item) => item.providerKey === providerKey)
      const existing = current[providerKey] ?? {
        displayName: savedByName.get(providerKey)?.displayName ?? definition?.fallbackName ?? '',
        enUs: localeValue(savedByName.get(providerKey), 'en-US'),
        zhCn: localeValue(savedByName.get(providerKey), 'zh-CN'),
      }
      return { ...current, [providerKey]: { ...existing, [field]: value } }
    })
    setGroupsDirty(true)
    setFormError(null)
  }

  const saveStrategy = async (): Promise<void> => {
    if (saving || loading) return
    const commandGroups = buildGroupsCommand(groupDefinitions, groupDrafts, savedByName)
    if (commandGroups === null) {
      setFormError(messages.downloadStrategyGroupNameInvalid)
      return
    }
    setFormError(null)
    setSaving(true)
    try {
      const saved = await service.updateModelProviderSettings(strategy, commandGroups)
      setStrategy(saved.downloadStrategy)
      setSavedStrategy(saved.downloadStrategy)
      setSavedGroupNames(saved.groups)
      setGroupDrafts(createGroupDrafts(groupDefinitions, savedOverridesMap(saved.groups)))
      setGroupsDirty(false)
      showSuccessToast(messages.downloadStrategySaved)
    } catch (reason) {
      showErrorToast(messages.downloadStrategyError, strategyFailureMessage(reason, messages))
    } finally {
      setSaving(false)
    }
  }

  if (loading) {
    return (
      <section className="ea-panel ea-table-panel">
        <div className="ea-table-state" role="status">
          <span className="ea-loading-dot" /> {messages.downloadStrategyLoading}
        </div>
      </section>
    )
  }

  if (loadError !== null) {
    return (
      <section className="ea-panel ea-table-panel">
        <div className="ea-table-state" role="alert">
          <strong>{messages.downloadStrategyLoadFailed}</strong>
          <p>{loadError}</p>
          <button className="ea-button" type="button" onClick={refresh}>{messages.retry}</button>
        </div>
      </section>
    )
  }

  const options: readonly {
    readonly value: EnterpriseAdminModelDownloadStrategy
    readonly title: string
    readonly description: string
    readonly defaultBadge: boolean
  }[] = [
    {
      value: 'organization_pool',
      title: messages.downloadStrategyOrganizationPool,
      description: messages.downloadStrategyOrganizationPoolDescription,
      defaultBadge: true,
    },
    {
      value: 'per_upstream',
      title: messages.downloadStrategyPerUpstream,
      description: messages.downloadStrategyPerUpstreamDescription,
      defaultBadge: false,
    },
  ]
  const dirty = strategy !== savedStrategy || groupsDirty

  return (
    <section className="ea-panel ea-table-panel ea-download-strategy">
      <div className="ea-download-strategy-header">
        <div>
          <h3>{messages.downloadStrategyTitle}</h3>
          <p className="ea-muted">{messages.downloadStrategyHint}</p>
        </div>
        <button
          className="ea-button is-primary"
          type="button"
          disabled={saving || !dirty}
          onClick={() => void saveStrategy()}
        >
          {saving ? messages.saving : messages.save}
        </button>
      </div>
      <div className="ea-download-strategy-layout">
        <div className="ea-download-strategy-controls">
          <fieldset className="ea-download-strategy-options" aria-label={messages.downloadStrategyAriaLabel}>
            {options.map((option) => {
              const selected = strategy === option.value
              return (
                <label
                  key={option.value}
                  className={`ea-download-strategy-option${selected ? ' is-selected' : ''}`}
                >
                  <input
                    type="radio"
                    name={strategyGroupName}
                    value={option.value}
                    checked={selected}
                    onChange={() => setStrategy(option.value)}
                  />
                  <span className="ea-download-strategy-option-body">
                    <strong>
                      {option.title}
                      {option.defaultBadge ? (
                        <span className="ea-download-strategy-badge">{messages.downloadStrategyDefaultBadge}</span>
                      ) : null}
                    </strong>
                    <span className="ea-muted">{option.description}</span>
                  </span>
                </label>
              )
            })}
          </fieldset>
          <div className="ea-download-strategy-group-names">
            <div className="ea-download-strategy-group-names-head">
              <strong>{messages.downloadStrategyGroupNamesTitle}</strong>
              <p className="ea-muted">{messages.downloadStrategyGroupNamesHint}</p>
            </div>
            <div className="ea-download-strategy-group-list">
              {groupDefinitions.map((definition) => {
                const draft = groupDrafts[definition.providerKey] ?? {
                  displayName: definition.fallbackName,
                  enUs: '',
                  zhCn: '',
                }
                const fieldId = `${groupFieldPrefix}-${definition.providerKey}`
                return (
                  <div className="ea-download-strategy-group-card" key={definition.providerKey}>
                    <div className="ea-download-strategy-group-head">
                      <strong>{definition.label} · {definition.providerKey}</strong>
                    </div>
                    <div className="ea-download-strategy-group-fields">
                      <label className="ea-download-strategy-field" htmlFor={`${fieldId}-display`}>
                        <span>{messages.downloadStrategyGroupNameDefault}</span>
                        <input
                          id={`${fieldId}-display`}
                          type="text"
                          maxLength={128}
                          value={draft.displayName}
                          placeholder={formatMessage(messages.downloadStrategyGroupNamePlaceholder, {
                            name: definition.fallbackName,
                          })}
                          aria-label={formatMessage(messages.downloadStrategyGroupNameAria, {
                            group: definition.label,
                          })}
                          onChange={(event) => updateDraft(definition.providerKey, 'displayName', event.target.value)}
                        />
                      </label>
                      <label className="ea-download-strategy-field" htmlFor={`${fieldId}-en`}>
                        <span>{messages.downloadStrategyGroupNameEnUs}</span>
                        <input
                          id={`${fieldId}-en`}
                          type="text"
                          maxLength={128}
                          value={draft.enUs}
                          placeholder={definition.fallbackName}
                          aria-label={formatMessage(messages.downloadStrategyGroupNameLocaleAria, {
                            locale: 'en-US',
                            group: definition.label,
                          })}
                          onChange={(event) => updateDraft(definition.providerKey, 'enUs', event.target.value)}
                        />
                      </label>
                      <label className="ea-download-strategy-field" htmlFor={`${fieldId}-zh`}>
                        <span>{messages.downloadStrategyGroupNameZhCn}</span>
                        <input
                          id={`${fieldId}-zh`}
                          type="text"
                          maxLength={128}
                          value={draft.zhCn}
                          placeholder={definition.fallbackName}
                          aria-label={formatMessage(messages.downloadStrategyGroupNameLocaleAria, {
                            locale: 'zh-CN',
                            group: definition.label,
                          })}
                          onChange={(event) => updateDraft(definition.providerKey, 'zhCn', event.target.value)}
                        />
                      </label>
                    </div>
                  </div>
                )
              })}
            </div>
            {formError !== null ? (
              <p className="ea-download-strategy-error" role="alert">{formError}</p>
            ) : null}
          </div>
        </div>
        <aside
          className="ea-download-strategy-preview"
          aria-label={messages.downloadStrategyPreviewTitle}
        >
          <div className="ea-download-strategy-preview-head">
            <strong>{messages.downloadStrategyPreviewTitle}</strong>
            <p className="ea-muted">{messages.downloadStrategyPreviewHint}</p>
          </div>
          <div className="ea-model-selector-preview">
            <div className="ea-model-selector-trigger">
              <span>{messages.downloadStrategyPreviewChooseModel}</span>
              <strong>
                {previewModels[0]?.name ?? messages.downloadStrategyPreviewModel}
              </strong>
            </div>
            <div className="ea-model-selector-menu">
              <div className="ea-model-selector-menu-label">{messages.downloadStrategyPreviewModel}</div>
              {previewProviders.length === 0 ? (
                <p className="ea-model-selector-empty">{messages.downloadStrategyPreviewEmpty}</p>
              ) : previewProviders.map((provider, providerIndex) => (
                <div key={provider.id} className="ea-model-selector-group">
                  <div className="ea-model-selector-group-head">
                    <strong>{provider.name}</strong>
                    <small>
                      {formatMessage(messages.downloadStrategyPreviewModelCount, {
                        count: provider.models.length,
                      })}
                    </small>
                  </div>
                  <div className="ea-model-selector-meta">
                    {strategy === 'organization_pool'
                      ? `${formatMessage(messages.downloadStrategyPreviewProviderId, {
                          id: organizationId?.trim() || 'organization',
                        })} · ${messages.downloadStrategyPreviewNoUpstreamBinding}`
                      : messages.downloadStrategyPreviewPerUpstreamHint}
                  </div>
                  <ul className="ea-model-selector-list">
                    {provider.models.map((model, modelIndex) => {
                      const current = providerIndex === 0 && modelIndex === 0
                      return (
                        <li key={model.id} className={current ? 'is-current' : undefined}>
                          <span>{model.name}</span>
                          {current ? <small>{messages.downloadStrategyPreviewCurrent}</small> : null}
                        </li>
                      )
                    })}
                  </ul>
                </div>
              ))}
            </div>
          </div>
        </aside>
      </div>
    </section>
  )
}
