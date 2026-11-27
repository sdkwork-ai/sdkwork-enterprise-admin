import { h5Message } from '@sdkwork/enterprise-admin-h5-commons';
import type { H5RuntimeConfig } from '@sdkwork/enterprise-admin-h5-core';

export function OverviewPage({ config }: { readonly config: H5RuntimeConfig }) {
  return (
    <section className="admin-page" aria-labelledby="overview-title">
      <header className="page-heading">
        <p className="eyebrow">Enterprise</p>
        <h1 id="overview-title">{h5Message('enterprise.admin.h5.overview.title')}</h1>
        <p>{h5Message('enterprise.admin.h5.overview.body')}</p>
      </header>
      <div className="metric-grid">
        <article className="card metric-card">
          <span>Profile</span>
          <strong>{config.deploymentProfile}</strong>
          <small>{config.environment}</small>
        </article>
        <article className="card metric-card">
          <span>Components</span>
          <strong>3</strong>
          <small>IAM · Appbase · Drive</small>
        </article>
        <article className="card metric-card">
          <span>Uploads</span>
          <strong>Drive</strong>
          <small>Stable node references</small>
        </article>
      </div>
    </section>
  );
}
