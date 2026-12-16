// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { DrivePickerPort, DrivePickerSelection } from '@sdkwork/enterprise-admin-pc-core';
import { createDriveUriFieldLabels, DriveUriField } from '../src/index.ts';

const CHECKSUM = 'a'.repeat(64);

const fakePort: DrivePickerPort = {
  listSpaces: vi.fn(async () => [{ id: 'space-1', displayName: 'Team space' }]),
  listNodes: vi.fn(async (_spaceId: string, parentNodeId: string | null) => parentNodeId === null
    ? [
        { id: 'folder-1', spaceId: 'space-1', parentNodeId: null, name: 'Packages', kind: 'folder' as const },
        { id: 'archive-1', spaceId: 'space-1', parentNodeId: null, name: 'plugin.zip', kind: 'file' as const, sizeBytes: '2048' },
      ]
    : [
        { id: 'inner-1', spaceId: 'space-1', parentNodeId: 'folder-1', name: 'inner.zip', kind: 'file' as const, sizeBytes: '512' },
      ]),
  readNodeChecksum: vi.fn(async (nodeId: string) => nodeId === 'archive-1'
    ? { checksumSha256: CHECKSUM, sizeBytes: '2048' }
    : null),
};

function Harness({ locale, kind, initialValue = '', initialName, withPort = true, onChange }: {
  readonly locale: string;
  readonly kind: 'file' | 'folder';
  readonly initialValue?: string;
  readonly initialName?: string;
  readonly withPort?: boolean;
  readonly onChange?: (selection: DrivePickerSelection | null) => void;
}) {
  const [value, setValue] = useState(initialValue);
  const [name, setName] = useState<string | null>(initialName ?? null);
  const labels = createDriveUriFieldLabels(locale, {
    label: locale === 'zh-CN' ? '云盘地址' : 'Drive URI',
    hint: locale === 'zh-CN' ? '从云盘目录中选择。' : 'Pick from the Drive directory.',
  });
  return (
    <DriveUriField
      labels={labels}
      kind={kind}
      value={value}
      nodeName={name}
      required
      {...(withPort ? { pickerPort: fakePort } : {})}
      onChange={(selection) => {
        setValue(selection?.uri ?? '');
        setName(selection?.name ?? null);
        onChange?.(selection);
      }}
    />
  );
}

afterEach(cleanup);

describe('shared DriveUriField', () => {
  it('picks a file through the popup and enriches checksum and size', async () => {
    const onChange = vi.fn<(selection: DrivePickerSelection | null) => void>();
    render(<Harness locale="zh-CN" kind="file" onChange={onChange} />);

    fireEvent.click(screen.getByRole('button', { name: '选择文件' }));
    const picker = await screen.findByRole('dialog', { name: '选择云盘文件' });
    fireEvent.click(await within(picker).findByRole('button', { name: /plugin\.zip/u }));
    fireEvent.click(within(picker).getByRole('button', { name: '确定' }));

    await waitFor(() => expect(onChange).toHaveBeenCalledWith(expect.objectContaining({
      uri: 'drive://spaces/space-1/nodes/archive-1',
      name: 'plugin.zip',
      kind: 'file',
      checksumSha256: CHECKSUM,
      sizeBytes: '2048',
    })));
    expect(await screen.findByText('plugin.zip')).toBeTruthy();
  });

  it('navigates folders and confirms the current folder in folder kind', async () => {
    const onChange = vi.fn<(selection: DrivePickerSelection | null) => void>();
    render(<Harness locale="en-US" kind="folder" onChange={onChange} />);

    fireEvent.click(screen.getByRole('button', { name: 'Select folder' }));
    const picker = await screen.findByRole('dialog', { name: 'Select a Drive folder' });
    fireEvent.click(await within(picker).findByRole('button', { name: /Packages/u }));
    // Files inside the folder are not selectable in folder kind.
    expect(await within(picker).findByRole('button', { name: /inner\.zip/u })).toBeTruthy();
    fireEvent.click(within(picker).getByRole('button', { name: 'Use this folder' }));

    expect(onChange).toHaveBeenCalledWith(expect.objectContaining({
      uri: 'drive://spaces/space-1/nodes/folder-1',
      name: 'Packages',
      kind: 'folder',
    }));
  });

  it('clears the selection through the chip action', async () => {
    const onChange = vi.fn<(selection: DrivePickerSelection | null) => void>();
    render(
      <Harness
        locale="en-US"
        kind="file"
        initialValue="drive://spaces/space-1/nodes/archive-1"
        initialName="plugin.zip"
        onChange={onChange}
      />,
    );

    expect(await screen.findByText('plugin.zip')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Clear selection' }));
    expect(onChange).toHaveBeenCalledWith(null);
    expect(screen.getByRole('button', { name: 'Select file' })).toBeTruthy();
  });

  it('fails closed without a picker port', () => {
    render(<Harness locale="en-US" kind="file" withPort={false} />);
    expect((screen.getByRole('button', { name: 'Select file' }) as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByText('No Drive directory is available in this composition.')).toBeTruthy();
  });
});
