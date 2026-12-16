import {
  isConsolePageAuthorized,
  type ConsoleAuthorizationProjection,
  type ConsoleMenuVisibility,
  type ConsoleMenuVisibilityController,
  type ConsoleMenuVisibilityPolicy,
  type ConsolePageId,
} from '@sdkwork/enterprise-admin-pc-core';
import { showErrorToast, showSuccessToast } from '@sdkwork/enterprise-admin-pc-core';
import { formatPersonalizationMessage, personalizationMessagesFor, type PersonalizationLocale } from '../i18n.ts';
import { projectWorkspacePreferences, type WorkspaceDensity } from '../services/enterpriseAdminPersonalizationService.ts';
import type { WorkspacePreferenceController } from '../hooks/useWorkspacePreferences.ts';
import './workspace.css';

export interface WorkspacePageLink {
  readonly id: ConsolePageId;
  readonly label: string;
}

export interface WorkspaceNavigationPageLink extends WorkspacePageLink {
  readonly groupId: string;
  readonly groupLabel: string;
}

export interface AdminWorkspacePageProps {
  readonly controller: WorkspacePreferenceController;
  readonly authorization: ConsoleAuthorizationProjection;
  readonly availablePages: readonly WorkspacePageLink[];
  /** Full localized navigation for the menu-display editor; optional for tests/embeds. */
  readonly navigationPages?: readonly WorkspaceNavigationPageLink[];
  /** Menu-visibility controller; the editor panel renders only when provided. */
  readonly menuVisibility?: ConsoleMenuVisibilityController;
  readonly locale: PersonalizationLocale;
  readonly onNavigate: (pageId: ConsolePageId) => void;
}

