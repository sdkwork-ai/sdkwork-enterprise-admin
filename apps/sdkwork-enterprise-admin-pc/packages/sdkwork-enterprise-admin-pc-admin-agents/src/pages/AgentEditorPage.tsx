import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import type { DriveUploadPort } from '@sdkwork/enterprise-admin-pc-core';
import {
  EnterpriseAdminAgentsServiceError,
  type EnterpriseAdminAgentAuditEvent,
  type EnterpriseAdminAgentsService,
  type EnterpriseAgent,
  type EnterpriseAgentAdvancedConfig,
  type EnterpriseAgentConfig,
  type EnterpriseAgentVisibility,
} from '../services/enterpriseAdminAgentsService.ts';
import { agentIssueMessage, formatDate, messagesFor, statusLabel, type AgentsLocale, type AgentsMessageIssue } from './AgentsPage.tsx';
import type { AgentsMessages } from '../i18n/manifest.ts';
import '../styles.css';

export interface AgentEditorPageProps {
  readonly locale: AgentsLocale;
  readonly service: EnterpriseAdminAgentsService;
  readonly agentId: string;
  readonly uploadPort?: DriveUploadPort;
  readonly onBack: () => void;
}

type BusyAction = 'save' | 'publish' | 'avatar' | 'package' | null;
type EditorNotice = 'saveSuccess' | 'publishSuccess' | 'avatarSaved' | 'packageUploaded';
type PreviewMessage = { readonly id: string; readonly role: 'user' | 'assistant'; readonly content: string };
const AUDIT_EVENT_PAGE_SIZE = 20;

