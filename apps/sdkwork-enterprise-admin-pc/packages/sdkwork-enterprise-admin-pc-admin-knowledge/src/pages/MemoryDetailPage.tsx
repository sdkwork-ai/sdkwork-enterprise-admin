import { useCallback, useEffect, useRef, useState } from 'react';
import type { ConsoleLocale } from '@sdkwork/enterprise-admin-pc-core';
import { knowledgeMessages, type KnowledgeMessages } from '../i18n.ts';
import {
  EnterpriseAdminMemoryServiceError,
  type EnterpriseAdminMemoryService,
  type MemoryRecordSummary,
  type MemorySpaceSummary,
} from '../services/memoryService.ts';
import './memories.css';

export interface MemoryDetailPageProps {
  readonly service: EnterpriseAdminMemoryService;
  readonly locale: ConsoleLocale;
  readonly spaceId: string;
  readonly memoryId: string;
  readonly onBack: () => void;
}

type LoadState =
  | { readonly status: 'loading' }
  | { readonly status: 'ready' }
  | { readonly status: 'error'; readonly reason: unknown };

function failureText(reason: unknown, messages: KnowledgeMessages): string {
  if (reason instanceof EnterpriseAdminMemoryServiceError) {
    const errors: Readonly<Record<EnterpriseAdminMemoryServiceError['code'], string>> = {
      AUTH_REQUIRED: messages.authRequired,
      PERMISSION_DENIED: messages.permissionDeniedMemory,
      NOT_FOUND: messages.notFoundMemory,
      VALIDATION_FAILED: messages.validationFailed,
      REQUEST_FAILED: messages.requestFailed,
      INVALID_RESPONSE: messages.invalid,
    };
    return errors[reason.code];
  }
  return messages.operationFailed;
}

function memoryTypeLabel(type: MemoryRecordSummary['memoryType'], messages: KnowledgeMessages): string {
  const labels: Readonly<Record<MemoryRecordSummary['memoryType'], string>> = {
    working: messages.typeWorking,
    session: messages.typeSession,
    semantic: messages.typeSemantic,
    episodic: messages.typeEpisodic,
    procedural: messages.typeProcedural,
    habit: messages.typeHabit,
    relationship: messages.typeRelationship,
    domain_knowledge: messages.typeDomainKnowledge,
  };
  return labels[type];
}

function retentionLabel(type: MemoryRecordSummary['memoryType'], messages: KnowledgeMessages): string {
  return type === 'working' || type === 'session' ? messages.retentionWorking : messages.retentionLongterm;
}

function ownershipLabel(space: MemorySpaceSummary | null, messages: KnowledgeMessages): string {
  if (space?.ownerSubjectType === 'user') return messages.ownerUser;
  if (space?.ownerSubjectType === 'agent') return messages.ownerAgent;
  return messages.ownerOrganization;
}

function memoryStatusLabel(status: MemoryRecordSummary['status'], messages: KnowledgeMessages): string {
  const labels: Readonly<Record<MemoryRecordSummary['status'], string>> = {
    candidate: messages.memCandidate,
    active: messages.memActive,
    inactive: messages.memInactive,
    superseded: messages.memSuperseded,
    deleted: messages.memDeleted,
    rejected: messages.memRejected,
  };
  return labels[status];
}

function memoryStatusBadgeClass(status: MemoryRecordSummary['status']): string {
  const classes: Readonly<Record<MemoryRecordSummary['status'], string>> = {
    candidate: 'is-pending',
    active: 'is-active',
    inactive: 'is-inactive',
    superseded: 'is-inactive',
    deleted: 'is-error',
    rejected: 'is-inactive',
  };
  return classes[status];
}

function formatDateTime(value: string, locale: ConsoleLocale): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat(locale === 'zh-CN' ? 'zh-CN' : 'en-US', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(date);
}

function formatConfidence(value: number): string {
  return value >= 0 && value <= 1 ? `${Math.round(value * 100)}%` : String(value);
}

