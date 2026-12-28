import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from 'react';
import {
  roleVisibilityCodesForMode,
  roleVisibilityModeForCodes,
  validateRoleVisibilitySelection,
  showErrorToast,
  showSuccessToast,
  type DriveUploadPort,
  type RoleOptionsPort,
  type RoleVisibilityMode,
} from '@sdkwork/enterprise-admin-pc-core';
import { RoleVisibilityField, createRoleVisibilityLabels, type RoleVisibilityLabels } from '@sdkwork/enterprise-admin-pc-ui';
import { useDialogFocus } from '../components/useDialogFocus.ts';
import { formatMessage } from '../formatMessage.ts';
import { messagesFor, type ExpertsLocale, type ExpertsMessages } from '../i18n/manifest.ts';
import {
  EnterpriseAdminExpertsServiceError,
  isEnterpriseExpertArchiveFile,
  type EnterpriseAdminExpertsService,
  type EnterpriseExpertDivision,
  type EnterpriseExpertEditorCatalogOption,
  type EnterpriseExpertEditorCatalogs,
  type EnterpriseExpertEditorConfig,
  type EnterpriseExpertEditorRecord,
} from '../services/enterpriseAdminExpertsService.ts';
import './experts.css';

export interface ExpertEditorPageProps {
  readonly service: EnterpriseAdminExpertsService;
  readonly locale: ExpertsLocale;
  readonly agentId: string;
  readonly uploadPort?: DriveUploadPort;
  /** IAM role directory for the basic-information role picker. */
  readonly roleOptionsPort?: RoleOptionsPort;
  readonly catalogs?: EnterpriseExpertEditorCatalogs;
  readonly onBack: () => void;
}

type CatalogKind = 'models' | 'memory' | 'tools' | 'knowledge' | 'skills' | 'mcp';
type PickerKind = 'memory' | 'tools' | 'knowledge' | 'skills' | 'mcp';

interface CatalogState {
  readonly options: readonly EnterpriseExpertEditorCatalogOption[] | null;
  readonly loading: boolean;
  readonly failed: boolean;
}

const EMPTY_CATALOG: CatalogState = { options: null, loading: false, failed: false };

interface PreviewMessage {
  readonly id: string;
  readonly role: 'user' | 'assistant';
  readonly content: string;
  readonly time: string;
}

const EXPERT_AVATAR_MAX_BYTES = 512 * 1024;
const EXPERT_AVATAR_EXTENSIONS: Readonly<Record<string, boolean>> = {
  '.png': true,
  '.jpg': true,
  '.jpeg': true,
  '.svg': true,
};

function previewTime(locale: ExpertsLocale): string {
  return new Date().toLocaleTimeString([locale], { hour: '2-digit', minute: '2-digit' });
}

function editorFailure(reason: unknown, messages: ExpertsMessages): string {
  if (reason instanceof EnterpriseAdminExpertsServiceError) {
    const failures: Readonly<Record<EnterpriseAdminExpertsServiceError['code'], string>> = {
      AUTH_REQUIRED: messages.authRequired,
      ORGANIZATION_LOGIN_REQUIRED: messages.editorOrganizationLoginRequired,
      PERMISSION_DENIED: messages.editorPermissionDenied,
      NOT_FOUND: messages.notFound,
      CATALOG_UNAVAILABLE: messages.catalogUnavailable,
      VALIDATION_FAILED: messages.editorRequestInvalid,
      CONFLICT: messages.conflict,
      NETWORK_FAILED: messages.networkFailed,
      TIMEOUT: messages.timeout,
      SERVER_FAILED: messages.serverFailed,
    };
    return failures[reason.code];
  }
  return messages.operationFailed;
}

function editorIssueMessage(
  issue: { readonly key: keyof ExpertsMessages } | { readonly reason: unknown } | null,
  messages: ExpertsMessages,
): string {
  if (issue === null) return '';
  return 'reason' in issue ? editorFailure(issue.reason, messages) : messages[issue.key];
}

function validateEditorConfig(config: EnterpriseExpertEditorConfig): keyof ExpertsMessages | null {
  if (config.name.trim().length === 0) return 'nameRequired';
  if (config.divisionCode.trim().length === 0) return 'divisionRequired';
  if (!Number.isFinite(config.temperature) || config.temperature < 0 || config.temperature > 2) {
    return 'editorTemperatureInvalid';
  }
  if (!Number.isSafeInteger(config.advanced.maxTokens) || config.advanced.maxTokens < 256 || config.advanced.maxTokens > 32768) {
    return 'editorMaxTokensInvalid';
  }
  if (config.knowledgeTopK !== null && (!Number.isSafeInteger(config.knowledgeTopK) || config.knowledgeTopK < 1 || config.knowledgeTopK > 32)) {
    return 'editorKnowledgeTopKInvalid';
  }
  if (config.knowledgeMinScore !== null && (!Number.isFinite(config.knowledgeMinScore) || config.knowledgeMinScore < 0 || config.knowledgeMinScore > 1)) {
    return 'editorKnowledgeMinScoreInvalid';
  }
  return null;
}

function expertsRoleVisibilityLabels(messages: ExpertsMessages): RoleVisibilityLabels {
  return createRoleVisibilityLabels(messages.locale, {
    groupLabel: messages.allowedRoles,
    allRoles: messages.roleVisibilityAll,
    allRolesHint: messages.roleVisibilityAllHint,
    restrictedRoles: messages.roleVisibilityRestricted,
    restrictedRolesHint: messages.roleVisibilityRestrictedHint,
    rolesLoading: messages.roleVisibilityRolesLoading,
    rolesLoadFailed: messages.roleVisibilityRolesLoadFailed,
    rolesUnavailable: messages.roleVisibilityRolesUnavailable,
  });
}

function EditorAvatar({
  name,
  avatar,
  uploadPort,
  size = 'medium',
}: {
  readonly name: string;
  readonly avatar: string;
  readonly uploadPort?: DriveUploadPort | undefined;
  readonly size?: 'medium' | 'large';
}) {
  const [src, setSrc] = useState('');
  useEffect(() => {
    let cancelled = false;
    if (/^https?:\/\//u.test(avatar)) {
      setSrc(avatar);
      return;
    }
    if (!avatar.startsWith('drive://') || uploadPort?.resolveDownloadUrl === undefined) {
      setSrc('');
      return;
    }
    void uploadPort.resolveDownloadUrl(avatar).then((url) => {
      if (!cancelled) setSrc(url);
    }).catch(() => {
      if (!cancelled) setSrc('');
    });
    return () => {
      cancelled = true;
    };
  }, [avatar, uploadPort]);
  const initial = Array.from(name.trim())[0]?.toUpperCase() ?? '?';
  return (
    <span className={`ea-expert-editor-avatar${size === 'large' ? ' is-large' : ''}`} aria-hidden="true">
      {src.length > 0 ? <img src={src} alt="" /> : <span>{initial}</span>}
    </span>
  );
}

function SectionIcon({ kind }: { readonly kind: 'prompt' | 'model' | 'memory' | 'extensions' | 'advanced' | 'conversation' | 'preview' }) {
  const common = {
    width: 15,
    height: 15,
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 1.8,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
    'aria-hidden': true,
  };
  switch (kind) {
    case 'prompt':
      return <svg {...common}><path d="M12 3a4 4 0 0 0-4 4v1a4 4 0 0 0-2 7 4 4 0 0 0 6 4 4 4 0 0 0 6-4 4 4 0 0 0-2-7V7a4 4 0 0 0-4-4Z" /><path d="M12 3v18" /></svg>;
    case 'model':
      return <svg {...common}><circle cx="12" cy="12" r="4" /><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9 7 7M17 17l2.1 2.1M19.1 4.9 17 7M7 17l-2.1 2.1" /></svg>;
    case 'memory':
      return <svg {...common}><ellipse cx="12" cy="6" rx="7" ry="3" /><path d="M5 6v6c0 1.7 3.1 3 7 3s7-1.3 7-3V6" /><path d="M5 12v6c0 1.7 3.1 3 7 3s7-1.3 7-3v-6" /></svg>;
    case 'extensions':
      return <svg {...common}><path d="m14.7 6.3 3 3a2.2 2.2 0 0 0-3 3l-8.4 8.4a2.1 2.1 0 0 1-3-3l8.4-8.4a2.2 2.2 0 0 0 3-3Z" /></svg>;
    case 'advanced':
      return <svg {...common}><circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.9l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.9-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1-1.5 1.7 1.7 0 0 0-1.9.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.9 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1 1.7 1.7 0 0 0-.3-1.9l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.9.3h.1a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.9-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.9v.1a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1Z" /></svg>;
    case 'conversation':
      return <svg {...common}><path d="M21 15a4 4 0 0 1-4 4H8l-5 3V7a4 4 0 0 1 4-4h10a4 4 0 0 1 4 4Z" /></svg>;
    case 'preview':
      return <svg {...common}><circle cx="12" cy="12" r="9" /><path d="m10 8 5 4-5 4Z" /></svg>;
  }
}

