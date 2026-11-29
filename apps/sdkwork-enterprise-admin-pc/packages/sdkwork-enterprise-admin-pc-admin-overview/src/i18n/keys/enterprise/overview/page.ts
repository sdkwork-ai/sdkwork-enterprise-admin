/** Supported console locales for the enterprise admin overview page. */
export type OverviewLocale = 'zh-CN' | 'en-US';

/**
 * Localized copy contract for the cross-domain organization overview page.
 *
 * The catalog deliberately contains no business values: organization names, counts, statuses, and
 * audit rows always come from the injected IAM and Agents services.
 */
export interface OverviewMessages {
  readonly eyebrow: string;
  readonly title: string;
  readonly description: string;
  readonly loading: string;
  readonly loadFailed: string;
  readonly operationFailed: string;
  readonly retry: string;
  readonly metricsLabel: string;
  readonly membersMetric: string;
  readonly membersMetricHint: string;
  readonly seatsMetric: string;
  readonly seatsMetricHint: string;
  readonly agentsMetric: string;
  readonly agentsMetricHint: string;
  readonly auditMetric: string;
  readonly auditMetricHint: string;
  readonly metricUnavailable: string;
  readonly organizationStatusLabel: string;
  readonly sourceOrganizations: string;
  readonly sourceRoster: string;
  readonly sourceSeats: string;
  readonly sourceOrders: string;
  readonly sourceAgents: string;
  readonly sourceAuditEvents: string;
  readonly agentStatusTitle: string;
  readonly agentStatusHint: string;
  readonly statusColumn: string;
  readonly countColumn: string;
  readonly statusDraft: string;
  readonly statusActive: string;
  readonly statusDisabled: string;
  readonly statusArchived: string;
  readonly statusDeleted: string;
  readonly subscriptionTitle: string;
  readonly subscriptionHint: string;
  readonly ordersTotal: string;
  readonly ordersActive: string;
  readonly partialDataHint: string;
  readonly quickLinksTitle: string;
  readonly quickLinksHint: string;
  readonly linkAccounts: string;
  readonly linkAgents: string;
  readonly linkSeats: string;
  readonly linkSubscription: string;
  readonly linkAdminLogs: string;
  readonly recentAuditTitle: string;
  readonly recentAuditHint: string;
  readonly auditTime: string;
  readonly auditAction: string;
  readonly auditActor: string;
  readonly auditResource: string;
  readonly auditEmpty: string;
  readonly systemActor: string;
  readonly limitationsTitle: string;
  readonly limitationMembersUnavailable: string;
  readonly limitationMembersTotalUnavailable: string;
  readonly limitationSeatsContextMissing: string;
  readonly limitationSeatsUnavailable: string;
  readonly limitationSeatTotalsUnavailable: string;
  readonly limitationOrdersContextMissing: string;
  readonly limitationOrdersUnavailable: string;
  readonly limitationOrdersPartial: string;
  readonly limitationAgentsPartial: string;
  readonly authRequired: string;
  readonly permissionDenied: string;
  readonly notFound: string;
  readonly validationFailed: string;
  readonly conflict: string;
  readonly networkFailed: string;
  readonly timeout: string;
  readonly serverFailed: string;
}
