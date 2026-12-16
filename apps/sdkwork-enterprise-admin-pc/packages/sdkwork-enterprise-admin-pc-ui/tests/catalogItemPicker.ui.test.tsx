// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  CatalogItemField,
  CatalogItemPickerDialog,
  createCatalogItemPickerLabels,
  type CatalogItemPickerItem,
} from '../src/index.ts';

const HOST_LABELS = {
  'en-US': {
    searchPlaceholder: 'Search plugins by name or key',
    loading: 'Loading plugins…',
    loadFailed: 'Plugin options failed to load.',
    noCandidates: 'No plugins are available to select.',
    requiredSelection: 'Select a plugin.',
  },
  'zh-CN': {
    searchPlaceholder: '搜索插件名称或标识',
    loading: '正在加载插件…',
    loadFailed: '插件选项加载失败。',
    noCandidates: '暂无可选择的插件。',
    requiredSelection: '请选择一个插件。',
  },
} as const;

const ITEMS: readonly CatalogItemPickerItem[] = [
  { key: 'workflow-assistant', name: 'Workflow assistant', description: '工作流助手', searchText: 'Workflow assistant 工作流助手' },
  { key: 'doc-helper', name: 'Doc helper', description: 'doc-helper' },
  { key: 'taken-plugin', name: 'Taken plugin', description: 'taken-plugin', disabled: true, disabledLabel: 'Already added' },
];

function Harness({ locale, onConfirmSpy }: {
  readonly locale: 'en-US' | 'zh-CN';
  readonly onConfirmSpy?: (keys: readonly string[]) => void;
}) {
  const [open, setOpen] = useState(false);
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const labels = createCatalogItemPickerLabels(locale, HOST_LABELS[locale]);
  const selected = ITEMS.find((item) => item.key === selectedKey) ?? null;
  return (
    <>
      <CatalogItemField
        label={locale === 'zh-CN' ? '成员插件' : 'Member plugin'}
        item={selected}
        selectLabel={locale === 'zh-CN' ? '选择插件' : 'Select plugin'}
        changeLabel={locale === 'zh-CN' ? '更换插件' : 'Change plugin'}
        emptyLabel={locale === 'zh-CN' ? '尚未选择插件' : 'No plugin selected'}
        onOpen={() => setOpen(true)}
      />
      {open ? (
        <CatalogItemPickerDialog
          title={locale === 'zh-CN' ? '选择插件' : 'Select plugin'}
          items={ITEMS}
          labels={labels}
          {...(selectedKey === null ? {} : { initialSelectedKeys: [selectedKey] })}
          onClose={() => setOpen(false)}
          onConfirm={(keys) => {
            setOpen(false);
            setSelectedKey(keys[0] ?? null);
            onConfirmSpy?.(keys);
          }}
        />
      ) : null}
    </>
  );
}

afterEach(cleanup);

describe('shared CatalogItemField + CatalogItemPickerDialog', () => {
  it('shows the localized empty state and picks an item through the popup (zh-CN)', async () => {
    const onConfirmSpy = vi.fn<(keys: readonly string[]) => void>();
    render(<Harness locale="zh-CN" onConfirmSpy={onConfirmSpy} />);

    expect(screen.getByText('尚未选择插件')).toBeTruthy();
    expect(screen.queryByRole('dialog')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: '选择插件' }));
    const picker = await screen.findByRole('dialog', { name: '选择插件' });
    // Chrome comes from the zh-CN catalog: search placeholder and summary.
    fireEvent.change(within(picker).getByLabelText('搜索插件名称或标识'), { target: { value: '工作流' } });
    expect(within(picker).getByText('Workflow assistant')).toBeTruthy();
    expect(within(picker).queryByText('Doc helper')).toBeNull();
    fireEvent.click(within(picker).getByLabelText(/Workflow assistant/u));
    expect(within(picker).getByText('已选 1 个')).toBeTruthy();
    fireEvent.click(within(picker).getByRole('button', { name: '确定' }));

    expect(onConfirmSpy).toHaveBeenCalledWith(['workflow-assistant']);
    expect(screen.getByText('Workflow assistant')).toBeTruthy();
    expect(screen.getByRole('button', { name: '更换插件' })).toBeTruthy();
  });

  it('discards the draft on Cancel and keeps disabled rows unavailable (en-US)', async () => {
    render(<Harness locale="en-US" />);

    fireEvent.click(screen.getByRole('button', { name: 'Select plugin' }));
    const picker = await screen.findByRole('dialog', { name: 'Select plugin' });
    expect(within(picker).getByText('Already added')).toBeTruthy();
    fireEvent.click(within(picker).getByLabelText(/Doc helper/u));
    fireEvent.click(within(picker).getByRole('button', { name: 'Cancel' }));

    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.getByText('No plugin selected')).toBeTruthy();
  });

  it('shows the load failure with a retry action in the popup locale', async () => {
    const onRetry = vi.fn();
    const labels = createCatalogItemPickerLabels('zh-CN', HOST_LABELS['zh-CN']);
    render(
      <CatalogItemPickerDialog
        title="选择插件"
        items={null}
        labels={labels}
        loadError="boom"
        onRetry={onRetry}
        onClose={() => {}}
        onConfirm={() => {}}
      />,
    );

    expect(await screen.findByText(/插件选项加载失败。 boom/u)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: '重试' }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });
});