function EditorToggle({
  label,
  hint,
  checked,
  disabled = false,
  onChange,
}: {
  readonly label: string;
  readonly hint?: string;
  readonly checked: boolean;
  readonly disabled?: boolean;
  readonly onChange: (value: boolean) => void;
}) {
  return (
    <div className="ea-expert-editor-toggle-row">
      <div>
        <strong>{label}</strong>
        {hint !== undefined ? <small>{hint}</small> : null}
      </div>
      <button
        className={`ea-expert-editor-switch${checked ? ' is-on' : ''}`}
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        disabled={disabled}
        onClick={() => onChange(!checked)}
      >
        <i />
      </button>
    </div>
  );
}

function EditorAccordion({
  title,
  icon,
  badge,
  defaultExpanded = false,
  children,
}: {
  readonly title: string;
  readonly icon: ReactNode;
  readonly badge?: ReactNode;
  readonly defaultExpanded?: boolean;
  readonly children: ReactNode;
}) {
  const [expanded, setExpanded] = useState(defaultExpanded);
  return (
    <section className={`ea-expert-editor-accordion${expanded ? ' is-expanded' : ''}`}>
      <button
        className="ea-expert-editor-accordion-trigger"
        type="button"
        aria-expanded={expanded}
        onClick={() => setExpanded((value) => !value)}
      >
        <span className="ea-expert-editor-accordion-title">{icon}<strong>{title}</strong></span>
        <span className="ea-expert-editor-accordion-meta">
          {badge}
          <span className={`ea-expert-editor-chevron${expanded ? ' is-open' : ''}`} aria-hidden="true">⌄</span>
        </span>
      </button>
      {expanded ? <div className="ea-expert-editor-accordion-body">{children}</div> : null}
    </section>
  );
}

function CapabilityChips({
  values,
  options,
  removeLabel,
  disabled,
  onRemove,
}: {
  readonly values: readonly string[];
  readonly options: readonly EnterpriseExpertEditorCatalogOption[] | null;
  readonly removeLabel: string;
  readonly disabled: boolean;
  readonly onRemove: (id: string) => void;
}) {
  const labelFor = (id: string): string => options?.find((option) => option.id === id)?.label ?? id;
  return (
    <div className="ea-expert-editor-chips">
      {values.map((value) => {
        const label = labelFor(value);
        return (
          <span className="ea-expert-editor-chip" key={value}>
            {label}
            <button
              type="button"
              disabled={disabled}
              aria-label={removeLabel.replaceAll('{value}', label)}
              onClick={() => onRemove(value)}
            >×</button>
          </span>
        );
      })}
    </div>
  );
}

function CapabilityRow({
  label,
  emptyText,
  values,
  options,
  addLabel,
  removeLabel,
  canAdd,
  disabled,
  onAdd,
  onRemove,
}: {
  readonly label: string;
  readonly emptyText: string;
  readonly values: readonly string[];
  readonly options: readonly EnterpriseExpertEditorCatalogOption[] | null;
  readonly addLabel: string;
  readonly removeLabel: string;
  readonly canAdd: boolean;
  readonly disabled: boolean;
  readonly onAdd: () => void;
  readonly onRemove: (id: string) => void;
}) {
  return (
    <div className="ea-expert-editor-capability">
      <div className="ea-expert-editor-capability-head">
        <span>{label}</span>
        {canAdd ? (
          <button className="ea-expert-editor-chip-button" type="button" disabled={disabled} onClick={onAdd}>
            {values.length > 0 ? addLabel : `+ ${label}`}
          </button>
        ) : null}
      </div>
      {values.length > 0
        ? <CapabilityChips values={values} options={options} removeLabel={removeLabel} disabled={disabled} onRemove={onRemove} />
        : <p className="ea-expert-editor-empty-hint">{emptyText}</p>}
    </div>
  );
}

function ExpertEditorShell({
  label,
  children,
}: {
  readonly label: string;
  readonly children: ReactNode;
}) {
  const titleId = useId();
  return (
    <div className="ea-overlay ea-expert-editor-overlay" role="presentation">
      <section
        className="ea-expert-editor-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        data-expert-editor-modal
      >
        <div className="ea-page-stack ea-expert-editor-page">
          <h2 id={titleId} className="ea-sr-only">{label}</h2>
          {children}
        </div>
      </section>
    </div>
  );
}

