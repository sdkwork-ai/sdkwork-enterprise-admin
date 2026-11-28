import { useEffect, useState, type ReactNode } from 'react';
import {
  consoleNavigation,
  type ConsoleNavigationGroup,
  type ConsolePageId,
  type ResolvedConsoleNavigation,
} from '@sdkwork/enterprise-admin-pc-core';
import { CommandPalette } from './components/CommandPalette.js';
import { ConsoleIcon } from './components/ConsoleIcon.js';
import type { ConsoleThemeMode } from '../hooks/useConsoleTheme.js';
import { shellCommonZhCn } from './i18n/zh-CN/shell/common.js';

interface EnterpriseAdminShellProps {
  readonly activePage: ConsolePageId;
  readonly navigation: ResolvedConsoleNavigation;
  readonly onNavigate: (pageId: ConsolePageId) => void;
  readonly themeMode: ConsoleThemeMode;
  readonly onToggleTheme: () => void;
  readonly children: ReactNode;
}

export function EnterpriseAdminShell({
  activePage,
  navigation,
  onNavigate,
  themeMode,
  onToggleTheme,
  children,
}: EnterpriseAdminShellProps) {
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [commandOpen, setCommandOpen] = useState(false);
  const organization = '星海科技';
  const [expandedGroups, setExpandedGroups] = useState<ReadonlySet<string>>(
    () => new Set([navigation.group.id]),
  );

  useEffect(() => {
    setExpandedGroups((current) => new Set(current).add(navigation.group.id));
    setMobileOpen(false);
    window.scrollTo({ top: 0, behavior: 'instant' });
  }, [navigation.group.id]);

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
    setExpandedGroups((current) => {
      const next = new Set(current);
      if (next.has(groupId)) next.delete(groupId);
      else next.add(groupId);
      return next;
    });
  };

  return (
    <div className={`ea-app${collapsed ? ' is-collapsed' : ''}${mobileOpen ? ' is-mobile-open' : ''}`}>
      <a className="ea-skip-link" href="#main-content">{shellCommonZhCn.skipToContent}</a>
      {mobileOpen ? <button className="ea-sidebar-backdrop" type="button" aria-label="关闭导航" onClick={() => setMobileOpen(false)} /> : null}
      <aside className="ea-sidebar" aria-label="企业控制台导航">
        <div className="ea-brand">
          <span className="ea-brand-mark" aria-hidden="true"><svg viewBox="0 0 32 32" width="26" height="26"><path fill="currentColor" d="M6 7h7v7H6zm13 0h7v7h-7zM6 20h7v6H6zm13 0h7v6h-7z" /></svg></span>
          <span className="ea-brand-copy"><strong>SDKWork</strong><small>{shellCommonZhCn.appName}</small></span>
          <button className="ea-icon-button ea-collapse-button" type="button" aria-label={collapsed ? '展开侧边栏' : '收起侧边栏'} onClick={() => setCollapsed((value) => !value)}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d="m14 6-6 6 6 6" /></svg>
          </button>
        </div>

        <div className="ea-workspace-switcher">
          <span className="ea-org-logo">星</span>
          <span className="ea-org-copy"><strong>{organization}</strong><small>旗舰版</small></span>
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="m7 10 5 5 5-5" /></svg>
        </div>

        <nav className="ea-nav">
          <p className="ea-nav-label">工作空间</p>
          {consoleNavigation.map((group) => (
            <NavigationGroup
              key={group.id}
              group={group}
              activePage={activePage}
              expanded={expandedGroups.has(group.id)}
              collapsed={collapsed}
              onToggle={() => toggleGroup(group.id)}
              onNavigate={navigate}
            />
          ))}
        </nav>

        <div className="ea-sidebar-footer">
          <span className="ea-footer-dot" />
          <span><strong>企业版服务正常</strong><small>独立部署 · 数据隔离</small></span>
        </div>
      </aside>

      <div className="ea-workspace">
        <header className="ea-topbar">
          <div className="ea-topbar-heading">
            <button className="ea-icon-button ea-mobile-menu" type="button" aria-label="打开导航" onClick={() => setMobileOpen(true)}>
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d="M4 6h16M4 12h16M4 18h16" /></svg>
            </button>
            <div>
              <p className="ea-breadcrumb">{navigation.group.label}<span>/</span>{navigation.item.label}</p>
              <h1>{navigation.item.label}</h1>
            </div>
          </div>
          <div className="ea-topbar-actions">
            <button className="ea-search-trigger" type="button" onClick={() => setCommandOpen(true)}>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5" /><path d="m16 16 4.5 4.5" /></svg>
              <span>搜索</span><kbd>⌘ K</kbd>
            </button>
            <span className="ea-preview-badge">{shellCommonZhCn.preview}</span>
            <button className="ea-icon-button" type="button" aria-label={themeMode === 'light' ? '切换到深色模式' : '切换到浅色模式'} onClick={onToggleTheme}>
              {themeMode === 'light' ? (
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d="M20.5 14.2A8.5 8.5 0 0 1 9.8 3.5 8.5 8.5 0 1 0 20.5 14.2Z" /></svg>
              ) : (
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><circle cx="12" cy="12" r="4" /><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5" /></svg>
              )}
            </button>
            <details className="ea-popover-host">
              <summary className="ea-icon-button" aria-label="通知">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4" /></svg>
                <span className="ea-notification-dot" />
              </summary>
              <div className="ea-popover ea-notification-popover"><strong>通知中心</strong><p>旗舰版席位剩余 48 个，可继续分配给新成员。</p><small>11 分钟前</small></div>
            </details>
            <details className="ea-popover-host">
              <summary className="ea-user-trigger" aria-label="用户菜单"><span className="ea-avatar">林</span><span className="ea-user-copy"><strong>林知远</strong><small>超级管理员</small></span></summary>
              <div className="ea-popover ea-user-popover"><strong>林知远</strong><p>lin.zhiyuan@acme.cn</p><button type="button" onClick={() => navigate('company-info')}>企业与账号设置</button></div>
            </details>
          </div>
        </header>
        <main id="main-content" className="ea-content" tabIndex={-1}>{children}</main>
      </div>
      {commandOpen ? <CommandPalette onClose={() => setCommandOpen(false)} onNavigate={navigate} /> : null}
    </div>
  );
}

interface NavigationGroupProps {
  readonly group: ConsoleNavigationGroup;
  readonly activePage: ConsolePageId;
  readonly expanded: boolean;
  readonly collapsed: boolean;
  readonly onToggle: () => void;
  readonly onNavigate: (pageId: ConsolePageId) => void;
}

function NavigationGroup({ group, activePage, expanded, collapsed, onToggle, onNavigate }: NavigationGroupProps) {
  const containsActive = group.children.some((entry) => entry.id === activePage);
  const singlePage = group.pageId !== undefined && group.children.length === 1;
  const icon = <ConsoleIcon id={group.icon} filled={containsActive} />;

  if (singlePage) {
    return (
      <button className={`ea-nav-item${containsActive ? ' is-active' : ''}`} type="button" aria-current={containsActive ? 'page' : undefined} title={collapsed ? group.label : undefined} onClick={() => onNavigate(group.pageId ?? activePage)}>
        <span className="ea-nav-icon">{icon}</span><span className="ea-nav-item-copy"><strong>{group.label}</strong></span>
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
          {group.children.map((entry) => (
            <button key={entry.id} className={`ea-nav-child${entry.id === activePage ? ' is-active' : ''}`} type="button" aria-current={entry.id === activePage ? 'page' : undefined} onClick={() => onNavigate(entry.id)}>
              <span>{entry.label}</span>
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}
