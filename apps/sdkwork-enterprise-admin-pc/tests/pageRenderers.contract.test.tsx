import { fireEvent, render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  EnterpriseAdminApp,
  type ConsolePageRenderContext,
  type EnterpriseAdminAccount,
} from '@sdkwork/enterprise-admin-pc-shell';
import {
  setConsoleLocale,
  type ConsolePort,
  type ConsolePageId,
  type EnterpriseAdminRuntimeStatus,
  type OrganizationPort,
  type WorkspacePreferenceController,
} from '@sdkwork/enterprise-admin-pc-core';

/**
 * Renderer-injection contract for the PC console.
 *
 * The composition root injects capability admin pages through
 * `EnterpriseAdminApp.pageRenderers`. This suite proves the injected renderer
 * wins over the generic registry page, receives the documented render context
 * (`{ locale, route, onNavigate, onOpenAgent }`), and that the product-hidden
 * `agents` routes are withheld from renderer injection until the menu entry
 * is unhidden.
 */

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
    throw new Error(`${operation} must not be called while rendering an injected console page.`);
  };
}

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

type PageRenderers = Partial<Record<ConsolePageId, (context: ConsolePageRenderContext) => ReactNode>>;

function pushRoute(path: string): void {
  window.history.pushState({}, '', path);
}

/** Testing Library lookup with a timeout that tolerates parallel-suite CPU contention. */
function findText(text: string): Promise<HTMLElement> {
  return screen.findByText(text, {}, { timeout: 5000 });
}

function renderApp(pageRenderers: PageRenderers, organizationRequiredPages?: readonly ConsolePageId[]): void {
  render(
    <EnterpriseAdminApp
      runtime={RUNTIME}
      uploadPort={null}
      account={ACCOUNT}
      preferences={PREFERENCES}
      consolePort={createConsolePort()}
      organizationPort={createOrganizationPort()}
      pageRenderers={pageRenderers}
      {...(organizationRequiredPages === undefined ? {} : { organizationRequiredPages })}
    />,
  );
}

beforeEach(() => {
  setConsoleLocale('en-US');
  pushRoute('/');
});

afterEach(() => {
  setConsoleLocale('en-US');
  pushRoute('/');
});

