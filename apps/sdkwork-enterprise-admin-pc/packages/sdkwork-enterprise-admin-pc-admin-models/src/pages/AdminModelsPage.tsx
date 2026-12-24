import { useCallback, useEffect, useId, useMemo, useRef, useState, type FormEvent, type KeyboardEvent as ReactKeyboardEvent, type ReactNode } from 'react';
import { showErrorToast, showSuccessToast } from '@sdkwork/enterprise-admin-pc-core';
import { EnterpriseAdminModal } from '../components/EnterpriseAdminModal.tsx';
import { AccountGroupDialog } from './AccountGroupEditor.tsx';
import { AccountsWorkspace } from './AccountsWorkspace.tsx';
import { DefaultVendorAccountsView } from './DefaultVendorAccountsView.tsx';
import { modelsMessagesFor, type ModelsPageMessages } from '../i18n/index.ts';
import {
  ENTERPRISE_ADMIN_MODEL_CREATE_TYPES,
  ENTERPRISE_ADMIN_MODEL_TYPES,
  EnterpriseAdminModelsServiceError,
  EnterpriseAdminModelsValidationError,
  type EnterpriseAdminModel,
  type EnterpriseAdminModelCreateType,
  type EnterpriseAdminModelStatus,
  type EnterpriseAdminModelType,
  type EnterpriseAdminModelsListQuery,
  type EnterpriseAdminModelsPage,
  type EnterpriseAdminModelsService,
  type EnterpriseAdminModelVendor,
} from '../services/enterpriseAdminModelsService.ts';
import {
  ENTERPRISE_ADMIN_ACCOUNT_GROUP_FALLBACK_MODES,
  ENTERPRISE_ADMIN_ACCOUNT_GROUP_MODALITIES,
  ENTERPRISE_ADMIN_ACCOUNT_GROUP_ROUTING_STRATEGIES,
  ENTERPRISE_ADMIN_ACCOUNT_GROUP_TAGS,
  ENTERPRISE_ADMIN_ACCOUNT_GROUP_TYPES,
  ENTERPRISE_ADMIN_SUPPLIER_PROTOCOLS,
  ENTERPRISE_ADMIN_SUPPLIER_TYPES,
  EnterpriseAdminModelGroupsServiceError,
  EnterpriseAdminModelGroupsValidationError,
  type EnterpriseAdminAccountGroupCommand,
  type EnterpriseAdminAccountGroupMember,
  type EnterpriseAdminAccountGroupMemberCommand,
  type EnterpriseAdminModelGroupsService,
  type EnterpriseAdminSupplierCommand,
  type EnterpriseAdminSupplierProtocolCode,
  type EnterpriseAdminSupplierType,
  type EnterpriseAdminUpstreamAccount,
  type EnterpriseAdminUpstreamAccountGroup,
  type EnterpriseAdminUpstreamSupplier,
} from '../services/enterpriseAdminModelGroupsService.ts';
import {
  enterpriseAdminVendorDefaultBaseUrl,
  enterpriseAdminVendorRegionLinks,
  enterpriseAdminVendorSupportedProtocols,
  mapEnterpriseAdminCatalogProtocol,
  normalizeEnterpriseAdminVendorRegion,
  resolveEnterpriseAdminVendorProtocolDefaultUrl,
} from '../services/enterpriseAdminVendorCatalog.ts';
import { formatModelEntryLines, parseModelEntryLines } from '../services/modelEntryLines.ts';
import { formatSaleMultiplier } from '../services/saleMultiplierFormat.ts';
import './models.css';

export { formatModelEntryLines, parseModelEntryLines } from '../services/modelEntryLines.ts';

const DEFAULT_PAGE_SIZE = 20;
const PAGE_SIZES = [10, 20, 50, 100] as const;
const SEARCH_DEBOUNCE_MS = 220;
const TOKEN_PATTERN = /^[1-9][0-9]*$/u;

type PageNotice = 'createdSuccess' | 'updatedSuccess' | 'deletedSuccess' | 'modelEnabledSuccess' | 'modelDisabledSuccess';
/** Active modality tab: every published read type, plus the `all` home tab. */
type ModelTypeTab = EnterpriseAdminModelType | 'all';
type MessageIssue = { readonly key: keyof ModelsPageMessages } | { readonly reason: unknown };

export function formatMessage(template: string, values: Readonly<Record<string, string | number>>): string {
  return Object.entries(values).reduce((text, [key, value]) => text.replaceAll(`{${key}}`, String(value)), template);
}

export function modelsFailureMessage(reason: unknown, messages: ModelsPageMessages): string {
  if (reason instanceof EnterpriseAdminModelsServiceError) {
    const messagesByCode: Readonly<Record<EnterpriseAdminModelsServiceError['code'], string>> = {
      AUTH_REQUIRED: messages.authRequired,
      PERMISSION_DENIED: messages.permissionDenied,
      NOT_FOUND: messages.notFound,
      VALIDATION_FAILED: messages.validationFailed,
      CONFLICT: messages.conflict,
      NETWORK_FAILED: messages.networkFailed,
      TIMEOUT: messages.timeout,
      SERVER_FAILED: messages.serverFailed,
    };
    return messagesByCode[reason.code];
  }
  if (reason instanceof EnterpriseAdminModelsValidationError) return messages.validationFailed;
  return messages.operationFailed;
}

function issueMessage(issue: MessageIssue | null, messages: ModelsPageMessages): string {
  if (issue === null) return '';
  return 'reason' in issue ? modelsFailureMessage(issue.reason, messages) : messages[issue.key];
}

export function modelStatusLabel(status: EnterpriseAdminModelStatus, messages: ModelsPageMessages): string {
  return status === 'active' ? messages.statusActive : messages.statusInactive;
}

export function modelTypeLabel(
  type: EnterpriseAdminModelType | EnterpriseAdminModelCreateType,
  messages: ModelsPageMessages,
): string {
  const labels: Readonly<Record<EnterpriseAdminModelType | EnterpriseAdminModelCreateType, string>> = {
    chat: messages.typeChat,
    image: messages.typeImage,
    audio: messages.typeAudio,
    embedding: messages.typeEmbedding,
    music: messages.typeMusic,
    'sound-effect': messages.typeSoundEffect,
    video: messages.typeVideo,
    rerank: messages.typeRerank,
    moderation: messages.typeModeration,
  };
  return labels[type];
}

/**
 * Map a model's published read type onto the closest creatable wire type.
 *
 * The admin read contract keeps its pre-existing label enum, so legacy
 * `music` / `sound-effect` models have no dedicated create value; `audio` is
 * the family they normalize into. The edit dialog only submits a type when the
 * operator actually changes it, so opening such a model never rewrites its
 * capability.
 */
export function modelGroupsFailureMessage(reason: unknown, messages: ModelsPageMessages): string {
  if (reason instanceof EnterpriseAdminModelGroupsServiceError) {
    const messagesByCode: Readonly<Record<EnterpriseAdminModelGroupsServiceError['code'], string>> = {
      AUTH_REQUIRED: messages.authRequired,
      PERMISSION_DENIED: messages.permissionDenied,
      NOT_FOUND: messages.notFound,
      VALIDATION_FAILED: messages.validationFailed,
      CONFLICT: messages.conflict,
      UPSTREAM_FAILED: messages.upstreamRequestFailed,
      NETWORK_FAILED: messages.networkFailed,
      TIMEOUT: messages.timeout,
      SERVER_FAILED: messages.serverFailed,
    };
    return messagesByCode[reason.code];
  }
  if (reason instanceof EnterpriseAdminModelGroupsValidationError) return messages.validationFailed;
  return messages.operationFailed;
}

function groupsIssueMessage(issue: MessageIssue | null, messages: ModelsPageMessages): string {
  if (issue === null) return '';
  return 'reason' in issue ? modelGroupsFailureMessage(issue.reason, messages) : messages[issue.key];
}

export function supplierTypeLabel(type: EnterpriseAdminUpstreamSupplier['supplierType'], messages: ModelsPageMessages): string {
  return type === 'official' ? messages.supplierOfficial : messages.supplierRelay;
}

export function supplierProtocolLabel(
  code: EnterpriseAdminUpstreamSupplier['protocols'][number]['protocolCode'],
  messages: ModelsPageMessages,
): string {
  const labels: Readonly<Record<EnterpriseAdminUpstreamSupplier['protocols'][number]['protocolCode'], string>> = {
    openai_chat_completions: messages.protocolOpenaiChat,
    openai_responses: messages.protocolOpenaiResponses,
    anthropic_messages: messages.protocolAnthropicMessages,
  };
  return labels[code];
}

function VendorCodeMultiSelect({
  options,
  selectedCodes,
  busy,
  disabled,
  messages,
  label,
  placeholder,
  emptyText,
  hint,
  footer,
  onToggle,
}: {
  readonly options: readonly EnterpriseAdminModelVendor[];
  readonly selectedCodes: readonly string[];
  readonly busy: boolean;
  readonly disabled: boolean;
  readonly messages: ModelsPageMessages;
  readonly label: string;
  readonly placeholder: string;
  readonly emptyText: string;
  readonly hint?: string | undefined;
  readonly footer?: ReactNode;
  readonly onToggle: (vendorCode: string, checked: boolean) => void;
}) {
  const labelId = useId();
  const panelId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return undefined;
    const onPointerDown = (event: MouseEvent): void => {
      if (rootRef.current !== null && event.target instanceof Node && !rootRef.current.contains(event.target)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    return () => document.removeEventListener('mousedown', onPointerDown);
  }, [open]);

  const nameByCode = useMemo(
    () => new Map(options.map((vendor) => [vendor.vendorCode, `${vendor.name} (${vendor.vendorCode})`])),
    [options],
  );
  const selectedNames = selectedCodes.map((code) => nameByCode.get(code) ?? code);
  const triggerDisabled = busy || disabled;

  return (
    <div className="ea-form-field ea-supplier-wide">
      <span id={labelId}>{label}</span>
      <div
        className="ea-multi-select"
        ref={rootRef}
        onKeyDown={(event) => {
          if (event.key === 'Escape') {
            setOpen(false);
            triggerRef.current?.focus();
          }
        }}
      >
        <button
          ref={triggerRef}
          type="button"
          className={`ea-multi-select-trigger${selectedCodes.length === 0 ? ' is-placeholder' : ''}`}
          aria-haspopup="listbox"
          aria-expanded={open}
          aria-controls={panelId}
          aria-labelledby={labelId}
          disabled={triggerDisabled}
          onClick={() => setOpen((current) => !current)}
        >
          <span className="ea-multi-select-trigger-text">{selectedCodes.length > 0 ? selectedNames.join(', ') : placeholder}</span>
          <span className={`ea-multi-select-chevron${open ? ' is-open' : ''}`} aria-hidden="true">▾</span>
        </button>
        {open ? (
          <div id={panelId} className="ea-multi-select-panel" role="listbox" aria-multiselectable="true" aria-labelledby={labelId}>
            {options.length > 0 ? options.map((vendor) => {
              const checked = selectedCodes.includes(vendor.vendorCode);
              return (
                <label key={vendor.vendorCode} className="ea-multi-select-option" role="option" aria-selected={checked}>
                  <input
                    type="checkbox"
                    checked={checked}
                    disabled={triggerDisabled}
                    onChange={(event) => onToggle(vendor.vendorCode, event.currentTarget.checked)}
                  />
                  <span>{vendor.name} ({vendor.vendorCode})</span>
                </label>
              );
            }) : <p className="ea-multi-select-empty">{emptyText}</p>}
          </div>
        ) : null}
      </div>
      {selectedCodes.length > 0 ? (
        <div className="ea-multi-select-tags">
          {selectedCodes.map((code) => {
            const name = nameByCode.get(code) ?? code;
            return (
              <span key={code} className="ea-multi-select-tag">
                <span>{name}</span>
                <button
                  type="button"
                  aria-label={messages.supportedVendorsRemove.replace('{vendor}', name)}
                  disabled={triggerDisabled}
                  onClick={() => onToggle(code, false)}
                >
                  ×
                </button>
              </span>
            );
          })}
        </div>
      ) : null}
      {hint === undefined ? null : <small>{hint}</small>}
      {footer}
    </div>
  );
}

export function accountGroupTypeLabel(type: EnterpriseAdminUpstreamAccountGroup['groupType'], messages: ModelsPageMessages): string {
  const labels: Readonly<Record<EnterpriseAdminUpstreamAccountGroup['groupType'], string>> = {
    mixed: messages.groupTypeMixed,
    llm: messages.groupTypeLlm,
    image: messages.groupTypeImage,
    video: messages.groupTypeVideo,
    audio: messages.groupTypeAudio,
    music: messages.groupTypeMusic,
    other: messages.groupTypeOther,
  };
  return labels[type];
}

export function accountGroupModalityLabel(modality: EnterpriseAdminUpstreamAccountGroup['modalities'][number], messages: ModelsPageMessages): string {
  const labels: Readonly<Record<EnterpriseAdminUpstreamAccountGroup['modalities'][number], string>> = {
    text: messages.modalityText,
    audio: messages.typeAudio,
    image: messages.typeImage,
    video: messages.typeVideo,
    music: messages.typeMusic,
  };
  return labels[modality];
}

export function routingStrategyLabel(strategy: EnterpriseAdminUpstreamAccountGroup['routingStrategy'], messages: ModelsPageMessages): string {
  const labels: Readonly<Record<EnterpriseAdminUpstreamAccountGroup['routingStrategy'], string>> = {
    weighted: messages.routingWeighted,
    round_robin: messages.routingRoundRobin,
    least_latency: messages.routingLeastLatency,
    least_cost: messages.routingLeastCost,
    quality_first: messages.routingQualityFirst,
    failover: messages.routingFailover,
  };
  return labels[strategy];
}

export function fallbackModeLabel(mode: EnterpriseAdminUpstreamAccountGroup['fallbackMode'], messages: ModelsPageMessages): string {
  const labels: Readonly<Record<EnterpriseAdminUpstreamAccountGroup['fallbackMode'], string>> = {
    none: messages.fallbackNone,
    sequential: messages.fallbackSequential,
    same_supplier: messages.fallbackSameSupplier,
    cross_supplier: messages.fallbackCrossSupplier,
  };
  return labels[mode];
}

export function accountGroupTagLabel(tag: string, messages: ModelsPageMessages): string {
  const labels: Readonly<Record<string, string>> = {
    stable: messages.tagStable,
    hot: messages.tagHot,
    recommended: messages.tagRecommended,
    promotion: messages.tagPromotion,
    new: messages.tagNew,
    premium: messages.tagPremium,
    high_value: messages.tagHighValue,
    official: messages.tagOfficial,
    beta: messages.tagBeta,
    limited: messages.tagLimited,
  };
  return labels[tag] ?? tag;
}

export function upstreamStatusLabel(status: 'active' | 'inactive', messages: ModelsPageMessages): string {
  return status === 'active' ? messages.statusActive : messages.statusInactive;
}

/** Parse the supported-vendors textarea: one vendor code per line. */
export function parseVendorLines(text: string): readonly string[] {
  const seen = new Set<string>();
  const vendors: string[] = [];
  for (const line of text.split('\n')) {
    const vendor = line.trim().toLowerCase();
    if (vendor.length === 0 || seen.has(vendor)) continue;
    seen.add(vendor);
    vendors.push(vendor);
  }
  return vendors;
}

