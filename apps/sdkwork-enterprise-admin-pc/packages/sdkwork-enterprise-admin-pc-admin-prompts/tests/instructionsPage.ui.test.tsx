// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { AdminInstructionsPage } from '../src/pages/AdminInstructionsPage.tsx';
import { instructionsEnUs } from '../src/i18n/en-US/enterprise/instructions/page.ts';
import { instructionsZhCn } from '../src/i18n/zh-CN/enterprise/instructions/page.ts';
import {
  EnterpriseAdminPromptsServiceError,
  type EnterpriseAdminPromptCreateCommand,
  type EnterpriseAdminPromptDefinition,
  type EnterpriseAdminPromptListQuery,
  type EnterpriseAdminPromptPage,
  type EnterpriseAdminPromptVersion,
  type EnterpriseAdminPromptsService,
} from '../src/services/enterpriseAdminPromptsService.ts';

const definition: EnterpriseAdminPromptDefinition = {
  id: 'prompt-1',
  promptKey: 'customer-support-0a1b2c3d',
  name: 'Customer support',
  description: 'Support reply policy',
  categoryId: 'cat-support',
  categoryCode: 'support',
  promptType: 'instruction',
  visibility: 'organization',
  status: 'active',
  tags: ['support'],
  latestVersionId: 'version-1',
  publishedVersionId: null,
  createdAt: '2026-11-28T09:00:00Z',
  updatedAt: '2026-11-28T10:00:00Z',
};

const draftVersion: EnterpriseAdminPromptVersion = {
  id: 'version-1',
  promptId: 'prompt-1',
  versionNo: '1',
  title: 'Customer support',
  content: 'Draft policy content.',
  lifecycleStatus: 'draft',
  reviewStatus: 'pending',
  publishedAt: null,
  createdAt: '2026-11-28T09:00:00Z',
  updatedAt: '2026-11-28T10:00:00Z',
};

const publishedVersion: EnterpriseAdminPromptVersion = {
  ...draftVersion,
  id: 'version-2',
  versionNo: '2',
  content: 'Published policy content.',
  lifecycleStatus: 'published',
  reviewStatus: 'approved',
  publishedAt: '2026-11-28T11:00:00Z',
};

function createFakeService(options: {
  readonly definitions?: readonly EnterpriseAdminPromptDefinition[];
} = {}) {
  const items = options.definitions ?? [definition];
  const listDefinitions = vi.fn(async (query: EnterpriseAdminPromptListQuery): Promise<EnterpriseAdminPromptPage> => ({
    items,
    total: items.length,
    page: query.page,
    pageSize: query.pageSize,
  }));
  const createDefinition = vi.fn(async (command: EnterpriseAdminPromptCreateCommand): Promise<EnterpriseAdminPromptDefinition> => ({
    ...definition,
    id: 'prompt-2',
    promptKey: 'new-instruction-0123abcd',
    name: command.name,
    latestVersionId: 'version-3',
  }));
  const listVersions = vi.fn(async (_definitionId: string): Promise<readonly EnterpriseAdminPromptVersion[]> => [draftVersion, publishedVersion]);
  const publishVersion = vi.fn(async (definitionId: string, versionId: string): Promise<EnterpriseAdminPromptVersion> => ({
    ...draftVersion,
    id: versionId,
    promptId: definitionId,
    lifecycleStatus: 'published',
    publishedAt: '2026-11-28T12:00:00Z',
  }));
  const listBindings = vi.fn(async (_definitionId: string) => []);
  const service: EnterpriseAdminPromptsService = {
    listDefinitions,
    createDefinition,
    listVersions,
    publishVersion,
    listBindings,
  };
  return { service, listDefinitions, createDefinition, listVersions, publishVersion };
}

afterEach(cleanup);

