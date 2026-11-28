import { useCallback, useEffect, useState } from 'react';
import type { ConsoleField, ConsolePort, ConsoleSettings, ConsoleSettingsSection, ConsoleSettingValue } from '@sdkwork/enterprise-admin-pc-core';
import { ConsoleIcon } from './ConsoleIcon.js';

interface SettingsPageProps {
  readonly title: string;
  readonly description: string;
  readonly sections: readonly ConsoleSettingsSection[];
  readonly port: ConsolePort;
}

export function SettingsPage({ title, description, sections, port }: SettingsPageProps) {
  const [values, setValues] = useState<ConsoleSettings['values']>({});
  const [original, setOriginal] = useState<ConsoleSettings['values']>({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const dirty = JSON.stringify(values) !== JSON.stringify(original);

  const load = useCallback(async (): Promise<void> => {
    setLoading(true);
    try {
      const settings = await port.readSettings();
      setValues(settings.values);
      setOriginal(settings.values);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : '设置加载失败');
    } finally {
      setLoading(false);
    }
  }, [port]);

  useEffect(() => { void load(); }, [load]);

  const save = async (): Promise<void> => {
    setSaving(true);
    setError('');
    setNotice('');
    try {
      const next = await port.saveSettings(values);
      setValues(next.values);
      setOriginal(next.values);
      setNotice('设置已保存，并将在下一次客户端同步时生效。');
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : '保存失败，请稍后重试。');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="ea-page-stack">
      <section className="ea-page-intro ea-page-intro-row">
        <div><p className="ea-eyebrow">企业配置</p><h2>{title}</h2><p>{description}</p></div>
        <div className="ea-page-actions"><button className="ea-button" type="button" disabled={!dirty || saving} onClick={() => setValues(original)}>撤销更改</button><button className="ea-button is-primary" type="button" disabled={!dirty || saving} onClick={() => void save()}>{saving ? '保存中…' : '保存设置'}</button></div>
      </section>
      {error ? <div className="ea-message is-error" role="alert"><strong>操作未完成</strong><p>{error}</p></div> : null}
      {notice ? <div className="ea-message is-success" role="status"><strong>保存成功</strong><p>{notice}</p></div> : null}
      {loading ? <div className="ea-loading"><span className="ea-spinner" /><div><strong>正在加载企业设置</strong><p>正在读取当前配置…</p></div></div> : (
        <div className="ea-settings-layout">
          <nav className="ea-section-nav" aria-label="设置分区">
            {sections.map((section) => <button key={section.id} type="button" onClick={() => document.getElementById(section.id)?.scrollIntoView({ behavior: 'smooth' })}>{section.title}</button>)}
            <div className="ea-section-nav-note"><ConsoleIcon id="security" /><p>配置变更会记录在管理员日志中。</p></div>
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
                      value={values[field.id] ?? field.defaultValue}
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