export function ExpertEditorPage({
  service,
  locale,
  agentId,
  uploadPort,
  roleOptionsPort,
  catalogs,
  onBack,
}: ExpertEditorPageProps) {
  const messages = messagesFor(locale);
  const [record, setRecord] = useState<EnterpriseExpertEditorRecord | null>(null);
  const [config, setConfig] = useState<EnterpriseExpertEditorConfig | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadIssue, setLoadIssue] = useState<{ readonly reason: unknown } | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [revision, setRevision] = useState(0);
  const [busy, setBusy] = useState<'save' | 'publish' | null>(null);
  const [packageBusy, setPackageBusy] = useState(false);
  const [packageProgress, setPackageProgress] = useState<number | null>(null);
  const [modelCatalog, setModelCatalog] = useState<CatalogState>(EMPTY_CATALOG);
  const [memoryCatalog, setMemoryCatalog] = useState<CatalogState>(EMPTY_CATALOG);
  const [toolCatalog, setToolCatalog] = useState<CatalogState>(EMPTY_CATALOG);
  const [knowledgeCatalog, setKnowledgeCatalog] = useState<CatalogState>(EMPTY_CATALOG);
  const [skillCatalog, setSkillCatalog] = useState<CatalogState>(EMPTY_CATALOG);
  const [mcpCatalog, setMcpCatalog] = useState<CatalogState>(EMPTY_CATALOG);
  const [divisions, setDivisions] = useState<readonly EnterpriseExpertDivision[]>([]);
  const [pickerKind, setPickerKind] = useState<PickerKind | null>(null);
  const [pickerDraft, setPickerDraft] = useState<readonly string[]>([]);
  const [pickerSearch, setPickerSearch] = useState('');
  const [basicInfoOpen, setBasicInfoOpen] = useState(false);
  const [previewMessages, setPreviewMessages] = useState<readonly PreviewMessage[]>([]);
  const [previewInput, setPreviewInput] = useState('');
  const [previewSending, setPreviewSending] = useState(false);
  const [previewIssue, setPreviewIssue] = useState<{ readonly key: keyof ExpertsMessages } | { readonly reason: unknown } | null>(null);
  const [sessionId, setSessionId] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const promptRef = useRef<HTMLTextAreaElement>(null);
  const packageFileRef = useRef<HTMLInputElement>(null);
  const previewEndRef = useRef<HTMLDivElement>(null);
  const previewAbortRef = useRef<AbortController | null>(null);
  const previewRequestRef = useRef(0);
  const disabled = busy !== null || packageBusy;
  const dirty = useMemo(
    () => record !== null && config !== null && JSON.stringify(config) !== JSON.stringify(record.config),
    [config, record],
  );
  const loadErrorMessage = editorIssueMessage(loadIssue, messages);
  const previewErrorMessage = editorIssueMessage(previewIssue, messages);

  const loadCatalog = useCallback(async (kind: CatalogKind): Promise<void> => {
    const store = (state: CatalogState): void => {
      switch (kind) {
        case 'models': setModelCatalog(state); break;
        case 'memory': setMemoryCatalog(state); break;
        case 'tools': setToolCatalog(state); break;
        case 'knowledge': setKnowledgeCatalog(state); break;
        case 'skills': setSkillCatalog(state); break;
        case 'mcp': setMcpCatalog(state); break;
      }
    };
    let loader: (() => Promise<readonly EnterpriseExpertEditorCatalogOption[]>) | undefined;
    if (kind === 'tools') {
      loader = () => service.listMediaTools();
    } else if (kind === 'models') {
      loader = catalogs?.listModels;
    } else if (kind === 'memory') {
      loader = catalogs?.listMemorySpaces;
    } else if (kind === 'knowledge') {
      loader = catalogs?.listKnowledgeBases;
    } else if (kind === 'skills') {
      loader = catalogs?.listSkills;
    } else {
      loader = catalogs?.listMcpServers;
    }
    if (loader === undefined) return;
    store({ options: null, loading: true, failed: false });
    try {
      const options = await loader();
      store({ options, loading: false, failed: false });
    } catch {
      store({ options: null, loading: false, failed: true });
    }
  }, [catalogs, service]);

  useEffect(() => {
    void loadCatalog('models');
    void loadCatalog('memory');
  }, [loadCatalog]);

  useEffect(() => {
    const controller = new AbortController();
    let current = true;
    void service.listDivisions(controller.signal).then((next) => {
      if (current && !controller.signal.aborted) setDivisions(next);
    }).catch(() => undefined);
    return () => {
      current = false;
      controller.abort();
    };
  }, [service]);

  useEffect(() => {
    const controller = new AbortController();
    let current = true;
    previewAbortRef.current?.abort();
    previewRequestRef.current += 1;
    setLoading(true);
    setLoadIssue(null);
    setNotFound(false);
    setRecord(null);
    setConfig(null);
    setPreviewMessages([]);
    setPreviewInput('');
    setPreviewIssue(null);
    setPreviewSending(false);
    setSessionId('');
    void service.retrieveExpertEditor(agentId, controller.signal).then((next) => {
      if (!current || controller.signal.aborted) return;
      setRecord(next);
      setConfig(next.config);
      if (next.config.welcomeMessage.trim().length > 0) {
        setPreviewMessages([{
          id: crypto.randomUUID(),
          role: 'assistant',
          content: next.config.welcomeMessage,
          time: previewTime(locale),
        }]);
      }
    }).catch((reason: unknown) => {
      if (!current || controller.signal.aborted) return;
      if (reason instanceof EnterpriseAdminExpertsServiceError && reason.code === 'NOT_FOUND') {
        setNotFound(true);
      } else {
        setLoadIssue({ reason });
      }
    }).finally(() => {
      if (current && !controller.signal.aborted) setLoading(false);
    });
    return () => {
      current = false;
      controller.abort();
    };
  }, [agentId, revision, service]);

  useEffect(() => () => {
    previewAbortRef.current?.abort();
  }, []);

  useEffect(() => {
    previewEndRef.current?.scrollIntoView({ block: 'nearest' });
  }, [previewMessages, previewSending]);

  useEffect(() => {
    if (!dirty) return;
    const beforeUnload = (event: BeforeUnloadEvent): void => {
      event.preventDefault();
      event.returnValue = messages.editorLeaveConfirm;
    };
    window.addEventListener('beforeunload', beforeUnload);
    return () => window.removeEventListener('beforeunload', beforeUnload);
  }, [dirty, messages.editorLeaveConfirm]);

  const updateConfig = <K extends keyof EnterpriseExpertEditorConfig>(
    key: K,
    value: EnterpriseExpertEditorConfig[K],
  ): void => {
    setConfig((current) => current === null ? null : { ...current, [key]: value });
  };

  const updateAdvanced = <K extends keyof EnterpriseExpertEditorConfig['advanced']>(
    key: K,
    value: EnterpriseExpertEditorConfig['advanced'][K],
  ): void => {
    setConfig((current) => current === null
      ? null
      : { ...current, advanced: { ...current.advanced, [key]: value } });
  };

  const insertIntoPrompt = (text: string): void => {
    if (config === null) return;
    const textarea = promptRef.current;
    const start = textarea?.selectionStart ?? config.systemPrompt.length;
    const end = textarea?.selectionEnd ?? config.systemPrompt.length;
    const next = `${config.systemPrompt.slice(0, start)}${text}${config.systemPrompt.slice(end)}`;
    updateConfig('systemPrompt', next);
    window.setTimeout(() => {
      textarea?.focus();
      const cursor = start + text.length;
      textarea?.setSelectionRange(cursor, cursor);
    }, 0);
  };

  const validateCurrentConfig = (): EnterpriseExpertEditorConfig | null => {
    if (config === null) return null;
    const key = validateEditorConfig(config);
    if (key !== null) {
      showErrorToast(messages.operationFailed, messages[key]);
      return null;
    }
    return config;
  };

  const persistCurrentConfig = async (): Promise<EnterpriseExpertEditorRecord | null> => {
    if (record === null || config === null) return null;
    const validated = validateCurrentConfig();
    if (validated === null) return null;
    try {
      const saved = await service.updateExpertEditor(agentId, {
        config: validated,
        expectedVersion: record.version,
      });
      setRecord(saved);
      setConfig(saved.config);
      return saved;
    } catch (reason) {
      showErrorToast(messages.operationFailed, editorFailure(reason, messages));
      return null;
    }
  };

  const uploadPackage = async (file: File): Promise<void> => {
    if (record === null || config === null || packageBusy) return;
    if (!isEnterpriseExpertArchiveFile(file)) {
      showErrorToast(messages.operationFailed, messages.packageInvalid);
      return;
    }
    if (dirty) {
      setBusy('save');
      try {
        const saved = await persistCurrentConfig();
        if (saved === null) return;
      } finally {
        setBusy(null);
      }
    }
    setPackageBusy(true);
    setPackageProgress(0);
    try {
      const uploaded = await service.uploadExpertPackage(agentId, file, (ratio) => setPackageProgress(ratio));
      await service.attachExpertPackage(agentId, uploaded);
      showSuccessToast(messages.editorPackageUploadSuccess);
      setRevision((value) => value + 1);
    } catch {
      showErrorToast(messages.operationFailed, messages.editorPackageUploadFailed);
    } finally {
      setPackageBusy(false);
      setPackageProgress(null);
    }
  };

  const saveDraft = async (): Promise<void> => {
    if (record === null || config === null || busy !== null) return;
    setBusy('save');
    try {
      const saved = await persistCurrentConfig();
      if (saved !== null) showSuccessToast(messages.editorSaveSuccess);
    } finally {
      setBusy(null);
    }
  };

  const publish = async (): Promise<void> => {
    if (record === null || config === null || busy !== null) return;
    setBusy('publish');
    try {
      const saved = await persistCurrentConfig();
      if (saved === null) return;
      const published = await service.publishExpertEditor(agentId, saved.version);
      setRecord(published);
      setConfig(published.config);
      showSuccessToast(messages.editorPublishSuccess);
      onBack();
    } catch (reason) {
      showErrorToast(messages.operationFailed, editorFailure(reason, messages));
    } finally {
      setBusy(null);
    }
  };

  const leave = (): void => {
    if (dirty && !window.confirm(messages.editorLeaveConfirm)) return;
    onBack();
  };

  const openPicker = (kind: PickerKind): void => {
    if (config === null) return;
    setPickerKind(kind);
    setPickerSearch('');
    setPickerDraft(kind === 'memory'
      ? (config.memorySpaceId ? [config.memorySpaceId] : [])
      : kind === 'knowledge' ? [...config.knowledgeBaseIds]
        : kind === 'skills' ? [...config.skillIds]
          : kind === 'mcp' ? [...config.mcpServerKeys]
            : [...config.toolIds]);
    const state = kind === 'memory' ? memoryCatalog
      : kind === 'tools' ? toolCatalog
        : kind === 'knowledge' ? knowledgeCatalog
          : kind === 'skills' ? skillCatalog
            : mcpCatalog;
    const loaderAvailable = kind === 'tools'
      || (kind === 'memory' && catalogs?.listMemorySpaces !== undefined)
      || (kind === 'knowledge' && catalogs?.listKnowledgeBases !== undefined)
      || (kind === 'skills' && catalogs?.listSkills !== undefined)
      || (kind === 'mcp' && catalogs?.listMcpServers !== undefined);
    if (loaderAvailable && state.options === null && !state.loading) {
      void loadCatalog(kind === 'tools' ? 'tools' : kind);
    }
  };

  const pickerStateFor = (kind: PickerKind): CatalogState => (
    kind === 'memory' ? memoryCatalog
      : kind === 'tools' ? toolCatalog
        : kind === 'knowledge' ? knowledgeCatalog
          : kind === 'skills' ? skillCatalog
            : mcpCatalog
  );

  const applyPicker = (): void => {
    if (pickerKind === null || config === null) return;
    if (pickerKind === 'memory') {
      const spaceId = pickerDraft[0] ?? '';
      updateConfig('memorySpaceId', spaceId);
      if (spaceId.length > 0) updateConfig('memoryEnabled', true);
    } else if (pickerKind === 'tools') {
      updateConfig('toolIds', [...pickerDraft]);
    } else if (pickerKind === 'knowledge') {
      updateConfig('knowledgeBaseIds', [...pickerDraft]);
    } else if (pickerKind === 'skills') {
      updateConfig('skillIds', [...pickerDraft]);
    } else {
      updateConfig('mcpServerKeys', [...pickerDraft]);
    }
    setPickerKind(null);
  };

  const pickerTitle = (kind: PickerKind): string => (
    kind === 'memory' ? messages.editorSelectMemory
      : kind === 'tools' ? messages.editorToolsGroup
        : kind === 'knowledge' ? messages.editorKnowledgeGroup
          : kind === 'skills' ? messages.editorSkillsGroup
            : messages.editorMcpLabel
  );

  const updateStarter = (index: number, value: string): void => {
    if (config === null) return;
    const next = [...config.suggestedPrompts];
    next[index] = value;
    updateConfig('suggestedPrompts', next);
  };

  const addStarter = (): void => {
    if (config === null) return;
    updateConfig('suggestedPrompts', [...config.suggestedPrompts, '']);
  };

  const removeStarter = (index: number): void => {
    if (config === null) return;
    updateConfig('suggestedPrompts', config.suggestedPrompts.filter((_, entry) => entry !== index));
  };

  const seedPreview = useCallback((welcomeMessage: string): readonly PreviewMessage[] => (
    welcomeMessage.trim().length > 0
      ? [{ id: crypto.randomUUID(), role: 'assistant', content: welcomeMessage, time: previewTime(locale) }]
      : []
  ), [locale]);

  const clearPreview = (): void => {
    previewRequestRef.current += 1;
    previewAbortRef.current?.abort();
    previewAbortRef.current = null;
    setPreviewMessages(config === null ? [] : seedPreview(config.welcomeMessage));
    setPreviewInput('');
    setPreviewIssue(null);
    setPreviewSending(false);
    setCopiedId(null);
    setSessionId('');
  };

  const sendPreviewContent = async (rawContent: string): Promise<void> => {
    const content = rawContent.trim();
    if (content.length === 0 || previewSending || record === null || config === null) return;
    if (dirty) {
      setBusy('save');
      try {
        const saved = await persistCurrentConfig();
        if (saved === null) return;
      } finally {
        setBusy(null);
      }
    }
    const controller = new AbortController();
    const request = ++previewRequestRef.current;
    previewAbortRef.current = controller;
    setPreviewSending(true);
    setPreviewIssue(null);
    setPreviewInput('');
    setPreviewMessages((current) => [...current, {
      id: crypto.randomUUID(),
      role: 'user',
      content,
      time: previewTime(locale),
    }]);
    try {
      const result = await service.previewExpert(
        agentId,
        content,
        sessionId.length > 0 ? sessionId : undefined,
        controller.signal,
      );
      if (request !== previewRequestRef.current || controller.signal.aborted) return;
      setSessionId(result.sessionId);
      if (result.text.length > 0) {
        setPreviewMessages((current) => [...current, {
          id: crypto.randomUUID(),
          role: 'assistant',
          content: result.text,
          time: previewTime(locale),
        }]);
      } else {
        setPreviewIssue({ key: 'editorPreviewEmptyResponse' });
      }
    } catch (reason) {
      if (request === previewRequestRef.current && !controller.signal.aborted) {
        setPreviewIssue({ reason });
      }
    } finally {
      if (request === previewRequestRef.current && !controller.signal.aborted) {
        setPreviewSending(false);
        previewAbortRef.current = null;
      }
    }
  };

  const sendPreview = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();
    await sendPreviewContent(previewInput);
  };

  const copyPreviewMessage = async (message: PreviewMessage): Promise<void> => {
    try {
      await navigator.clipboard.writeText(message.content);
      setCopiedId(message.id);
      window.setTimeout(() => setCopiedId((current) => current === message.id ? null : current), 2000);
    } catch {
      setCopiedId(null);
    }
  };

  if (loading) {
    return (
      <ExpertEditorShell label={messages.editorTitle}>
        <div className="ea-table-state" role="status">
          <span className="ea-loading-dot" />
          <strong>{messages.editorLoading}</strong>
        </div>
      </ExpertEditorShell>
    );
  }
  if (notFound) {
    return (
      <ExpertEditorShell label={messages.editorTitle}>
        <div className="ea-table-state" role="alert">
          <strong>{messages.editorNotFoundTitle}</strong>
          <p>{messages.editorNotFoundHint}</p>
          <button className="ea-button" type="button" onClick={onBack}>{messages.editorBack}</button>
        </div>
      </ExpertEditorShell>
    );
  }
  if (loadErrorMessage !== '' || record === null || config === null) {
    return (
      <ExpertEditorShell label={messages.editorTitle}>
        <div className="ea-message is-error" role="alert">
          <strong>{messages.editorLoadFailed}</strong>
          <p>{loadErrorMessage}</p>
          <button className="ea-button" type="button" onClick={() => setRevision((value) => value + 1)}>{messages.retry}</button>
          <button className="ea-button" type="button" onClick={onBack}>{messages.editorBack}</button>
        </div>
      </ExpertEditorShell>
    );
  }
  const localPackage = record.kind === 'local-execution' ? record.localPackage ?? null : null;
  const localEngine = localPackage?.entrypoint?.split('/')[0] ?? '';

  const modelOptions = modelCatalog.options;
  const modelKnown = modelOptions?.some((option) => option.id === config.model) ?? false;
  const attachedMemoryLabel = memoryCatalog.options?.find((option) => option.id === config.memorySpaceId)?.label
    ?? (config.memorySpaceId.length > 0 ? config.memorySpaceId : messages.editorMemoryNone);
  const extensionCount = config.toolIds.length + config.skillIds.length + config.knowledgeBaseIds.length + config.mcpServerKeys.length;
  const filteredPrompts = config.suggestedPrompts.filter((prompt) => prompt.trim().length > 0);

  return (
    <ExpertEditorShell label={messages.editorTitle}>
      <header className="ea-expert-editor-header">
        <button className="ea-expert-editor-back" type="button" aria-label={messages.editorBack} onClick={leave}>
          <span aria-hidden="true">‹</span>
          {messages.editorBack}
        </button>
        <div className="ea-expert-editor-actions">
          <span className={`ea-expert-editor-dirty${dirty ? ' is-visible' : ''}`}>{dirty ? messages.editorUnsaved : ''}</span>
          <button className="ea-button" type="button" disabled={disabled} onClick={() => void saveDraft()}>
            {busy === 'save' ? messages.editorSaving : messages.editorSaveDraft}
          </button>
          <button className="ea-button is-primary" type="button" disabled={disabled} onClick={() => void publish()}>
            {busy === 'publish' ? messages.editorPublishing : messages.editorPublish}
          </button>
        </div>
      </header>
      <div className="ea-expert-editor-grid">
        <aside className="ea-panel ea-expert-editor-prompt-panel">
          <header>
            <div>
              <h3><SectionIcon kind="prompt" />{messages.editorPromptTitle}</h3>
            </div>
            <button
              className="ea-expert-editor-optimize"
              type="button"
              disabled
              title={messages.editorAiOptimizeUnavailable}
            >
              {messages.editorAiOptimize}
            </button>
          </header>
          <div className="ea-expert-editor-prompt-tools">
            <button type="button" className="ea-expert-editor-prompt-tool" disabled={disabled} onClick={() => insertIntoPrompt('{{variable}}')}>
              {messages.editorVariables}
            </button>
            <button type="button" className="ea-expert-editor-prompt-tool" disabled={disabled} onClick={() => insertIntoPrompt(messages.editorPromptSnippet)}>
              {messages.editorSnippets}
            </button>
            <button type="button" className="ea-expert-editor-prompt-tool" disabled={disabled} onClick={() => insertIntoPrompt(messages.editorPromptTemplate)}>
              {messages.editorTemplates}
            </button>
          </div>
          <label className="ea-expert-editor-prompt-field">
            <span className="ea-sr-only">{messages.editorPromptTitle}</span>
            <textarea
              ref={promptRef}
              value={config.systemPrompt}
              disabled={disabled}
              placeholder={messages.editorPromptPlaceholder}
              onChange={(event) => updateConfig('systemPrompt', event.target.value)}
            />
          </label>
          <div className="ea-expert-editor-prompt-footer">
            <span>{messages.editorShiftEnter}</span>
            <span>{formatMessage(messages.editorCharacterCount, { count: config.systemPrompt.length })}</span>
          </div>
        </aside>

        <main className="ea-expert-editor-config-column">
          <section className="ea-expert-editor-identity-card">
            <button
              className="ea-expert-editor-identity"
              type="button"
              title={messages.editorBasicInfoHint}
              onClick={() => setBasicInfoOpen(true)}
            >
              <EditorAvatar name={config.name} avatar={config.avatar} uploadPort={uploadPort} />
              <span className="ea-expert-editor-identity-text">
                <strong>{config.name || messages.editorAssistantFallback}</strong>
                <small>{config.description || messages.editorBasicInfoHint}</small>
              </span>
              <span className="ea-expert-editor-identity-edit">{messages.editorBasicInfoEdit}</span>
            </button>
          </section>

          {record.kind === 'local-execution' ? (
            <section className="ea-expert-editor-package-card" aria-label={messages.editorPackageTitle} data-expert-local-package>
              <div className="ea-expert-editor-package-head">
                <div>
                  <h3>{messages.editorPackageTitle}</h3>
                  <p>{messages.editorPackageHint}</p>
                </div>
                <div className="ea-expert-editor-package-actions">
                  <button
                    className="ea-button"
                    type="button"
                    disabled={disabled}
                    onClick={() => packageFileRef.current?.click()}
                  >
                    {packageBusy ? messages.editorPackageUploading : messages.editorPackageUpload}
                  </button>
                  <input
                    ref={packageFileRef}
                    className="ea-experts-visually-hidden"
                    type="file"
                    accept=".zip,application/zip,application/x-zip-compressed"
                    tabIndex={-1}
                    aria-label={messages.editorPackageUpload}
                    onChange={(event) => {
                      const file = event.target.files?.[0];
                      event.target.value = '';
                      if (file !== undefined) void uploadPackage(file);
                    }}
                  />
                </div>
              </div>
              {localPackage === null ? (
                <p className="ea-expert-editor-empty-hint">{messages.editorPackageMissing}</p>
              ) : (
                <dl className="ea-expert-editor-package-meta">
                  <div>
                    <dd>{formatMessage(messages.editorPackageVersion, { version: localPackage.version ?? '1.0.0' })}</dd>
                  </div>
                  {localEngine.length > 0 ? (
                    <div>
                      <dd>{formatMessage(messages.editorPackageEngine, { engine: localEngine })}</dd>
                    </div>
                  ) : null}
                  {localPackage.entrypoint !== undefined && localPackage.entrypoint.length > 0 ? (
                    <div>
                      <dd>{formatMessage(messages.editorPackageEntrypoint, { entrypoint: localPackage.entrypoint })}</dd>
                    </div>
                  ) : null}
                  {localPackage.fileName.length > 0 ? (
                    <div>
                      <dd>{formatMessage(messages.editorPackageFileName, { name: localPackage.fileName })}</dd>
                    </div>
                  ) : null}
                  {localPackage.checksum !== null && localPackage.checksum.length > 0 ? (
                    <div>
                      <dd title={localPackage.checksum}>
                        {formatMessage(messages.editorPackageChecksum, { checksum: `${localPackage.checksum.slice(0, 16)}…` })}
                      </dd>
                    </div>
                  ) : null}
                </dl>
              )}
              {packageProgress !== null ? (
                <span className="ea-experts-package-progress" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(packageProgress * 100)}>
                  <i style={{ width: `${Math.round(packageProgress * 100)}%` }} />
                </span>
              ) : null}
            </section>
          ) : null}

          <EditorAccordion title={messages.editorModelSection} icon={<SectionIcon kind="model" />} defaultExpanded>
            <div className="ea-expert-editor-model-card">
              <span className="ea-expert-editor-model-icon"><SectionIcon kind="model" /></span>
              <label className="ea-expert-editor-model-field">
                <span>{messages.editorModel}</span>
                {catalogs?.listModels !== undefined ? (
                  <select
                    value={config.model}
                    disabled={disabled || modelCatalog.loading}
                    onChange={(event) => updateConfig('model', event.target.value)}
                  >
                    {config.model.length === 0 || !modelKnown ? (
                      <option value={config.model}>{config.model || messages.editorModelPlaceholder}</option>
                    ) : null}
                    {(modelOptions ?? []).map((option) => (
                      <option key={option.id} value={option.id}>{option.label}</option>
                    ))}
                  </select>
                ) : (
                  <input
                    value={config.model}
                    disabled={disabled}
                    placeholder={messages.editorModelPlaceholder}
                    onChange={(event) => updateConfig('model', event.target.value)}
                  />
                )}
              </label>
              <small className="ea-expert-editor-model-hint">
                {modelCatalog.loading
                  ? messages.editorModelsLoading
                  : modelCatalog.failed
                    ? (
                      <>
                        {messages.editorModelsFailed}{' '}
                        <button className="ea-text-button" type="button" onClick={() => void loadCatalog('models')}>
                          {messages.retry}
                        </button>
                      </>
                    )
                    : modelOptions !== null && modelOptions.length === 0
                      ? messages.editorModelsEmpty
                      : messages.editorSwitchModelHint}
              </small>
            </div>
            <label className="ea-expert-editor-slider-field">
              <span><span>{messages.editorTemperature}</span><output>{new Intl.NumberFormat(locale, { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(config.temperature)}</output></span>
              <input
                type="range"
                min="0"
                max="2"
                step="0.1"
                value={config.temperature}
                disabled={disabled}
                onChange={(event) => updateConfig('temperature', Number(event.target.value))}
              />
              <small><span>{messages.editorTemperatureDeterministic}</span><span>{messages.editorTemperatureCreative}</span></small>
            </label>
          </EditorAccordion>

          <EditorAccordion title={messages.editorMemorySection} icon={<SectionIcon kind="memory" />} defaultExpanded>
            <EditorToggle
              label={messages.editorMemoryLongTerm}
              hint={messages.editorMemoryLongTermDesc}
              checked={config.memoryEnabled}
              disabled={disabled}
              onChange={(value) => updateConfig('memoryEnabled', value)}
            />
            {config.memoryEnabled ? (
              <div className="ea-expert-editor-memory-panel">
                <div className="ea-expert-editor-memory-tips">
                  <div className="ea-expert-editor-memory-tips-head">
                    <span>{messages.editorMemoryVariables}</span>
                    <span className="ea-expert-editor-chip is-static">{messages.editorMemoryViewDatabase}</span>
                  </div>
                  <p><strong>TIPS:</strong> {messages.editorMemoryTips}</p>
                </div>
                <div className="ea-expert-editor-memory-attach">
                  <div>
                    <span>{messages.editorAttachedMemory}</span>
                    <strong>
                      {memoryCatalog.loading
                        ? messages.editorMemoryLoading
                        : attachedMemoryLabel}
                    </strong>
                    <small>
                      {config.memorySpaceId.length > 0
                        ? messages.editorMemoryChosenHint
                        : messages.editorMemoryAutoHint}
                    </small>
                  </div>
                  {catalogs?.listMemorySpaces !== undefined ? (
                    <button
                      className="ea-expert-editor-chip-button"
                      type="button"
                      disabled={disabled}
                      onClick={() => openPicker('memory')}
                    >
                      {messages.editorSelectMemory}
                    </button>
                  ) : null}
                </div>
                {memoryCatalog.failed ? (
                  <div className="ea-expert-editor-warning" role="status">
                    {messages.editorMemoryLoadFailed}{' '}
                    <button className="ea-text-button" type="button" onClick={() => void loadCatalog('memory')}>
                      {messages.retry}
                    </button>
                  </div>
                ) : null}
              </div>
            ) : null}
          </EditorAccordion>

          <EditorAccordion
            title={messages.editorExtensionsSection}
            icon={<SectionIcon kind="extensions" />}
            badge={extensionCount > 0 ? <span className="ea-expert-editor-count">{extensionCount}</span> : null}
          >
            <div className="ea-expert-editor-group">
              <h4>{messages.editorToolsGroup}</h4>
              <CapabilityRow
                label={messages.editorToolsLabel}
                emptyText={messages.editorToolsEmpty}
                values={config.toolIds}
                options={toolCatalog.options}
                addLabel={messages.editorManage}
                removeLabel={messages.editorRemove}
                canAdd
                disabled={disabled}
                onAdd={() => openPicker('tools')}
                onRemove={(id) => updateConfig('toolIds', config.toolIds.filter((value) => value !== id))}
              />
              {catalogs?.listMcpServers !== undefined || config.mcpServerKeys.length > 0 ? (
                <CapabilityRow
                  label={messages.editorMcpLabel}
                  emptyText={messages.editorToolsEmpty}
                  values={config.mcpServerKeys}
                  options={mcpCatalog.options}
                  addLabel={messages.editorManage}
                  removeLabel={messages.editorRemove}
                  canAdd={catalogs?.listMcpServers !== undefined}
                  disabled={disabled}
                  onAdd={() => openPicker('mcp')}
                  onRemove={(id) => updateConfig('mcpServerKeys', config.mcpServerKeys.filter((value) => value !== id))}
                />
              ) : null}
            </div>
            {catalogs?.listSkills !== undefined || config.skillIds.length > 0 ? (
              <div className="ea-expert-editor-group">
                <h4>{messages.editorSkillsGroup}</h4>
                <CapabilityRow
                  label={messages.editorSkillsGroup}
                  emptyText={messages.editorSkillsEmpty}
                  values={config.skillIds}
                  options={skillCatalog.options}
                  addLabel={messages.editorManage}
                  removeLabel={messages.editorRemove}
                  canAdd={catalogs?.listSkills !== undefined}
                  disabled={disabled}
                  onAdd={() => openPicker('skills')}
                  onRemove={(id) => updateConfig('skillIds', config.skillIds.filter((value) => value !== id))}
                />
              </div>
            ) : null}
            {catalogs?.listKnowledgeBases !== undefined || config.knowledgeBaseIds.length > 0 ? (
              <div className="ea-expert-editor-group">
                <h4>{messages.editorKnowledgeGroup}</h4>
                <CapabilityRow
                  label={messages.editorKnowledgeGroup}
                  emptyText={messages.editorKnowledgeEmpty}
                  values={config.knowledgeBaseIds}
                  options={knowledgeCatalog.options}
                  addLabel={messages.editorManage}
                  removeLabel={messages.editorRemove}
                  canAdd={catalogs?.listKnowledgeBases !== undefined}
                  disabled={disabled}
                  onAdd={() => openPicker('knowledge')}
                  onRemove={(id) => updateConfig('knowledgeBaseIds', config.knowledgeBaseIds.filter((value) => value !== id))}
                />
                <div className="ea-expert-editor-retrieval-grid">
                  <label className="ea-form-field">
                    <span>{messages.editorRetrievalTopK}</span>
                    <input
                      type="number"
                      min="1"
                      max="32"
                      step="1"
                      value={config.knowledgeTopK ?? ''}
                      disabled={disabled}
                      onChange={(event) => {
                        const value = event.target.value.trim();
                        updateConfig('knowledgeTopK', value.length === 0 ? null : Number(value));
                      }}
                    />
                  </label>
                  <label className="ea-form-field">
                    <span>{messages.editorRetrievalMinScore}</span>
                    <input
                      type="number"
                      min="0"
                      max="1"
                      step="0.05"
                      value={config.knowledgeMinScore ?? ''}
                      disabled={disabled}
                      onChange={(event) => {
                        const value = event.target.value.trim();
                        updateConfig('knowledgeMinScore', value.length === 0 ? null : Number(value));
                      }}
                    />
                  </label>
                  <small>{messages.editorRetrievalHint}</small>
                </div>
              </div>
            ) : null}
          </EditorAccordion>

          <EditorAccordion title={messages.editorAdvancedSection} icon={<SectionIcon kind="advanced" />}>
            <EditorToggle
              label={messages.editorJsonMode}
              hint={messages.editorJsonModeDesc}
              checked={config.jsonMode}
              disabled={disabled}
              onChange={(value) => updateConfig('jsonMode', value)}
            />
            <EditorToggle
              label={messages.editorWebSearch}
              checked={config.advanced.webSearch}
              disabled={disabled}
              onChange={(value) => updateAdvanced('webSearch', value)}
            />
            <EditorToggle
              label={messages.editorVectorMemory}
              checked={config.advanced.vectorMemory}
              disabled={disabled}
              onChange={(value) => updateAdvanced('vectorMemory', value)}
            />
            <EditorToggle
              label={messages.editorLongTermMemory}
              checked={config.advanced.longTermMemory}
              disabled={disabled}
              onChange={(value) => updateAdvanced('longTermMemory', value)}
            />
            <EditorToggle
              label={messages.editorShowSuggestedPrompts}
              checked={config.advanced.showSuggestedPrompts}
              disabled={disabled}
              onChange={(value) => updateAdvanced('showSuggestedPrompts', value)}
            />
            <label className="ea-form-field">
              <span>{messages.editorMaxTokens}</span>
              <input
                type="number"
                min="256"
                max="32768"
                step="1"
                value={config.advanced.maxTokens}
                disabled={disabled}
                onChange={(event) => updateAdvanced('maxTokens', Number(event.target.value))}
              />
              <small>{messages.editorMaxTokensHint}</small>
            </label>
          </EditorAccordion>

          <EditorAccordion title={messages.editorConversationSection} icon={<SectionIcon kind="conversation" />} defaultExpanded>
            <label className="ea-form-field">
              <span>{messages.editorWelcomeLabel}</span>
              <textarea
                rows={3}
                maxLength={1000}
                value={config.welcomeMessage}
                disabled={disabled}
                placeholder={messages.editorWelcomePlaceholder}
                onChange={(event) => updateConfig('welcomeMessage', event.target.value)}
              />
            </label>
            <div className="ea-form-field">
              <span>{messages.editorStartersLabel}</span>
              <div className="ea-expert-editor-starters">
                {config.suggestedPrompts.map((prompt, index) => (
                  <div className="ea-expert-editor-starter-row" key={index}>
                    <input
                      value={prompt}
                      disabled={disabled}
                      placeholder={messages.editorStarterPlaceholder}
                      aria-label={messages.editorStarterPlaceholder}
                      onChange={(event) => updateStarter(index, event.target.value)}
                    />
                    <button
                      className="ea-expert-editor-starter-remove"
                      type="button"
                      disabled={disabled}
                      aria-label={messages.editorRemove}
                      title={messages.editorRemove}
                      onClick={() => removeStarter(index)}
                    >×</button>
                  </div>
                ))}
                <button
                  className="ea-expert-editor-add-starter"
                  type="button"
                  disabled={disabled}
                  onClick={addStarter}
                >
                  {messages.editorAddStarter}
                </button>
              </div>
            </div>
          </EditorAccordion>
        </main>

        <aside className="ea-panel ea-expert-editor-preview-panel">
          <header>
            <div className="ea-expert-editor-preview-title">
              <h3><SectionIcon kind="preview" />{messages.editorPreviewTitle}</h3>
              {previewSending ? <span className="ea-expert-editor-thinking">{messages.editorThinking}</span> : null}
            </div>
            <div className="ea-expert-editor-preview-tools">
              <label>
                <input
                  type="checkbox"
                  checked={config.debugMode}
                  disabled={disabled}
                  onChange={(event) => updateConfig('debugMode', event.target.checked)}
                />
                {messages.editorShowThinking}
              </label>
              <span className="ea-expert-editor-divider" aria-hidden="true" />
              <button
                className="ea-expert-editor-clear"
                type="button"
                disabled={previewSending}
                title={messages.editorClearTooltip}
                onClick={clearPreview}
              >
                {messages.editorClear}
              </button>
            </div>
          </header>
          <div className="ea-expert-editor-chat" aria-live="polite">
            {previewMessages.length === 0 && !previewSending ? (
              <div className="ea-expert-editor-preview-empty">
                <strong>{messages.editorPreviewTitle}</strong>
                <p>{messages.editorEmptyChat}</p>
              </div>
            ) : null}
            {previewMessages.map((message) => (
              <article key={message.id} className={`ea-expert-editor-chat-message is-${message.role}`}>
                {message.role === 'assistant' ? (
                  <EditorAvatar name={config.name} avatar={config.avatar} uploadPort={uploadPort} />
                ) : null}
                <div className="ea-expert-editor-chat-bubble">
                  <span>
                    {message.role === 'user'
                      ? messages.editorUserRole
                      : (config.name || messages.editorAssistantFallback)}{' '}
                    <time>{message.time}</time>
                  </span>
                  <p>{message.content}</p>
                  {message.role === 'assistant' ? (
                    <button
                      className="ea-expert-editor-copy"
                      type="button"
                      aria-label={messages.editorCopy}
                      title={copiedId === message.id ? messages.editorCopied : messages.editorCopy}
                      onClick={() => void copyPreviewMessage(message)}
                    >
                      {copiedId === message.id ? messages.editorCopied : messages.editorCopy}
                    </button>
                  ) : null}
                </div>
              </article>
            ))}
            {previewSending ? (
              <article className="ea-expert-editor-chat-message is-assistant">
                <EditorAvatar name={config.name} avatar={config.avatar} uploadPort={uploadPort} />
                <div className="ea-expert-editor-chat-bubble">
                  <span>{config.name || messages.editorAssistantFallback}</span>
                  <p><span className="ea-loading-dot" /></p>
                </div>
              </article>
            ) : null}
            {previewErrorMessage !== '' ? <div className="ea-message is-error" role="alert">{previewErrorMessage}</div> : null}
            <div ref={previewEndRef} />
          </div>
          {config.advanced.showSuggestedPrompts && filteredPrompts.length > 0
            && !previewMessages.some((message) => message.role === 'user') ? (
              <div className="ea-expert-editor-suggested-prompts">
                {filteredPrompts.map((prompt) => (
                  <button
                    key={prompt}
                    className="ea-expert-editor-suggested-chip"
                    type="button"
                    disabled={previewSending}
                    onClick={() => void sendPreviewContent(prompt)}
                  >
                    {prompt}
                  </button>
                ))}
              </div>
            ) : null}
          <form className="ea-expert-editor-preview-form" onSubmit={(event) => void sendPreview(event)}>
            <textarea
              aria-label={messages.editorTestPlaceholder}
              value={previewInput}
              rows={3}
              maxLength={12000}
              disabled={disabled}
              placeholder={messages.editorTestPlaceholder}
              onChange={(event) => setPreviewInput(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter' && !event.shiftKey) {
                  event.preventDefault();
                  event.currentTarget.form?.requestSubmit();
                }
              }}
            />
            <button
              className="ea-button is-primary"
              type="submit"
              disabled={disabled || previewSending || previewInput.trim().length === 0}
            >
              {previewSending ? messages.editorSending : messages.editorSend}
            </button>
          </form>
        </aside>
      </div>

      {basicInfoOpen && (
        <ExpertBasicInfoDialog
          agentId={agentId}
          config={config}
          divisions={divisions}
          locale={locale}
          messages={messages}
          uploadPort={uploadPort}
          roleOptionsPort={roleOptionsPort}
          onClose={() => setBasicInfoOpen(false)}
          onApply={(patch) => {
            setConfig((current) => current === null ? null : { ...current, ...patch });
            setBasicInfoOpen(false);
            showSuccessToast(messages.editorBasicInfoUpdated);
          }}
        />
      )}

      {pickerKind !== null && (
        <ExpertCapabilityPicker
          kind={pickerKind}
          title={pickerTitle(pickerKind)}
          state={pickerStateFor(pickerKind)}
          messages={messages}
          search={pickerSearch}
          selected={pickerDraft}
          single={pickerKind === 'memory'}
          onSearch={setPickerSearch}
          onToggle={(id) => {
            if (pickerKind === 'memory') {
              setPickerDraft((current) => current[0] === id ? [] : [id]);
              return;
            }
            setPickerDraft((current) => current.includes(id)
              ? current.filter((value) => value !== id)
              : [...current, id]);
          }}
          onClose={() => setPickerKind(null)}
          onApply={applyPicker}
          onRetry={() => void loadCatalog(pickerKind)}
        />
      )}
    </ExpertEditorShell>
  );
}

