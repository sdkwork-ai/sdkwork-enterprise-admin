import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { setConsoleLocale, type ConsolePageId, type ConsolePort, type ConsoleSettingValue } from '@sdkwork/enterprise-admin-pc-core';
import { ConsoleLocaleProvider } from '../src/components/ConsoleLocaleContext';
import { SettingsPage } from '../src/components/SettingsPage';
import { getConsoleSettingsSections } from '../src/data/settingsDefinitions';
import { localizeResolvedConsoleNavigation } from '../src/navigation';

const SETTINGS_PAGES: readonly ConsolePageId[] = [
  'account-visibility',
  'client-customization',
  'client-landing',
  'client-assistant',
  'client-sharing',
  'client-packaging',
  'client-features',
  'security',
  'client-security',
  'company-info',
  'proxy',
  'network',
  'metering',
];

function defaultsFor(pageId: ConsolePageId, locale: 'zh-CN' | 'en-US'): Readonly<Record<string, ConsoleSettingValue>> {
  return Object.fromEntries(
    getConsoleSettingsSections(pageId, locale).flatMap((section) =>
      section.fields.map((field) => [field.id, field.defaultValue] as const),
    ),
  );
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&');
}

function createSettingsPort(values: Readonly<Record<string, ConsoleSettingValue>>) {
  return {
    list: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    remove: vi.fn(),
    readSettings: vi.fn().mockResolvedValue({ values }),
    saveSettings: vi.fn().mockImplementation(async (next: Readonly<Record<string, ConsoleSettingValue>>) => ({
      values: { ...values, ...next },
    })),
    describeCollection: vi.fn(),
  } satisfies ConsolePort & Record<string, unknown>;
}

afterEach(() => {
  cleanup();
  setConsoleLocale('en-US');
});

