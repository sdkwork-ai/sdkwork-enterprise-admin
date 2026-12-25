import { useEffect, useId, useRef, useState } from 'react';
import type { SkillsLocale, SkillsMessages } from '../i18n/manifest.ts';
import { formatMessage } from '../i18n/format.ts';
import {
  EnterpriseAdminSkillsServiceError,
  type EnterpriseAdminSkillsService,
  type EnterprisePublicMarketSkill,
  type EnterprisePublicMarketSkillsPage,
  type EnterpriseSkillPackage,
} from '../services/enterpriseAdminSkillsService.ts';
import { useDialogFocus } from './useDialogFocus.ts';
import './skillPickerDialog.css';

export interface PublicSkillMarketDialogProps {
  readonly service: Pick<
    EnterpriseAdminSkillsService,
    'listPublicMarketSkills' | 'importPublicMarketSkill'
  >;
  readonly locale: SkillsLocale;
  readonly messages: SkillsMessages;
  /** Resolves one served category code to the caller's localized name. */
  readonly categoryName: (categoryCode: string) => string;
  /** Maps a service failure to the page's localized copy. */
  readonly describeError: (reason: unknown) => string;
  readonly onClose: () => void;
  /** Called with the created organization package once the import commits. */
  readonly onImported: (created: EnterpriseSkillPackage) => void;
}

const PUBLIC_MARKET_PAGE_SIZE = 10;

/** Two-character tile glyph, mirroring the member client's storefront card. */
function tileInitials(name: string): string {
  return Array.from(name.trim()).slice(0, 2).join('').toUpperCase();
}

/** Stable tile tone (one of six theme washes) hashed from the skill name. */
function tileTone(name: string): number {
  let hash = 0;
  for (const character of name) hash = (hash * 31 + (character.codePointAt(0) ?? 0)) % 997;
  return hash % 6;
}

/** Compact install count formatted from the exact decimal string, never `Number`. */
function formatInstallCount(value: string, locale: string): string {
  try {
    return new Intl.NumberFormat(locale, { notation: 'compact', maximumFractionDigits: 1 })
      .format(/^\d+$/u.test(value) ? BigInt(value) : 0n);
  } catch {
    return value;
  }
}

/**
 * Public-market import picker (`marketplace.public.list` /
 * `marketplace.public.import`): the shared tenant-global and platform-global
 * tiers a `TENANT` login manages, readable under either login scope.
 * Selecting a skill clones it into the caller's organization; the public
 * original is never mutated. A `TENANT` login can browse but the import is
 * rejected server-side with the organization-scope message.
 */
