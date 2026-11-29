import { useConsoleLocale } from './ConsoleLocaleContext.js';
import { shellCommonUiEnUs } from '../i18n/en-US/enterprise/shell/common-ui.js';
import { shellCommonUiZhCn } from '../i18n/zh-CN/enterprise/shell/common-ui.js';
import { shellEnUs } from '../i18n/en-US/enterprise/shell/shell.js';
import { shellZhCn } from '../i18n/zh-CN/enterprise/shell/shell.js';

export type UnavailableReason = 'integration' | 'no-owner';

interface UnavailablePageProps {
  readonly title: string;
  readonly description: string;
  /**
   * `integration` — an owning module exists but no SDK operation is wired yet.
   * `no-owner` — ownership was reviewed and no independent module owns the
   * capability; real data can only arrive after ownership is decided.
   */
  readonly reason?: UnavailableReason;
}

export function UnavailablePage({ title, description, reason = 'integration' }: UnavailablePageProps) {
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
        <p>{reason === 'no-owner' ? messages.pageNoOwner : messages.pageIntegrationUnavailable}</p>
      </section>
    </div>
  );
}
