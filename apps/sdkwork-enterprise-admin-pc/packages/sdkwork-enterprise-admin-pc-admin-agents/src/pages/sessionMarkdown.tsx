import { useState, type ReactNode } from 'react';
import type { SessionManagementMessages } from '../i18n/manifest.ts';

/** Tiny safe Markdown renderer for session message content: no raw HTML, React nodes only. */
export function SessionMarkdown({ text, messages, className }: {
  readonly text: string;
  readonly messages: SessionManagementMessages;
  readonly className?: string;
}) {
  return (
    <div className={`ea-session-md${className === undefined ? '' : ` ${className}`}`}>
      {renderBlocks(text, messages)}
    </div>
  );
}

function renderBlocks(text: string, messages: SessionManagementMessages): ReactNode[] {
  const lines = text.replace(/\r\n?/g, '\n').split('\n');
  const blocks: ReactNode[] = [];
  let index = 0;
  let key = 0;
  const nextKey = (prefix: string): string => `${prefix}-${key++}`;
  while (index < lines.length) {
    const line = lines[index] ?? '';
    const trimmed = line.trim();
    if (trimmed.length === 0) {
      index += 1;
      continue;
    }
    const fence = /^```\s*([\w.+#-]*)\s*$/.exec(trimmed);
    if (fence !== null) {
      const language = fence[1] ?? '';
      const codeLines: string[] = [];
      index += 1;
      while (index < lines.length && !/^```\s*$/.test(lines[index]?.trim() ?? '')) {
        codeLines.push(lines[index] ?? '');
        index += 1;
      }
      if (index < lines.length) index += 1;
      blocks.push(<CodeBlock key={nextKey('code')} code={codeLines.join('\n')} language={language} messages={messages} />);
      continue;
    }
    const heading = /^(#{1,6})\s+(.*)$/.exec(line);
    if (heading !== null) {
      const level = Math.min(6, heading[1]?.length ?? 1);
      const content = renderInline(heading[2] ?? '', nextKey('heading-inline'));
      blocks.push(
        <div key={nextKey('heading')} className={`ea-session-md-heading is-level-${level}`} role="heading" aria-level={level}>
          {content}
        </div>,
      );
      index += 1;
      continue;
    }
    if (/^(-{3,}|\*{3,}|_{3,})$/.test(trimmed)) {
      blocks.push(<hr key={nextKey('hr')} className="ea-session-md-hr" />);
      index += 1;
      continue;
    }
    if (trimmed.startsWith('>')) {
      const quoteLines: string[] = [];
      while (index < lines.length && (lines[index]?.trim() ?? '').startsWith('>')) {
        quoteLines.push((lines[index] ?? '').replace(/^\s*>\s?/, ''));
        index += 1;
      }
      blocks.push(
        <blockquote key={nextKey('quote')} className="ea-session-md-quote">
          {renderInline(quoteLines.join('\n'), nextKey('quote-inline'))}
        </blockquote>,
      );
      continue;
    }
    if (isTableStart(lines, index)) {
      const headerCells = splitTableRow(line);
      index += 2;
      const rows: string[][] = [];
      while (index < lines.length) {
        const rowLine = lines[index] ?? '';
        if (rowLine.trim().length === 0 || !rowLine.includes('|')) break;
        rows.push(splitTableRow(rowLine));
        index += 1;
      }
      blocks.push(
        <div key={nextKey('table-wrap')} className="ea-table-scroll ea-session-md-table-wrap">
          <table className="ea-session-md-table">
            <thead>
              <tr>{headerCells.map((cell, cellIndex) => <th key={`${cellIndex}-${cell}`}>{renderInline(cell, nextKey('th'))}</th>)}</tr>
            </thead>
            <tbody>
              {rows.map((row, rowIndex) => (
                <tr key={rowIndex}>
                  {headerCells.map((_, cellIndex) => (
                    <td key={cellIndex}>{renderInline(row[cellIndex] ?? '', nextKey('td'))}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>,
      );
      continue;
    }
    const unordered = /^\s*[-*+]\s+(.*)$/.test(line);
    const ordered = /^\s*\d+[.)]\s+(.*)$/.test(line);
    if (unordered || ordered) {
      const pattern = ordered ? /^\s*\d+[.)]\s+(.*)$/ : /^\s*[-*+]\s+(.*)$/;
      const items: string[] = [];
      while (index < lines.length && pattern.test(lines[index] ?? '')) {
        const match = pattern.exec(lines[index] ?? '');
        items.push(match?.[1] ?? '');
        index += 1;
      }
      const children = items.map((item, itemIndex) => (
        <li key={itemIndex}>{renderInline(item, nextKey('li'))}</li>
      ));
      blocks.push(ordered
        ? <ol key={nextKey('ol')} className="ea-session-md-list">{children}</ol>
        : <ul key={nextKey('ul')} className="ea-session-md-list">{children}</ul>);
      continue;
    }
    const paragraph: string[] = [line];
    index += 1;
    while (index < lines.length) {
      const candidate = lines[index] ?? '';
      const candidateTrimmed = candidate.trim();
      if (candidateTrimmed.length === 0
        || candidateTrimmed.startsWith('```')
        || /^(#{1,6})\s+/.test(candidate)
        || candidateTrimmed.startsWith('>')
        || /^\s*[-*+]\s+/.test(candidate)
        || /^\s*\d+[.)]\s+/.test(candidate)
        || /^(-{3,}|\*{3,}|_{3,})$/.test(candidateTrimmed)) {
        break;
      }
      if (isTableStart(lines, index)) break;
      paragraph.push(candidate);
      index += 1;
    }
    blocks.push(
      <p key={nextKey('p')} className="ea-session-md-paragraph">
        {renderInline(paragraph.join('\n'), nextKey('p-inline'))}
      </p>,
    );
  }
  return blocks;
}

function isTableStart(lines: readonly string[], index: number): boolean {
  const header = lines[index] ?? '';
  const separator = lines[index + 1] ?? '';
  return header.includes('|') && /^\s*\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)+\|?\s*$/.test(separator);
}

function splitTableRow(line: string): string[] {
  return line.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map((cell) => cell.trim());
}

function renderInline(text: string, keyPrefix: string): ReactNode[] {
  const nodes: ReactNode[] = [];
  const pattern = /(`[^`\n]+`|\*\*[^*]+\*\*|__[^_]+__|~~[^~]+~~|\*[^*\n]+\*|_[^_\n]+_|\[[^\]\n]+\]\([^)\s]+\)|\n)/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let key = 0;
  const pushText = (value: string): void => {
    if (value.length === 0) return;
    nodes.push(value);
    key += 1;
  };
  while ((match = pattern.exec(text)) !== null) {
    pushText(text.slice(lastIndex, match.index));
    const token = match[0];
    const tokenKey = `${keyPrefix}-${key++}`;
    if (token === '\n') {
      nodes.push(<br key={tokenKey} />);
    } else if (token.startsWith('`') && token.endsWith('`')) {
      nodes.push(<code key={tokenKey} className="ea-session-md-inline-code">{token.slice(1, -1)}</code>);
    } else if ((token.startsWith('**') && token.endsWith('**')) || (token.startsWith('__') && token.endsWith('__'))) {
      nodes.push(<strong key={tokenKey}>{renderInline(token.slice(2, -2), `${tokenKey}-b`)}</strong>);
    } else if (token.startsWith('~~') && token.endsWith('~~')) {
      nodes.push(<del key={tokenKey}>{renderInline(token.slice(2, -2), `${tokenKey}-d`)}</del>);
    } else if (token.startsWith('*') || token.startsWith('_')) {
      nodes.push(<em key={tokenKey}>{renderInline(token.slice(1, -1), `${tokenKey}-i`)}</em>);
    } else {
      const link = /^\[([^\]\n]+)\]\(([^)\s]+)\)$/.exec(token);
      if (link !== null && isSafeUrl(link[2] ?? '')) {
        nodes.push(
          <a key={tokenKey} className="ea-session-md-link" href={link[2]} target="_blank" rel="noreferrer noopener">
            {renderInline(link[1] ?? '', `${tokenKey}-a`)}
          </a>,
        );
      } else {
        nodes.push(token);
      }
    }
    lastIndex = match.index + token.length;
  }
  pushText(text.slice(lastIndex));
  return nodes;
}

function isSafeUrl(value: string): boolean {
  const trimmed = value.trim();
  return /^https?:\/\//i.test(trimmed) || /^mailto:/i.test(trimmed);
}

function CodeBlock({ code, language, messages }: {
  readonly code: string;
  readonly language: string;
  readonly messages: SessionManagementMessages;
}) {
  const [copied, setCopied] = useState(false);
  const copy = (): void => {
    if (typeof navigator === 'undefined' || navigator.clipboard === undefined) return;
    void navigator.clipboard.writeText(code).then(() => {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    }).catch(() => undefined);
  };
  return (
    <div className="ea-session-md-code">
      <div className="ea-session-md-code-header">
        <span>{language.length > 0 ? language : 'text'}</span>
        <button type="button" className="ea-session-md-code-copy" onClick={copy}>
          {copied ? messages.codeBlockCopied : messages.codeBlockCopy}
        </button>
      </div>
      <pre><code>{code}</code></pre>
    </div>
  );
}