describe('admin instructions page', () => {
  it('renders definition rows from the injected service with server pagination', async () => {
    const fake = createFakeService();
    render(<AdminInstructionsPage service={fake.service} locale="en-US" />);

    expect(await screen.findByText(definition.name)).toBeTruthy();
    expect(screen.getByText(definition.promptKey)).toBeTruthy();
    expect(screen.getByText('support')).toBeTruthy();
    expect(fake.listDefinitions).toHaveBeenCalledTimes(1);
    expect(fake.listDefinitions).toHaveBeenCalledWith({ page: 1, pageSize: 20 });
  });

  it('renders the honest empty state when the server returns no definitions', async () => {
    const fake = createFakeService({ definitions: [] });
    render(<AdminInstructionsPage service={fake.service} locale="en-US" />);

    expect(await screen.findByText(instructionsEnUs.empty)).toBeTruthy();
    expect(screen.getByText(instructionsEnUs.emptyHint)).toBeTruthy();
  });

  it('surfaces a failed load and retries through the service', async () => {
    const fake = createFakeService();
    fake.listDefinitions.mockRejectedValueOnce(new EnterpriseAdminPromptsServiceError('SERVER_FAILED', 'down', null));
    render(<AdminInstructionsPage service={fake.service} locale="en-US" />);

    expect(await screen.findByRole('alert')).toHaveProperty('textContent', expect.stringContaining(instructionsEnUs.serverFailed));
    fireEvent.click(screen.getAllByRole('button', { name: instructionsEnUs.retry })[0]!);

    expect(await screen.findByText(definition.name)).toBeTruthy();
    expect(fake.listDefinitions).toHaveBeenCalledTimes(2);
  });

  it('searches with a debounced server query', async () => {
    const fake = createFakeService();
    render(<AdminInstructionsPage service={fake.service} locale="en-US" />);
    await screen.findByText(definition.name);

    fireEvent.change(screen.getByRole('textbox', { name: instructionsEnUs.search }), { target: { value: 'policy' } });

    await waitFor(() => {
      expect(fake.listDefinitions).toHaveBeenLastCalledWith({ page: 1, pageSize: 20, keyword: 'policy' });
    });
  });

  it('submits the create dialog through the service and confirms success', async () => {
    const fake = createFakeService();
    render(<AdminInstructionsPage service={fake.service} locale="en-US" />);
    await screen.findByText(definition.name);

    fireEvent.click(screen.getByRole('button', { name: new RegExp(instructionsEnUs.create) }));
    const dialog = await screen.findByRole('dialog', { name: instructionsEnUs.createTitle });
    fireEvent.change(screen.getByRole('textbox', { name: new RegExp(`^${instructionsEnUs.name}`) }), { target: { value: '  Reply policy  ' } });
    fireEvent.change(screen.getByRole('textbox', { name: new RegExp(`^${instructionsEnUs.contentLabel}`) }), { target: { value: 'Answer with the approved policy.' } });
    fireEvent.click(dialog.querySelector('button[type="submit"]') as HTMLButtonElement);

    await waitFor(() => {
      expect(fake.createDefinition).toHaveBeenCalledWith({
        name: 'Reply policy',
        content: 'Answer with the approved policy.',
      });
    });
    expect(await screen.findByText(instructionsEnUs.createdSuccess)).toBeTruthy();
    expect(screen.queryByRole('dialog', { name: instructionsEnUs.createTitle })).toBeNull();
  });

  it('validates required create fields before calling the service', async () => {
    const fake = createFakeService();
    render(<AdminInstructionsPage service={fake.service} locale="en-US" />);
    await screen.findByText(definition.name);

    fireEvent.click(screen.getByRole('button', { name: new RegExp(instructionsEnUs.create) }));
    const dialog = await screen.findByRole('dialog', { name: instructionsEnUs.createTitle });
    fireEvent.click(dialog.querySelector('button[type="submit"]') as HTMLButtonElement);

    expect(await screen.findByText(instructionsEnUs.nameRequired)).toBeTruthy();
    expect(fake.createDefinition).not.toHaveBeenCalled();
  });

  it('opens the detail drawer with the latest content and publishes a draft version', async () => {
    const fake = createFakeService();
    render(<AdminInstructionsPage service={fake.service} locale="en-US" />);
    await screen.findByText(definition.name);

    fireEvent.click(screen.getByRole('button', { name: instructionsEnUs.open }));
    const drawer = await screen.findByRole('dialog', { name: definition.name });
    expect(await screen.findByText(instructionsEnUs.versionsTitle)).toBeTruthy();
    expect(await screen.findByText(draftVersion.content)).toBeTruthy();
    expect(fake.listVersions).toHaveBeenCalledWith(definition.id);

    const publishButtons = [...drawer.querySelectorAll('tbody button')] as HTMLButtonElement[];
    const enabled = publishButtons.filter((button) => !button.disabled);
    expect(enabled.length).toBe(1);
    fireEvent.click(enabled[0]!);

    await waitFor(() => {
      expect(fake.publishVersion).toHaveBeenCalledWith(definition.id, draftVersion.id);
    });
    expect(await screen.findByText(instructionsEnUs.publishSuccess)).toBeTruthy();
  });

  it('renders localized copy for the zh-CN locale', async () => {
    const fake = createFakeService();
    render(<AdminInstructionsPage service={fake.service} locale="zh-CN" />);

    expect(await screen.findByText(instructionsZhCn.title)).toBeTruthy();
    expect(screen.getByPlaceholderText(instructionsZhCn.searchPlaceholder)).toBeTruthy();
    expect(screen.getAllByText(instructionsZhCn.records.replace('{total}', '1')).length).toBeGreaterThan(0);
  });
});
