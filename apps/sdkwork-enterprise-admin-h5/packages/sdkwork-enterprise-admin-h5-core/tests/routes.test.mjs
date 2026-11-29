import assert from 'node:assert/strict';
import test from 'node:test';
import {
  ENTERPRISE_ADMIN_H5_ROUTES,
  createH5RouteController,
  resolveH5RoutePath,
  resolveH5RouteTab,
} from '../src/routes.ts';

test('H5 routes resolve every canonical deep link and fall back to overview', () => {
  for (const route of ENTERPRISE_ADMIN_H5_ROUTES) {
    assert.equal(resolveH5RouteTab(route.path), route.tab);
    assert.equal(resolveH5RoutePath(route.tab), route.path);
  }
  assert.equal(resolveH5RouteTab('/unknown'), 'overview');
  assert.equal(resolveH5RouteTab('/files?upload=1'), 'overview');
});

test('H5 route paths reject unsupported tabs', () => {
  assert.throws(() => resolveH5RoutePath('missing'), /Unsupported enterprise-admin H5 route/u);
});

function createRouteBrowser(initialPath) {
  let pathname = initialPath;
  let index = 0;
  let replacements = 0;
  const entries = [initialPath];
  const popstateListeners = new Set();

  const dispatchPopState = () => {
    for (const listener of popstateListeners) listener();
  };
  const normalizePath = (url) => String(url);
  const browser = {
    location: {
      get pathname() {
        return pathname;
      },
    },
    history: {
      pushState(_data, _unused, url) {
        const next = normalizePath(url);
        entries.splice(index + 1, entries.length - index - 1, next);
        index += 1;
        pathname = next;
      },
      replaceState(_data, _unused, url) {
        const next = normalizePath(url);
        entries[index] = next;
        pathname = next;
        replacements += 1;
      },
    },
    addEventListener(type, listener) {
      assert.equal(type, 'popstate');
      popstateListeners.add(listener);
    },
    removeEventListener(type, listener) {
      assert.equal(type, 'popstate');
      popstateListeners.delete(listener);
    },
  };

  return {
    browser,
    back() {
      if (index === 0) return;
      index -= 1;
      pathname = entries[index];
      dispatchPopState();
    },
    forward() {
      if (index === entries.length - 1) return;
      index += 1;
      pathname = entries[index];
      dispatchPopState();
    },
    goTo(path) {
      entries.splice(index + 1, entries.length - index - 1, path);
      index += 1;
      pathname = path;
      dispatchPopState();
    },
    get pathname() {
      return pathname;
    },
    get replacements() {
      return replacements;
    },
    get popstateListenerCount() {
      return popstateListeners.size;
    },
  };
}

test('H5 route controller preserves an initial files deep link before authentication', () => {
  const runtime = createRouteBrowser('/files');
  const controller = createH5RouteController(runtime.browser);

  assert.equal(controller.getSnapshot(), 'files');
  controller.connect();
  assert.equal(runtime.pathname, '/files');
  assert.equal(runtime.replacements, 0);
  assert.equal(runtime.popstateListenerCount, 1);
});

test('H5 route controller updates the URL and notifies subscribers on navigation', () => {
  const runtime = createRouteBrowser('/overview');
  const controller = createH5RouteController(runtime.browser);
  let notifications = 0;
  const unsubscribe = controller.subscribe(() => {
    notifications += 1;
  });
  controller.connect();

  controller.navigate('components');
  assert.equal(runtime.pathname, '/components');
  assert.equal(controller.getSnapshot(), 'components');
  assert.equal(notifications, 1);

  controller.navigate('components');
  assert.equal(runtime.pathname, '/components');
  assert.equal(notifications, 1);

  unsubscribe();
  controller.navigate('files');
  assert.equal(controller.getSnapshot(), 'files');
  assert.equal(notifications, 1);
});

test('H5 route controller follows browser back and forward history', () => {
  const runtime = createRouteBrowser('/overview');
  const controller = createH5RouteController(runtime.browser);
  controller.connect();
  controller.navigate('files');
  controller.navigate('components');

  runtime.back();
  assert.equal(runtime.pathname, '/files');
  assert.equal(controller.getSnapshot(), 'files');

  runtime.forward();
  assert.equal(runtime.pathname, '/components');
  assert.equal(controller.getSnapshot(), 'components');
});

test('H5 route controller replaces unknown paths with the overview route', () => {
  const runtime = createRouteBrowser('/unknown');
  const controller = createH5RouteController(runtime.browser);

  assert.equal(controller.getSnapshot(), 'overview');
  controller.connect();
  assert.equal(runtime.pathname, '/overview');
  assert.equal(runtime.replacements, 1);

  runtime.goTo('/missing');
  assert.equal(runtime.pathname, '/overview');
  assert.equal(controller.getSnapshot(), 'overview');
  assert.equal(runtime.replacements, 2);
});

test('H5 route controller removes popstate and subscriber listeners on cleanup', () => {
  const runtime = createRouteBrowser('/overview');
  const controller = createH5RouteController(runtime.browser);
  let notifications = 0;
  const unsubscribe = controller.subscribe(() => {
    notifications += 1;
  });

  controller.connect();
  controller.connect();
  assert.equal(runtime.popstateListenerCount, 1);
  controller.disconnect();
  controller.disconnect();
  assert.equal(runtime.popstateListenerCount, 0);

  runtime.goTo('/files');
  assert.equal(controller.getSnapshot(), 'overview');
  assert.equal(notifications, 0);

  unsubscribe();
  controller.connect();
  controller.navigate('files');
  assert.equal(controller.getSnapshot(), 'files');
  assert.equal(notifications, 0);
});