function handleTabListKeyDown(event: ReactKeyboardEvent<HTMLElement>): void {
  if (!['ArrowRight', 'ArrowLeft', 'Home', 'End'].includes(event.key)) return;
  const tabs = Array.from(event.currentTarget.querySelectorAll<HTMLElement>('[role="tab"]'));
  const current = tabs.findIndex((item) => item.getAttribute('aria-selected') === 'true');
  if (current < 0 || tabs.length === 0) return;
  const next = event.key === 'ArrowRight' ? (current + 1) % tabs.length
    : event.key === 'ArrowLeft' ? (current - 1 + tabs.length) % tabs.length
      : event.key === 'Home' ? 0 : tabs.length - 1;
  tabs[next]?.focus();
  tabs[next]?.click();
}

function isCreateType(type: EnterpriseAdminModelType | EnterpriseAdminModelCreateType): type is EnterpriseAdminModelCreateType {
  return (ENTERPRISE_ADMIN_MODEL_CREATE_TYPES as readonly string[]).includes(type);
}

function createTypeForModel(type: EnterpriseAdminModelType): EnterpriseAdminModelCreateType {
  switch (type) {
    case 'music':
    case 'sound-effect':
      return 'audio';
    default:
      return type;
  }
}

function TableState({
  title,
  description,
  loading = false,
  alert = false,
  action,
}: {
  readonly title: string;
  readonly description?: string;
  readonly loading?: boolean;
  readonly alert?: boolean;
  readonly action?: ReactNode;
}) {
  return (
    <div className="ea-table-state" role={alert ? 'alert' : undefined}>
      {loading ? <span className="ea-loading-dot" /> : null}
      <strong>{title}</strong>
      {description === undefined ? null : <p>{description}</p>}
      {action}
    </div>
  );
}

function Pagination({
  page,
  pageSize,
  totalPages,
  total,
  loading,
  messages,
  locale,
  onPage,
  onPageSize,
}: {
  readonly page: number;
  readonly pageSize: number;
  readonly totalPages: number;
  readonly total: number;
  readonly loading: boolean;
  readonly messages: ModelsPageMessages;
  readonly locale: 'zh-CN' | 'en-US';
  readonly onPage: (page: number) => void;
  readonly onPageSize: (size: number) => void;
}) {
  const [jump, setJump] = useState('');
  const formatNumber = (value: number): string => new Intl.NumberFormat(locale).format(value);
  const pages = [...new Set([1, page - 1, page, page + 1, totalPages])]
    .filter((value) => value >= 1 && value <= totalPages)
    .sort((left, right) => left - right);
  return (
    <div className="ea-pagination">
      <span className="ea-pagination-summary">{formatMessage(messages.records, { total: formatNumber(total) })}</span>
      <div className="ea-pagination-controls">
        <label className="ea-page-size-field"><select aria-label={messages.perPage} value={pageSize} disabled={loading} onChange={(event) => onPageSize(Number(event.target.value))}>{PAGE_SIZES.map((size) => <option key={size} value={size}>{formatNumber(size)} {messages.perPage}</option>)}</select></label>
        <button className="ea-button" type="button" aria-label={messages.previousPage} disabled={loading || page <= 1} onClick={() => onPage(page - 1)}>‹</button>
        <div className="ea-pagination-pages">
          {pages.map((value, index) => (
            <span className="ea-pagination-page-wrap" key={value}>
              {index > 0 && value - (pages[index - 1] ?? value) > 1 ? <i className="ea-pagination-ellipsis">…</i> : null}
              <button
                className={`ea-page-number${value === page ? ' is-active' : ''}`}
                type="button"
                aria-current={value === page ? 'page' : undefined}
                disabled={loading}
                onClick={() => onPage(value)}
              >
                {formatNumber(value)}
              </button>
            </span>
          ))}
        </div>
        <span>{formatMessage(messages.pageIndicator, { page: formatNumber(page), totalPages: formatNumber(totalPages) })}</span>
        <button className="ea-button" type="button" aria-label={messages.nextPage} disabled={loading || page >= totalPages} onClick={() => onPage(page + 1)}>›</button>
        <form className="ea-page-jump" onSubmit={(event) => { event.preventDefault(); const target = Number(jump); if (Number.isSafeInteger(target) && target >= 1 && target <= totalPages) onPage(target); setJump(''); }}><input aria-label={messages.jumpToPage} inputMode="numeric" value={jump} disabled={loading} onChange={(event) => setJump(event.target.value)} /><button className="ea-button" type="submit" disabled={loading || jump.length === 0}>{messages.goToPage}</button></form>
      </div>
    </div>
  );
}

function ModelCatalogView({ service, locale }: {
  readonly service: EnterpriseAdminModelsService;
  readonly locale: 'zh-CN' | 'en-US';
}) {
  const messages = modelsMessagesFor(locale);
  const formatNumber = useCallback((value: number): string => new Intl.NumberFormat(locale).format(value), [locale]);
  const [keyword, setKeyword] = useState('');
  const [debouncedKeyword, setDebouncedKeyword] = useState('');
  const [activeType, setActiveType] = useState<ModelTypeTab>('all');
  const tabsId = useId();
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);
  const [result, setResult] = useState<EnterpriseAdminModelsPage | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<MessageIssue | null>(null);
  const [revision, setRevision] = useState(0);
  const [vendors, setVendors] = useState<readonly EnterpriseAdminModelVendor[]>([]);
  const [vendorsState, setVendorsState] = useState<'loading' | 'ready' | 'failed'>('loading');
  const [vendorRevision, setVendorRevision] = useState(0);
  const [detail, setDetail] = useState<EnterpriseAdminModel | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [editing, setEditing] = useState<EnterpriseAdminModel | null>(null);
  const [pendingDelete, setPendingDelete] = useState<EnterpriseAdminModel | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [statusBusyId, setStatusBusyId] = useState<string | null>(null);
  const requestRevision = useRef(0);
  const errorMessage = issueMessage(error, messages);
  const showNoticeToast = (key: PageNotice): void => {
    showSuccessToast(messages[key]);
  };
  const models = result?.items ?? [];
  const totalPages = Math.max(1, Math.ceil((result?.total ?? 0) / (result?.pageSize ?? pageSize)));
  const refresh = useCallback((): void => setRevision((value) => value + 1), []);

  const vendorName = useCallback((model: EnterpriseAdminModel): string => {
    const vendor = vendors.find((entry) => entry.id === model.vendorId);
    return vendor?.name ?? model.vendorCode;
  }, [vendors]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedKeyword(keyword.trim());
      setPage(1);
    }, SEARCH_DEBOUNCE_MS);
    return () => window.clearTimeout(timer);
  }, [keyword]);

  useEffect(() => {
    const controller = new AbortController();
    let current = true;
    setVendorsState('loading');
    void service.listVendors(controller.signal).then((next) => {
      if (!current) return;
      setVendors(next);
      setVendorsState('ready');
    }).catch(() => {
      if (current && !controller.signal.aborted) setVendorsState('failed');
    });
    return () => {
      current = false;
      controller.abort();
    };
  }, [service, vendorRevision]);

  useEffect(() => {
    const controller = new AbortController();
    const request = ++requestRevision.current;
    setLoading(true);
    setError(null);
    const query: EnterpriseAdminModelsListQuery = {
      page,
      pageSize,
      signal: controller.signal,
      ...(debouncedKeyword.length > 0 ? { keyword: debouncedKeyword } : {}),
      ...(activeType !== 'all' ? { type: activeType } : {}),
    };
    void service.listModels(query).then((next) => {
      if (request !== requestRevision.current || controller.signal.aborted) return;
      setResult(next);
      const lastPage = Math.max(1, Math.ceil(next.total / next.pageSize));
      if (next.page > lastPage) setPage(lastPage);
    }).catch((reason: unknown) => {
      if (request === requestRevision.current && !controller.signal.aborted) setError({ reason });
    }).finally(() => {
      if (request === requestRevision.current && !controller.signal.aborted) setLoading(false);
    });
    return () => {
      controller.abort();
    };
  }, [activeType, debouncedKeyword, page, pageSize, revision, service]);

  const openCreate = (): void => {
    setCreateOpen(true);
  };

  const openEdit = (model: EnterpriseAdminModel): void => {
    setDetail(null);
    setEditing(model);
  };

  const resetFilters = (): void => {
    setKeyword('');
    setPage(1);
  };

  const typeTabs: readonly { readonly value: ModelTypeTab; readonly label: string }[] = [
    { value: 'all', label: messages.tabAll },
    ...ENTERPRISE_ADMIN_MODEL_TYPES.map((type) => ({ value: type as ModelTypeTab, label: modelTypeLabel(type, messages) })),
  ];

  const selectTab = (tab: ModelTypeTab): void => {
    if (tab === activeType) return;
    setActiveType(tab);
    setPage(1);
    setDetail(null);
  };

  const handleTabKeyDown = handleTabListKeyDown;

  /** Inline disable/enable quick toggle over the published `models.update` status field. */
  const runStatusToggle = async (model: EnterpriseAdminModel): Promise<void> => {
    if (statusBusyId !== null) return;
    const targetStatus: EnterpriseAdminModelStatus = model.status === 'active' ? 'inactive' : 'active';
    setStatusBusyId(model.id);
    try {
      const updated = await service.updateModel(model.id, { status: targetStatus });
      showNoticeToast(targetStatus === 'active' ? 'modelEnabledSuccess' : 'modelDisabledSuccess');
      setDetail((current) => (current?.id === updated.id ? updated : current));
      refresh();
    } catch (reason) {
      showErrorToast(messages.operationFailed, issueMessage({ reason }, messages));
    } finally {
      setStatusBusyId(null);
    }
  };

  const confirmDelete = async (): Promise<void> => {
    if (pendingDelete === null || deleteBusy) return;
    setDeleteBusy(true);
    setError(null);
    try {
      await service.deleteModel(pendingDelete.id);
      showNoticeToast('deletedSuccess');
      setPendingDelete(null);
      refresh();
    } catch (reason) {
      showErrorToast(messages.operationFailed, issueMessage({ reason }, messages));
      setPendingDelete(null);
    } finally {
      setDeleteBusy(false);
    }
  };

  return (
    <div className="ea-page-stack ea-models-page">
      <h2 className="ea-sr-only">{messages.title}</h2>

      {errorMessage.length > 0 ? (
        <div className="ea-message is-error" role="alert">
          <strong>{messages.operationFailed}</strong>
          <p>{errorMessage}</p>
          <button className="ea-text-button" type="button" onClick={() => setError(null)}>{messages.close}</button>
        </div>
      ) : null}
      <div className="ea-tabs" role="tablist" aria-label={messages.typeTabsLabel} onKeyDown={handleTabKeyDown}>
        {typeTabs.map((tab) => (
          <button
            key={tab.value}
            id={`${tabsId}-tab-${tab.value}`}
            className={`ea-tab${activeType === tab.value ? ' is-active' : ''}`}
            type="button"
            role="tab"
            tabIndex={activeType === tab.value ? 0 : -1}
            aria-selected={activeType === tab.value}
            aria-controls={`${tabsId}-tabpanel`}
            disabled={loading}
            onClick={() => selectTab(tab.value)}
          >
            {tab.label}
          </button>
        ))}
        <div className="ea-tabs-actions">
          <button className="ea-button is-primary" type="button" onClick={openCreate}>+ {messages.create}</button>
        </div>
      </div>

      <section id={`${tabsId}-tabpanel`} className="ea-panel ea-table-panel" role="tabpanel" aria-labelledby={`${tabsId}-tab-${activeType}`}>
        <div className="ea-table-toolbar">
          <label className="ea-search-field">
            <input
              value={keyword}
              placeholder={messages.searchPlaceholder}
              aria-label={messages.search}
              onChange={(event) => setKeyword(event.target.value)}
            />
            {keyword.length > 0 ? <button type="button" aria-label={messages.resetFilters} onClick={resetFilters}>×</button> : null}
          </label>
          {vendorsState === 'failed' ? (
            <button className="ea-button" type="button" onClick={() => setVendorRevision((value) => value + 1)}>{messages.retry}</button>
          ) : null}
          <span className="ea-toolbar-spacer" />
          <button className="ea-button" type="button" disabled={loading} onClick={refresh}>{messages.retry}</button>
        </div>
        <div className="ea-table-scroll">
          <table className="ea-table ea-models-table">
            <thead>
              <tr>
                <th>{messages.name}</th>
                <th>{messages.vendor}</th>
                <th>{messages.type}</th>
                <th>{messages.status}</th>
                <th>{messages.contextTokens}</th>
                <th className="ea-action-cell">{messages.actions}</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={6}><TableState title={messages.loading} loading /></td></tr>
              ) : errorMessage.length > 0 ? (
                <tr><td colSpan={6}><TableState alert title={messages.loadFailed} action={<button className="ea-button" type="button" onClick={refresh}>{messages.retry}</button>} /></td></tr>
              ) : models.length > 0 ? models.map((model) => (
                <tr key={model.id}>
                  <td>
                    <button className="ea-text-button" type="button" onClick={() => setDetail(model)}><strong>{model.displayName}</strong></button>
                    <br />
                    <small>{model.model}</small>
                  </td>
                  <td>{vendorName(model)}</td>
                  <td>{modelTypeLabel(model.type, messages)}</td>
                  <td>
                    <span className={`ea-status-badge is-${model.status === 'active' ? 'active' : 'inactive'}`}>
                      <i />{modelStatusLabel(model.status, messages)}
                    </span>
                  </td>
                  <td>{model.contextTokens === null ? messages.notProvided : formatNumber(model.contextTokens)}</td>
                  <td className="ea-action-cell">
                    <button type="button" disabled={statusBusyId !== null} onClick={() => setDetail(model)}>{messages.view}</button>
                    <button type="button" disabled={statusBusyId !== null} onClick={() => openEdit(model)}>{messages.edit}</button>
                    <button type="button" disabled={statusBusyId !== null} onClick={() => void runStatusToggle(model)}>{model.status === 'active' ? messages.disableModel : messages.enableModel}</button>
                    <button type="button" disabled={statusBusyId !== null} onClick={() => setPendingDelete(model)}>{messages.delete}</button>
                  </td>
                </tr>
              )) : (
                <tr>
                  <td colSpan={6}>
                    {debouncedKeyword.length > 0 ? (
                      <TableState
                        title={messages.noResults}
                        description={messages.noResultsHint}
                        action={<button className="ea-button" type="button" onClick={resetFilters}>{messages.resetFilters}</button>}
                      />
                    ) : activeType !== 'all' ? (
                      <TableState
                        title={formatMessage(messages.emptyForType, { type: modelTypeLabel(activeType, messages) })}
                        description={formatMessage(messages.emptyForTypeHint, { type: modelTypeLabel(activeType, messages) })}
                        action={<button className="ea-button" type="button" onClick={() => selectTab('all')}>{messages.tabAll}</button>}
                      />
                    ) : (
                      <TableState
                        title={messages.empty}
                        description={messages.emptyHint}
                      />
                    )}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <Pagination
          page={result?.page ?? page}
          pageSize={result?.pageSize ?? pageSize}
          totalPages={totalPages}
          total={result?.total ?? 0}
          loading={loading}
          messages={messages}
          locale={locale}
          onPage={setPage}
          onPageSize={(size) => { setPageSize(size); setPage(1); }}
        />
      </section>

      {detail !== null ? (
        <ModelDetailDialog
          model={detail}
          vendorName={vendorName(detail)}
          messages={messages}
          locale={locale}
          onClose={() => setDetail(null)}
          onEdit={() => openEdit(detail)}
        />
      ) : null}

      {createOpen ? (
        <CreateModelDialog
          service={service}
          vendors={vendors}
          vendorsState={vendorsState}
          initialType={activeType !== 'all' && isCreateType(activeType) ? activeType : undefined}
          messages={messages}
          onClose={() => setCreateOpen(false)}
          onCreated={() => {
            setCreateOpen(false);
            showNoticeToast('createdSuccess');
            refresh();
          }}
        />
      ) : null}

      {editing !== null ? (
        <EditModelDialog
          service={service}
          model={editing}
          messages={messages}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            showNoticeToast('updatedSuccess');
            refresh();
          }}
        />
      ) : null}

      {pendingDelete !== null ? (
        <DeleteModelDialog
          model={pendingDelete}
          busy={deleteBusy}
          messages={messages}
          onClose={() => { if (!deleteBusy) setPendingDelete(null); }}
          onConfirm={() => void confirmDelete()}
        />
      ) : null}
    </div>
  );
}

