import { useConsoleLocale } from './ConsoleLocaleContext.js';
import { shellEnUs } from '../i18n/en-US/enterprise/shell/shell.js';
import { shellZhCn } from '../i18n/zh-CN/enterprise/shell/shell.js';

export type UnavailableReason = 'integration' | 'no-owner' | 'organization-required';

interface UnavailablePageProps {
  readonly title: string;
  /**
   * `integration` — an owning module exists but no SDK operation is wired yet.
   * `no-owner` — ownership was reviewed and no independent module owns the
   * capability; real data can only arrive after ownership is decided.
   */
  readonly reason?: UnavailableReason;
}

export function UnavailablePage({ title, reason = 'integration' }: UnavailablePageProps) {
  const { locale } = useConsoleLocale();
  const messages = locale === 'zh-CN' ? shellZhCn : shellEnUs;
  return (
    <div className="ea-page-stack">
      <h2 className="ea-sr-only">{title}</h2>
      <section className="ea-message is-warning" role="status">
        <strong>{messages.pageUnavailable}</strong>
        <p>
          {reason === 'no-owner'
            ? messages.pageNoOwner
            : reason === 'organization-required'
              ? messages.pageOrganizationLoginRequired
              : messages.pageIntegrationUnavailable}
        </p>
      </section>
    </div>
  );
}
