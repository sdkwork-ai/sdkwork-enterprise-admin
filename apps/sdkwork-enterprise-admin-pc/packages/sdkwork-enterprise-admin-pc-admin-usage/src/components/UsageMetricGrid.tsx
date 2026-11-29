import type { UsageMetric } from '../usageView.ts';

export interface UsageMetricGridProps {
  readonly metrics: readonly UsageMetric[];
  readonly ariaLabel: string;
}

export function UsageMetricGrid({ metrics, ariaLabel }: UsageMetricGridProps) {
  return (
    <section className="ea-metric-grid" aria-label={ariaLabel}>
      {metrics.map((metric) => (
        <article className="ea-metric-card" key={metric.key}>
          <span>{metric.label}</span>
          <strong>{metric.value}</strong>
          <small>{metric.hint}</small>
        </article>
      ))}
    </section>
  );
}
