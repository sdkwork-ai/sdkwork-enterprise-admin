import { useEffect, useMemo, useState, type ReactNode } from 'react';
import {
  CONSOLE_LOCALES,
  resolveConsoleNavigationVisibility,
  type ConsoleMenuVisibilityPolicy,
  type ConsolePageId,
  type ResolvedConsoleNavigationGroup,
  type WorkspaceDensity,
} from '@sdkwork/enterprise-admin-pc-core';
import { CommandPalette } from './components/CommandPalette.js';
import { ConsoleIcon } from './components/ConsoleIcon.js';
import { useConsoleThemeContext } from './components/ConsoleThemeContext.js';
import { useConsoleLocale } from './components/ConsoleLocaleContext.js';
import { shellCommonZhCn } from './i18n/zh-CN/enterprise/shell/common.js';
import { shellCommonEnUs } from './i18n/en-US/enterprise/shell/common.js';
import { shellZhCn } from './i18n/zh-CN/enterprise/shell/shell.js';
import { shellEnUs } from './i18n/en-US/enterprise/shell/shell.js';
import { localizeConsoleModule, localizeConsoleNavigation, localizeResolvedConsoleNavigation } from './navigation.js';
import type { EnterpriseAdminAccount } from './account.js';
import { resolveConsoleBrandName, type ConsoleBrandIdentity } from './brand.js';

interface EnterpriseAdminShellProps {
  readonly activePage: ConsolePageId;
  readonly onNavigate: (pageId: ConsolePageId) => void;
  readonly account: EnterpriseAdminAccount;
  readonly density: WorkspaceDensity;
  /**
   * Identity of the current route, including sub-routes that keep the same
   * page id (for example the agent editor). The content pane scrolls back
   * to the top whenever this key changes; defaults to the active page id.
   */
  readonly routeKey?: string;
  readonly brand?: ConsoleBrandIdentity;
  /** Effective menu-visibility policy; defaults to locked-visible. */
  readonly menuVisibilityPolicy?: ConsoleMenuVisibilityPolicy;
  readonly children: ReactNode;
}

