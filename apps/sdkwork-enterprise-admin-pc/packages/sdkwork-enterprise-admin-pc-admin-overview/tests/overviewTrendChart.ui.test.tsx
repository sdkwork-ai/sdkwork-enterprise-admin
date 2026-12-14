// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { OverviewTrendChart } from '../src/components/OverviewTrendChart.tsx';

const points = [
  { label: 'Dec 10', tooltipLabel: '2026-12-10', value: 1000, display: '1,000' },
  { label: 'Dec 11', tooltipLabel: '2026-12-11', value: 2500, display: '2,500' },
  { label: 'Dec 12', tooltipLabel: '2026-12-12', value: 500, display: '500' },
];

afterEach(cleanup);

describe('OverviewTrendChart', () => {
  it('anchors the first and last line-chart labels inside the plot bounds', () => {
    const { container } = render(
      <OverviewTrendChart
        points={points}
        kind="line"
        formatTick={(value) => String(value)}
        seriesLabel="Token usage"
      />,
    );
    const svg = screen.getByRole('img', { name: 'Token usage' });
    const labels = [...svg.querySelectorAll('text')].filter((node) => ['Dec 10', 'Dec 11', 'Dec 12'].includes(node.textContent ?? ''));
    expect(labels.map((node) => node.textContent)).toEqual(['Dec 10', 'Dec 11', 'Dec 12']);
    expect(labels[0]?.getAttribute('text-anchor')).toBe('start');
    expect(labels[1]?.getAttribute('text-anchor')).toBe('middle');
    expect(labels[2]?.getAttribute('text-anchor')).toBe('end');
    // The edge labels must sit at the plot boundary rather than a centre
    // aligned coordinate that spills past the SVG viewBox.
    expect(Number(labels[0]?.getAttribute('x'))).toBeLessThan(Number(labels[1]?.getAttribute('x')));
    expect(Number(labels[2]?.getAttribute('x'))).toBeGreaterThan(Number(labels[1]?.getAttribute('x')));
    expect(container.querySelector('.ea-trend-chart')).toBeTruthy();
  });

  it('keeps bar labels centred at the slot positions', () => {
    render(
      <OverviewTrendChart
        points={points}
        kind="bar"
        formatTick={(value) => String(value)}
        seriesLabel="Token usage"
      />,
    );
    const svg = screen.getByRole('img', { name: 'Token usage' });
    const labels = [...svg.querySelectorAll('text')].filter((node) => ['Dec 10', 'Dec 11', 'Dec 12'].includes(node.textContent ?? ''));
    expect(labels.every((node) => node.getAttribute('text-anchor') === 'middle')).toBe(true);
  });
});
