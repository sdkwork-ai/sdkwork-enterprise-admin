// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { ExpertEditorPage, type ExpertEditorPageProps } from '../src/pages/ExpertEditorPage.tsx';
import type {
  EnterpriseAdminExpertsService,
  EnterpriseExpertEditorCatalogs,
  EnterpriseExpertEditorConfig,
  EnterpriseExpertEditorRecord,
} from '../src/services/enterpriseAdminExpertsService.ts';

const baseConfig: EnterpriseExpertEditorConfig = {
  name: '增长专家',
  description: '帮助团队制定增长策略',
  avatar: '',
  divisionCode: 'design',
  model: 'gpt-4o',
  systemPrompt: '你是企业增长专家。',
  temperature: 0.7,
  memoryEnabled: true,
  memorySpaceId: '',
  knowledgeBaseIds: [],
  knowledgeTopK: null,
  knowledgeMinScore: null,
  toolIds: [],
  skillIds: [],
  mcpServerKeys: [],
  voiceIds: [],
  welcomeMessage: '你好！我是增长专家，我们可以开始测试了。',
  suggestedPrompts: [],
  debugMode: false,
  jsonMode: false,
  executionRoute: 'in_process',
  allowedRoleCodes: [],
  advanced: {
    webSearch: false,
    vectorMemory: true,
    longTermMemory: false,
    showSuggestedPrompts: true,
    maxTokens: 4096,
  },
};

const baseRecord: EnterpriseExpertEditorRecord = {
  agentId: 'agent.expert.growth',
  slug: 'growth',
  kind: 'conversation',
  status: 'active',
  version: '3',
  categoryCode: 'expert-design',
  divisionCode: 'design',
  config: baseConfig,
};

const catalogs: EnterpriseExpertEditorCatalogs = {
  listModels: async () => [
    { id: 'gpt-4o', label: 'GPT-4o' },
    { id: 'gpt-4.1', label: 'GPT-4.1' },
  ],
  listMemorySpaces: async () => [{ id: 'space-1', label: '默认记忆' }],
  listKnowledgeBases: async () => [{ id: 'kb.one', label: '产品知识库' }],
  listSkills: async () => [{ id: 'skill.one', label: '增长技能' }],
  listMcpServers: async () => [{ id: 'mcp.one', label: '数据 MCP' }],
};

const originalScrollIntoView = HTMLElement.prototype.scrollIntoView;

beforeAll(() => {
  HTMLElement.prototype.scrollIntoView = vi.fn();
});

afterAll(() => {
  HTMLElement.prototype.scrollIntoView = originalScrollIntoView;
});

afterEach(cleanup);

function renderEditor(options: {
  readonly record?: EnterpriseExpertEditorRecord;
  readonly catalogs?: EnterpriseExpertEditorCatalogs;
  readonly locale?: ExpertEditorPageProps['locale'];
  readonly onBack?: () => void;
} = {}) {
  const record = options.record ?? baseRecord;
  const retrieveExpertEditor = vi.fn(async () => record);
  const updateExpertEditor = vi.fn(async (_agentId: string, command: { readonly config: EnterpriseExpertEditorConfig; readonly expectedVersion: string }) => ({
    ...record,
    version: String(Number(command.expectedVersion) + 1),
    config: command.config,
  }));
  const publishExpertEditor = vi.fn(async (agentId: string, expectedVersion: string) => ({
    ...record,
    agentId,
    version: String(Number(expectedVersion) + 1),
    status: 'active' as const,
  }));
  const previewExpert = vi.fn(async () => ({ sessionId: 'session-preview', text: '这是专家的回复。' }));
  const listDivisions = vi.fn(async () => [
    { code: 'expert-design', name: '设计', nameEn: 'Design', sortOrder: 10, expertCount: 1 },
    { code: 'expert-marketing', name: '市场', nameEn: 'Marketing', sortOrder: 20, expertCount: 1 },
  ]);
  const listMediaTools = vi.fn(async () => [{ id: 'tool.web', label: '联网搜索', description: '搜索网页' }]);
  const uploadExpertPackage = vi.fn(async () => ({
    kind: 'archive' as const,
    format: 'zip' as const,
    driveUri: 'drive://spaces/space-1/nodes/node-2',
    fileName: 'expert-v2.zip',
    sizeBytes: '2048',
    checksum: 'b'.repeat(64),
    version: '2.0.0',
    entrypoint: 'openclaw/manifest.json',
    installMode: 'extract' as const,
  }));
  const attachExpertPackage = vi.fn(async () => undefined);
  const service = {
    retrieveExpertEditor,
    updateExpertEditor,
    publishExpertEditor,
    previewExpert,
    listDivisions,
    listMediaTools,
    uploadExpertPackage,
    attachExpertPackage,
  } as unknown as EnterpriseAdminExpertsService;
  const onBack = options.onBack ?? vi.fn();
  render(
    <ExpertEditorPage
      service={service}
      locale={options.locale ?? 'zh-CN'}
      agentId={record.agentId}
      catalogs={options.catalogs ?? catalogs}
      onBack={onBack}
    />,
  );
  return {
    retrieveExpertEditor,
    updateExpertEditor,
    publishExpertEditor,
    previewExpert,
    listDivisions,
    listMediaTools,
    uploadExpertPackage,
    attachExpertPackage,
    onBack,
  };
}

