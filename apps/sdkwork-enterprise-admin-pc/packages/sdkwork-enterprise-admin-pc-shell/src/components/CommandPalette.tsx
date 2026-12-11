import { useEffect, useMemo, useRef, useState } from 'react';
import {
  type ConsolePageId,
  type ResolvedConsoleNavigationGroup,
} from '@sdkwork/enterprise-admin-pc-core';
import { ConsoleIcon } from './ConsoleIcon.js';
import { shellCommonZhCn } from '../i18n/zh-CN/enterprise/shell/common.js';
import { shellCommonEnUs } from '../i18n/en-US/enterprise/shell/common.js';
import { useConsoleLocale } from './ConsoleLocaleContext.js';

interface CommandPaletteProps {
  /** Visibility-resolved navigation (hidden entries already removed). */
  readonly groups: readonly ResolvedConsoleNavigationGroup[];
  readonly onClose: () => void;
  readonly onNavigate: (pageId: ConsolePageId) => void;
}

export function CommandPalette({ groups, onClose, onNavigate }: CommandPaletteProps) {
  const [keyword, setKeyword] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  const { locale } = useConsoleLocale();
  const messages = locale === 'zh-CN' ? shellCommonZhCn : shellCommonEnUs;
  const navigation = groups;
  const results = useMemo(() => {
    const query = keyword.trim().toLocaleLowerCase();
    return navigation.flatMap(({ group, entries }) => entries
      .filter(({ entry }) => query.length === 0 || [entry.label, entry.description, group.label, ...entry.keywords]
        .join(' ').toLocaleLowerCase().includes(query))
      .map(({ entry, access }) => ({ group, entry, access }))).slice(0, 10);
  }, [keyword, navigation]);

  useEffect(() => {
    inputRef.current?.focus();
    const handleKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') closeRef.current();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  return (
    <div className="ea-overlay" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <section className="ea-command" role="dialog" aria-modal="true" aria-label={messages.searchLabel}>
        <div className="ea-command-search">
          <ConsoleIcon id="overview" size={18} />
          <input
            ref={inputRef}
            value={keyword}
            onChange={(event) => setKeyword(event.target.value)}
            placeholder={messages.searchPlaceholder}
            aria-label={messages.searchLabel}
          />
          <kbd>ESC</kbd>
        </div>
        <div className="ea-command-results">
          <p className="ea-command-label">{keyword.trim().length === 0 ? messages.quickNavigate : messages.searchResults}</p>
          {results.length === 0 ? (
            <div className="ea-command-empty">{messages.noSearchResults}</div>
          ) : results.map(({ group, entry, access }) => {
            const locked = access === 'locked';
            return (
              <button key={entry.id} className={locked ? 'is-locked' : undefined} type="button" aria-disabled={locked || undefined} aria-label={locked ? `${entry.label} (${messages.noPermission})` : undefined} onClick={() => onNavigate(entry.id)}>
                <span className="ea-command-icon"><ConsoleIcon id={group.icon} /></span>
                <span><strong>{entry.label}</strong><small>{group.label} · {entry.description}{locked ? ` · ${messages.noPermission}` : ''}</small></span>
                <span className="ea-command-enter">↵</span>
              </button>
            );
          })}
        </div>
      </section>
    </div>
  );
}
