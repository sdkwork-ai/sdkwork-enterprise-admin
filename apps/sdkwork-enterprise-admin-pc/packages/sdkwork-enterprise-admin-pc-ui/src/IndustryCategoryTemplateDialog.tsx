import { useEffect, useId, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  formatIndustryCategoryTemplateMessage,
  type IndustryCategoryTemplateLabels,
} from './labels/industryCategoryTemplateLabels.ts';
import {
  categoryTemplateDisplayDescription,
  categoryTemplateDisplayName,
  categoryTemplateNodeDisplayName,
  categoryTemplateTree,
  type IndustryCategoryTemplate,
  type IndustryCategoryTemplateApplyResult,
  type IndustryCategoryTemplateCatalog,
} from './industryCategoryTemplateView.ts';
import './industryCategoryTemplateDialog.css';

export interface IndustryCategoryTemplateDialogProps {
  readonly labels: IndustryCategoryTemplateLabels;
  readonly loadCatalog: (signal: AbortSignal) => Promise<IndustryCategoryTemplateCatalog>;
  readonly applyTemplate: (
    templateCode: string,
    locale: string,
  ) => Promise<IndustryCategoryTemplateApplyResult>;
  readonly describeError?: (reason: unknown) => string;
  readonly onClose: () => void;
  readonly onApplied: (result: IndustryCategoryTemplateApplyResult) => void;
}

function errorDetail(reason: unknown): string {
  if (reason instanceof Error) return reason.message;
  return typeof reason === 'string' ? reason : '';
}

/**
 * Industry category template library: industry chips, searchable template
 * cards, and a sticky structure preview, mirroring the department template
 * gallery interaction. The host supplies the generated-SDK catalog loader and
 * apply command through injected callbacks; this component never fetches,
 * persists, or interprets category codes itself.
 */
