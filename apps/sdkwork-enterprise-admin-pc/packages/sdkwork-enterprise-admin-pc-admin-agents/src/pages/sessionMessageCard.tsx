import { useEffect, useState, type ReactNode } from 'react';
import type {
  EnterpriseAdminSessionDriveRef,
  EnterpriseAdminSessionItem,
  EnterpriseAdminSessionItemKind,
  EnterpriseAdminSessionItemStatus,
  EnterpriseAdminSessionKind,
  EnterpriseAdminSessionEntrySurface,
  EnterpriseAdminSessionStatus,
  EnterpriseAdminSessionSummary,
} from '../services/enterpriseAdminAgentsSessionService.ts';
import type { AgentsLocale, SessionManagementMessages } from '../i18n/manifest.ts';
import { SessionMarkdown } from './sessionMarkdown.tsx';

export function sessionStatusLabel(status: EnterpriseAdminSessionStatus, messages: SessionManagementMessages): string {
  const labels: Readonly<Record<EnterpriseAdminSessionStatus, string>> = {
    active: messages.statusActive,
    idle: messages.statusIdle,
    closed: messages.statusClosed,
    archived: messages.statusArchived,
  };
  return labels[status];
}

export function sessionKindLabel(kind: EnterpriseAdminSessionKind, messages: SessionManagementMessages): string {
  const labels: Readonly<Record<EnterpriseAdminSessionKind, string>> = {
    assistant: messages.kindAssistant,
    coding: messages.kindCoding,
    automation: messages.kindAutomation,
    im_dispatch: messages.kindImDispatch,
  };
  return labels[kind];
}

export function entrySurfaceLabel(surface: EnterpriseAdminSessionEntrySurface, messages: SessionManagementMessages): string {
  const labels: Readonly<Record<EnterpriseAdminSessionEntrySurface, string>> = {
    pc: messages.surfacePc,
    h5: messages.surfaceH5,
    flutter: messages.surfaceFlutter,
    mini_program: messages.surfaceMiniProgram,
    api: messages.surfaceApi,
    im_dispatch: messages.surfaceImDispatch,
    automation: messages.surfaceAutomation,
  };
  return labels[surface];
}

export function sessionItemKindLabel(kind: EnterpriseAdminSessionItemKind, messages: SessionManagementMessages): string {
  const labels: Readonly<Record<EnterpriseAdminSessionItemKind, string>> = {
    user_input: messages.itemKindUserInput,
    system_instruction: messages.itemKindSystemInstruction,
    assistant_output: messages.itemKindAssistantOutput,
    reasoning: messages.itemKindReasoning,
    tool_call: messages.itemKindToolCall,
    tool_result: messages.itemKindToolResult,
    artifact_reference: messages.itemKindArtifactReference,
    status_notice: messages.itemKindStatusNotice,
    error_notice: messages.itemKindErrorNotice,
  };
  return labels[kind];
}

export function sessionItemStatusLabel(status: EnterpriseAdminSessionItemStatus, messages: SessionManagementMessages): string {
  const labels: Readonly<Record<EnterpriseAdminSessionItemStatus, string>> = {
    pending: messages.itemStatusPending,
    completed: messages.itemStatusCompleted,
    failed: messages.itemStatusFailed,
    cancelled: messages.itemStatusCancelled,
    redacted: messages.itemStatusRedacted,
  };
  return labels[status];
}

export function sessionStatusTone(status: EnterpriseAdminSessionStatus): string {
  if (status === 'active') return 'is-active';
  if (status === 'idle') return 'is-idle';
  return 'is-closed';
}

export function itemStatusTone(status: EnterpriseAdminSessionItemStatus): string {
  if (status === 'completed') return 'is-success';
  if (status === 'pending') return 'is-pending';
  if (status === 'redacted') return 'is-muted';
  return 'is-error';
}

export function formatSessionDate(value: string, locale: AgentsLocale, options?: Intl.DateTimeFormatOptions): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat(locale, options ?? { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }).format(date);
}

