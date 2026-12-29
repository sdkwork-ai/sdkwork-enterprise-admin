import { useCallback, useEffect, useId, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { showErrorToast, showSuccessToast } from '@sdkwork/enterprise-admin-pc-core';
import { EnterpriseAdminModal } from '../components/EnterpriseAdminModal.tsx';
import type { ModelsPageMessages } from '../i18n/index.ts';
import {
  ENTERPRISE_ADMIN_SUPPLIER_PROTOCOLS,
  ENTERPRISE_ADMIN_SUPPLIER_TYPES,
  EnterpriseAdminModelGroupsServiceError,
  EnterpriseAdminModelGroupsValidationError,
  type EnterpriseAdminModelGroupsService,
  type EnterpriseAdminSupplierCommand,
  type EnterpriseAdminSupplierProtocolCode,
  type EnterpriseAdminSupplierType,
  type EnterpriseAdminUpstreamAccount,
  type EnterpriseAdminUpstreamSupplier,
} from '../services/enterpriseAdminModelGroupsService.ts';
import {
  EnterpriseAdminModelsServiceError,
  EnterpriseAdminModelsValidationError,
  type EnterpriseAdminModelsService,
  type EnterpriseAdminModelVendor,
} from '../services/enterpriseAdminModelsService.ts';
import { formatModelEntryLines, parseModelEntryLines } from '../services/modelEntryLines.ts';
import {
  enterpriseAdminVendorDefaultBaseUrl,
  enterpriseAdminVendorRegionLinks,
  enterpriseAdminVendorSupportedProtocols,
  mapEnterpriseAdminCatalogProtocol,
  normalizeEnterpriseAdminVendorRegion,
  resolveEnterpriseAdminVendorProtocolDefaultUrl,
} from '../services/enterpriseAdminVendorCatalog.ts';
import { useFloatingListbox } from './useFloatingListbox.ts';
import { SearchableSelect } from './SearchableSelect.tsx';

type MessageIssue = { readonly key: keyof ModelsPageMessages } | { readonly reason: unknown };

function formatMessage(template: string, values: Readonly<Record<string, string | number>>): string {
  return Object.entries(values).reduce((text, [key, value]) => text.replaceAll(`{${key}}`, String(value)), template);
}

function dialogFailureMessage(reason: unknown, messages: ModelsPageMessages): string {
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
    };
    return byCode[reason.code];
  }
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
  if (reason instanceof EnterpriseAdminModelGroupsValidationError) return messages.validationFailed;
  return messages.operationFailed;
}

function issueMessage(issue: MessageIssue | null, messages: ModelsPageMessages): string {
  if (issue === null) return '';
  return 'reason' in issue ? dialogFailureMessage(issue.reason, messages) : messages[issue.key];
}

export function supplierTypeLabel(type: EnterpriseAdminUpstreamSupplier['supplierType'], messages: ModelsPageMessages): string {
  return type === 'official' ? messages.supplierOfficial : messages.supplierRelay;
}