export function PublicSkillMarketDialog({
  service,
  locale,
  messages,
  categoryName,
  describeError,
  onClose,
  onImported,
}: PublicSkillMarketDialogProps) {
  const titleId = useId();
  const dialogRef = useRef<HTMLElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const [keyword, setKeyword] = useState('');
  const [page, setPage] = useState(1);
  const [revision, setRevision] = useState(0);
  const [result, setResult] = useState<EnterprisePublicMarketSkillsPage | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [importingPackageId, setImportingPackageId] = useState<string | null>(null);
  const [importError, setImportError] = useState<string | null>(null);
  const busy = importingPackageId !== null;
  useDialogFocus(true, () => { if (!busy) onClose(); }, dialogRef, closeRef);
  // The parent passes a fresh `describeError` closure per render; the load
  // effect reads it through a ref so a parent rerender never refetches.
  const describeErrorRef = useRef(describeError);
  describeErrorRef.current = describeError;

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setLoadError(null);
    service.listPublicMarketSkills({
      page,
      pageSize: PUBLIC_MARKET_PAGE_SIZE,
      ...(keyword.trim().length > 0 ? { keyword: keyword.trim() } : {}),
      signal: controller.signal,
    })
      .then((loaded) => {
        if (controller.signal.aborted) return;
        setResult(loaded);
        setPage(loaded.page);
      })
      .catch((reason: unknown) => {
        if (controller.signal.aborted) return;
        setLoadError(describeErrorRef.current(reason));
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [service, page, keyword, revision]);

  const totalPages = result === null
    ? 1
    : Math.max(1, Math.ceil(result.total / result.pageSize));

  const importErrorMessage = (reason: unknown): string => {
    if (reason instanceof EnterpriseAdminSkillsServiceError) {
      if (reason.code === 'ORGANIZATION_SCOPE_REQUIRED') {
        return messages.publicImportRequiresOrganization;
      }
      if (reason.code === 'CONFLICT') {
        return messages.publicSkillAlreadyInOrganization;
      }
    }
    return describeError(reason);
  };

  const importSkill = async (skill: EnterprisePublicMarketSkill): Promise<void> => {
    if (busy) return;
    setImportingPackageId(skill.packageId);
    setImportError(null);
    try {
      const created = await service.importPublicMarketSkill(skill.packageId);
      onImported(created);
    } catch (reason) {
      setImportError(importErrorMessage(reason));
      setImportingPackageId(null);
    }
  };

  const formatNumber = (value: number): string => new Intl.NumberFormat(locale).format(value);

  return (
    <div
      className="ea-overlay ea-skill-picker-overlay"
      role="presentation"
      onMouseDown={(event) => { if (event.target === event.currentTarget && !busy) onClose(); }}
    >
      <section
        ref={dialogRef}
        className="ea-modal ea-skill-picker-dialog ea-public-market-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
      >
        <header className="ea-modal-header">
          <h2 id={titleId}>{messages.publicMarketTitle}</h2>
          <button
            ref={closeRef}
            className="ea-icon-button"
            type="button"
            aria-label={messages.close}
            disabled={busy}
            onClick={onClose}
          >×</button>
        </header>
        <div className="ea-modal-body ea-skill-picker-body">
          <p className="ea-muted ea-public-market-hint">{messages.publicMarketHint}</p>
          <label className="ea-search-field ea-skill-picker-search">
            <input
              value={keyword}
              disabled={busy}
              placeholder={messages.search}
              aria-label={messages.search}
              onChange={(event) => {
                setKeyword(event.target.value);
                setPage(1);
              }}
            />
            {keyword ? (
              <button
                type="button"
                aria-label={messages.resetFilters}
                disabled={busy}
                onClick={() => { setKeyword(''); setPage(1); }}
              >×</button>
            ) : null}
          </label>
          {importError !== null ? (
            <div className="ea-message is-error" role="alert"><p>{importError}</p></div>
          ) : null}
          {loading && result === null ? (
            <div className="ea-skill-picker-status" role="status"><p>{messages.loading}</p></div>
          ) : loadError !== null ? (
            <div className="ea-skill-picker-status is-error" role="alert">
              <p>{messages.publicMarketLoadFailed} {loadError}</p>
              <button
                className="ea-text-button"
                type="button"
                disabled={busy}
                onClick={() => setRevision((value) => value + 1)}
              >{messages.retry}</button>
            </div>
          ) : result !== null && result.items.length === 0 ? (
            <div className="ea-skill-picker-status">
              <p>{keyword.trim().length > 0 ? messages.noResults : messages.publicMarketEmpty}</p>
              {keyword.trim().length === 0 ? <p className="ea-muted">{messages.publicMarketEmptyHint}</p> : null}
            </div>
          ) : result !== null ? (
            <div className="ea-skill-picker-list" aria-label={messages.publicMarketTitle}>
              {result.items.map((skill) => {
                const importing = importingPackageId === skill.packageId;
                const meta = [
                  skill.sourceScope === 'platform'
                    ? messages.publicSkillSourcePlatform
                    : messages.publicSkillSourceTenant,
                  ...skill.categories.map(categoryName),
                  formatMessage(messages.previewUsageCount, {
                    count: formatInstallCount(skill.installCount, locale),
                  }),
                  ...(skill.version.trim().length > 0 ? [`v${skill.version}`] : []),
                ].join(' · ');
                return (
                  <div key={skill.packageId} className="ea-skill-picker-row ea-public-market-row">
                    <span className="ea-skills-storefront-tile" data-tone={tileTone(skill.name)} aria-hidden="true">
                      {tileInitials(skill.name)}
                    </span>
                    <span className="ea-skill-picker-copy">
                      <strong>{skill.name}</strong>
                      {skill.summary.trim().length > 0 ? <small>{skill.summary}</small> : null}
                      <small>{meta}</small>
                    </span>
                    <button
                      className="ea-button is-primary"
                      type="button"
                      disabled={busy}
                      onClick={() => { void importSkill(skill); }}
                    >{importing ? messages.publicSkillImporting : messages.publicSkillImport}</button>
                  </div>
                );
              })}
            </div>
          ) : null}
        </div>
        <footer className="ea-modal-footer ea-modal-footer-split">
          <span className="ea-skill-picker-summary" aria-live="polite">
            {result === null
              ? ''
              : `${formatMessage(messages.records, { total: formatNumber(result.total) })} · ${formatMessage(messages.pageOf, { page: formatNumber(page), totalPages: formatNumber(totalPages) })}`}
          </span>
          <div>
            <button
              className="ea-button"
              type="button"
              aria-label={messages.previousPage}
              disabled={busy || loading || page <= 1}
              onClick={() => setPage((value) => Math.max(1, value - 1))}
            >‹</button>
            <button
              className="ea-button"
              type="button"
              aria-label={messages.nextPage}
              disabled={busy || loading || page >= totalPages}
              onClick={() => setPage((value) => Math.min(totalPages, value + 1))}
            >›</button>
          </div>
        </footer>
      </section>
    </div>
  );
}
