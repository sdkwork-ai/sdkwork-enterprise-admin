import { h5Message } from '@sdkwork/enterprise-admin-h5-commons';

const COMPONENTS = [
  { id: 'iam', title: 'IAM & Session', detail: 'Dual-token sessions through the generated IAM app SDK.' },
  { id: 'appbase', title: 'Appbase', detail: 'Mobile error recovery boundary mounted at the application root.' },
  { id: 'drive', title: 'Drive & Upload', detail: 'Attachment uploads through client.uploader.uploadAttachment.' },
] as const;

export function ComponentsPage() {
  return (
    <section className="admin-page" aria-labelledby="components-title">
      <header className="page-heading">
        <p className="eyebrow">Composition</p>
        <h1 id="components-title">{h5Message('enterprise.admin.h5.components.title')}</h1>
        <p>{h5Message('enterprise.admin.h5.components.body')}</p>
      </header>
      <div className="card-list">
        {COMPONENTS.map((component) => (
          <article className="card component-card" key={component.id}>
            <div>
              <h2>{component.title}</h2>
              <p>{component.detail}</p>
            </div>
            <span className="status-pill">{h5Message('enterprise.admin.h5.common.composed')}</span>
          </article>
        ))}
      </div>
    </section>
  );
}
