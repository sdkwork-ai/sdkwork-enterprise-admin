import {
  createEnterpriseAdminApplicationsService,
  createEnterpriseAdminClientDownloadsService,
  type EnterpriseAdminApplicationsService,
  type EnterpriseAdminClientDownloadsService,
} from '@sdkwork/enterprise-admin-pc-admin-appstore';
import type { EnterpriseAdminAuthClients } from '../enterpriseAdminAuth.js';

type AppstoreClient = NonNullable<EnterpriseAdminAuthClients['appstoreBackendClient']>;

export interface LazyAppstoreBundle {
  readonly clientDownloadsService: EnterpriseAdminClientDownloadsService | null;
  readonly applicationsService: EnterpriseAdminApplicationsService | null;
}

export function createLazyAppstoreBundle(appstoreClient: AppstoreClient | null): LazyAppstoreBundle {
  if (appstoreClient === null) return { clientDownloadsService: null, applicationsService: null };
  return {
    clientDownloadsService: createEnterpriseAdminClientDownloadsService({
      marketReleases: appstoreClient.market.appstore.marketReleases,
      marketChannels: appstoreClient.market.appstore.marketChannels,
      clientReleases: appstoreClient.releases.appstore.releases,
      downloadGrants: appstoreClient.downloadGrants.appstore.downloadGrants,
    }),
    applicationsService: createEnterpriseAdminApplicationsService({
      listings: appstoreClient.listings.appstore.listings.admin,
      catalogAdmin: appstoreClient.catalog.appstore.catalog.admin,
      visibilityPolicy: appstoreClient.catalog.appstore.catalog.visibilityPolicy,
      categories: appstoreClient.catalog.appstore.catalog.categories,
      collections: appstoreClient.catalog.appstore.catalog.collections,
      featured: appstoreClient.catalog.appstore.catalog.featured,
      metrics: appstoreClient.metrics.appstore.metrics.listings,
      operatorDashboard: appstoreClient.analytics.appstore.analytics.operator.dashboard,
      clientReleases: appstoreClient.releases.appstore.releases,
      downloadGrants: appstoreClient.downloadGrants.appstore.downloadGrants,
    }),
  };
}
