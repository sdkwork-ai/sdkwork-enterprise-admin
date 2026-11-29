import { useConsoleLocale } from './ConsoleLocaleContext.js';
import { shellCommonUiEnUs } from '../i18n/en-US/enterprise/shell/common-ui.js';
import { shellCommonUiZhCn } from '../i18n/zh-CN/enterprise/shell/common-ui.js';
import { shellEnUs } from '../i18n/en-US/enterprise/shell/shell.js';
import { shellZhCn } from '../i18n/zh-CN/enterprise/shell/shell.js';

interface UnavailablePageProps {
  readonly title: string;
  readonly description: string;
}

export function UnavailablePage({ title, description }: UnavailablePageProps) {
  const { locale } = useConsoleLocale();
  const common = locale === 'zh-CN' ? shellCommonUiZhCn : shellCommonUiEnUs;
  const messages = locale === 'zh-CN' ? shellZhCn : shellEnUs;
  return (
    <div className="ea-page-stack">
      <section className="ea-page-intro">
        <p className="ea-eyebrow">{common.enterpriseManagement}</p>
        <h2>{title}</h2>
        <p>{description}</p>
      </section>
      <section className="ea-message is-warning" role="status">
        <strong>{messages.pageUnavailable}</strong>
        <p>{messages.pageIntegrationUnavailable}</p>
      </section>
    </div>
  );
}
