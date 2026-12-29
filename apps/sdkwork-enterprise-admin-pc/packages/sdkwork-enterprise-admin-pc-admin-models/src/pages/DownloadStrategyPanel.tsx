import { useCallback, useEffect, useId, useMemo, useState } from 'react'
import { showErrorToast, showSuccessToast } from '@sdkwork/enterprise-admin-pc-core'
import type { ModelsPageMessages } from '../i18n/index.ts'
import {
  EnterpriseAdminModelGroupsServiceError,
  EnterpriseAdminModelGroupsValidationError,
  type EnterpriseAdminModelDownloadStrategy,
  type EnterpriseAdminModelGroupsService,
  type EnterpriseAdminUpstreamSupplier,
} from '../services/enterpriseAdminModelGroupsService.ts'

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
  if (reason instanceof EnterpriseAdminModelGroupsValidationError) return messages.validationFailed
  return messages.operationFailed
}

interface PreviewModel {
  readonly id: string
  readonly name: string
}

interface PreviewProvider {
  readonly id: string
  readonly name: string
  readonly models: readonly PreviewModel[]
}

function supplierLabel(supplier: EnterpriseAdminUpstreamSupplier): string {
  return supplier.displayName.trim().length > 0
    ? supplier.displayName
    : supplier.supplierName.trim().length > 0
      ? supplier.supplierName
      : supplier.supplierCode
}

function supplierPreviewModels(supplier: EnterpriseAdminUpstreamSupplier): readonly PreviewModel[] {
  const seen = new Set<string>()
  const models: PreviewModel[] = []
  for (const entry of supplier.modelWhitelist) {
    const vendorCode = entry.vendorCode.trim().toLowerCase()
    for (const rawModel of entry.models) {
      const model = rawModel.trim()
      if (model.length === 0) continue
      const id = model.includes('/') || vendorCode.length === 0 ? model : `${vendorCode}/${model}`
      if (seen.has(id)) continue
      seen.add(id)
      models.push({ id, name: model })
    }
  }
  return models
}

function buildPreviewProviders(
  suppliers: readonly EnterpriseAdminUpstreamSupplier[],
  strategy: EnterpriseAdminModelDownloadStrategy,
  messages: ModelsPageMessages,
  organizationId: string | undefined,
): readonly PreviewProvider[] {
  const enabled = suppliers
    .filter((supplier) => supplier.status === 'active')
    .sort((left, right) => left.sortOrder - right.sortOrder || left.id.localeCompare(right.id))
    .map((supplier) => ({
      supplier,
      models: supplierPreviewModels(supplier),
    }))
    .filter((entry) => entry.models.length > 0)
  if (strategy === 'per_upstream') {
    return enabled.map(({ supplier, models }) => ({
      id: supplier.supplierCode.trim() || supplier.id,
      name: supplierLabel(supplier),
      models,
    }))
  }
  if (enabled.length === 0) return []
  const merged = new Map<string, PreviewModel>()
  for (const { models } of enabled) {
    for (const model of models) {
      if (!merged.has(model.id)) merged.set(model.id, model)
    }
  }
  return [{
    id: organizationId?.trim() || 'organization',
    name: messages.downloadStrategyPreviewPoolName,
    models: [...merged.values()],
  }]
}

/**
 * Client download strategy tab: switches how the organization publishes its
 * enabled upstreams to BirdCoder (one organization-pool provider or one
 * provider per upstream) and previews the resulting model selector.
 */
export function DownloadStrategyPanel({
  service,
  messages,
  organizationId,
}: {
  readonly service: EnterpriseAdminModelGroupsService
  readonly messages: ModelsPageMessages
  readonly organizationId?: string
}) {
  const [strategy, setStrategy] = useState<EnterpriseAdminModelDownloadStrategy>('organization_pool')
  const [savedStrategy, setSavedStrategy] = useState<EnterpriseAdminModelDownloadStrategy>('organization_pool')
  const [suppliers, setSuppliers] = useState<readonly EnterpriseAdminUpstreamSupplier[]>([])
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
    ]).then(([settings, nextSuppliers]) => {
      if (!current || controller.signal.aborted) return
      setStrategy(settings.downloadStrategy)
      setSavedStrategy(settings.downloadStrategy)
      setSuppliers(nextSuppliers)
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
  }, [messages, revision, service])

  const previewProviders = useMemo(
    () => buildPreviewProviders(suppliers, strategy, messages, organizationId),
    [messages, organizationId, strategy, suppliers],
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
