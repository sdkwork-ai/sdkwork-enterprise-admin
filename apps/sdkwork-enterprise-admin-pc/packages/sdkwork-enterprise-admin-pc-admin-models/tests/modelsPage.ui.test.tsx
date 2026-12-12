// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type {
  EnterpriseAdminModel,
  EnterpriseAdminModelCreateCommand,
  EnterpriseAdminModelCreateType,
  EnterpriseAdminModelUpdateCommand,
  EnterpriseAdminModelVendor,
  EnterpriseAdminModelsListQuery,
  EnterpriseAdminModelsPage,
  EnterpriseAdminModelsService,
} from '../src/services/enterpriseAdminModelsService.ts';
import { EnterpriseAdminModelsServiceError } from '../src/services/enterpriseAdminModelsService.ts';
import { AdminModelsPage } from '../src/pages/AdminModelsPage.tsx';

const vendor: EnterpriseAdminModelVendor = {
  id: '1',
  vendorCode: 'openai',
  name: 'OpenAI',
  status: 'active',
  color: 'bg-emerald-700',
  description: 'OpenAI models',
  supportedProtocols: ['openai'],
  modelCount: 12,
};

const model: EnterpriseAdminModel = {
  id: '11',
  vendorId: '1',
  vendorCode: 'openai',
  model: 'gpt-4o-mini',
  name: 'gpt-4o-mini',
  displayName: 'GPT-4o mini',
  type: 'chat',
  status: 'active',
  contextTokens: 128000,
  maxOutputTokens: 16384,
  description: 'Fast general chat model',
  apiFormat: 'openai',
  capabilityIntro: null,
  supportsStreaming: true,
  supportsTools: true,
  supportsJsonSchema: false,
  regionPrices: [],
  calls: 42,
};

function pageOf(items: readonly EnterpriseAdminModel[] = [model]): EnterpriseAdminModelsPage {
  return { items, total: items.length, page: 1, pageSize: 20 };
}

/**
 * Mirror the published read contract: the admin read label enum has no
 * dedicated rerank/moderation values, so those capabilities read back as their
 * family label.
 */
function readTypeForCreateType(type: EnterpriseAdminModelCreateType): EnterpriseAdminModel['type'] {
  switch (type) {
    case 'rerank':
      return 'embedding';
    case 'moderation':
      return 'chat';
    default:
      return type;
  }
}

function createService(overrides: Partial<EnterpriseAdminModelsService> = {}): EnterpriseAdminModelsService {
  const service: EnterpriseAdminModelsService = {
    listModels: vi.fn(async (_query: EnterpriseAdminModelsListQuery): Promise<EnterpriseAdminModelsPage> => pageOf()),
    listVendors: vi.fn(async (): Promise<readonly EnterpriseAdminModelVendor[]> => [vendor]),
    createModel: vi.fn(async (command: EnterpriseAdminModelCreateCommand): Promise<EnterpriseAdminModel> => ({
      ...model,
      id: '12',
      displayName: command.displayName,
      vendorId: command.vendorId,
      model: command.model,
      type: readTypeForCreateType(command.type),
    })),
    updateModel: vi.fn(async (modelId: string, command: EnterpriseAdminModelUpdateCommand): Promise<EnterpriseAdminModel> => ({
      ...model,
      id: modelId,
      displayName: command.displayName ?? model.displayName,
      description: command.description ?? model.description,
      status: command.status ?? model.status,
    })),
    deleteModel: vi.fn(async (_modelId: string): Promise<void> => undefined),
  };
  return { ...service, ...overrides };
}

afterEach(cleanup);