export function IndustryCategoryTemplateDialog({
  labels,
  loadCatalog,
  applyTemplate,
  describeError,
  onClose,
  onApplied,
}: IndustryCategoryTemplateDialogProps) {
  const titleId = useId();
  const dialogRef = useRef<HTMLElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  const loadCatalogRef = useRef(loadCatalog);
  loadCatalogRef.current = loadCatalog;
  const describeErrorRef = useRef(describeError);
  describeErrorRef.current = describeError;

  const [catalog, setCatalog] = useState<IndustryCategoryTemplateCatalog | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string>('');
  const [revision, setRevision] = useState(0);
  const [industryCode, setIndustryCode] = useState('');
  const [keyword, setKeyword] = useState('');
  const [selectedTemplateCode, setSelectedTemplateCode] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [applyError, setApplyError] = useState<string>('');

  useEffect(() => {
    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    searchRef.current?.focus();
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        closeRef.current();
        return;
      }
      if (event.key !== 'Tab' || dialogRef.current === null) return;
      event.stopPropagation();
      const focusable = [
        ...dialogRef.current.querySelectorAll<HTMLElement>(
          'button:not(:disabled), input:not(:disabled):not([tabindex="-1"]), [tabindex]:not([tabindex="-1"])',
        ),
      ];
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (first === undefined || last === undefined) return;
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener('keydown', onKeyDown, true);
    return () => {
      document.removeEventListener('keydown', onKeyDown, true);
      if (previousFocus?.isConnected) previousFocus.focus();
    };
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setLoadError('');
    setCatalog(null);
    setApplyError('');
    void loadCatalogRef.current(controller.signal)
      .then((next) => {
        if (controller.signal.aborted) return;
        setCatalog(next);
      })
      .catch((reason: unknown) => {
        if (controller.signal.aborted) return;
        const detail = describeErrorRef.current?.(reason) ?? errorDetail(reason);
        setLoadError(detail.length > 0 ? detail : labels.loadFailed);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [revision]);

  const needle = keyword.trim().toLowerCase();
  const visibleTemplates = useMemo(() => {
    const templates = catalog?.templates ?? [];
    return templates
      .filter((template) => industryCode.length === 0 || template.industryCode === industryCode)
      .filter((template) => {
        if (needle.length === 0) return true;
        const haystack = [
          template.name,
          template.nameEn,
          template.industryName,
          template.industryNameEn,
          template.description,
          template.descriptionEn,
          ...template.nodes.flatMap((node) => [node.name, node.nameEn, node.code]),
        ]
          .join(' ')
          .toLowerCase();
        return haystack.includes(needle);
      })
      .sort((left, right) => {
        const byOrder = left.sortOrder - right.sortOrder;
        return byOrder !== 0 ? byOrder : left.templateCode.localeCompare(right.templateCode);
      });
  }, [catalog, industryCode, needle]);

  const selected: IndustryCategoryTemplate | null = useMemo(() => {
    const templates = catalog?.templates ?? [];
    return (
      templates.find((template) => template.templateCode === selectedTemplateCode) ??
      visibleTemplates[0] ??
      templates[0] ??
      null
    );
  }, [catalog, selectedTemplateCode, visibleTemplates]);

  const tree = useMemo(() => (selected === null ? [] : categoryTemplateTree(selected.nodes)), [selected]);
  const countsText = selected === null
    ? ''
    : formatIndustryCategoryTemplateMessage(labels.countsSummary, {
        count: selected.nodeCount,
        depth: selected.maxDepth,
      });
  const appliedErrorText = applyError.length > 0
    ? applyError
    : '';
  const combinedError = appliedErrorText.length > 0 ? appliedErrorText : '';

  const selectIndustry = (next: string): void => {
    setIndustryCode(next);
    setSelectedTemplateCode(null);
    setApplyError('');
  };

  const submit = (event: FormEvent): void => {
    event.preventDefault();
    if (selected === null || busy) return;
    setBusy(true);
    setApplyError('');
    void applyTemplate(selected.templateCode, labels.locale)
      .then((result) => {
        onApplied(result);
        onClose();
      })
      .catch((reason: unknown) => {
        const detail = describeErrorRef.current?.(reason) ?? errorDetail(reason);
        setApplyError(detail.length > 0 ? `${labels.applyFailed} ${detail}` : labels.applyFailed);
      })
      .finally(() => setBusy(false));
  };

  const catalogMeta = catalog === null
    ? ''
    : [
        formatIndustryCategoryTemplateMessage(labels.catalogVersion, { version: catalog.catalogVersion }),
        formatIndustryCategoryTemplateMessage(labels.updatedAt, { date: catalog.updatedAt.slice(0, 10) }),
      ].join(' · ');

  return (
    <div
      className="ea-overlay ea-category-template-overlay"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !busy) onClose();
      }}
    >
      <section
        ref={dialogRef}
        className="ea-modal ea-category-template-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
      >
        <header className="ea-modal-header ea-category-template-header">
          <div>
            <h2 id={titleId}>{labels.title}</h2>
            <p>{labels.subtitle}</p>
          </div>
          <button
            className="ea-icon-button"
            type="button"
            aria-label={labels.close}
            disabled={busy}
            onClick={onClose}
          >
            ×
          </button>
        </header>
        <form className="ea-modal-form" onSubmit={submit} aria-busy={busy || loading}>
          <div className="ea-modal-body ea-category-template-body">
            <label className="ea-search-field ea-category-template-search">
              <input
                ref={searchRef}
                value={keyword}
                disabled={busy || loading}
                placeholder={labels.searchPlaceholder}
                aria-label={labels.searchPlaceholder}
                onChange={(event) => setKeyword(event.target.value)}
              />
              {keyword.length > 0 ? (
                <button
                  type="button"
                  aria-label={labels.clearSearch}
                  onClick={() => setKeyword('')}
                >
                  ×
                </button>
              ) : null}
            </label>
            <div className="ea-category-template-chips" role="group" aria-label={labels.allIndustries}>
              <button
                type="button"
                className={`ea-category-template-chip${industryCode.length === 0 ? ' is-active' : ''}`}
                aria-pressed={industryCode.length === 0}
                disabled={busy || catalog === null}
                onClick={() => selectIndustry('')}
              >
                {labels.allIndustries}
              </button>
              {(catalog?.industries ?? [])
                .slice()
                .sort((left, right) => left.sortOrder - right.sortOrder)
                .map((industry) => (
                  <button
                    key={industry.industryCode}
                    type="button"
                    className={`ea-category-template-chip${industryCode === industry.industryCode ? ' is-active' : ''}`}
                    aria-pressed={industryCode === industry.industryCode}
                    disabled={busy || loading}
                    onClick={() => selectIndustry(industry.industryCode)}
                  >
                    {categoryTemplateDisplayName(industry, labels.locale)}
                  </button>
                ))}
            </div>

            {combinedError.length > 0 ? (
              <div className="ea-message is-error" role="alert">
                <p>{combinedError}</p>
              </div>
            ) : null}

            {loading ? (
              <div className="ea-category-template-state" role="status">
                <p>{labels.loading}</p>
              </div>
            ) : loadError.length > 0 ? (
              <div className="ea-category-template-state is-error" role="alert">
                <p>{labels.loadFailed} {loadError}</p>
                <button
                  className="ea-text-button"
                  type="button"
                  onClick={() => setRevision((value) => value + 1)}
                >
                  {labels.retry}
                </button>
              </div>
            ) : catalog === null || catalog.templates.length === 0 ? (
              <div className="ea-category-template-state">
                <p>{labels.noTemplates}</p>
              </div>
            ) : (
              <div className="ea-category-template-layout">
                <div className="ea-category-template-main">
                  {visibleTemplates.length === 0 ? (
                    <div className="ea-category-template-state">
                      <p><strong>{labels.noMatches}</strong></p>
                      <p>{labels.noMatchesHint}</p>
                    </div>
                  ) : (
                    <div className="ea-category-template-cards" role="listbox" aria-label={labels.title}>
                      {visibleTemplates.map((template) => {
                        const isSelected = selected?.templateCode === template.templateCode;
                        return (
                          <button
                            key={template.templateCode}
                            type="button"
                            role="option"
                            aria-selected={isSelected}
                            className={`ea-category-template-card${isSelected ? ' is-selected' : ''}`}
                            disabled={busy}
                            onClick={() => {
                              setSelectedTemplateCode(template.templateCode);
                              setApplyError('');
                            }}
                          >
                            <span className="ea-category-template-card-head">
                              <strong>{categoryTemplateDisplayName(template, labels.locale)}</strong>
                              <span className="ea-category-template-card-badges">
                                {template.quickStart ? (
                                  <span className="ea-category-template-badge is-quick">{labels.quickStart}</span>
                                ) : null}
                                <span className="ea-category-template-badge">
                                  {categoryTemplateDisplayName(
                                    { name: template.industryName, nameEn: template.industryNameEn },
                                    labels.locale,
                                  )}
                                </span>
                              </span>
                            </span>
                            <span className="ea-category-template-card-copy">
                              {categoryTemplateDisplayDescription(template, labels.locale)}
                            </span>
                            <span className="ea-category-template-card-meta">
                              {formatIndustryCategoryTemplateMessage(labels.countsSummary, {
                                count: template.nodeCount,
                                depth: template.maxDepth,
                              })}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
                <aside className="ea-category-template-preview" aria-label={labels.structurePreview}>
                  <div className="ea-category-template-preview-head">
                    <h3>{labels.structurePreview}</h3>
                    {selected !== null ? (
                      <span>{formatIndustryCategoryTemplateMessage(labels.templateVersion, { version: selected.version })}</span>
                    ) : null}
                  </div>
                  {selected === null ? (
                    <p className="ea-category-template-preview-hint">{labels.selectTemplate}</p>
                  ) : (
                    <>
                      <div className="ea-category-template-preview-summary">
                        <strong>{categoryTemplateDisplayName(selected, labels.locale)}</strong>
                        <p>{categoryTemplateDisplayDescription(selected, labels.locale)}</p>
                        <span>{countsText}</span>
                      </div>
                      <p className="ea-category-template-preview-hint">{labels.existingHint}</p>
                      <ul className="ea-category-template-tree">
                        {tree.map(({ node, children }) => (
                          <li key={node.code} className="ea-category-template-tree-root">
                            <span className="ea-category-template-tree-check" aria-hidden="true">✓</span>
                            <span>
                              <strong>{categoryTemplateNodeDisplayName(node, labels.locale)}</strong>
                              {children.length > 0 ? (
                                <ul>
                                  {children.map((child) => (
                                    <li key={child.code}>
                                      <span className="ea-category-template-tree-check" aria-hidden="true">✓</span>
                                      <span>{categoryTemplateNodeDisplayName(child, labels.locale)}</span>
                                    </li>
                                  ))}
                                </ul>
                              ) : null}
                            </span>
                          </li>
                        ))}
                      </ul>
                    </>
                  )}
                </aside>
              </div>
            )}
          </div>
          <footer className="ea-modal-footer ea-modal-footer-split">
            <span className="ea-category-template-meta" aria-live="polite">{catalogMeta}</span>
            <div>
              <button className="ea-button" type="button" disabled={busy} onClick={onClose}>
                {labels.cancel}
              </button>
              <button
                className="ea-button is-primary"
                type="submit"
                disabled={busy || loading || selected === null}
              >
                {busy ? labels.applying : labels.apply}
              </button>
            </div>
          </footer>
        </form>
      </section>
    </div>
  );
}