function ExpertBasicInfoDialog({
  agentId,
  config,
  divisions,
  locale,
  messages,
  uploadPort,
  roleOptionsPort,
  onClose,
  onApply,
}: {
  readonly agentId: string;
  readonly config: EnterpriseExpertEditorConfig;
  readonly divisions: readonly EnterpriseExpertDivision[];
  readonly locale: ExpertsLocale;
  readonly messages: ExpertsMessages;
  readonly uploadPort?: DriveUploadPort | undefined;
  readonly roleOptionsPort?: RoleOptionsPort | undefined;
  readonly onClose: () => void;
  readonly onApply: (patch: Pick<EnterpriseExpertEditorConfig, 'name' | 'description' | 'avatar' | 'divisionCode' | 'allowedRoleCodes'>) => void;
}) {
  const titleId = useId();
  const dialogRef = useRef<HTMLElement>(null);
  const nameRef = useRef<HTMLInputElement>(null);
  const avatarInputRef = useRef<HTMLInputElement>(null);
  useDialogFocus(true, onClose, dialogRef, nameRef);
  const [name, setName] = useState(config.name);
  const [description, setDescription] = useState(config.description);
  const [divisionCode, setDivisionCode] = useState(config.divisionCode);
  const [avatar, setAvatar] = useState(config.avatar);
  const [avatarFile, setAvatarFile] = useState<File | null>(null);
  const [avatarPreview, setAvatarPreview] = useState('');
  const [avatarName, setAvatarName] = useState('');
  const [roleMode, setRoleMode] = useState<RoleVisibilityMode>(() => roleVisibilityModeForCodes(config.allowedRoleCodes));
  const [roleCodes, setRoleCodes] = useState<readonly string[]>(config.allowedRoleCodes);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [existingAvatarSrc, setExistingAvatarSrc] = useState('');

  useEffect(() => {
    if (avatarPreview.length > 0) return;
    let cancelled = false;
    if (/^https?:\/\//u.test(avatar)) {
      setExistingAvatarSrc(avatar);
      return;
    }
    if (!avatar.startsWith('drive://') || uploadPort?.resolveDownloadUrl === undefined) {
      setExistingAvatarSrc('');
      return;
    }
    void uploadPort.resolveDownloadUrl(avatar).then((url) => {
      if (!cancelled) setExistingAvatarSrc(url);
    }).catch(() => {
      if (!cancelled) setExistingAvatarSrc('');
    });
    return () => {
      cancelled = true;
    };
  }, [avatar, avatarPreview, uploadPort]);

  useEffect(() => () => {
    if (avatarPreview.length > 0) URL.revokeObjectURL(avatarPreview);
  }, [avatarPreview]);

  const selectAvatar = (file: File | undefined): void => {
    if (file === undefined) return;
    const extension = file.name.slice(file.name.lastIndexOf('.')).toLowerCase();
    const typeAllowed = file.type === 'image/png'
      || file.type === 'image/jpeg'
      || file.type === 'image/svg+xml'
      || EXPERT_AVATAR_EXTENSIONS[extension] === true;
    if (!typeAllowed) {
      setError(messages.avatarInvalidType);
      return;
    }
    if (file.size > EXPERT_AVATAR_MAX_BYTES) {
      setError(messages.avatarTooLarge);
      return;
    }
    setError('');
    setAvatarFile(file);
    setAvatarName(file.name);
    setAvatarPreview(URL.createObjectURL(file));
  };

  const divisionOptions = useMemo(() => [...new Map(divisions.map((division) => {
    const bare = division.code.startsWith('expert-') ? division.code.slice('expert-'.length) : division.code;
    return [bare, { key: division.code, value: bare, name: locale === 'en-US' && division.nameEn.trim().length > 0 ? division.nameEn : division.name }] as const;
  })).values()], [divisions, locale]);

  const submit = async (event: FormEvent): Promise<void> => {
    event.preventDefault();
    if (busy) return;
    if (name.trim().length === 0) {
      setError(messages.nameRequired);
      nameRef.current?.focus();
      return;
    }
    if (divisionCode.trim().length === 0) {
      setError(messages.divisionRequired);
      return;
    }
    if (validateRoleVisibilitySelection(roleMode, roleCodes) === 'SELECTION_REQUIRED') {
      setError(messages.roleVisibilitySelectRequired);
      return;
    }
    if (validateRoleVisibilitySelection(roleMode, roleCodes) === 'TOO_MANY_CODES') {
      setError(messages.validationFailed);
      return;
    }
    let nextAvatar = avatar.trim();
    if (avatarFile !== null) {
      if (uploadPort === undefined) {
        setError(messages.avatarUnavailable);
        return;
      }
      setBusy(true);
      try {
        const uploaded = await uploadPort.uploadAttachment({
          file: avatarFile,
          fileName: avatarFile.name,
          contentType: avatarFile.type,
          appResourceType: 'agent-avatar',
          appResourceId: agentId,
          scene: 'agent-avatar',
          source: 'enterprise-admin',
        });
        if (uploaded.nodeId === null || uploaded.spaceId === undefined || uploaded.spaceId.length === 0) {
          throw new Error('Incomplete Drive upload resource');
        }
        nextAvatar = `drive://spaces/${uploaded.spaceId}/nodes/${uploaded.nodeId}`;
      } catch {
        setError(messages.avatarFailed);
        setBusy(false);
        return;
      }
      setBusy(false);
    }
    onApply({
      name: name.trim(),
      description: description.trim(),
      avatar: nextAvatar,
      divisionCode,
      allowedRoleCodes: [...roleVisibilityCodesForMode(roleMode, roleCodes)],
    });
  };

  const previewSrc = avatarPreview.length > 0
    ? avatarPreview
    : existingAvatarSrc;

  return (
    <div
      className="ea-overlay ea-drawer-overlay"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !busy) onClose();
      }}
    >
      <section ref={dialogRef} className="ea-drawer" role="dialog" aria-modal="true" aria-labelledby={titleId}>
        <header className="ea-drawer-header">
          <div><h2 id={titleId}>{messages.editorBasicInfoTitle}</h2></div>
          <button className="ea-icon-button" type="button" aria-label={messages.close} disabled={busy} onClick={onClose}>×</button>
        </header>
        <form className="ea-drawer-form" onSubmit={(event) => void submit(event)} aria-busy={busy}>
          <div className="ea-drawer-body">
            <p className="ea-drawer-hint">{messages.editorBasicInfoHint}</p>
            {error.length > 0 ? <div className="ea-message is-error" role="alert">{error}</div> : null}
            <div className="ea-expert-editor-basic-avatar">
              <button
                className="ea-expert-editor-avatar-button"
                type="button"
                disabled={busy}
                aria-label={avatar === '' && avatarPreview === '' ? messages.uploadAvatar : messages.replaceAvatar}
                onClick={() => avatarInputRef.current?.click()}
              >
                {previewSrc.length > 0
                  ? <img src={previewSrc} alt="" />
                  : <span>{Array.from(name.trim())[0]?.toUpperCase() ?? '?'}</span>}
              </button>
              <div>
                <button className="ea-button" type="button" disabled={busy} onClick={() => avatarInputRef.current?.click()}>
                  {avatar === '' && avatarPreview === '' ? messages.uploadAvatar : messages.replaceAvatar}
                </button>
                {avatar !== '' || avatarPreview !== '' ? (
                  <button
                    className="ea-text-button"
                    type="button"
                    disabled={busy}
                    onClick={() => {
                      setAvatar('');
                      setAvatarFile(null);
                      setAvatarPreview('');
                      setAvatarName('');
                    }}
                  >
                    {messages.removeAvatar}
                  </button>
                ) : null}
                {avatarName.length > 0 ? <small>{avatarName}</small> : null}
                {uploadPort === undefined ? <small>{messages.avatarUnavailable}</small> : null}
                <small>{messages.avatarFormatHint}</small>
                <input
                  ref={avatarInputRef}
                  className="ea-experts-visually-hidden"
                  type="file"
                  accept="image/png,image/jpeg,image/svg+xml,.png,.jpg,.jpeg,.svg"
                  tabIndex={-1}
                  onChange={(event) => {
                    selectAvatar(event.target.files?.[0]);
                    event.target.value = '';
                  }}
                />
              </div>
            </div>
            <label className="ea-form-field">
              <span>{messages.expertName} <em>*</em></span>
              <input
                ref={nameRef}
                value={name}
                maxLength={120}
                disabled={busy}
                placeholder={messages.expertNamePlaceholder}
                onChange={(event) => setName(event.target.value)}
              />
            </label>
            <label className="ea-form-field">
              <span>{messages.expertDivision} <em>*</em></span>
              <select value={divisionCode} disabled={busy} onChange={(event) => setDivisionCode(event.target.value)}>
                <option value="">{messages.selectExpertDivision}</option>
                {divisionCode.length > 0 && !divisionOptions.some((division) => division.value === divisionCode) ? (
                  <option value={divisionCode}>{divisionCode}</option>
                ) : null}
                {divisionOptions.map((division) => (
                  <option key={division.key} value={division.value}>{division.name}</option>
                ))}
              </select>
              <small>{divisionOptions.length === 0 ? messages.expertDivisionEmpty : messages.expertDivisionHint}</small>
            </label>
            <label className="ea-form-field">
              <span>{messages.descriptionLabel}</span>
              <textarea
                rows={3}
                maxLength={500}
                value={description}
                disabled={busy}
                placeholder={messages.expertDescriptionPlaceholder}
                onChange={(event) => setDescription(event.target.value)}
              />
            </label>
            <RoleVisibilityField
              mode={roleMode}
              codes={roleCodes}
              busy={busy}
              labels={expertsRoleVisibilityLabels(messages)}
              {...(roleOptionsPort === undefined ? {} : { roleOptionsPort })}
              onChange={(mode, codes) => {
                setRoleMode(mode);
                setRoleCodes(codes);
              }}
            />
          </div>
          <footer className="ea-drawer-footer">
            <button className="ea-button" type="button" disabled={busy} onClick={onClose}>{messages.cancel}</button>
            <button className="ea-button is-primary" type="submit" disabled={busy}>{busy ? messages.saving : messages.save}</button>
          </footer>
        </form>
      </section>
    </div>
  );
}

