import { useState } from 'react';
import './overviewTrendChart.css';

/** Chart families the overview trend panel can render for one metric series. */
export type OverviewTrendChartKind = 'line' | 'bar';

/**
 * One rendered trend point. `value` is the numeric major-unit amount used for scaling
 * (exact display text travels separately in `display`, so money keeps its exact
 * minor-unit formatting); `value: null` renders a gap, never a zero.
 */
export interface OverviewTrendChartPoint {
  readonly label: string;
  readonly tooltipLabel: string;
  readonly value: number | null;
  readonly display: string;
}

export interface OverviewTrendChartProps {
  readonly points: readonly OverviewTrendChartPoint[];
  readonly kind: OverviewTrendChartKind;
  readonly formatTick: (value: number) => string;
  readonly seriesLabel: string;
}

const CHART_WIDTH = 720;
const CHART_HEIGHT = 300;
const PAD_LEFT = 58;
const PAD_RIGHT = 14;
const PAD_TOP = 16;
const PAD_BOTTOM = 30;
const PLOT_WIDTH = CHART_WIDTH - PAD_LEFT - PAD_RIGHT;
const PLOT_HEIGHT = CHART_HEIGHT - PAD_TOP - PAD_BOTTOM;
const BASELINE_Y = PAD_TOP + PLOT_HEIGHT;
const MAX_X_LABELS = 12;

/** Rounds the axis maximum up to a 1/2/5 step ladder so gridlines land on readable values. */
function niceScale(maxValue: number): { readonly axisMax: number; readonly ticks: readonly number[] } {
  if (!Number.isFinite(maxValue) || maxValue <= 0) return { axisMax: 1, ticks: [0] };
  const rawStep = maxValue / 4;
  const magnitude = 10 ** Math.floor(Math.log10(rawStep));
  const normalized = rawStep / magnitude;
  const niceStep = normalized <= 1 ? 1 : normalized <= 2 ? 2 : normalized <= 5 ? 5 : 10;
  const step = niceStep * magnitude;
  const count = Math.ceil(maxValue / step);
  return {
    axisMax: count * step,
    ticks: Array.from({ length: count + 1 }, (_unused, index) => index * step),
  };
}

interface ChartCoordinate {
  readonly x: number;
  readonly y: number;
}

/**
 * Dependency-free SVG trend chart shared by the token, call, and order series.
 * Pointer hover shows an exact-value tooltip; the full series also ships as a
 * visually hidden table so the data stays reachable without a pointer.
 */
