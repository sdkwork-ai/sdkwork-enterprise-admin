import { h5Message } from '@sdkwork/enterprise-admin-h5-commons';
import { createH5OverviewModel, type H5RuntimeConfig, type H5Session } from '@sdkwork/enterprise-admin-h5-core';

function formatSessionExpiry(value: string | null): string {
  if (value === null) return h5Message('enterprise.admin.h5.overview.sessionExpiryEmpty');
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' });
}

export function OverviewPage({
  config,
  session,
}: {
  readonly config: H5RuntimeConfig;
  readonly session: H5Session | null;
}) {
  const model = createH5OverviewModel(config, session);
  const member = model.member;
  return (
    <section className="admin-page" aria-labelledby="overview-title">
      <header className="page-heading">
        <p className="eyebrow">Enterprise</p>
        <h1 id="overview-title">{h5Message('enterprise.admin.h5.overview.title')}</h1>
        <p>{h5Message('enterprise.admin.h5.overview.body')}</p>
      </header>
      <div className="metric-grid">
        <article className="card metric-card">
          <span>{h5Message('enterprise.admin.h5.overview.member')}</span>
          <strong>{member?.displayName ?? h5Message('enterprise.admin.h5.overview.memberEmpty')}</strong>
          <small>{member?.account ?? h5Message('enterprise.admin.h5.overview.memberEmpty')}</small>
        </article>
        <article className="card metric-card">
          <span>{h5Message('enterprise.admin.h5.overview.organization')}</span>
          <strong>{model.organizationId ?? h5Message('enterprise.admin.h5.overview.organizationEmpty')}</strong>
          <small>{h5Message('enterprise.admin.h5.overview.tenant')}{model.tenantId === null ? ` · ${h5Message('enterprise.admin.h5.overview.tenantEmpty')}` : ` ${model.tenantId}`}</small>
        </article>
        <article className="card metric-card">
          <span>{h5Message('enterprise.admin.h5.overview.runtime')}</span>
          <strong>{model.deploymentProfile}</strong>
          <small>{model.environment} · {model.profileId}</small>
        </article>
        <article className="card metric-card">
          <span>{h5Message('enterprise.admin.h5.overview.sessionExpiry')}</span>
          <strong>{formatSessionExpiry(model.sessionExpiresAt)}</strong>
          <small>{model.signedIn ? h5Message('enterprise.admin.h5.common.composed') : h5Message('enterprise.admin.h5.common.unavailable')}</small>
        </article>
      </div>
    </section>
  );
}