function ModelDetailDialog({
  model,
  vendorName,
  messages,
  locale,
  onClose,
  onEdit,
}: {
  readonly model: EnterpriseAdminModel;
  readonly vendorName: string;
  readonly messages: ModelsPageMessages;
  readonly locale: 'zh-CN' | 'en-US';
  readonly onClose: () => void;
  readonly onEdit: () => void;
}) {
  const titleId = useId();
  const closeRef = useRef<HTMLButtonElement>(null);
  const formatNumber = (value: number): string => new Intl.NumberFormat(locale).format(value);
  const regionPrices = model.regionPrices.length === 0
    ? messages.regionPricesEmpty
    : model.regionPrices.map((price) => `${price.regionCode}/${price.currency}: ${price.priceIn.length > 0 ? price.priceIn : messages.notProvided} → ${price.priceOut.length > 0 ? price.priceOut : messages.notProvided}`).join('; ');
  return (
    <EnterpriseAdminModal
      role="dialog"
      labelledBy={titleId}
      className="ea-model-detail-modal"
      overlayClassName="ea-model-detail-overlay"
      initialFocusRef={closeRef}
      onClose={onClose}
    >
      <header className="ea-drawer-header">
        <div>
          <h2 id={titleId}>{model.displayName}</h2>
        </div>
        <button ref={closeRef} className="ea-icon-button" type="button" aria-label={messages.close} onClick={onClose}>×</button>
      </header>
      <div className="ea-drawer-body">
        <div className="ea-detail-list">
          <div><span>{messages.modelIdLabel}</span><strong>{model.model}</strong></div>
          <div><span>{messages.vendor}</span><strong>{vendorName} ({model.vendorCode})</strong></div>
          <div><span>{messages.type}</span><strong>{modelTypeLabel(model.type, messages)}</strong></div>
          <div><span>{messages.status}</span><strong>{modelStatusLabel(model.status, messages)}</strong></div>
          <div><span>{messages.contextTokens}</span><strong>{model.contextTokens === null ? messages.notProvided : formatNumber(model.contextTokens)}</strong></div>
          <div><span>{messages.maxOutputTokens}</span><strong>{model.maxOutputTokens === null ? messages.notProvided : formatNumber(model.maxOutputTokens)}</strong></div>
          <div><span>{messages.apiFormat}</span><strong>{model.apiFormat ?? messages.notProvided}</strong></div>
          <div><span>{messages.calls}</span><strong>{formatNumber(model.calls)}</strong></div>
          <div><span>{messages.supportsStreaming}</span><strong>{model.supportsStreaming ? messages.yes : messages.no}</strong></div>
          <div><span>{messages.supportsTools}</span><strong>{model.supportsTools ? messages.yes : messages.no}</strong></div>
          <div><span>{messages.supportsJsonSchema}</span><strong>{model.supportsJsonSchema ? messages.yes : messages.no}</strong></div>
          <div><span>{messages.regionPrices}</span><strong>{regionPrices}</strong></div>
          <div><span>{messages.descriptionLabel}</span><strong>{model.description.length > 0 ? model.description : messages.descriptionEmpty}</strong></div>
        </div>
      </div>
      <footer className="ea-drawer-footer">
        <button className="ea-button" type="button" onClick={onClose}>{messages.close}</button>
        <button className="ea-button is-primary" type="button" onClick={onEdit}>{messages.edit}</button>
      </footer>
    </EnterpriseAdminModal>
  );
}

function CreateModelDialog({
  service,
  vendors,
  vendorsState,
  initialType,
  messages,
  onClose,
  onCreated,
}: {
  readonly service: EnterpriseAdminModelsService;
  readonly vendors: readonly EnterpriseAdminModelVendor[];
  readonly vendorsState: 'loading' | 'ready' | 'failed';
  /** Type tab the operator opened the dialog from; legacy-only tabs fall back to `chat`. */
  readonly initialType: EnterpriseAdminModelCreateType | undefined;
  readonly messages: ModelsPageMessages;
  readonly onClose: () => void;
  readonly onCreated: () => void;
}) {
  const titleId = useId();
  const nameRef = useRef<HTMLInputElement>(null);
  const [displayName, setDisplayName] = useState('');
  const [model, setModel] = useState('');
  const [vendorId, setVendorId] = useState(vendors[0]?.id ?? '');
  const [type, setType] = useState<EnterpriseAdminModelCreateType>(initialType ?? 'chat');
  const [contextTokens, setContextTokens] = useState('');
  const [description, setDescription] = useState('');
  const [busy, setBusy] = useState(false);
  const [formIssue, setFormIssue] = useState<MessageIssue | null>(null);
  const formErrorMessage = issueMessage(formIssue, messages);
  const vendorHint = vendorsState === 'loading'
    ? messages.vendorLoading
    : vendorsState === 'failed'
      ? messages.vendorLoadFailed
      : vendors.length === 0 ? messages.vendorEmpty : '';

  const submit = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();
    if (busy) return;
    if (displayName.trim().length === 0) {
      setFormIssue({ key: 'nameRequired' });
      nameRef.current?.focus();
      return;
    }
    if (model.trim().length === 0) {
      setFormIssue({ key: 'modelRequired' });
      return;
    }
    if (vendorId.length === 0) {
      setFormIssue({ key: 'vendorRequired' });
      return;
    }
    if (!TOKEN_PATTERN.test(contextTokens.trim())) {
      setFormIssue({ key: 'contextTokensInvalid' });
      return;
    }
    setBusy(true);
    setFormIssue(null);
    try {
      await service.createModel({
        vendorId,
        model: model.trim(),
        displayName: displayName.trim(),
        type,
        contextTokens: contextTokens.trim(),
        ...(description.trim().length > 0 ? { description: description.trim() } : {}),
      });
      onCreated();
    } catch (reason) {
      setFormIssue({ reason });
    } finally {
      setBusy(false);
    }
  };

  return (
    <EnterpriseAdminModal
      role="dialog"
      labelledBy={titleId}
      className="ea-model-create-modal"
      overlayClassName="ea-model-create-overlay"
      busy={busy}
      initialFocusRef={nameRef}
      onClose={onClose}
    >
      <header className="ea-model-create-header">
        <h2 id={titleId}>{messages.createTitle}</h2>
        <button className="ea-icon-button" type="button" aria-label={messages.close} disabled={busy} onClick={onClose}>×</button>
      </header>
      <form className="ea-model-create-form" onSubmit={(event) => void submit(event)}>
        <div className="ea-model-create-body">
          <p className="ea-model-create-hint">{messages.createDescription}</p>
          {formErrorMessage.length > 0 ? <div className="ea-message is-error" role="alert">{formErrorMessage}</div> : null}
          <div className="ea-model-create-grid">
          <label className="ea-form-field">
            <span>{messages.displayNameLabel} <em>*</em></span>
            <input ref={nameRef} value={displayName} maxLength={128} disabled={busy} placeholder={messages.displayNamePlaceholder} onChange={(event) => setDisplayName(event.target.value)} />
          </label>
          <label className="ea-form-field">
            <span>{messages.modelIdentifierLabel} <em>*</em></span>
            <input value={model} maxLength={128} disabled={busy} placeholder={messages.modelIdentifierPlaceholder} onChange={(event) => setModel(event.target.value)} />
          </label>
          <label className="ea-form-field">
            <span>{messages.vendorLabel} <em>*</em></span>
            <select value={vendorId} disabled={busy || vendorsState === 'loading' || vendors.length === 0} onChange={(event) => setVendorId(event.target.value)}>
              <option value="">{messages.vendorPlaceholder}</option>
              {vendors.map((vendor) => <option key={vendor.id} value={vendor.id}>{vendor.name}</option>)}
            </select>
            {vendorHint.length > 0 ? <small>{vendorHint}</small> : null}
          </label>
          <label className="ea-form-field">
            <span>{messages.typeLabel} <em>*</em></span>
            <select value={type} disabled={busy} onChange={(event) => setType(event.target.value as EnterpriseAdminModelCreateType)}>
              <option value="">{messages.typePlaceholder}</option>
              {ENTERPRISE_ADMIN_MODEL_CREATE_TYPES.map((value) => <option key={value} value={value}>{modelTypeLabel(value, messages)}</option>)}
            </select>
          </label>
          <label className="ea-form-field">
            <span>{messages.contextTokensLabel} <em>*</em></span>
            <input value={contextTokens} inputMode="numeric" disabled={busy} placeholder={messages.contextTokensPlaceholder} onChange={(event) => setContextTokens(event.target.value)} />
            <small>{messages.contextTokensHint}</small>
          </label>
          <label className="ea-form-field ea-model-create-wide">
            <span>{messages.descriptionLabel}</span>
            <textarea value={description} rows={4} maxLength={2048} disabled={busy} placeholder={messages.descriptionPlaceholder} onChange={(event) => setDescription(event.target.value)} />
          </label>
          </div>
        </div>
        <footer className="ea-model-create-footer">
          <button className="ea-button" type="button" disabled={busy} onClick={onClose}>{messages.cancel}</button>
          <button className="ea-button is-primary" type="submit" disabled={busy}>{busy ? messages.creating : messages.create}</button>
        </footer>
      </form>
    </EnterpriseAdminModal>
  );
}

function EditModelDialog({
  service,
  model,
  messages,
  onClose,
  onSaved,
}: {
  readonly service: EnterpriseAdminModelsService;
  readonly model: EnterpriseAdminModel;
  readonly messages: ModelsPageMessages;
  readonly onClose: () => void;
  readonly onSaved: () => void;
}) {
  const titleId = useId();
  const nameRef = useRef<HTMLInputElement>(null);
  const [displayName, setDisplayName] = useState(model.displayName);
  const [description, setDescription] = useState(model.description);
  const [status, setStatus] = useState<EnterpriseAdminModelStatus>(model.status);
  const initialType = createTypeForModel(model.type);
  const [type, setType] = useState<EnterpriseAdminModelCreateType>(initialType);
  const [busy, setBusy] = useState(false);
  const [formIssue, setFormIssue] = useState<MessageIssue | null>(null);
  const formErrorMessage = issueMessage(formIssue, messages);

  const submit = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();
    if (busy) return;
    if (displayName.trim().length === 0) {
      setFormIssue({ key: 'nameRequired' });
      nameRef.current?.focus();
      return;
    }
    setBusy(true);
    setFormIssue(null);
    try {
      await service.updateModel(model.id, {
        displayName: displayName.trim(),
        description: description.trim(),
        status,
        // Only submit the type when the operator changed it: the published read
        // label is lossy for rerank/moderation/legacy alias models, so an
        // unchanged select must never rewrite the stored capability.
        ...(type === initialType ? {} : { type }),
      });
      onSaved();
    } catch (reason) {
      setFormIssue({ reason });
    } finally {
      setBusy(false);
    }
  };

  return (
    <EnterpriseAdminModal
      role="dialog"
      labelledBy={titleId}
      className="ea-model-edit-modal"
      overlayClassName="ea-model-edit-overlay"
      busy={busy}
      initialFocusRef={nameRef}
      onClose={onClose}
    >
      <header className="ea-drawer-header">
        <div>
          <h2 id={titleId}>{messages.editTitle}</h2>
        </div>
        <button className="ea-icon-button" type="button" aria-label={messages.close} disabled={busy} onClick={onClose}>×</button>
      </header>
      <form className="ea-drawer-form" onSubmit={(event) => void submit(event)}>
        <div className="ea-drawer-body">
          <p className="ea-drawer-hint">{messages.editDescription}</p>
          {formErrorMessage.length > 0 ? <div className="ea-message is-error" role="alert">{formErrorMessage}</div> : null}
          <label className="ea-form-field">
            <span>{messages.displayNameLabel} <em>*</em></span>
            <input ref={nameRef} value={displayName} maxLength={128} disabled={busy} placeholder={messages.displayNamePlaceholder} onChange={(event) => setDisplayName(event.target.value)} />
          </label>
          <label className="ea-form-field">
            <span>{messages.typeLabel}</span>
            <select value={type} disabled={busy} onChange={(event) => setType(event.target.value as EnterpriseAdminModelCreateType)}>
              {ENTERPRISE_ADMIN_MODEL_CREATE_TYPES.map((value) => <option key={value} value={value}>{modelTypeLabel(value, messages)}</option>)}
            </select>
          </label>
          <label className="ea-form-field">
            <span>{messages.statusLabel}</span>
            <select value={status} disabled={busy} onChange={(event) => setStatus(event.target.value === 'active' ? 'active' : 'inactive')}>
              <option value="active">{messages.statusActive}</option>
              <option value="inactive">{messages.statusInactive}</option>
            </select>
          </label>
          <label className="ea-form-field">
            <span>{messages.descriptionLabel}</span>
            <textarea value={description} rows={4} maxLength={2048} disabled={busy} placeholder={messages.descriptionPlaceholder} onChange={(event) => setDescription(event.target.value)} />
          </label>
        </div>
        <footer className="ea-drawer-footer">
          <button className="ea-button" type="button" disabled={busy} onClick={onClose}>{messages.cancel}</button>
          <button className="ea-button is-primary" type="submit" disabled={busy}>{busy ? messages.saving : messages.save}</button>
        </footer>
      </form>
    </EnterpriseAdminModal>
  );
}

function DeleteModelDialog({
  model,
  busy,
  messages,
  onClose,
  onConfirm,
}: {
  readonly model: EnterpriseAdminModel;
  readonly busy: boolean;
  readonly messages: ModelsPageMessages;
  readonly onClose: () => void;
  readonly onConfirm: () => void;
}) {
  const titleId = useId();
  const cancelRef = useRef<HTMLButtonElement>(null);
  return (
    <EnterpriseAdminModal role="alertdialog" labelledBy={titleId} busy={busy} initialFocusRef={cancelRef} onClose={onClose}>
      <h2 id={titleId}>{messages.deleteTitle}</h2>
      <p><strong>{model.displayName}</strong></p>
      <p>{messages.deleteHint}</p>
      <div className="ea-confirm-actions">
        <button ref={cancelRef} className="ea-button" type="button" disabled={busy} onClick={onClose}>{messages.cancel}</button>
        <button className="ea-button is-danger" type="button" disabled={busy} onClick={onConfirm}>{busy ? messages.deleting : messages.confirmDelete}</button>
      </div>
    </EnterpriseAdminModal>
  );
}