export function formatSessionNumber(value: number, locale: AgentsLocale): string {
  return new Intl.NumberFormat(locale).format(value);
}

export function formatTokens(template: string, values: Readonly<Record<string, string | number>>): string {
  return Object.entries(values).reduce((text, [key, value]) => text.replaceAll(`{${key}}`, String(value)), template);
}

type SurfaceTone = 'user' | 'assistant' | 'system' | 'reasoning' | 'tool' | 'artifact' | 'notice' | 'error';

function cardTone(item: EnterpriseAdminSessionItem): SurfaceTone {
  if (item.status === 'failed' || item.kind === 'error_notice') return 'error';
  switch (item.kind) {
    case 'user_input': return 'user';
    case 'assistant_output': return 'assistant';
    case 'system_instruction': return 'system';
    case 'reasoning': return 'reasoning';
    case 'tool_call':
    case 'tool_result': return 'tool';
    case 'artifact_reference': return 'artifact';
    case 'status_notice': return 'notice';
  }
}

function roleLabel(tone: SurfaceTone, item: EnterpriseAdminSessionItem, messages: SessionManagementMessages): string {
  if (tone === 'user') return messages.messageRoleUser;
  if (tone === 'assistant') return messages.messageRoleAssistant;
  if (tone === 'system') return messages.messageRoleSystem;
  if (tone === 'tool') return messages.messageRoleTool;
  return sessionItemKindLabel(item.kind, messages);
}

function avatarGlyph(tone: SurfaceTone): string {
  switch (tone) {
    case 'user': return 'U';
    case 'assistant': return 'AI';
    case 'system': return 'SYS';
    case 'reasoning': return 'R';
    case 'tool': return 'T';
    case 'artifact': return 'F';
    case 'notice': return 'i';
    case 'error': return '!';
  }
}

function prettyJson(value: unknown): string {
  try {
    return JSON.stringify(value, null, 2) ?? String(value);
  } catch {
    return String(value);
  }
}

function copyText(value: string): void {
  if (typeof navigator === 'undefined' || navigator.clipboard === undefined) return;
  void navigator.clipboard.writeText(value).catch(() => undefined);
}

