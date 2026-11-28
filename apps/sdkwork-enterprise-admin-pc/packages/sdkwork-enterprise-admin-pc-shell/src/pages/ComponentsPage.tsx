import type { EnterpriseAdminRuntimeStatus } from '@sdkwork/enterprise-admin-pc-core';
import { RuntimeStatusBadge } from '../components/RuntimeStatusBadge';
import { useConsoleLocale } from '../components/ConsoleLocaleContext.js';
import { componentsRegistryEnUs } from '../i18n/en-US/enterprise/components/registry.js';
import { componentsRegistryZhCn } from '../i18n/zh-CN/enterprise/components/registry.js';

const packageByComponent: Readonly<Record<string, string>> = {
  iam: '@sdkwork/iam-app-sdk',
  'iam-backend': '@sdkwork/iam-backend-sdk',
  'enterprise-backend': '@sdkwork/enterprise-admin-backend-sdk',
  appbase: '@sdkwork/appbase-pc-react',
  drive: '@sdkwork/drive-app-sdk',
};

export function ComponentsPage({ runtime }: { readonly runtime: EnterpriseAdminRuntimeStatus }) {
  const { locale } = useConsoleLocale();
  const messages = locale === 'zh-CN' ? componentsRegistryZhCn : componentsRegistryEnUs;
  return (
    <div className="ea-page-stack">
      <section className="ea-page-intro">
        <p className="ea-eyebrow">{messages.eyebrow}</p>
        <h2>{messages.title}</h2>
        <p>{messages.description}</p>
      </section>

      <section className="ea-component-grid" aria-label={messages.ariaLabel}>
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
          <p className="ea-eyebrow">{messages.uploadEyebrow}</p>
          <h3>{messages.uploadTitle}</h3>
          <p>{messages.uploadDescription}</p>
        </div>
        <span className="ea-callout-code">client.uploader.uploadAttachment</span>
      </section>
    </div>
  );
}
