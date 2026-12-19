import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

/**
 * Page spacing contract.
 *
 * `.ea-content` owns the single uniform page inset (32px sides / 16px top,
 * 16px sides under 720px) and `.ea-table-panel` is padding-less by design,
 * so every page surface must follow two rules:
 *
 * 1. A page root (`ea-*-page` / editor roots rendered directly under
 *    `.ea-content`) never adds its own padding or margin; an asymmetric
 *    extra (the former agents/conversation-logs `padding-right`) shortens
 *    one edge against every other page.
 * 2. Text placed directly inside `.ea-table-panel` (the manage-tab intro
 *    lines) carries its own 16px/18px inset, mirroring
 *    `.ea-skills-manage-intro`; otherwise the first glyphs hug the panel
 *    border. Preview catalogs rendered inside a padded panel body must not
 *    stack a second side padding on top of the panel-body inset.
 * 3. Messages leading a drawer/modal body clear the first field by the
 *    18px form rhythm, and a confirm dialog carrying a full drawer
 *    header/form does not stack dialog padding under header/body padding.
 * 4. Card rows stacked over a bottom list keep the page rhythm: the plugins
 *    list tabpanel carries the 14px stack gap (the shell tabpanel rule is
 *    gap-less), and the featured/usage card rows inside the gap-less panel
 *    body carry their own bottom margin (mirroring experts/skills).
 * 5. Toolbars on AI-resource pages drop the shell `.ea-table-toolbar`
 *    bottom divider: inside a padded panel body the kept line sits glued to
 *    the toolbar, cards, or table below, and in a table panel it lands flush
 *    on the table head. Their own bottom padding (14px in a panel body, the
 *    shell 16px in a table panel) alone carries the separation (mirrors the
 *    applications stats toolbar precedent). The removal is scoped by page
 *    root, so non-AI pages keep the shell separator.
 * 6. Query/filter rows on list pages are ONE horizontal line: every field is
 *    the 34px `.ea-search-field` / `.ea-select-field` box with its label on
 *    the LEFT inside the box, and the toolbar centers them. The vertical
 *    `.ea-form-field` (label above control, drawer/modal pattern) must never
 *    appear inside a table toolbar, and date/text inputs inside a filter box
 *    render borderless like the select they sit beside.
 */

const APP_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PACKAGES_ROOT = path.join(APP_ROOT, 'packages');

const read = (file) => fs.readFileSync(file, 'utf8');

function listFiles(directory, predicate, collected = []) {
  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name === 'dist' || entry.name === 'generated') continue;
    const full = path.join(directory, entry.name);
    if (entry.isDirectory()) listFiles(full, predicate, collected);
    else if (predicate(full)) collected.push(full);
  }
  return collected;
}

const cssByFile = new Map(listFiles(PACKAGES_ROOT, (file) => file.endsWith('.css')).map((file) => [file, read(file)]));
const allCss = [...cssByFile.values()].join('\n');
const cssFor = (pkg, file) => read(path.join(PACKAGES_ROOT, pkg, 'src', file));

/** Declarations of one simple selector, whitespace-normalized. */
function ruleBody(source, selectorPattern) {
  const match = new RegExp(`${selectorPattern}\\s*\\{([^}]*)\\}`, 'u').exec(source);
  return match === null ? null : match[1].replace(/\s+/gu, ' ').trim();
}

test('page roots carry no padding or margin of their own', () => {
  for (const rootClass of ['ea-agents-page', 'ea-agents-editor', 'ea-conversation-logs-page']) {
    assert.equal(
      ruleBody(allCss, `\\.${rootClass}`),
      null,
      `.${rootClass} must not define spacing; .ea-content owns the page inset`,
    );
  }
});

