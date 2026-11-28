import { useCallback, useEffect, useMemo, useState } from 'react';
import type { ConsoleField, ConsoleLocale, ConsolePort, ConsoleSettings, ConsoleSettingsSection, ConsoleSettingValue } from '@sdkwork/enterprise-admin-pc-core';
import { ConsoleIcon } from './ConsoleIcon.js';
import { useConsoleLocale } from './ConsoleLocaleContext.js';
import { shellCommonUiZhCn, type ShellCommonUiMessageKey } from '../i18n/zh-CN/enterprise/shell/common-ui.js';
import { shellCommonUiEnUs } from '../i18n/en-US/enterprise/shell/common-ui.js';
import { localizeConsoleSettingsValues } from '../data/settingsDefinitions.js';
import { consoleErrorKey } from '../services/consoleErrors.js';

interface SettingsPageProps {
  readonly title: string;
  readonly description: string;
  readonly sections: readonly ConsoleSettingsSection[];
  readonly port: ConsolePort;
}

type SettingsError = { readonly fallback: ShellCommonUiMessageKey } | null;

function settingsMessages(locale: ConsoleLocale): Readonly<Record<ShellCommonUiMessageKey, string>> {
  return locale === 'zh-CN' ? shellCommonUiZhCn : shellCommonUiEnUs;
}

export function SettingsPage({ title, description, sections, port }: SettingsPageProps) {
  const { locale } = useConsoleLocale();
  const messages = settingsMessages(locale);
  const [values, setValues] = useState<ConsoleSettings['values']>({});
  const [original, setOriginal] = useState<ConsoleSettings['values']>({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<SettingsError>(null);
  const [saved, setSaved] = useState(false);
  const displayValues = useMemo(() => localizeConsoleSettingsValues(sections, values, locale), [locale, sections, values]);
  const dirty = JSON.stringify(values) !== JSON.stringify(original);

  const load = useCallback(async (): Promise<void> => {
    setLoading(true);
    try {
      const settings = await port.readSettings();
      setValues(settings.values);
      setOriginal(settings.values);
    } catch (reason) {
      setError({ fallback: consoleErrorKey(reason, 'settingsLoadError') });
    } finally {
      setLoading(false);
    }
  }, [port]);

  useEffect(() => { void load(); }, [load]);

  const save = async (): Promise<void> => {
    setSaving(true);
    setError(null);
    setSaved(false);
    try {
      const next = await port.saveSettings(values);
      setValues(next.values);
      setOriginal(next.values);
      setSaved(true);
    } catch (reason) {
      setError({ fallback: consoleErrorKey(reason, 'settingsSaveError') });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="ea-page-stack">
      <section className="ea-page-intro ea-page-intro-row">
        <div><p className="ea-eyebrow">{messages.settingsEyebrow}</p><h2>{title}</h2><p>{description}</p></div>
        <div className="ea-page-actions"><button className="ea-button" type="button" disabled={!dirty || saving} onClick={() => setValues(original)}>{messages.settingsRevert}</button><button className="ea-button is-primary" type="button" disabled={!dirty || saving} onClick={() => void save()}>{saving ? messages.settingsSaving : messages.settingsSave}</button></div>
      </section>
      {error ? <div className="ea-message is-error" role="alert"><strong>{messages.operationFailed}</strong><p>{messages[error.fallback]}</p></div> : null}
      {saved ? <div className="ea-message is-success" role="status"><strong>{messages.operationSuccess}</strong><p>{messages.settingsSaved}</p></div> : null}
      {loading ? <div className="ea-loading"><span className="ea-spinner" /><div><strong>{messages.settingsLoading}</strong><p>{messages.settingsLoadingHint}</p></div></div> : (
        <div className="ea-settings-layout">
          <nav className="ea-section-nav" aria-label={messages.settingsSections}>
            {sections.map((section) => <button key={section.id} type="button" onClick={() => document.getElementById(section.id)?.scrollIntoView({ behavior: 'smooth' })}>{section.title}</button>)}
            <div className="ea-section-nav-note"><ConsoleIcon id="security" /><p>{messages.settingsAuditNote}</p></div>
          </nav>
          <div className="ea-settings-sections">
            {sections.map((section) => (
              <section className="ea-panel ea-settings-section" id={section.id} key={section.id}>
                <header><h3>{section.title}</h3><p>{section.description}</p></header>
                <div className="ea-settings-fields">
                  {section.fields.map((field) => (
                    <SettingField
                      key={field.id}
                      field={field}
                      value={displayValues[field.id] ?? field.defaultValue}
                      onChange={(value) => setValues((current) => ({ ...current, [field.id]: value }))}
                    />
                  ))}
                </div>
              </section>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function SettingField({ field, value, onChange }: { readonly field: ConsoleField; readonly value: ConsoleSettingValue; readonly onChange: (value: ConsoleSettingValue) => void }) {
  const id = `ea-setting-${field.id}`;
  return (
    <div className={`ea-setting-row${field.type === 'switch' ? ' is-toggle-row' : ''}`}>
      <label htmlFor={id}><strong>{field.label}</strong>{field.description ? <small>{field.description}</small> : null}</label>
      <div className="ea-setting-control">
        {field.type === 'switch' ? (
          <label className="ea-switch"><input id={id} type="checkbox" checked={Boolean(value)} onChange={(event) => onChange(event.target.checked)} /><span /></label>
        ) : field.type === 'select' ? (
          <select id={id} value={String(value)} onChange={(event) => onChange(event.target.value)}>{field.options?.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}</select>
        ) : (
          <input id={id} type={field.type} value={String(value)} onChange={(event) => onChange(event.target.value)} />
        )}
      </div>
    </div>
  );
}
