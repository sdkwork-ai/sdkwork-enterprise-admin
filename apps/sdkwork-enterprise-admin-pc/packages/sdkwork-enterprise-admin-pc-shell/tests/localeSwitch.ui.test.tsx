import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { setConsoleLocale, type ConsolePort } from '@sdkwork/enterprise-admin-pc-core';
import { CollectionPage } from '../src/components/CollectionPage';
import { ConsoleLocaleProvider } from '../src/components/ConsoleLocaleContext';
import { getConsoleCollection } from '../src/data/collectionDefinitions';

function createPort(): ConsolePort {
  return {
    list: vi.fn().mockResolvedValue({ items: [], total: 0, page: 1, pageSize: 8 }),
    create: vi.fn(),
    update: vi.fn(),
    remove: vi.fn(),
    readSettings: vi.fn(),
    saveSettings: vi.fn(),
  };
}

afterEach(() => {
  cleanup();
  setConsoleLocale('en-US');
});

describe('collection locale switching', () => {
  it('keeps the open drawer, filters, and unsaved input while translating the page', async () => {
    setConsoleLocale('en-US');
    render(
      <ConsoleLocaleProvider>
        <CollectionPage definition={getConsoleCollection('models', 'en-US')} port={createPort()} />
      </ConsoleLocaleProvider>,
    );

    fireEvent.click(await screen.findByRole('button', { name: 'Add custom model' }));
    const nameInput = screen.getByLabelText(/^Name/);
    fireEvent.change(nameInput, { target: { value: 'Unsaved model' } });
    const searchInput = screen.getByLabelText('Search model');
    fireEvent.change(searchInput, { target: { value: 'pending query' } });
    const drawer = screen.getByRole('dialog');

    act(() => setConsoleLocale('zh-CN'));

    await waitFor(() => expect(screen.getByRole('dialog')).toBe(drawer));
    expect(screen.getByRole('heading', { name: '模型管理' })).toBeTruthy();
    expect(screen.getByLabelText(/^名称/)).toBe(nameInput);
    expect(screen.getByDisplayValue('Unsaved model')).toBe(nameInput);
    expect(screen.getByLabelText('搜索模型')).toBe(searchInput);
    expect(screen.getByDisplayValue('pending query')).toBe(searchInput);
  });
});