export function AdminWorkspacePage({ controller, authorization, availablePages, navigationPages, menuVisibility, locale, onNavigate }: AdminWorkspacePageProps) {
  const messages = personalizationMessagesFor(locale);
  const labels = new Map(availablePages.map((page) => [page.id, page.label]));
  const labelFor = (pageId: ConsolePageId): string => labels.get(pageId) ?? pageId;
  const visible = projectWorkspacePreferences(controller.preferences, authorization);

  const commit = async (updater: Parameters<WorkspacePreferenceController['update']>[0]): Promise<void> => {
    const saved = await controller.update(updater);
    if (saved) showSuccessToast(messages.saved);
    else showErrorToast(messages.saveFailed);
  };

  if (!isConsolePageAuthorized(authorization, 'workspace')) {
    return <section className="ea-page-stack ea-workspace-page" role="alert"><h1>{messages.permissionDenied}</h1><p>{messages.authorizationHint}</p></section>;
  }
  if (controller.status === 'loading') return <section className="ea-loading" role="status"><span className="ea-spinner" /><strong>{messages.loading}</strong></section>;
  if (controller.status === 'error') {
    return <section className="ea-page-stack ea-workspace-page" role="alert"><h1>{controller.errorCode === 'PERMISSION' ? messages.permissionDenied : messages.unavailable}</h1><p>{messages.error}</p><button type="button" className="ea-button" onClick={controller.retry}>{messages.retry}</button></section>;
  }

  const addFavorite = (pageId: ConsolePageId): void => {
    if (controller.preferences.favoritePages.includes(pageId) || controller.preferences.favoritePages.length >= 12) return;
    void commit((current) => ({ ...current, favoritePages: [...current.favoritePages, pageId] }));
  };
  const moveFavorite = (pageId: ConsolePageId, direction: -1 | 1): void => {
    void commit((current) => {
      const visibleFavorites = current.favoritePages.filter((candidate) => isConsolePageAuthorized(authorization, candidate));
      const visibleIndex = visibleFavorites.indexOf(pageId);
      const targetPageId = visibleFavorites[visibleIndex + direction];
      if (visibleIndex < 0 || targetPageId === undefined) return current;
      const index = current.favoritePages.indexOf(pageId);
      const target = current.favoritePages.indexOf(targetPageId);
      const favoritePages = [...current.favoritePages];
      [favoritePages[index], favoritePages[target]] = [favoritePages[target]!, favoritePages[index]!];
      return { ...current, favoritePages };
    });
  };
  const candidates = availablePages.filter((page) => page.id !== 'workspace' && isConsolePageAuthorized(authorization, page.id) && !controller.preferences.favoritePages.includes(page.id));

  return (
    <section className="ea-page-stack ea-workspace-page">
      <h1 className="ea-sr-only">{messages.title}</h1>
      <div className="ea-workspace-grid">
        <article className="ea-panel ea-workspace-favorites">
          <h2>{messages.favoritesTitle}</h2><p>{messages.favoritesHint}</p>
          {visible.favoritePages.length === 0 ? <p className="ea-empty">{messages.favoritesEmpty}</p> : (
            <ol className="ea-workspace-list">
              {visible.favoritePages.map((pageId, index) => (
                <li key={pageId}>
                  <button type="button" className="ea-workspace-link" onClick={() => onNavigate(pageId)}>{formatPersonalizationMessage(messages.open, { page: labelFor(pageId) })}</button>
                  <span className="ea-workspace-actions">
                    <button type="button" className="ea-button" disabled={controller.saving || index === 0} aria-label={formatPersonalizationMessage(messages.moveUp, { page: labelFor(pageId) })} onClick={() => moveFavorite(pageId, -1)}>↑</button>
                    <button type="button" className="ea-button" disabled={controller.saving || index === visible.favoritePages.length - 1} aria-label={formatPersonalizationMessage(messages.moveDown, { page: labelFor(pageId) })} onClick={() => moveFavorite(pageId, 1)}>↓</button>
                    <button type="button" className="ea-button" disabled={controller.saving} aria-label={formatPersonalizationMessage(messages.remove, { page: labelFor(pageId) })} onClick={() => { void commit((current) => ({ ...current, favoritePages: current.favoritePages.filter((id) => id !== pageId) })); }}>×</button>
                  </span>
                </li>
              ))}
            </ol>
          )}
        </article>
        <article className="ea-panel">
          <h2>{messages.densityTitle}</h2>
          <label>{messages.densityTitle}<select value={controller.preferences.density} disabled={controller.saving} onChange={(event) => { const density: WorkspaceDensity = event.target.value === 'compact' ? 'compact' : 'comfortable'; void commit((current) => ({ ...current, density })); }}><option value="comfortable">{messages.comfortable}</option><option value="compact">{messages.compact}</option></select></label>
        </article>
        <article className="ea-panel">
          <h2>{messages.recentTitle}</h2><p>{messages.recentHint}</p>
          {visible.recentPages.length === 0 ? <p className="ea-empty">{messages.recentEmpty}</p> : <ul className="ea-workspace-list">{visible.recentPages.map((entry) => <li key={entry.pageId}><button type="button" className="ea-workspace-link" onClick={() => onNavigate(entry.pageId)}>{labelFor(entry.pageId)}</button><time dateTime={entry.visitedAt}>{new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(entry.visitedAt))}</time></li>)}</ul>}
        </article>
        <article className="ea-panel">
          <h2>{messages.addTitle}</h2><p>{messages.addHint}</p>
          {candidates.length === 0 ? <p className="ea-empty">{messages.favoritesEmpty}</p> : <div className="ea-workspace-candidates">{candidates.map((page) => <button key={page.id} type="button" className="ea-button" disabled={controller.saving || controller.preferences.favoritePages.length >= 12} aria-label={formatPersonalizationMessage(messages.add, { page: page.label })} onClick={() => addFavorite(page.id)}>+ {page.label}</button>)}</div>}
        </article>
      </div>
      {menuVisibility !== undefined && navigationPages !== undefined && navigationPages.length > 0 ? (
        <MenuVisibilityPanel controller={menuVisibility} navigationPages={navigationPages} messages={messages} />
      ) : null}
      <p className="ea-workspace-authorization">{messages.authorizationHint}</p>
    </section>
  );
}

type MenuVisibilityChoice = ConsoleMenuVisibility | 'auto';