type GroupsNotice =
  | 'groupCreatedSuccess'
  | 'groupUpdatedSuccess'
  | 'groupDeletedSuccess'
  | 'supplierCreatedSuccess'
  | 'supplierUpdatedSuccess'
  | 'supplierDeletedSuccess'
  | 'poolSavedSuccess'
  | 'defaultAccountsSaveSuccess';

type GroupsView = 'catalog' | 'suppliers' | 'groups' | 'defaultAccounts';

function DeleteGroupsDialog({
  title,
  hint,
  name,
  busy,
  messages,
  onClose,
  onConfirm,
}: {
  readonly title: string;
  readonly hint: string;
  readonly name: string;
  readonly busy: boolean;
  readonly messages: ModelsPageMessages;
  readonly onClose: () => void;
  readonly onConfirm: () => void;
}) {
  const titleId = useId();
  const cancelRef = useRef<HTMLButtonElement>(null);
  return (
    <EnterpriseAdminModal role="alertdialog" labelledBy={titleId} busy={busy} initialFocusRef={cancelRef} onClose={onClose}>
      <h2 id={titleId}>{title}</h2>
      <p><strong>{name}</strong></p>
      <p>{hint}</p>
      <div className="ea-confirm-actions">
        <button ref={cancelRef} className="ea-button" type="button" disabled={busy} onClick={onClose}>{messages.cancel}</button>
        <button className="ea-button is-danger" type="button" disabled={busy} onClick={onConfirm}>{busy ? messages.deleting : messages.confirmDelete}</button>
      </div>
    </EnterpriseAdminModal>
  );
}

interface SupplierPanelCallbacks {
  readonly onNotice: (notice: GroupsNotice) => void;
  readonly onError: (reason: unknown) => void;
}

type SupplierDialogRequest =
  | { readonly mode: 'create'; readonly supplierType: EnterpriseAdminSupplierType }
  | { readonly mode: 'edit'; readonly supplier: EnterpriseAdminUpstreamSupplier };

function SupportedVendorCodesCell({
  supplier,
  messages,
}: {
  readonly supplier: EnterpriseAdminUpstreamSupplier;
  readonly messages: ModelsPageMessages;
}) {
  const [expanded, setExpanded] = useState(false);
  const codes = supplier.supportedVendorCodes;
  if (codes.length === 0) return <>{supplier.defaultVendorCode ?? messages.notProvided}</>;
  const text = codes.join(', ');
  if (codes.length === 1) {
    return <span className="ea-supported-vendors-plain" title={text}>{text}</span>;
  }
  return (
    <button
      type="button"
      className={`ea-supported-vendors${expanded ? ' is-expanded' : ''}`}
      aria-expanded={expanded}
      title={expanded ? undefined : text}
      onClick={() => setExpanded((current) => !current)}
    >
      <span className="ea-supported-vendors-text">{text}</span>
      <span className="ea-supported-vendors-toggle" aria-hidden="true">
        {expanded ? messages.supportedVendorsCollapse : messages.supportedVendorsExpand}
      </span>
    </button>
  );
}

