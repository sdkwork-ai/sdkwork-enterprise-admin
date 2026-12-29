import { useCallback, useEffect, useRef, useState, type KeyboardEvent } from 'react';
import {
  connectorsMessagesFor,
  formatConnectorsMessage,
  type ConnectorsLocale,
  type ConnectorsMessages,
} from '../i18n.ts';
import { connectorsErrorMessage } from '../connectorsErrors.ts';
import { formatConnectorsNumber } from '../connectorsView.ts';
import type {
  ConnectorsPageResult,
  EnterpriseAdminConnectorsService,
  McpConnector,
  McpFeaturedShelf,
  McpFeaturedShelfUpsertCommand,
  McpConnectorUpsertCommand,
  McpServer,
  McpServerCategory,
  McpServerSummary,
  McpServerCategoryCreateCommand,
  McpServerCategoryUpdateCommand,
  McpServerCreateCommand,
  McpServerUpdateCommand,
} from '../services/enterpriseAdminConnectorsService.ts';
import { ServerTable } from '../components/ServerTable.tsx';
import { ConnectorTable } from '../components/ConnectorTable.tsx';
import { roleVisibilityCodesForMode, showErrorToast, showSuccessToast, type RoleOptionsPort } from '@sdkwork/enterprise-admin-pc-core';
import {
  BulkSelectionBar,
  createIndustryCategoryTemplateLabels,
  createIndustryDataTemplateLabels,
  IndustryCategoryTemplateDialog,
  IndustryDataTemplateDialog,
} from '@sdkwork/enterprise-admin-pc-ui';
import { ServerFormDialog, type ServerFormValues } from '../components/ServerFormDialog.tsx';
import { ServerPublishSettingsDialog } from '../components/ServerPublishSettingsDialog.tsx';
import { ServerRolesDialog } from '../components/ServerRolesDialog.tsx';
import { ConnectorFormDialog, type ConnectorFormValues } from '../components/ConnectorFormDialog.tsx';
import {
  FeaturedShelfFormDialog,
  FeaturedShelvesDialog,
  McpBulkConfirmDialog,
  McpVisibilityPolicyDialog,
} from '../components/FeaturedShelvesDialog.tsx';
import { DeleteConfirmDialog } from '../components/DeleteConfirmDialog.tsx';
import { ServerDetailDrawer } from '../components/ServerDetailDrawer.tsx';
import { CategoriesPanel } from '../components/CategoriesPanel.tsx';
import {
  CategoryFormDialog,
  parseCategoryAttributesInput,
  type CategoryFormValues,
} from '../components/CategoryFormDialog.tsx';
import { ClientPreviewPanel } from '../components/ClientPreviewPanel.tsx';
import { McpPublicMarketDialog } from '../components/McpPublicMarketDialog.tsx';
import { lifecycleLabel } from '../connectorsView.ts';
import './connectors.css';
import './connectors-preview.css';

export interface AdminConnectorsPageProps {
  readonly service: EnterpriseAdminConnectorsService;
  readonly locale: ConnectorsLocale;
  /** IAM role directory for the visibility pickers; absent means stored codes only. */
  readonly roleOptionsPort?: RoleOptionsPort;
}

type ConnectorsView = 'preview' | 'servers' | 'connectors' | 'categories';

type ConnectorsDialog =
  | { readonly kind: 'createServer' }
  | { readonly kind: 'editServer'; readonly server: McpServer }
  | { readonly kind: 'serverRoles'; readonly server: McpServer }
  | { readonly kind: 'serverPublish'; readonly server: McpServer }
  | { readonly kind: 'deleteServer'; readonly server: McpServer }
  | { readonly kind: 'createCategory' }
  | { readonly kind: 'editCategory'; readonly category: McpServerCategory }
  | { readonly kind: 'deleteCategory'; readonly category: McpServerCategory }
  | { readonly kind: 'createConnector'; readonly server: McpServer }
  | { readonly kind: 'editConnector'; readonly server: McpServer; readonly connector: McpConnector }
  | { readonly kind: 'deleteConnector'; readonly server: McpServer; readonly connector: McpConnector }
  | { readonly kind: 'detail'; readonly server: McpServer }
  | { readonly kind: 'manageShelves' }
  | { readonly kind: 'createShelf' }
  | { readonly kind: 'editShelf'; readonly shelf: McpFeaturedShelf }
  | { readonly kind: 'deleteShelf'; readonly shelf: McpFeaturedShelf }
  | { readonly kind: 'visibility' }
  | { readonly kind: 'bulkServers'; readonly status: 'active' | 'disabled' }
  | { readonly kind: 'bulkCategories'; readonly status: 'active' | 'disabled' }
  | { readonly kind: 'importServers' }
  | { readonly kind: 'importCategories' }
  | { readonly kind: 'importShelves' }
  | null;

const DEFAULT_PAGE_SIZE = 20;
const VIEWS: readonly ConnectorsView[] = ['preview', 'servers', 'connectors', 'categories'];

function serverCreateCommandFromValues(values: ServerFormValues): McpServerCreateCommand {
  return {
    serverKey: values.serverKey,
    name: values.name,
    transport: values.transport,
    visibility: values.visibility,
    tags: values.tags,
    allowedRoleCodes: roleVisibilityCodesForMode(values.roleVisibilityMode, values.allowedRoleCodes),
    ...(values.description.trim().length > 0 ? { description: values.description.trim() } : {}),
    ...(values.categoryCode.length > 0 ? { categoryCode: values.categoryCode } : {}),
  };
}

function serverUpdateCommandFromValues(values: ServerFormValues): McpServerUpdateCommand {
  return {
    name: values.name,
    transport: values.transport,
    visibility: values.visibility,
    lifecycleStatus: values.lifecycleStatus,
    tags: values.tags,
    allowedRoleCodes: roleVisibilityCodesForMode(values.roleVisibilityMode, values.allowedRoleCodes),
    ...(values.description.trim().length > 0 ? { description: values.description.trim() } : {}),
    ...(values.categoryCode.length > 0 ? { categoryCode: values.categoryCode } : {}),
  };
}

