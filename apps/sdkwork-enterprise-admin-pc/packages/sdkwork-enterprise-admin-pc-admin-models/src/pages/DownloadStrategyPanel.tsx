import { useCallback, useEffect, useId, useMemo, useState } from 'react'
import { showErrorToast, showSuccessToast } from '@sdkwork/enterprise-admin-pc-core'
import type { ModelsPageMessages } from '../i18n/index.ts'
import {
  EnterpriseAdminModelGroupsServiceError,
  EnterpriseAdminModelGroupsValidationError,
  type EnterpriseAdminModelDownloadStrategy,
  type EnterpriseAdminModelGroupsService,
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

/**
 * Client download strategy tab: switches how the organization publishes its
 * enabled upstreams to BirdCoder (one organization-pool provider or one
 * provider per upstream) and previews the resulting model selector.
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
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [revision, setRevision] = useState(0)
  const strategyGroupName = useId()
  const refresh = useCallback((): void => setRevision((value) => value + 1), [])

  useEffect(() => {
    const controller = new AbortController()
    let current = true
    setLoading(true)
    setLoadError(null)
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

  const previewProviders = useMemo(
    () => buildModelProviderPreview({
      strategy,
      suppliers,
      accounts,
      groups,
      catalog,
      poolId: organizationId?.trim() || 'organization',
      poolName: messages.downloadStrategyPreviewPoolName,
    }),
    [accounts, catalog, groups, messages.downloadStrategyPreviewPoolName, organizationId, strategy, suppliers],
  )
  const previewModels = useMemo(
    () => previewProviders.flatMap((provider) => provider.models),
    [previewProviders],
  )

  const saveStrategy = async (): Promise<void> => {
    if (saving || loading) return
    setSaving(true)
    try {
      const saved = await service.updateModelProviderSettings(strategy)
      setStrategy(saved.downloadStrategy)
      setSavedStrategy(saved.downloadStrategy)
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
          disabled={saving || strategy === savedStrategy}
          onClick={() => void saveStrategy()}
        >
          {saving ? messages.saving : messages.save}
        </button>
      </div>
      <div className="ea-download-strategy-layout">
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
                    {provider.models.slice(0, 6).map((model, modelIndex) => {
                      const current = providerIndex === 0 && modelIndex === 0
                      return (
                        <li key={model.id} className={current ? 'is-current' : undefined}>
                          <span>{model.name}</span>
                          {current ? <small>{messages.downloadStrategyPreviewCurrent}</small> : null}
                        </li>
                      )
                    })}
                    {provider.models.length > 6 ? (
                      <li className="ea-model-selector-more">+{provider.models.length - 6}</li>
                    ) : null}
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