function MenuVisibilityPanel({ controller, navigationPages, messages }: {
  readonly controller: ConsoleMenuVisibilityController;
  readonly navigationPages: readonly WorkspaceNavigationPageLink[];
  readonly messages: ReturnType<typeof personalizationMessagesFor>;
}) {
  const groups: { readonly groupId: string; readonly groupLabel: string; readonly pages: readonly WorkspaceNavigationPageLink[] }[] = [];
  for (const page of navigationPages) {
    const existing = groups.find((group) => group.groupId === page.groupId);
    if (existing === undefined) groups.push({ groupId: page.groupId, groupLabel: page.groupLabel, pages: [page] });
    else groups.splice(groups.indexOf(existing), 1, { ...existing, pages: [...existing.pages, page] });
  }

  const commit = async (next: ConsoleMenuVisibilityPolicy): Promise<void> => {
    const saved = await controller.update(next);
    if (saved) showSuccessToast(messages.saved);
    else showErrorToast(messages.saveFailed);
  };
  const withGroup = (groupId: string, choice: MenuVisibilityChoice): ConsoleMenuVisibilityPolicy => {
    const groupsOverride = { ...controller.policy.groups };
    if (choice === 'auto') delete groupsOverride[groupId];
    else groupsOverride[groupId] = choice;
    return { ...controller.policy, groups: groupsOverride };
  };
  const withPage = (pageId: ConsolePageId, choice: MenuVisibilityChoice): ConsoleMenuVisibilityPolicy => {
    const pagesOverride = { ...controller.policy.pages };
    if (choice === 'auto') delete pagesOverride[pageId];
    else pagesOverride[pageId] = choice;
    return { ...controller.policy, pages: pagesOverride };
  };
  const choiceOf = (value: ConsoleMenuVisibility | undefined): MenuVisibilityChoice => value ?? 'auto';
  const disabled = controller.saving || controller.status !== 'ready';

  return (
    <article className="ea-panel ea-menu-visibility-panel">
      <h2>{messages.menuTitle}</h2><p>{messages.menuHint}</p>
      {controller.status === 'error' ? (
        <p role="alert">{messages.menuUnavailable} <button type="button" className="ea-button" onClick={controller.retry}>{messages.retry}</button></p>
      ) : controller.status === 'loading' ? (
        <p role="status">{messages.loading}</p>
      ) : (
        <>
          <label>{messages.menuDefault}<select aria-label={messages.menuDefault} value={controller.policy.defaultVisibility} disabled={disabled} onChange={(event) => { void commit({ ...controller.policy, defaultVisibility: event.target.value === 'hidden' ? 'hidden' : 'locked' }); }}><option value="locked">{messages.menuLocked}</option><option value="hidden">{messages.menuHidden}</option></select></label>
          <div className="ea-menu-visibility-groups">
            {groups.map((group) => (
              <section key={group.groupId} className="ea-menu-visibility-group" aria-label={group.groupLabel}>
                <div className="ea-menu-visibility-group-head">
                  <h3>{group.groupLabel}</h3>
                  <select aria-label={formatPersonalizationMessage(messages.menuGroupVisibility, { group: group.groupLabel })} value={choiceOf(controller.policy.groups?.[group.groupId])} disabled={disabled} onChange={(event) => { void commit(withGroup(group.groupId, event.target.value as MenuVisibilityChoice)); }}>
                    <option value="auto">{messages.menuAuto}</option>
                    <option value="locked">{messages.menuLocked}</option>
                    <option value="hidden">{messages.menuHidden}</option>
                  </select>
                </div>
                <div className="ea-menu-visibility-pages">
                  {group.pages.map((page) => (
                    <div key={page.id} className="ea-menu-visibility-page">
                      <label>{page.label}<select aria-label={formatPersonalizationMessage(messages.menuPageVisibility, { page: page.label })} value={choiceOf(controller.policy.pages?.[page.id])} disabled={disabled} onChange={(event) => { void commit(withPage(page.id, event.target.value as MenuVisibilityChoice)); }}>
                        <option value="auto">{messages.menuAuto}</option>
                        <option value="locked">{messages.menuLocked}</option>
                        <option value="hidden">{messages.menuHidden}</option>
                      </select></label>
                    </div>
                  ))}
                </div>
              </section>
            ))}
          </div>
        </>
      )}
    </article>
  );
}