function SupplierDialog({
  service,
  modelsService,
  request,
  messages,
  onClose,
  onSaved,
}: {
  readonly service: EnterpriseAdminModelGroupsService;
  readonly modelsService: EnterpriseAdminModelsService;
  readonly request: SupplierDialogRequest;
  readonly messages: ModelsPageMessages;
  readonly onClose: () => void;
  readonly onSaved: (notice: 'supplierCreatedSuccess' | 'supplierUpdatedSuccess') => void;
}) {
  const titleId = useId();
  const supplierTypeName = useId();
  const nameRef = useRef<HTMLInputElement>(null);
  const officialVendorRef = useRef<HTMLSelectElement>(null);
  const supplier = request.mode === 'edit' ? request.supplier : null;
  const fixedSupplierType = request.mode === 'create' ? request.supplierType : null;
  const isCreate = supplier === null;
  const [supplierName, setSupplierName] = useState(supplier?.supplierName ?? '');
  const [supplierType, setSupplierType] = useState<EnterpriseAdminUpstreamSupplier['supplierType']>(
    () => supplier?.supplierType ?? fixedSupplierType ?? 'official',
  );
  const [adapterCode, setAdapterCode] = useState(supplier?.adapterCode ?? '');
  const [supplierCode, setSupplierCode] = useState(supplier?.supplierCode ?? '');
  const [displayName, setDisplayName] = useState(supplier?.displayName ?? '');
  const [defaultVendorCode, setDefaultVendorCode] = useState(supplier?.defaultVendorCode ?? '');
  // Relay suppliers declare every vendor they can serve (multi-select). Rows
  // saved before the declaration existed fall back to their default vendor.
  const [supportedVendorCodes, setSupportedVendorCodes] = useState<readonly string[]>(
    supplier !== null && supplier.supportedVendorCodes.length > 0
      ? supplier.supportedVendorCodes
      : supplier?.defaultVendorCode ? [supplier.defaultVendorCode] : [],
  );
  const [regionCode, setRegionCode] = useState(supplier?.regionCode ?? '');
  const [sortOrder, setSortOrder] = useState(supplier === null ? '' : String(supplier.sortOrder));
  const [websiteUrl, setWebsiteUrl] = useState(supplier?.websiteUrl ?? '');
  const [docsUrl, setDocsUrl] = useState(supplier?.docsUrl ?? '');
  const [description, setDescription] = useState(supplier?.description ?? '');
  const [status, setStatus] = useState<'active' | 'inactive'>(supplier?.status ?? 'active');
  // An empty protocol Base URL on an existing supplier backfills from the
  // vendor's official catalog default; a typed value is never overwritten.
  const [defaultBaseUrl, setDefaultBaseUrl] = useState(() => {
    if (supplier !== null && supplier.defaultBaseUrl !== null && supplier.defaultBaseUrl.trim().length > 0) {
      return supplier.defaultBaseUrl;
    }
    return supplier?.supplierType === 'official'
      ? enterpriseAdminVendorDefaultBaseUrl(supplier.defaultVendorCode, supplier.regionCode) ?? ''
      : '';
  });
  const [protocols, setProtocols] = useState<readonly { protocolCode: EnterpriseAdminSupplierProtocolCode; baseUrl: string }[]>(() => (
    supplier !== null && supplier.protocols.length > 0
      ? supplier.protocols.map((protocol) => ({
        ...protocol,
        baseUrl: protocol.baseUrl.trim().length > 0
          ? protocol.baseUrl
          : resolveEnterpriseAdminVendorProtocolDefaultUrl(supplier.defaultVendorCode, supplier.regionCode, protocol.protocolCode)?.baseUrl ?? protocol.baseUrl,
      }))
      : []
  ));
  const [busy, setBusy] = useState(false);
  const [formIssue, setFormIssue] = useState<MessageIssue | null>(null);
  const formErrorMessage = issueMessage(formIssue, messages);

  const [vendors, setVendors] = useState<readonly EnterpriseAdminModelVendor[]>([]);
  const [vendorsState, setVendorsState] = useState<'loading' | 'ready' | 'failed'>('loading');
  const [vendorRevision, setVendorRevision] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    let current = true;
    setVendorsState('loading');
    void modelsService.listVendors(controller.signal).then((next) => {
      if (!current) return;
      setVendors(next);
      setVendorsState('ready');
    }).catch(() => {
      if (current && !controller.signal.aborted) setVendorsState('failed');
    });
    return () => {
      current = false;
      controller.abort();
    };
  }, [modelsService, vendorRevision]);

  // The last value each auto-filled field received from a vendor selection.
  // A field the operator edited afterwards no longer equals its auto value
  // and is left alone on the next vendor/region change.
  const autoSupplierNameRef = useRef('');
  const autoDisplayNameRef = useRef('');
  const autoSupplierCodeRef = useRef('');
  const autoWebsiteUrlRef = useRef('');
  const autoDocsUrlRef = useRef('');

  const vendorOptions = useMemo<readonly EnterpriseAdminModelVendor[]>(() => {
    if (defaultVendorCode.length > 0 && !vendors.some((vendor) => vendor.vendorCode === defaultVendorCode)) {
      return [...vendors, {
        id: defaultVendorCode,
        vendorCode: defaultVendorCode,
        name: defaultVendorCode,
        status: 'active',
        color: '',
        description: '',
        supportedProtocols: [],
        modelCount: 0,
      }];
    }
    return vendors;
  }, [vendors, defaultVendorCode]);

  /**
   * Protocols an official vendor speaks, in supplier-contract order.
   * The live vendor list (`supportedProtocols`) is the authority when the
   * vendor is listed; the generated catalog matrix answers for vendors the
   * list does not carry yet. `null` means the vendor is undescribed and the
   * operator stays unrestricted.
   */
  const officialSupportedProtocols = (vendorCode: string): readonly EnterpriseAdminSupplierProtocolCode[] | null => {
    const vendor = vendors.find((entry) => entry.vendorCode === vendorCode);
    if (vendor !== undefined) {
      const mapped = new Set<EnterpriseAdminSupplierProtocolCode>();
      for (const code of vendor.supportedProtocols) {
        const formCode = mapEnterpriseAdminCatalogProtocol(code);
        if (formCode !== undefined) mapped.add(formCode);
      }
      return ENTERPRISE_ADMIN_SUPPLIER_PROTOCOLS.filter((code) => mapped.has(code));
    }
    return enterpriseAdminVendorSupportedProtocols(vendorCode);
  };

  const supportedProtocols = useMemo<readonly EnterpriseAdminSupplierProtocolCode[] | null>(() => (
    supplierType === 'official' && defaultVendorCode.length > 0
      ? officialSupportedProtocols(defaultVendorCode)
      : null
    // officialSupportedProtocols reads vendors/defaultVendorCode from the closure.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  ), [supplierType, defaultVendorCode, vendors]);
  const vendorPublishesNoLlmProtocol = supportedProtocols !== null && supportedProtocols.length === 0;

  const sortedProtocols = useMemo(
    () => [...protocols].sort(
      (left, right) => ENTERPRISE_ADMIN_SUPPLIER_PROTOCOLS.indexOf(left.protocolCode)
        - ENTERPRISE_ADMIN_SUPPLIER_PROTOCOLS.indexOf(right.protocolCode),
    ),
    [protocols],
  );

  const protocolDefaultUrl = (
    vendorCode: string,
    region: string,
    protocolCode: EnterpriseAdminSupplierProtocolCode,
  ): string => resolveEnterpriseAdminVendorProtocolDefaultUrl(vendorCode, region, protocolCode)?.baseUrl ?? '';

  // Keep a row's Base URL when the operator changed it away from the previous
  // vendor/region default; otherwise follow the new official default.
  const refreshedProtocolBaseUrl = (
    row: { readonly protocolCode: EnterpriseAdminSupplierProtocolCode; readonly baseUrl: string },
    previousVendorCode: string,
    previousRegion: string,
    nextVendorCode: string,
    nextRegion: string,
  ): string => {
    const previousDefault = previousVendorCode.length > 0
      ? protocolDefaultUrl(previousVendorCode, previousRegion, row.protocolCode)
      : '';
    if (row.baseUrl.trim().length > 0 && row.baseUrl !== previousDefault) return row.baseUrl;
    return nextVendorCode.length > 0 ? protocolDefaultUrl(nextVendorCode, nextRegion, row.protocolCode) : row.baseUrl;
  };

  const refreshedDefaultBaseUrl = (
    current: string,
    previousVendorCode: string,
    previousRegion: string,
    nextVendorCode: string,
    nextRegion: string,
  ): string => {
    const previousDefault = previousVendorCode.length > 0
      ? enterpriseAdminVendorDefaultBaseUrl(previousVendorCode, previousRegion) ?? ''
      : '';
    if (current.trim().length > 0 && current !== previousDefault) return current;
    return nextVendorCode.length > 0 ? enterpriseAdminVendorDefaultBaseUrl(nextVendorCode, nextRegion) ?? '' : current;
  };

  const handleOfficialVendorChange = (nextVendorCode: string): void => {
    const previousVendorCode = defaultVendorCode;
    setDefaultVendorCode(nextVendorCode);
    if (nextVendorCode.length > 0) {
      setAdapterCode(nextVendorCode);
      const vendor = vendors.find((entry) => entry.vendorCode === nextVendorCode);
      if (vendor !== undefined) {
        const suggestedName = formatMessage(messages.officialSupplierName, { name: vendor.name });
        setSupplierName((current) => (current.trim().length === 0 || current === autoSupplierNameRef.current ? suggestedName : current));
        autoSupplierNameRef.current = suggestedName;
        setDisplayName((current) => (current.trim().length === 0 || current === autoDisplayNameRef.current ? vendor.name : current));
        autoDisplayNameRef.current = vendor.name;
        if (isCreate) {
          const suggestedCode = `${nextVendorCode}-official`;
          setSupplierCode((current) => (current.trim().length === 0 || current === autoSupplierCodeRef.current ? suggestedCode : current));
          autoSupplierCodeRef.current = suggestedCode;
        }
        if (vendor.description.trim().length > 0) {
          setDescription((current) => (current.trim().length === 0 ? vendor.description : current));
        }
      }
      const links = enterpriseAdminVendorRegionLinks(nextVendorCode, regionCode);
      if (links.websiteUrl !== undefined) {
        setWebsiteUrl((current) => (current.trim().length === 0 || current === autoWebsiteUrlRef.current ? links.websiteUrl ?? '' : current));
        autoWebsiteUrlRef.current = links.websiteUrl;
      }
      if (links.docsUrl !== undefined) {
        setDocsUrl((current) => (current.trim().length === 0 || current === autoDocsUrlRef.current ? links.docsUrl ?? '' : current));
        autoDocsUrlRef.current = links.docsUrl;
      }
    }
    const supported = nextVendorCode.length > 0 ? officialSupportedProtocols(nextVendorCode) : null;
    setProtocols((current) => {
      if (supported === null) {
        return current.map((row) => ({
          ...row,
          baseUrl: refreshedProtocolBaseUrl(row, previousVendorCode, regionCode, nextVendorCode, regionCode),
        }));
      }
      return supported.map((protocolCode) => {
        const existing = current.find((row) => row.protocolCode === protocolCode);
        return {
          protocolCode,
          baseUrl: existing === undefined
            ? protocolDefaultUrl(nextVendorCode, regionCode, protocolCode)
            : refreshedProtocolBaseUrl(existing, previousVendorCode, regionCode, nextVendorCode, regionCode),
        };
      });
    });
    if (nextVendorCode.length > 0) {
      setDefaultBaseUrl((current) => refreshedDefaultBaseUrl(current, previousVendorCode, regionCode, nextVendorCode, regionCode));
    }
  };

  const handleRegionChange = (nextRegion: string): void => {
    const previousRegion = regionCode;
    setRegionCode(nextRegion);
    if (supplierType !== 'official' || defaultVendorCode.length === 0) return;
    if (normalizeEnterpriseAdminVendorRegion(previousRegion) !== normalizeEnterpriseAdminVendorRegion(nextRegion)) {
      setProtocols((current) => current.map((row) => ({
        ...row,
        baseUrl: refreshedProtocolBaseUrl(row, defaultVendorCode, previousRegion, defaultVendorCode, nextRegion),
      })));
    }
    setDefaultBaseUrl((current) => refreshedDefaultBaseUrl(current, defaultVendorCode, previousRegion, defaultVendorCode, nextRegion));
    const links = enterpriseAdminVendorRegionLinks(defaultVendorCode, nextRegion);
    if (links.websiteUrl !== undefined) {
      setWebsiteUrl((current) => (current.trim().length === 0 || current === autoWebsiteUrlRef.current ? links.websiteUrl ?? '' : current));
      autoWebsiteUrlRef.current = links.websiteUrl;
    }
    if (links.docsUrl !== undefined) {
      setDocsUrl((current) => (current.trim().length === 0 || current === autoDocsUrlRef.current ? links.docsUrl ?? '' : current));
      autoDocsUrlRef.current = links.docsUrl;
    }
  };

  const handleSupplierTypeChange = (nextType: EnterpriseAdminUpstreamSupplier['supplierType']): void => {
    setSupplierType(nextType);
    if (nextType === 'official' && defaultVendorCode.length > 0) {
      handleOfficialVendorChange(defaultVendorCode);
    }
  };

  const toggleProtocol = (protocolCode: EnterpriseAdminSupplierProtocolCode, checked: boolean): void => {
    setProtocols((current) => {
      if (!checked) return current.filter((row) => row.protocolCode !== protocolCode);
      if (current.some((row) => row.protocolCode === protocolCode)) return current;
      return [...current, {
        protocolCode,
        baseUrl: supplierType === 'official' && defaultVendorCode.length > 0
          ? protocolDefaultUrl(defaultVendorCode, regionCode, protocolCode)
          : '',
      }];
    });
  };

  const submit = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();
    if (busy) return;
    if (supplierName.trim().length === 0) {
      setFormIssue({ key: 'supplierNameRequired' });
      nameRef.current?.focus();
      return;
    }
    if (supplierType === 'official' && defaultVendorCode.trim().length === 0) {
      setFormIssue({ key: 'officialVendorRequired' });
      officialVendorRef.current?.focus();
      return;
    }
    if (adapterCode.trim().length === 0) {
      setFormIssue({ key: 'adapterCodeRequired' });
      return;
    }
    if (protocols.length === 0) {
      setFormIssue({ key: 'protocolRequired' });
      return;
    }
    if (protocols.some((protocol) => protocol.baseUrl.trim().length === 0)) {
      setFormIssue({ key: 'protocolBaseUrlRequired' });
      return;
    }
    const sortOrderValue = sortOrder.trim().length === 0 ? undefined : Number(sortOrder.trim());
    if (sortOrderValue !== undefined && (!Number.isSafeInteger(sortOrderValue) || sortOrderValue < 0)) {
      setFormIssue({ key: 'validationFailed' });
      return;
    }
    setBusy(true);
    setFormIssue(null);
    const command: EnterpriseAdminSupplierCommand = {
      supplierName: supplierName.trim(),
      supplierType,
      adapterCode: adapterCode.trim(),
      protocols: sortedProtocols.map((protocol) => ({ protocolCode: protocol.protocolCode, baseUrl: protocol.baseUrl.trim() })),
      ...(supplier === null && supplierCode.trim().length > 0 ? { supplierCode: supplierCode.trim() } : {}),
      ...(displayName.trim().length > 0 ? { displayName: displayName.trim() } : {}),
      ...(defaultVendorCode.trim().length > 0 ? { defaultVendorCode: defaultVendorCode.trim() } : {}),
      // Official declarations are derived from the selected vendor by the
      // service; relay declarations submit the operator's multi-select.
      ...(supplierType === 'relay' ? { supportedVendorCodes } : {}),
      ...(defaultBaseUrl.trim().length > 0 ? { defaultBaseUrl: defaultBaseUrl.trim() } : {}),
      ...(regionCode.trim().length > 0 ? { regionCode: regionCode.trim() } : {}),
      ...(sortOrderValue !== undefined ? { sortOrder: sortOrderValue } : {}),
      ...(websiteUrl.trim().length > 0 ? { websiteUrl: websiteUrl.trim() } : {}),
      ...(docsUrl.trim().length > 0 ? { docsUrl: docsUrl.trim() } : {}),
      ...(description.trim().length > 0 ? { description: description.trim() } : {}),
      ...(supplier !== null ? { status } : {}),
    };
    try {
      if (supplier === null) {
        await service.createSupplier(command);
        onSaved('supplierCreatedSuccess');
      } else {
        await service.updateSupplier(supplier.id, supplier.version, command);
        onSaved('supplierUpdatedSuccess');
      }
    } catch (reason) {
      setFormIssue({ reason });
    } finally {
      setBusy(false);
    }
  };

  const dialogTitle = request.mode === 'create'
    ? (request.supplierType === 'official' ? messages.createSupplierOfficial : messages.createSupplierRelay)
    : messages.editSupplierTitle;

  return (
    <EnterpriseAdminModal
      role="dialog"
      labelledBy={titleId}
      className="ea-supplier-modal"
      overlayClassName="ea-supplier-overlay"
      busy={busy}
      initialFocusRef={nameRef}
      onClose={onClose}
    >
      <header className="ea-supplier-header">
        <div>
          <h2 id={titleId}>{dialogTitle}</h2>
        </div>
        <button className="ea-icon-button" type="button" aria-label={messages.close} disabled={busy} onClick={onClose}>×</button>
      </header>
      <form className="ea-supplier-form" onSubmit={(event) => void submit(event)}>
        <div className="ea-supplier-body">
          <p className="ea-supplier-hint">{messages.supplierDescription}</p>
          {formErrorMessage.length > 0 ? <div className="ea-message is-error" role="alert">{formErrorMessage}</div> : null}
          <div className="ea-supplier-grid">
          {supplier !== null ? (
            <fieldset className="ea-form-field ea-supplier-type-field ea-supplier-wide">
              <legend className="ea-form-label">{messages.supplierTypeLabel} <em>*</em></legend>
              <div className="ea-radio-group">
                {ENTERPRISE_ADMIN_SUPPLIER_TYPES.map((type) => (
                  <label key={type} className={`ea-radio-option${supplierType === type ? ' is-selected' : ''}`}>
                    <input
                      type="radio"
                      name={supplierTypeName}
                      value={type}
                      checked={supplierType === type}
                      disabled={busy}
                      onChange={() => handleSupplierTypeChange(type)}
                    />
                    <span>
                      <strong>{supplierTypeLabel(type, messages)}</strong>
                      <small>{type === 'official' ? messages.supplierOfficialHint : messages.supplierRelayHint}</small>
                    </span>
                  </label>
                ))}
              </div>
            </fieldset>
          ) : null}
          {supplierType === 'official' ? (
            <label className="ea-form-field">
              <span>{messages.officialVendorLabel} <em>*</em></span>
              <select
                ref={officialVendorRef}
                value={defaultVendorCode}
                disabled={busy || vendorsState !== 'ready' || vendorOptions.length === 0}
                onChange={(event) => handleOfficialVendorChange(event.target.value)}
              >
                <option value="">{messages.officialVendorPlaceholder}</option>
                {vendorOptions.map((vendor) => <option key={vendor.vendorCode} value={vendor.vendorCode}>{vendor.name} ({vendor.vendorCode})</option>)}
              </select>
              {vendorsState === 'loading' ? <small>{messages.vendorLoading}</small> : null}
              {vendorsState === 'ready' && vendors.length === 0 ? <small>{messages.vendorEmpty}</small> : null}
              {vendorsState === 'failed' ? (
                <>
                  <small>{messages.vendorLoadFailed}</small>
                  <button className="ea-button" type="button" disabled={busy} onClick={() => setVendorRevision((value) => value + 1)}>{messages.retry}</button>
                </>
              ) : null}
            </label>
          ) : (
            <VendorCodeMultiSelect
              options={vendorOptions}
              selectedCodes={supportedVendorCodes}
              busy={busy}
              disabled={vendorsState !== 'ready'}
              messages={messages}
              label={messages.supportedVendorsSelectLabel}
              placeholder={messages.supportedVendorsPlaceholder}
              emptyText={messages.vendorEmpty}
              hint={messages.supportedVendorsSelectHint}
              footer={(
                <>
                  {vendorsState === 'loading' ? <small>{messages.vendorLoading}</small> : null}
                  {vendorsState === 'ready' && vendors.length === 0 ? <small>{messages.vendorEmpty}</small> : null}
                  {vendorsState === 'failed' ? (
                    <div className="ea-inline-state">
                      <small>{messages.vendorLoadFailed}</small>
                      <button className="ea-button" type="button" disabled={busy} onClick={() => setVendorRevision((value) => value + 1)}>{messages.retry}</button>
                    </div>
                  ) : null}
                </>
              )}
              onToggle={(vendorCode, checked) => setSupportedVendorCodes((current) => (
                checked
                  ? (current.includes(vendorCode) ? current : [...current, vendorCode])
                  : current.filter((code) => code !== vendorCode)
              ))}
            />
          )}
          <label className="ea-form-field">
            <span>{messages.regionCodeLabel}</span>
            <select value={regionCode} disabled={busy} onChange={(event) => handleRegionChange(event.target.value)}>
              <option value="">{messages.regionUnspecified}</option>
              <option value="global">{messages.regionGlobal}</option>
              <option value="cn">{messages.regionCn}</option>
              {regionCode.trim().length > 0 && regionCode !== 'global' && regionCode !== 'cn' ? (
                <option value={regionCode}>{regionCode}</option>
              ) : null}
            </select>
          </label>
          <label className="ea-form-field">
            <span>{messages.supplierNameLabel} <em>*</em></span>
            <input ref={nameRef} value={supplierName} maxLength={128} disabled={busy} placeholder={messages.supplierNamePlaceholder} onChange={(event) => setSupplierName(event.target.value)} />
          </label>
          <label className="ea-form-field">
            <span>{messages.adapterCodeLabel} <em>*</em></span>
            <input value={adapterCode} maxLength={64} disabled={busy || supplierType === 'official'} placeholder="openai" onChange={(event) => setAdapterCode(event.target.value)} />
            <small>{supplierType === 'official' ? messages.adapterCodeAutoHint : messages.adapterCodeHint}</small>
          </label>
          {supplier === null ? (
            <label className="ea-form-field">
              <span>{messages.supplierCodeLabel}</span>
              <input value={supplierCode} maxLength={64} disabled={busy} onChange={(event) => setSupplierCode(event.target.value)} />
              <small>{messages.supplierCodeHint}</small>
            </label>
          ) : null}
          <label className="ea-form-field">
            <span>{messages.displayNameLabel}</span>
            <input value={displayName} maxLength={128} disabled={busy} onChange={(event) => setDisplayName(event.target.value)} />
          </label>
          <label className="ea-form-field">
            <span>{messages.defaultBaseUrlLabel}</span>
            <input value={defaultBaseUrl} maxLength={512} disabled={busy} placeholder="https://api.example.com/v1" onChange={(event) => setDefaultBaseUrl(event.target.value)} />
          </label>
          <fieldset className="ea-form-field ea-protocol-field ea-supplier-wide">
            <legend className="ea-form-label">{messages.protocolsLabel} <em>*</em></legend>
            <div className="ea-protocol-options">
              {ENTERPRISE_ADMIN_SUPPLIER_PROTOCOLS.map((code) => {
                const checked = protocols.some((row) => row.protocolCode === code);
                const unsupported = supportedProtocols !== null && !supportedProtocols.includes(code);
                return (
                  <label key={code} className={`ea-protocol-option${checked ? ' is-checked' : ''}${unsupported ? ' is-disabled' : ''}`}>
                    <input
                      type="checkbox"
                      checked={checked}
                      disabled={busy || unsupported}
                      onChange={(event) => toggleProtocol(code, event.target.checked)}
                    />
                    <span>{supplierProtocolLabel(code, messages)}</span>
                  </label>
                );
              })}
            </div>
            {supplierType === 'official' && vendorPublishesNoLlmProtocol ? <small>{messages.protocolsNativeOnly}</small> : null}
            {supplierType === 'official' && defaultVendorCode.length > 0 ? <small>{messages.protocolsAutoHint}</small> : null}
            {sortedProtocols.map((protocol) => (
              <div className="ea-protocol-row" key={protocol.protocolCode}>
                <span>{supplierProtocolLabel(protocol.protocolCode, messages)}</span>
                <input
                  aria-label={formatMessage(messages.protocolBaseUrlFor, { protocol: supplierProtocolLabel(protocol.protocolCode, messages) })}
                  value={protocol.baseUrl}
                  maxLength={512}
                  disabled={busy}
                  placeholder="https://api.example.com/v1"
                  onChange={(event) => setProtocols((rows) => rows.map((row) => row.protocolCode === protocol.protocolCode ? { ...row, baseUrl: event.target.value } : row))}
                />
                {supplierType === 'official' && defaultVendorCode.length > 0
                  && resolveEnterpriseAdminVendorProtocolDefaultUrl(defaultVendorCode, regionCode, protocol.protocolCode) === undefined ? (
                    <small>{messages.protocolNoDefault}</small>
                  ) : null}
              </div>
            ))}
          </fieldset>
          <label className="ea-form-field">
            <span>{messages.sortOrderLabel}</span>
            <input value={sortOrder} inputMode="numeric" maxLength={10} disabled={busy} onChange={(event) => setSortOrder(event.target.value)} />
          </label>
          <label className="ea-form-field">
            <span>{messages.websiteUrlLabel}</span>
            <input value={websiteUrl} maxLength={512} disabled={busy} onChange={(event) => setWebsiteUrl(event.target.value)} />
          </label>
          <label className="ea-form-field">
            <span>{messages.docsUrlLabel}</span>
            <input value={docsUrl} maxLength={512} disabled={busy} onChange={(event) => setDocsUrl(event.target.value)} />
          </label>
          {supplier !== null ? (
            <label className="ea-form-field">
              <span>{messages.statusLabel}</span>
              <select value={status} disabled={busy} onChange={(event) => setStatus(event.target.value === 'active' ? 'active' : 'inactive')}>
                <option value="active">{messages.statusActive}</option>
                <option value="inactive">{messages.statusInactive}</option>
              </select>
            </label>
          ) : null}
          <label className="ea-form-field ea-supplier-wide">
            <span>{messages.descriptionLabel}</span>
            <textarea value={description} rows={4} maxLength={2048} disabled={busy} placeholder={messages.descriptionPlaceholder} onChange={(event) => setDescription(event.target.value)} />
          </label>
          </div>
        </div>
        <footer className="ea-supplier-footer">
          <button className="ea-button" type="button" disabled={busy} onClick={onClose}>{messages.cancel}</button>
          <button className="ea-button is-primary" type="submit" disabled={busy}>{busy ? messages.saving : messages.save}</button>
        </footer>
      </form>
    </EnterpriseAdminModal>
  );
}