export function AgentEditorPage({ locale, service, agentId, uploadPort, onBack }: AgentEditorPageProps) {
  const messages = messagesFor(locale);
  const [agent, setAgent] = useState<EnterpriseAgent | null>(null);
  const [config, setConfig] = useState<EnterpriseAgentConfig | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<AgentsMessageIssue | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [revision, setRevision] = useState(0);
  const [busy, setBusy] = useState<BusyAction>(null);
  const [error, setError] = useState<AgentsMessageIssue | null>(null);
  const [notice, setNotice] = useState<EditorNotice | null>(null);
  const [avatarPreview, setAvatarPreview] = useState('');
  const [avatarName, setAvatarName] = useState('');
  const [packageBusy, setPackageBusy] = useState(false);
  const [previewMessages, setPreviewMessages] = useState<readonly PreviewMessage[]>([]);
  const [previewInput, setPreviewInput] = useState('');
  const [previewSending, setPreviewSending] = useState(false);
  const [previewError, setPreviewError] = useState<AgentsMessageIssue | null>(null);
  const [sessionId, setSessionId] = useState('');
  const [auditEvents, setAuditEvents] = useState<readonly EnterpriseAdminAgentAuditEvent[] | null>(null);
  const [auditNextCursor, setAuditNextCursor] = useState<string | null>(null);
  const [auditLoading, setAuditLoading] = useState(true);
  const [auditLoadingMore, setAuditLoadingMore] = useState(false);
  const [auditError, setAuditError] = useState<AgentsMessageIssue | null>(null);
  const [auditRevision, setAuditRevision] = useState(0);
  const avatarInputRef = useRef<HTMLInputElement>(null);
  const packageInputRef = useRef<HTMLInputElement>(null);
  const previewEndRef = useRef<HTMLDivElement>(null);
  const previewAbortRef = useRef<AbortController | null>(null);
  const uploadAbortRef = useRef<AbortController | null>(null);
  const previewRequestRef = useRef(0);
  const dirty = useMemo(() => agent !== null && config !== null && JSON.stringify(config) !== JSON.stringify(agent.config), [agent, config]);
  const disabled = busy !== null || packageBusy;
  const loadErrorMessage = agentIssueMessage(loadError, messages);
  const errorMessage = agentIssueMessage(error, messages);
  const noticeMessage = notice === null ? '' : messages[notice];
  const previewErrorMessage = agentIssueMessage(previewError, messages);
  const auditErrorMessage = agentIssueMessage(auditError, messages);
  const auditRows = auditEvents ?? [];
  const auditHasMore = auditNextCursor !== null;

  useEffect(() => {
    const controller = new AbortController();
    let current = true;
    previewAbortRef.current?.abort();
    uploadAbortRef.current?.abort();
    previewRequestRef.current += 1;
    setPreviewSending(false);
    setBusy(null);
    setPackageBusy(false);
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
    setAuditLoading(true);
    setAuditError(null);
    void service.listAuditEvents(agentId, { pageSize: AUDIT_EVENT_PAGE_SIZE, signal: controller.signal }).then((page) => {
      if (!current || controller.signal.aborted) return;
      setAuditEvents(page.items);
      setAuditNextCursor(page.nextCursor);
    }).catch((reason: unknown) => {
      if (current && !controller.signal.aborted) setAuditError({ reason });
    }).finally(() => {
      if (current && !controller.signal.aborted) setAuditLoading(false);
    });
    return () => {
      current = false;
      controller.abort();
    };
  }, [agentId, auditRevision, service]);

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
    setNotice(null);
    setError(null);
  }, []);

  const save = async (): Promise<EnterpriseAgent | null> => {
    if (agent === null || config === null || busy !== null || packageBusy) return null;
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

  const uploadPackage = async (file: File): Promise<void> => {
    if (agent === null || config === null || disabled) return;
    if (!file.name.toLowerCase().endsWith('.zip')) {
      setError({ key: 'packageFailed' });
      return;
    }
    const controller = new AbortController();
    uploadAbortRef.current = controller;
    setPackageBusy(true);
    setError(null);
    setNotice(null);
    try {
      const localPackage = await service.uploadLocalPackage(agentId, file, controller.signal);
      if (controller.signal.aborted) return;
      const saved = await service.update(agentId, { config, expectedVersion: agent.version, localPackage });
      applyAgent(saved);
      setNotice('packageUploaded');
    } catch (reason) {
      if (!controller.signal.aborted) setError({ reason });
    } finally {
      if (uploadAbortRef.current === controller) uploadAbortRef.current = null;
      if (!controller.signal.aborted) setPackageBusy(false);
    }
  };

  const clearPreview = useCallback((): void => {
    previewRequestRef.current += 1;
    previewAbortRef.current?.abort();
    previewAbortRef.current = null;
    setPreviewMessages([]);
    setPreviewInput('');
    setPreviewError(null);
    setPreviewSending(false);
    setSessionId('');
  }, []);

  const sendPreview = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();
    const content = previewInput.trim();
    if (content.length === 0 || previewSending || agent === null) return;
    const controller = new AbortController();
    const request = ++previewRequestRef.current;
    previewAbortRef.current = controller;
    setPreviewSending(true);
    setPreviewError(null);
    setPreviewInput('');
    setPreviewMessages((current) => [...current, { id: crypto.randomUUID(), role: 'user', content }]);
    try {
      const nextSessionId = sessionId.length > 0 ? sessionId : undefined;
      const result = await service.preview(agentId, content, nextSessionId, controller.signal);
      if (request !== previewRequestRef.current || controller.signal.aborted) return;
      setSessionId(result.sessionId);
      if (result.text.length > 0) setPreviewMessages((current) => [...current, { id: crypto.randomUUID(), role: 'assistant', content: result.text }]);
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

  const loadMoreAuditEvents = async (): Promise<void> => {
    if (auditNextCursor === null || auditLoadingMore) return;
    setAuditLoadingMore(true);
    setAuditError(null);
    try {
      const page = await service.listAuditEvents(agentId, { pageSize: AUDIT_EVENT_PAGE_SIZE, cursor: auditNextCursor });
      setAuditEvents((current) => [...(current ?? []), ...page.items]);
      setAuditNextCursor(page.nextCursor);
    } catch (reason) {
      setAuditError({ reason });
    } finally {
      setAuditLoadingMore(false);
    }
  };

  const leave = (): void => {
    if (dirty && !window.confirm(messages.leaveConfirm)) return;
    onBack();
  };

  if (loading) return <div className="ea-page-stack"><div className="ea-table-state" role="status"><span className="ea-loading-dot" /><strong>{messages.loading}</strong></div></div>;
  if (notFound) return <div className="ea-page-stack"><div className="ea-table-state"><strong>{messages.notFoundTitle}</strong><p>{messages.notFoundHint}</p><button className="ea-button" type="button" onClick={onBack}>{messages.back}</button></div></div>;
  if (loadErrorMessage || agent === null || config === null) return <div className="ea-page-stack"><div className="ea-message is-error" role="alert"><strong>{messages.loadFailed}</strong><p>{loadErrorMessage}</p><button className="ea-button" type="button" onClick={() => setRevision((value) => value + 1)}>{messages.retry}</button><button className="ea-button" type="button" onClick={onBack}>{messages.back}</button></div></div>;

  return (
    <div className="ea-page-stack ea-agents-editor">
      <header className="ea-agents-editor-header">
        <div className="ea-agents-editor-heading"><button className="ea-icon-button" type="button" aria-label={messages.back} onClick={leave}>←</button><div><p className="ea-eyebrow">{messages.eyebrow}</p><h2>{messages.editorTitle}</h2><p>{agent.name} · {statusLabel(agent.status, messages)} · {messages.version} {agent.version}</p></div></div>
        <div className="ea-page-actions"><span className={`ea-agents-dirty${dirty ? ' is-visible' : ''}`}>{dirty ? messages.unsaved : ''}</span><button className="ea-button" type="button" disabled={disabled || !dirty} onClick={() => void save()}>{busy === 'save' ? messages.loading : messages.saveDraft}</button><button className="ea-button is-primary" type="button" disabled={disabled} onClick={() => void publish()}>{busy === 'publish' ? messages.loading : messages.publish}</button></div>
      </header>
      {errorMessage ? <div className="ea-message is-error" role="alert"><strong>{messages.operationFailed}</strong><p>{errorMessage}</p><button className="ea-text-button" type="button" onClick={() => setError(null)}>{messages.close}</button></div> : null}
      {noticeMessage ? <div className="ea-message is-success" role="status">{noticeMessage}<button className="ea-text-button" type="button" onClick={() => setNotice(null)}>{messages.close}</button></div> : null}
      <div className="ea-agents-editor-grid">
        <aside className="ea-panel ea-agents-prompt-panel">
          <header><h3>{messages.promptSection}</h3><p>{messages.promptHint}</p></header>
          <div className="ea-agents-prompt-tools"><span>{messages.variables}</span><span>{messages.snippets}</span><span>{messages.templates}</span></div>
          <fieldset disabled={disabled}>
            <label className="ea-form-field ea-agents-prompt-field"><span className="ea-agents-visually-hidden">{messages.promptSection}</span><textarea value={config.systemPrompt} rows={28} placeholder={messages.promptPlaceholder} onChange={(event) => updateConfig('systemPrompt', event.target.value)} /></label>
          </fieldset>
          <section className="ea-agents-prompt-section"><h4>{messages.basicSection}</h4><label className="ea-form-field"><span>{messages.name} <em>*</em></span><input value={config.name} maxLength={120} required onChange={(event) => updateConfig('name', event.target.value)} /></label><label className="ea-form-field"><span>{messages.agentDescription}</span><textarea rows={4} value={config.description} maxLength={2000} placeholder={messages.descriptionPlaceholder} onChange={(event) => updateConfig('description', event.target.value)} /></label><label className="ea-form-field"><span>{messages.categoryCode}</span><input value={config.categoryCode} placeholder={messages.categoryCodePlaceholder} onChange={(event) => updateConfig('categoryCode', event.target.value)} /></label></section>
        </aside>

        <main className="ea-agents-config-column">
          <fieldset className="ea-agents-config-fieldset" disabled={disabled}>
            <section className="ea-panel ea-agents-config-section">
              <header><h3>{messages.avatar}</h3><p>{config.avatar || messages.avatarCreateHint}</p></header>
              <div className="ea-agents-avatar-editor"><Avatar preview={avatarPreview} name={config.name} label={messages.avatar} /><div><button className="ea-button" type="button" disabled={uploadPort === undefined} onClick={() => avatarInputRef.current?.click()}>{busy === 'avatar' ? messages.avatarUploading : messages.uploadAvatar}</button><input ref={avatarInputRef} className="ea-agents-visually-hidden" type="file" accept="image/*" tabIndex={-1} onChange={(event) => { const file = event.target.files?.[0]; if (file) void uploadAvatar(file); event.target.value = ''; }} />{avatarPreview ? <button className="ea-text-button" type="button" onClick={() => { setAvatarPreview(''); setAvatarName(''); }}>{messages.removePreview}</button> : null}{config.avatar.length > 0 ? <button className="ea-text-button" type="button" onClick={() => { setAvatarPreview(''); setAvatarName(''); updateConfig('avatar', ''); }}>{messages.removeAvatar}</button> : null}{uploadPort === undefined ? <small>{messages.avatarUnavailable}</small> : null}<small>{avatarName}</small></div></div>
            </section>
            <section className="ea-panel ea-agents-config-section">
              <header><h3>{messages.modelSection}</h3></header>
              <label className="ea-form-field"><span>{messages.model}</span><input value={config.model} placeholder={messages.modelPlaceholder} onChange={(event) => updateConfig('model', event.target.value)} /></label>
              <label className="ea-form-field"><span>{messages.temperature} <output>{new Intl.NumberFormat(locale, { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(config.temperature)}</output></span><input type="range" min="0" max="2" step="0.1" value={config.temperature} onChange={(event) => updateConfig('temperature', Number(event.target.value))} /><small>{messages.temperatureHint}</small></label>
              <label className="ea-form-field"><span>{messages.visibility}</span><select value={config.visibility} onChange={(event) => { const value = visibilityValue(event.target.value); if (value !== null) updateConfig('visibility', value); }}>{visibilityOptions(messages).map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}</select></label>
            </section>
            <section className="ea-panel ea-agents-config-section">
              <header><h3>{messages.memorySection}</h3></header>
              <Toggle label={messages.memoryEnabled} hint={messages.memoryHint} checked={config.memoryEnabled} onChange={(value) => updateConfig('memoryEnabled', value)} />
              <TagInput label={messages.knowledgeBases} placeholder={messages.tagPlaceholder} addLabel={messages.add} removeLabel={messages.removeTag} duplicateMessage={messages.duplicateTag} values={config.knowledgeBaseIds} onChange={(values) => updateConfig('knowledgeBaseIds', values)} />
              <TagInput label={messages.tools} placeholder={messages.tagPlaceholder} addLabel={messages.add} removeLabel={messages.removeTag} duplicateMessage={messages.duplicateTag} values={config.toolIds} onChange={(values) => updateConfig('toolIds', values)} />
              <TagInput label={messages.skills} placeholder={messages.tagPlaceholder} addLabel={messages.add} removeLabel={messages.removeTag} duplicateMessage={messages.duplicateTag} values={config.skillIds} onChange={(values) => updateConfig('skillIds', values)} />
            </section>
            <section className="ea-panel ea-agents-config-section">
              <header><h3>{messages.experienceSection}</h3></header>
              <label className="ea-form-field"><span>{messages.welcomeMessage}</span><textarea rows={3} value={config.welcomeMessage} maxLength={1000} placeholder={messages.welcomePlaceholder} onChange={(event) => updateConfig('welcomeMessage', event.target.value)} /></label>
              <TagInput label={messages.suggestedPrompts} hint={messages.suggestedPromptsHint} placeholder={messages.tagPlaceholder} addLabel={messages.add} removeLabel={messages.removeTag} duplicateMessage={messages.duplicateTag} limitMessage={messages.suggestedPromptsLimit} values={config.suggestedPrompts} maxItems={12} onChange={(values) => updateConfig('suggestedPrompts', values)} />
            </section>
            <section className="ea-panel ea-agents-config-section">
              <header><h3>{messages.runtimeSection}</h3></header>
              <label className="ea-form-field"><span>{messages.runtimeEngine}</span><input value={config.runtimeEngine} onChange={(event) => updateConfig('runtimeEngine', event.target.value)} /></label>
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
            {agent.kind === 'local-execution' ? <section className="ea-panel ea-agents-config-section"><header><h3>{messages.packageSection}</h3><p>{messages.packageHint}</p></header><button className="ea-button" type="button" disabled={packageBusy || uploadPort === undefined} onClick={() => packageInputRef.current?.click()}>{packageBusy ? messages.packageUploading : messages.choosePackage}</button><input ref={packageInputRef} className="ea-agents-visually-hidden" type="file" accept=".zip,application/zip" tabIndex={-1} onChange={(event) => { const file = event.target.files?.[0]; if (file) void uploadPackage(file); event.target.value = ''; }} />{uploadPort === undefined ? <small>{messages.packageUnavailable}</small> : null}{agent.localPackage ? <div className="ea-agents-package-current"><strong>{messages.currentPackage}</strong><span>{agent.localPackage.fileName}</span><small>{agent.localPackage.driveUri}</small></div> : null}</section> : null}
          </fieldset>
        </main>

        <aside className="ea-panel ea-agents-preview-panel">
          <header><div><h3>{messages.preview}</h3><p>{dirty ? messages.savedConfigPreview : messages.previewHint}</p></div><button className="ea-text-button" type="button" disabled={previewMessages.length === 0 && !previewSending} onClick={clearPreview}>{messages.clearPreview}</button></header>
          <div className="ea-agents-chat" aria-live="polite">
            {previewMessages.length === 0 && !previewSending ? <div className="ea-agents-preview-empty"><strong>{messages.preview}</strong><p>{messages.previewEmpty}</p></div> : null}
            {previewMessages.map((message) => <article key={message.id} className={`ea-agents-chat-message is-${message.role}`}><span>{message.role === 'user' ? messages.you : messages.assistant}</span><p>{message.content}</p></article>)}
            {previewSending ? <div className="ea-agents-chat-message is-assistant"><span>{messages.assistant}</span><p><span className="ea-loading-dot" /></p></div> : null}
            {previewErrorMessage ? <div className="ea-message is-error" role="alert">{previewErrorMessage}</div> : null}
            <div ref={previewEndRef} />
          </div>
          <form className="ea-agents-preview-form" onSubmit={(event) => void sendPreview(event)}><textarea aria-label={messages.previewPlaceholder} value={previewInput} rows={4} maxLength={12000} placeholder={messages.previewPlaceholder} onChange={(event) => setPreviewInput(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter' && !event.shiftKey) { event.preventDefault(); event.currentTarget.form?.requestSubmit(); } }} /><button className="ea-button is-primary" type="submit" disabled={previewSending || previewInput.trim().length === 0}>{previewSending ? messages.sending : messages.send}</button></form>
        </aside>
      </div>
      <section className="ea-panel ea-agents-audit-panel" aria-labelledby="ea-agents-audit-heading">
        <header><h3 id="ea-agents-audit-heading">{messages.auditEventsSection}</h3><p>{messages.auditEventsHint}</p></header>
        {auditErrorMessage && auditRows.length > 0 ? <div className="ea-message is-error" role="alert"><strong>{messages.auditEventsLoadFailed}</strong><p>{auditErrorMessage}</p><button className="ea-text-button" type="button" onClick={() => setAuditError(null)}>{messages.close}</button></div> : null}
        {auditLoading && auditRows.length === 0 ? <div className="ea-table-state" role="status"><span className="ea-loading-dot" /><strong>{messages.loading}</strong></div> : auditErrorMessage && auditRows.length === 0 ? <div className="ea-table-state"><strong>{messages.auditEventsLoadFailed}</strong><p>{auditErrorMessage}</p><button className="ea-button" type="button" onClick={() => setAuditRevision((value) => value + 1)}>{messages.retry}</button></div> : auditRows.length > 0 ? <>
          <ol className="ea-agents-audit-list">
            {auditRows.map((event) => (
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
            {auditHasMore ? <button className="ea-button" type="button" disabled={auditLoadingMore} onClick={() => void loadMoreAuditEvents()}>{auditLoadingMore ? messages.auditEventsLoadingMore : messages.auditEventsLoadMore}</button> : <p className="ea-agents-audit-end">{messages.auditEventsEnd}</p>}
          </div>
        </> : <div className="ea-table-state"><strong>{messages.auditEventsEmpty}</strong><p>{messages.auditEventsEmptyHint}</p></div>}
      </section>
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
  return config.name.trim().length > 0 && config.suggestedPrompts.length <= 12 && Number.isFinite(config.temperature) && config.temperature >= 0 && config.temperature <= 2 && Number.isInteger(config.advanced.maxTokens) && config.advanced.maxTokens >= 256 && config.advanced.maxTokens <= 32768;
}

function configValidationErrorKey(config: EnterpriseAgentConfig): keyof Pick<AgentsMessages, 'nameRequired' | 'suggestedPromptsLimit' | 'temperatureInvalid' | 'maxTokensInvalid' | 'configInvalid'> {
  if (config.name.trim().length === 0) return 'nameRequired';
  if (config.suggestedPrompts.length > 12) return 'suggestedPromptsLimit';
  if (!Number.isFinite(config.temperature) || config.temperature < 0 || config.temperature > 2) return 'temperatureInvalid';
  if (!Number.isInteger(config.advanced.maxTokens) || config.advanced.maxTokens < 256 || config.advanced.maxTokens > 32768) return 'maxTokensInvalid';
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
