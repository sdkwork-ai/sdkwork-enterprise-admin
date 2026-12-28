import { getConsoleLocale } from '@sdkwork/enterprise-admin-pc-core/locale';
import { initializeConsoleAppearance } from '@sdkwork/enterprise-admin-pc-shell/appearance';
import { appDocumentZhCn } from './i18n/zh-CN/enterprise/app/document.js';
import { appDocumentEnUs } from './i18n/en-US/enterprise/app/document.js';

initializeConsoleAppearance();
const locale = getConsoleLocale();
const messages = locale === 'zh-CN' ? appDocumentZhCn : appDocumentEnUs;
document.documentElement.lang = locale;
document.title = messages.title;
document.querySelector('meta[name="description"]')?.setAttribute('content', messages.description);
const skipLink = document.querySelector('.ea-skip-link');
if (skipLink !== null) skipLink.textContent = messages.skipToContent;
