import { useCallback, useEffect, useMemo, useState } from 'react'
import { showErrorToast, showSuccessToast } from '@sdkwork/enterprise-admin-pc-core'
import type { ModelsPageMessages } from '../i18n/index.ts'
import {
  EnterpriseAdminModelGroupsServiceError,
  EnterpriseAdminModelGroupsValidationError,
  type EnterpriseAdminModelGroupsService,
  type EnterpriseAdminUpstreamAccount,
  type EnterpriseAdminUpstreamSupplier,
} from '../services/enterpriseAdminModelGroupsService.ts'
import { formatModelEntryLines, parseModelEntryLines } from '../services/modelEntryLines.ts'

type RowAction = 'toggle' | 'discover' | 'save'

function formatMessage(template: string, values: Readonly<Record<string, string | number>>): string {
  return Object.entries(values).reduce((text, [key, value]) => text.replaceAll(`{${key}}`, String(value)), template)
}

function failureMessage(reason: unknown, messages: ModelsPageMessages): string {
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

function protocolLabel(protocolCode: EnterpriseAdminUpstreamSupplier['protocols'][number]['protocolCode']): string {
  switch (protocolCode) {
    case 'openai_chat_completions':
      return 'OpenAI Chat Completions'
    case 'openai_responses':
      return 'OpenAI Responses'
    case 'anthropic_messages':
      return 'Anthropic Messages'
  }
}

function supplierLabel(supplier: EnterpriseAdminUpstreamSupplier): string {
  return supplier.displayName.trim().length > 0 ? supplier.displayName : supplier.supplierName
}

/**
 * Model system workspace: lists the organization's upstream suppliers,
 * enables or disables each upstream provider, loads its models from the
 * upstream `/v1/models` catalog, and saves the selected vendor/model
 * allow-list that the client app-api publishes as local provider routes.
 */
export function ModelSystemPanel({
  service,
  messages,
}: {
  readonly service: EnterpriseAdminModelGroupsService
  readonly messages: ModelsPageMessages
}) {
  const [suppliers, setSuppliers] = useState<readonly EnterpriseAdminUpstreamSupplier[]>([])
  const [accounts, setAccounts] = useState<readonly EnterpriseAdminUpstreamAccount[]>([])
  const [drafts, setDrafts] = useState<Readonly<Record<string, string>>>({})
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [revision, setRevision] = useState(0)
  const [busy, setBusy] = useState<{ readonly id: string; readonly action: RowAction } | null>(null)
  const [rowErrors, setRowErrors] = useState<Readonly<Record<string, string>>>({})
  const refresh = useCallback((): void => setRevision((value) => value + 1), [])

  useEffect(() => {
    const controller = new AbortController()
    let current = true
    setLoading(true)
    setLoadError(null)
    void (async () => {
      const nextSuppliers: EnterpriseAdminUpstreamSupplier[] = []
      for (let page = 1; page <= 5; page += 1) {
        const result = await service.listSuppliers({ page, pageSize: 200, signal: controller.signal })
        nextSuppliers.push(...result.items)
        if (result.items.length === 0 || nextSuppliers.length >= result.total) break
      }
      const nextAccounts: EnterpriseAdminUpstreamAccount[] = []
      for (let page = 1; page <= 10; page += 1) {
        const result = await service.listAccounts({ page, pageSize: 200, signal: controller.signal })
        nextAccounts.push(...result.items)
        if (result.items.length === 0 || nextAccounts.length >= result.total) break
      }
      return { nextSuppliers, nextAccounts }
    })().then(({ nextSuppliers, nextAccounts }) => {
      if (!current || controller.signal.aborted) return
      setSuppliers(nextSuppliers)
      setAccounts(nextAccounts)
      setDrafts(Object.fromEntries(nextSuppliers.map((supplier) => [
        supplier.id,
        formatModelEntryLines(supplier.modelWhitelist),
      ])))
      setLoading(false)
    }).catch((reason: unknown) => {
      if (!current || controller.signal.aborted) return
      setLoadError(failureMessage(reason, messages))
      setLoading(false)
    })
    return () => {
      current = false
      controller.abort()
    }
  }, [messages, revision, service])

  const activeAccountBySupplier = useMemo(() => {
    const map = new Map<string, EnterpriseAdminUpstreamAccount>()
    for (const account of accounts) {
      if (account.status !== 'active' || map.has(account.supplierId)) continue
      map.set(account.supplierId, account)
    }
    return map
  }, [accounts])

  const setRowError = (id: string, message: string | null): void => {
    setRowErrors((previous) => {
      const next = { ...previous }
      if (message === null) delete next[id]
      else next[id] = message
      return next
    })
  }

  const toggleSupplier = async (supplier: EnterpriseAdminUpstreamSupplier): Promise<void> => {
    if (busy !== null) return
    setBusy({ id: supplier.id, action: 'toggle' })
    setRowError(supplier.id, null)
    try {
      await service.updateSupplier(supplier.id, supplier.version, {
        status: supplier.status === 'active' ? 'inactive' : 'active',
      })
      showSuccessToast(messages.modelSystemStatusUpdated)
      refresh()
    } catch (reason) {
      const message = failureMessage(reason, messages)
      setRowError(supplier.id, message)
      showErrorToast(messages.operationFailed, message)
    } finally {
      setBusy(null)
    }
  }

  const discoverSupplierModels = async (supplier: EnterpriseAdminUpstreamSupplier): Promise<void> => {
    if (busy !== null) return
    const account = activeAccountBySupplier.get(supplier.id)
    if (account === undefined) {
      setRowError(supplier.id, messages.modelSystemNoAccount)
      showErrorToast(messages.operationFailed, messages.modelSystemNoAccount)
      return
    }
    const baseUrl = (account.defaultBaseUrl ?? supplier.defaultBaseUrl ?? supplier.protocols[0]?.baseUrl ?? '').trim()
    if (account.authMethodCode.trim() === '' || baseUrl === '') {
      setRowError(supplier.id, messages.modelSystemNoAccount)
      showErrorToast(messages.operationFailed, messages.modelSystemNoAccount)
      return
    }
    setBusy({ id: supplier.id, action: 'discover' })
    setRowError(supplier.id, null)
    try {
      const result = await service.discoverModels({
        supplierId: supplier.id,
        accountId: account.id,
        authMethodCode: account.authMethodCode,
        baseUrl,
      })
      const vendorCode = (supplier.defaultVendorCode ?? supplier.supportedVendorCodes[0] ?? supplier.supplierCode)
        .trim()
        .toLowerCase()
      const existing = parseModelEntryLines(drafts[supplier.id] ?? '') ?? []
      const merged = existing.filter((entry) => entry.vendorCode !== vendorCode)
      const next = [...merged, { vendorCode, models: [...result.models] }]
        .sort((left, right) => left.vendorCode.localeCompare(right.vendorCode))
      setDrafts((previous) => ({ ...previous, [supplier.id]: formatModelEntryLines(next) }))
      showSuccessToast(formatMessage(messages.modelSystemModelsLoaded, { count: result.models.length }))
    } catch (reason) {
      const message = failureMessage(reason, messages)
      setRowError(supplier.id, message)
      showErrorToast(messages.operationFailed, message)
    } finally {
      setBusy(null)
    }
  }

  const saveSupplierModels = async (supplier: EnterpriseAdminUpstreamSupplier): Promise<void> => {
    if (busy !== null) return
    const entries = parseModelEntryLines(drafts[supplier.id] ?? '')
    if (entries === null) {
      setRowError(supplier.id, messages.modelSystemInvalidModels)
      showErrorToast(messages.operationFailed, messages.modelSystemInvalidModels)
      return
    }
    setBusy({ id: supplier.id, action: 'save' })
    setRowError(supplier.id, null)
    try {
      await service.updateSupplier(supplier.id, supplier.version, { modelWhitelist: entries })
      showSuccessToast(messages.modelSystemModelsSaved)
      refresh()
    } catch (reason) {
      const message = failureMessage(reason, messages)
      setRowError(supplier.id, message)
      showErrorToast(messages.operationFailed, message)
    } finally {
      setBusy(null)
    }
  }

  if (loading) {
    return (
      <section className="ea-panel ea-table-panel">
        <div className="ea-table-state" role="status">
          <span className="ea-loading-dot" /> {messages.modelSystemLoading}
        </div>
      </section>
    )
  }

  if (loadError !== null) {
    return (
      <section className="ea-panel ea-table-panel">
        <div className="ea-table-state" role="alert">
          <strong>{messages.modelSystemLoadFailed}</strong>
          <p>{loadError}</p>
          <button className="ea-button" type="button" onClick={refresh}>{messages.retry}</button>
        </div>
      </section>
    )
  }

  return (
    <section className="ea-panel ea-table-panel">
      <div className="ea-table-toolbar">
        <p className="ea-muted">{messages.modelSystemHint}</p>
      </div>
      <div className="ea-table-scroll">
        <table className="ea-table ea-models-model-system-table">
          <thead>
            <tr>
              <th>{messages.modelSystemColumnProvider}</th>
              <th>{messages.modelSystemColumnStatus}</th>
              <th>{messages.modelSystemColumnProtocol}</th>
              <th>{messages.modelSystemColumnModels}</th>
              <th>{messages.modelSystemColumnActions}</th>
            </tr>
          </thead>
          <tbody>
            {suppliers.length === 0 ? (
              <tr>
                <td colSpan={5}>
                  <div className="ea-table-state">
                    <strong>{messages.modelSystemEmpty}</strong>
                    <p>{messages.modelSystemEmptyHint}</p>
                  </div>
                </td>
              </tr>
            ) : suppliers.map((supplier) => {
              const name = supplierLabel(supplier)
              const rowBusy = busy?.id === supplier.id ? busy.action : null
              const rowError = rowErrors[supplier.id] ?? ''
              return (
                <tr key={supplier.id}>
                  <td>
                    <strong>{name}</strong>
                    <br />
                    <small>{supplier.supplierCode} · {supplier.supplierType === 'official' ? messages.supplierOfficial : messages.supplierRelay}</small>
                  </td>
                  <td>
                    <span className={`ea-status-badge${supplier.status === 'active' ? ' is-active' : ''}`}>
                      {supplier.status === 'active' ? messages.statusActive : messages.statusInactive}
                    </span>
                  </td>
                  <td>
                    {supplier.protocols.map((protocol) => protocolLabel(protocol.protocolCode)).join(', ') || '—'}
                  </td>
                  <td>
                    <textarea
                      aria-label={formatMessage(messages.modelSystemDraftAria, { name })}
                      rows={3}
                      value={drafts[supplier.id] ?? ''}
                      placeholder={messages.modelSystemModelsPlaceholder}
                      disabled={rowBusy !== null}
                      onChange={(event) => {
                        const value = event.currentTarget.value
                        setDrafts((previous) => ({ ...previous, [supplier.id]: value }))
                      }}
                    />
                    {rowError.length > 0 ? <small role="alert">{rowError}</small> : null}
                  </td>
                  <td>
                    <div className="ea-model-system-actions">
                      <button
                        className="ea-button"
                        type="button"
                        disabled={busy !== null}
                        onClick={() => void toggleSupplier(supplier)}
                      >
                        {rowBusy === 'toggle'
                          ? messages.saving
                          : supplier.status === 'active' ? messages.modelSystemDisable : messages.modelSystemEnable}
                      </button>
                      <button
                        className="ea-button"
                        type="button"
                        disabled={busy !== null}
                        onClick={() => void discoverSupplierModels(supplier)}
                      >
                        {rowBusy === 'discover' ? messages.modelSystemLoadingModels : messages.modelSystemLoadModels}
                      </button>
                      <button
                        className="ea-button is-primary"
                        type="button"
                        disabled={busy !== null}
                        onClick={() => void saveSupplierModels(supplier)}
                      >
                        {rowBusy === 'save' ? messages.modelSystemSaving : messages.modelSystemSaveModels}
                      </button>
                    </div>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </section>
  )
}