export function SessionMessageCard({ item, session, memberName, agentName, messages, locale, expandAll, expansionVersion }: {
  readonly item: EnterpriseAdminSessionItem;
  readonly session: EnterpriseAdminSessionSummary;
  readonly memberName: string;
  readonly agentName: string;
  readonly messages: SessionManagementMessages;
  readonly locale: AgentsLocale;
  readonly expandAll: boolean | null;
  readonly expansionVersion: number;
}) {
  const tone = cardTone(item);
  const collapsible = item.kind === 'reasoning' || item.kind === 'tool_call' || item.kind === 'tool_result' || item.kind === 'system_instruction';
  const [open, setOpen] = useState(item.status === 'failed');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (expandAll !== null) setOpen(expandAll);
  }, [expandAll, expansionVersion]);

  const redacted = item.status === 'redacted' || item.redactedAt !== null;
  const hasContent = item.content !== null && item.content.trim().length > 0;
  const argumentsJson = item.toolArguments === null ? null : prettyJson(item.toolArguments);
  const resultJson = item.toolResult === null ? null : prettyJson(item.toolResult);
  const copyPayload = hasContent && item.content !== null
    ? item.content
    : prettyJson({
        kind: item.kind,
        status: item.status,
        toolName: item.toolName,
        toolCallId: item.toolCallId,
        toolArguments: item.toolArguments,
        toolResult: item.toolResult,
        driveRefs: item.driveRefs,
      });
  const onCopy = (): void => {
    copyText(copyPayload);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1600);
  };

  return (
    <li className={`ea-session-msg is-${tone}${item.status === 'failed' ? ' is-failed' : ''}`}>
      <div className="ea-session-msg-avatar" aria-hidden="true">{avatarGlyph(tone)}</div>
      <article className="ea-session-msg-card">
        <header className="ea-session-msg-header">
          <div className="ea-session-msg-identity">
            <strong>{roleLabel(tone, item, messages)}</strong>
            <span className="ea-session-msg-subtitle">
              {tone === 'user' ? memberName : tone === 'assistant' ? agentName : sessionItemKindLabel(item.kind, messages)}
            </span>
          </div>
          <div className="ea-session-msg-meta">
            <span className={`ea-session-status ${itemStatusTone(item.status)}`}>{sessionItemStatusLabel(item.status, messages)}</span>
            <time dateTime={item.createdAt}>{formatSessionDate(item.createdAt, locale)}</time>
            <button type="button" className="ea-session-copy-button" onClick={onCopy}>
              {copied ? messages.copied : messages.copyMessage}
            </button>
          </div>
        </header>

        {collapsible ? (
          <div className="ea-session-collapsible">
            <button type="button" className="ea-session-collapsible-toggle" aria-expanded={open} onClick={() => setOpen((value) => !value)}>
              <Chevron open={open} />
              <span>{open ? messages.collapseDetails : messages.expandDetails}</span>
              {item.kind === 'tool_call' || item.kind === 'tool_result' ? (
                <small>{item.toolName ?? sessionItemKindLabel(item.kind, messages)}</small>
              ) : null}
            </button>
            {open ? (
              <div className="ea-session-collapsible-body">
                {renderBody()}
              </div>
            ) : null}
          </div>
        ) : renderBody()}

        {item.driveRefs.length > 0 ? <DriveRefs refs={item.driveRefs} messages={messages} /> : null}

        <footer className="ea-session-msg-footer">
          <span>{formatTokens(messages.sequenceLabel, { sequence: formatSessionNumber(item.sequence, locale) })}</span>
          {(item.inputTokens > 0 || item.outputTokens > 0) ? (
            <span>{formatTokens(messages.messageTokensLabel, {
              input: formatSessionNumber(item.inputTokens, locale),
              output: formatSessionNumber(item.outputTokens, locale),
            })}</span>
          ) : null}
          {item.modelId === null ? null : <span>{messages.modelLabel}: {item.modelId}</span>}
          {item.toolName === null ? null : <span>{messages.toolLabel}: {item.toolName}</span>}
          {item.toolCallId === null ? null : <code title={item.toolCallId}>{item.toolCallId}</code>}
          {item.completedAt === null ? null : (
            <span>{messages.completedAtLabel}: {formatSessionDate(item.completedAt, locale)}</span>
          )}
          <span className="ea-session-msg-session-id" title={session.sessionId}>{session.sessionId}</span>
        </footer>
      </article>
    </li>
  );

  function renderBody(): ReactNode {
    if (redacted) {
      return <div className="ea-session-redacted" role="note">{messages.redactedContent}</div>;
    }
    if (item.kind === 'artifact_reference') {
      return item.driveRefs.length === 0
        ? <p className="ea-session-empty-content">{hasContent && item.content !== null ? item.content : messages.noContent}</p>
        : hasContent && item.content !== null
          ? <SessionMarkdown text={item.content} messages={messages} />
          : <p className="ea-session-empty-content">{messages.artifactTitle}</p>;
    }
    if (item.kind === 'tool_call') {
      return (
        <div className="ea-session-tool-body">
          {hasContent && item.content !== null ? <SessionMarkdown text={item.content} messages={messages} /> : null}
          {argumentsJson === null ? (
            hasContent ? null : <p className="ea-session-empty-content">{messages.noContent}</p>
          ) : (
            <JsonBlock title={messages.argumentsLabel} json={argumentsJson} copyLabel={messages.copyJson} copiedLabel={messages.copied} />
          )}
        </div>
      );
    }
    if (item.kind === 'tool_result') {
      return (
        <div className="ea-session-tool-body">
          {resultJson === null ? null : (
            <JsonBlock
              title={messages.resultLabel}
              json={resultJson}
              copyLabel={messages.copyJson}
              copiedLabel={messages.copied}
              tone={item.status === 'failed' ? 'error' : 'default'}
            />
          )}
          {hasContent && item.content !== null ? <SessionMarkdown text={item.content} messages={messages} /> : null}
          {resultJson === null && !hasContent ? <p className="ea-session-empty-content">{messages.noContent}</p> : null}
        </div>
      );
    }
    if (item.kind === 'system_instruction' || item.kind === 'reasoning' || item.kind === 'status_notice' || item.kind === 'error_notice') {
      return hasContent && item.content !== null
        ? <SessionMarkdown text={item.content} messages={messages} className="is-quiet" />
        : <p className="ea-session-empty-content">{messages.noContent}</p>;
    }
    if (!hasContent || item.content === null) {
      return <p className="ea-session-empty-content">{messages.noContent}</p>;
    }
    return <SessionMarkdown text={item.content} messages={messages} />;
  }
}