test('every manage-intro line has a style rule', () => {
  const tsxSources = listFiles(PACKAGES_ROOT, (file) => file.endsWith('.tsx')).map((file) => read(file));
  const used = new Set();
  for (const source of tsxSources) {
    for (const match of source.matchAll(/className="ea-[a-z0-9-]*manage-intro"/gu)) {
      used.add(match[0].slice('className="'.length, -1));
    }
  }
  assert.ok(used.size >= 5, 'expected the manage-intro family across AI pages');
  for (const className of used) {
    assert.notEqual(ruleBody(allCss, `\\.${className}`), null, `.${className} is used but never styled`);
  }
});

test('manage-tab intros inside the padding-less table panel carry their own inset', () => {
  const cases = [
    ['sdkwork-enterprise-admin-pc-admin-plugins', 'pages/plugins.css', 'ea-plugins-manage-intro'],
    ['sdkwork-enterprise-admin-pc-admin-experts', 'pages/experts.css', 'ea-experts-manage-intro'],
    ['sdkwork-enterprise-admin-pc-admin-appstore', 'pages/applications.css', 'ea-applications-manage-intro'],
  ];
  for (const [pkg, file, className] of cases) {
    const body = ruleBody(cssFor(pkg, file), `\\.ea-table-panel > \\.${className}`);
    assert.ok(body !== null && body.includes('padding: 16px 18px 0'), `${pkg}: direct-child intro inset missing`);
  }
  const connectors = ruleBody(
    cssFor('sdkwork-enterprise-admin-pc-admin-connectors', 'pages/connectors.css'),
    '\\.ea-connectors-manage-intro',
  );
  assert.ok(connectors !== null && connectors.includes('padding: 16px 18px 0'), 'connectors intro inset missing');
  const skills = ruleBody(
    cssFor('sdkwork-enterprise-admin-pc-admin-skills', 'pages/skills.css'),
    '\\.ea-skills-manage-intro',
  );
  assert.ok(skills !== null && skills.includes('padding: 16px 18px 0'), 'skills intro inset regressed');
});

test('experts preview catalog restates the panel-body side inset instead of zeroing it', () => {
  // The catalog element also carries .ea-experts-panel-body (padding: 18px);
  // at equal specificity this later shorthand replaces it, so a 0 side inset
  // would leave the search field, shelf and grid flush against the panel
  // border rather than padding them. 18px (not 36px) keeps one inset.
  const body = ruleBody(
    cssFor('sdkwork-enterprise-admin-pc-admin-experts', 'pages/experts.css'),
    '\\.ea-experts-preview-catalog',
  );
  assert.ok(body !== null, 'experts preview catalog rule missing');
  assert.ok(body.includes('padding: 8px 18px 32px'), `unexpected experts preview padding: ${body}`);

  // The collection title is an <h3> inside .ea-panel: the shell `.ea-panel h3`
  // rule (class + element) outranks a lone class selector and zeroes the
  // side margins, so the title rule must be scoped under the card.
  const expertsCss = cssFor('sdkwork-enterprise-admin-pc-admin-experts', 'pages/experts.css');
  assert.ok(
    expertsCss.includes('.ea-experts-preview-collection-card .ea-experts-preview-collection-title {'),
    'collection title rule must outrank the shell .ea-panel h3 margin reset',
  );
});

test('drawer and modal body messages clear the first field by the form rhythm', () => {
  const shell = cssFor('sdkwork-enterprise-admin-pc-shell', 'styles.css');
  const body = ruleBody(shell, '\\.ea-drawer-body > \\.ea-message, \\.ea-modal-body > \\.ea-message');
  assert.ok(body !== null && body.includes('margin-bottom: 18px'), 'drawer-body message rhythm missing');
});