describe('console page renderer injection contract', () => {
  it.each(['overview', 'models', 'orders', 'conversation-logs'] as const)(
    'the injected %s renderer replaces the registry page',
    async (pageId) => {
      pushRoute(`/${pageId}`);
      renderApp({ [pageId]: () => <p>{`SENTINEL:${pageId}`}</p> } as PageRenderers);

      expect(await findText(`SENTINEL:${pageId}`)).toBeTruthy();
      // The registry fallback for these ids renders a "Page unavailable" status
      // with a level-2 heading; neither may be present when the renderer wins.
      expect(screen.queryByText('Page unavailable')).toBeNull();
      expect(screen.queryByRole('heading', { level: 2 })).toBeNull();
    },
  );

  it('passes { locale, route, onNavigate, onOpenAgent } to an injected renderer', async () => {
    pushRoute('/overview');
    let captured: ConsolePageRenderContext | null = null;
    renderApp({
      overview: (context) => {
        captured = context;
        return <p>SENTINEL:OVERVIEW</p>;
      },
    });

    expect(await findText('SENTINEL:OVERVIEW')).toBeTruthy();
    expect(captured).not.toBeNull();
    const context = captured as ConsolePageRenderContext | null;
    expect(context).not.toBeNull();
    if (context === null) throw new Error('renderer context was not captured');
    expect(context.locale).toBe('en-US');
    expect(context.route).toEqual({ pageId: 'overview' });
    expect(context.route.agentId).toBeUndefined();
    expect(typeof context.onNavigate).toBe('function');
    expect(typeof context.onOpenAgent).toBe('function');
    expect(typeof context.onOpenExpert).toBe('function');
    expect(typeof context.onOpenMemory).toBe('function');
  });

  it('falls back to the generic registry page for a route without an injected renderer', async () => {
    pushRoute('/skills');
    renderApp({ overview: () => <p>SENTINEL:OVERVIEW</p> });

    // `skills` has no injected renderer here, so the registry CollectionPage
    // renders its honest unavailable status instead.
    expect(await findText('Page unavailable')).toBeTruthy();
    expect(screen.queryByText('SENTINEL:OVERVIEW')).toBeNull();
  });

  it('renders the honest organization-login-required state for tenant sessions on organization-bound pages', async () => {
    pushRoute('/accounts');
    let rendererCalled = false;
    renderApp(
      {
        accounts: () => {
          rendererCalled = true;
          return <p>SENTINEL:ACCOUNTS</p>;
        },
      },
      ['accounts'],
    );

    expect(await screen.findByText(/bound to one organization/i)).toBeTruthy();
    expect(rendererCalled).toBe(false);
    expect(screen.queryByText('SENTINEL:ACCOUNTS')).toBeNull();
  });

  it.each(['/agents', '/agents/agent-42'])(
    'withholds the product-hidden %s route from renderer injection',
    async (path) => {
      pushRoute(path);
      let rendererCalled = false;
      renderApp({
        agents: () => {
          rendererCalled = true;
          return <p>AGENTS:RENDERED</p>;
        },
      });

      expect((await screen.findByRole('alert')).textContent ?? '').toContain('Access denied');
      expect(rendererCalled).toBe(false);
      expect(screen.queryByText('AGENTS:RENDERED')).toBeNull();
      expect(window.location.pathname).toBe(path);
    },
  );

  it('forwards the expert editor route id to the experts renderer', async () => {
    pushRoute('/experts/editor/agent.expert.growth');
    const contexts: ConsolePageRenderContext[] = [];
    renderApp({
      experts: (context) => {
        contexts.push(context);
        return <p>{`EXPERT:${context.route.agentId ?? 'list'}`}</p>;
      },
    });

    expect(await findText('EXPERT:agent.expert.growth')).toBeTruthy();
    expect(window.location.pathname).toBe('/experts/editor/agent.expert.growth');
    expect(contexts.at(-1)?.route).toEqual({ pageId: 'experts', agentId: 'agent.expert.growth' });
  });

  it('routes onOpenExpert() calls from the experts renderer to the expert editor route', async () => {
    pushRoute('/experts');
    renderApp({
      experts: (context) => (
        context.route.agentId === undefined
          ? (
            <button type="button" onClick={() => context.onOpenExpert('agent.expert.7')}>
              OPEN:EXPERT
            </button>
          )
          : <p>{`EXPERT:${context.route.agentId}`}</p>
      ),
    });

    fireEvent.click(await findText('OPEN:EXPERT'));

    expect(await findText('EXPERT:agent.expert.7')).toBeTruthy();
    expect(window.location.pathname).toBe('/experts/editor/agent.expert.7');
  });

  it('routes onNavigate() calls from a renderer to the matching injected page', async () => {
    pushRoute('/overview');
    renderApp({
      overview: (context) => (
        <button type="button" onClick={() => context.onNavigate('models')}>
          NAVIGATE:MODELS
        </button>
      ),
      models: () => <p>SENTINEL:MODELS</p>,
    });

    fireEvent.click(await findText('NAVIGATE:MODELS'));

    expect(await findText('SENTINEL:MODELS')).toBeTruthy();
    expect(window.location.pathname).toBe('/models');
  });

  it('onOpenAgent() does not navigate into the hidden agents route', async () => {
    pushRoute('/overview');
    renderApp({
      overview: (context) => (
        <button type="button" onClick={() => context.onOpenAgent('agent-7')}>
          OPEN:AGENT-7
        </button>
      ),
      agents: (context) => <p>{`AGENTS:${context.route.agentId ?? 'list'}`}</p>,
    });

    fireEvent.click(await findText('OPEN:AGENT-7'));

    expect(window.location.pathname).toBe('/overview');
    expect(screen.queryByText('AGENTS:agent-7')).toBeNull();
  });

  it('forwards the memory detail route ids to the memories renderer', async () => {
    pushRoute('/memories/mspace-1/mem-42');
    const contexts: ConsolePageRenderContext[] = [];
    renderApp({
      memories: (context) => {
        contexts.push(context);
        return <p>{`MEMORY:${context.route.memorySpaceId ?? ''}:${context.route.memoryId ?? 'list'}`}</p>;
      },
    });

    expect(await findText('MEMORY:mspace-1:mem-42')).toBeTruthy();
    expect(window.location.pathname).toBe('/memories/mspace-1/mem-42');
    expect(contexts.at(-1)?.route).toEqual({ pageId: 'memories', memorySpaceId: 'mspace-1', memoryId: 'mem-42' });
  });

  it('keeps the memory ids undefined on the memories list route', async () => {
    pushRoute('/memories');
    const contexts: ConsolePageRenderContext[] = [];
    renderApp({
      memories: (context) => {
        contexts.push(context);
        return <p>{`MEMORY:${context.route.memoryId ?? 'list'}`}</p>;
      },
    });

    expect(await findText('MEMORY:list')).toBeTruthy();
    expect(contexts.at(-1)?.route).toEqual({ pageId: 'memories' });
    expect(contexts.at(-1)?.route.memoryId).toBeUndefined();
  });

  it('routes onOpenMemory() calls from a renderer to the memory detail renderer', async () => {
    pushRoute('/overview');
    renderApp({
      overview: (context) => (
        <button type="button" onClick={() => context.onOpenMemory('mspace-1', 'mem-7')}>
          OPEN:MEM-7
        </button>
      ),
      memories: (context) => <p>{`MEMORY:${context.route.memorySpaceId ?? ''}:${context.route.memoryId ?? 'list'}`}</p>,
    });

    fireEvent.click(await findText('OPEN:MEM-7'));

    expect(await findText('MEMORY:mspace-1:mem-7')).toBeTruthy();
    expect(window.location.pathname).toBe('/memories/mspace-1/mem-7');
  });
});
