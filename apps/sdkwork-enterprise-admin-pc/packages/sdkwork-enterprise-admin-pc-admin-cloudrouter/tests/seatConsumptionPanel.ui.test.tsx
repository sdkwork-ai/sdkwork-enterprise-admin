// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SeatConsumptionPanel } from '../src/components/SeatConsumptionPanel.tsx';
import { EnterpriseAdminSeatConsumptionError, type SeatConsumptionSummary } from '../src/services/seatConsumptionService.ts';

const target = { seatId: 'seat-1', enterpriseOrderId: 'order-1', userId: 'ada@example.com', displayName: 'Ada' };
const summary: SeatConsumptionSummary = {
  seatId: 'seat-1', enterpriseOrderId: 'order-1', requestCount: '2', inputTokens: '1000', cacheReadTokens: '600', outputTokens: '28', totalTokens: '1628', points: '12.34',
  costs: [{ currency: 'USD', amount: '0.024600' }], firstRequestAt: '2026-11-30T01:00:00Z', lastRequestAt: '2026-11-30T02:00:00Z', resolvedSeatRequestCount: '1', unresolvedSeatRequestCount: '1',
};

afterEach(cleanup);

describe('SeatConsumptionPanel', () => {
  it('renders exact server totals, currency costs and an unattribution warning', async () => {
    const service = { fetchSeatSummary: vi.fn(async () => summary) };
    render(<SeatConsumptionPanel service={service} target={target} locale="zh-CN" />);
    expect(screen.getByText('正在加载席位消耗')).toBeTruthy();
    await screen.findByText('1628');
    expect(screen.getByText('0.024600')).toBeTruthy();
    expect(screen.getByText(/未归属请求无法完整追踪/)).toBeTruthy();
    expect(service.fetchSeatSummary).toHaveBeenCalledWith({ seatId: 'seat-1', enterpriseOrderId: 'order-1', user: 'ada@example.com' });
  });

  it('queries by membership seat assignment when no legacy enterprise seat id exists', async () => {
    const service = { fetchSeatSummary: vi.fn(async () => ({ ...summary, seatId: 'assignment-9' })) };
    render(
      <SeatConsumptionPanel
        service={service}
        target={{ membershipSeatAssignmentId: 'assignment-9', displayName: 'Ada', seatLabel: '#1' }}
        locale="en-US"
      />,
    );
    await screen.findByText('12.34');
    expect(screen.getByText('Ada · #1')).toBeTruthy();
    expect(service.fetchSeatSummary).toHaveBeenCalledWith({ membershipSeatAssignmentId: 'assignment-9' });
  });

  it('renders the honest empty state when the seat has no requests', async () => {
    render(<SeatConsumptionPanel service={{ fetchSeatSummary: async () => ({ ...summary, requestCount: '0', resolvedSeatRequestCount: '0', unresolvedSeatRequestCount: '0' }) }} target={target} locale="en-US" />);
    expect(await screen.findByText('No requests for this seat')).toBeTruthy();
  });

  it('renders an error and retries with the same exact seat query', async () => {
    const fetchSeatSummary = vi.fn().mockRejectedValueOnce(new Error('network')).mockResolvedValueOnce(summary);
    render(<SeatConsumptionPanel service={{ fetchSeatSummary }} target={target} locale="en-US" />);
    expect(await screen.findByText('Failed to load seat consumption')).toBeTruthy();
    fireEvent.click(screen.getByText('Retry'));
    await screen.findByText('1628');
    expect(fetchSeatSummary).toHaveBeenCalledTimes(2);
    expect(fetchSeatSummary.mock.calls[1]).toEqual([{ seatId: 'seat-1', enterpriseOrderId: 'order-1', user: 'ada@example.com' }]);
  });

  it('renders validation failures separately from malformed server data', async () => {
    const { rerender } = render(<SeatConsumptionPanel service={{ fetchSeatSummary: async () => { throw new EnterpriseAdminSeatConsumptionError('VALIDATION_FAILED', 'bad'); } }} target={target} locale="en-US" />);
    expect(await screen.findByText('Invalid seat identifier')).toBeTruthy();
    rerender(<SeatConsumptionPanel service={{ fetchSeatSummary: async () => { throw new EnterpriseAdminSeatConsumptionError('INVALID_RESPONSE', 'bad'); } }} target={target} locale="en-US" />);
    await waitFor(() => expect(screen.getByText('Invalid seat consumption data')).toBeTruthy());
  });
});
