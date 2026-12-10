import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { ConsoleField, ConsoleLocale, ConsolePort, ConsoleSettings, ConsoleSettingsSection, ConsoleSettingValue } from '@sdkwork/enterprise-admin-pc-core';
import { ConsoleIcon } from './ConsoleIcon.js';
import { useConsoleLocale } from './ConsoleLocaleContext.js';
import { shellCommonUiZhCn, type ShellCommonUiMessageKey } from '../i18n/zh-CN/enterprise/shell/common-ui.js';
import { shellCommonUiEnUs } from '../i18n/en-US/enterprise/shell/common-ui.js';
import { localizeConsoleSettingsValues, normalizeConsoleSettingsValues } from '../data/settingsDefinitions.js';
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
  const sectionsRef = useRef(sections);
  sectionsRef.current = sections;
  const [values, setValues] = useState<ConsoleSettings['values']>({});
  const [original, setOriginal] = useState<ConsoleSettings['values']>({});
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<SettingsError>(null);
  const [saved, setSaved] = useState(false);
  const displayValues = useMemo(() => localizeConsoleSettingsValues(sections, values, locale), [locale, sections, values]);
  const dirty = JSON.stringify(values) !== JSON.stringify(original);

  const load = useCallback(async (): Promise<void> => {
    setLoading(true);
    setLoadFailed(false);
    setError(null);
    try {
      const settings = await port.readSettings();
      const normalized = normalizeConsoleSettingsValues(sectionsRef.current, settings.values);
      setValues(normalized);
      setOriginal(normalized);
    } catch (reason) {
      setLoadFailed(true);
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
      const saved = await port.saveSettings(values);
      const next = normalizeConsoleSettingsValues(sections, saved.values);
      setValues(next);
      setOriginal(next);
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
      {error ? <div className="ea-message is-error" role="alert"><strong>{messages.operationFailed}</strong><p>{messages[error.fallback]}</p>{loadFailed ? <button className="ea-text-button" type="button" onClick={() => void load()}>{messages.retry}</button> : null}</div> : null}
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
                      value={displayValues[field.id] ?? values[field.id] ?? field.defaultValue}
                      storedValue={values[field.id] ?? field.defaultValue}
                      onChange={(value) => setValues((current) => ({ ...current, [field.id]: value }))}
                      effectLabel={messages[`settingsEffect${field.runtimeEffect === 'verified' ? 'Verified' : field.runtimeEffect === 'profile' ? 'Profile' : 'Unverified'}`]}
                      emptyProfileLabel={messages.settingsEmptyProfile}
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

function SettingField({ field, value, storedValue, onChange, effectLabel, emptyProfileLabel }: {
  readonly field: ConsoleField;
  readonly value: ConsoleSettingValue;
  readonly storedValue: ConsoleSettingValue;
  readonly onChange: (value: ConsoleSettingValue) => void;
  readonly effectLabel: string;
  readonly emptyProfileLabel: string;
}) {
  const id = `ea-setting-${field.id}`;
  const isEmptyProfile = field.runtimeEffect === 'profile' && typeof value === 'string' && value.trim() === '';
  return (
    <div className={`ea-setting-row${field.type === 'switch' ? ' is-toggle-row' : ''}`}>
      <label htmlFor={id} className="ea-setting-label">
        <strong>{field.label}</strong>
        {field.description ? <small>{field.description}</small> : null}
        <small className={`ea-setting-effect is-${field.runtimeEffect ?? 'unverified'}`}>
          {effectLabel}{isEmptyProfile ? ` · ${emptyProfileLabel}` : ''}
        </small>
      </label>
      <div className="ea-setting-control">
        {field.type === 'switch' ? (
          <label className="ea-switch"><input id={id} type="checkbox" aria-label={field.label} checked={Boolean(value)} onChange={(event) => onChange(event.target.checked)} /><span /></label>
        ) : field.type === 'select' ? (
          <select id={id} aria-label={field.label} value={String(storedValue)} onChange={(event) => onChange(event.target.value)}>{field.options?.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}</select>
        ) : (
          <input id={id} type={field.type} aria-label={field.label} value={String(value)} placeholder={isEmptyProfile ? emptyProfileLabel : field.placeholder} onChange={(event) => onChange(event.target.value)} />
        )}
      </div>
    </div>
  );
}