function supplierProtocolLabel(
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
  const [query, setQuery] = useState('');
  const close = useCallback((returnFocus: boolean): void => {
    setOpen(false);
    setQuery('');
    if (returnFocus) triggerRef.current?.focus();
  }, []);
  const { panelRef, style } = useFloatingListbox({ open, onClose: close, triggerRef, rootRef });

  const nameByCode = useMemo(
    () => new Map(options.map((vendor) => [vendor.vendorCode, `${vendor.name} (${vendor.vendorCode})`])),
    [options],
  );
  const normalizedQuery = query.trim().toLowerCase();
  const visibleOptions = useMemo(() => {
    if (normalizedQuery.length === 0) return options;
    return options.filter((vendor) => (
      vendor.name.toLowerCase().includes(normalizedQuery)
      || vendor.vendorCode.toLowerCase().includes(normalizedQuery)
    ));
  }, [normalizedQuery, options]);
  const selectedNames = selectedCodes.map((code) => nameByCode.get(code) ?? code);
  const triggerDisabled = busy || disabled;

  return (
    <div className="ea-form-field ea-supplier-wide">
      <span id={labelId}>{label}</span>
      <div className="ea-multi-select" ref={rootRef}>
        <button
          ref={triggerRef}
          type="button"
          className={`ea-multi-select-trigger${selectedCodes.length === 0 ? ' is-placeholder' : ''}`}
          aria-haspopup="listbox"
          aria-expanded={open}
          aria-controls={panelId}
          aria-labelledby={labelId}
          disabled={triggerDisabled}
          onClick={() => {
            setQuery('');
            setOpen((current) => !current);
          }}
        >
          <span className="ea-multi-select-trigger-text">{selectedCodes.length > 0 ? selectedNames.join(', ') : placeholder}</span>
          <span className={`ea-multi-select-chevron${open ? ' is-open' : ''}`} aria-hidden="true">▾</span>
        </button>
      </div>
      {open && style !== null ? createPortal(
        <div ref={panelRef} className="ea-multi-select-popover" style={style}>
          <input
            type="search"
            className="ea-multi-select-search"
            value={query}
            aria-label={messages.supportedVendorsSearchPlaceholder}
            placeholder={messages.supportedVendorsSearchPlaceholder}
            onChange={(event) => setQuery(event.target.value)}
          />
          <div id={panelId} className="ea-multi-select-list" role="listbox" aria-multiselectable="true" aria-labelledby={labelId}>
            {options.length === 0 ? (
              <p className="ea-multi-select-empty">{emptyText}</p>
            ) : visibleOptions.length === 0 ? (
              <p className="ea-multi-select-empty">{messages.supportedVendorsSearchEmpty}</p>
            ) : visibleOptions.map((vendor) => {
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
            })}
          </div>
        </div>,
        document.body,
      ) : null}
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

export type SupplierDialogRequest =
  | { readonly mode: 'create'; readonly supplierType: EnterpriseAdminSupplierType }
  | { readonly mode: 'edit'; readonly supplier: EnterpriseAdminUpstreamSupplier };

export function SupplierDialog({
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
  readonly onSaved: (
    notice: 'supplierCreatedSuccess' | 'supplierUpdatedSuccess',
    supplier: EnterpriseAdminUpstreamSupplier,
  ) => void;
}) {
  const titleId = useId();
  const supplierTypeName = useId();
  const officialVendorLabelId = useId();
  const nameRef = useRef<HTMLInputElement>(null);
  const officialVendorRef = useRef<HTMLButtonElement>(null);
  const supplier = request.mode === 'edit' ? request.supplier : null;
  const fixedSupplierType = request.mode === 'create' ? request.supplierType : null;
  const [supplierName, setSupplierName] = useState(supplier?.supplierName ?? '');
  const [supplierType, setSupplierType] = useState<EnterpriseAdminUpstreamSupplier['supplierType']>(
    () => supplier?.supplierType ?? fixedSupplierType ?? 'official',
  );
  const [adapterCode, setAdapterCode] = useState(supplier?.adapterCode ?? '');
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
  const [modelWhitelistDraft, setModelWhitelistDraft] = useState(() => formatModelEntryLines(supplier?.modelWhitelist ?? []));
  const [discovering, setDiscovering] = useState(false);
  const [whitelistIssue, setWhitelistIssue] = useState<string | null>(null);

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

  /**
   * Loads the supplier's upstream `/v1/models` catalog through its first
   * active account and merges the ids into the whitelist draft for the
   * supplier's default vendor. Nothing is persisted until the form is saved.
   */
  const discoverSupplierModels = async (): Promise<void> => {
    if (supplier === null || busy || discovering) return;
    setDiscovering(true);
    setWhitelistIssue(null);
    try {
      const collected: EnterpriseAdminUpstreamAccount[] = [];
      for (let page = 1; page <= 10; page += 1) {
        const result = await service.listAccounts({ page, pageSize: 200 });
        collected.push(...result.items);
        if (result.items.length === 0 || collected.length >= result.total) break;
      }
      const account = collected.find((entry) => entry.supplierId === supplier.id && entry.status === 'active');
      const baseUrl = (
        account === undefined
          ? ''
          : account.defaultBaseUrl ?? supplier.defaultBaseUrl ?? supplier.protocols[0]?.baseUrl ?? ''
      ).trim();
      if (account === undefined || account.authMethodCode.trim().length === 0 || baseUrl.length === 0) {
        setWhitelistIssue(messages.supplierModelWhitelistNoAccount);
        showErrorToast(messages.operationFailed, messages.supplierModelWhitelistNoAccount);
        return;
      }
      const result = await service.discoverModels({
        supplierId: supplier.id,
        accountId: account.id,
        authMethodCode: account.authMethodCode,
        baseUrl,
      });
      const vendorCode = (supplier.defaultVendorCode ?? supplier.supportedVendorCodes[0] ?? supplier.supplierCode)
        .trim()
        .toLowerCase();
      const existing = parseModelEntryLines(modelWhitelistDraft) ?? [];
      const merged = existing.filter((entry) => entry.vendorCode !== vendorCode);
      const next = [...merged, { vendorCode, models: [...result.models] }]
        .sort((left, right) => left.vendorCode.localeCompare(right.vendorCode));
      setModelWhitelistDraft(formatModelEntryLines(next));
      showSuccessToast(formatMessage(messages.supplierModelWhitelistModelsLoaded, { count: result.models.length }));
    } catch (reason) {
      const message = dialogFailureMessage(reason, messages);
      setWhitelistIssue(message);
      showErrorToast(messages.operationFailed, message);
    } finally {
      setDiscovering(false);
    }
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
    const modelWhitelist = supplier === null ? undefined : parseModelEntryLines(modelWhitelistDraft);
    if (supplier !== null && modelWhitelist === null) {
      setFormIssue({ key: 'supplierModelWhitelistInvalid' });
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
      // An empty whitelist clears the supplier allow-list so the client
      // projection falls back to group/member declarations or the catalog.
      ...(modelWhitelist !== null && modelWhitelist !== undefined ? { modelWhitelist } : {}),
    };
    try {
      const saved = supplier === null
        ? await service.createSupplier(command)
        : await service.updateSupplier(supplier.id, supplier.version, command);
      onSaved(supplier === null ? 'supplierCreatedSuccess' : 'supplierUpdatedSuccess', saved);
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
            <div className="ea-form-field">
              <span id={officialVendorLabelId}>{messages.officialVendorLabel} <em aria-hidden="true">*</em></span>
              <SearchableSelect
                ariaLabelledBy={officialVendorLabelId}
                triggerRef={officialVendorRef}
                value={defaultVendorCode}
                options={vendorOptions.map((vendor) => ({
                  value: vendor.vendorCode,
                  label: `${vendor.name} (${vendor.vendorCode})`,
                }))}
                disabled={busy || vendorsState !== 'ready' || vendorOptions.length === 0}
                placeholder={messages.officialVendorPlaceholder}
                searchPlaceholder={messages.officialVendorSearchPlaceholder}
                emptyText={messages.vendorEmpty}
                noMatchesText={messages.officialVendorSearchEmpty}
                onChange={handleOfficialVendorChange}
              />
              {vendorsState === 'loading' ? <small>{messages.vendorLoading}</small> : null}
              {vendorsState === 'ready' && vendors.length === 0 ? <small>{messages.vendorEmpty}</small> : null}
              {vendorsState === 'failed' ? (
                <>
                  <small>{messages.vendorLoadFailed}</small>
                  <button className="ea-button" type="button" disabled={busy} onClick={() => setVendorRevision((value) => value + 1)}>{messages.retry}</button>
                </>
              ) : null}
            </div>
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
          {supplier !== null ? (
            <fieldset className="ea-form-field ea-supplier-wide ea-supplier-whitelist-field">
              <legend className="ea-form-label">{messages.supplierModelWhitelistLabel}</legend>
              <textarea
                aria-label={formatMessage(messages.supplierModelWhitelistDraftAria, {
                  name: supplier.displayName.trim().length > 0 ? supplier.displayName : supplier.supplierName,
                })}
                rows={4}
                value={modelWhitelistDraft}
                placeholder={messages.supplierModelWhitelistPlaceholder}
                disabled={busy || discovering}
                onChange={(event) => {
                  setModelWhitelistDraft(event.currentTarget.value);
                  setWhitelistIssue(null);
                }}
              />
              <div className="ea-supplier-whitelist-actions">
                <button
                  className="ea-button"
                  type="button"
                  disabled={busy || discovering}
                  onClick={() => void discoverSupplierModels()}
                >
                  {discovering ? messages.supplierModelWhitelistLoadingModels : messages.supplierModelWhitelistLoadModels}
                </button>
                <small>{messages.supplierModelWhitelistHint}</small>
              </div>
              {whitelistIssue !== null ? <small role="alert">{whitelistIssue}</small> : null}
            </fieldset>
          ) : null}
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