describe('every settings-backed console page renders from the settings port', () => {
  it.each(SETTINGS_PAGES)('%s renders localized sections and fields from live settings', async (pageId) => {
    setConsoleLocale('en-US');
    const values = defaultsFor(pageId, 'en-US');
    const port = createSettingsPort(values);
    const navigation = localizeResolvedConsoleNavigation(pageId, 'en-US');
    const sections = getConsoleSettingsSections(pageId, 'en-US');
    expect(sections.length).toBeGreaterThan(0);

    render(
      <ConsoleLocaleProvider>
        <SettingsPage title={navigation.item.label} description={navigation.item.description} sections={sections} port={port} />
      </ConsoleLocaleProvider>,
    );

    expect(await screen.findByRole('heading', { name: navigation.item.label })).toBeTruthy();
    expect(screen.getAllByRole('heading', { name: sections[0]!.title }).length).toBeGreaterThan(0);
    expect(await screen.findByLabelText(new RegExp(escapeRegExp(sections[0]!.fields[0]!.label)))).toBeTruthy();
    expect(port.readSettings).toHaveBeenCalledTimes(1);
  });

  it('saves an edited setting through the settings port and reports success', async () => {
    setConsoleLocale('en-US');
    const pageId: ConsolePageId = 'metering';
    const values = defaultsFor(pageId, 'en-US');
    const port = createSettingsPort(values);
    const navigation = localizeResolvedConsoleNavigation(pageId, 'en-US');
    const sections = getConsoleSettingsSections(pageId, 'en-US');
    const budgetField = sections[0]!.fields.find((field) => field.type === 'text' && /budget/i.test(field.id));
    expect(budgetField).toBeDefined();

    render(
      <ConsoleLocaleProvider>
        <SettingsPage title={navigation.item.label} description={navigation.item.description} sections={sections} port={port} />
      </ConsoleLocaleProvider>,
    );

    const input = await screen.findByLabelText(new RegExp(escapeRegExp(budgetField!.label)));
    fireEvent.change(input, { target: { value: '42' } });
    fireEvent.click(screen.getByRole('button', { name: /save/i }));
    await waitFor(() => expect(port.saveSettings).toHaveBeenCalledWith(expect.objectContaining({ [budgetField!.id]: '42' })));
  });

  it('shows empty organization identity fields and distinguishes profile data from enforcement', async () => {
    setConsoleLocale('en-US');
    const pageId: ConsolePageId = 'company-info';
    const sections = getConsoleSettingsSections(pageId, 'en-US');
    const port = createSettingsPort(defaultsFor(pageId, 'en-US'));
    const navigation = localizeResolvedConsoleNavigation(pageId, 'en-US');
    render(
      <ConsoleLocaleProvider>
        <SettingsPage title={navigation.item.label} description={navigation.item.description} sections={sections} port={port} />
      </ConsoleLocaleProvider>,
    );
    const companyNameField = sections.flatMap((section) => section.fields).find((field) => field.id === 'companyName');
    const companyName = await screen.findByLabelText(new RegExp(escapeRegExp(companyNameField!.label)));
    expect((companyName as HTMLInputElement).value).toBe('');
    expect(companyName.getAttribute('placeholder')).toBe('Not configured');
    expect(screen.getAllByText(/Organization profile\/display data, not an access or security enforcement policy/).length).toBeGreaterThan(0);
    expect(screen.queryByDisplayValue(/Xinghai|Lin Zhiyuan|admin@acme/i)).toBeNull();
  });

  it('surfaces validation failure while preserving the edited value', async () => {
    setConsoleLocale('en-US');
    const pageId: ConsolePageId = 'network';
    const sections = getConsoleSettingsSections(pageId, 'en-US');
    const port = createSettingsPort(defaultsFor(pageId, 'en-US'));
    port.saveSettings.mockRejectedValueOnce({ code: 'ENTERPRISE_ADMIN_SETTINGS_VALIDATION_ERROR' });
    const navigation = localizeResolvedConsoleNavigation(pageId, 'en-US');
    render(
      <ConsoleLocaleProvider>
        <SettingsPage title={navigation.item.label} description={navigation.item.description} sections={sections} port={port} />
      </ConsoleLocaleProvider>,
    );
    const networkField = sections.flatMap((section) => section.fields).find((field) => field.id === 'allowedNetworks');
    expect(networkField).toBeDefined();
    const input = await screen.findByLabelText(new RegExp(escapeRegExp(networkField!.label)));
    fireEvent.change(input, { target: { value: 'not-a-cidr' } });
    fireEvent.click(screen.getByRole('button', { name: /save/i }));
    expect(await screen.findByText('Check the entered values and try again.')).toBeTruthy();
    expect((input as HTMLInputElement).value).toBe('not-a-cidr');
  });

  it('renders the loading state until the settings port responds', async () => {
    setConsoleLocale('en-US');
    const pageId: ConsolePageId = 'company-info';
    const values = defaultsFor(pageId, 'en-US');
    const port = createSettingsPort(values);
    let resolveRead: ((settings: { values: Readonly<Record<string, ConsoleSettingValue>> }) => void) | undefined;
    port.readSettings.mockImplementationOnce(() => new Promise((resolve) => {
      resolveRead = resolve;
    }));
    const navigation = localizeResolvedConsoleNavigation(pageId, 'en-US');
    const sections = getConsoleSettingsSections(pageId, 'en-US');

    render(
      <ConsoleLocaleProvider>
        <SettingsPage title={navigation.item.label} description={navigation.item.description} sections={sections} port={port} />
      </ConsoleLocaleProvider>,
    );

    expect(screen.getByText('Loading enterprise settings')).toBeTruthy();
    if (resolveRead === undefined) throw new Error('the settings read was not dispatched');
    resolveRead({ values });
    expect(await screen.findByLabelText(new RegExp(escapeRegExp(sections[0]!.fields[0]!.label)))).toBeTruthy();
  });

  it('surfaces a load failure with a reload action that reads the settings again', async () => {
    setConsoleLocale('en-US');
    const pageId: ConsolePageId = 'security';
    const values = defaultsFor(pageId, 'en-US');
    const port = createSettingsPort(values);
    port.readSettings.mockRejectedValueOnce({ code: 'NETWORK_ERROR' }).mockResolvedValue({ values });
    const navigation = localizeResolvedConsoleNavigation(pageId, 'en-US');
    const sections = getConsoleSettingsSections(pageId, 'en-US');

    render(
      <ConsoleLocaleProvider>
        <SettingsPage title={navigation.item.label} description={navigation.item.description} sections={sections} port={port} />
      </ConsoleLocaleProvider>,
    );

    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toContain('The service could not be reached. Check your network and retry.');
    fireEvent.click(screen.getByRole('button', { name: 'Reload' }));

    expect(await screen.findByLabelText(new RegExp(escapeRegExp(sections[0]!.fields[0]!.label)))).toBeTruthy();
    expect(port.readSettings).toHaveBeenCalledTimes(2);
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('keeps the typed save failure visible and does not report a false success', async () => {
    setConsoleLocale('en-US');
    const pageId: ConsolePageId = 'proxy';
    const values = defaultsFor(pageId, 'en-US');
    const port = createSettingsPort(values);
    port.saveSettings.mockRejectedValueOnce({ code: 'SERVER_FAILED' });
    const navigation = localizeResolvedConsoleNavigation(pageId, 'en-US');
    const sections = getConsoleSettingsSections(pageId, 'en-US');

    render(
      <ConsoleLocaleProvider>
        <SettingsPage title={navigation.item.label} description={navigation.item.description} sections={sections} port={port} />
      </ConsoleLocaleProvider>,
    );

    const field = sections[0]!.fields.find((entry) => entry.type === 'text');
    expect(field).toBeDefined();
    const input = await screen.findByLabelText(new RegExp(escapeRegExp(field!.label)));
    fireEvent.change(input, { target: { value: 'changed' } });
    fireEvent.click(screen.getByRole('button', { name: /save/i }));

    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toContain('The service is temporarily unavailable. Try again later.');
    expect(screen.queryByText('Settings saved. They will take effect at the next client sync.')).toBeNull();
  });

  it('translates every settings page without refetching the settings', async () => {
    setConsoleLocale('en-US');
    const pageId: ConsolePageId = 'company-info';
    const values = defaultsFor(pageId, 'en-US');
    const port = createSettingsPort(values);
    const enNavigation = localizeResolvedConsoleNavigation(pageId, 'en-US');
    const enSections = getConsoleSettingsSections(pageId, 'en-US');
    const view = render(
      <ConsoleLocaleProvider>
        <SettingsPage title={enNavigation.item.label} description={enNavigation.item.description} sections={enSections} port={port} />
      </ConsoleLocaleProvider>,
    );
    await screen.findByRole('heading', { name: enNavigation.item.label });
    const reads = port.readSettings.mock.calls.length;

    setConsoleLocale('zh-CN');
    const zhNavigation = localizeResolvedConsoleNavigation(pageId, 'zh-CN');
    const zhSections = getConsoleSettingsSections(pageId, 'zh-CN');
    view.rerender(
      <ConsoleLocaleProvider>
        <SettingsPage title={zhNavigation.item.label} description={zhNavigation.item.description} sections={zhSections} port={port} />
      </ConsoleLocaleProvider>,
    );

    expect(await screen.findByRole('heading', { name: zhNavigation.item.label })).toBeTruthy();
    expect(screen.getAllByRole('heading', { name: zhSections[0]!.title }).length).toBeGreaterThan(0);
    expect(port.readSettings).toHaveBeenCalledTimes(reads);
  });
});
