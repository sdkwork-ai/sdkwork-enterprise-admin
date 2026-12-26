import { render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  CONSOLE_MENU_HIDDEN_PAGE_IDS,
  consoleNavigation,
  setConsoleLocale,
  type ConsolePort,
  type EnterpriseAdminRuntimeStatus,
  type OrganizationPort,
  type WorkspacePreferenceController,
} from '@sdkwork/enterprise-admin-pc-core';
import type { EnterpriseAdminAccount } from '../src/account';
import { EnterpriseAdminApp } from '../src/EnterpriseAdminApp';
import { consolePageRegistry } from '../src/pageRegistry';

/**
 * Commercial-readiness route coverage for the PC console.
 *
 * For every id in the `ConsolePageId` union this suite renders the real
 * `EnterpriseAdminApp` with an EMPTY `pageRenderers` map so the generic console
 * page registry (lazy `consolePageRegistry` entries) is the only rendering
 * path. It proves each routable route resolves its lazy page under `Suspense`,
 * renders a heading or an honest status region, and never leaves an empty page
 * or an unhandled rejection behind. Product-hidden menu pages (`suites`,
 * `agents`) keep their registry entries but render the access-denied state,
 * asserted separately.
 *
 * The canonical page list is derived from the core navigation authority
 * (`packages/sdkwork-enterprise-admin-pc-core/src/navigation.ts`) instead of a
 * hand-maintained copy, so a new route that is not covered makes this suite
 * fail instead of silently shipping untested.
 */

/** All routable routes, derived from the core navigation authority. */
const CONSOLE_PAGE_IDS = consoleNavigation.flatMap((group) => group.children.map((entry) => entry.id));

/**
 * Product-hidden menu pages (`suites`, `agents`): still declared routes with
 * registry entries, but the shell never renders their page — the sidebar
 * entry is absent and a direct URL lands on the access-denied state. The
 * generic render loop below therefore covers only routable pages; the
 * dedicated hidden-route tests assert the hidden behavior.
 */
const MENU_HIDDEN_PAGE_IDS: readonly string[] = [...CONSOLE_MENU_HIDDEN_PAGE_IDS];
const ROUTABLE_PAGE_IDS = CONSOLE_PAGE_IDS.filter((pageId) => !MENU_HIDDEN_PAGE_IDS.includes(pageId));

/** Ownerless capabilities confirmed in the page/SDK matrix (REVIEW-20261129 §4). */
const CONFIRMED_NO_OWNER_PAGE_IDS = ['account-egress', 'suites'] as const;

/**
 * Copy asserted from the shell catalogs
 * (`src/i18n/en-US/enterprise/shell/shell.ts`). Both messages are exported as
 * `pageNoOwner` / `pageIntegrationUnavailable`.
 */
const NO_OWNER_COPY = 'This capability has no confirmed owning independent module yet.';
const INTEGRATION_COPY = 'This capability is not connected to an owning independent-module SDK.';
const PAGE_UNAVAILABLE_COPY = 'Page unavailable';

const RUNTIME: EnterpriseAdminRuntimeStatus = {
  profile: 'standalone',
  environment: 'test',
  apiBaseUrl: null,
  components: [],
};

const PREFERENCES: WorkspacePreferenceController = {
  status: 'ready',
  errorCode: null,
  preferences: { favoritePages: [], recentPages: [], density: 'comfortable' },
  saving: false,
  retry: () => undefined,
  update: async () => true,
  recordVisit: () => undefined,
};

const ACCOUNT: EnterpriseAdminAccount = {
  status: 'ready',
  error: false,
  authorization: { revision: 'test', permissionScopes: ['*'] },
  isSigningOut: false,
  organization: { id: 'org-qa', name: 'QA Organization' },
  user: { displayName: 'QA Operator', email: 'qa@sdkwork.test', initials: 'QA' },
  retry: () => undefined,
  signOut: async () => undefined,
};

function notExpected(operation: string): () => Promise<never> {
  return async () => {
    throw new Error(`${operation} must not be called while rendering a console page route.`);
  };
}

/**
 * Minimal in-memory port: reads resolve empty, mutations fail loudly because
 * route rendering must never trigger a write.
 */
