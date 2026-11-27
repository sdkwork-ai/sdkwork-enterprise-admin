export type WorkspaceSectionId = 'overview' | 'components' | 'files';

export interface WorkspaceNavigationItem {
  readonly id: WorkspaceSectionId;
  readonly label: string;
  readonly description: string;
}

export const workspaceNavigation: readonly WorkspaceNavigationItem[] = [
  { id: 'overview', label: 'Overview', description: 'Runtime and workspace summary' },
  { id: 'components', label: 'Components', description: 'Integrated SDKWork capabilities' },
  { id: 'files', label: 'Files', description: 'Drive-backed attachment uploads' },
];

export function isWorkspaceSectionId(value: string): value is WorkspaceSectionId {
  return workspaceNavigation.some((item) => item.id === value);
}