function categoryCreateCommandFromValues(values: CategoryFormValues): McpServerCategoryCreateCommand {
  const sortOrder = values.sortOrder.trim();
  const attributes = parseCategoryAttributesInput(values.attributes) ?? undefined;
  return {
    categoryCode: values.categoryCode.trim(),
    name: values.name.trim(),
    lifecycleStatus: values.lifecycleStatus,
    tags: values.tags,
    ...(values.description.trim().length > 0 ? { description: values.description.trim() } : {}),
    ...(values.parentId.length > 0 ? { parentId: values.parentId } : {}),
    ...(sortOrder.length > 0 ? { sortOrder: Number(sortOrder) } : {}),
    ...(values.iconRef.trim().length > 0 ? { iconRef: values.iconRef.trim() } : {}),
    ...(attributes !== undefined && Object.keys(attributes).length > 0 ? { attributes } : {}),
  };
}

function categoryUpdateCommandFromValues(values: CategoryFormValues): McpServerCategoryUpdateCommand {
  const sortOrder = values.sortOrder.trim();
  const attributes = parseCategoryAttributesInput(values.attributes) ?? undefined;
  return {
    name: values.name.trim(),
    lifecycleStatus: values.lifecycleStatus,
    tags: values.tags,
    ...(values.description.trim().length > 0 ? { description: values.description.trim() } : { description: null }),
    ...(values.parentId.length > 0 ? { parentId: values.parentId } : {}),
    ...(sortOrder.length > 0 ? { sortOrder: Number(sortOrder) } : {}),
    ...(values.iconRef.trim().length > 0 ? { iconRef: values.iconRef.trim() } : { iconRef: null }),
    ...(attributes !== undefined ? { attributes } : {}),
  };
}

function connectorCommandFromValues(values: ConnectorFormValues): McpConnectorUpsertCommand {
  const timeoutMs = values.timeoutMs.trim();
  return {
    connectorKey: values.connectorKey,
    transport: values.transport,
    authType: values.authType,
    publishStatus: values.publishStatus,
    lifecycleStatus: values.lifecycleStatus,
    ...(values.endpointUrl.trim().length > 0 ? { endpointUrl: values.endpointUrl.trim() } : {}),
    ...(values.commandRef.trim().length > 0 ? { commandRef: values.commandRef.trim() } : {}),
    ...(values.secretRef.trim().length > 0 ? { secretRef: values.secretRef.trim() } : {}),
    ...(timeoutMs.length > 0 ? { timeoutMs: Number(timeoutMs) } : {}),
    ...(values.argsJson.trim().length > 0 ? { argsJson: values.argsJson } : {}),
    ...(values.envSchemaJson.trim().length > 0 ? { envSchemaJson: values.envSchemaJson } : {}),
    ...(values.retryPolicyJson.trim().length > 0 ? { retryPolicyJson: values.retryPolicyJson } : {}),
  };
}

