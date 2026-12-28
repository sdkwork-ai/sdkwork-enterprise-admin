import { useEffect, useId, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  formatIndustryDataTemplateMessage,
  type IndustryDataTemplateLabels,
} from './labels/industryDataTemplateLabels.ts';
import type { IndustryCategoryTemplateApplyResult } from './industryCategoryTemplateView.ts';
import {
  categoryTemplateDisplayDescription,
  categoryTemplateDisplayName,
} from './industryCategoryTemplateView.ts';
import {
  dataTemplateItems,
  missingDataTemplateCategories,
  type IndustryDataTemplate,
  type IndustryDataTemplateApplyResult,
  type IndustryDataTemplateCatalog,
} from './industryDataTemplateView.ts';
import './industryDataTemplateDialog.css';

export interface IndustryDataTemplateDialogProps {
  readonly labels: IndustryDataTemplateLabels;
  readonly loadCatalog: (signal: AbortSignal) => Promise<IndustryDataTemplateCatalog>;
  /** Category codes already configured in the resolved login scope. */
  readonly loadConfiguredCategories: (signal: AbortSignal) => Promise<readonly string[]>;
  readonly applyTemplate: (
    templateCode: string,
    locale: string,
  ) => Promise<IndustryDataTemplateApplyResult>;
  /**
   * Optional prerequisite step: initializes the matching industry category
   * template before the data template. When absent, missing prerequisites
   * block the data import with an explicit hint instead.
   */
  readonly initializeCategories?: (
    templateCode: string,
    locale: string,
  ) => Promise<IndustryCategoryTemplateApplyResult>;
  readonly describeError?: (reason: unknown) => string;
  readonly onCategoriesInitialized?: (result: IndustryCategoryTemplateApplyResult) => void;
  readonly onClose: () => void;
  readonly onApplied: (result: IndustryDataTemplateApplyResult) => void;
}

type BusyStage = 'categories' | 'data' | null;

function errorDetail(reason: unknown): string {
  if (reason instanceof Error) return reason.message;
  return typeof reason === 'string' ? reason : '';
}

/**
 * Industry data template library: industry chips, searchable template cards,
 * prerequisite category status, item preview, and a prerequisite-aware import
 * action. The host supplies the generated-SDK catalog/category loaders and
 * apply commands; this component never fetches, persists, or interprets
 * template codes itself.
 */
