import type { DriveUploadPort } from '@sdkwork/enterprise-admin-pc-core';
import { DriveUploadPanel } from '../components/DriveUploadPanel';
import { useConsoleLocale } from '../components/ConsoleLocaleContext.js';
import { filesUploadEnUs } from '../i18n/en-US/enterprise/files/upload.js';
import { filesUploadZhCn } from '../i18n/zh-CN/enterprise/files/upload.js';

export function FilesPage({ uploadPort }: { readonly uploadPort: DriveUploadPort | null }) {
  const { locale } = useConsoleLocale();
  const messages = locale === 'zh-CN' ? filesUploadZhCn : filesUploadEnUs;
  return (
    <div className="ea-page-stack">
      <section className="ea-page-intro">
        <p className="ea-eyebrow">{messages.pageEyebrow}</p>
        <h2>{messages.pageTitle}</h2>
        <p>{messages.pageDescription}</p>
      </section>
      <DriveUploadPanel uploadPort={uploadPort} />
      <section className="ea-panel ea-panel-muted">
        <div>
          <p className="ea-eyebrow">{messages.contractEyebrow}</p>
          <h3>{messages.contractTitle}</h3>
          <p>{messages.contractDescription}</p>
        </div>
        <div className="ea-architecture-tags">
          <span>enterprise_admin_attachment</span>
          <span>sdkwork-enterprise-admin-pc</span>
        </div>
      </section>
    </div>
  );
}