export function OverviewTrendChart({ points, kind, formatTick, seriesLabel }: OverviewTrendChartProps) {
  const [hoverIndex, setHoverIndex] = useState<number | null>(null);

  if (points.length === 0) return null;

  const count = points.length;
  let maxValue = 0;
  let peakIndex = -1;
  points.forEach((point, index) => {
    if (point.value !== null && point.value > maxValue) {
      maxValue = point.value;
      peakIndex = index;
    }
  });
  const { axisMax, ticks } = niceScale(maxValue);
  const yFor = (value: number): number => PAD_TOP + PLOT_HEIGHT * (1 - value / axisMax);
  const slotWidth = PLOT_WIDTH / count;
  const xFor = (index: number): number => (
    kind === 'bar'
      ? PAD_LEFT + (index + 0.5) * slotWidth
      : count === 1
        ? PAD_LEFT + PLOT_WIDTH / 2
        : PAD_LEFT + (index * PLOT_WIDTH) / (count - 1)
  );
  const labelStride = Math.max(1, Math.ceil(count / MAX_X_LABELS));

  const segments: ChartCoordinate[][] = [];
  if (kind === 'line') {
    let current: ChartCoordinate[] = [];
    points.forEach((point, index) => {
      if (point.value === null) {
        if (current.length > 0) segments.push(current);
        current = [];
      } else {
        current = [...current, { x: xFor(index), y: yFor(point.value) }];
      }
    });
    if (current.length > 0) segments.push(current);
  }
  const linePaths = segments
    .filter((segment) => segment.length > 1)
    .map((segment) => `M${segment.map((coordinate) => `${coordinate.x} ${coordinate.y}`).join(' L')}`);
  const areaPaths = segments
    .filter((segment) => segment.length > 1)
    .map((segment) => {
      const first = segment[0];
      const last = segment[segment.length - 1];
      if (first === undefined || last === undefined) return '';
      const line = `M${segment.map((coordinate) => `${coordinate.x} ${coordinate.y}`).join(' L')}`;
      return `${line} L${last.x} ${BASELINE_Y} L${first.x} ${BASELINE_Y} Z`;
    })
    .filter((path) => path.length > 0);

  const hoveredPoint = hoverIndex === null ? null : (points[hoverIndex] ?? null);
  const hoverX = hoverIndex === null ? 0 : xFor(hoverIndex);
  const hoverY = hoveredPoint?.value == null || hoverIndex === null
    ? BASELINE_Y
    : yFor(hoveredPoint.value);
  const tooltipLeft = Math.min(92, Math.max(8, (hoverX / CHART_WIDTH) * 100));
  const tooltipTop = (hoverY / CHART_HEIGHT) * 100;

  return (
    <div className="ea-trend-chart" data-chart-kind={kind}>
      <svg
        viewBox={`0 0 ${CHART_WIDTH} ${CHART_HEIGHT}`}
        role="img"
        aria-label={seriesLabel}
        onMouseLeave={() => setHoverIndex(null)}
      >
        <title>{seriesLabel}</title>
        {ticks.map((tick) => (
          <g key={tick}>
            <line
              className={tick === 0 ? 'ea-trend-baseline' : 'ea-trend-gridline'}
              x1={PAD_LEFT}
              x2={CHART_WIDTH - PAD_RIGHT}
              y1={yFor(tick)}
              y2={yFor(tick)}
            />
            <text className="ea-trend-axis-label" x={PAD_LEFT - 8} y={yFor(tick)} dy="0.32em" textAnchor="end">
              {formatTick(tick)}
            </text>
          </g>
        ))}
        {kind === 'line' ? (
          <>
            {areaPaths.map((path) => (
              <path key={path} className="ea-trend-area" d={path} />
            ))}
            {linePaths.map((path) => (
              <path key={path} className="ea-trend-line-path" d={path} />
            ))}
          </>
        ) : null}
        {kind === 'bar' ? points.map((point, index) => {
          if (point.value === null) return null;
          const barWidth = Math.max(2, slotWidth * 0.62);
          const barY = yFor(point.value);
          return (
            <rect
              key={`${point.label}-${index}`}
              className={index === peakIndex ? 'ea-trend-bar is-peak' : 'ea-trend-bar'}
              x={PAD_LEFT + index * slotWidth + (slotWidth - barWidth) / 2}
              y={barY}
              width={barWidth}
              height={Math.max(0, BASELINE_Y - barY)}
              rx={3}
            />
          );
        }) : null}
        {kind === 'line' ? points.map((point, index) => (
          point.value === null ? null : (
            <circle
              key={`${point.label}-${index}`}
              className={index === peakIndex ? 'ea-trend-line-dot is-peak' : 'ea-trend-line-dot'}
              cx={xFor(index)}
              cy={yFor(point.value)}
              r={index === peakIndex ? 4 : 2.5}
            />
          )
        )) : null}
        {points.map((point, index) => {
          const handlers = {
            onPointerEnter: () => setHoverIndex(index),
            onPointerLeave: () => setHoverIndex(null),
          };
          return kind === 'bar' ? (
            <rect
              key={`zone-${index}`}
              className="ea-trend-hover-zone"
              x={PAD_LEFT + index * slotWidth}
              y={PAD_TOP}
              width={slotWidth}
              height={PLOT_HEIGHT}
              {...handlers}
            />
          ) : (
            <circle
              key={`zone-${index}`}
              className="ea-trend-hover-zone"
              cx={xFor(index)}
              cy={point.value === null ? BASELINE_Y : yFor(point.value)}
              r={12}
              {...handlers}
            />
          );
        })}
        {points.map((point, index) => (
          index % labelStride === 0 || index === count - 1 ? (
            <text
              key={`label-${index}`}
              className="ea-trend-axis-label"
              x={xFor(index)}
              y={CHART_HEIGHT - 8}
              textAnchor="middle"
            >
              {point.label}
            </text>
          ) : null
        ))}
      </svg>
      {hoveredPoint !== null ? (
        <div
          className="ea-trend-tooltip"
          style={{ left: `${tooltipLeft}%`, top: `${tooltipTop}%` }}
        >
          <strong>{hoveredPoint.display}</strong>
          <span>{hoveredPoint.tooltipLabel}</span>
        </div>
      ) : null}
      <table className="ea-sr-only">
        <caption>{seriesLabel}</caption>
        <tbody>
          {points.map((point, index) => (
            <tr key={`row-${index}`}>
              <th scope="row">{point.tooltipLabel}</th>
              <td>{point.display}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