export function IndustryDataTemplateDialog({
  labels,
  loadCatalog,
  loadConfiguredCategories,
  applyTemplate,
  initializeCategories,
  describeError,
  onCategoriesInitialized,
  onClose,
  onApplied,
}: IndustryDataTemplateDialogProps) {
  const titleId = useId();
  const dialogRef = useRef<HTMLElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  const loadCatalogRef = useRef(loadCatalog);
  loadCatalogRef.current = loadCatalog;
  const loadConfiguredCategoriesRef = useRef(loadConfiguredCategories);
  loadConfiguredCategoriesRef.current = loadConfiguredCategories;
  const describeErrorRef = useRef(describeError);
  describeErrorRef.current = describeError;

  const [catalog, setCatalog] = useState<IndustryDataTemplateCatalog | null>(null);
  const [configuredCodes, setConfiguredCodes] = useState<readonly string[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string>('');
  const [revision, setRevision] = useState(0);
  const [industryCode, setIndustryCode] = useState('');
  const [keyword, setKeyword] = useState('');
  const [selectedTemplateCode, setSelectedTemplateCode] = useState<string | null>(null);
  const [busyStage, setBusyStage] = useState<BusyStage>(null);
  const [applyError, setApplyError] = useState<string>('');

  const busy = busyStage !== null;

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
    void Promise.all([
      loadCatalogRef.current(controller.signal),
      loadConfiguredCategoriesRef.current(controller.signal),
    ])
      .then(([nextCatalog, configured]) => {
        if (controller.signal.aborted) return;
        setCatalog(nextCatalog);
        setConfiguredCodes(configured);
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
  }, [labels.loadFailed, revision]);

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
          template.templateCode,
          ...template.requiredCategoryCodes,
          ...template.items.flatMap((item) => [
            item.itemCode,
            item.categoryCode,
            item.name,
            item.nameEn,
            item.description,
            item.descriptionEn,
            ...item.tags,
          ]),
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

  const selected: IndustryDataTemplate | null = useMemo(() => {
    const templates = catalog?.templates ?? [];
    return (
      templates.find((template) => template.templateCode === selectedTemplateCode) ??
      visibleTemplates[0] ??
      templates[0] ??
      null
    );
  }, [catalog, selectedTemplateCode, visibleTemplates]);

  const missingCategories = useMemo(
    () => (selected === null ? [] : missingDataTemplateCategories(selected, configuredCodes)),
    [configuredCodes, selected],
  );
  const configuredSet = useMemo(() => new Set(configuredCodes), [configuredCodes]);
  const previewItems = useMemo(() => (selected === null ? [] : dataTemplateItems(selected.items)), [selected]);

  const selectIndustry = (next: string): void => {
    setIndustryCode(next);
    setSelectedTemplateCode(null);
    setApplyError('');
  };

  const runImport = async (
    template: IndustryDataTemplate,
    missingNow: readonly string[],
  ): Promise<void> => {
    setApplyError('');
    let stage: BusyStage = missingNow.length > 0 ? 'categories' : 'data';
    setBusyStage(stage);
    try {
      if (missingNow.length > 0) {
        const categoryResult = await initializeCategories!(template.templateCode, labels.locale);
        onCategoriesInitialized?.(categoryResult);
        const initialized = new Set([...configuredCodes, ...template.requiredCategoryCodes]);
        setConfiguredCodes([...initialized]);
        stage = 'data';
        setBusyStage(stage);
      }
      const result = await applyTemplate(template.templateCode, labels.locale);
      onApplied(result);
      onClose();
    } catch (reason: unknown) {
      const detail = describeErrorRef.current?.(reason) ?? errorDetail(reason);
      setApplyError(detail.length > 0 ? `${labels.applyFailed} ${detail}` : labels.applyFailed);
    } finally {
      setBusyStage(null);
    }
  };

  const submit = (event: FormEvent): void => {
    event.preventDefault();
    if (selected === null || busy || loading) return;
    if (missingCategories.length > 0 && initializeCategories === undefined) {
      setApplyError(
        formatIndustryDataTemplateMessage(labels.prerequisitesMissing, {
          missing: missingCategories.length,
          total: selected.requiredCategoryCodes.length,
          codes: missingCategories.join(', '),
        }),
      );
      return;
    }
    void runImport(selected, missingCategories);
  };

  const primaryLabel = busyStage === 'categories'
    ? labels.initializingCategories
    : busyStage === 'data'
      ? labels.applyingData
      : missingCategories.length > 0 && initializeCategories !== undefined
        ? labels.initializeCategoriesAndData
        : busy
          ? labels.applying
          : labels.apply;

  const catalogMeta = catalog === null
    ? ''
    : [
        formatIndustryDataTemplateMessage(labels.catalogVersion, { version: catalog.catalogVersion }),
        formatIndustryDataTemplateMessage(labels.updatedAt, { date: catalog.updatedAt.slice(0, 10) }),
      ].join(' · ');

  const prerequisiteText = selected === null
    ? ''
    : missingCategories.length === 0
      ? formatIndustryDataTemplateMessage(labels.prerequisitesReady, {
          total: selected.requiredCategoryCodes.length,
        })
      : formatIndustryDataTemplateMessage(labels.prerequisitesMissing, {
          missing: missingCategories.length,
          total: selected.requiredCategoryCodes.length,
          codes: missingCategories.join(', '),
        });

  return (
    <div
      className="ea-overlay ea-data-template-overlay"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !busy) onClose();
      }}
    >
      <section
        ref={dialogRef}
        className="ea-modal ea-data-template-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
      >
        <header className="ea-modal-header ea-data-template-header">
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
          <div className="ea-modal-body ea-data-template-body">
            <label className="ea-search-field ea-data-template-search">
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
            <div className="ea-data-template-chips" role="group" aria-label={labels.allIndustries}>
              <button
                type="button"
                className={`ea-data-template-chip${industryCode.length === 0 ? ' is-active' : ''}`}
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
                    className={`ea-data-template-chip${industryCode === industry.industryCode ? ' is-active' : ''}`}
                    aria-pressed={industryCode === industry.industryCode}
                    disabled={busy || loading}
                    onClick={() => selectIndustry(industry.industryCode)}
                  >
                    {categoryTemplateDisplayName(industry, labels.locale)}
                  </button>
                ))}
            </div>

            {applyError.length > 0 ? (
              <div className="ea-message is-error" role="alert">
                <p>{applyError}</p>
              </div>
            ) : null}

            {loading ? (
              <div className="ea-data-template-state" role="status">
                <p>{labels.loading}</p>
              </div>
            ) : loadError.length > 0 ? (
              <div className="ea-data-template-state is-error" role="alert">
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
              <div className="ea-data-template-state">
                <p>{labels.noTemplates}</p>
              </div>
            ) : (
              <div className="ea-data-template-layout">
                <div className="ea-data-template-main">
                  {visibleTemplates.length === 0 ? (
                    <div className="ea-data-template-state">
                      <p><strong>{labels.noMatches}</strong></p>
                      <p>{labels.noMatchesHint}</p>
                    </div>
                  ) : (
                    <div className="ea-data-template-cards" role="listbox" aria-label={labels.title}>
                      {visibleTemplates.map((template) => {
                        const isSelected = selected?.templateCode === template.templateCode;
                        return (
                          <button
                            key={template.templateCode}
                            type="button"
                            role="option"
                            aria-selected={isSelected}
                            className={`ea-data-template-card${isSelected ? ' is-selected' : ''}`}
                            disabled={busy}
                            onClick={() => {
                              setSelectedTemplateCode(template.templateCode);
                              setApplyError('');
                            }}
                          >
                            <span className="ea-data-template-card-head">
                              <strong>{categoryTemplateDisplayName(template, labels.locale)}</strong>
                              <span className="ea-data-template-card-badges">
                                {template.quickStart ? (
                                  <span className="ea-data-template-badge is-quick">{labels.quickStart}</span>
                                ) : null}
                                <span className="ea-data-template-badge">
                                  {categoryTemplateDisplayName(
                                    { name: template.industryName, nameEn: template.industryNameEn },
                                    labels.locale,
                                  )}
                                </span>
                              </span>
                            </span>
                            <span className="ea-data-template-card-copy">
                              {categoryTemplateDisplayDescription(template, labels.locale)}
                            </span>
                            <span className="ea-data-template-card-meta">
                              {formatIndustryDataTemplateMessage(labels.countsSummary, {
                                count: template.itemCount,
                                categories: template.requiredCategoryCodes.length,
                              })}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
                <aside className="ea-data-template-preview" aria-label={labels.structurePreview}>
                  <div className="ea-data-template-preview-head">
                    <h3>{labels.structurePreview}</h3>
                    {selected !== null ? (
                      <span>{formatIndustryDataTemplateMessage(labels.templateVersion, { version: selected.version })}</span>
                    ) : null}
                  </div>
                  {selected === null ? (
                    <p className="ea-data-template-preview-hint">{labels.selectTemplate}</p>
                  ) : (
                    <>
                      <div className="ea-data-template-preview-summary">
                        <strong>{categoryTemplateDisplayName(selected, labels.locale)}</strong>
                        <p>{categoryTemplateDisplayDescription(selected, labels.locale)}</p>
                        <span>
                          {formatIndustryDataTemplateMessage(labels.countsSummary, {
                            count: selected.itemCount,
                            categories: selected.requiredCategoryCodes.length,
                          })}
                        </span>
                      </div>
                      <div className="ea-data-template-preview-section">
                        <h4>{labels.prerequisitesTitle}</h4>
                        <div
                          className={`ea-data-template-prereq-state ${missingCategories.length === 0 ? 'is-ready' : 'is-missing'}`}
                          role="status"
                        >
                          {prerequisiteText}
                        </div>
                        <p className="ea-data-template-preview-hint">
                          {missingCategories.length === 0 ? labels.existingHint : labels.missingCategoryHint}
                        </p>
                        <ul className="ea-data-template-code-list" aria-label={labels.prerequisitesTitle}>
                          {selected.requiredCategoryCodes.map((code) => {
                            const isMissing = !configuredSet.has(code);
                            return (
                              <li
                                key={code}
                                className={`ea-data-template-code${isMissing ? ' is-missing' : ''}`}
                              >
                                {code}
                              </li>
                            );
                          })}
                        </ul>
                      </div>
                      <div className="ea-data-template-preview-section">
                        <h4>{labels.itemsPreview}</h4>
                        <ul className="ea-data-template-items">
                          {previewItems.map((item) => (
                            <li key={item.itemCode} className="ea-data-template-item">
                              <span className="ea-data-template-item-name">
                                {categoryTemplateDisplayName(item, labels.locale)}
                              </span>
                              <span className="ea-data-template-item-meta">
                                {item.itemCode} · {item.categoryCode}
                              </span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    </>
                  )}
                </aside>
              </div>
            )}
          </div>
          <footer className="ea-modal-footer ea-modal-footer-split">
            <span className="ea-data-template-meta" aria-live="polite">{catalogMeta}</span>
            <div>
              <button className="ea-button" type="button" disabled={busy} onClick={onClose}>
                {labels.cancel}
              </button>
              <button
                className="ea-button is-primary"
                type="submit"
                disabled={
                  busy ||
                  loading ||
                  selected === null ||
                  (missingCategories.length > 0 && initializeCategories === undefined)
                }
              >
                {primaryLabel}
              </button>
            </div>
          </footer>
        </form>
      </section>
    </div>
  );
}
