import { useConsoleLocale } from './ConsoleLocaleContext.js';
import { shellZhCn } from '../i18n/zh-CN/enterprise/shell/shell.js';
import { shellEnUs } from '../i18n/en-US/enterprise/shell/shell.js';

export function PageLoading() {
  const { locale } = useConsoleLocale();
  const messages = locale === 'zh-CN' ? shellZhCn : shellEnUs;
  return (
    <section className="ea-loading" role="status" aria-live="polite">
      <span className="ea-spinner" aria-hidden="true" />
      <div>
        <strong>{messages.loadingPage}</strong>
        <p>{messages.loadingPageHint}</p>
      </div>
    </section>
  );
}