function ExpertCapabilityPicker({
  kind,
  title,
  state,
  messages,
  search,
  selected,
  single,
  onSearch,
  onToggle,
  onClose,
  onApply,
  onRetry,
}: {
  readonly kind: PickerKind;
  readonly title: string;
  readonly state: CatalogState;
  readonly messages: ExpertsMessages;
  readonly search: string;
  readonly selected: readonly string[];
  readonly single: boolean;
  readonly onSearch: (value: string) => void;
  readonly onToggle: (id: string) => void;
  readonly onClose: () => void;
  readonly onApply: () => void;
  readonly onRetry: () => void;
}) {
  const titleId = useId();
  const dialogRef = useRef<HTMLElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  useDialogFocus(true, onClose, dialogRef, searchRef);
  const query = search.trim().toLowerCase();
  const options = state.options ?? [];
  const visible = options.filter((option) => query.length === 0
    || option.label.toLowerCase().includes(query)
    || option.id.toLowerCase().includes(query)
    || (option.description ?? '').toLowerCase().includes(query));
  return (
    <div
      className="ea-overlay ea-expert-editor-overlay"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section ref={dialogRef} className="ea-confirm-dialog ea-expert-editor-picker-dialog" role="dialog" aria-modal="true" aria-labelledby={titleId}>
        <header className="ea-expert-editor-dialog-header">
          <div><h2 id={titleId}>{title}</h2></div>
          <button className="ea-icon-button" type="button" aria-label={messages.close} onClick={onClose}>×</button>
        </header>
        <div className="ea-expert-editor-dialog-body">
          <label className="ea-search-field ea-expert-editor-picker-search">
            <input
              ref={searchRef}
              value={search}
              placeholder={messages.editorPickerSearch}
              aria-label={messages.editorPickerSearch}
              onChange={(event) => onSearch(event.target.value)}
            />
          </label>
          {state.loading ? (
            <div className="ea-table-state" role="status">
              <span className="ea-loading-dot" />
              <strong>{messages.loading}</strong>
            </div>
          ) : state.failed || state.options === null ? (
            <div className="ea-table-state" role="alert">
              <strong>{messages.editorPickerLoadFailed}</strong>
              <button className="ea-button" type="button" onClick={onRetry}>{messages.retry}</button>
            </div>
          ) : visible.length === 0 ? (
            <div className="ea-table-state"><strong>{messages.editorPickerEmpty}</strong></div>
          ) : (
            <ul className="ea-expert-editor-picker-list">
              {visible.map((option) => (
                <li key={option.id}>
                  <label className="ea-expert-editor-picker-option">
                    <input
                      type={single ? 'radio' : 'checkbox'}
                      name={`expert-picker-${kind}`}
                      checked={selected.includes(option.id)}
                      onChange={() => onToggle(option.id)}
                    />
                    <span>
                      <strong>{option.label}</strong>
                      {option.description !== undefined && option.description.length > 0 ? <small>{option.description}</small> : null}
                    </span>
                  </label>
                </li>
              ))}
            </ul>
          )}
        </div>
        <footer className="ea-drawer-footer">
          <button className="ea-button" type="button" onClick={onClose}>{messages.cancel}</button>
          <button className="ea-button is-primary" type="button" disabled={state.loading || state.failed} onClick={onApply}>
            {messages.editorPickerApply}
          </button>
        </footer>
      </section>
    </div>
  );
}