describe('admin models page', () => {
  it('renders the loading state and then the live catalog rows', async () => {
    const listModels = vi.fn(async (_query: EnterpriseAdminModelsListQuery): Promise<EnterpriseAdminModelsPage> => pageOf());
    const service = createService({ listModels });
    render(<AdminModelsPage service={service} locale="en-US" />);

    expect(screen.getByText('Loading models…')).toBeTruthy();
    expect(await screen.findByRole('button', { name: 'GPT-4o mini' })).toBeTruthy();
    expect(await screen.findByText('OpenAI')).toBeTruthy();
    expect(screen.getByText('Chat')).toBeTruthy();
    expect(screen.getByText('Active')).toBeTruthy();
    expect(screen.getByText('128,000')).toBeTruthy();
    expect(listModels).toHaveBeenCalledTimes(1);
    expect(listModels).toHaveBeenCalledWith(expect.objectContaining({ page: 1, pageSize: 20 }));
  });

  it('debounces search keywords before requesting a filtered page', async () => {
    const listModels = vi.fn(async (_query: EnterpriseAdminModelsListQuery): Promise<EnterpriseAdminModelsPage> => pageOf());
    const service = createService({ listModels });
    render(<AdminModelsPage service={service} locale="en-US" />);
    await screen.findByRole('button', { name: 'GPT-4o mini' });
    listModels.mockClear();

    fireEvent.change(screen.getByLabelText('Search models by name or identifier'), { target: { value: 'gpt-4o' } });
    expect(listModels).not.toHaveBeenCalled();

    await waitFor(() => expect(listModels).toHaveBeenCalledWith(expect.objectContaining({
      page: 1,
      pageSize: 20,
      keyword: 'gpt-4o',
    })));
  });

  it('submits the create dialog with the expected catalog command', async () => {
    const service = createService();
    render(<AdminModelsPage service={service} locale="en-US" />);
    await screen.findByRole('button', { name: 'GPT-4o mini' });
    fireEvent.click(screen.getByRole('button', { name: '+ Add model' }));

    const dialog = await screen.findByRole('dialog');
    const createdDialog = within(dialog);
    await createdDialog.findByRole('option', { name: 'OpenAI' });
    fireEvent.change(createdDialog.getByLabelText(/Display name/u), { target: { value: 'GPT-4o' } });
    fireEvent.change(createdDialog.getByLabelText(/Model identifier/u), { target: { value: 'gpt-4o' } });
    fireEvent.change(createdDialog.getByLabelText(/Context tokens/u), { target: { value: '128000' } });
    fireEvent.change(createdDialog.getByLabelText(/Description/u), { target: { value: 'Flagship model' } });
    fireEvent.click(createdDialog.getByRole('button', { name: 'Add model' }));

    await waitFor(() => expect(service.createModel).toHaveBeenCalledWith({
      vendorId: '1',
      model: 'gpt-4o',
      displayName: 'GPT-4o',
      type: 'chat',
      contextTokens: '128000',
      description: 'Flagship model',
    }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('renders the honest empty catalog state instead of a fabricated row', async () => {
    const service = createService({ listModels: vi.fn(async (): Promise<EnterpriseAdminModelsPage> => pageOf([])) });
    render(<AdminModelsPage service={service} locale="en-US" />);

    expect(await screen.findByText('No models yet')).toBeTruthy();
    expect(screen.getByText('Add the first enterprise model to start maintaining the catalog.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'GPT-4o mini' })).toBeNull();
  });

  it('blocks the create dialog on missing required fields before calling the service', async () => {
    const service = createService({ listModels: vi.fn(async (): Promise<EnterpriseAdminModelsPage> => pageOf([])) });
    render(<AdminModelsPage service={service} locale="en-US" />);
    await screen.findByText('No models yet');
    fireEvent.click(screen.getByRole('button', { name: '+ Add model' }));

    const dialog = await screen.findByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Add model' }));

    expect(await within(dialog).findByText('Enter a display name.')).toBeTruthy();
    fireEvent.change(within(dialog).getByLabelText(/Display name/u), { target: { value: 'GPT-4o' } });
    fireEvent.change(within(dialog).getByLabelText(/Model identifier/u), { target: { value: 'gpt-4o' } });
    fireEvent.change(within(dialog).getByLabelText(/Context tokens/u), { target: { value: 'not-a-number' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Add model' }));

    expect(await within(dialog).findByText('Context tokens must be a positive integer.')).toBeTruthy();
    expect(service.createModel).not.toHaveBeenCalled();
  });

  it('shows the failure state and retries the catalog request', async () => {
    const listModels = vi.fn()
      .mockRejectedValueOnce(new EnterpriseAdminModelsServiceError('SERVER_FAILED', 'catalog unavailable', undefined))
      .mockResolvedValue(pageOf());
    const service = createService({ listModels });
    render(<AdminModelsPage service={service} locale="en-US" />);

    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toContain('The model service is temporarily unavailable. Please try again.');
    const reload = screen.getAllByRole('button', { name: 'Reload' })[0];
    expect(reload).toBeTruthy();
    if (reload !== undefined) fireEvent.click(reload);

    expect(await screen.findByRole('button', { name: 'GPT-4o mini' })).toBeTruthy();
    expect(listModels).toHaveBeenCalledTimes(2);
  });

  it('confirms deletion through the service before refreshing the catalog', async () => {
    const service = createService();
    render(<AdminModelsPage service={service} locale="en-US" />);
    await screen.findByRole('button', { name: 'GPT-4o mini' });

    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
    const dialog = await screen.findByRole('alertdialog');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Delete model' }));

    await waitFor(() => expect(service.deleteModel).toHaveBeenCalledWith('11'));
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
    await waitFor(() => expect(service.listModels).toHaveBeenCalledTimes(2));
  });

  it('edits a model through the dialog and refreshes the catalog', async () => {
    const service = createService();
    render(<AdminModelsPage service={service} locale="en-US" />);
    await screen.findByRole('button', { name: 'GPT-4o mini' });

    const row = screen.getByRole('button', { name: 'GPT-4o mini' }).closest('tr');
    expect(row).not.toBeNull();
    if (row !== null) fireEvent.click(within(row).getByRole('button', { name: 'Edit' }));

    const dialog = await screen.findByRole('dialog');
    fireEvent.change(within(dialog).getByLabelText(/Display name/u), { target: { value: 'GPT-4o mini v2' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(service.updateModel).toHaveBeenCalledWith('11', {
      displayName: 'GPT-4o mini v2',
      description: 'Fast general chat model',
      status: 'active',
    }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('offers every creatable model type in the add-model dialog', async () => {
    const service = createService();
    render(<AdminModelsPage service={service} locale="en-US" />);
    await screen.findByRole('button', { name: 'GPT-4o mini' });
    fireEvent.click(screen.getByRole('button', { name: '+ Add model' }));

    const dialog = await screen.findByRole('dialog');
    const select = within(dialog).getByLabelText(/Model type/u) as HTMLSelectElement;
    const offered = [...select.options].map((option) => option.textContent);
    expect(offered).toEqual([
      'Select a model type',
      'Chat',
      'Image',
      'Embedding',
      'Audio',
      'Video',
      'Rerank',
      'Moderation',
    ]);
  });

  it('creates a rerank model with the generated wire type', async () => {
    const service = createService();
    render(<AdminModelsPage service={service} locale="en-US" />);
    await screen.findByRole('button', { name: 'GPT-4o mini' });
    fireEvent.click(screen.getByRole('button', { name: '+ Add model' }));

    const dialog = await screen.findByRole('dialog');
    const createdDialog = within(dialog);
    await createdDialog.findByRole('option', { name: 'OpenAI' });
    fireEvent.change(createdDialog.getByLabelText(/Display name/u), { target: { value: 'BGE reranker' } });
    fireEvent.change(createdDialog.getByLabelText(/Model identifier/u), { target: { value: 'bge-reranker' } });
    fireEvent.change(createdDialog.getByLabelText(/Model type/u), { target: { value: 'rerank' } });
    fireEvent.change(createdDialog.getByLabelText(/Context tokens/u), { target: { value: '8192' } });
    fireEvent.click(createdDialog.getByRole('button', { name: 'Add model' }));

    await waitFor(() => expect(service.createModel).toHaveBeenCalledWith({
      vendorId: '1',
      model: 'bge-reranker',
      displayName: 'BGE reranker',
      type: 'rerank',
      contextTokens: '8192',
    }));
  });

  it('edits a model type only when the operator changes it', async () => {
    const service = createService();
    render(<AdminModelsPage service={service} locale="en-US" />);
    await screen.findByRole('button', { name: 'GPT-4o mini' });

    const row = screen.getByRole('button', { name: 'GPT-4o mini' }).closest('tr');
    expect(row).not.toBeNull();
    if (row !== null) fireEvent.click(within(row).getByRole('button', { name: 'Edit' }));

    const dialog = await screen.findByRole('dialog');
    fireEvent.change(within(dialog).getByLabelText(/Model type/u), { target: { value: 'moderation' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save' }));

    await waitFor(() => expect(service.updateModel).toHaveBeenCalledWith('11', expect.objectContaining({
      displayName: 'GPT-4o mini',
      description: 'Fast general chat model',
      status: 'active',
      type: 'moderation',
    })));
  });
});
