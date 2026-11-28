import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  CONSOLE_THEME_PRESETS,
  DEFAULT_CONSOLE_APPEARANCE,
  normalizeConsoleImageUrl,
  parseConsoleAppearance,
  type ConsoleAppearance,
  type ConsoleBackgroundType,
} from '../appearance.js';
import { useConsoleLocale } from '../components/ConsoleLocaleContext.js';
import { useConsoleThemeContext } from '../components/ConsoleThemeContext.js';
import { appearanceEnUs } from '../i18n/en-US/enterprise/appearance/page.ts';
import { appearanceZhCn } from '../i18n/zh-CN/enterprise/appearance/page.ts';

type AppearanceMessages = { readonly [Key in keyof typeof appearanceZhCn]: string };

const backgroundTypes: readonly ConsoleBackgroundType[] = ['solid', 'gradient', 'image'];

function formatMessage(template: string, values: Readonly<Record<string, string>>): string {
  return Object.entries(values).reduce((message, [key, value]) => message.replaceAll(`{${key}}`, value), template);
}

export function AppearancePage() {
  const { locale } = useConsoleLocale();
  const messages: AppearanceMessages = locale === 'zh-CN' ? appearanceZhCn : appearanceEnUs;
  const theme = useConsoleThemeContext();
  const [draft, setDraft] = useState<ConsoleAppearance>(theme.appearance);
  const original = useRef(theme.appearance);
  const [notice, setNotice] = useState<'saved' | null>(null);
  const dirty = JSON.stringify(draft) !== JSON.stringify(original.current);
  const activeBackgroundColor = theme.resolvedMode === 'dark' ? draft.darkBackgroundColor : draft.lightBackgroundColor;
  const invalidImage = draft.backgroundType === 'image' && draft.imageUrl.trim().length > 0 && normalizeConsoleImageUrl(draft.imageUrl).length === 0;
  const resolvedModeLabel = theme.resolvedMode === 'dark' ? messages.darkMode : messages.lightMode;
  const resolvedModeName = theme.resolvedMode === 'dark' ? messages.dark : messages.light;
  const themeModes = [
    { id: 'light', label: messages.lightMode, description: messages.lightModeDescription },
    { id: 'dark', label: messages.darkMode, description: messages.darkModeDescription },
    { id: 'system', label: messages.systemMode, description: messages.systemModeDescription },
  ] as const;
  const backgroundTypeLabels: Readonly<Record<ConsoleBackgroundType, string>> = {
    solid: messages.solid,
    gradient: messages.gradient,
    image: messages.image,
  };
  const presetLabels: Readonly<Record<string, string>> = {
    'tech-blue': messages.techBlue,
    indigo: messages.indigo,
    cyan: messages.cyan,
    emerald: messages.emerald,
    amber: messages.amber,
    rose: messages.rose,
  };

  useEffect(() => {
    original.current = theme.appearance;
    setDraft(theme.appearance);
  }, [theme.appearance]);

  useEffect(() => () => theme.previewAppearance(original.current), [theme.previewAppearance]);

  const update = (patch: Partial<ConsoleAppearance>): void => {
    const next = { ...draft, ...patch };
    setDraft(next);
    theme.previewAppearance(next);
    setNotice(null);
  };

  const save = (): void => {
    const normalized = parseConsoleAppearance(draft);
    theme.saveAppearance(normalized);
    original.current = normalized;
    setDraft(normalized);
    setNotice('saved');
  };

  const discard = (): void => {
    setDraft(original.current);
    theme.previewAppearance(original.current);
    setNotice(null);
  };

  return (
    <div className="ea-page-stack ea-appearance-page">
      <section className="ea-page-intro ea-page-intro-row">
        <div><p className="ea-eyebrow">{messages.eyebrow}</p><h2>{messages.title}</h2><p>{messages.description}</p></div>
        <div className="ea-page-actions">
          <button className="ea-button" type="button" onClick={() => update(DEFAULT_CONSOLE_APPEARANCE)}>{messages.restoreDefaults}</button>
          <button className="ea-button" type="button" disabled={!dirty} onClick={discard}>{messages.discardChanges}</button>
          <button className="ea-button is-primary" type="button" disabled={!dirty || invalidImage} onClick={save}>{messages.saveAppearance}</button>
        </div>
      </section>

      {notice === 'saved' ? <div className="ea-message is-success" role="status"><strong>{messages.savedTitle}</strong><p>{messages.savedNotice}</p></div> : null}
      {invalidImage ? <div className="ea-message is-error" role="alert"><strong>{messages.invalidImageTitle}</strong><p>{messages.invalidImageDescription}</p></div> : null}

      <div className="ea-appearance-layout">
        <div className="ea-appearance-sections">
          <AppearancePanel title={messages.displayMode} description={messages.displayModeDescription}>
            <div className="ea-theme-mode-grid">
              {themeModes.map((mode) => (
                <button key={mode.id} className={`ea-theme-mode-card${draft.mode === mode.id ? ' is-selected' : ''}`} type="button" aria-pressed={draft.mode === mode.id} onClick={() => update({ mode: mode.id })}>
                  <span className={`ea-mode-illustration is-${mode.id}`} aria-hidden="true"><i /><b /><em /></span>
                  <strong>{mode.label}</strong><small>{mode.description}</small>
                </button>
              ))}
            </div>
          </AppearancePanel>

          <AppearancePanel title={messages.themeColor} description={messages.themeColorDescription}>
            <div className="ea-color-presets">
              {CONSOLE_THEME_PRESETS.map((preset) => {
                const label = presetLabels[preset.id] ?? preset.id;
                return (
                  <button key={preset.id} className={`ea-color-preset${draft.primaryColor.toLowerCase() === preset.color ? ' is-selected' : ''}`} type="button" aria-label={label} aria-pressed={draft.primaryColor.toLowerCase() === preset.color} onClick={() => update({ primaryColor: preset.color })}>
                    <span style={{ backgroundColor: preset.color }}>{draft.primaryColor.toLowerCase() === preset.color ? '✓' : ''}</span><small>{label}</small>
                  </button>
                );
              })}
            </div>
            <div className="ea-custom-color-row">
              <div><strong>{messages.customThemeColor}</strong><p>{messages.customThemeColorDescription}</p></div>
              <label className="ea-color-input"><input type="color" value={draft.primaryColor} aria-label={messages.customThemeColor} onChange={(event) => update({ primaryColor: event.target.value })} /><span>{draft.primaryColor.toUpperCase()}</span></label>
            </div>
          </AppearancePanel>

          <AppearancePanel title={messages.pageBackground} description={messages.pageBackgroundDescription}>
            <div className="ea-segmented-control" aria-label={messages.backgroundType}>
              {backgroundTypes.map((type) => <button key={type} type="button" aria-pressed={draft.backgroundType === type} className={draft.backgroundType === type ? 'is-selected' : ''} onClick={() => update({ backgroundType: type })}>{backgroundTypeLabels[type]}</button>)}
            </div>
            {draft.backgroundType === 'solid' ? (
              <div className="ea-background-option">
                <div><strong>{formatMessage(messages.modeBackgroundColor, { mode: resolvedModeName })}</strong><p>{messages.backgroundColorsDescription}</p></div>
                <label className="ea-color-input"><input type="color" value={activeBackgroundColor} aria-label={messages.backgroundColor} onChange={(event) => update(theme.resolvedMode === 'dark' ? { darkBackgroundColor: event.target.value } : { lightBackgroundColor: event.target.value })} /><span>{activeBackgroundColor.toUpperCase()}</span></label>
              </div>
            ) : null}
            {draft.backgroundType === 'gradient' ? (
              <div className="ea-gradient-editor">
                <label><span>{messages.startColor}</span><span className="ea-color-input"><input type="color" value={draft.gradientStart} aria-label={messages.startColorLabel} onChange={(event) => update({ gradientStart: event.target.value })} /><b>{draft.gradientStart.toUpperCase()}</b></span></label>
                <span className="ea-gradient-arrow" aria-hidden="true">→</span>
                <label><span>{messages.endColor}</span><span className="ea-color-input"><input type="color" value={draft.gradientEnd} aria-label={messages.endColorLabel} onChange={(event) => update({ gradientEnd: event.target.value })} /><b>{draft.gradientEnd.toUpperCase()}</b></span></label>
              </div>
            ) : null}
            {draft.backgroundType === 'image' ? (
              <label className="ea-image-url-field"><strong>{messages.backgroundImageUrl}</strong><input type="url" value={draft.imageUrl} placeholder="https://example.com/background.jpg" onChange={(event) => update({ imageUrl: event.target.value })} /><small>{messages.backgroundImageDescription}</small></label>
            ) : null}
          </AppearancePanel>
        </div>

        <aside className="ea-appearance-preview" aria-label={messages.preview}>
          <div className="ea-preview-heading"><div><strong>{messages.livePreview}</strong><p>{formatMessage(messages.currentMode, { mode: resolvedModeLabel })}</p></div><span>{messages.live}</span></div>
          <div className="ea-preview-window">
            <div className="ea-preview-sidebar"><i /><span /><b /><span /><span /></div>
            <div className="ea-preview-main">
              <div className="ea-preview-topbar"><span /><i /></div>
              <div className="ea-preview-content"><small>{messages.previewEyebrow}</small><strong>{messages.previewTitle}</strong><p>{messages.previewDescription}</p><div className="ea-preview-cards"><i /><i /><i /></div><button type="button">{messages.primaryAction}</button></div>
            </div>
          </div>
          <p className="ea-preview-note">{messages.previewNote}</p>
        </aside>
      </div>
    </div>
  );
}

function AppearancePanel({ title, description, children }: { readonly title: string; readonly description: string; readonly children: ReactNode }) {
  return <section className="ea-panel ea-appearance-panel"><header><h3>{title}</h3><p>{description}</p></header>{children}</section>;
}