function SuppliersPanel({
  service,
  modelsService,
  locale,
  messages,
  onNotice,
  onError,
}: {
  readonly service: EnterpriseAdminModelGroupsService;
  readonly modelsService: EnterpriseAdminModelsService;
  readonly locale: 'zh-CN' | 'en-US';
  readonly messages: ModelsPageMessages;
} & SupplierPanelCallbacks) {
  const [keyword, setKeyword] = useState('');
  const [debouncedKeyword, setDebouncedKeyword] = useState('');
  const [supplierType, setSupplierType] = useState<'' | EnterpriseAdminSupplierType>('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [result, setResult] = useState<Awaited<ReturnType<EnterpriseAdminModelGroupsService['listSuppliers']>> | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<MessageIssue | null>(null);
  const [revision, setRevision] = useState(0);
  const [dialog, setDialog] = useState<SupplierDialogRequest | null>(null);
  const [createMenuOpen, setCreateMenuOpen] = useState(false);
  const createMenuRef = useRef<HTMLDivElement>(null);
  const createTriggerRef = useRef<HTMLButtonElement>(null);
  const [pendingDelete, setPendingDelete] = useState<EnterpriseAdminUpstreamSupplier | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [initializeBusy, setInitializeBusy] = useState(false);
  const requestRevision = useRef(0);
  const errorMessage = groupsIssueMessage(error, messages);
  const suppliers = result?.items ?? [];
  const totalPages = Math.max(1, Math.ceil((result?.total ?? 0) / (result?.pageSize ?? pageSize)));
  const refresh = useCallback((): void => setRevision((value) => value + 1), []);

  useEffect(() => {
    if (!createMenuOpen) return undefined;
    const onPointerDown = (event: MouseEvent): void => {
      if (createMenuRef.current !== null && event.target instanceof Node && !createMenuRef.current.contains(event.target)) {
        setCreateMenuOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key !== 'Escape') return;
      setCreateMenuOpen(false);
      createTriggerRef.current?.focus();
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [createMenuOpen]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedKeyword(keyword.trim());
      setPage(1);
    }, SEARCH_DEBOUNCE_MS);
    return () => window.clearTimeout(timer);
  }, [keyword]);

  useEffect(() => {
    const controller = new AbortController();
    const request = ++requestRevision.current;
    setLoading(true);
    setError(null);
    void service.listSuppliers({
      page,
      pageSize,
      signal: controller.signal,
      ...(debouncedKeyword.length > 0 ? { keyword: debouncedKeyword } : {}),
      ...(supplierType !== '' ? { supplierType } : {}),
    }).then((next) => {
      if (request !== requestRevision.current || controller.signal.aborted) return;
      setResult(next);
      const lastPage = Math.max(1, Math.ceil(next.total / next.pageSize));
      if (next.page > lastPage) setPage(lastPage);
    }).catch((reason: unknown) => {
      if (request === requestRevision.current && !controller.signal.aborted) setError({ reason });
    }).finally(() => {
      if (request === requestRevision.current && !controller.signal.aborted) setLoading(false);
    });
    return () => { controller.abort(); };
  }, [debouncedKeyword, page, pageSize, revision, service, supplierType]);

  const resetFilters = (): void => {
    setKeyword('');
    setSupplierType('');
    setPage(1);
  };

  const initializeSuppliers = async (): Promise<void> => {
    if (initializeBusy) return;
    setInitializeBusy(true);
    try {
      const initialized = await service.initializeSuppliers();
      showSuccessToast(formatMessage(messages.suppliersInitializedSuccess, {
        total: initialized.total,
        created: initialized.created,
        updated: initialized.updated,
        skipped: initialized.skipped,
      }));
      refresh();
    } catch (reason) {
      onError(reason);
    } finally {
      setInitializeBusy(false);
    }
  };

  const confirmDelete = async (): Promise<void> => {
    if (pendingDelete === null || deleteBusy) return;
    setDeleteBusy(true);
    try {
      await service.deleteSupplier(pendingDelete.id, pendingDelete.version);
      setPendingDelete(null);
      onNotice('supplierDeletedSuccess');
      refresh();
    } catch (reason) {
      onError(reason);
      setPendingDelete(null);
    } finally {
      setDeleteBusy(false);
    }
  };

  return (
    <section className="ea-panel ea-table-panel">
      <div className="ea-table-toolbar">
        <label className="ea-search-field">
          <input
            value={keyword}
            placeholder={messages.poolSearchPlaceholder}
            aria-label={messages.search}
            onChange={(event) => setKeyword(event.target.value)}
          />
          {keyword.length > 0 ? <button type="button" aria-label={messages.resetFilters} onClick={resetFilters}>×</button> : null}
        </label>
        <label className="ea-select-field ea-inline-filter">
          <select
            aria-label={messages.supplierTypeLabel}
            value={supplierType}
            disabled={loading}
            onChange={(event) => {
              setSupplierType(event.target.value === 'official' || event.target.value === 'relay' ? event.target.value : '');
              setPage(1);
            }}
          >
            <option value="">{messages.tabAll}</option>
            <option value="official">{messages.supplierOfficial}</option>
            <option value="relay">{messages.supplierRelay}</option>
          </select>
        </label>
        <span className="ea-toolbar-spacer" />
        <button className="ea-button" type="button" disabled={loading} onClick={refresh}>{messages.retry}</button>
        <button className="ea-button" type="button" disabled={loading || initializeBusy} onClick={() => void initializeSuppliers()}>
          {initializeBusy ? messages.initializingSuppliers : messages.initializeSuppliers}
        </button>
        <div
          className="ea-split-create"
          ref={createMenuRef}
          onMouseEnter={() => setCreateMenuOpen(true)}
          onMouseLeave={() => setCreateMenuOpen(false)}
        >
          <button
            ref={createTriggerRef}
            className="ea-button is-primary ea-split-create-trigger"
            type="button"
            aria-haspopup="menu"
            aria-expanded={createMenuOpen}
            onClick={() => setCreateMenuOpen(true)}
          >
            + {messages.createSupplier}
            <span className="ea-split-create-caret" aria-hidden="true">▾</span>
          </button>
          {createMenuOpen ? (
            <div className="ea-split-create-popover">
              <div className="ea-split-create-menu" role="menu" aria-label={messages.createSupplier}>
                <button
                  className="ea-split-create-item"
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setCreateMenuOpen(false);
                    setDialog({ mode: 'create', supplierType: 'official' });
                  }}
                >
                  {messages.createSupplierOfficial}
                </button>
                <button
                  className="ea-split-create-item"
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setCreateMenuOpen(false);
                    setDialog({ mode: 'create', supplierType: 'relay' });
                  }}
                >
                  {messages.createSupplierRelay}
                </button>
              </div>
            </div>
          ) : null}
        </div>
      </div>
      <div className="ea-table-scroll">
        <table className="ea-table ea-models-suppliers-table">
          <thead>
            <tr>
              <th>{messages.supplierNameLabel}</th>
              <th>{messages.supplierTypeLabel}</th>
              <th>{messages.adapterCodeLabel}</th>
              <th>{messages.supportedVendorsLabel}</th>
              <th>{messages.regionCodeLabel}</th>
              <th>{messages.status}</th>
              <th className="ea-action-cell">{messages.actions}</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan={7}><TableState title={messages.suppliersLoading} loading /></td></tr>
            ) : errorMessage.length > 0 ? (
              <tr><td colSpan={7}><TableState alert title={messages.suppliersLoadFailed} description={errorMessage} action={<button className="ea-button" type="button" onClick={refresh}>{messages.retry}</button>} /></td></tr>
            ) : suppliers.length > 0 ? suppliers.map((supplier) => (
              <tr key={supplier.id}>
                <td>
                  <strong>{supplier.displayName.length > 0 ? supplier.displayName : supplier.supplierName}</strong>
                  <br />
                  <small>{supplier.supplierCode}</small>
                </td>
                <td>{supplierTypeLabel(supplier.supplierType, messages)}</td>
                <td>{supplier.adapterCode}</td>
                <td className="ea-supported-vendors-cell">
                  <SupportedVendorCodesCell supplier={supplier} messages={messages} />
                </td>
                <td>{supplier.regionCode ?? messages.notProvided}</td>
                <td>
                  <span className={`ea-status-badge is-${supplier.status === 'active' ? 'active' : 'inactive'}`}>
                    <i />{upstreamStatusLabel(supplier.status, messages)}
                  </span>
                </td>
                <td className="ea-action-cell">
                  <button type="button" onClick={() => setDialog({ mode: 'edit', supplier })}>{messages.edit}</button>
                  <button type="button" onClick={() => setPendingDelete(supplier)}>{messages.delete}</button>
                </td>
              </tr>
            )) : (
              <tr>
                <td colSpan={7}>
                  <TableState
                    title={debouncedKeyword.length > 0 || supplierType.length > 0 ? messages.noResults : messages.suppliersEmpty}
                    description={debouncedKeyword.length > 0 || supplierType.length > 0 ? messages.noResultsHint : messages.suppliersEmptyHint}
                    action={debouncedKeyword.length > 0 || supplierType.length > 0
                      ? <button className="ea-button" type="button" onClick={resetFilters}>{messages.resetFilters}</button>
                      : undefined}
                  />
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <Pagination
        page={result?.page ?? page}
        pageSize={result?.pageSize ?? pageSize}
        totalPages={totalPages}
        total={result?.total ?? 0}
        loading={loading}
        messages={messages}
        locale={locale}
        onPage={setPage}
        onPageSize={(size) => { setPageSize(size); setPage(1); }}
      />
      {dialog !== null ? (
        <SupplierDialog
          key={dialog.mode === 'create'
            ? `create-${dialog.supplierType}`
            : `edit-${dialog.supplier.id}-${dialog.supplier.version}`}
          service={service}
          modelsService={modelsService}
          request={dialog}
          messages={messages}
          onClose={() => setDialog(null)}
          onSaved={(notice) => {
            setDialog(null);
            onNotice(notice);
            refresh();
          }}
        />
      ) : null}
      {pendingDelete !== null ? (
        <DeleteGroupsDialog
          title={messages.deleteSupplierTitle}
          hint={messages.deleteSupplierHint}
          name={pendingDelete.displayName.length > 0 ? pendingDelete.displayName : pendingDelete.supplierName}
          busy={deleteBusy}
          messages={messages}
          onClose={() => { if (!deleteBusy) setPendingDelete(null); }}
          onConfirm={() => void confirmDelete()}
        />
      ) : null}
    </section>
  );
}

/**
 * Groups workspace behind the `groups` view tab: account groups listed on
 * the left, the selected group's accounts (pool) on the right. Group
 * configuration swaps the right pane; creating a group lives in the left
 * pane header, shown with the group list it acts on.
 */
export function GroupsWorkspace({
  service,
  groups,
  groupsState,
  messages,
  onNotice,
  onError,
  onRetryGroups,
  onGroupChanged,
}: {
  readonly service: EnterpriseAdminModelGroupsService;
  readonly groups: readonly EnterpriseAdminUpstreamAccountGroup[];
  readonly groupsState: 'loading' | 'ready' | 'failed';
  readonly messages: ModelsPageMessages;
  readonly onNotice: (notice: GroupsNotice) => void;
  readonly onError: (reason: unknown) => void;
  readonly onRetryGroups: () => void;
  readonly onGroupChanged: () => void;
}) {
  const [keyword, setKeyword] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [rightView, setRightView] = useState<'pool' | 'config'>('pool');
  const [editor, setEditor] = useState<EnterpriseAdminUpstreamAccountGroup | null | undefined>(undefined);

  const filteredGroups = useMemo(() => {
    const term = keyword.trim().toLowerCase();
    if (term.length === 0) return groups;
    return groups.filter((group) => group.groupName.toLowerCase().includes(term) || group.groupCode.toLowerCase().includes(term));
  }, [groups, keyword]);

  const selectedGroup = groups.find((group) => group.id === selectedId) ?? null;

  const selectGroup = (groupId: string): void => {
    setSelectedId(groupId);
    setRightView('pool');
  };

  useEffect(() => {
    if (groups.length === 0) {
      if (selectedId !== null) setSelectedId(null);
      return;
    }
    if (selectedId === null || !groups.some((group) => group.id === selectedId)) {
      setSelectedId(groups[0]?.id ?? null);
      setRightView('pool');
    }
  }, [groups, selectedId]);

  return (
    <div className="ea-groups-workspace">
      <section className="ea-panel ea-groups-list-panel">
        <div className="ea-groups-list-header">
          <strong>{messages.viewGroups}</strong>
          <button className="ea-button is-primary" type="button" disabled={groupsState === 'loading'} onClick={() => setEditor(null)}>
            + {messages.createGroup}
          </button>
        </div>
        <label className="ea-search-field">
          <input
            value={keyword}
            placeholder={messages.groupSearchPlaceholder}
            aria-label={messages.search}
            onChange={(event) => setKeyword(event.target.value)}
          />
          {keyword.length > 0 ? <button type="button" aria-label={messages.resetFilters} onClick={() => setKeyword('')}>×</button> : null}
        </label>
        {groupsState === 'loading' ? (
          <TableState title={messages.groupsLoading} loading />
        ) : groupsState === 'failed' ? (
          <TableState alert title={messages.groupsLoadFailed} action={<button className="ea-button" type="button" onClick={onRetryGroups}>{messages.retry}</button>} />
        ) : filteredGroups.length > 0 ? (
          <div className="ea-group-list">
            {filteredGroups.map((group) => (
              <button
                key={group.id}
                type="button"
                className={`ea-group-list-item${group.id === selectedGroup?.id ? ' is-active' : ''}`}
                aria-pressed={group.id === selectedGroup?.id}
                onClick={() => selectGroup(group.id)}
              >
                <strong>{group.groupName}</strong>
                <small>
                  <span className="ea-group-list-multiplier">×{formatSaleMultiplier(group.saleMultiplier)}</span>
                  {group.groupCode}{group.isDefault ? ` · ${messages.isDefaultLabel}` : ''}
                </small>
              </button>
            ))}
          </div>
        ) : (
          <TableState
            title={keyword.trim().length > 0 ? messages.noResults : messages.groupsEmpty}
            description={keyword.trim().length > 0 ? messages.noResultsHint : messages.groupsEmptyHint}
          />
        )}
      </section>
      <section className="ea-groups-detail-panel">
        {selectedGroup !== null ? (
          <>
            <div className="ea-groups-detail-header">
              <strong>{selectedGroup.groupName}</strong>
              <span className="ea-toolbar-spacer" />
              {rightView === 'pool' ? (
                <button className="ea-button" type="button" onClick={() => setEditor(selectedGroup)}>{messages.edit}</button>
              ) : (
                <button className="ea-button" type="button" onClick={() => setRightView('pool')}>{messages.viewPool}</button>
              )}
            </div>
            {rightView === 'pool' ? (
              <AccountPoolPanel
                key={`pool-${selectedGroup.id}-${selectedGroup.version}`}
                service={service}
                group={selectedGroup}
                messages={messages}
                onNotice={onNotice}
                onGroupChanged={onGroupChanged}
              />
            ) : (
              <GroupConfigPanel
                key={`config-${selectedGroup.id}-${selectedGroup.version}`}
                service={service}
                group={selectedGroup}
                messages={messages}
                onNotice={onNotice}
                onError={onError}
                onGroupChanged={onGroupChanged}
                onDeleted={() => {
                  setSelectedId(null);
                  setRightView('pool');
                  onGroupChanged();
                }}
              />
            )}
          </>
        ) : (
          <section className="ea-panel">
            <p className="ea-drawer-hint">{messages.groupsEmptyHint}</p>
          </section>
        )}
      </section>
      {editor !== undefined ? (
        <AccountGroupDialog
          key={editor?.id ?? 'new-group'}
          service={service}
          group={editor}
          messages={messages}
          locale={messages.locale === 'en-US' ? 'en-US' : 'zh-CN'}
          onClose={() => setEditor(undefined)}
          onSaved={(group, created) => {
            setEditor(undefined);
            onNotice(created ? 'groupCreatedSuccess' : 'groupUpdatedSuccess');
            setSelectedId(group.id);
            setRightView('pool');
            onGroupChanged();
          }}
        />
      ) : null}
    </div>
  );
}

