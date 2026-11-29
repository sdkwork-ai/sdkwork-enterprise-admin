import type { seatConsumptionZhCn } from '../../../zh-CN/enterprise/admin-cloudrouter/seat-consumption.ts';

export const seatConsumptionEnUs: { readonly [Key in keyof typeof seatConsumptionZhCn]: string } = {
  title: 'Seat consumption', description: 'Exact request and resource totals for the seat and enterprise order, including retries and all pages.',
  close: 'Close consumption panel', loading: 'Loading seat consumption', retry: 'Retry', empty: 'No requests for this seat', emptyHint: 'Actual resource usage and costs will appear after the first request.',
  error: 'Failed to load seat consumption', validation: 'Invalid seat identifier', invalidResponse: 'Invalid seat consumption data',
  requests: 'Requests', totalTokens: 'Total tokens', inputTokens: 'Input tokens', cacheReadTokens: 'Cache read tokens', outputTokens: 'Output tokens', points: 'Points used', costs: 'Costs by currency',
  firstRequest: 'First request', lastRequest: 'Latest request', resolvedRequests: 'Attributed requests', unresolvedRequests: 'Unattributed requests', unresolvedWarning: 'Unattributed requests cannot be fully traced to this seat. Review historical data and attribution configuration.', order: 'Enterprise order',
};