export function EnterpriseAdminShell({
  activePage,
  onNavigate,
  account,
  density,
  routeKey,
  brand,
  menuVisibilityPolicy,
  children,
}: EnterpriseAdminShellProps) {
  const theme = useConsoleThemeContext();
  const { locale, setLocale } = useConsoleLocale();
  const consoleBrandName = resolveConsoleBrandName(brand, locale);
  const common = locale === 'zh-CN' ? shellCommonZhCn : shellCommonEnUs;
  const messages = locale === 'zh-CN' ? shellZhCn : shellEnUs;
  const activeModule = useMemo(() => localizeConsoleModule(activePage, locale), [activePage, locale]);
  const localizedNavigation = useMemo(() => localizeResolvedConsoleNavigation(activePage, locale), [activePage, locale]);
  // Menu presentation is the three-state visibility resolution: allowed
  // entries open normally, locked entries stay discoverable and navigate to
  // the access-denied state, hidden entries (policy) are not rendered.
  const groups = useMemo(() => resolveConsoleNavigationVisibility(
    localizeConsoleNavigation(locale),
    account.authorization,
    ...(menuVisibilityPolicy === undefined ? [] : [menuVisibilityPolicy] as const),
  ), [account.authorization, locale, menuVisibilityPolicy]);
  const navigation = localizedNavigation;
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [commandOpen, setCommandOpen] = useState(false);
  const userSubtext = account.status === 'loading'
    ? messages.accountLoading
    : account.user?.username || account.user?.email || null;
  const organizationLabel = account.organization?.name ?? account.organization?.id ?? messages.organizationUnavailable;
  const [expandedGroups, setExpandedGroups] = useState<ReadonlySet<string>>(
    () => new Set([navigation.group.id]),
  );

  useEffect(() => {
    setExpandedGroups((current) => new Set(current).add(navigation.group.id));
  }, [navigation.group.id]);

  // The right-hand pane is the scroll container, so every route change —
  // including pages within the group already expanded and sub-routes such
  // as the agent editor — starts scrolled to the top of the new page.
  const scrollResetKey = routeKey ?? activePage;
  useEffect(() => {
    setMobileOpen(false);
    window.scrollTo({ top: 0, behavior: 'instant' });
    const mainContent = document.getElementById('main-content');
    if (mainContent !== null) mainContent.scrollTop = 0;
  }, [scrollResetKey]);

  useEffect(() => {
    const handleShortcut = (event: KeyboardEvent): void => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLocaleLowerCase() === 'k') {
        event.preventDefault();
        setCommandOpen(true);
      }
    };
    window.addEventListener('keydown', handleShortcut);
    return () => window.removeEventListener('keydown', handleShortcut);
  }, []);

  const navigate = (pageId: ConsolePageId): void => {
    onNavigate(pageId);
    setCommandOpen(false);
  };

  const toggleGroup = (groupId: string): void => {
    if (collapsed) {
      setCollapsed(false);
      setExpandedGroups((current) => new Set(current).add(groupId));
      return;
    }
    setExpandedGroups((current) => {
      const next = new Set(current);
      if (next.has(groupId)) next.delete(groupId);
      else next.add(groupId);
      return next;
    });
  };

  const toggleSidebar = (): void => {
    if (window.matchMedia('(max-width: 720px)').matches) {
      setMobileOpen(false);
      return;
    }
    setCollapsed((value) => !value);
  };

  return (
    <div className={`ea-app${collapsed ? ' is-collapsed' : ''}${mobileOpen ? ' is-mobile-open' : ''}${density === 'compact' ? ' is-compact' : ''}`}>
      {mobileOpen ? <button className="ea-sidebar-backdrop" type="button" aria-label={messages.closeNavigation} onClick={() => setMobileOpen(false)} /> : null}
      <header className="ea-topbar">
        <button className="ea-icon-button ea-mobile-menu" type="button" aria-label={mobileOpen ? messages.closeNavigation : messages.openNavigation} onClick={() => setMobileOpen((value) => !value)}>
          {mobileOpen ? (
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18" /></svg>
          ) : (
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d="M4 6h16M4 12h16M4 18h16" /></svg>
          )}
        </button>
        <div className="ea-header-brand ea-brand">
          {brand?.logoUrl
            ? <img className="ea-brand-mark ea-brand-logo" src={brand.logoUrl} alt="" aria-hidden="true" />
            : <span className="ea-brand-mark" aria-hidden="true"><svg viewBox="0 0 32 32" width="26" height="26"><path fill="currentColor" d="M6 7h7v7H6zm13 0h7v7h-7zM6 20h7v6H6zm13 0h7v6h-7z" /></svg></span>}
          <span className="ea-brand-copy"><strong>{consoleBrandName}</strong><small>{common.appName}</small></span>
          <button className="ea-icon-button ea-collapse-button" type="button" aria-label={mobileOpen ? messages.closeNavigation : collapsed ? messages.expandSidebar : messages.collapseSidebar} onClick={toggleSidebar}>
            {mobileOpen ? (
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18" /></svg>
            ) : (
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d="m14 6-6 6 6 6" /></svg>
            )}
          </button>
        </div>
        <div className="ea-header-context">
          <div className="ea-workspace-switcher" aria-label={messages.currentOrganization} title={organizationLabel}>
            <span className="ea-org-logo" aria-hidden="true">{[...organizationLabel][0] ?? '·'}</span>
            <span className="ea-org-copy"><strong>{organizationLabel}</strong><small>{messages.enterpriseManagement}</small></span>
          </div>
          <span className="ea-header-divider" aria-hidden="true" />
          <details className="ea-module-menu">
            <summary className="ea-module-trigger" aria-label={messages.switchModule}>
              <span className="ea-module-trigger-icon"><ConsoleIcon id={activeModule.icon} filled /></span>
              <span className="ea-module-trigger-copy"><strong>{activeModule.label}</strong><small>{messages.currentModule}</small></span>
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="m7 10 5 5 5-5" /></svg>
            </summary>
            <div className="ea-module-popover" aria-label={messages.module}>
              <p className="ea-module-popover-label">{messages.module}</p>
              {[activeModule].map((module) => {
                const active = module.id === activeModule.id;
                return (
                  <button
                    key={module.id}
                    className={`ea-module-option${active ? ' is-active' : ''}`}
                    type="button"
                    aria-current={active ? 'page' : undefined}
                    onClick={(event) => {
                      event.currentTarget.closest('details')?.removeAttribute('open');
                      navigate(module.landingPage);
                    }}
                  >
                    <span className="ea-module-option-icon"><ConsoleIcon id={module.icon} filled={active} /></span>
                    <span className="ea-module-option-copy"><strong>{module.label}</strong><small>{module.description}</small></span>
                    {active ? <svg className="ea-module-option-check" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true"><path d="m5 12 4 4L19 6" /></svg> : null}
                  </button>
                );
              })}
            </div>
          </details>
        </div>
        <div className="ea-topbar-actions">
          <button className="ea-search-trigger" type="button" aria-label={common.searchLabel} onClick={() => setCommandOpen(true)}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5" /><path d="m16 16 4.5 4.5" /></svg>
            <span>{messages.search}</span><kbd>⌘ K</kbd>
          </button>
          <button className="ea-icon-button" type="button" aria-label={theme.resolvedMode === 'light' ? messages.switchDark : messages.switchLight} onClick={theme.toggleTheme}>
            {theme.resolvedMode === 'light' ? (
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d="M20.5 14.2A8.5 8.5 0 0 1 9.8 3.5 8.5 8.5 0 1 0 20.5 14.2Z" /></svg>
            ) : (
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><circle cx="12" cy="12" r="4" /><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5" /></svg>
            )}
          </button>
          <details className="ea-popover-host">
            <summary className="ea-user-trigger" aria-label={messages.userMenu}>
              <AccountAvatar account={account} />
              <span className="ea-user-copy">
                <strong>{account.user?.displayName || messages.accountUnavailable}</strong>
                {userSubtext !== null ? <small>{userSubtext}</small> : null}
              </span>
              <svg className="ea-user-chevron" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="m7 10 5 5 5-5" /></svg>
            </summary>
            <div className="ea-popover ea-user-popover" aria-live="polite">
              <div className="ea-user-menu-head">
                <AccountAvatar account={account} />
                <span className="ea-user-menu-head-copy">
                  <strong>{account.user?.displayName || messages.accountUnavailable}</strong>
                  {account.user ? <p>{account.user.email || account.user.username}</p> : null}
                </span>
              </div>
              {account.status === 'loading' ? <p>{messages.accountLoading}</p> : null}
              {account.status === 'error' ? <p className="ea-account-error">{messages.accountLoadFailed}</p> : null}
              {account.status === 'error' ? <button type="button" onClick={account.retry}>{messages.retry}</button> : null}
              <button type="button" onClick={(event) => { event.currentTarget.closest('details')?.removeAttribute('open'); navigate('appearance'); }}>{messages.themeAppearance}</button>
              <button type="button" onClick={(event) => { event.currentTarget.closest('details')?.removeAttribute('open'); navigate('company-info'); }}>{messages.companyAccountSettings}</button>
              <span className="ea-menu-divider" aria-hidden="true" />
              <label className="ea-language-switch">
                <span>{messages.language}</span>
                <select
                  value={locale}
                  onChange={(event) => {
                    const nextLocale = CONSOLE_LOCALES.find((candidate) => candidate === event.target.value);
                    if (nextLocale !== undefined) setLocale(nextLocale);
                  }}
                  aria-label={messages.language}
                >
                  <option value="zh-CN">{messages.languageZhCn}</option>
                  <option value="en-US">{messages.languageEnglish}</option>
                </select>
              </label>
              <span className="ea-menu-divider" aria-hidden="true" />
              <button className="ea-account-signout" type="button" disabled={account.isSigningOut} onClick={() => { void account.signOut().catch(() => undefined); }}>
                {account.isSigningOut ? messages.signingOut : messages.signOut}
              </button>
            </div>
          </details>
        </div>
      </header>

      <aside className="ea-sidebar" aria-label={messages.navigation}>
        <nav className="ea-nav">
          {groups.map((resolvedGroup) => (
            <NavigationGroup
              key={resolvedGroup.group.id}
              resolvedGroup={resolvedGroup}
              activePage={activePage}
              noPermissionLabel={common.noPermission}
              expanded={expandedGroups.has(resolvedGroup.group.id)}
              collapsed={collapsed}
              onToggle={() => toggleGroup(resolvedGroup.group.id)}
              onNavigate={navigate}
            />
          ))}
        </nav>

        <div className="ea-sidebar-footer">
          <span className="ea-footer-dot" />
          <span><strong>{messages.sdkworkEnterprise}</strong><small>{messages.controlledBoundaries}</small></span>
        </div>
      </aside>

      <div className="ea-workspace">
        <main id="main-content" className="ea-content" tabIndex={-1}>{children}</main>
      </div>
      {commandOpen ? <CommandPalette groups={groups} onClose={() => setCommandOpen(false)} onNavigate={navigate} /> : null}
    </div>
  );
}