function createConsolePort(): ConsolePort {
  return {
    list: async () => ({ items: [], total: 0, page: 1, pageSize: 8 }),
    create: notExpected('ConsolePort.create'),
    update: notExpected('ConsolePort.update'),
    remove: notExpected('ConsolePort.remove'),
    readSettings: async () => ({ values: {} }),
    saveSettings: async () => ({ values: {} }),
  };
}

/** Minimal in-memory organization port: reads resolve empty, mutations fail loudly. */
function createOrganizationPort(): OrganizationPort {
  return {
    listDepartments: async () => [],
    listDepartmentTemplates: async () => [],
    applyDepartmentTemplate: async () => ({ templateId: 'internet', rootDepartmentId: 'dept-1', createdCount: 0 }),
    listMembers: async () => ({ items: [], total: 0, page: 1, pageSize: 8 }),
    createDepartment: notExpected('OrganizationPort.createDepartment'),
    updateDepartment: notExpected('OrganizationPort.updateDepartment'),
    removeDepartment: notExpected('OrganizationPort.removeDepartment'),
    createMember: notExpected('OrganizationPort.createMember'),
    updateMember: notExpected('OrganizationPort.updateMember'),
    removeMember: notExpected('OrganizationPort.removeMember'),
    addMemberToDepartment: notExpected('OrganizationPort.addMemberToDepartment'),
    removeMemberFromDepartment: notExpected('OrganizationPort.removeMemberFromDepartment'),
    setMemberStatus: notExpected('OrganizationPort.setMemberStatus'),
    resetMemberPassword: notExpected('OrganizationPort.resetMemberPassword'),
    setMemberDepartments: notExpected('OrganizationPort.setMemberDepartments'),
    listOrganizationRoles: notExpected('OrganizationPort.listOrganizationRoles'),
    setMemberRoles: notExpected('OrganizationPort.setMemberRoles'),
    listOrganizationPositions: notExpected('OrganizationPort.listOrganizationPositions'),
    setMemberPositions: notExpected('OrganizationPort.setMemberPositions'),
  };
}

function pushRoute(path: string): void {
  window.history.pushState({}, '', path);
}

function renderConsole(): void {
  render(
    <EnterpriseAdminApp
      runtime={RUNTIME}
      uploadPort={null}
      account={ACCOUNT}
      preferences={PREFERENCES}
      consolePort={createConsolePort()}
      organizationPort={createOrganizationPort()}
      pageRenderers={{}}
    />,
  );
}

async function renderRoute(pageId: string): Promise<void> {
  pushRoute(`/${pageId}`);
  renderConsole();
  // Waiting for an h2 proves the lazy `consolePageRegistry` module resolved and
  // the Suspense fallback was replaced by the real route component. The timeout
  // is deliberately close to the 15s Vitest `testTimeout`: the whole suite
  // renders 46 full shell instances, and a cold lazy-chunk transform under
  // parallel project load has been observed to exceed 5s (a healthy page then
  // took 5.1s and failed). This guards the wait, not the assertion itself.
  const headings = await screen.findAllByRole('heading', { level: 2 }, { timeout: 12000 });
  const headingText = headings
    .map((heading) => heading.textContent?.trim() ?? '')
    .filter((text) => text.length > 0);
  expect(headingText.length, `/${pageId} must render a non-empty level-2 page heading`).toBeGreaterThan(0);
  // The Suspense fallback must be gone once the page rendered.
  expect(screen.queryByText('Loading page')).toBeNull();
}

/** Assert the honest "Page unavailable" status region and its exact reason copy. */
async function statusText(): Promise<string> {
  const status = await screen.findByRole('status', {}, { timeout: 12000 });
  return status.textContent ?? '';
}

const unhandledRejections: unknown[] = [];
const onUnhandledRejection = (reason: unknown): void => {
  unhandledRejections.push(reason);
};

beforeEach(() => {
  unhandledRejections.length = 0;
  process.on('unhandledRejection', onUnhandledRejection);
  setConsoleLocale('en-US');
  pushRoute('/');
});

