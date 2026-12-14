import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  roleVisibilityModeForCodes,
  validateRoleVisibilitySelection,
  type DriveUploadPort,
  type RoleOptionsPort,
  type RoleVisibilityMode,
} from '@sdkwork/enterprise-admin-pc-core';
import {
  ENTERPRISE_DEFAULT_LOCAL_AGENT_ENGINE_ID,
  ENTERPRISE_LOCAL_AGENT_ENGINES,
  EnterpriseAdminAgentsServiceError,
  formatEnterpriseAgentArchiveSize,
  type EnterpriseAdminAgentAuditEvent,
  type EnterpriseAdminAgentsService,
  type EnterpriseAgent,
  type EnterpriseAgentAdvancedConfig,
  type EnterpriseAgentCategory,
  type EnterpriseAgentConfig,
  type EnterpriseAgentVisibility,
} from '../services/enterpriseAdminAgentsService.ts';
import type { EnterpriseAgentCatalogOption, EnterpriseAgentEditorCatalogs } from '../services/enterpriseAdminAgentCatalogs.ts';
import { agentIssueMessage, formatDate, formatMessage, messagesFor, RoleVisibilityField, statusLabel, type AgentsLocale, type AgentsMessageIssue } from './AgentsPage.tsx';
import { AgentPackageUpload } from './AgentPackageUpload.tsx';
import type { AgentsMessages } from '../i18n/manifest.ts';
import '../styles.css';

export interface AgentEditorPageProps {
  readonly locale: AgentsLocale;
  readonly service: EnterpriseAdminAgentsService;
  readonly agentId: string;
  readonly uploadPort?: DriveUploadPort;
  /** IAM role directory for the visibility picker; absent means stored codes only. */
  readonly roleOptionsPort?: RoleOptionsPort;
  readonly catalogs?: EnterpriseAgentEditorCatalogs;
  readonly onBack: () => void;
}

type BusyAction = 'save' | 'publish' | 'avatar' | 'package' | null;
type EditorNotice = 'saveSuccess' | 'publishSuccess' | 'avatarSaved' | 'packageUploaded';
type PreviewMessage = { readonly id: string; readonly role: 'user' | 'assistant'; readonly content: string; readonly time: string };
type PickerKind = 'knowledge' | 'tools' | 'skills' | 'mcp' | 'memory' | null;
const AUDIT_EVENT_PAGE_SIZE = 20;