interface PoolRowState {
  readonly selected: boolean;
  readonly enabled: boolean;
  readonly priority: string;
  readonly routingWeight: string;
  readonly supportedModelsText: string;
}

function PoolDialog({
  service,
  group,
  members,
  messages,
  onClose,
  onSaved,
}: {
  readonly service: EnterpriseAdminModelGroupsService;
  readonly group: EnterpriseAdminUpstreamAccountGroup;
  readonly members: readonly EnterpriseAdminAccountGroupMember[];
  readonly messages: ModelsPageMessages;
  readonly onClose: () => void;
  readonly onSaved: () => void;
}) {
  const titleId = useId();
  const [keyword, setKeyword] = useState('');
  const [debouncedKeyword, setDebouncedKeyword] = useState('');
  const [accounts, setAccounts] = useState<readonly EnterpriseAdminUpstreamAccount[]>([]);
  const [accountsLoading, setAccountsLoading] = useState(true);
  const [accountsError, setAccountsError] = useState<MessageIssue | null>(null);
  const [rows, setRows] = useState<Readonly<Record<string, PoolRowState>>>({});
  const [busy, setBusy] = useState(false);
  const [formIssue, setFormIssue] = useState<MessageIssue | null>(null);
  const formErrorMessage = issueMessage(formIssue, messages);
  const accountsErrorMessage = groupsIssueMessage(accountsError, messages);
  const memberByAccountId = useMemo(
    () => new Map(members.map((member) => [member.accountId, member])),
    [members],
  );

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedKeyword(keyword.trim()), SEARCH_DEBOUNCE_MS);
    return () => window.clearTimeout(timer);
  }, [keyword]);

  useEffect(() => {
    const controller = new AbortController();
    let current = true;
    setAccountsLoading(true);
    setAccountsError(null);
    void service.listAccounts({
      page: 1,
      pageSize: 100,
      signal: controller.signal,
      ...(debouncedKeyword.length > 0 ? { keyword: debouncedKeyword } : {}),
    }).then((next) => {
      if (!current || controller.signal.aborted) return;
      setAccounts(next.items);
      setRows((previous) => {
        const merged: Record<string, PoolRowState> = { ...previous };
        for (const account of next.items) {
          if (merged[account.id] !== undefined) continue;
          const member = memberByAccountId.get(account.id);
          merged[account.id] = member === undefined
            ? { selected: false, enabled: true, priority: '', routingWeight: '', supportedModelsText: '' }
            : {
              selected: true,
              enabled: member.enabled,
              priority: String(member.priority),
              routingWeight: String(member.routingWeight),
              supportedModelsText: formatModelEntryLines(member.supportedModels),
            };
        }
        return merged;
      });
    }).catch((reason: unknown) => {
      if (current && !controller.signal.aborted) setAccountsError({ reason });
    }).finally(() => {
      if (current && !controller.signal.aborted) setAccountsLoading(false);
    });
    return () => {
      current = false;
      controller.abort();
    };
  }, [debouncedKeyword, memberByAccountId, service]);

  const updateRow = (accountId: string, patch: Partial<PoolRowState>): void => {
    setRows((previous) => ({
      ...previous,
      [accountId]: { selected: false, enabled: true, priority: '', routingWeight: '', supportedModelsText: '', ...previous[accountId], ...patch },
    }));
  };

  const parseOptionalInt = (text: string): number | null | undefined => {
    const trimmed = text.trim();
    if (trimmed.length === 0) return undefined;
    const value = Number(trimmed);
    return Number.isSafeInteger(value) && value >= 0 ? value : null;
  };

  const submit = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();
    if (busy) return;
    // The pool list only contains one account page. Seed the replacement with
    // every existing member so accounts outside that page (and accounts in
    // other groups) keep their memberships and per-group configuration.
    const commandsByAccountId = new Map<string, EnterpriseAdminAccountGroupMemberCommand>(
      members.map((member) => [member.accountId, {
        accountId: member.accountId,
        enabled: member.enabled,
        priority: member.priority,
        routingWeight: member.routingWeight,
        supportedModels: member.supportedModels,
      }]),
    );
    for (const account of accounts) {
      const row = rows[account.id];
      if (row === undefined) continue;
      if (!row.selected) {
        commandsByAccountId.delete(account.id);
        continue;
      }
      const priority = parseOptionalInt(row.priority);
      const routingWeight = parseOptionalInt(row.routingWeight);
      const supportedModels = parseModelEntryLines(row.supportedModelsText);
      if (priority === null || routingWeight === null || supportedModels === null) {
        setFormIssue({ key: 'validationFailed' });
        return;
      }
      commandsByAccountId.set(account.id, {
        accountId: account.id,
        enabled: row.enabled,
        ...(priority !== undefined ? { priority } : {}),
        ...(routingWeight !== undefined ? { routingWeight } : {}),
        supportedModels,
      });
    }
    setBusy(true);
    setFormIssue(null);
    try {
      await service.replaceMembers(group.id, group.version, [...commandsByAccountId.values()]);
      onSaved();
    } catch (reason) {
      setFormIssue({ reason });
    } finally {
      setBusy(false);
    }
  };

  return (
    <EnterpriseAdminModal
      role="dialog"
      labelledBy={titleId}
      className="ea-pool-modal"
      overlayClassName="ea-pool-overlay"
      busy={busy}
      onClose={onClose}
    >
      <header className="ea-drawer-header">
        <div>
          <h2 id={titleId}>{messages.editPoolTitle}</h2>
        </div>
        <button className="ea-icon-button" type="button" aria-label={messages.close} disabled={busy} onClick={onClose}>×</button>
      </header>
      <form className="ea-drawer-form" onSubmit={(event) => void submit(event)}>
        <div className="ea-drawer-body">
          <p className="ea-drawer-hint">{messages.poolDescription}</p>
          {formErrorMessage.length > 0 ? <div className="ea-message is-error" role="alert">{formErrorMessage}</div> : null}
          <label className="ea-search-field">
            <input
              value={keyword}
              placeholder={messages.poolSearchPlaceholder}
              aria-label={messages.search}
              disabled={busy}
              onChange={(event) => setKeyword(event.target.value)}
            />
          </label>
          {accountsLoading ? (
            <TableState title={messages.accountsLoading} loading />
          ) : accountsErrorMessage.length > 0 ? (
            <TableState alert title={messages.accountsLoadFailed} description={accountsErrorMessage} />
          ) : accounts.length === 0 ? (
            <TableState title={messages.accountsEmpty} />
          ) : accounts.map((account) => {
            const row = rows[account.id] ?? { selected: false, enabled: true, priority: '', routingWeight: '', supportedModelsText: '' };
            return (
              <div className="ea-form-field" key={account.id}>
                <label>
                  <input
                    type="checkbox"
                    checked={row.selected}
                    disabled={busy}
                    onChange={(event) => updateRow(account.id, { selected: event.target.checked })}
                  />{' '}
                  <strong>{account.accountName}</strong> <small>({account.accountCode} · {messages.vendor}: {account.supplierCode})</small>
                </label>
                {row.selected ? (
                  <div className="ea-table-toolbar">
                    <label>
                      <input type="checkbox" checked={row.enabled} disabled={busy} onChange={(event) => updateRow(account.id, { enabled: event.target.checked })} /> {messages.poolEnabledLabel}
                    </label>
                    <label>
                      {messages.poolPriorityLabel}{' '}
                      <input value={row.priority} inputMode="numeric" disabled={busy} onChange={(event) => updateRow(account.id, { priority: event.target.value })} />
                    </label>
                    <label>
                      {messages.poolWeightLabel}{' '}
                      <input value={row.routingWeight} inputMode="numeric" disabled={busy} onChange={(event) => updateRow(account.id, { routingWeight: event.target.value })} />
                    </label>
                  </div>
                ) : null}
                {row.selected ? (
                  <label className="ea-form-field">
                    <span>{messages.memberSupportedModelsLabel}</span>
                    <textarea
                      value={row.supportedModelsText}
                      rows={3}
                      disabled={busy}
                      placeholder="openai=gpt-4o,gpt-4o-mini"
                      onChange={(event) => updateRow(account.id, { supportedModelsText: event.target.value })}
                    />
                    <small>{messages.memberSupportedModelsHint}</small>
                  </label>
                ) : null}
              </div>
            );
          })}
        </div>
        <footer className="ea-drawer-footer">
          <button className="ea-button" type="button" disabled={busy} onClick={onClose}>{messages.cancel}</button>
          <button className="ea-button is-primary" type="submit" disabled={busy}>{busy ? messages.saving : messages.save}</button>
        </footer>
      </form>
    </EnterpriseAdminModal>
  );
}