describe('expert editor page', () => {
  it('renders the CloudRouter-aligned three-column expert settings surface', async () => {
    renderEditor();

    expect(await screen.findByRole('heading', { name: '人设与回复逻辑' })).toBeTruthy();
    const modal = screen.getByRole('dialog', { name: '专家设置' });
    expect(modal.hasAttribute('data-expert-editor-modal')).toBe(true);
    expect(screen.getByRole('button', { name: '模型与策略' })).toBeTruthy();
    expect(screen.getByRole('button', { name: '记忆与上下文' })).toBeTruthy();
    expect(screen.getByRole('button', { name: '扩展能力 (Plugins & Skills)' })).toBeTruthy();
    expect(screen.getByRole('button', { name: '高级配置' })).toBeTruthy();
    expect(screen.getByRole('button', { name: '对话体验配置' })).toBeTruthy();
    expect(screen.getByRole('heading', { name: '预览与调试' })).toBeTruthy();
    expect(screen.getByText('连续性长记忆')).toBeTruthy();
    expect(screen.getByText('开场白 (Welcome Message)')).toBeTruthy();
    expect(screen.getByText('预设快捷提问 (Starter Prompts)')).toBeTruthy();
    expect(screen.getByRole('button', { name: '保存草稿' })).toBeTruthy();
    expect(screen.getByRole('button', { name: '发布专家' })).toBeTruthy();
    expect(screen.getByDisplayValue('你是企业增长专家。')).toBeTruthy();
    expect((screen.getByRole('combobox') as HTMLSelectElement).value).toBe('gpt-4o');
    expect(screen.getByDisplayValue('你好！我是增长专家，我们可以开始测试了。')).toBeTruthy();
    expect(screen.getByText('0.7')).toBeTruthy();
    expect(screen.getAllByText('你好！我是增长专家，我们可以开始测试了。').length).toBeGreaterThan(0);
  });

  it('saves edited configuration with optimistic concurrency and publishes through the owning service', async () => {
    const { updateExpertEditor, publishExpertEditor, onBack } = renderEditor();
    await screen.findByRole('heading', { name: '人设与回复逻辑' });

    fireEvent.change(screen.getByDisplayValue('你是企业增长专家。'), { target: { value: '更新后的专家人设。' } });
    fireEvent.change(screen.getByRole('combobox'), { target: { value: 'gpt-4.1' } });
    expect(screen.getByText('有未保存的更改')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: '保存草稿' }));
    await waitFor(() => expect(updateExpertEditor).toHaveBeenCalledTimes(1));
    expect(updateExpertEditor).toHaveBeenCalledWith('agent.expert.growth', expect.objectContaining({
      expectedVersion: '3',
      config: expect.objectContaining({
        systemPrompt: '更新后的专家人设。',
        model: 'gpt-4.1',
      }),
    }));

    fireEvent.click(screen.getByRole('button', { name: '发布专家' }));
    await waitFor(() => expect(publishExpertEditor).toHaveBeenCalledTimes(1));
    expect(updateExpertEditor).toHaveBeenCalledTimes(2);
    expect(publishExpertEditor).toHaveBeenCalledWith('agent.expert.growth', '5');
    expect(onBack).toHaveBeenCalledTimes(1);
  });

  it('sends a real preview turn, saving dirty changes first, and renders the reply', async () => {
    const { updateExpertEditor, previewExpert } = renderEditor();
    await screen.findByRole('heading', { name: '人设与回复逻辑' });

    fireEvent.change(screen.getByDisplayValue('你是企业增长专家。'), { target: { value: '新的系统提示词。' } });
    fireEvent.change(screen.getByLabelText('发送测试消息...'), { target: { value: '帮我分析增长瓶颈' } });
    fireEvent.click(screen.getByRole('button', { name: '发送' }));

    await waitFor(() => expect(previewExpert).toHaveBeenCalledTimes(1));
    expect(updateExpertEditor).toHaveBeenCalledTimes(1);
    expect(previewExpert).toHaveBeenCalledWith('agent.expert.growth', '帮我分析增长瓶颈', undefined, expect.any(AbortSignal));
    expect(await screen.findByText('这是专家的回复。')).toBeTruthy();
    expect(screen.getByText('帮我分析增长瓶颈')).toBeTruthy();
  });

  it('edits basic information in a dialog and applies it to the editor draft', async () => {
    const { updateExpertEditor } = renderEditor();
    await screen.findByRole('heading', { name: '人设与回复逻辑' });

    fireEvent.click(screen.getByRole('button', { name: /增长专家/u }));
    const dialog = await screen.findByRole('dialog', { name: '编辑基本信息' });
    fireEvent.change(dialog.querySelector('input[placeholder]') as HTMLInputElement, { target: { value: '增长专家二号' } });
    fireEvent.click(dialog.querySelector('button[type="submit"]') as HTMLButtonElement);

    await waitFor(() => expect(screen.queryByRole('dialog', { name: '编辑基本信息' })).toBeNull());
    expect(screen.getAllByText('增长专家二号').length).toBeGreaterThan(0);
    fireEvent.click(screen.getByRole('button', { name: '保存草稿' }));
    await waitFor(() => expect(updateExpertEditor).toHaveBeenCalledTimes(1));
    expect(updateExpertEditor).toHaveBeenCalledWith('agent.expert.growth', expect.objectContaining({
      config: expect.objectContaining({ name: '增长专家二号' }),
    }));
  });

  it('shows the memory catalog failure warning and supports extension pickers', async () => {
    const failingCatalogs: EnterpriseExpertEditorCatalogs = {
      ...catalogs,
      listMemorySpaces: async () => {
        throw new Error('memory unavailable');
      },
    };
    renderEditor({ catalogs: failingCatalogs });
    await screen.findByRole('heading', { name: '人设与回复逻辑' });
    expect(await screen.findByText(/无法加载记忆列表/u)).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /扩展能力 \(Plugins & Skills\)/u }));
    expect(screen.getAllByText('Agent Skills').length).toBeGreaterThan(0);
    expect(screen.getAllByText('关联知识库').length).toBeGreaterThan(0);
  });

  it('adds a skill through the capability picker and persists it on save', async () => {
    const { updateExpertEditor } = renderEditor();
    await screen.findByRole('heading', { name: '人设与回复逻辑' });

    fireEvent.click(screen.getByRole('button', { name: /扩展能力 \(Plugins & Skills\)/u }));
    fireEvent.click(screen.getByRole('button', { name: '+ Agent Skills' }));
    const picker = await screen.findByRole('dialog', { name: 'Agent Skills' });
    expect(await screen.findByText('增长技能')).toBeTruthy();
    fireEvent.click(picker.querySelector('input[type="checkbox"]') as HTMLInputElement);
    fireEvent.click(picker.querySelector('button[type="submit"], .ea-drawer-footer .ea-button.is-primary') as HTMLButtonElement);
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Agent Skills' })).toBeNull());
    expect(screen.getByText('增长技能')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: '保存草稿' }));
    await waitFor(() => expect(updateExpertEditor).toHaveBeenCalledTimes(1));
    expect(updateExpertEditor).toHaveBeenCalledWith('agent.expert.growth', expect.objectContaining({
      config: expect.objectContaining({ skillIds: ['skill.one'] }),
    }));
  });

  it('edits a local-execution expert and uploads a new package version from the settings page', async () => {
    const localRecord: EnterpriseExpertEditorRecord = {
      ...baseRecord,
      agentId: 'agent.expert.local-growth',
      slug: 'local-growth',
      kind: 'local-execution',
      config: { ...baseConfig, executionRoute: 'host' },
      localPackage: {
        kind: 'archive',
        format: 'zip',
        archiveRef: 'archive.sdkwork.openclaw',
        driveUri: 'drive://spaces/space-1/nodes/node-1',
        fileName: 'local-growth.zip',
        sizeBytes: '1024',
        checksum: 'a'.repeat(64),
        version: '1.5.0',
        entrypoint: 'openclaw/manifest.json',
        installMode: 'extract',
      },
    };
    const { uploadExpertPackage, attachExpertPackage, retrieveExpertEditor } = renderEditor({ record: localRecord });
    expect(await screen.findByRole('heading', { name: '人设与回复逻辑' })).toBeTruthy();
    expect(screen.getByText('本地安装包')).toBeTruthy();
    expect(screen.getByText('版本 1.5.0')).toBeTruthy();
    expect(screen.getByText('入口 openclaw/manifest.json')).toBeTruthy();

    const input = screen.getByLabelText('上传新版本安装包') as HTMLInputElement;
    fireEvent.change(input, {
      target: { files: [new File(['zip-v2'], 'local-growth-v2.zip', { type: 'application/zip' })] },
    });
    await waitFor(() => expect(uploadExpertPackage).toHaveBeenCalledWith('agent.expert.local-growth', expect.any(File), expect.any(Function)));
    await waitFor(() => expect(attachExpertPackage).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(retrieveExpertEditor.mock.calls.length).toBeGreaterThanOrEqual(2));
  });

  it('renders the English editor copy for the en-US locale', async () => {
    renderEditor({ locale: 'en-US' });
    expect(await screen.findByRole('heading', { name: 'Persona and reply logic' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Model and strategy' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Memory and context' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Extended capabilities (Plugins & Skills)' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Advanced configuration' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Conversation experience' })).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Preview and debug' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Save draft' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Publish expert' })).toBeTruthy();
  });
});