test('panel-body toolbars drop the shell divider instead of gluing it to the next element', () => {
  // The shell toolbar divider is the full-bleed separator above a table in
  // the padding-less table panel. Panel-body toolbars (categories, featured,
  // usage stats) zero the top padding, so a kept divider lands flush on the
  // search row, metric cards, or table below; the bottom padding carries the
  // separation instead (applications stats toolbar precedent).
  const cases = [
    ['sdkwork-enterprise-admin-pc-admin-plugins', 'pages/plugins.css', 'ea-plugins-panel-body'],
    ['sdkwork-enterprise-admin-pc-admin-skills', 'pages/skills.css', 'ea-skills-panel-body'],
    ['sdkwork-enterprise-admin-pc-admin-experts', 'pages/experts.css', 'ea-experts-panel-body'],
  ];
  for (const [pkg, file, panelBody] of cases) {
    const body = ruleBody(cssFor(pkg, file), `\\.${panelBody} \\.ea-table-toolbar`);
    assert.ok(
      body !== null && body.includes('padding: 0 0 14px') && body.includes('border-bottom: 0'),
      `${pkg}: panel-body toolbar must drop the divider and keep the 14px bottom padding`,
    );
  }
  const applications = ruleBody(
    cssFor('sdkwork-enterprise-admin-pc-admin-appstore', 'pages/applications.css'),
    '\\.ea-applications-stats-toolbar',
  );
  assert.ok(applications !== null && applications.includes('border-bottom: 0'), 'applications stats toolbar precedent regressed');
});

test('AI-resource table-panel toolbars drop the shell divider page by page', () => {
  // Every page in the AI-resources navigation group (models, skills,
  // plugins, experts, instructions, connectors, knowledge/memories, apps,
  // playbooks) plus the agents page removes the toolbar divider inside its
  // table panels; the shell rule stays for the remaining pages.
  const cases = [
    ['sdkwork-enterprise-admin-pc-admin-skills', 'pages/skills.css', 'ea-skills-page'],
    ['sdkwork-enterprise-admin-pc-admin-plugins', 'pages/plugins.css', 'ea-plugins-page'],
    ['sdkwork-enterprise-admin-pc-admin-experts', 'pages/experts.css', 'ea-experts-page'],
    ['sdkwork-enterprise-admin-pc-admin-appstore', 'pages/applications.css', 'ea-applications-page'],
    ['sdkwork-enterprise-admin-pc-admin-connectors', 'pages/connectors.css', 'ea-connectors-page'],
    ['sdkwork-enterprise-admin-pc-admin-models', 'pages/models.css', 'ea-models-page'],
    ['sdkwork-enterprise-admin-pc-admin-prompts', 'pages/instructions.css', 'ea-instructions-page'],
    ['sdkwork-enterprise-admin-pc-admin-knowledge', 'pages/memories.css', 'ea-memory-page'],
    ['sdkwork-enterprise-admin-pc-admin-agents', 'styles.css', 'ea-agents-page'],
    ['sdkwork-enterprise-admin-pc-admin-agents', 'styles.css', 'ea-automations-page'],
  ];
  for (const [pkg, file, rootClass] of cases) {
    const body = ruleBody(cssFor(pkg, file), `\\.${rootClass} \\.ea-table-panel \\.ea-table-toolbar`);
    assert.ok(body !== null && body.includes('border-bottom: 0'), `${pkg}: .${rootClass} table-panel toolbar must drop the divider`);
  }
  // Models and instructions roots previously carried no page class; the
  // scoped rules above are dead CSS unless the roots apply them.
  const modelsPage = read(path.join(PACKAGES_ROOT, 'sdkwork-enterprise-admin-pc-admin-models', 'src', 'pages', 'AdminModelsPage.tsx'));
  assert.ok(modelsPage.includes('ea-models-page'), 'models page root class missing');
  const instructionsPage = read(path.join(PACKAGES_ROOT, 'sdkwork-enterprise-admin-pc-admin-prompts', 'src', 'pages', 'AdminInstructionsPage.tsx'));
  assert.ok(instructionsPage.includes('ea-instructions-page'), 'instructions page root class missing');

  const shell = cssFor('sdkwork-enterprise-admin-pc-shell', 'styles.css');
  const base = ruleBody(shell, '\\.ea-table-toolbar');
  assert.ok(base !== null && base.includes('border-bottom: 1px solid var(--ea-line)'), 'shell toolbar divider must remain for non-AI pages');
});