function AccountPoolPanel({
  service,
  group,
  messages,
  onNotice,
  onGroupChanged,
}: {
  readonly service: EnterpriseAdminModelGroupsService;
  readonly group: EnterpriseAdminUpstreamAccountGroup;
  readonly messages: ModelsPageMessages;
  readonly onNotice: (notice: GroupsNotice) => void;
  readonly onGroupChanged: () => void;
}) {
  const [members, setMembers] = useState<readonly EnterpriseAdminAccountGroupMember[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<MessageIssue | null>(null);
  const [revision, setRevision] = useState(0);
  const [editing, setEditing] = useState(false);
  const errorMessage = groupsIssueMessage(error, messages);
  const refresh = useCallback((): void => setRevision((value) => value + 1), []);

  useEffect(() => {
    const controller = new AbortController();
    let current = true;
    setLoading(true);
    setError(null);
    void service.listMembers(group.id, controller.signal).then((next) => {
      if (current && !controller.signal.aborted) setMembers(next);
    }).catch((reason: unknown) => {
      if (current && !controller.signal.aborted) setError({ reason });
    }).finally(() => {
      if (current && !controller.signal.aborted) setLoading(false);
    });
    return () => {
      current = false;
      controller.abort();
    };
  }, [group.id, revision, service]);

  return (
    <section className="ea-panel ea-table-panel">
      <div className="ea-table-toolbar">
        <span>{group.groupName}</span>
        <span className="ea-toolbar-spacer" />
        <button className="ea-button" type="button" disabled={loading} onClick={refresh}>{messages.retry}</button>
        <button className="ea-button is-primary" type="button" disabled={loading} onClick={() => setEditing(true)}>+ {messages.poolAddAccount}</button>
      </div>
      <div className="ea-table-scroll">
        <table className="ea-table ea-models-pool-table">
          <thead>
            <tr>
              <th>{messages.poolAccountLabel}</th>
              <th>{messages.status}</th>
              <th>{messages.poolPriorityLabel}</th>
              <th>{messages.poolWeightLabel}</th>
              <th>{messages.supportedModelsLabel}</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan={5}><TableState title={messages.poolLoading} loading /></td></tr>
            ) : errorMessage.length > 0 ? (
              <tr><td colSpan={5}><TableState alert title={messages.poolLoadFailed} description={errorMessage} action={<button className="ea-button" type="button" onClick={refresh}>{messages.retry}</button>} /></td></tr>
            ) : members.length > 0 ? members.map((member) => (
              <tr key={member.id}>
                <td>
                  <strong>{member.accountName}</strong>
                  <br />
                  <small>{member.accountCode}</small>
                </td>
                <td>
                  <span className={`ea-status-badge is-${member.enabled ? 'active' : 'inactive'}`}>
                    <i />{member.enabled ? messages.statusActive : messages.statusInactive}
                  </span>
                </td>
                <td>{member.priority}</td>
                <td>{member.routingWeight}</td>
                <td>
                  {member.supportedModels.length > 0
                    ? <small>{formatModelEntryLines(member.supportedModels)}</small>
                    : <small>{messages.memberSupportedModelsInherited}</small>}
                </td>
              </tr>
            )) : (
              <tr>
                <td colSpan={5}>
                  <TableState title={messages.poolEmpty} description={messages.poolEmptyHint} />
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      {editing ? (
        <PoolDialog
          service={service}
          group={group}
          members={members}
          messages={messages}
          onClose={() => setEditing(false)}
          onSaved={() => {
            setEditing(false);
            onNotice('poolSavedSuccess');
            onGroupChanged();
            refresh();
          }}
        />
      ) : null}
    </section>
  );
}

interface GroupFormState {
  readonly groupName: string;
  readonly groupCode: string;
  readonly groupType: EnterpriseAdminUpstreamAccountGroup['groupType'];
  readonly modalities: readonly string[];
  readonly supportedVendorsText: string;
  readonly supportedModelsText: string;
  readonly routingStrategy: EnterpriseAdminUpstreamAccountGroup['routingStrategy'];
  readonly fallbackMode: EnterpriseAdminUpstreamAccountGroup['fallbackMode'];
  readonly priority: string;
  readonly saleMultiplier: string;
  readonly tags: readonly string[];
  readonly description: string;
  readonly status: 'active' | 'inactive';
  readonly makeDefault: boolean;
}

function groupFormState(group: EnterpriseAdminUpstreamAccountGroup | null): GroupFormState {
  return {
    groupName: group?.groupName ?? '',
    groupCode: group?.groupCode ?? '',
    groupType: group?.groupType ?? 'llm',
    modalities: group?.modalities ?? [],
    supportedVendorsText: group?.supportedVendors.join('\n') ?? '',
    supportedModelsText: group === null ? '' : formatModelEntryLines(group.supportedModels),
    routingStrategy: group?.routingStrategy ?? 'weighted',
    fallbackMode: group?.fallbackMode ?? 'none',
    priority: group === null ? '' : String(group.priority),
    saleMultiplier: group?.saleMultiplier ?? '',
    tags: group?.tags ?? [],
    description: group?.description ?? '',
    status: group?.status ?? 'active',
    makeDefault: false,
  };
}

function groupCommandFromState(state: GroupFormState, editing: boolean): EnterpriseAdminAccountGroupCommand | null {
  const supportedModels = parseModelEntryLines(state.supportedModelsText);
  if (supportedModels === null) return null;
  const priorityText = state.priority.trim();
  const priority = priorityText.length === 0 ? undefined : Number(priorityText);
  if (priority !== undefined && (!Number.isSafeInteger(priority) || priority < 0)) return null;
  return {
    groupName: state.groupName.trim(),
    ...(!editing && state.groupCode.trim().length > 0 ? { groupCode: state.groupCode.trim() } : {}),
    groupType: state.groupType,
    modalities: ENTERPRISE_ADMIN_ACCOUNT_GROUP_MODALITIES.filter((modality) => state.modalities.includes(modality)),
    supportedVendors: parseVendorLines(state.supportedVendorsText),
    supportedModels,
    routingStrategy: state.routingStrategy,
    fallbackMode: state.fallbackMode,
    ...(priority !== undefined ? { priority } : {}),
    ...(state.saleMultiplier.trim().length > 0 ? { saleMultiplier: state.saleMultiplier.trim() } : {}),
    tags: ENTERPRISE_ADMIN_ACCOUNT_GROUP_TAGS.filter((tag) => state.tags.includes(tag)),
    description: state.description.trim().length > 0 ? state.description.trim() : null,
    ...(editing ? { status: state.status } : {}),
    ...(editing && state.makeDefault ? { isDefault: true } : {}),
  };
}

function GroupFormFields({
  state,
  onChange,
  editing,
  busy,
  messages,
}: {
  readonly state: GroupFormState;
  readonly onChange: (patch: Partial<GroupFormState>) => void;
  readonly editing: boolean;
  readonly busy: boolean;
  readonly messages: ModelsPageMessages;
}) {
  const toggleValue = (values: readonly string[], value: string): readonly string[] =>
    values.includes(value) ? values.filter((entry) => entry !== value) : [...values, value];
  return (
    <>
      <label className="ea-form-field">
        <span>{messages.groupNameLabel} <em>*</em></span>
        <input value={state.groupName} maxLength={128} disabled={busy} placeholder={messages.groupNamePlaceholder} onChange={(event) => onChange({ groupName: event.target.value })} />
      </label>
      {!editing ? (
        <label className="ea-form-field">
          <span>{messages.groupCodeLabel}</span>
          <input value={state.groupCode} maxLength={64} disabled={busy} placeholder={messages.groupCodePlaceholder} onChange={(event) => onChange({ groupCode: event.target.value })} />
        </label>
      ) : null}
      <label className="ea-form-field">
        <span>{messages.groupTypeLabel}</span>
        <select value={state.groupType} disabled={busy} onChange={(event) => onChange({ groupType: event.target.value as GroupFormState['groupType'] })}>
          {ENTERPRISE_ADMIN_ACCOUNT_GROUP_TYPES.map((type) => <option key={type} value={type}>{accountGroupTypeLabel(type, messages)}</option>)}
        </select>
      </label>
      <div className="ea-form-field">
        <span>{messages.modalitiesLabel}</span>
        {ENTERPRISE_ADMIN_ACCOUNT_GROUP_MODALITIES.map((modality) => (
          <label key={modality}>
            <input type="checkbox" checked={state.modalities.includes(modality)} disabled={busy} onChange={() => onChange({ modalities: toggleValue(state.modalities, modality) })} /> {accountGroupModalityLabel(modality, messages)}
          </label>
        ))}
      </div>
      <label className="ea-form-field">
        <span>{messages.supportedVendorsLabel}</span>
        <textarea value={state.supportedVendorsText} rows={3} disabled={busy} placeholder="openai" onChange={(event) => onChange({ supportedVendorsText: event.target.value })} />
        <small>{messages.supportedVendorsHint}</small>
      </label>
      <label className="ea-form-field">
        <span>{messages.supportedModelsLabel}</span>
        <textarea value={state.supportedModelsText} rows={4} disabled={busy} placeholder="openai=gpt-4o,gpt-4o-mini" onChange={(event) => onChange({ supportedModelsText: event.target.value })} />
        <small>{messages.supportedModelsHint}</small>
      </label>
      <label className="ea-form-field">
        <span>{messages.routingStrategyLabel}</span>
        <select value={state.routingStrategy} disabled={busy} onChange={(event) => onChange({ routingStrategy: event.target.value as GroupFormState['routingStrategy'] })}>
          {ENTERPRISE_ADMIN_ACCOUNT_GROUP_ROUTING_STRATEGIES.map((strategy) => <option key={strategy} value={strategy}>{routingStrategyLabel(strategy, messages)}</option>)}
        </select>
      </label>
      <label className="ea-form-field">
        <span>{messages.fallbackModeLabel}</span>
        <select value={state.fallbackMode} disabled={busy} onChange={(event) => onChange({ fallbackMode: event.target.value as GroupFormState['fallbackMode'] })}>
          {ENTERPRISE_ADMIN_ACCOUNT_GROUP_FALLBACK_MODES.map((mode) => <option key={mode} value={mode}>{fallbackModeLabel(mode, messages)}</option>)}
        </select>
      </label>
      <label className="ea-form-field">
        <span>{messages.priorityLabel}</span>
        <input value={state.priority} inputMode="numeric" maxLength={10} disabled={busy} onChange={(event) => onChange({ priority: event.target.value })} />
      </label>
      <label className="ea-form-field">
        <span>{messages.saleMultiplierLabel}</span>
        <input value={state.saleMultiplier} inputMode="decimal" maxLength={32} disabled={busy} onChange={(event) => onChange({ saleMultiplier: event.target.value })} />
      </label>
      <div className="ea-form-field">
        <span>{messages.tagsLabel}</span>
        {ENTERPRISE_ADMIN_ACCOUNT_GROUP_TAGS.map((tag) => (
          <label key={tag}>
            <input type="checkbox" checked={state.tags.includes(tag)} disabled={busy} onChange={() => onChange({ tags: toggleValue(state.tags, tag) })} /> {accountGroupTagLabel(tag, messages)}
          </label>
        ))}
      </div>
      {editing ? (
        <>
          <label className="ea-form-field">
            <span>{messages.statusLabel}</span>
            <select value={state.status} disabled={busy} onChange={(event) => onChange({ status: event.target.value === 'active' ? 'active' : 'inactive' })}>
              <option value="active">{messages.statusActive}</option>
              <option value="inactive">{messages.statusInactive}</option>
            </select>
          </label>
          <label className="ea-form-field">
            <input type="checkbox" checked={state.makeDefault} disabled={busy} onChange={(event) => onChange({ makeDefault: event.target.checked })} /> {messages.isDefaultLabel}
          </label>
        </>
      ) : null}
      <label className="ea-form-field">
        <span>{messages.descriptionLabel}</span>
        <textarea value={state.description} rows={4} maxLength={2048} disabled={busy} placeholder={messages.descriptionPlaceholder} onChange={(event) => onChange({ description: event.target.value })} />
      </label>
    </>
  );
}

function GroupConfigPanel({
  service,
  group,
  messages,
  onNotice,
  onError,
  onGroupChanged,
  onDeleted,
}: {
  readonly service: EnterpriseAdminModelGroupsService;
  readonly group: EnterpriseAdminUpstreamAccountGroup;
  readonly messages: ModelsPageMessages;
  readonly onNotice: (notice: GroupsNotice) => void;
  readonly onError: (reason: unknown) => void;
  readonly onGroupChanged: () => void;
  readonly onDeleted: () => void;
}) {
  const [form, setForm] = useState<GroupFormState>(() => groupFormState(group));
  const [busy, setBusy] = useState(false);
  const [formIssue, setFormIssue] = useState<MessageIssue | null>(null);
  const [pendingDelete, setPendingDelete] = useState(false);
  const formErrorMessage = issueMessage(formIssue, messages);
  const patch = (next: Partial<GroupFormState>): void => setForm((previous) => ({ ...previous, ...next }));

  const save = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();
    if (busy) return;
    if (form.groupName.trim().length === 0) {
      setFormIssue({ key: 'groupNameRequired' });
      return;
    }
    const command = groupCommandFromState(form, true);
    if (command === null) {
      setFormIssue({ key: 'validationFailed' });
      return;
    }
    setBusy(true);
    setFormIssue(null);
    try {
      await service.updateAccountGroup(group.id, group.version, command);
      onNotice('groupUpdatedSuccess');
      onGroupChanged();
    } catch (reason) {
      setFormIssue({ reason });
    } finally {
      setBusy(false);
    }
  };

  const confirmDelete = async (): Promise<void> => {
    if (busy) return;
    setBusy(true);
    try {
      await service.deleteAccountGroup(group.id, group.version);
      setPendingDelete(false);
      onNotice('groupDeletedSuccess');
      onDeleted();
    } catch (reason) {
      onError(reason);
      setPendingDelete(false);
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="ea-panel">
      <div className="ea-detail-list">
        <div><span>{messages.groupNameLabel}</span><strong>{group.groupName} ({group.groupCode})</strong></div>
        <div><span>{messages.groupTypeLabel}</span><strong>{accountGroupTypeLabel(group.groupType, messages)}</strong></div>
        <div><span>{messages.status}</span><strong>{upstreamStatusLabel(group.status, messages)}{group.isDefault ? ` · ${messages.isDefaultLabel}` : ''}</strong></div>
        <div><span>{messages.supportedVendorsLabel}</span><strong>{group.supportedVendors.length > 0 ? group.supportedVendors.join(', ') : messages.notProvided}</strong></div>
        <div><span>{messages.modalitiesLabel}</span><strong>{group.modalities.length > 0 ? group.modalities.map((modality) => accountGroupModalityLabel(modality, messages)).join(', ') : messages.notProvided}</strong></div>
        <div><span>{messages.routingStrategyLabel}</span><strong>{routingStrategyLabel(group.routingStrategy, messages)}</strong></div>
      </div>
      <form className="ea-drawer-form" onSubmit={(event) => void save(event)}>
        <div className="ea-drawer-body">
          <p className="ea-drawer-hint">{messages.groupDescription}</p>
          {formErrorMessage.length > 0 ? <div className="ea-message is-error" role="alert">{formErrorMessage}</div> : null}
          <GroupFormFields state={form} onChange={patch} editing busy={busy} messages={messages} />
        </div>
        <footer className="ea-drawer-footer">
          <button className="ea-button is-danger" type="button" disabled={busy} onClick={() => setPendingDelete(true)}>{messages.delete}</button>
          <button className="ea-button is-primary" type="submit" disabled={busy}>{busy ? messages.saving : messages.save}</button>
        </footer>
      </form>
      {pendingDelete ? (
        <DeleteGroupsDialog
          title={messages.deleteGroupTitle}
          hint={messages.deleteGroupHint}
          name={group.groupName}
          busy={busy}
          messages={messages}
          onClose={() => { if (!busy) setPendingDelete(false); }}
          onConfirm={() => void confirmDelete()}
        />
      ) : null}
    </section>
  );
}

export function AdminModelsPage({ service, groupsService, locale }: {
  readonly service: EnterpriseAdminModelsService;
  readonly groupsService?: EnterpriseAdminModelGroupsService | undefined;
  readonly locale: 'zh-CN' | 'en-US';
}) {
  const messages = modelsMessagesFor(locale);
  const [groups, setGroups] = useState<readonly EnterpriseAdminUpstreamAccountGroup[]>([]);
  const [groupsState, setGroupsState] = useState<'loading' | 'ready' | 'failed' | 'unavailable'>(
    groupsService === undefined ? 'unavailable' : 'loading',
  );
  const [groupsRevision, setGroupsRevision] = useState(0);
  const [activeView, setActiveView] = useState<GroupsView>(() => (
    groupsService === undefined ? 'catalog' : 'defaultAccounts'
  ));
  const tabsId = useId();
  const showNoticeToast = (key: GroupsNotice): void => {
    showSuccessToast(messages[key]);
  };
  const showErrorToastForGroups = (reason: unknown): void => {
    showErrorToast(messages.operationFailed, groupsIssueMessage({ reason }, messages));
  };
  const refreshGroups = useCallback((): void => setGroupsRevision((value) => value + 1), []);

  useEffect(() => {
    if (groupsService === undefined) {
      setGroupsState('unavailable');
      return;
    }
    const controller = new AbortController();
    let current = true;
    setGroupsState('loading');
    void (async (): Promise<readonly EnterpriseAdminUpstreamAccountGroup[]> => {
      const collected: EnterpriseAdminUpstreamAccountGroup[] = [];
      for (let page = 1; page <= 10; page += 1) {
        const result = await groupsService.listAccountGroups({ page, pageSize: 100, signal: controller.signal });
        collected.push(...result.items);
        if (result.items.length === 0 || collected.length >= result.total) break;
      }
      return collected;
    })().then((next) => {
      if (!current || controller.signal.aborted) return;
      setGroups(next);
      setGroupsState('ready');
    }).catch(() => {
      if (current && !controller.signal.aborted) setGroupsState('failed');
    });
    return () => {
      current = false;
      controller.abort();
    };
  }, [groupsRevision, groupsService]);

  const views: readonly { readonly value: GroupsView; readonly label: string }[] = [
    ...(groupsService === undefined ? [] : [
      { value: 'defaultAccounts' as const, label: messages.viewDefaultAccounts },
    ]),
    { value: 'catalog', label: messages.viewCatalog },
    ...(groupsService === undefined ? [] : [
      { value: 'suppliers' as const, label: messages.viewSuppliers },
      { value: 'groups' as const, label: messages.viewGroups },
    ]),
  ];

  // Every view fills the content pane height: the groups view uses the
  // master-detail workspace (.ea-models-groups-page), the catalog and
  // suppliers table views use the shared fill-page table layout
  // (.ea-fill-page) in the shell styles.
  return (
    <div className={activeView === 'groups' ? 'ea-page-stack ea-models-page ea-models-groups-page' : 'ea-page-stack ea-models-page ea-fill-page'}>
      <h2 className="ea-sr-only">{messages.title}</h2>

      {groupsService === undefined ? (
        <div className="ea-message" role="status">
          <strong>{messages.groupsUnavailable}</strong>
          <p>{messages.groupsUnavailableHint}</p>
        </div>
      ) : (
        // One tab bar: default vendor accounts / model catalog / suppliers /
        // groups. The groups view is a master-detail workspace (groups left,
        // group accounts right).
        <div className="ea-tabs ea-models-tabbar">
          <div className="ea-tab-segments" role="tablist" aria-label={messages.title} onKeyDown={handleTabListKeyDown}>
            {views.map((view) => (
              <button
                key={view.value}
                id={`${tabsId}-view-${view.value}`}
                className={`ea-tab${activeView === view.value ? ' is-active' : ''}`}
                type="button"
                role="tab"
                tabIndex={activeView === view.value ? 0 : -1}
                aria-selected={activeView === view.value}
                aria-controls={`${tabsId}-viewpanel`}
                onClick={() => setActiveView(view.value)}
              >
                {view.label}
              </button>
            ))}
          </div>
        </div>
      )}

      <section
        id={`${tabsId}-viewpanel`}
        className="ea-models-tabpanel"
        role="tabpanel"
        aria-labelledby={groupsService === undefined ? undefined : `${tabsId}-view-${activeView}`}
      >
        {activeView === 'catalog' || groupsService === undefined ? (
          <ModelCatalogView key="catalog" service={service} locale={locale} />
        ) : activeView === 'suppliers' ? (
          <SuppliersPanel
            service={groupsService}
            modelsService={service}
            locale={locale}
            messages={messages}
            onNotice={showNoticeToast}
            onError={showErrorToastForGroups}
          />
        ) : activeView === 'groups' ? (
          <AccountsWorkspace
            service={groupsService}
            groups={groups}
            groupsState={groupsState === 'unavailable' ? 'failed' : groupsState}
            messages={messages}
            locale={locale}
            onRetryGroups={refreshGroups}
            onGroupChanged={refreshGroups}
          />
        ) : (
          <DefaultVendorAccountsView
            service={groupsService}
            groups={groups}
            messages={messages}
            onSaved={(outcome) => {
              showSuccessToast(outcome === 'relayCreated'
                ? messages.defaultAccountsRelayCreateSuccess
                : outcome === 'created'
                  ? messages.defaultAccountsCreateSuccess
                  : messages.defaultAccountsSaveSuccess);
              refreshGroups();
            }}
            onError={showErrorToastForGroups}
          />
        )}
      </section>
    </div>
  );
}