function AccountAvatar({ account }: { readonly account: EnterpriseAdminAccount }) {
  const [failed, setFailed] = useState(false);
  const avatarUrl = account.user?.avatarUrl;
  useEffect(() => setFailed(false), [avatarUrl]);

  return (
    <span className="ea-avatar" aria-hidden="true">
      {avatarUrl && !failed
        ? <img src={avatarUrl} alt="" loading="lazy" onError={() => setFailed(true)} />
        : account.user?.initials || '—'}
    </span>
  );
}

interface NavigationGroupProps {
  readonly resolvedGroup: ResolvedConsoleNavigationGroup;
  readonly activePage: ConsolePageId;
  readonly noPermissionLabel: string;
  readonly expanded: boolean;
  readonly collapsed: boolean;
  readonly onToggle: () => void;
  readonly onNavigate: (pageId: ConsolePageId) => void;
}

function NavLockIcon() {
  return (
    <svg className="ea-nav-lock" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><rect x="4" y="10" width="16" height="11" rx="2" /><path d="M7 10V7a5 5 0 0 1 10 0v3" /></svg>
  );
}

function NavigationGroup({ resolvedGroup, activePage, noPermissionLabel, expanded, collapsed, onToggle, onNavigate }: NavigationGroupProps) {
  const { group, entries } = resolvedGroup;
  const containsActive = entries.some(({ entry }) => entry.id === activePage);
  const singlePage = group.pageId !== undefined && entries.length === 1;
  const icon = <ConsoleIcon id={group.icon} filled={containsActive} />;

  if (singlePage) {
    const pageId = group.pageId ?? activePage;
    const locked = entries[0]?.access === 'locked';
    const label = locked ? `${group.label} (${noPermissionLabel})` : group.label;
    return (
      <button className={`ea-nav-item${containsActive ? ' is-active' : ''}${locked ? ' is-locked' : ''}`} type="button" aria-current={containsActive ? 'page' : undefined} aria-disabled={locked || undefined} aria-label={locked ? label : undefined} title={(collapsed || locked) ? label : undefined} onClick={() => onNavigate(pageId)}>
        <span className="ea-nav-icon">{icon}</span><span className="ea-nav-item-copy"><strong>{group.label}</strong></span>{locked ? <NavLockIcon /> : null}
      </button>
    );
  }

  return (
    <div className={`ea-nav-group${containsActive ? ' has-active' : ''}`}>
      <button className="ea-nav-item ea-nav-group-trigger" type="button" aria-expanded={expanded} title={collapsed ? group.label : undefined} onClick={onToggle}>
        <span className="ea-nav-icon">{icon}</span><span className="ea-nav-item-copy"><strong>{group.label}</strong></span>
        <svg className={`ea-chevron${expanded ? ' is-expanded' : ''}`} width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="m9 6 6 6-6 6" /></svg>
      </button>
      {expanded ? (
        <div className="ea-nav-children">
          {entries.map(({ entry, access }) => {
            const locked = access === 'locked';
            return (
              <button key={entry.id} className={`ea-nav-child${entry.id === activePage ? ' is-active' : ''}${locked ? ' is-locked' : ''}`} type="button" aria-current={entry.id === activePage ? 'page' : undefined} aria-disabled={locked || undefined} aria-label={locked ? `${entry.label} (${noPermissionLabel})` : undefined} title={locked ? `${entry.label} (${noPermissionLabel})` : undefined} onClick={() => onNavigate(entry.id)}>
                <span>{entry.label}</span>{locked ? <NavLockIcon /> : null}
              </button>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}
