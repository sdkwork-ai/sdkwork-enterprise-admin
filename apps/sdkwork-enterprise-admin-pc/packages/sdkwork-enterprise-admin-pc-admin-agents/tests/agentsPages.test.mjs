import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import test from 'node:test';
import { agentsZhCn } from '../src/i18n/zh-CN/enterprise/agents/index.ts';
import { agentsEnUs } from '../src/i18n/en-US/enterprise/agents/index.ts';
import { agentsCommonZhCn } from '../src/i18n/zh-CN/enterprise/agents/common.ts';
import { agentsCommonEnUs } from '../src/i18n/en-US/enterprise/agents/common.ts';
import { agentsListZhCn } from '../src/i18n/zh-CN/enterprise/agents/list.ts';
import { agentsListEnUs } from '../src/i18n/en-US/enterprise/agents/list.ts';
import { agentsEditorZhCn } from '../src/i18n/zh-CN/enterprise/agents/editor.ts';
import { agentsEditorEnUs } from '../src/i18n/en-US/enterprise/agents/editor.ts';
import { agentsMediaToolsZhCn } from '../src/i18n/zh-CN/enterprise/agents/media-tools.ts';
import { agentsMediaToolsEnUs } from '../src/i18n/en-US/enterprise/agents/media-tools.ts';
import { agentsAuditZhCn } from '../src/i18n/zh-CN/enterprise/agents/audit-events.ts';
import { agentsAuditEnUs } from '../src/i18n/en-US/enterprise/agents/audit-events.ts';
import { messagesFor } from '../src/i18n/manifest.ts';

const agentsPage = readFileSync(new URL('../src/pages/AgentsPage.tsx', import.meta.url), 'utf8');
const editorPage = readFileSync(new URL('../src/pages/AgentEditorPage.tsx', import.meta.url), 'utf8');
const styles = readFileSync(new URL('../src/styles.css', import.meta.url), 'utf8');

function includesAll(source, fragments) {
  for (const fragment of fragments) assert.ok(source.includes(fragment), `Missing source contract: ${fragment}`);
}

function excludesAll(source, fragments) {
  for (const fragment of fragments) assert.ok(!source.includes(fragment), `Forbidden source contract: ${fragment}`);
}

test('creation waits for service.create and opens the created agent editor', () => {
  includesAll(agentsPage, [
    'await service.create({',
    'onCreated(created);',
    'onCreated={(agent) => { setCreateOpen(false); onOpenEditor(agent.agentId); }}',
    'messages.avatarCreateHint',
  ]);
  const dialog = agentsPage.slice(agentsPage.indexOf('function CreateAgentDialog'));
  excludesAll(dialog, ['onCreated(null)', 'setCreateOpen(false); refresh();']);
});