export function AgentEditorPage({ locale, service, agentId, uploadPort, roleOptionsPort, catalogs, onBack }: AgentEditorPageProps) {
  const messages = messagesFor(locale);
  const [agent, setAgent] = useState<EnterpriseAgent | null>(null);
  const [config, setConfig] = useState<EnterpriseAgentConfig | null>(null);
  const [roleVisibilityMode, setRoleVisibilityMode] = useState<RoleVisibilityMode>('all');
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<AgentsMessageIssue | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [revision, setRevision] = useState(0);
  const [busy, setBusy] = useState<BusyAction>(null);
  const [error, setError] = useState<AgentsMessageIssue | null>(null);
  const [notice, setNotice] = useState<EditorNotice | null>(null);
  const [avatarPreview, setAvatarPreview] = useState('');
  const [avatarName, setAvatarName] = useState('');
  const [previewMessages, setPreviewMessages] = useState<readonly PreviewMessage[]>([]);
  const [previewInput, setPreviewInput] = useState('');
  const [previewSending, setPreviewSending] = useState(false);
  const [previewError, setPreviewError] = useState<AgentsMessageIssue | null>(null);
  const [sessionId, setSessionId] = useState('');
  const [categories, setCategories] = useState<readonly EnterpriseAgentCategory[]>([]);
  const [categoryParentId, setCategoryParentId] = useState('');
  const [categoryChildCode, setCategoryChildCode] = useState('');
  const categorySyncedForRef = useRef('');
  const [modelOptions, setModelOptions] = useState<readonly EnterpriseAgentCatalogOption[] | null>(null);
  const [modelLoading, setModelLoading] = useState(false);
  const [modelError, setModelError] = useState(false);
  const [knowledgeOptions, setKnowledgeOptions] = useState<readonly EnterpriseAgentCatalogOption[] | null>(null);
  const [skillOptions, setSkillOptions] = useState<readonly EnterpriseAgentCatalogOption[] | null>(null);
  const [mcpOptions, setMcpOptions] = useState<readonly EnterpriseAgentCatalogOption[] | null>(null);
  const [memoryOptions, setMemoryOptions] = useState<readonly EnterpriseAgentCatalogOption[] | null>(null);
  const [toolOptions, setToolOptions] = useState<readonly EnterpriseAgentCatalogOption[] | null>(null);
  const [pickerKind, setPickerKind] = useState<PickerKind>(null);
  const [pickerDraft, setPickerDraft] = useState<readonly string[]>([]);
  const [pickerSearch, setPickerSearch] = useState('');
  const [pickerLoading, setPickerLoading] = useState(false);
  const [pickerError, setPickerError] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [coverPreview, setCoverPreview] = useState('');
  const [screenshotPreviews, setScreenshotPreviews] = useState<Readonly<Record<string, string>>>({});
  const [catalogImageName, setCatalogImageName] = useState('');
  const promptRef = useRef<HTMLTextAreaElement>(null);
  const coverInputRef = useRef<HTMLInputElement>(null);
  const screenshotsInputRef = useRef<HTMLInputElement>(null);
  const avatarInputRef = useRef<HTMLInputElement>(null);
  const previewEndRef = useRef<HTMLDivElement>(null);
  const previewAbortRef = useRef<AbortController | null>(null);
  const uploadAbortRef = useRef<AbortController | null>(null);
  const previewRequestRef = useRef(0);
  const dirty = useMemo(() => agent !== null && config !== null && JSON.stringify(config) !== JSON.stringify(agent.config), [agent, config]);
  const disabled = busy !== null;
  const loadErrorMessage = agentIssueMessage(loadError, messages);
  const errorMessage = agentIssueMessage(error, messages);
  const noticeMessage = notice === null ? '' : messages[notice];
  const previewErrorMessage = agentIssueMessage(previewError, messages);

  useEffect(() => {
    const controller = new AbortController();
    let current = true;
    previewAbortRef.current?.abort();
    uploadAbortRef.current?.abort();
    previewRequestRef.current += 1;
    setPreviewSending(false);
    setBusy(null);
    setAvatarPreview('');
    setAvatarName('');
    setError(null);
    setNotice(null);
    setLoading(true);
    setLoadError(null);
    setNotFound(false);
    setAgent(null);
    setConfig(null);
    setPreviewMessages([]);
    setSessionId('');
    void service.retrieve(agentId, controller.signal).then((next) => {
      if (!current || controller.signal.aborted) return;
      setAgent(next);
      setConfig(next.config);
      setRoleVisibilityMode(roleVisibilityModeForCodes(next.config.allowedRoleCodes));
      setPreviewMessages(next.config.welcomeMessage.trim().length > 0
        ? [{ id: crypto.randomUUID(), role: 'assistant', content: next.config.welcomeMessage, time: previewTime(locale) }]
        : []);
    }).catch((reason: unknown) => {
      if (!current || controller.signal.aborted) return;
      if (reason instanceof EnterpriseAdminAgentsServiceError && reason.code === 'NOT_FOUND') setNotFound(true);
      else setLoadError({ reason });
    }).finally(() => {
      if (current && !controller.signal.aborted) setLoading(false);
    });
    return () => {
      current = false;
      controller.abort();
    };
  }, [agentId, revision, service]);

  useEffect(() => {
    const controller = new AbortController();
    let current = true;
    void service.listCategories(controller.signal).then((next) => {
      if (current) setCategories(next);
    }).catch(() => undefined);
    return () => {
      current = false;
      controller.abort();
    };
  }, [service]);

  const loadModels = useCallback(async (): Promise<void> => {
    if (catalogs?.listModels === undefined) return;
    setModelLoading(true);
    setModelError(false);
    try {
      setModelOptions(await catalogs.listModels());
    } catch {
      setModelError(true);
      setModelOptions(null);
    } finally {
      setModelLoading(false);
    }
  }, [catalogs]);

  useEffect(() => {
    void loadModels();
  }, [loadModels]);

  useEffect(() => {
    const controller = new AbortController();
    let current = true;
    void service.listMediaTools(controller.signal).then((tools) => {
      if (current) setToolOptions(tools.map((tool) => ({ id: tool.toolId, label: tool.displayName, description: tool.description })));
    }).catch(() => undefined);
    return () => {
      current = false;
      controller.abort();
    };
  }, [service]);

  const activeCategories = useMemo(
    () => categories.filter((category) => category.active),
    [categories],
  );

  useEffect(() => {
    if (agent === null || config === null || activeCategories.length === 0) return;
    const syncKey = `${agent.agentId}:${config.categoryCode}`;
    if (categorySyncedForRef.current === syncKey) return;
    categorySyncedForRef.current = syncKey;
    const current = activeCategories.find((category) => category.code === config.categoryCode);
    if (current === undefined) return;
    if (current.parentId === null) {
      setCategoryParentId(current.id);
      setCategoryChildCode('');
    } else {
      setCategoryParentId(current.parentId);
      setCategoryChildCode(current.code);
    }
  }, [activeCategories, agent, config]);

  const resolveImagePreview = useCallback(async (uri: string): Promise<string> => {
    if (/^https?:\/\//u.test(uri)) return uri;
    if (!uri.startsWith('drive://') || uploadPort?.resolveDownloadUrl === undefined) return '';
    try {
      return await uploadPort.resolveDownloadUrl(uri);
    } catch {
      return '';
    }
  }, [uploadPort]);

  useEffect(() => {
    if (config === null) return;
    let cancelled = false;
    void resolveImagePreview(config.coverImage).then((url) => {
      if (!cancelled) setCoverPreview(url);
    });
    return () => {
      cancelled = true;
    };
  }, [config, resolveImagePreview]);

  useEffect(() => {
    if (config === null) return;
    let cancelled = false;
    void Promise.all(config.screenshots.map(async (uri) => [uri, await resolveImagePreview(uri)] as const))
      .then((entries) => {
        if (!cancelled) setScreenshotPreviews(Object.fromEntries(entries));
      });
    return () => {
      cancelled = true;
    };
  }, [config, resolveImagePreview]);

  useEffect(() => {
    previewEndRef.current?.scrollIntoView({ block: 'nearest' });
  }, [previewMessages, previewSending]);

  useEffect(() => {
    if (!dirty) return;
    const beforeUnload = (event: BeforeUnloadEvent): void => {
      event.preventDefault();
      event.returnValue = messages.leaveConfirm;
    };
    window.addEventListener('beforeunload', beforeUnload);
    return () => window.removeEventListener('beforeunload', beforeUnload);
  }, [dirty, messages.leaveConfirm]);

  useEffect(() => () => {
    if (avatarPreview) URL.revokeObjectURL(avatarPreview);
  }, [avatarPreview]);

  useEffect(() => () => {
    previewAbortRef.current?.abort();
    uploadAbortRef.current?.abort();
  }, []);

  const updateConfig = <K extends keyof EnterpriseAgentConfig>(key: K, value: EnterpriseAgentConfig[K]): void => {
    setConfig((current) => current === null ? null : { ...current, [key]: value });
  };
  const updateAdvanced = <K extends keyof EnterpriseAgentAdvancedConfig>(key: K, value: EnterpriseAgentAdvancedConfig[K]): void => {
    setConfig((current) => current === null ? null : { ...current, advanced: { ...current.advanced, [key]: value } });
  };
  const applyAgent = useCallback((next: EnterpriseAgent): void => {
    setAgent(next);
    setConfig(next.config);
    setRoleVisibilityMode(roleVisibilityModeForCodes(next.config.allowedRoleCodes));
    setNotice(null);
    setError(null);
  }, []);

  const save = async (): Promise<EnterpriseAgent | null> => {
    if (agent === null || config === null || busy !== null) return null;
    if (validateRoleVisibilitySelection(roleVisibilityMode, config.allowedRoleCodes) === 'SELECTION_REQUIRED') {
      setError({ key: 'roleVisibilitySelectRequired' });
      return null;
    }
    if (validateRoleVisibilitySelection(roleVisibilityMode, config.allowedRoleCodes) === 'TOO_MANY_CODES') {
      setError({ key: 'validationFailed' });
      return null;
    }
    if (!validateConfig(config)) {
      setError({ key: configValidationErrorKey(config) });
      return null;
    }
    setBusy('save');
    setError(null);
    setNotice(null);
    try {
      const saved = await service.update(agentId, { config, expectedVersion: agent.version });
      applyAgent(saved);
      setNotice('saveSuccess');
      return saved;
    } catch (reason) {
      setError({ reason });
      return null;
    } finally {
      setBusy(null);
    }
  };

  const publish = async (): Promise<void> => {
    if (agent === null || config === null || disabled) return;
    if (validateRoleVisibilitySelection(roleVisibilityMode, config.allowedRoleCodes) === 'SELECTION_REQUIRED') {
      setError({ key: 'roleVisibilitySelectRequired' });
      return;
    }
    if (validateRoleVisibilitySelection(roleVisibilityMode, config.allowedRoleCodes) === 'TOO_MANY_CODES') {
      setError({ key: 'validationFailed' });
      return;
    }
    setBusy('publish');
    setError(null);
    setNotice(null);
    try {
      if (!validateConfig(config)) {
        setError({ key: configValidationErrorKey(config) });
        return;
      }
      const saved = await service.update(agentId, { config, expectedVersion: agent.version });
      setAgent(saved);
      setConfig(saved.config);
      const published = await service.setStatus(agentId, 'active', saved.version);
      applyAgent(published);
      setNotice('publishSuccess');
    } catch (reason) {
      setError({ reason });
    } finally {
      setBusy(null);
    }
  };

  const uploadAvatar = async (file: File): Promise<void> => {
    if (uploadPort === undefined || agent === null || config === null || disabled) return;
    if (!file.type.startsWith('image/')) {
      setError({ key: 'avatarInvalid' });
      return;
    }
    const controller = new AbortController();
    uploadAbortRef.current = controller;
    setBusy('avatar');
    setError(null);
    setNotice(null);
    setAvatarName(file.name);
    setAvatarPreview(URL.createObjectURL(file));
    try {
      const uploaded = await uploadPort.uploadAttachment({
        file,
        fileName: file.name,
        contentType: file.type,
        appResourceType: 'agent-avatar',
        appResourceId: agentId,
        scene: 'agent-avatar',
        source: 'enterprise-admin',
      }, { signal: controller.signal });
      if (uploaded.nodeId === null || uploaded.spaceId === undefined || uploaded.spaceId.length === 0) throw new Error('Incomplete Drive upload resource');
      if (controller.signal.aborted) return;
      const avatar = `drive://spaces/${uploaded.spaceId}/nodes/${uploaded.nodeId}`;
      setConfig((current) => current === null ? null : { ...current, avatar });
      const saved = await service.update(agentId, { config: { ...config, avatar }, expectedVersion: agent.version });
      applyAgent(saved);
      setNotice('avatarSaved');
    } catch (reason) {
      if (!controller.signal.aborted) setError({ reason });
    } finally {
      if (uploadAbortRef.current === controller) uploadAbortRef.current = null;
      if (!controller.signal.aborted) setBusy(null);
    }
  };

  const seedPreview = useCallback((welcomeMessage: string): readonly PreviewMessage[] => (
    welcomeMessage.trim().length > 0
      ? [{ id: crypto.randomUUID(), role: 'assistant', content: welcomeMessage, time: previewTime(locale) }]
      : []
  ), [locale]);

  const clearPreview = useCallback((): void => {
    previewRequestRef.current += 1;
    previewAbortRef.current?.abort();
    previewAbortRef.current = null;
    setPreviewMessages(config === null ? [] : seedPreview(config.welcomeMessage));
    setPreviewInput('');
    setPreviewError(null);
    setPreviewSending(false);
    setCopiedId(null);
    setSessionId('');
  }, [config, seedPreview]);

  const sendPreviewContent = async (rawContent: string): Promise<void> => {
    const content = rawContent.trim();
    if (content.length === 0 || previewSending || agent === null || config === null) return;
    if (dirty) {
      if (!validateConfig(config)) {
        setError({ key: configValidationErrorKey(config) });
        return;
      }
      setBusy('save');
      try {
        const saved = await service.update(agentId, { config, expectedVersion: agent.version });
        applyAgent(saved);
        setAgent(saved);
      } catch (reason) {
        setError({ reason });
        setBusy(null);
        return;
      }
      setBusy(null);
    }
    const controller = new AbortController();
    const request = ++previewRequestRef.current;
    previewAbortRef.current = controller;
    setPreviewSending(true);
    setPreviewError(null);
    setPreviewInput('');
    setPreviewMessages((current) => [...current, { id: crypto.randomUUID(), role: 'user', content, time: previewTime(locale) }]);
    try {
      const nextSessionId = sessionId.length > 0 ? sessionId : undefined;
      const result = await service.preview(agentId, content, nextSessionId, controller.signal);
      if (request !== previewRequestRef.current || controller.signal.aborted) return;
      setSessionId(result.sessionId);
      if (result.text.length > 0) setPreviewMessages((current) => [...current, { id: crypto.randomUUID(), role: 'assistant', content: result.text, time: previewTime(locale) }]);
      else setPreviewError({ key: 'previewEmptyResponse' });
    } catch (reason) {
      if (request === previewRequestRef.current && !controller.signal.aborted) setPreviewError({ reason });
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

  const pickerOptionsFor = (kind: Exclude<PickerKind, null>): readonly EnterpriseAgentCatalogOption[] | null => {
    switch (kind) {
      case 'knowledge': return knowledgeOptions;
      case 'tools': return toolOptions;
      case 'skills': return skillOptions;
      case 'mcp': return mcpOptions;
      case 'memory': return memoryOptions;
    }
  };

  const openPicker = async (kind: Exclude<PickerKind, null>): Promise<void> => {
    if (config === null) return;
    setPickerKind(kind);
    setPickerSearch('');
    setPickerError(false);
    setPickerDraft(kind === 'memory'
      ? (config.memorySpaceId ? [config.memorySpaceId] : [])
      : kind === 'knowledge' ? [...config.knowledgeBaseIds]
        : kind === 'tools' ? [...config.toolIds]
          : kind === 'skills' ? [...config.skillIds]
            : [...config.mcpServerKeys]);
    const loader = kind === 'knowledge' ? catalogs?.listKnowledgeBases
      : kind === 'skills' ? catalogs?.listSkills
        : kind === 'mcp' ? catalogs?.listMcpServers
          : kind === 'memory' ? catalogs?.listMemorySpaces
            : undefined;
    const existing = pickerOptionsFor(kind);
    if (loader === undefined || (existing !== null && existing.length > 0)) return;
    setPickerLoading(true);
    try {
      const options = await loader();
      if (kind === 'knowledge') setKnowledgeOptions(options);
      else if (kind === 'skills') setSkillOptions(options);
      else if (kind === 'mcp') setMcpOptions(options);
      else if (kind === 'memory') setMemoryOptions(options);
    } catch {
      setPickerError(true);
    } finally {
      setPickerLoading(false);
    }
  };

  const applyPicker = (): void => {
    if (pickerKind === null || config === null) return;
    if (pickerKind === 'memory') {
      updateConfig('memorySpaceId', pickerDraft[0] ?? '');
      if ((pickerDraft[0] ?? '').length > 0) updateConfig('memoryEnabled', true);
    } else if (pickerKind === 'knowledge') {
      updateConfig('knowledgeBaseIds', pickerDraft);
    } else if (pickerKind === 'tools') {
      updateConfig('toolIds', pickerDraft);
    } else if (pickerKind === 'skills') {
      updateConfig('skillIds', pickerDraft);
    } else {
      updateConfig('mcpServerKeys', pickerDraft);
    }
    setPickerKind(null);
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

  const uploadCatalogImage = async (file: File, kind: 'cover' | 'screenshot'): Promise<void> => {
    if (uploadPort === undefined || config === null || busy !== null) return;
    if (!file.type.startsWith('image/')) {
      setError({ key: 'avatarInvalid' });
      return;
    }
    if (kind === 'screenshot' && config.screenshots.length >= 8) {
      setError({ key: 'screenshotsLimit' });
      return;
    }
    const resourceType = kind === 'cover' ? 'agent-cover' : 'agent-screenshot';
    setBusy('avatar');
    setError(null);
    setCatalogImageName(file.name);
    try {
      const uploaded = await uploadPort.uploadAttachment({
        file,
        fileName: file.name,
        contentType: file.type,
        appResourceType: resourceType,
        appResourceId: agentId,
        scene: resourceType,
        source: 'enterprise-admin',
      });
      if (uploaded.nodeId === null || uploaded.spaceId === undefined || uploaded.spaceId.length === 0) throw new Error('Incomplete Drive upload resource');
      const uri = `drive://spaces/${uploaded.spaceId}/nodes/${uploaded.nodeId}`;
      if (kind === 'cover') {
        updateConfig('coverImage', uri);
        setCoverPreview(URL.createObjectURL(file));
      } else {
        updateConfig('screenshots', [...config.screenshots, uri]);
        setScreenshotPreviews((current) => ({ ...current, [uri]: URL.createObjectURL(file) }));
      }
    } catch (reason) {
      setError({ reason });
    } finally {
      setBusy(null);
    }
  };

  const leave = (): void => {
    if (dirty && !window.confirm(messages.leaveConfirm)) return;
    onBack();
  };

  if (loading) return <div className="ea-page-stack"><div className="ea-table-state" role="status"><span className="ea-loading-dot" /><strong>{messages.loading}</strong></div></div>;
  if (notFound) return <div className="ea-page-stack"><div className="ea-table-state" role="alert"><strong>{messages.notFoundTitle}</strong><p>{messages.notFoundHint}</p><button className="ea-button" type="button" onClick={onBack}>{messages.back}</button></div></div>;
  if (loadErrorMessage || agent === null || config === null) return <div className="ea-page-stack"><div className="ea-message is-error" role="alert"><strong>{messages.loadFailed}</strong><p>{loadErrorMessage}</p><button className="ea-button" type="button" onClick={() => setRevision((value) => value + 1)}>{messages.retry}</button><button className="ea-button" type="button" onClick={onBack}>{messages.back}</button></div></div>;

  if (agent.kind === 'local-execution') {
    return (
      <LocalAgentEditorPage
        locale={locale}
        service={service}
        agent={agent}
        {...(uploadPort === undefined ? {} : { uploadPort })}
        onBack={onBack}
        onAgentChange={(next) => {
          setAgent(next);
          setConfig(next.config);
        }}
      />
    );
  }

  return (
    <div className="ea-page-stack ea-agents-editor">
      <header className="ea-agents-editor-header">
        <div className="ea-agents-editor-heading"><button className="ea-icon-button" type="button" aria-label={messages.back} onClick={leave}>←</button><div><h2 className="ea-agents-visually-hidden">{messages.editorTitle}</h2><p>{agent.name} · {statusLabel(agent.status, messages)} · {messages.version} {agent.version}</p></div></div>
        <div className="ea-page-actions"><span className={`ea-agents-dirty${dirty ? ' is-visible' : ''}`}>{dirty ? messages.unsaved : ''}</span><button className="ea-button" type="button" disabled={disabled} onClick={() => void save()}>{busy === 'save' ? messages.loading : messages.saveDraft}</button><button className="ea-button is-primary" type="button" disabled={disabled} onClick={() => void publish()}>{busy === 'publish' ? messages.loading : messages.publish}</button></div>
      </header>
      {errorMessage ? <div className="ea-message is-error" role="alert"><strong>{messages.operationFailed}</strong><p>{errorMessage}</p><button className="ea-text-button" type="button" onClick={() => setError(null)}>{messages.close}</button></div> : null}
      {noticeMessage ? <div className="ea-message is-success" role="status">{noticeMessage}<button className="ea-text-button" type="button" onClick={() => setNotice(null)}>{messages.close}</button></div> : null}
      <div className="ea-agents-editor-grid">
        <aside className="ea-panel ea-agents-prompt-panel">
          <header><h3>{messages.promptSection}</h3><p>{messages.promptHint}</p></header>
          <div className="ea-agents-prompt-tools">
            <button className="ea-agents-prompt-tool" type="button" disabled={disabled} onClick={() => insertIntoPrompt('{{variable}}')}>{messages.variables}</button>
            <button className="ea-agents-prompt-tool" type="button" disabled={disabled} onClick={() => insertIntoPrompt(messages.promptSnippet)}>{messages.snippets}</button>
            <button className="ea-agents-prompt-tool" type="button" disabled={disabled} onClick={() => insertIntoPrompt(messages.promptTemplate)}>{messages.templates}</button>
          </div>
          <fieldset disabled={disabled}>
            <label className="ea-form-field ea-agents-prompt-field"><span className="ea-agents-visually-hidden">{messages.promptSection}</span><textarea ref={promptRef} value={config.systemPrompt} rows={28} placeholder={messages.promptPlaceholder} onChange={(event) => updateConfig('systemPrompt', event.target.value)} /></label>
          </fieldset>
          <div className="ea-agents-prompt-footer"><span>Shift + Enter</span><span>{formatMessage(messages.promptCharCount, { count: config.systemPrompt.length })}</span></div>
          <section className="ea-agents-prompt-section"><h4>{messages.basicSection}</h4><label className="ea-form-field"><span>{messages.name} <em>*</em></span><input value={config.name} maxLength={120} required onChange={(event) => updateConfig('name', event.target.value)} /></label><label className="ea-form-field"><span>{messages.agentDescription}</span><textarea rows={4} value={config.description} maxLength={2000} placeholder={messages.descriptionPlaceholder} onChange={(event) => updateConfig('description', event.target.value)} /></label><div className="ea-agents-form-grid"><label className="ea-form-field"><span>{messages.parentCategory}</span><select value={categoryParentId} onChange={(event) => { const parent = activeCategories.find((category) => category.id === event.target.value); setCategoryParentId(event.target.value); setCategoryChildCode(''); updateConfig('categoryCode', parent !== undefined && activeCategories.every((category) => category.parentId !== parent.id) ? parent.code : ''); }}>{categoryParentId === '' && config.categoryCode === '' ? <option value="">{messages.selectParent}</option> : null}{activeCategories.filter((category) => category.parentId === null).map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}{activeCategories.length === 0 || categoryParentId !== '' ? null : <option value="">{messages.uncategorized}</option>}</select></label><label className="ea-form-field"><span>{messages.childCategory}</span><select value={categoryChildCode} disabled={categoryParentId.length === 0} onChange={(event) => { setCategoryChildCode(event.target.value); updateConfig('categoryCode', event.target.value); }}><option value="">{messages.selectChild}</option>{activeCategories.filter((category) => category.parentId === categoryParentId).map((category) => <option key={category.id} value={category.code}>{category.name}</option>)}</select></label></div><TagInput label={messages.tags} placeholder={messages.tagPlaceholder} addLabel={messages.add} removeLabel={messages.removeTag} duplicateMessage={messages.duplicateTag} values={config.tags} onChange={(values) => updateConfig('tags', values)} /><RoleVisibilityField mode={roleVisibilityMode} codes={config.allowedRoleCodes} busy={disabled} messages={messages} {...(roleOptionsPort === undefined ? {} : { roleOptionsPort })} onChange={(mode, values) => { setRoleVisibilityMode(mode); updateConfig('allowedRoleCodes', values); }} /></section>
        </aside>

        <main className="ea-agents-config-column">
          <fieldset className="ea-agents-config-fieldset" disabled={disabled}>
            <section className="ea-panel ea-agents-config-section">
              <header><h3>{messages.avatar}</h3><p>{config.avatar || messages.avatarCreateHint}</p></header>
              <div className="ea-agents-avatar-editor"><Avatar preview={avatarPreview} name={config.name} label={messages.avatar} /><div><button className="ea-button" type="button" disabled={uploadPort === undefined} onClick={() => avatarInputRef.current?.click()}>{busy === 'avatar' ? messages.avatarUploading : messages.uploadAvatar}</button><input ref={avatarInputRef} className="ea-agents-visually-hidden" type="file" accept="image/*" tabIndex={-1} onChange={(event) => { const file = event.target.files?.[0]; if (file) void uploadAvatar(file); event.target.value = ''; }} />{avatarPreview ? <button className="ea-text-button" type="button" onClick={() => { setAvatarPreview(''); setAvatarName(''); }}>{messages.removePreview}</button> : null}{config.avatar.length > 0 ? <button className="ea-text-button" type="button" onClick={() => { setAvatarPreview(''); setAvatarName(''); updateConfig('avatar', ''); }}>{messages.removeAvatar}</button> : null}{uploadPort === undefined ? <small>{messages.avatarUnavailable}</small> : null}<small>{avatarName}</small></div></div>
            </section>
            <section className="ea-panel ea-agents-config-section">
              <header><h3>{messages.coverSection}</h3><p>{messages.coverHint}</p></header>
              <div className="ea-agents-avatar-editor">
                <span className="ea-agents-catalog-cover">{coverPreview ? <img src={coverPreview} alt="" /> : <span>{(config.name.trim().slice(0, 1).toUpperCase() || '?')}</span>}</span>
                <div>
                  <button className="ea-button" type="button" disabled={uploadPort === undefined || disabled} onClick={() => coverInputRef.current?.click()}>{messages.coverImage}</button>
                  <input ref={coverInputRef} className="ea-agents-visually-hidden" type="file" accept="image/*" tabIndex={-1} onChange={(event) => { const file = event.target.files?.[0]; if (file) void uploadCatalogImage(file, 'cover'); event.target.value = ''; }} />
                  {config.coverImage.length > 0 ? <button className="ea-text-button" type="button" onClick={() => updateConfig('coverImage', '')}>{messages.removeAvatar}</button> : null}
                  {uploadPort === undefined ? <small>{messages.avatarUnavailable}</small> : null}
                  {catalogImageName ? <small>{catalogImageName}</small> : null}
                </div>
              </div>
              <div className="ea-agents-screenshots">
                <span className="ea-agents-screenshots-title">{messages.screenshots}</span>
                <p className="ea-agents-screenshots-hint">{messages.screenshotsHint}</p>
                <div className="ea-agents-screenshots-grid">
                  {config.screenshots.map((uri) => (
                    <span className="ea-agents-screenshot" key={uri}>
                      {screenshotPreviews[uri] ? <img src={screenshotPreviews[uri]} alt="" /> : <span>{uri}</span>}
                      <button type="button" aria-label={messages.removeTag.replaceAll('{value}', uri)} onClick={() => updateConfig('screenshots', config.screenshots.filter((entry) => entry !== uri))}>×</button>
                    </span>
                  ))}
                  {config.screenshots.length < 8 ? <button className="ea-agents-screenshot-add" type="button" disabled={uploadPort === undefined || disabled} onClick={() => screenshotsInputRef.current?.click()}>+</button> : null}
                  <input ref={screenshotsInputRef} className="ea-agents-visually-hidden" type="file" accept="image/*" tabIndex={-1} onChange={(event) => { const file = event.target.files?.[0]; if (file) void uploadCatalogImage(file, 'screenshot'); event.target.value = ''; }} />
                </div>
              </div>
            </section>
            <section className="ea-panel ea-agents-config-section">
              <header><h3>{messages.modelSection}</h3></header>
              {catalogs?.listModels === undefined ? (
                <label className="ea-form-field"><span>{messages.model}</span><input value={config.model} placeholder={messages.modelPlaceholder} onChange={(event) => updateConfig('model', event.target.value)} /></label>
              ) : (
                <label className="ea-form-field"><span>{messages.model}</span><select value={config.model} disabled={modelLoading} onChange={(event) => updateConfig('model', event.target.value)}>{config.model.length > 0 && !(modelOptions ?? []).some((option) => option.id === config.model) ? <option value={config.model}>{config.model}</option> : null}{(modelOptions ?? []).map((option) => <option key={option.id} value={option.id}>{option.label}</option>)}</select>{modelLoading ? <small>{messages.modelCatalogLoading}</small> : null}{modelError ? <small className="ea-agents-field-error" role="alert">{messages.modelCatalogFailed} <button className="ea-text-button" type="button" onClick={() => void loadModels()}>{messages.retry}</button></small> : null}{!modelLoading && !modelError && modelOptions !== null && modelOptions.length === 0 ? <small>{messages.modelCatalogEmpty}</small> : null}</label>
              )}
              <label className="ea-form-field"><span>{messages.temperature} <output>{new Intl.NumberFormat(locale, { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(config.temperature)}</output></span><input type="range" min="0" max="2" step="0.1" value={config.temperature} onChange={(event) => updateConfig('temperature', Number(event.target.value))} /><small>{messages.temperatureHint}</small></label>
              <label className="ea-form-field"><span>{messages.visibility}</span><select value={config.visibility} onChange={(event) => { const value = visibilityValue(event.target.value); if (value !== null) updateConfig('visibility', value); }}>{visibilityOptions(messages).map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}</select></label>
            </section>
            <section className="ea-panel ea-agents-config-section">
              <header><h3>{messages.memorySection}</h3></header>
              <Toggle label={messages.memoryEnabled} hint={messages.memoryHint} checked={config.memoryEnabled} onChange={(value) => updateConfig('memoryEnabled', value)} />
              {config.memoryEnabled ? (
                <div className="ea-agents-capability-row">
                  <div className="ea-agents-capability-main">
                    <span className="ea-agents-capability-label">{messages.memoryAttachedLabel}</span>
                    <strong>{memoryOptions?.find((option) => option.id === config.memorySpaceId)?.label ?? (config.memorySpaceId.length > 0 ? config.memorySpaceId : messages.memoryNone)}</strong>
                    <small>{messages.memoryPickHint}</small>
                  </div>
                  {catalogs?.listMemorySpaces === undefined ? null : <button className="ea-button" type="button" disabled={disabled} onClick={() => void openPicker('memory')}>{messages.memoryAttach}</button>}
                </div>
              ) : null}
              {catalogs?.listKnowledgeBases === undefined ? (
                <TagInput label={messages.knowledgeBases} placeholder={messages.tagPlaceholder} addLabel={messages.add} removeLabel={messages.removeTag} duplicateMessage={messages.duplicateTag} values={config.knowledgeBaseIds} onChange={(values) => updateConfig('knowledgeBaseIds', values)} />
              ) : (
                <CapabilityPickerRow label={messages.knowledgeBases} values={config.knowledgeBaseIds} options={knowledgeOptions} manageLabel={messages.manage} removeLabel={messages.removeTag} disabled={disabled} onManage={() => void openPicker('knowledge')} onRemove={(id) => updateConfig('knowledgeBaseIds', config.knowledgeBaseIds.filter((value) => value !== id))} />
              )}
              {config.knowledgeBaseIds.length > 0 || catalogs?.listKnowledgeBases !== undefined ? (
                <div className="ea-agents-retrieval-grid">
                  <label className="ea-form-field"><span>{messages.knowledgeTopK}</span><input type="number" min="1" max="32" step="1" value={config.knowledgeTopK ?? ''} placeholder="6" onChange={(event) => { const value = event.target.value.trim(); updateConfig('knowledgeTopK', value.length === 0 ? null : Number(value)); }} /></label>
                  <label className="ea-form-field"><span>{messages.knowledgeMinScore}</span><input type="number" min="0" max="1" step="0.05" value={config.knowledgeMinScore ?? ''} placeholder="0" onChange={(event) => { const value = event.target.value.trim(); updateConfig('knowledgeMinScore', value.length === 0 ? null : Number(value)); }} /></label>
                  <small className="ea-agents-field-hint ea-agents-retrieval-hint">{messages.knowledgeRetrievalHint}</small>
                </div>
              ) : null}
              {toolOptions === null ? (
                <TagInput label={messages.tools} placeholder={messages.tagPlaceholder} addLabel={messages.add} removeLabel={messages.removeTag} duplicateMessage={messages.duplicateTag} values={config.toolIds} onChange={(values) => updateConfig('toolIds', values)} />
              ) : (
                <CapabilityPickerRow label={messages.tools} values={config.toolIds} options={toolOptions} manageLabel={messages.manage} removeLabel={messages.removeTag} disabled={disabled} onManage={() => void openPicker('tools')} onRemove={(id) => updateConfig('toolIds', config.toolIds.filter((value) => value !== id))} />
              )}
              {catalogs?.listSkills === undefined ? (
                <TagInput label={messages.skills} placeholder={messages.tagPlaceholder} addLabel={messages.add} removeLabel={messages.removeTag} duplicateMessage={messages.duplicateTag} values={config.skillIds} onChange={(values) => updateConfig('skillIds', values)} />
              ) : (
                <CapabilityPickerRow label={messages.skills} values={config.skillIds} options={skillOptions} manageLabel={messages.manage} removeLabel={messages.removeTag} disabled={disabled} onManage={() => void openPicker('skills')} onRemove={(id) => updateConfig('skillIds', config.skillIds.filter((value) => value !== id))} />
              )}
              {catalogs?.listMcpServers === undefined ? null : (
                <CapabilityPickerRow label={messages.mcpServers} values={config.mcpServerKeys} options={mcpOptions} manageLabel={messages.manage} removeLabel={messages.removeTag} disabled={disabled} onManage={() => void openPicker('mcp')} onRemove={(id) => updateConfig('mcpServerKeys', config.mcpServerKeys.filter((value) => value !== id))} />
              )}
            </section>
            <section className="ea-panel ea-agents-config-section">
              <header><h3>{messages.experienceSection}</h3></header>
              <label className="ea-form-field"><span>{messages.welcomeMessage}</span><textarea rows={3} value={config.welcomeMessage} maxLength={1000} placeholder={messages.welcomePlaceholder} onChange={(event) => updateConfig('welcomeMessage', event.target.value)} /></label>
              <TagInput label={messages.suggestedPrompts} hint={messages.suggestedPromptsHint} placeholder={messages.tagPlaceholder} addLabel={messages.add} removeLabel={messages.removeTag} duplicateMessage={messages.duplicateTag} limitMessage={messages.suggestedPromptsLimit} values={config.suggestedPrompts} maxItems={12} onChange={(values) => updateConfig('suggestedPrompts', values)} />
            </section>
            <section className="ea-panel ea-agents-config-section">
              <header><h3>{messages.runtimeSection}</h3></header>
              <label className="ea-form-field"><span>{messages.executionRoute}</span><select value={config.executionRoute} onChange={(event) => { const value = executionRouteValue(event.target.value); if (value !== null) updateConfig('executionRoute', value); }}><option value="in_process">{messages.inProcess}</option><option value="cloud">{messages.cloud}</option><option value="host">{messages.host}</option></select></label>
              <Toggle label={messages.debugMode} hint={messages.debugModeHint} checked={config.debugMode} onChange={(value) => updateConfig('debugMode', value)} />
              <Toggle label={messages.jsonMode} hint={messages.jsonModeHint} checked={config.jsonMode} onChange={(value) => updateConfig('jsonMode', value)} />
            </section>
            <section className="ea-panel ea-agents-config-section">
              <header><h3>{messages.advancedSection}</h3></header>
              <Toggle label={messages.webSearch} checked={config.advanced.webSearch} onChange={(value) => updateAdvanced('webSearch', value)} />
              <Toggle label={messages.vectorMemory} checked={config.advanced.vectorMemory} onChange={(value) => updateAdvanced('vectorMemory', value)} />
              <Toggle label={messages.longTermMemory} checked={config.advanced.longTermMemory} onChange={(value) => updateAdvanced('longTermMemory', value)} />
              <Toggle label={messages.showSuggestedPrompts} checked={config.advanced.showSuggestedPrompts} onChange={(value) => updateAdvanced('showSuggestedPrompts', value)} />
              <label className="ea-form-field"><span>{messages.maxTokens}</span><input type="number" min="256" max="32768" step="1" value={config.advanced.maxTokens} onChange={(event) => updateAdvanced('maxTokens', Number(event.target.value))} /><small>{messages.maxTokensHint}</small></label>
            </section>
          </fieldset>
        </main>

        <aside className="ea-panel ea-agents-preview-panel">
          <header><div><h3>{messages.preview}</h3><p>{dirty ? messages.savedConfigPreview : messages.previewHint}</p></div><button className="ea-text-button" type="button" disabled={previewSending} onClick={clearPreview}>{messages.clearPreview}</button></header>
          <div className="ea-agents-chat" aria-live="polite">
            {previewMessages.length === 0 && !previewSending ? <div className="ea-agents-preview-empty"><strong>{messages.preview}</strong><p>{messages.previewEmpty}</p></div> : null}
            {previewMessages.map((message) => (
              <article key={message.id} className={`ea-agents-chat-message is-${message.role}`}>
                <span>{message.role === 'user' ? messages.you : config.name || messages.assistant} <time>{message.time}</time></span>
                <p>{message.content}</p>
                {message.role === 'assistant' ? <button className="ea-agents-copy-button" type="button" aria-label={messages.copyMessage} title={copiedId === message.id ? messages.copied : messages.copyMessage} onClick={() => void copyPreviewMessage(message)}>{copiedId === message.id ? messages.copied : messages.copyMessage}</button> : null}
              </article>
            ))}
            {previewSending ? <div className="ea-agents-chat-message is-assistant"><span>{messages.assistant}</span><p><span className="ea-loading-dot" /></p></div> : null}
            {previewErrorMessage ? <div className="ea-message is-error" role="alert">{previewErrorMessage}</div> : null}
            <div ref={previewEndRef} />
          </div>
          {config.advanced.showSuggestedPrompts && config.suggestedPrompts.filter((prompt) => prompt.trim().length > 0).length > 0 && !previewMessages.some((message) => message.role === 'user') ? (
            <div className="ea-agents-suggested-prompts">
              {config.suggestedPrompts.filter((prompt) => prompt.trim().length > 0).map((prompt) => (
                <button key={prompt} className="ea-agents-suggested-chip" type="button" disabled={previewSending} onClick={() => void sendPreviewContent(prompt)}>{prompt}</button>
              ))}
            </div>
          ) : null}
          <form className="ea-agents-preview-form" onSubmit={(event) => void sendPreview(event)}><textarea aria-label={messages.previewPlaceholder} value={previewInput} rows={4} maxLength={12000} placeholder={messages.previewPlaceholder} onChange={(event) => setPreviewInput(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter' && !event.shiftKey) { event.preventDefault(); event.currentTarget.form?.requestSubmit(); } }} /><button className="ea-button is-primary" type="submit" disabled={previewSending || previewInput.trim().length === 0}>{previewSending ? messages.sending : messages.send}</button></form>
        </aside>
      </div>
      <AgentAuditPanel service={service} agentId={agentId} messages={messages} />
      {pickerKind !== null ? (
        <CapabilityPickerModal
          kind={pickerKind}
          title={pickerKind === 'knowledge' ? messages.knowledgeBases : pickerKind === 'tools' ? messages.tools : pickerKind === 'skills' ? messages.skills : pickerKind === 'mcp' ? messages.mcpServers : messages.memoryAttach}
          options={pickerOptionsFor(pickerKind)}
          loading={pickerLoading}
          failed={pickerError}
          search={pickerSearch}
          selected={pickerDraft}
          single={pickerKind === 'memory'}
          messages={messages}
          onSearch={setPickerSearch}
          onToggle={(id) => {
            if (pickerKind === 'memory') {
              setPickerDraft((current) => current[0] === id ? [] : [id]);
              return;
            }
            setPickerDraft((current) => current.includes(id) ? current.filter((value) => value !== id) : [...current, id]);
          }}
          onClose={() => setPickerKind(null)}
          onApply={applyPicker}
          onRetry={() => { const kind = pickerKind; setPickerKind(null); if (kind !== null) window.setTimeout(() => void openPicker(kind), 0); }}
        />
      ) : null}
    </div>
  );
}

function previewTime(locale: AgentsLocale): string {
  return new Date().toLocaleTimeString([locale], { hour: '2-digit', minute: '2-digit' });
}

function AgentAuditPanel({ service, agentId, messages }: { readonly service: EnterpriseAdminAgentsService; readonly agentId: string; readonly messages: AgentsMessages }) {
  const [events, setEvents] = useState<readonly EnterpriseAdminAgentAuditEvent[] | null>(null);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<AgentsMessageIssue | null>(null);
  const [revision, setRevision] = useState(0);
  const errorMessage = agentIssueMessage(error, messages);
  const rows = events ?? [];

  useEffect(() => {
    const controller = new AbortController();
    let current = true;
    setLoading(true);
    setError(null);
    void service.listAuditEvents(agentId, { pageSize: AUDIT_EVENT_PAGE_SIZE, signal: controller.signal }).then((page) => {
      if (!current || controller.signal.aborted) return;
      setEvents(page.items);
      setNextCursor(page.nextCursor);
    }).catch((reason: unknown) => {
      if (current && !controller.signal.aborted) setError({ reason });
    }).finally(() => {
      if (current && !controller.signal.aborted) setLoading(false);
    });
    return () => {
      current = false;
      controller.abort();
    };
  }, [agentId, revision, service]);

  const loadMore = async (): Promise<void> => {
    if (nextCursor === null || loadingMore) return;
    setLoadingMore(true);
    setError(null);
    try {
      const page = await service.listAuditEvents(agentId, { pageSize: AUDIT_EVENT_PAGE_SIZE, cursor: nextCursor });
      setEvents((current) => [...(current ?? []), ...page.items]);
      setNextCursor(page.nextCursor);
    } catch (reason) {
      setError({ reason });
    } finally {
      setLoadingMore(false);
    }
  };

  return (
    <section className="ea-panel ea-agents-audit-panel" aria-labelledby="ea-agents-audit-heading">
      <header><h3 id="ea-agents-audit-heading">{messages.auditEventsSection}</h3><p>{messages.auditEventsHint}</p></header>
      {errorMessage && rows.length > 0 ? <div className="ea-message is-error" role="alert"><strong>{messages.auditEventsLoadFailed}</strong><p>{errorMessage}</p><button className="ea-text-button" type="button" onClick={() => setError(null)}>{messages.close}</button></div> : null}
      {loading && rows.length === 0 ? <div className="ea-table-state" role="status"><span className="ea-loading-dot" /><strong>{messages.loading}</strong></div> : errorMessage && rows.length === 0 ? <div className="ea-table-state" role="alert"><strong>{messages.auditEventsLoadFailed}</strong><p>{errorMessage}</p><button className="ea-button" type="button" onClick={() => setRevision((value) => value + 1)}>{messages.retry}</button></div> : rows.length > 0 ? <>
        <ol className="ea-agents-audit-list">
          {rows.map((event) => (
            <li key={event.eventId} className="ea-agents-audit-event">
              <div className="ea-agents-audit-meta">
                <strong>{event.eventType}</strong>
                <span className="ea-agents-audit-severity">{event.severity}</span>
                <time dateTime={event.occurredAt}>{formatDate(event.occurredAt, messages.locale)}</time>
              </div>
              <details className="ea-agents-audit-payload"><summary>{messages.auditEventPayload}</summary><pre>{event.payload}</pre></details>
            </li>
          ))}
        </ol>
        <div className="ea-agents-audit-footer">
          {nextCursor !== null ? <button className="ea-button" type="button" disabled={loadingMore} onClick={() => void loadMore()}>{loadingMore ? messages.auditEventsLoadingMore : messages.auditEventsLoadMore}</button> : <p className="ea-agents-audit-end">{messages.auditEventsEnd}</p>}
        </div>
      </> : <div className="ea-table-state"><strong>{messages.auditEventsEmpty}</strong><p>{messages.auditEventsEmptyHint}</p></div>}
    </section>
  );
}

function CapabilityPickerRow({ label, values, options, manageLabel, removeLabel, disabled, onManage, onRemove }: {
  readonly label: string;
  readonly values: readonly string[];
  readonly options: readonly EnterpriseAgentCatalogOption[] | null;
  readonly manageLabel: string;
  readonly removeLabel: string;
  readonly disabled: boolean;
  readonly onManage: () => void;
  readonly onRemove: (id: string) => void;
}) {
  const labelFor = (id: string): string => options?.find((option) => option.id === id)?.label ?? id;
  return (
    <div className="ea-form-field ea-agents-capability-field">
      <span>{label}</span>
      <div className="ea-agents-tags">
        {values.map((value) => (
          <span className="ea-agents-tag" key={value}>{labelFor(value)}<button type="button" disabled={disabled} aria-label={removeLabel.replaceAll('{value}', labelFor(value))} onClick={() => onRemove(value)}>×</button></span>
        ))}
      </div>
      <button className="ea-button ea-agents-capability-manage" type="button" disabled={disabled} onClick={onManage}>{values.length > 0 ? manageLabel : `+ ${label}`}</button>
    </div>
  );
}

function CapabilityPickerModal({ kind, title, options, loading, failed, search, selected, single, messages, onSearch, onToggle, onClose, onApply, onRetry }: {
  readonly kind: Exclude<PickerKind, null>;
  readonly title: string;
  readonly options: readonly EnterpriseAgentCatalogOption[] | null;
  readonly loading: boolean;
  readonly failed: boolean;
  readonly search: string;
  readonly selected: readonly string[];
  readonly single: boolean;
  readonly messages: AgentsMessages;
  readonly onSearch: (value: string) => void;
  readonly onToggle: (id: string) => void;
  readonly onClose: () => void;
  readonly onApply: () => void;
  readonly onRetry: () => void;
}) {
  const titleId = useIdSafe(title);
  const query = search.trim().toLowerCase();
  const visible = (options ?? []).filter((option) => query.length === 0
    || option.label.toLowerCase().includes(query)
    || option.id.toLowerCase().includes(query)
    || (option.description ?? '').toLowerCase().includes(query));
  return (
    <div className="ea-overlay ea-agents-overlay" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }} onKeyDown={(event) => { if (event.key === 'Escape') onClose(); }}>
      <section className="ea-confirm-dialog ea-agents-picker-dialog" role="dialog" aria-modal="true" aria-labelledby={titleId}>
        <header className="ea-agents-dialog-header"><div><h2 id={titleId}>{title}</h2></div><button className="ea-icon-button" type="button" aria-label={messages.close} onClick={onClose}>×</button></header>
        <div className="ea-agents-dialog-body">
          <label className="ea-search-field ea-agents-picker-search"><input value={search} placeholder={messages.pickerSearch} aria-label={messages.pickerSearch} onChange={(event) => onSearch(event.target.value)} /></label>
          {loading ? <div className="ea-table-state" role="status"><span className="ea-loading-dot" /><strong>{messages.loading}</strong></div> : failed || options === null ? (
            <div className="ea-table-state" role="alert"><strong>{messages.pickerLoadFailed}</strong><button className="ea-button" type="button" onClick={onRetry}>{messages.retry}</button></div>
          ) : visible.length === 0 ? (
            <div className="ea-table-state"><strong>{messages.pickerEmpty}</strong></div>
          ) : (
            <ul className="ea-agents-picker-list">
              {visible.map((option) => (
                <li key={option.id}>
                  <label className="ea-agents-picker-option">
                    <input type={single ? 'radio' : 'checkbox'} name={`agent-picker-${kind}`} checked={selected.includes(option.id)} onChange={() => onToggle(option.id)} />
                    <span><strong>{option.label}</strong>{option.description ? <small>{option.description}</small> : null}</span>
                  </label>
                </li>
              ))}
            </ul>
          )}
        </div>
        <footer className="ea-drawer-footer">
          <button className="ea-button" type="button" onClick={onClose}>{messages.cancel}</button>
          <button className="ea-button is-primary" type="button" disabled={loading || failed} onClick={onApply}>{messages.pickerApply}</button>
        </footer>
      </section>
    </div>
  );
}

function useIdSafe(seed: string): string {
  return `ea-agent-picker-${seed.replace(/[^a-zA-Z0-9_-]+/gu, '-').toLowerCase()}`;
}

function LocalAgentEditorPage({ locale, service, agent: initialAgent, uploadPort, onBack, onAgentChange }: {
  readonly locale: AgentsLocale;
  readonly service: EnterpriseAdminAgentsService;
  readonly agent: EnterpriseAgent;
  readonly uploadPort?: DriveUploadPort;
  readonly onBack: () => void;
  readonly onAgentChange: (agent: EnterpriseAgent) => void;
}) {
  const messages = messagesFor(locale);
  const [agent, setAgent] = useState(initialAgent);
  const [name, setName] = useState(initialAgent.config.name);
  const [description, setDescription] = useState(initialAgent.config.description);
  const [runtimeEngine, setRuntimeEngine] = useState(initialAgent.config.runtimeEngine || ENTERPRISE_DEFAULT_LOCAL_AGENT_ENGINE_ID);
  const [busy, setBusy] = useState<'save' | 'publish' | null>(null);
  const [error, setError] = useState<AgentsMessageIssue | null>(null);
  const [notice, setNotice] = useState<EditorNotice | null>(null);
  const [packageNotice, setPackageNotice] = useState(false);
  const dirty = name !== agent.config.name || description !== agent.config.description || runtimeEngine !== agent.config.runtimeEngine;
  const engineChanged = runtimeEngine !== agent.config.runtimeEngine;
  const errorMessage = agentIssueMessage(error, messages);
  const noticeMessage = notice === null ? '' : packageNotice && notice === 'saveSuccess' ? messages.packageUploaded : messages[notice];
  const disabled = busy !== null;

  const applySaved = (saved: EnterpriseAgent): void => {
    setAgent(saved);
    setName(saved.config.name);
    setDescription(saved.config.description);
    setRuntimeEngine(saved.config.runtimeEngine || ENTERPRISE_DEFAULT_LOCAL_AGENT_ENGINE_ID);
    onAgentChange(saved);
  };

  const saveBasics = async (): Promise<EnterpriseAgent | null> => {
    if (name.trim().length === 0) {
      setError({ key: 'nameRequired' });
      return null;
    }
    const saved = await service.update(agent.agentId, {
      config: { ...agent.config, name: name.trim(), description: description.trim(), runtimeEngine },
      expectedVersion: agent.version,
    });
    applySaved(saved);
    if (!packageNotice) setNotice('saveSuccess');
    return saved;
  };

  const save = async (): Promise<void> => {
    if (disabled) return;
    setBusy('save');
    setError(null);
    setNotice(null);
    setPackageNotice(false);
    try {
      await saveBasics();
    } catch (reason) {
      setError({ reason });
    } finally {
      setBusy(null);
    }
  };

  const publish = async (): Promise<void> => {
    if (disabled) return;
    setBusy('publish');
    setError(null);
    setNotice(null);
    setPackageNotice(false);
    try {
      const saved = dirty ? await saveBasics() : agent;
      if (saved === null) return;
      const published = await service.setStatus(agent.agentId, 'active', saved.version);
      applySaved(published);
      setNotice('publishSuccess');
    } catch (reason) {
      setError({ reason });
    } finally {
      setBusy(null);
    }
  };

  const leave = (): void => {
    if (dirty && !window.confirm(messages.leaveConfirm)) return;
    onBack();
  };

  return (
    <div className="ea-page-stack ea-agents-editor">
      <header className="ea-agents-editor-header">
        <div className="ea-agents-editor-heading"><button className="ea-icon-button" type="button" aria-label={messages.back} onClick={leave}>←</button><div><h2 className="ea-agents-visually-hidden">{messages.localEditorTitle}</h2><p>{agent.name} · {statusLabel(agent.status, messages)} · {messages.version} {agent.version}</p></div></div>
        <div className="ea-page-actions"><span className={`ea-agents-dirty${dirty ? ' is-visible' : ''}`}>{dirty ? messages.unsaved : ''}</span><button className="ea-button" type="button" disabled={disabled} onClick={() => void save()}>{busy === 'save' ? messages.loading : messages.saveDraft}</button><button className="ea-button is-primary" type="button" disabled={disabled} onClick={() => void publish()}>{busy === 'publish' ? messages.loading : messages.publish}</button></div>
      </header>
      <p className="ea-agents-local-hint">{messages.localEditorHint}</p>
      {errorMessage ? <div className="ea-message is-error" role="alert"><strong>{messages.operationFailed}</strong><p>{errorMessage}</p><button className="ea-text-button" type="button" onClick={() => setError(null)}>{messages.close}</button></div> : null}
      {noticeMessage ? <div className="ea-message is-success" role="status">{noticeMessage}<button className="ea-text-button" type="button" onClick={() => setNotice(null)}>{messages.close}</button></div> : null}
      <section className="ea-panel ea-agents-config-section ea-agents-local-basics">
        <header><h3>{messages.basicSection}</h3></header>
        <fieldset disabled={disabled}>
          <label className="ea-form-field"><span>{messages.name} <em>*</em></span><input value={name} maxLength={120} required onChange={(event) => setName(event.target.value)} /></label>
          <label className="ea-form-field"><span>{messages.agentDescription}</span><textarea rows={3} value={description} maxLength={2000} placeholder={messages.descriptionPlaceholder} onChange={(event) => setDescription(event.target.value)} /></label>
          <label className="ea-form-field"><span>{messages.runtimeEngine}</span><select value={runtimeEngine} onChange={(event) => setRuntimeEngine(event.target.value)}>{ENTERPRISE_LOCAL_AGENT_ENGINES.map((engine) => <option key={engine.id} value={engine.id}>{engine.label}</option>)}</select></label>
        </fieldset>
        {engineChanged ? <div className="ea-message is-warning ea-agents-engine-warning" role="alert">{messages.engineChangedWarning}</div> : null}
      </section>
      <section className="ea-panel ea-agents-config-section ea-agents-local-package">
        <header><h3>{messages.packageSection}</h3><p>{messages.packageHint}</p></header>
        {uploadPort === undefined ? <div className="ea-message is-error" role="alert">{messages.packageUnavailable}</div> : (
          <AgentPackageUpload
            messages={messages}
            currentPackage={agent.localPackage}
            {...(uploadPort.resolveDownloadUrl === undefined ? {} : { resolveDownloadUrl: (uri: string) => uploadPort.resolveDownloadUrl?.(uri) ?? Promise.reject(new Error('Drive preview resolution is unavailable')) })}
            submitLabel={messages.packageUploadFinish}
            onUploadFile={async (file, onProgress) => service.uploadLocalPackage(agent.agentId, file, undefined, onProgress)}
            onRegister={async (uploaded) => {
              const targetAgent = dirty ? await saveBasics() : agent;
              if (targetAgent === null) throw new Error('Agent basics could not be saved');
              const saved = await service.update(agent.agentId, {
                config: { ...targetAgent.config, name: name.trim(), description: description.trim(), runtimeEngine },
                expectedVersion: targetAgent.version,
                localPackage: uploaded,
              });
              applySaved(saved);
            }}
            onUploaded={() => {
              setPackageNotice(true);
              setNotice('saveSuccess');
            }}
          />
        )}
        {agent.localPackage !== null ? <div className="ea-agents-package-current"><strong>{messages.currentPackage}</strong><span>{agent.localPackage.fileName || agent.localPackage.archiveRef || ''}{formatEnterpriseAgentArchiveSize(agent.localPackage.sizeBytes) !== null ? ` · ${formatEnterpriseAgentArchiveSize(agent.localPackage.sizeBytes)}` : ''}</span><small>{agent.localPackage.driveUri}</small></div> : null}
      </section>
      <AgentAuditPanel service={service} agentId={agent.agentId} messages={messages} />
    </div>
  );
}

function visibilityValue(value: string): EnterpriseAgentVisibility | null {
  return value === 'private' || value === 'organization' || value === 'tenant' || value === 'public' ? value : null;
}

function executionRouteValue(value: string): EnterpriseAgentConfig['executionRoute'] | null {
  return value === 'in_process' || value === 'cloud' || value === 'host' ? value : null;
}

function visibilityOptions(messages: AgentsMessages): readonly { readonly value: EnterpriseAgentVisibility; readonly label: string }[] {
  return [
    { value: 'private', label: messages.private },
    { value: 'organization', label: messages.organization },
    { value: 'tenant', label: messages.tenant },
    { value: 'public', label: messages.public },
  ];
}

function validateConfig(config: EnterpriseAgentConfig): boolean {
  return config.name.trim().length > 0
    && config.suggestedPrompts.length <= 12
    && config.screenshots.length <= 8
    && Number.isFinite(config.temperature) && config.temperature >= 0 && config.temperature <= 2
    && Number.isInteger(config.advanced.maxTokens) && config.advanced.maxTokens >= 256 && config.advanced.maxTokens <= 32768
    && (config.knowledgeTopK === null || (Number.isInteger(config.knowledgeTopK) && config.knowledgeTopK >= 1 && config.knowledgeTopK <= 32))
    && (config.knowledgeMinScore === null || (Number.isFinite(config.knowledgeMinScore) && config.knowledgeMinScore >= 0 && config.knowledgeMinScore <= 1));
}

function configValidationErrorKey(config: EnterpriseAgentConfig): keyof Pick<AgentsMessages, 'nameRequired' | 'suggestedPromptsLimit' | 'temperatureInvalid' | 'maxTokensInvalid' | 'configInvalid' | 'knowledgeTopKInvalid' | 'knowledgeMinScoreInvalid' | 'screenshotsLimit'> {
  if (config.name.trim().length === 0) return 'nameRequired';
  if (config.suggestedPrompts.length > 12) return 'suggestedPromptsLimit';
  if (config.screenshots.length > 8) return 'screenshotsLimit';
  if (!Number.isFinite(config.temperature) || config.temperature < 0 || config.temperature > 2) return 'temperatureInvalid';
  if (!Number.isInteger(config.advanced.maxTokens) || config.advanced.maxTokens < 256 || config.advanced.maxTokens > 32768) return 'maxTokensInvalid';
  if (config.knowledgeTopK !== null && (!Number.isInteger(config.knowledgeTopK) || config.knowledgeTopK < 1 || config.knowledgeTopK > 32)) return 'knowledgeTopKInvalid';
  if (config.knowledgeMinScore !== null && (!Number.isFinite(config.knowledgeMinScore) || config.knowledgeMinScore < 0 || config.knowledgeMinScore > 1)) return 'knowledgeMinScoreInvalid';
  return 'configInvalid';
}

function Toggle({ label, hint, checked, onChange }: { readonly label: string; readonly hint?: string; readonly checked: boolean; readonly onChange: (value: boolean) => void }) {
  return <label className="ea-agents-toggle-row"><span><strong>{label}</strong>{hint ? <small>{hint}</small> : null}</span><span className="ea-switch"><input type="checkbox" checked={checked} onChange={(event) => onChange(event.target.checked)} /><span /></span></label>;
}

function TagInput({ label, hint, placeholder, addLabel, removeLabel, duplicateMessage, limitMessage, values, maxItems, onChange }: { readonly label: string; readonly hint?: string; readonly placeholder: string; readonly addLabel: string; readonly removeLabel: string; readonly duplicateMessage: string; readonly limitMessage?: string; readonly values: readonly string[]; readonly maxItems?: number; readonly onChange: (values: readonly string[]) => void }) {
  const [draft, setDraft] = useState('');
  const [error, setError] = useState<'duplicate' | 'limit' | null>(null);
  const errorMessage = error === 'duplicate' ? duplicateMessage : error === 'limit' ? limitMessage ?? duplicateMessage : '';
  const add = (): void => {
    const value = draft.trim();
    if (value.length === 0) return;
    if (values.includes(value)) {
      setError('duplicate');
      return;
    }
    if (maxItems !== undefined && values.length >= maxItems) {
      setError('limit');
      return;
    }
    onChange([...values, value]);
    setDraft('');
    setError(null);
  };
  return <div className="ea-form-field ea-agents-tag-field"><span>{label}</span>{hint ? <small>{hint}</small> : null}<div className="ea-agents-tags">{values.map((value) => <span className="ea-agents-tag" key={value}>{value}<button type="button" aria-label={removeLabel.replaceAll('{value}', value)} onClick={() => onChange(values.filter((entry) => entry !== value))}>×</button></span>)}</div><div className="ea-agents-tag-input"><input aria-label={label} aria-invalid={error !== null ? true : undefined} value={draft} placeholder={placeholder} onChange={(event) => { setDraft(event.target.value); setError(null); }} onKeyDown={(event) => { if (event.key === 'Enter') { event.preventDefault(); add(); } }} /><button className="ea-button" type="button" disabled={draft.trim().length === 0 || (maxItems !== undefined && values.length >= maxItems)} onClick={add}>{addLabel}</button></div>{errorMessage ? <small className="ea-agents-field-error" role="alert">{errorMessage}</small> : null}</div>;
}

function Avatar({ preview, name, label }: { readonly preview: string; readonly name: string; readonly label: string }) {
  return <div className="ea-agents-avatar" role="img" aria-label={label}>{preview ? <img src={preview} alt="" /> : <span>{name.trim().slice(0, 1).toUpperCase() || '+'}</span>}</div>;
}