test('card rows inside the gap-less panel body keep their bottom-list rhythm', () => {
  // The plugins list tabpanel stacks metric cards over the table panel; the
  // shell tabpanel rule is a gap-less flex column, so the tabpanel carries
  // the 14px page-stack gap itself (mirrors .ea-agents-view).
  const pluginsCss = cssFor('sdkwork-enterprise-admin-pc-admin-plugins', 'pages/plugins.css');
  const tabpanel = ruleBody(pluginsCss, '\\.ea-plugins-list-tabpanel');
  assert.ok(tabpanel !== null && tabpanel.includes('gap: 14px'), 'plugins list tabpanel gap missing');
  const pluginsPage = read(path.join(PACKAGES_ROOT, 'sdkwork-enterprise-admin-pc-admin-plugins', 'src', 'pages', 'AdminPluginsPage.tsx'));
  assert.ok(pluginsPage.includes('className="ea-plugins-list-tabpanel"'), 'plugins list tabpanel class not applied');

  const cases = [
    ['sdkwork-enterprise-admin-pc-admin-plugins', 'pages/plugins.css', '\\.ea-plugins-panel-body > \\.ea-plugins-preview-shelf-grid', 'margin-bottom: 16px'],
    ['sdkwork-enterprise-admin-pc-admin-plugins', 'pages/plugins.css', '\\.ea-plugins-panel-body > \\.ea-metric-grid', 'margin-bottom: 14px'],
    ['sdkwork-enterprise-admin-pc-admin-experts', 'pages/experts.css', '\\.ea-experts-panel-body > \\.ea-metric-grid', 'margin-bottom: 14px'],
    ['sdkwork-enterprise-admin-pc-admin-experts', 'pages/experts.css', '\\.ea-experts-shelf-cards', 'margin-bottom: 16px'],
    ['sdkwork-enterprise-admin-pc-admin-skills', 'pages/skills.css', '\\.ea-skills-featured-preview', 'margin-bottom: 18px'],
    ['sdkwork-enterprise-admin-pc-admin-appstore', 'pages/applications.css', '\\.ea-applications-panel-title-row', 'margin-bottom: 14px'],
  ];
  for (const [pkg, file, selector, declaration] of cases) {
    const body = ruleBody(cssFor(pkg, file), selector);
    assert.ok(body !== null && body.includes(declaration), `${pkg}: ${selector} must carry ${declaration}`);
  }
});

