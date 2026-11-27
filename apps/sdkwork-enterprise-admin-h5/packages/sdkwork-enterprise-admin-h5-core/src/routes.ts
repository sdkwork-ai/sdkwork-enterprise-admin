export interface H5RouteContribution {
  readonly id: string;
  readonly path: string;
  readonly titleKey: string;
  readonly permissionHint?: string;
  readonly tab: 'overview' | 'components' | 'files';
}

export const ENTERPRISE_ADMIN_H5_ROUTES: readonly H5RouteContribution[] = [
  {
    id: 'h5.enterprise.admin.overview',
    path: '/overview',
    titleKey: 'enterprise.admin.h5.overview.title',
    tab: 'overview',
  },
  {
    id: 'h5.enterprise.admin.components',
    path: '/components',
    titleKey: 'enterprise.admin.h5.components.title',
    tab: 'components',
  },
  {
    id: 'h5.enterprise.admin.files',
    path: '/files',
    titleKey: 'enterprise.admin.h5.files.title',
    tab: 'files',
  },
] as const;
