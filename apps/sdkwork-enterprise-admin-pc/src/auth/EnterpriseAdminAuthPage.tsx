import type { CSSProperties } from 'react';
import { Moon, ServerCog, Sun } from 'lucide-react';
import {
  SDKWORK_AUTH_I18N_CATALOG,
  SdkworkAuthOAuthCallbackPage,
  SdkworkAuthPage,
  mergeSdkworkAuthClassNames,
  type SdkworkAuthAppearanceConfig,
  type SdkworkAuthController,
  type SdkworkAuthHeaderSlotProps,
} from '@sdkwork/auth-pc-react';
import { SdkworkI18nProvider } from '@sdkwork/i18n-pc-react';
import {
  useConsoleLocale,
  useConsoleThemeContext,
  type ConsoleLocale,
} from '@sdkwork/enterprise-admin-pc-shell/providers';
import { authEnUs } from '../i18n/en-US/enterprise/app/auth';
import { authZhCn } from '../i18n/zh-CN/enterprise/app/auth';
import { brandLogoUrl } from 'virtual:oem-branding';

/**
 * Authentication page entry. It is dynamically imported only when an
 * unauthenticated visitor opens an `/auth/*` route (or the OAuth callback), so
 * the authenticated console never downloads the sign-in forms, OAuth provider
 * grid, QR login panel, or Appbase auth UI graph.
 */

const AUTH_APPEARANCE: SdkworkAuthAppearanceConfig = {
  asidePanelClassName: 'ea-auth-aside',
  contentContainerClassName: 'ea-auth-content',
  headerClassName: 'ea-auth-header',
  pageClassName: 'ea-auth-page',
  shellClassName: 'ea-auth-shell',
  slots: { Header: AuthHeader },
  theme: {
    asideCardBackgroundColor: 'var(--ea-surface)',
    asideCardBorderColor: 'var(--ea-line)',
    asideIconWellBackgroundColor: 'var(--ea-accent-soft)',
    asideIconWellColor: 'var(--ea-accent)',
    asidePanelBackgroundColor: 'var(--ea-auth-aside-bottom, var(--ea-sidebar))',
    asidePanelBorderColor: 'var(--ea-line)',
    asidePanelColor: 'var(--ea-text)',
    badgeBackgroundColor: 'var(--ea-accent-soft)',
    badgeTextColor: 'var(--ea-accent)',
    callbackBackgroundColor: 'var(--ea-bg)',
    callbackTextColor: 'var(--ea-text)',
    contentBackgroundColor: 'var(--ea-auth-content-bg, var(--ea-surface))',
    contentBorderColor: 'var(--ea-line)',
    contentTextColor: 'var(--ea-text)',
    descriptionColor: 'var(--ea-muted)',
    dividerColor: 'var(--ea-line)',
    fieldBackgroundColor: 'var(--ea-auth-field-bg, var(--ea-surface-soft))',
    fieldBorderColor: 'var(--ea-line-strong)',
    fieldPlaceholderColor: 'var(--ea-muted)',
    fieldTextColor: 'var(--ea-text)',
    formMutedTextColor: 'var(--ea-muted)',
    iconMutedColor: 'var(--ea-muted)',
    labelColor: 'var(--ea-text-secondary)',
    oauthProviderCardActionColor: 'var(--ea-accent)',
    oauthProviderCardBackgroundColor: 'var(--ea-surface-soft)',
    oauthProviderCardBorderColor: 'var(--ea-line)',
    oauthProviderCardHintColor: 'var(--ea-muted)',
    oauthProviderCardIconBackgroundColor: 'var(--ea-accent-soft)',
    oauthProviderCardIconColor: 'var(--ea-accent)',
    oauthProviderCardTitleColor: 'var(--ea-text)',
    pageBackgroundColor: 'var(--ea-bg)',
    qrFrameBackgroundColor: 'var(--ea-surface)',
    qrFrameBorderColor: 'var(--ea-line)',
    shellBackgroundColor: 'var(--ea-auth-card-bg, var(--ea-surface))',
    shellBorderColor: 'var(--ea-auth-card-border, var(--ea-line))',
    tabActiveBackgroundColor: 'var(--ea-surface)',
    tabActiveTextColor: 'var(--ea-text)',
    tabBackgroundColor: 'transparent',
    tabInactiveTextColor: 'var(--ea-muted)',
    titleColor: 'var(--ea-text)',
    validationMessageColor: 'var(--ea-error)',
  },
};

export function EnterpriseAdminAuthPage({ controller }: { readonly controller: SdkworkAuthController }) {
  const { locale } = useConsoleLocale();
  return (
    <SdkworkI18nProvider catalogs={[SDKWORK_AUTH_I18N_CATALOG]} locale={locale}>
      <SdkworkAuthPage
        appearance={AUTH_APPEARANCE}
        basePath="/auth"
        controller={controller}
        homePath="/overview"
        runtimeConfig={{
          defaultAccountType: 'enterprise',
          requiredLoginScope: 'ORGANIZATION',
        }}
      />
    </SdkworkI18nProvider>
  );
}

export function EnterpriseAdminOAuthCallbackRoute({ controller }: { readonly controller: SdkworkAuthController }) {
  const { locale } = useConsoleLocale();
  return (
    <SdkworkI18nProvider catalogs={[SDKWORK_AUTH_I18N_CATALOG]} locale={locale}>
      <AuthThemeToggle className="ea-auth-callback-theme-toggle" locale={locale} />
      <SdkworkAuthOAuthCallbackPage
        appearance={AUTH_APPEARANCE}
        basePath="/auth"
        controller={controller}
        homePath="/overview"
        runtimeConfig={{
          defaultAccountType: 'enterprise',
          requiredLoginScope: 'ORGANIZATION',
        }}
      />
    </SdkworkI18nProvider>
  );
}

function AuthHeader({ badge, className, description, style, title }: SdkworkAuthHeaderSlotProps) {
  const { locale } = useConsoleLocale();
  const messages = locale === 'zh-CN' ? authZhCn : authEnUs;
  // Federated auth packages resolve a separate csstype version.
  return (
    <header className={mergeSdkworkAuthClassNames('ea-auth-header', className)} style={style as CSSProperties}>
      <div className="ea-auth-brand-row">
        <div className="ea-auth-brand">
          {brandLogoUrl
            ? <img className="ea-auth-brand-mark ea-auth-brand-logo" src={brandLogoUrl} alt="" aria-hidden="true" />
            : <span className="ea-auth-brand-mark" aria-hidden="true"><ServerCog size={18} /></span>}
          <strong>{messages.title}</strong>
        </div>
        <AuthThemeToggle locale={locale} />
      </div>
      {badge}
      {title}
      {description}
    </header>
  );
}

function AuthThemeToggle({ className, locale }: { readonly className?: string; readonly locale: ConsoleLocale }) {
  const theme = useConsoleThemeContext();
  const messages = locale === 'zh-CN' ? authZhCn : authEnUs;
  const label = theme.resolvedMode === 'light' ? messages.switchToDark : messages.switchToLight;
  return (
    <button
      aria-label={label}
      className={mergeSdkworkAuthClassNames('ea-auth-theme-toggle', className)}
      onClick={theme.toggleTheme}
      title={label}
      type="button"
    >
      {theme.resolvedMode === 'light' ? <Moon aria-hidden="true" size={17} /> : <Sun aria-hidden="true" size={17} />}
    </button>
  );
}