test('query filter fields stay on one horizontal line with the label on the left', () => {
  const shell = cssFor('sdkwork-enterprise-admin-pc-shell', 'styles.css');
  const base = ruleBody(shell, '\\.ea-table-toolbar');
  assert.ok(base !== null && base.includes('align-items: center'), 'shell toolbar must center its filter row on one line');
  const selectField = ruleBody(shell, '\\.ea-select-field');
  assert.ok(
    selectField !== null && selectField.includes('height: 34px') && selectField.includes('align-items: center'),
    'select filter fields must be the same 34px centered box as search fields, with the label on the left',
  );
  assert.ok(
    shell.includes('.ea-select-field input:not([type="checkbox"]):not([type="radio"]) {'),
    'date/text inputs inside a filter box must have their own borderless rule',
  );
  assert.ok(
    shell.includes('.ea-select-field > span { flex: 0 0 auto; white-space: nowrap; }'),
    'filter labels must stay on one line beside their control',
  );

  // No vertical form field may sit inside any table toolbar on any page.
  for (const file of listFiles(PACKAGES_ROOT, (candidate) => candidate.endsWith('.tsx'))) {
    const source = read(file);
    let index = source.indexOf('ea-table-toolbar');
    while (index !== -1) {
      const rest = source.slice(index, index + 2500);
      const stopAt = rest.search(/ea-table-scroll|<table|ea-drawer|ea-modal|<\/section>/u);
      const segment = stopAt === -1 ? rest : rest.slice(0, stopAt);
      assert.ok(
        !segment.includes('ea-form-field'),
        `${path.relative(APP_ROOT, file)}: vertical .ea-form-field inside a table toolbar breaks the one-line filter row`,
      );
      assert.ok(
        !segment.includes('ea-memory-filter-field'),
        `${path.relative(APP_ROOT, file)}: label-above filter field inside a table toolbar breaks the one-line filter row`,
      );
      index = source.indexOf('ea-table-toolbar', index + 'ea-table-toolbar'.length);
    }
  }

  // Every date query input sits in the label-left filter box.
  const datePages = [
    ['sdkwork-enterprise-admin-pc-admin-observability', 'src/pages/AdminObservabilityPage.tsx'],
    ['sdkwork-enterprise-admin-pc-admin-usage', 'src/components/UsageFilterBar.tsx'],
    ['sdkwork-enterprise-admin-pc-admin-appstore', 'src/pages/AdminApplicationsPage.tsx'],
  ];
  for (const [pkg, file] of datePages) {
    const source = read(path.join(PACKAGES_ROOT, pkg, file));
    for (const match of source.matchAll(/type="date"/gu)) {
      const before = source.slice(Math.max(0, (match.index ?? 0) - 250), match.index ?? 0);
      assert.ok(
        before.includes('ea-select-field'),
        `${pkg}: date filter input must be wrapped by .ea-select-field so its label stays on the left`,
      );
    }
  }

  // The memories facet bar and the conversation-logs toolbar follow the same row.
  const memoriesCss = cssFor('sdkwork-enterprise-admin-pc-admin-knowledge', 'pages/memories.css');
  const facetbar = ruleBody(memoriesCss, '\\.ea-memory-facetbar');
  assert.ok(facetbar !== null && facetbar.includes('align-items: center'), 'memories facet bar must center its filter row');
  assert.ok(!memoriesCss.includes('.ea-memory-filter-field'), 'memories filters must reuse the shell label-left field, not a label-above column');
  assert.ok(
    !read(path.join(PACKAGES_ROOT, 'sdkwork-enterprise-admin-pc-admin-knowledge', 'src/pages/MemoriesPage.tsx')).includes('ea-memory-filter-field'),
    'memories filter fields must reuse .ea-select-field',
  );
  const conversationLogsCss = cssFor('sdkwork-enterprise-admin-pc-admin-agents', 'pages/conversationLogs.css');
  const conversationToolbar = ruleBody(conversationLogsCss, '\\.ea-conversation-logs-toolbar');
  assert.ok(
    conversationToolbar !== null && conversationToolbar.includes('align-items: center'),
    'conversation-logs toolbar must center its one-line filter row',
  );
});

test('a confirm dialog carrying a drawer header does not double its padding', () => {
  const shell = cssFor('sdkwork-enterprise-admin-pc-shell', 'styles.css');
  const body = ruleBody(shell, '\\.ea-confirm-dialog:has\\(> \\.ea-drawer-header\\)');
  assert.ok(body !== null && body.includes('padding: 0'), 'confirm-dialog drawer-header inset guard missing');
});

test('the official-group dialog scrolls its plan without shrinking the footer', () => {
  const models = cssFor('sdkwork-enterprise-admin-pc-admin-models', 'pages/models.css');
  const dialog = ruleBody(models, '\\.ea-confirm-dialog\\.ea-init-groups-dialog');
  assert.ok(dialog !== null, 'official-group dialog layout rule missing');
  for (const declaration of ['display: flex', 'padding: 0', 'overflow: hidden', 'max-height: min(780px, calc(100dvh - 48px))', 'flex-direction: column']) {
    assert.ok(dialog.includes(declaration), `official-group dialog must declare ${declaration}`);
  }
  const body = ruleBody(models, '\\.ea-init-groups-body');
  assert.ok(body !== null && body.includes('min-height: 0') && body.includes('overflow-y: auto') && body.includes('flex: 1'), 'only the official-group body must consume the available space and scroll');
  const footer = ruleBody(models, '\\.ea-confirm-dialog\\.ea-init-groups-dialog > \\.ea-drawer-footer');
  assert.ok(footer !== null && footer.includes('flex: none') && footer.includes('margin: 0'), 'the official-group footer must stay in the dialog without shared confirm margins');
});