export function MemoryDetailPage({ service, locale, spaceId, memoryId, onBack }: MemoryDetailPageProps) {
  const messages = knowledgeMessages(locale);
  const [detail, setDetail] = useState<MemoryRecordSummary | null>(null);
  const [space, setSpace] = useState<MemorySpaceSummary | null>(null);
  const [state, setState] = useState<LoadState>({ status: 'loading' });
  const [revision, setRevision] = useState(0);
  const request = useRef(0);

  const retry = useCallback(() => setRevision((value) => value + 1), []);

  useEffect(() => {
    const current = ++request.current;
    setState({ status: 'loading' });
    setDetail(null);
    setSpace(null);
    void service.retrieveMemory(memoryId, spaceId).then((result) => {
      if (current !== request.current) return;
      setDetail(result);
      setState({ status: 'ready' });
    }).catch((reason: unknown) => {
      if (current === request.current) setState({ status: 'error', reason });
    });
    // The space name only labels the breadcrumb and facts; a failure here must
    // not fail the record itself, so it degrades to the space id.
    void service.retrieveSpace(spaceId).then((result) => {
      if (current === request.current) setSpace(result);
    }).catch(() => {
      if (current === request.current) setSpace(null);
    });
  }, [memoryId, revision, service, spaceId]);

  if (state.status === 'loading') {
    return (
      <div className="ea-page-stack ea-memory-detail-page">
        <button className="ea-button ea-memory-detail-back" type="button" onClick={onBack}>
          ← {messages.backToMemories}
        </button>
        <section className="ea-panel" aria-label={messages.memoryDetail} aria-busy="true">
          <div className="ea-table-state">
            <span className="ea-spinner" />
            <strong>{messages.loading}</strong>
          </div>
        </section>
      </div>
    );
  }

  if (state.status === 'error' || detail === null) {
    return (
      <div className="ea-page-stack ea-memory-detail-page">
        <button className="ea-button ea-memory-detail-back" type="button" onClick={onBack}>
          ← {messages.backToMemories}
        </button>
        <div className="ea-message is-error" role="alert">
          <strong>{messages.error}</strong>
          <p>{state.status === 'error' ? failureText(state.reason, messages) : messages.operationFailed}</p>
          <button className="ea-button" type="button" onClick={retry}>{messages.retry}</button>{' '}
          <button className="ea-button" type="button" onClick={onBack}>{messages.backToMemories}</button>
        </div>
      </div>
    );
  }

  const title = detail.summaryText ?? detail.canonicalText;
  const spaceLabel = space?.displayName ?? spaceId;

  return (
    <div className="ea-page-stack ea-memory-detail-page">
      <nav aria-label={messages.memoryDetail}>
        <button type="button" className="ea-text-button" onClick={onBack}>
          ← {messages.backToMemories}
        </button>
      </nav>
      <div>
        <p className="ea-eyebrow">{`${messages.memorySpace}: ${spaceLabel}`}</p>
        <h1 className="ea-memory-detail-title">{title}</h1>
      </div>
      <div className="ea-memory-detail-meta">
        <span className={`ea-status-badge ${memoryStatusBadgeClass(detail.status)}`}>
          <i aria-hidden="true" />{memoryStatusLabel(detail.status, messages)}
        </span>
        <span className="ea-status-badge">{ownershipLabel(space, messages)}</span>
        <span className="ea-status-badge">{retentionLabel(detail.memoryType, messages)}</span>
        <span className="ea-status-badge">{memoryTypeLabel(detail.memoryType, messages)}</span>
        <span className="ea-status-badge">{detail.scope}</span>
        {detail.sensitivityLevel !== null ? (
          <span className="ea-status-badge">{`${messages.sensitivity}: ${detail.sensitivityLevel}`}</span>
        ) : null}
      </div>
      <section className="ea-panel" aria-label={messages.memoryDetail}>
        <dl className="ea-memory-facts">
          <div><dt>{messages.memoryId}</dt><dd>{detail.memoryId}</dd></div>
          <div><dt>{messages.memorySpace}</dt><dd>{spaceLabel}</dd></div>
          <div><dt>{messages.ownership}</dt><dd>{ownershipLabel(space, messages)}</dd></div>
          <div><dt>{messages.lifecycle}</dt><dd>{retentionLabel(detail.memoryType, messages)}</dd></div>
          <div><dt>{messages.memoryType}</dt><dd>{memoryTypeLabel(detail.memoryType, messages)}</dd></div>
          <div><dt>{messages.scope}</dt><dd>{detail.scope}</dd></div>
          <div><dt>{messages.subjectLabel}</dt><dd>{detail.subject ?? '—'}</dd></div>
          <div><dt>{messages.confidence}</dt><dd>{formatConfidence(detail.confidence)}</dd></div>
          <div><dt>{messages.createdAt}</dt><dd>{formatDateTime(detail.createdAt, locale)}</dd></div>
          <div><dt>{messages.updatedAt}</dt><dd>{formatDateTime(detail.updatedAt, locale)}</dd></div>
        </dl>
      </section>
      {detail.summaryText !== null && detail.summaryText !== detail.canonicalText ? (
        <section className="ea-panel ea-memory-body" aria-label={messages.summary}>
          <h3>{messages.summary}</h3>
          <p>{detail.summaryText}</p>
        </section>
      ) : null}
      <section className="ea-panel ea-memory-body" aria-label={messages.canonicalText}>
        <h3>{messages.canonicalText}</h3>
        <p>{detail.canonicalText}</p>
      </section>
    </div>
  );
}
