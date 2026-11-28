import { useEffect, useMemo, useRef, useState } from 'react';
import {
  type ConsolePageId,
} from '@sdkwork/enterprise-admin-pc-core';
import { ConsoleIcon } from './ConsoleIcon.js';
import { shellCommonZhCn } from '../i18n/zh-CN/enterprise/shell/common.js';
import { shellCommonEnUs } from '../i18n/en-US/enterprise/shell/common.js';
import { useConsoleLocale } from './ConsoleLocaleContext.js';
import { localizeConsoleNavigation } from '../navigation.js';

interface CommandPaletteProps {
  readonly onClose: () => void;
  readonly onNavigate: (pageId: ConsolePageId) => void;
}

export function CommandPalette({ onClose, onNavigate }: CommandPaletteProps) {
  const [keyword, setKeyword] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  const { locale } = useConsoleLocale();
  const messages = locale === 'zh-CN' ? shellCommonZhCn : shellCommonEnUs;
  const navigation = useMemo(() => localizeConsoleNavigation(locale), [locale]);
  const results = useMemo(() => {
    const query = keyword.trim().toLocaleLowerCase();
    return navigation.flatMap((group) => group.children
      .filter((entry) => query.length === 0 || [entry.label, entry.description, group.label, ...entry.keywords]
        .join(' ').toLocaleLowerCase().includes(query))
      .map((entry) => ({ group, entry }))).slice(0, 10);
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
          ) : results.map(({ group, entry }) => (
            <button key={entry.id} type="button" onClick={() => onNavigate(entry.id)}>
              <span className="ea-command-icon"><ConsoleIcon id={group.icon} /></span>
              <span><strong>{entry.label}</strong><small>{group.label} · {entry.description}</small></span>
              <span className="ea-command-enter">↵</span>
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}