/** Renders the MCP servers and connectors admin page against an injected generated-SDK service port. */
export function AdminConnectorsPage({ service, locale, roleOptionsPort }: AdminConnectorsPageProps) {
  const messages = connectorsMessagesFor(locale);
  const [view, setView] = useState<ConnectorsView>('servers');
  const [previewVisited, setPreviewVisited] = useState(false);
  const selectView = (next: ConnectorsView): void => {
    if (next === 'preview') setPreviewVisited(true);
    setView(next);
  };

  const [serverKeyword, setServerKeyword] = useState('');
  const [appliedServerKeyword, setAppliedServerKeyword] = useState('');
  const appliedServerKeywordRef = useRef('');
  const [serverCategory, setServerCategory] = useState('');
  const [serverPage, setServerPage] = useState(1);
  const [serverPageSize, setServerPageSize] = useState(DEFAULT_PAGE_SIZE);
  const [servers, setServers] = useState<ConnectorsPageResult<McpServer> | null>(null);
  const [serversLoading, setServersLoading] = useState(true);
  const [serversError, setServersError] = useState<unknown | null>(null);
  const [serverSummary, setServerSummary] = useState<McpServerSummary | null>(null);
  const [serverSummaryError, setServerSummaryError] = useState<unknown | null>(null);
  const [serversRevision, setServersRevision] = useState(0);
  const [selectedServerIds, setSelectedServerIds] = useState<ReadonlySet<string>>(() => new Set());
  const [serverBulkBusy, setServerBulkBusy] = useState(false);
  const [publishedServerIds, setPublishedServerIds] = useState<readonly string[]>([]);
  const [publicationsRevision, setPublicationsRevision] = useState(0);
  const [publicationBusy, setPublicationBusy] = useState(false);

  const [categories, setCategories] = useState<readonly McpServerCategory[]>([]);
  const [categoriesLoading, setCategoriesLoading] = useState(true);
  const [categoriesError, setCategoriesError] = useState<unknown | null>(null);
  const [categoriesRevision, setCategoriesRevision] = useState(0);

  const [selectedServer, setSelectedServer] = useState<McpServer | null>(null);
  const [connectorKeyword, setConnectorKeyword] = useState('');
  const [appliedConnectorKeyword, setAppliedConnectorKeyword] = useState('');
  const appliedConnectorKeywordRef = useRef('');
  const [connectorPage, setConnectorPage] = useState(1);
  const [connectorPageSize, setConnectorPageSize] = useState(DEFAULT_PAGE_SIZE);
  const [connectors, setConnectors] = useState<ConnectorsPageResult<McpConnector> | null>(null);
  const [connectorsLoading, setConnectorsLoading] = useState(false);
  const [connectorsError, setConnectorsError] = useState<unknown | null>(null);
  const [connectorsRevision, setConnectorsRevision] = useState(0);

  const [dialog, setDialog] = useState<ConnectorsDialog>(null);
  const [dialogBusy, setDialogBusy] = useState(false);
  const [dialogError, setDialogError] = useState<unknown | null>(null);
  const [categoryTemplateOpen, setCategoryTemplateOpen] = useState(false);
  const [dataTemplateOpen, setDataTemplateOpen] = useState(false);

  useEffect(() => {
    let current = true;
    setCategoriesLoading(true);
    setCategoriesError(null);
    void service.listCategories().then((next) => {
      if (current) setCategories(next);
    }).catch((reason: unknown) => {
      if (current) setCategoriesError(reason);
    }).finally(() => {
      if (current) setCategoriesLoading(false);
    });
    return () => { current = false; };
  }, [categoriesRevision, service]);

  const reloadCategories = useCallback((): void => {
    setCategoriesRevision((value) => value + 1);
  }, []);

  useEffect(() => {
    let current = true;
    void service.listPublicMarketServerPublications().then((next) => {
      if (current) setPublishedServerIds(next);
    }).catch(() => {
      if (current) setPublishedServerIds([]);
    });
    return () => { current = false; };
  }, [publicationsRevision, serversRevision, service]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      const next = serverKeyword.trim();
      if (next === appliedServerKeywordRef.current) return;
      appliedServerKeywordRef.current = next;
      setAppliedServerKeyword(next);
      setServerPage(1);
    }, 220);
    return () => window.clearTimeout(timer);
  }, [serverKeyword]);

  useEffect(() => {
    let current = true;
    setServersLoading(true);
    setServersError(null);
    void service.listServers({
      page: serverPage,
      pageSize: serverPageSize,
      ...(appliedServerKeyword.length > 0 ? { keyword: appliedServerKeyword } : {}),
      ...(serverCategory.length > 0 ? { categoryCode: serverCategory } : {}),
    }).then((next) => {
      if (!current) return;
      setServers(next);
      const lastPage = Math.max(1, Math.ceil(next.total / Math.max(1, next.pageSize)));
      if (next.page > lastPage) setServerPage(lastPage);
    }).catch((reason: unknown) => {
      if (current) setServersError(reason);
    }).finally(() => {
      if (current) setServersLoading(false);
    });
    return () => { current = false; };
  }, [appliedServerKeyword, serverCategory, serverPage, serverPageSize, serversRevision, service]);

  useEffect(() => {
    setSelectedServerIds(new Set());
  }, [appliedServerKeyword, serverCategory, serverPage, serverPageSize, serversRevision]);

  // Header counters describe every server matching the current filters, not
  // just the rows on screen; the server aggregate is the single authority.
  useEffect(() => {
    const controller = new AbortController();
    let current = true;
    setServerSummary(null);
    setServerSummaryError(null);
    void service.retrieveServerSummary({
      signal: controller.signal,
      ...(appliedServerKeyword.length > 0 ? { keyword: appliedServerKeyword } : {}),
      ...(serverCategory.length > 0 ? { categoryCode: serverCategory } : {}),
    }).then((next) => {
      if (current && !controller.signal.aborted) setServerSummary(next);
    }).catch((reason: unknown) => {
      if (current && !controller.signal.aborted) setServerSummaryError(reason);
    });
    return () => {
      current = false;
      controller.abort();
    };
  }, [appliedServerKeyword, serverCategory, serversRevision, service]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      const next = connectorKeyword.trim();
      if (next === appliedConnectorKeywordRef.current) return;
      appliedConnectorKeywordRef.current = next;
      setAppliedConnectorKeyword(next);
      setConnectorPage(1);
    }, 220);
    return () => window.clearTimeout(timer);
  }, [connectorKeyword]);

  useEffect(() => {
    let current = true;
    setConnectors(null);
    setConnectorsError(null);
    if (selectedServer === null) {
      setConnectorsLoading(false);
      return () => { current = false; };
    }
    setConnectorsLoading(true);
    void service.listConnectors(selectedServer.id, {
      page: connectorPage,
      pageSize: connectorPageSize,
      ...(appliedConnectorKeyword.length > 0 ? { keyword: appliedConnectorKeyword } : {}),
    }).then((next) => {
      if (!current) return;
      setConnectors(next);
      const lastPage = Math.max(1, Math.ceil(next.total / Math.max(1, next.pageSize)));
      if (next.page > lastPage) setConnectorPage(lastPage);
    }).catch((reason: unknown) => {
      if (current) setConnectorsError(reason);
    }).finally(() => {
      if (current) setConnectorsLoading(false);
    });
    return () => { current = false; };
  }, [connectorPage, connectorPageSize, connectorsRevision, appliedConnectorKeyword, selectedServer, service]);

  useEffect(() => {
    if (view !== 'connectors' || selectedServer !== null) return;
    const first = servers?.items[0];
    if (first !== undefined) setSelectedServer(first);
  }, [selectedServer, servers, view]);

  const refreshLists = useCallback((): void => {
    setServersRevision((value) => value + 1);
    setConnectorsRevision((value) => value + 1);
  }, []);

  const openDialog = (next: ConnectorsDialog): void => {
    setDialogError(null);
    setDialog(next);
  };

  const closeDialog = (): void => {
    if (!dialogBusy) setDialog(null);
  };

  const runMutation = async (
    action: () => Promise<void>,
    success: keyof ConnectorsMessages,
    after?: () => void,
  ): Promise<void> => {
    setDialogBusy(true);
    setDialogError(null);
    try {
      await action();
      setDialog(null);
      showSuccessToast(messages[success]);
      after?.();
      refreshLists();
    } catch (reason) {
      setDialogError(reason);
    } finally {
      setDialogBusy(false);
    }
  };

  const submitShelfForm = (command: McpFeaturedShelfUpsertCommand): void => {
    if (dialog === null || (dialog.kind !== 'createShelf' && dialog.kind !== 'editShelf')) return;
    const success = dialog.kind === 'createShelf' ? 'createdShelfSuccess' : 'updatedShelfSuccess';
    void runMutation(async () => { await service.upsertFeaturedShelf(command); }, success, () => setDialog({ kind: 'manageShelves' }));
  };

  const togglePublicMarket = (server: McpServer): void => {
    if (publicationBusy) return;
    const published = publishedServerIds.includes(server.id);
    setPublicationBusy(true);
    void (async () => {
      try {
        if (published) {
          await service.unpublishPublicMarketServer(server.serverKey);
        } else {
          await service.publishPublicMarketServer(server.serverKey);
        }
        showSuccessToast(formatConnectorsMessage(
          published ? messages.publicServerUnpublished : messages.publicServerPublished,
          { name: server.name },
        ));
        setPublicationsRevision((value) => value + 1);
        setServersRevision((value) => value + 1);
      } catch (reason) {
        showErrorToast(messages.operationFailed, connectorsErrorMessage(reason, messages));
      } finally {
        setPublicationBusy(false);
      }
    })();
  };

  const runBulkConfirm = (): void => {
    if (dialog === null || dialog.kind !== 'bulkServers') return;
    const status = dialog.status;
    void runMutation(async () => {
      const result = await service.setServersStatus(status, serverCategory.length > 0 ? serverCategory : undefined);
      showSuccessToast(formatConnectorsMessage(messages.bulkResult, {
        count: result.updatedCount,
        source: result.sourceStatus,
        target: result.targetStatus,
      }));
    }, 'updatedServer');
  };

  const runBulkCategoriesConfirm = (): void => {
    if (dialog === null || dialog.kind !== 'bulkCategories') return;
    const status = dialog.status;
    void runMutation(async () => {
      const result = await service.setCategoriesStatus(status);
      showSuccessToast(formatConnectorsMessage(messages.bulkResult, {
        count: result.updatedCount,
        source: result.sourceStatus,
        target: result.targetStatus,
      }));
    }, 'updatedCategorySuccess', reloadCategories);
  };

  const runCategoryToggleStatus = (category: McpServerCategory): void => {
    void runMutation(async () => {
      await service.updateCategory(category.categoryCode, {
        lifecycleStatus: category.lifecycleStatus === 'active' ? 'disabled' : 'active',
      });
    }, 'updatedCategorySuccess', reloadCategories);
  };

  const toggleServerSelection = (id: string, checked: boolean): void => {
    setSelectedServerIds((current) => {
      const next = new Set(current);
      if (checked) next.add(id);
      else next.delete(id);
      return next;
    });
  };

  const toggleServerPageSelection = (checked: boolean): void => {
    setSelectedServerIds((current) => {
      const next = new Set(current);
      for (const server of servers?.items ?? []) {
        if (checked) next.add(server.id);
        else next.delete(server.id);
      }
      return next;
    });
  };

  const selectedServers = (servers?.items ?? []).filter((server) => selectedServerIds.has(server.id));

  const runSelectedServerStatus = async (status: 'active' | 'disabled'): Promise<void> => {
    if (serverBulkBusy || selectedServers.length === 0) return;
    setServerBulkBusy(true);
    let success = 0;
    let failed = 0;
    try {
      for (const server of selectedServers) {
        try {
          await service.updateServer(server.serverKey, { lifecycleStatus: status });
          success += 1;
        } catch {
          failed += 1;
        }
      }
      if (success > 0) {
        showSuccessToast(formatConnectorsMessage(messages.bulkSelectedResult, { count: success }));
      }
      if (failed > 0) {
        showErrorToast(
          messages.operationFailed,
          formatConnectorsMessage(messages.bulkPartialFailure, { success, failed }),
        );
      }
      setSelectedServerIds(new Set());
      refreshLists();
    } finally {
      setServerBulkBusy(false);
    }
  };

  const runSelectedCategoryStatus = async (
    targets: readonly McpServerCategory[],
    status: 'active' | 'disabled',
  ): Promise<void> => {
    if (dialogBusy || targets.length === 0) return;
    setDialogBusy(true);
    let success = 0;
    let failed = 0;
    try {
      for (const category of targets) {
        try {
          await service.updateCategory(category.categoryCode, { lifecycleStatus: status });
          success += 1;
        } catch {
          failed += 1;
        }
      }
      if (success > 0) {
        showSuccessToast(formatConnectorsMessage(messages.bulkSelectedResult, { count: success }));
      }
      if (failed > 0) {
        showErrorToast(
          messages.operationFailed,
          formatConnectorsMessage(messages.bulkPartialFailure, { success, failed }),
        );
      }
      reloadCategories();
    } finally {
      setDialogBusy(false);
    }
  };

  const runCategoryMove = (category: McpServerCategory, direction: 'up' | 'down'): void => {
    void runMutation(async () => {
      await service.moveCategory(category.categoryCode, direction);
    }, 'movedCategorySuccess', reloadCategories);
  };

  const viewServersInCategory = (categoryCode: string): void => {
    setServerCategory(categoryCode);
    setServerPage(1);
    setView('servers');
  };

  const serverOptions: readonly McpServer[] = selectedServer !== null
    && !(servers?.items ?? []).some((server) => server.id === selectedServer.id)
    ? [selectedServer, ...(servers?.items ?? [])]
    : servers?.items ?? [];

  const dialogErrorText = dialogError === null ? '' : connectorsErrorMessage(dialogError, messages);
  const categoriesErrorText = categoriesError === null ? '' : connectorsErrorMessage(categoriesError, messages);
  const serversErrorText = serversError === null ? '' : connectorsErrorMessage(serversError, messages);
  const connectorsErrorText = connectorsError === null ? '' : connectorsErrorMessage(connectorsError, messages);

  const handleTabKey = (event: KeyboardEvent<HTMLButtonElement>, id: ConnectorsView): void => {
    const index = VIEWS.indexOf(id);
    const target = event.key === 'ArrowRight'
      ? VIEWS[(index + 1) % VIEWS.length]
      : event.key === 'ArrowLeft'
        ? VIEWS[(index - 1 + VIEWS.length) % VIEWS.length]
        : event.key === 'Home'
          ? VIEWS[0]
          : event.key === 'End'
            ? VIEWS[VIEWS.length - 1]
            : null;
    if (target === undefined || target === null) return;
    event.preventDefault();
    setView(target);
  };

  const retryServers = (): void => setServersRevision((value) => value + 1);
  const retryConnectors = (): void => setConnectorsRevision((value) => value + 1);

  const openServerConnectors = (server: McpServer): void => {
    setSelectedServer(server);
    setConnectorPage(1);
    setConnectorKeyword('');
    setView('connectors');
  };

  // Server status cards read the server-side aggregate across all pages; the
  // category directory is already loaded in full by listCategories.
  const summaryMetricHint = serverSummaryError !== null
    ? messages.summaryFailed
    : serverSummary === null
      ? messages.summaryLoading
      : messages.summaryHint;
  const serverMetrics = [
    {
      label: messages.totalServers,
      value: serverSummary?.total ?? servers?.total ?? null,
      hint: servers === null ? messages.summaryLoading : messages.summaryHint,
    },
    {
      label: messages.serversActive,
      value: serverSummary?.active ?? null,
      hint: summaryMetricHint,
    },
    {
      label: messages.serversDisabled,
      value: serverSummary?.disabled ?? null,
      hint: summaryMetricHint,
    },
    { label: messages.totalCategories, value: categories.length, hint: messages.catalogHint },
  ];

  return (
    <div className="ea-page-stack ea-connectors-page ea-fill-page">
      <h2 className="ea-sr-only">{messages.title}</h2>

      <div className="ea-tabs" role="tablist" aria-label={messages.title}>
        {VIEWS.map((id) => (
          <button
            key={id}
            id={`ea-connectors-tab-${id}`}
            className={`ea-tab${view === id ? ' is-active' : ''}`}
            type="button"
            role="tab"
            tabIndex={view === id ? 0 : -1}
            aria-selected={view === id}
            aria-controls={`ea-connectors-panel-${id}`}
            onClick={() => selectView(id)}
            onKeyDown={(event) => handleTabKey(event, id)}
          >
            {id === 'preview' ? messages.clientPreviewTab : id === 'servers' ? messages.serversTab : id === 'connectors' ? messages.connectorsTab : messages.categoriesTab}
          </button>
        ))}
        <div className="ea-tabs-actions">
          {view === 'servers' ? (
            <>
              <button className="ea-button" type="button" onClick={() => setDataTemplateOpen(true)}>{messages.importDataTemplate}</button>
              <button className="ea-button" type="button" onClick={() => openDialog({ kind: 'importServers' })}>{messages.importFromPublicMarket}</button>
            </>
          ) : view === 'categories' ? (
            <button className="ea-button" type="button" onClick={() => openDialog({ kind: 'importCategories' })}>{messages.importFromPublicMarket}</button>
          ) : null}
          <button className="ea-button" type="button" onClick={() => openDialog({ kind: 'manageShelves' })}>{messages.manageFeaturedShelves}</button>
          <button className="ea-button" type="button" onClick={() => openDialog({ kind: 'visibility' })}>{messages.visibilityPolicy}</button>
          {view === 'servers' || view === 'preview' ? (
            <button className="ea-button is-primary" type="button" onClick={() => openDialog({ kind: 'createServer' })}>+ {messages.createServer}</button>
          ) : view === 'connectors' ? (
            <button className="ea-button is-primary" type="button" disabled={selectedServer === null} onClick={() => { if (selectedServer !== null) openDialog({ kind: 'createConnector', server: selectedServer }); }}>+ {messages.createConnector}</button>
          ) : null}
        </div>
      </div>

      {previewVisited ? (
        <section
          id="ea-connectors-panel-preview"
          className="ea-panel ea-table-panel"
          role="tabpanel"
          aria-labelledby="ea-connectors-tab-preview"
          hidden={view !== 'preview'}
        >
          <ClientPreviewPanel
            service={service}
            locale={locale}
            categories={categories}
            revision={serversRevision + connectorsRevision + categoriesRevision}
            messages={messages}
            onOpenDetails={(server) => openDialog({ kind: 'detail', server })}
            onConfigure={(server) => openDialog({ kind: 'editServer', server })}
            onAddConnection={() => openDialog({ kind: 'createServer' })}
          />
        </section>
      ) : view === 'servers' ? (
        <>
        <section className="ea-metric-grid ea-metric-grid-four" aria-label={messages.title}>
          {serverMetrics.map((metric) => (
            <article className="ea-metric-card" key={metric.label}>
              <span>{metric.label}</span>
              <strong>{metric.value === null ? '—' : formatConnectorsNumber(metric.value, locale)}</strong>
              <small>{metric.hint}</small>
            </article>
          ))}
        </section>
        {serverSummaryError !== null ? (
          <p className="ea-muted" role="status">
            {messages.summaryFailed}{' '}
            <button className="ea-text-button" type="button" onClick={() => setServersRevision((value) => value + 1)}>{messages.retry}</button>
          </p>
        ) : null}
        <section
          id="ea-connectors-panel-servers"
          className="ea-panel ea-table-panel"
          role="tabpanel"
          aria-labelledby="ea-connectors-tab-servers"
        >
          <div className="ea-table-toolbar">
            <label className="ea-search-field">
              <input
                value={serverKeyword}
                placeholder={messages.searchServers}
                aria-label={messages.searchServers}
                onChange={(event) => { setServerKeyword(event.target.value); }}
              />
            </label>
            <label className="ea-select-field">
              <span>{messages.categoryFilter}</span>
              <select value={serverCategory} aria-label={messages.categoryFilter} onChange={(event) => { setServerCategory(event.target.value); setServerPage(1); }}>
                <option value="">{messages.allCategories}</option>
                {categories.map((category) => <option key={category.id} value={category.categoryCode}>{category.name}</option>)}
              </select>
            </label>
          </div>
          {!serversLoading && serversError === null ? (
            <BulkSelectionBar
              selectedCount={selectedServers.length}
              selectedLabel={formatConnectorsMessage(messages.bulkSelectedCount, { count: selectedServers.length })}
              enableAllLabel={messages.bulkEnableServers}
              disableAllLabel={messages.bulkDisableServers}
              enableSelectedLabel={messages.bulkEnableSelected}
              disableSelectedLabel={messages.bulkDisableSelected}
              busy={serverBulkBusy || dialogBusy}
              onEnableAll={() => openDialog({ kind: 'bulkServers', status: 'active' })}
              onDisableAll={() => openDialog({ kind: 'bulkServers', status: 'disabled' })}
              onEnableSelected={() => void runSelectedServerStatus('active')}
              onDisableSelected={() => void runSelectedServerStatus('disabled')}
            />
          ) : null}
          <ServerTable
            result={servers}
            loading={serversLoading}
            errorText={serversErrorText}
            hasFilters={appliedServerKeyword.length > 0 || serverCategory.length > 0}
            locale={locale}
            messages={messages}
            onRetry={retryServers}
            onPage={setServerPage}
            onPageSize={(size) => { setServerPageSize(size); setServerPage(1); }}
            selectedIds={selectedServerIds}
            selectionBusy={serverBulkBusy}
            onToggleSelection={toggleServerSelection}
            onTogglePageSelection={toggleServerPageSelection}
            onDetails={(server) => openDialog({ kind: 'detail', server })}
            onConnectors={openServerConnectors}
            onEdit={(server) => openDialog({ kind: 'editServer', server })}
            onSetRoles={(server) => openDialog({ kind: 'serverRoles', server })}
            onToggleStatus={(server) => {
              void runMutation(async () => {
                const updated = await service.updateServer(server.serverKey, {
                  lifecycleStatus: server.lifecycleStatus === 'active' ? 'disabled' : 'active',
                });
                setSelectedServer((current) => (current?.id === server.id ? updated : current));
              }, 'updatedServer');
            }}
            onPublishSettings={(server) => openDialog({ kind: 'serverPublish', server })}
            onDelete={(server) => openDialog({ kind: 'deleteServer', server })}
            publishedServerIds={publishedServerIds}
            publicationBusy={publicationBusy}
            onTogglePublicMarket={togglePublicMarket}
          />
        </section>
        </>
      ) : view === 'connectors' ? (
        <section
          id="ea-connectors-panel-connectors"
          className="ea-panel ea-table-panel"
          role="tabpanel"
          aria-labelledby="ea-connectors-tab-connectors"
        >
          <div className="ea-table-toolbar">
            <label className="ea-select-field">
              <span>{messages.serverSelectLabel}</span>
              <select
                value={selectedServer?.id ?? ''}
                aria-label={messages.serverSelectLabel}
                disabled={serversLoading || serverOptions.length === 0}
                onChange={(event) => {
                  const next = serverOptions.find((server) => server.id === event.target.value) ?? null;
                  setSelectedServer(next);
                  setConnectorPage(1);
                }}
              >
                {serverOptions.length === 0 ? <option value="">{serversLoading ? messages.loading : messages.chooseServer}</option> : null}
                {serverOptions.map((server) => <option key={server.id} value={server.id}>{server.name} · {server.serverKey}</option>)}
              </select>
            </label>
            <label className="ea-search-field">
              <input
                value={connectorKeyword}
                placeholder={messages.searchConnectors}
                aria-label={messages.searchConnectors}
                disabled={selectedServer === null}
                onChange={(event) => { setConnectorKeyword(event.target.value); }}
              />
            </label>
          </div>
          {selectedServer === null ? (
            <div className="ea-table-state">
              <strong>{messages.emptyServers}</strong>
              <p>{messages.serverSelectHint}</p>
            </div>
          ) : (
            <ConnectorTable
              result={connectors}
              loading={connectorsLoading}
              errorText={connectorsErrorText}
              hasFilters={appliedConnectorKeyword.length > 0}
              locale={locale}
              messages={messages}
              onRetry={retryConnectors}
              onPage={setConnectorPage}
              onPageSize={(size) => { setConnectorPageSize(size); setConnectorPage(1); }}
              onEdit={(connector) => openDialog({ kind: 'editConnector', server: selectedServer, connector })}
              onDelete={(connector) => openDialog({ kind: 'deleteConnector', server: selectedServer, connector })}
            />
          )}
        </section>
      ) : (
        <section
          id="ea-connectors-panel-categories"
          className="ea-panel ea-table-panel"
          role="tabpanel"
          aria-labelledby="ea-connectors-tab-categories"
        >
          <p className="ea-connectors-manage-intro">{messages.categoriesHint}</p>
          <CategoriesPanel
            categories={categories}
            loading={categoriesLoading}
            errorText={categoriesErrorText}
            locale={locale}
            messages={messages}
            busy={dialogBusy}
            onRetry={reloadCategories}
            onOpenCategoryTemplate={() => setCategoryTemplateOpen(true)}
            onCreate={() => openDialog({ kind: 'createCategory' })}
          onEdit={(category) => { openDialog({ kind: 'editCategory', category }); }}
          onDelete={(category) => { openDialog({ kind: 'deleteCategory', category }); }}
            onMove={runCategoryMove}
            onToggleStatus={runCategoryToggleStatus}
            onViewServers={viewServersInCategory}
            onBulkEnable={() => openDialog({ kind: 'bulkCategories', status: 'active' })}
            onBulkDisable={() => openDialog({ kind: 'bulkCategories', status: 'disabled' })}
            onSelectedStatus={(targets, status) => void runSelectedCategoryStatus(targets, status)}
          />
        </section>
      )}

      {dialog?.kind === 'createServer' ? (
        <ServerFormDialog
          server={null}
          categories={categories}
          categoriesError={categoriesErrorText}
          messages={messages}
          busy={dialogBusy}
          error={dialogErrorText}
          onClose={closeDialog}
          onSubmit={(values) => { void runMutation(async () => { await service.createServer(serverCreateCommandFromValues(values)); }, 'createdServer'); }}
        />
      ) : null}
      {dialog?.kind === 'editServer' ? (
        <ServerFormDialog
          server={dialog.server}
          categories={categories}
          categoriesError={categoriesErrorText}
          messages={messages}
          busy={dialogBusy}
          error={dialogErrorText}
          onClose={closeDialog}
          onSubmit={(values) => { void runMutation(async () => { await service.updateServer(dialog.server.serverKey, serverUpdateCommandFromValues(values)); }, 'updatedServer'); }}
        />
      ) : null}
      {dialog?.kind === 'serverRoles' ? (
        <ServerRolesDialog
          server={dialog.server}
          service={service}
          messages={messages}
          busy={dialogBusy}
          error={dialogErrorText}
          {...(roleOptionsPort === undefined ? {} : { roleOptionsPort })}
          onClose={closeDialog}
          onSubmit={(codes) => {
            const target = dialog.server;
            void runMutation(async () => {
              const updated = await service.updateServer(target.serverKey, { allowedRoleCodes: codes });
              setSelectedServer((current) => (current?.id === target.id ? updated : current));
            }, 'updatedServer');
          }}
        />
      ) : null}
      {dialog?.kind === 'serverPublish' ? (
        <ServerPublishSettingsDialog
          server={dialog.server}
          messages={messages}
          busy={dialogBusy}
          error={dialogErrorText}
          onClose={closeDialog}
          onSubmit={(values) => {
            const target = dialog.server;
            void runMutation(async () => {
              const updated = await service.updateServer(target.serverKey, values);
              setSelectedServer((current) => (current?.id === target.id ? updated : current));
            }, 'updatedServer');
          }}
        />
      ) : null}
      {dialog?.kind === 'createConnector' ? (
        <ConnectorFormDialog
          connector={null}
          messages={messages}
          busy={dialogBusy}
          error={dialogErrorText}
          onClose={closeDialog}
          onSubmit={(values) => { void runMutation(async () => { await service.upsertConnector(dialog.server.id, connectorCommandFromValues(values)); }, 'createdConnector'); }}
        />
      ) : null}
      {dialog?.kind === 'editConnector' ? (
        <ConnectorFormDialog
          connector={dialog.connector}
          messages={messages}
          busy={dialogBusy}
          error={dialogErrorText}
          onClose={closeDialog}
          onSubmit={(values) => { void runMutation(async () => { await service.upsertConnector(dialog.server.id, connectorCommandFromValues(values)); }, 'updatedConnector'); }}
        />
      ) : null}
      {dialog?.kind === 'deleteServer' ? (
        <DeleteConfirmDialog
          title={messages.deleteServerTitle}
          hint={messages.deleteServerHint}
          confirmationValue={dialog.server.serverKey}
          messages={messages}
          busy={dialogBusy}
          error={dialogErrorText}
          onClose={closeDialog}
          onConfirm={() => { void runMutation(async () => {
            await service.deleteServer(dialog.server.serverKey);
            setSelectedServer((current) => current?.id === dialog.server.id ? null : current);
          }, 'deletedServer'); }}
        />
      ) : null}
      {dialog?.kind === 'deleteConnector' ? (
        <DeleteConfirmDialog
          title={messages.deleteConnectorTitle}
          hint={messages.deleteConnectorHint}
          confirmationValue={dialog.connector.connectorKey}
          messages={messages}
          busy={dialogBusy}
          error={dialogErrorText}
          onClose={closeDialog}
          onConfirm={() => { void runMutation(async () => { await service.deleteConnector(dialog.server.id, dialog.connector.connectorKey); }, 'deletedConnector'); }}
        />
      ) : null}
      {dialog?.kind === 'detail' ? (
        <ServerDetailDrawer
          server={dialog.server}
          service={service}
          locale={locale}
          messages={messages}
          onClose={closeDialog}
          onEdit={(server) => openDialog({ kind: 'editServer', server })}
          onSetRoles={(server) => openDialog({ kind: 'serverRoles', server })}
          onPublishSettings={(server) => openDialog({ kind: 'serverPublish', server })}
        />
      ) : null}
      {dialog?.kind === 'manageShelves' ? (
        <FeaturedShelvesDialog
          service={service}
          messages={messages}
          busy={dialogBusy}
          onClose={closeDialog}
          onCreate={() => openDialog({ kind: 'createShelf' })}
          onEdit={(shelf) => openDialog({ kind: 'editShelf', shelf })}
          onDelete={(shelf) => openDialog({ kind: 'deleteShelf', shelf })}
          onImportPublic={() => openDialog({ kind: 'importShelves' })}
        />
      ) : null}
      {dialog?.kind === 'createShelf' || dialog?.kind === 'editShelf' ? (
        <FeaturedShelfFormDialog
          shelf={dialog.kind === 'editShelf' ? dialog.shelf : null}
          service={service}
          messages={messages}
          busy={dialogBusy}
          error={dialogErrorText}
          {...(roleOptionsPort === undefined ? {} : { roleOptionsPort })}
          onClose={() => { if (!dialogBusy) setDialog({ kind: 'manageShelves' }); }}
          onSubmit={submitShelfForm}
        />
      ) : null}
      {dialog?.kind === 'deleteShelf' ? (
        <DeleteConfirmDialog
          title={messages.deleteFeaturedShelfTitle}
          hint={messages.deleteFeaturedShelfHint}
          confirmationValue={dialog.shelf.shelfCode}
          messages={messages}
          busy={dialogBusy}
          error={dialogErrorText}
          onClose={closeDialog}
          onConfirm={() => { void runMutation(async () => { await service.deleteFeaturedShelf(dialog.shelf.shelfCode); }, 'deletedShelfSuccess', () => setDialog({ kind: 'manageShelves' })); }}
        />
      ) : null}
      {dialog?.kind === 'visibility' ? (
        <McpVisibilityPolicyDialog
          service={service}
          messages={messages}
          busy={dialogBusy}
          error={dialogErrorText}
          onClose={closeDialog}
          onSubmit={(enabled) => { void runMutation(async () => { await service.updateVisibilityPolicy(enabled); }, 'visibilitySavedSuccess'); }}
        />
      ) : null}
      {dialog?.kind === 'bulkServers' ? (
        <McpBulkConfirmDialog
          title={messages.bulkConfirmTitle}
          hint={messages.bulkConfirmServersHint}
          busy={dialogBusy}
          error={dialogErrorText}
          messages={messages}
          onClose={closeDialog}
          onConfirm={runBulkConfirm}
        />
      ) : null}
      {dialog?.kind === 'createCategory' ? (
        <CategoryFormDialog
          category={null}
          categories={categories}
          messages={messages}
          busy={dialogBusy}
          error={dialogErrorText}
          onClose={closeDialog}
          onSubmit={(values) => { void runMutation(async () => { await service.createCategory(categoryCreateCommandFromValues(values)); }, 'createdCategorySuccess', reloadCategories); }}
        />
      ) : null}
      {dialog?.kind === 'editCategory' ? (
        <CategoryFormDialog
          category={dialog.category}
          categories={categories}
          messages={messages}
          busy={dialogBusy}
          error={dialogErrorText}
          onClose={closeDialog}
          onSubmit={(values) => { void runMutation(async () => { await service.updateCategory(dialog.category.categoryCode, categoryUpdateCommandFromValues(values)); }, 'updatedCategorySuccess', reloadCategories); }}
        />
      ) : null}
      {dialog?.kind === 'deleteCategory' ? (
        <DeleteConfirmDialog
          title={messages.deleteCategoryTitle}
          hint={messages.deleteCategoryHint}
          confirmationValue={dialog.category.categoryCode}
          messages={messages}
          busy={dialogBusy}
          error={dialogErrorText}
          onClose={closeDialog}
          onConfirm={() => { void runMutation(async () => { await service.deleteCategory(dialog.category.categoryCode); }, 'deletedCategorySuccess', reloadCategories); }}
        />
      ) : null}
      {dialog?.kind === 'bulkCategories' ? (
        <McpBulkConfirmDialog
          title={messages.bulkConfirmTitle}
          hint={messages.bulkConfirmCategoriesHint}
          busy={dialogBusy}
          error={dialogErrorText}
          messages={messages}
          onClose={closeDialog}
          onConfirm={runBulkCategoriesConfirm}
        />
      ) : null}
      {categoryTemplateOpen ? (
        <IndustryCategoryTemplateDialog
          labels={createIndustryCategoryTemplateLabels(locale, {
            title: messages.categoryTemplateTitle,
            subtitle: messages.categoryTemplateSubtitle,
          })}
          loadCatalog={(signal) => service.listCategoryTemplates(signal)}
          applyTemplate={(templateCode, targetLocale) => service.applyCategoryTemplate(templateCode, targetLocale)}
          describeError={(reason) => connectorsErrorMessage(reason, messages)}
          onClose={() => setCategoryTemplateOpen(false)}
          onApplied={(result) => {
            showSuccessToast(formatConnectorsMessage(messages.categoryTemplateApplied, {
              created: result.createdCount,
              reused: result.reusedCount,
            }));
            reloadCategories();
            refreshLists();
          }}
        />
      ) : null}
      {dataTemplateOpen ? (
        <IndustryDataTemplateDialog
          labels={createIndustryDataTemplateLabels(locale, {
            title: messages.dataTemplateTitle,
            subtitle: messages.dataTemplateSubtitle,
          })}
          loadCatalog={(signal) => service.listDataTemplates(signal)}
          loadConfiguredCategories={async () => (await service.listCategories()).map((category) => category.categoryCode)}
          applyTemplate={(templateCode, targetLocale) => service.applyDataTemplate(templateCode, targetLocale)}
          initializeCategories={(templateCode, targetLocale) => service.applyCategoryTemplate(templateCode, targetLocale)}
          describeError={(reason) => connectorsErrorMessage(reason, messages)}
          onClose={() => setDataTemplateOpen(false)}
          onCategoriesInitialized={(result) => {
            showSuccessToast(formatConnectorsMessage(messages.categoryTemplateApplied, {
              created: result.createdCount,
              reused: result.reusedCount,
            }));
            reloadCategories();
          }}
          onApplied={(result) => {
            showSuccessToast(formatConnectorsMessage(messages.dataTemplateApplied, {
              created: result.createdCount,
              reused: result.reusedCount,
              total: result.totalCount,
            }));
            reloadCategories();
            refreshLists();
          }}
        />
      ) : null}
      {dialog?.kind === 'importServers' || dialog?.kind === 'importCategories' || dialog?.kind === 'importShelves' ? (
        <McpPublicMarketDialog
          kind={dialog.kind === 'importServers' ? 'server' : dialog.kind === 'importCategories' ? 'category' : 'featured'}
          service={service}
          locale={locale}
          messages={messages}
          categoryName={(categoryCode) => {
            if (categoryCode === null) return messages.categoryNone;
            return categories.find((category) => category.categoryCode === categoryCode)?.name ?? categoryCode;
          }}
          lifecycleLabel={(status) => lifecycleLabel(status, messages)}
          describeError={(reason) => connectorsErrorMessage(reason, messages)}
          onClose={() => { if (!dialogBusy) setDialog(null); }}
          onImported={(names) => {
            if (names.length === 0) return;
            const first = names[0] ?? '';
            if (dialog.kind === 'importServers') {
              showSuccessToast(names.length === 1
                ? formatConnectorsMessage(messages.publicServerImported, { name: first })
                : formatConnectorsMessage(messages.publicServerImportedCount, { count: names.length }));
              refreshLists();
            } else if (dialog.kind === 'importCategories') {
              showSuccessToast(names.length === 1
                ? formatConnectorsMessage(messages.publicCategoryImported, { name: first })
                : formatConnectorsMessage(messages.publicCategoryImportedCount, { count: names.length }));
              reloadCategories();
              refreshLists();
            } else {
              showSuccessToast(names.length === 1
                ? formatConnectorsMessage(messages.publicFeaturedImported, { title: first })
                : formatConnectorsMessage(messages.publicFeaturedImportedCount, { count: names.length }));
              refreshLists();
            }
          }}
        />
      ) : null}
    </div>
  );
}
