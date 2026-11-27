import type { EnterpriseAdminRuntimeStatus } from '@sdkwork/enterprise-admin-pc-core';
import { RuntimeStatusBadge } from '../components/RuntimeStatusBadge';

export interface OverviewPageProps {
  readonly runtime: EnterpriseAdminRuntimeStatus;
  readonly sessionAuthenticated: boolean;
}

export function OverviewPage({ runtime, sessionAuthenticated }: OverviewPageProps) {
  return (
    <div className="ea-page-stack">
      <section className="ea-hero">
        <div>
          <p className="ea-eyebrow">Enterprise administration</p>
          <h2>A focused control plane for SDKWork capabilities.</h2>
          <p>
            This shell is intentionally thin. IAM, Appbase, and Drive are composed at the
            application boundary so product workflows can be added without duplicating runtime concerns.
          </p>
        </div>
        <div className="ea-hero-signal" aria-label="Application shell initialized">
          <span>PC</span>
          <strong>Shell ready</strong>
        </div>
      </section>

      <section className="ea-metric-grid" aria-label="Runtime summary">
        <MetricCard label="Deployment profile" value={runtime.profile} detail="Runtime profile" />
        <MetricCard label="Environment" value={runtime.environment} detail="Build environment" />
        <MetricCard
          label="API endpoint"
          value={runtime.apiBaseUrl ?? 'Not configured'}
          detail={runtime.apiBaseUrl === null ? 'Set VITE_SDKWORK_API_BASE_URL' : 'SDK base URL resolved'}
        />
        <MetricCard
          label="IAM session"
          value={sessionAuthenticated ? 'Authenticated' : 'Not started'}
          detail="Canonical IAM runtime"
        />
      </section>

      <section className="ea-panel">
        <div className="ea-panel-heading">
          <div>
            <p className="ea-eyebrow">Integration health</p>
            <h3>Selected components</h3>
          </div>
          <span className="ea-panel-count">{runtime.components.length} components</span>
        </div>
        <div className="ea-component-list">
          {runtime.components.map((component) => (
            <article key={component.id} className="ea-component-row">
              <div className="ea-component-symbol" aria-hidden="true">{component.label.slice(0, 1)}</div>
              <div className="ea-component-copy">
                <strong>{component.label}</strong>
                <p>{component.detail}</p>
              </div>
              <RuntimeStatusBadge availability={component.availability} />
            </article>
          ))}
        </div>
      </section>

      <section className="ea-panel ea-panel-muted">
        <div>
          <p className="ea-eyebrow">Architecture baseline</p>
          <h3>Package boundaries are in place</h3>
          <p>
            Business pages and services belong in architecture-local packages. The application
            root only bootstraps providers, constructs SDK clients, and composes the shell.
          </p>
        </div>
        <div className="ea-architecture-tags" aria-label="Package boundaries">
          <span>pc-core</span>
          <span>pc-shell</span>
          <span>app composition</span>
        </div>
      </section>
    </div>
  );
}

function MetricCard({ label, value, detail }: { readonly label: string; readonly value: string; readonly detail: string }) {
  return (
    <article className="ea-metric-card">
      <p>{label}</p>
      <strong title={value}>{value}</strong>
      <span>{detail}</span>
    </article>
  );
}
