import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react'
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
import { runBulkStatusChange } from '../services/bulkOperations.ts'
import { BulkActionBar } from './BulkActions.tsx'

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
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'inactive'>('all')
  const [selectedIds, setSelectedIds] = useState<ReadonlySet<string>>(new Set())
  const [bulkBusy, setBulkBusy] = useState(false)
  const bulkBusyRef = useRef(false)
  const selectAllRef = useRef<HTMLInputElement>(null)
  const statusFilterName = useId()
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

  const visibleSuppliers = useMemo(
    () => statusFilter === 'all' ? suppliers : suppliers.filter((supplier) => supplier.status === statusFilter),
    [statusFilter, suppliers],
  )
  const allPageSelected = visibleSuppliers.length > 0 && visibleSuppliers.every((supplier) => selectedIds.has(supplier.id))
  const somePageSelected = visibleSuppliers.some((supplier) => selectedIds.has(supplier.id))
  const selectedSuppliers = visibleSuppliers.filter((supplier) => selectedIds.has(supplier.id))

  useEffect(() => {
    setSelectedIds(new Set())
  }, [revision, statusFilter])

  useEffect(() => {
    if (selectAllRef.current !== null) {
      selectAllRef.current.indeterminate = somePageSelected && !allPageSelected
    }
  }, [allPageSelected, somePageSelected])

  const setRowError = (id: string, message: string | null): void => {
    setRowErrors((previous) => {
      const next = { ...previous }
      if (message === null) delete next[id]
      else next[id] = message
      return next
    })
  }

  const toggleSupplierSelection = (id: string, checked: boolean): void => {
    setSelectedIds((current) => {
      const next = new Set(current)
      if (checked) next.add(id)
      else next.delete(id)
      return next
    })
  }

  const togglePageSelection = (checked: boolean): void => {
    setSelectedIds((current) => {
      const next = new Set(current)
      for (const supplier of visibleSuppliers) {
        if (checked) next.add(supplier.id)
        else next.delete(supplier.id)
      }
      return next
    })
  }

  const runBulkStatus = async (
    targets: readonly EnterpriseAdminUpstreamSupplier[],
    targetStatus: 'active' | 'inactive',
  ): Promise<void> => {
    if (bulkBusyRef.current || targets.length === 0) return
    bulkBusyRef.current = true
    setBulkBusy(true)
    try {
      const result = await runBulkStatusChange(
        targets,
        targetStatus,
        (supplier) => supplier.status,
        (supplier) => service.updateSupplier(supplier.id, supplier.version, { status: targetStatus }),
      )
      setSelectedIds(new Set())
      if (result.failed.length > 0) {
        showErrorToast(messages.operationFailed, formatMessage(messages.bulkPartialFailure, {
          success: result.succeeded.length,
          failed: result.failed.length,
        }))
      } else {
        showSuccessToast(formatMessage(messages.bulkStatusSuccess, { count: result.succeeded.length }))
      }
      refresh()
    } finally {
      bulkBusyRef.current = false
      setBulkBusy(false)
    }
  }

  const toggleSupplier = async (supplier: EnterpriseAdminUpstreamSupplier): Promise<void> => {
    if (busy !== null || bulkBusyRef.current) return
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
    if (busy !== null || bulkBusyRef.current) return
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
    if (busy !== null || bulkBusyRef.current) return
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
        <fieldset className="ea-models-supplier-type-filter" aria-label={messages.statusFilterLabel}>
          {([
            { value: 'all', label: messages.statusFilterAll, ariaLabel: messages.tabAll },
            { value: 'active', label: messages.statusFilterActive, ariaLabel: messages.statusActive },
            { value: 'inactive', label: messages.statusFilterInactive, ariaLabel: messages.statusInactive },
          ] as const).map((option) => (
            <label
              key={option.value}
              className={`ea-models-supplier-type-option${statusFilter === option.value ? ' is-selected' : ''}`}
            >
              <input
                type="radio"
                name={statusFilterName}
                value={option.value}
                aria-label={option.ariaLabel}
                checked={statusFilter === option.value}
                onChange={() => setStatusFilter(option.value)}
              />
              <span>{option.label}</span>
            </label>
          ))}
        </fieldset>
        <span className="ea-toolbar-spacer" />
        <button
          className="ea-button"
          type="button"
          disabled={bulkBusy || busy !== null || visibleSuppliers.length === 0}
          onClick={() => void runBulkStatus(visibleSuppliers, 'active')}
        >
          {messages.enableAll}
        </button>
        <button
          className="ea-button"
          type="button"
          disabled={bulkBusy || busy !== null || visibleSuppliers.length === 0}
          onClick={() => void runBulkStatus(visibleSuppliers, 'inactive')}
        >
          {messages.disableAll}
        </button>
      </div>
      {visibleSuppliers.length > 0 ? (
        <BulkActionBar
          selectedCount={selectedSuppliers.length}
          busy={bulkBusy || busy !== null}
          messages={messages}
          onEnable={() => void runBulkStatus(selectedSuppliers, 'active')}
          onDisable={() => void runBulkStatus(selectedSuppliers, 'inactive')}
        />
      ) : null}
      <div className="ea-table-scroll">
        <table className="ea-table ea-models-model-system-table">
          <thead>
            <tr>
              <th className="ea-check-cell">
                <input
                  ref={selectAllRef}
                  type="checkbox"
                  aria-label={messages.selectAllRows}
                  checked={allPageSelected}
                  disabled={visibleSuppliers.length === 0 || bulkBusy || busy !== null}
                  onChange={(event) => togglePageSelection(event.currentTarget.checked)}
                />
              </th>
              <th>{messages.modelSystemColumnProvider}</th>
              <th>{messages.modelSystemColumnStatus}</th>
              <th>{messages.modelSystemColumnProtocol}</th>
              <th>{messages.modelSystemColumnModels}</th>
              <th>{messages.modelSystemColumnActions}</th>
            </tr>
          </thead>
          <tbody>
            {visibleSuppliers.length === 0 ? (
              <tr>
                <td colSpan={6}>
                  <div className="ea-table-state">
                    <strong>{suppliers.length === 0 ? messages.modelSystemEmpty : messages.noResults}</strong>
                    <p>{suppliers.length === 0 ? messages.modelSystemEmptyHint : messages.noResultsHint}</p>
                    {suppliers.length > 0 ? (
                      <button className="ea-button" type="button" onClick={() => setStatusFilter('all')}>{messages.resetFilters}</button>
                    ) : null}
                  </div>
                </td>
              </tr>
            ) : visibleSuppliers.map((supplier) => {
              const name = supplierLabel(supplier)
              const rowBusy = busy?.id === supplier.id ? busy.action : null
              const rowDisabled = bulkBusy || busy !== null
              const rowError = rowErrors[supplier.id] ?? ''
              return (
                <tr key={supplier.id}>
                  <td className="ea-check-cell">
                    <input
                      type="checkbox"
                      aria-label={formatMessage(messages.selectRow, { name })}
                      checked={selectedIds.has(supplier.id)}
                      disabled={bulkBusy}
                      onChange={(event) => toggleSupplierSelection(supplier.id, event.currentTarget.checked)}
                    />
                  </td>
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
                      disabled={rowBusy !== null || rowDisabled}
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
                        disabled={rowDisabled}
                        onClick={() => void toggleSupplier(supplier)}
                      >
                        {rowBusy === 'toggle'
                          ? messages.saving
                          : supplier.status === 'active' ? messages.modelSystemDisable : messages.modelSystemEnable}
                      </button>
                      <button
                        className="ea-button"
                        type="button"
                        disabled={rowDisabled}
                        onClick={() => void discoverSupplierModels(supplier)}
                      >
                        {rowBusy === 'discover' ? messages.modelSystemLoadingModels : messages.modelSystemLoadModels}
                      </button>
                      <button
                        className="ea-button is-primary"
                        type="button"
                        disabled={rowDisabled}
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