test('creation persists a selected avatar without recreating the agent on upload failure', () => {
  includesAll(agentsPage, [
    'readonly uploadPort?: DriveUploadPort',
    'const [avatarFile, setAvatarFile] = useState<File | null>(null)',
    'const [createdAgent, setCreatedAgent] = useState<EnterpriseAgent | null>(null)',
    'const [uploadedAvatarUri, setUploadedAvatarUri] = useState(\'\')',
    'setCreatedAgent(created);',
    'const saved = await persistAvatar(created, avatarFile);',
    'onCreated(saved);',
    "appResourceType: 'agent-avatar'",
    'appResourceId: agent.agentId',
    "scene: 'agent-avatar'",
    "source: 'enterprise-admin'",
    '`drive://spaces/${uploaded.spaceId}/nodes/${uploaded.nodeId}`',
    'let avatar = uploadedAvatarUri;',
    'setUploadedAvatarUri(avatar);',
    'config: { ...agent.config, avatar }',
    'expectedVersion: agent.version',
    "created === null ? { reason } : { key: 'avatarFailed' }",
    'onClick={() => onCreated(createdAgent)}',
  ]);
  const dialog = agentsPage.slice(agentsPage.indexOf('function CreateAgentDialog'));
  assert.equal((dialog.match(/await service\.create\(/gu) ?? []).length, 1);
  assert.match(dialog, /if \(created === null\) \{[\s\S]*?await service\.create\(/u);
  includesAll(dialog, [
    'disabled={createdAgent !== null}',
    'disabled={createdAgent !== null || loading || parents.length === 0}',
    'disabled={createdAgent !== null || parentId.length === 0}',
    'disabled={busy !== null || createdAgent !== null}',
  ]);
});

test('draft save and publish use optimistic concurrency versions', () => {
  includesAll(editorPage, [
    'service.update(agentId, { config, expectedVersion: agent.version })',
    "service.setStatus(agentId, 'active', saved.version)",
    'setAgent(saved);',
    'setConfig(saved.config);',
  ]);
  excludesAll(editorPage, ['expectedVersion: \'\'', 'service.update(agentId, { config })']);
});

test('archive and restore are recoverable commands, never deletion', () => {
  includesAll(agentsPage, [
    'service.archive(agent.agentId, agent.version)',
    'service.restore(agent.agentId, agent.version)',
    'messages.archiveHint',
    'messages.restoreHint',
  ]);
  excludesAll(agentsPage, ['.delete(', 'deleteAgent', 'removeAgent']);
});

test('list uses server pagination, debounced search, and abortable stale requests', () => {
  includesAll(agentsPage, [
    'useState(20)',
    '}, 220);',
    'const controller = new AbortController();',
    'controller.abort();',
    'void service.list(query)',
    'signal: controller.signal',
    'request !== requestRevision.current',
  ]);
  assert.doesNotMatch(agentsPage, /(?:result\?\.items|agents)\.slice\(/u);
  excludesAll(agentsPage, ['listAll', 'pageSize: 200']);
});

test('dialogs are centered, labelled, keyboard dismissible, and restore focus', () => {
  includesAll(agentsPage, [
    'className="ea-overlay ea-agents-overlay" role="presentation"',
    'role="dialog" aria-modal="true" aria-labelledby={titleId}',
    "event.key === 'Escape'",
    'initialFocusRef.current?.focus()',
    'previousFocus?.isConnected) previousFocus.focus()',
    "event.key !== 'Tab'",
    'event.target === event.currentTarget',
  ]);
  includesAll(styles, [
    '.ea-agents-overlay',
    '.ea-agents-create-dialog',
    'max-height: calc(100dvh - 10vh)',
    'overflow-y: auto',
  ]);
});

test('Drive avatar uploads carry ownership and persist the returned resource URI', () => {
  includesAll(editorPage, [
    "appResourceType: 'agent-avatar'",
    'appResourceId: agentId,',
    "scene: 'agent-avatar'",
    "source: 'enterprise-admin'",
    '`drive://spaces/${uploaded.spaceId}/nodes/${uploaded.nodeId}`',
    'config: { ...config, avatar }, expectedVersion: agent.version',
    "updateConfig('avatar', '')",
    'messages.avatarUnavailable',
  ]);
});

test('local ZIP upload is followed immediately by a versioned configuration save', () => {
  const packageUpload = readFileSync(new URL('../src/pages/AgentPackageUpload.tsx', import.meta.url), 'utf8');
  includesAll(packageUpload, [
    'onRegister(uploaded)',
    'isEnterpriseAgentArchiveFile(next)',
    'ENTERPRISE_AGENT_ARCHIVE_ACCEPT',
  ]);
  includesAll(editorPage, [
    'service.uploadLocalPackage(agent.agentId, file, undefined, onProgress)',
    'localPackage: uploaded',
    "setPackageNotice(true)",
  ]);
  includesAll(agentsPage, [
    'service.uploadLocalPackage(createdAgent?.agentId',
    'expectedVersion: createdAgent.version, localPackage: uploaded',
    "setStep('package')",
    'messages.packageUploadFinish',
    'messages.packageLater',
  ]);
});

test('preview uses real service sessions and never fabricates assistant text', () => {
  includesAll(editorPage, [
    'service.preview(agentId, content, nextSessionId, controller.signal)',
    'setSessionId(result.sessionId)',
    "role: 'assistant', content: result.text",
    'previewAbortRef.current?.abort()',
    'setSessionId(\'\')',
  ]);
  excludesAll(editorPage, ['本地预览回复', 'mockResponse', 'setTimeout(() => setPreviewMessages']);
});

test('all agent configuration fields and suggested prompt limits are editable', () => {
  includesAll(editorPage, [
    "updateConfig('name'", "updateConfig('description'", "updateConfig('categoryCode'", '{ ...current, avatar }',
    "updateConfig('model'", "updateConfig('systemPrompt'", "updateConfig('temperature'", "updateConfig('knowledgeBaseIds'",
    "updateConfig('toolIds'", "updateConfig('skillIds'", "updateConfig('welcomeMessage'", "updateConfig('suggestedPrompts'",
    "updateConfig('visibility'", "updateConfig('executionRoute'", "updateConfig('memoryEnabled'",
    "updateConfig('debugMode'", "updateConfig('jsonMode'", "updateAdvanced('webSearch'", "updateAdvanced('vectorMemory'",
    "updateAdvanced('longTermMemory'", "updateAdvanced('showSuggestedPrompts'", "updateAdvanced('maxTokens'",
    "updateConfig('coverImage'", "updateConfig('screenshots'", "updateConfig('tags'", "updateConfig('allowedRoleCodes'",
    "updateConfig('mcpServerKeys'", "updateConfig('knowledgeTopK'", "updateConfig('knowledgeMinScore'", "updateConfig('memorySpaceId'",
    'maxItems={12}', 'config.suggestedPrompts.length <= 12',
  ]);
  includesAll(editorPage, [
    'ENTERPRISE_LOCAL_AGENT_ENGINES.map',
    'agent.kind === \'local-execution\'',
    'LocalAgentEditorPage',
    'service.listCategories(controller.signal)',
  ]);
});

test('creation flow mirrors the owning console: engine for local agents, required leaf category, then the package step', () => {
  includesAll(agentsPage, [
    'ENTERPRISE_LOCAL_AGENT_ENGINES.map',
    'messages.engineLabel',
    "{ key: 'categoryRequired' }",
    'effectiveCategoryCode',
    "isLocal\n    ? 'local-execution'",
    'service.bulkSetStatus({',
    'messages.allStatuses',
    'messages.bulkEnableAll',
  ]);
});

test('editor pickers, preview seeding, and persist-before-preview are wired to injected catalogs', () => {
  includesAll(editorPage, [
    'catalogs?.listModels',
    'catalogs?.listKnowledgeBases',
    'catalogs?.listSkills',
    'catalogs?.listMcpServers',
    'catalogs?.listMemorySpaces',
    'CapabilityPickerModal',
    'seedPreview(config.welcomeMessage)',
    'sendPreviewContent(prompt)',
    'applyAgent(saved);',
  ]);
});

test('media tools view is an accessible tab switch over live directory data with unchanged-row protection', () => {
  includesAll(agentsPage, [
    'role="tablist"',
    'aria-label={messages.views}',
    'role="tab"',
    'aria-selected={view === id}',
    'aria-controls={`ea-agents-panel-${id}`}',
    "event.key === 'ArrowRight'",
    "event.key === 'ArrowLeft'",
    "event.key === 'Home'",
    "event.key === 'End'",
    'service.listMediaTools(controller.signal)',
    'service.updateMediaTool(tool.toolId, { enabled: mediaToolDraft(tool) })',
    'if (!mediaToolChanged(tool) || mediaToolSaving !== null) return;',
    'disabled={!mediaToolChanged(tool) || mediaToolSaving !== null}',
    "setMediaToolsNotice('mediaToolsSaved')",
    'messages.mediaToolsEmpty',
    'messages.mediaToolsLoadFailed',
    'key={tool.toolId}',
  ]);
  excludesAll(agentsPage, ['updateMediaTool(tool.toolId, { enabled: tool.enabled })']);
  includesAll(styles, [
    '.ea-agents-view[hidden]',
    '.ea-agents-media-tools-table',
    '.ea-agents-media-tool-toggle',
    '.ea-agents-audit-panel',
    '.ea-agents-audit-payload pre',
  ]);
});

test('agent audit events load a cursor page, escape the raw payload, and load more', () => {
  includesAll(editorPage, [
    'const AUDIT_EVENT_PAGE_SIZE = 20;',
    'service.listAuditEvents(agentId, { pageSize: AUDIT_EVENT_PAGE_SIZE, signal: controller.signal })',
    'service.listAuditEvents(agentId, { pageSize: AUDIT_EVENT_PAGE_SIZE, cursor: nextCursor })',
    'setNextCursor(page.nextCursor)',
    'messages.auditEventsLoadMore',
    'messages.auditEventsLoadFailed',
    'messages.auditEventsEmpty',
    'messages.auditEventPayload',
    '<pre>{event.payload}</pre>',
    'event.eventType',
    'event.severity',
    'dateTime={event.occurredAt}',
  ]);
  excludesAll(editorPage, ['dangerouslySetInnerHTML', 'JSON.parse(event.payload)']);
});

test('locale fragments have identical non-empty keys', () => {
  const fragmentPairs = [
    [agentsCommonZhCn, agentsCommonEnUs],
    [agentsListZhCn, agentsListEnUs],
    [agentsEditorZhCn, agentsEditorEnUs],
    [agentsMediaToolsZhCn, agentsMediaToolsEnUs],
    [agentsAuditZhCn, agentsAuditEnUs],
  ];
  for (const [zhCn, enUs] of fragmentPairs) {
    assert.deepEqual(Object.keys(enUs).sort(), Object.keys(zhCn).sort());
    for (const [key, value] of Object.entries(zhCn)) {
      assert.ok(value.trim().length > 0, `Empty zh-CN message: ${key}`);
      assert.ok(enUs[key].trim().length > 0, `Empty en-US message: ${key}`);
    }
  }
  assert.deepEqual(Object.keys(agentsEnUs).sort(), Object.keys(agentsZhCn).sort());
  const fragmentKeyCount = fragmentPairs.reduce((count, [zhCn]) => count + Object.keys(zhCn).length, 0);
  assert.equal(Object.keys(agentsZhCn).length, fragmentKeyCount, 'Fragments must not contain duplicate keys');
  for (const [key, value] of Object.entries(agentsZhCn)) {
    assert.ok(value.trim().length > 0, `Empty zh-CN message: ${key}`);
    assert.ok(agentsEnUs[key].trim().length > 0, `Empty en-US message: ${key}`);
  }
});

test('pages resolve the injected locale without browser or shell dependencies', () => {
  for (const locale of ['zh-CN', 'en-US']) {
    assert.deepEqual(readdirSync(new URL(`../src/i18n/${locale}/`, import.meta.url)).sort(), ['enterprise']);
    assert.deepEqual(readdirSync(new URL(`../src/i18n/${locale}/enterprise/agents/`, import.meta.url)).sort(), ['audit-events.ts', 'common.ts', 'conversation-logs', 'editor.ts', 'index.ts', 'list.ts', 'media-tools.ts']);
  }
  includesAll(agentsPage, [
    'readonly locale: AgentsLocale;',
    'AgentsPage({ locale, service, uploadPort, roleOptionsPort, onOpenEditor }: AgentsPageProps)',
    'const messages = messagesFor(locale);',
  ]);
  includesAll(editorPage, [
    'readonly locale: AgentsLocale;',
    'AgentEditorPage({ locale, service, agentId, uploadPort, roleOptionsPort, catalogs, onBack }: AgentEditorPageProps)',
    'const messages = messagesFor(locale);',
  ]);
  excludesAll(agentsPage + editorPage, ['navigator.language', 'ConsoleLocaleContext', 'enterprise-admin-pc-shell']);
  includesAll(agentsPage, [
    'agentIssueMessage(error, messages)',
    'setError({ reason })',
    'setCategoriesError({ reason })',
    'agentIssueMessage(formError, messages)',
  ]);
  includesAll(editorPage, [
    'agentIssueMessage(loadError, messages)',
    'agentIssueMessage(error, messages)',
    'agentIssueMessage(previewError, messages)',
    'configValidationErrorKey(config)',
    "useState<'duplicate' | 'limit' | null>",
  ]);
  excludesAll(agentsPage + editorPage, [
    '[categoryRevision, messages, service]',
    '[categoryCode, debouncedKeyword, messages,',
    '[agentId, messages, revision, service]',
  ]);
  assert.equal(messagesFor('zh-CN'), agentsZhCn);
  assert.equal(messagesFor('en-US'), agentsEnUs);
  assert.equal(agentsZhCn.locale, 'zh-CN');
  assert.equal(agentsEnUs.locale, 'en-US');
  assert.notEqual(agentsZhCn.title, agentsEnUs.title);
  assert.notEqual(agentsZhCn.editorTitle, agentsEnUs.editorTitle);
});

test('pages contain no untranslated Chinese or raw transport calls', () => {
  excludesAll(agentsPage + editorPage, [
    'fetch(', 'axios', 'XMLHttpRequest', 'Authorization', '/backend/v3/api',
    '@sdkwork/agents-backend-sdk', '@sdkwork/enterprise-admin-app-sdk',
  ]);
  assert.doesNotMatch(agentsPage + editorPage, /[\p{Script=Han}]/u);
  assert.doesNotMatch(agentsPage + editorPage, /\bany\b/u);
  excludesAll(agentsPage + editorPage, ['key={index}', 'key={agent.name}']);
  includesAll(agentsPage, ['key={agent.agentId}', 'key={category.id}']);
  includesAll(editorPage, ['key={message.id}', 'key={value}']);
});

test('package styles stay scoped, theme-aware, dense, and responsive', () => {
  includesAll(styles, [
    'var(--ea-surface)', 'var(--ea-line)', 'var(--ea-accent)', 'var(--ea-text)',
    '.ea-agents-editor-grid', 'grid-template-columns: minmax(240px, 0.85fr) minmax(390px, 1.5fr) minmax(300px, 1fr)',
    '@media (max-width: 900px)', '.ea-agents-table { min-width: 940px; }',
    '.ea-agents-media-tools-table { min-width: 860px; }',
  ]);
  excludesAll(styles, [':root', '.ea-app {', '.ea-sidebar {']);
  assert.doesNotMatch(styles, /(?:^|\n)\s*body\s*\{/u);
});
