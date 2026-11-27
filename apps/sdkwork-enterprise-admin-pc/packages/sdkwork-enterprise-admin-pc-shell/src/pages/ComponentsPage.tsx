import type { EnterpriseAdminRuntimeStatus } from '@sdkwork/enterprise-admin-pc-core';
import { RuntimeStatusBadge } from '../components/RuntimeStatusBadge';

const packageByComponent: Readonly<Record<string, string>> = {
  iam: '@sdkwork/iam-app-sdk',
  appbase: '@sdkwork/appbase-pc-react',
  drive: '@sdkwork/drive-app-sdk',
};

export function ComponentsPage({ runtime }: { readonly runtime: EnterpriseAdminRuntimeStatus }) {
  return (
    <div className="ea-page-stack">
      <section className="ea-page-intro">
        <p className="ea-eyebrow">Composition registry</p>
        <h2>Integrated SDKWork components</h2>
        <p>
          Component selection is owned by the repository contract. Runtime construction stays in
          the application composition root, while workflows consume narrow service ports.
        </p>
      </section>

      <section className="ea-component-grid" aria-label="Integrated components">
        {runtime.components.map((component) => (
          <article key={component.id} className="ea-component-card">
            <div className="ea-component-card-top">
              <span className="ea-component-symbol" aria-hidden="true">{component.label.slice(0, 1)}</span>
              <RuntimeStatusBadge availability={component.availability} />
            </div>
            <h3>{component.label}</h3>
            <p>{component.detail}</p>
            <code>{packageByComponent[component.id] ?? component.id}</code>
          </article>
        ))}
      </section>

      <section className="ea-callout">
        <div>
          <p className="ea-eyebrow">Upload boundary</p>
          <h3>All file uploads go through Drive</h3>
          <p>
            The shell exposes a Drive upload port backed by the generated Drive app SDK uploader.
            It never calls storage endpoints directly or constructs manual authorization headers.
          </p>
        </div>
        <span className="ea-callout-code">client.uploader.uploadAttachment</span>
      </section>
    </div>
  );
}