function JsonBlock({ title, json, copyLabel, copiedLabel, tone = 'default' }: {
  readonly title: string;
  readonly json: string;
  readonly copyLabel: string;
  readonly copiedLabel: string;
  readonly tone?: 'default' | 'error';
}) {
  const [copied, setCopied] = useState(false);
  return (
    <div className={`ea-session-json${tone === 'error' ? ' is-error' : ''}`}>
      <div className="ea-session-json-header">
        <span>{title}</span>
        <button type="button" onClick={() => {
          copyText(json);
          setCopied(true);
          window.setTimeout(() => setCopied(false), 1600);
        }}>{copied ? copiedLabel : copyLabel}</button>
      </div>
      <pre><code>{json}</code></pre>
    </div>
  );
}

function DriveRefs({ refs, messages }: { readonly refs: readonly EnterpriseAdminSessionDriveRef[]; readonly messages: SessionManagementMessages }) {
  const roleLabels: Readonly<Record<EnterpriseAdminSessionDriveRef['resourceRole'], string>> = {
    attachment: messages.driveRefRoleAttachment,
    image: messages.driveRefRoleImage,
    audio: messages.driveRefRoleAudio,
    generated_output: messages.driveRefRoleGeneratedOutput,
    artifact: messages.driveRefRoleArtifact,
  };
  const statusLabels: Readonly<Record<EnterpriseAdminSessionDriveRef['status'], string>> = {
    active: messages.driveRefStatusActive,
    unavailable: messages.driveRefStatusUnavailable,
    deleted: messages.driveRefStatusDeleted,
  };
  return (
    <div className="ea-session-drive-refs">
      <span className="ea-session-drive-refs-title">{messages.attachmentsTitle}</span>
      <ul>
        {refs.map((ref, index) => (
          <li key={`${ref.driveNodeId}-${ref.sortOrder}-${index}`} className={`ea-session-drive-ref is-${ref.status}`}>
            <span className="ea-session-drive-ref-glyph" aria-hidden="true">{MessagesGlyph(ref)}</span>
            <span className="ea-session-drive-ref-main">
              <strong>{ref.altText ?? ref.driveNodeId}</strong>
              <small title={`${ref.driveSpaceId} / ${ref.driveNodeId}`}>{ref.driveNodeId}</small>
            </span>
            <span className="ea-session-drive-ref-role">{roleLabels[ref.resourceRole]}</span>
            <span className="ea-session-drive-ref-status">{statusLabels[ref.status]}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function MessagesGlyph(ref: EnterpriseAdminSessionDriveRef): string {
  if (ref.resourceRole === 'image') return 'IMG';
  if (ref.resourceRole === 'audio') return 'AUD';
  return 'FILE';
}

function Chevron({ open }: { readonly open: boolean }) {
  return (
    <svg className={`ea-session-chevron${open ? ' is-open' : ''}`} width="12" height="12" viewBox="0 0 12 12" aria-hidden="true">
      <path d="M4.2 2.4 7.8 6l-3.6 3.6" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