afterEach(() => {
  process.off('unhandledRejection', onUnhandledRejection);
  setConsoleLocale('en-US');
  pushRoute('/');
  expect(unhandledRejections, 'route rendering must not produce unhandled promise rejections').toEqual([]);
});

describe('console page registry route coverage', () => {
  it('derives all 52 ConsolePageId routes from the navigation authority', () => {
    expect(CONSOLE_PAGE_IDS).toHaveLength(52);
    expect(new Set(CONSOLE_PAGE_IDS).size).toBe(52);
  });

  it('registers a lazy page component for every route id', () => {
    expect(Object.keys(consolePageRegistry).sort()).toEqual([...CONSOLE_PAGE_IDS].sort());
  });

  it.each(ROUTABLE_PAGE_IDS)(
    '/%s resolves its registry page and renders a heading or honest status without throwing',
    async (pageId) => {
      await renderRoute(pageId);

      expect(window.location.pathname).toBe(`/${pageId}`);
      const main = document.querySelector('main#main-content');
      expect(main, `/${pageId} must render inside the shell main landmark`).not.toBeNull();
      expect((main?.textContent ?? '').trim().length, `/${pageId} must not render an empty container`).toBeGreaterThan(0);
    },
  );

  it('account-egress renders the confirmed no-owner copy', async () => {
    await renderRoute('account-egress');
    const text = await statusText();
    expect(text).toContain(PAGE_UNAVAILABLE_COPY);
    expect(text).toContain(NO_OWNER_COPY);
    expect(text).not.toContain(INTEGRATION_COPY);
  });

  it('/suites is hidden from the menu and renders access-denied on direct URL', async () => {
    pushRoute('/suites');
    renderConsole();
    // The product-hidden page never renders: the shell gate resolves hidden
    // access and lands on the access-denied state instead of the no-owner page.
    const alert = await screen.findByRole('alert');
    expect(alert.textContent ?? '').toContain('Access denied');
    expect(screen.queryByText(PAGE_UNAVAILABLE_COPY)).toBeNull();
    // The sidebar must not offer the suites entry at all.
    expect(screen.queryByRole('button', { name: /Suite management/ })).toBeNull();
    expect(screen.queryByText('Suite management')).toBeNull();
  });

  it('/agents is hidden from the menu and renders access-denied on direct URL', async () => {
    pushRoute('/agents');
    renderConsole();
    const alert = await screen.findByRole('alert');
    expect(alert.textContent ?? '').toContain('Access denied');
    // The sidebar must not offer the enterprise agents entry at all.
    expect(screen.queryByRole('button', { name: /Enterprise agents/ })).toBeNull();
    expect(screen.queryByText('Enterprise agents')).toBeNull();
  });

  it('/agents/<agentId> editor route is hidden and renders access-denied on direct URL', async () => {
    pushRoute('/agents/agent-42');
    renderConsole();
    const alert = await screen.findByRole('alert');
    expect(alert.textContent ?? '').toContain('Access denied');
  });

  it.each([
    ['overview'],
    ['playbooks'],
    ['knowledge-bases'],
    ['memories'],
    ['models'],
    ['roles'],
    ['experts'],
    ['apps'],
    ['skills'],
    ['admin-logs'],
    ['conversation-logs'],
    ['subscription'],
    ['member-usage'],
    ['analytics'],
  ])('%s renders the integration-unavailable copy, not the no-owner copy', async (pageId) => {
    await renderRoute(pageId);
    const text = await statusText();
    expect(text).toContain(PAGE_UNAVAILABLE_COPY);
    expect(text).toContain(INTEGRATION_COPY);
    expect(text).not.toContain(NO_OWNER_COPY);
  });

  it('every confirmed no-owner capability is a registered route; suites and agents are menu-hidden', () => {
    for (const pageId of CONFIRMED_NO_OWNER_PAGE_IDS) {
      expect(CONSOLE_PAGE_IDS, `${pageId} must stay a registered navigation route`).toContain(pageId);
    }
    expect(MENU_HIDDEN_PAGE_IDS).toEqual(['suites', 'agents']);
    expect(CONSOLE_PAGE_IDS).toContain('agents');
  });
});
