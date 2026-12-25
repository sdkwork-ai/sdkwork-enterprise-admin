// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  createIndustryCategoryTemplateLabels,
  IndustryCategoryTemplateDialog,
  type IndustryCategoryTemplateApplyResult,
  type IndustryCategoryTemplateCatalog,
} from '../src/index.ts';

const catalog: IndustryCategoryTemplateCatalog = {
  catalogVersion: '2026.12.1',
  updatedAt: '2026-12-25T00:00:00Z',
  industries: [
    { industryCode: 'general', name: '通用企业', nameEn: 'General Enterprise', sortOrder: 10 },
    { industryCode: 'tech', name: '互联网科技', nameEn: 'Internet Technology', sortOrder: 20 },
  ],
  templates: [
    {
      templateCode: 'skills-general',
      industryCode: 'general',
      industryName: '通用企业',
      industryNameEn: 'General Enterprise',
      name: '通用企业技能分类模板',
      nameEn: 'General Enterprise Skill Taxonomy',
      description: '通用技能分类。',
      descriptionEn: 'General skill taxonomy.',
      version: '1.0.0',
      sortOrder: 10,
      quickStart: false,
      nodeCount: 2,
      maxDepth: 2,
      nodes: [
        { code: 'skill-general-office', parentCode: null, name: '办公协同', nameEn: 'Office collaboration', description: null, descriptionEn: null, sortOrder: 10, iconRef: null, tags: [] },
        { code: 'skill-general-doc', parentCode: 'skill-general-office', name: '文档处理', nameEn: 'Document processing', description: null, descriptionEn: null, sortOrder: 10, iconRef: null, tags: [] },
      ],
    },
    {
      templateCode: 'skills-tech',
      industryCode: 'tech',
      industryName: '互联网科技',
      industryNameEn: 'Internet Technology',
      name: '互联网科技技能分类模板',
      nameEn: 'Internet Technology Skill Taxonomy',
      description: '互联网技能分类。',
      descriptionEn: 'Internet skill taxonomy.',
      version: '1.0.0',
      sortOrder: 20,
      quickStart: true,
      nodeCount: 1,
      maxDepth: 1,
      nodes: [
        { code: 'skill-tech-dev', parentCode: null, name: '研发', nameEn: 'Engineering', description: null, descriptionEn: null, sortOrder: 10, iconRef: null, tags: [] },
      ],
    },
  ],
};

const applied: IndustryCategoryTemplateApplyResult = {
  templateCode: 'skills-tech',
  templateVersion: '1.0.0',
  industryCode: 'tech',
  createdCount: 1,
  reusedCount: 0,
  totalCount: 1,
};

function labels(locale = 'en-US') {
  return createIndustryCategoryTemplateLabels(locale, {
    title: 'Category template library',
    subtitle: 'Pick an industry template.',
  });
}

afterEach(cleanup);

describe('shared IndustryCategoryTemplateDialog', () => {
  it('loads the served catalog, filters by industry chip and keyword, and previews structure', async () => {
    const loadCatalog = vi.fn(async () => catalog);
    render(
      <IndustryCategoryTemplateDialog
        labels={labels()}
        loadCatalog={loadCatalog}
        applyTemplate={vi.fn(async () => applied)}
        onClose={vi.fn()}
        onApplied={vi.fn()}
      />,
    );

    expect(screen.getByRole('dialog', { name: 'Category template library' })).toBeTruthy();
    expect(await screen.findAllByRole('option')).toHaveLength(2);
    const preview = screen.getByRole('complementary', { name: 'Structure preview' });
    expect(within(preview).getByText('General Enterprise Skill Taxonomy')).toBeTruthy();
    expect(within(preview).getByText('2 categories · 2 levels')).toBeTruthy();
    expect(within(preview).getByText('Office collaboration')).toBeTruthy();
    expect(within(preview).getByText('Document processing')).toBeTruthy();
    expect(screen.getByText('Catalog v2026.12.1 · Updated 2026-12-25')).toBeTruthy();
    expect(loadCatalog).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: 'Internet Technology' }));
    expect(screen.getByRole('option', { name: /Internet Technology Skill Taxonomy/ })).toBeTruthy();
    expect(screen.getByText('Quick start')).toBeTruthy();
    expect(screen.queryByRole('option', { name: /General Enterprise Skill Taxonomy/ })).toBeNull();

    fireEvent.change(screen.getByLabelText('Search template or industry'), { target: { value: 'missing' } });
    expect(screen.getByText('No matching templates.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Clear search' }));
    expect(screen.getByRole('option', { name: /Internet Technology Skill Taxonomy/ })).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'All industries' }));
    fireEvent.click(screen.getByRole('option', { name: /General Enterprise Skill Taxonomy/ }));
    expect(within(screen.getByRole('complementary', { name: 'Structure preview' })).getByText('Document processing')).toBeTruthy();
  });

  it('applies the selected template with the dialog locale and reports success', async () => {
    const applyTemplate = vi.fn(async () => applied);
    const onApplied = vi.fn();
    const onClose = vi.fn();
    render(
      <IndustryCategoryTemplateDialog
        labels={labels('zh-CN')}
        loadCatalog={vi.fn(async () => catalog)}
        applyTemplate={applyTemplate}
        onClose={onClose}
        onApplied={onApplied}
      />,
    );

    expect(await screen.findByRole('option', { name: /互联网科技技能分类模板/ })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: '互联网科技' }));
    fireEvent.click(screen.getByRole('button', { name: '应用模板' }));

    await waitFor(() => expect(applyTemplate).toHaveBeenCalledWith('skills-tech', 'zh-CN'));
    expect(onApplied).toHaveBeenCalledWith(applied);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('renders load failure with retry and localized apply failure', async () => {
    const loadCatalog = vi
      .fn<() => Promise<IndustryCategoryTemplateCatalog>>()
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValueOnce(catalog);
    const applyTemplate = vi.fn().mockRejectedValueOnce(new Error('conflict detail'));
    const describeError = vi.fn((reason: unknown) => `localized: ${reason instanceof Error ? reason.message : String(reason)}`);

    render(
      <IndustryCategoryTemplateDialog
        labels={labels()}
        loadCatalog={loadCatalog}
        applyTemplate={applyTemplate}
        describeError={describeError}
        onClose={vi.fn()}
        onApplied={vi.fn()}
      />,
    );

    const alert = await screen.findByRole('alert');
    expect(within(alert).getByText(/localized: offline/)).toBeTruthy();
    fireEvent.click(within(alert).getByRole('button', { name: 'Retry' }));
    expect(await screen.findByRole('option', { name: /General Enterprise Skill Taxonomy/ })).toBeTruthy();
    expect(loadCatalog).toHaveBeenCalledTimes(2);

    fireEvent.click(screen.getByRole('button', { name: 'Apply template' }));
    const applyAlert = await screen.findByRole('alert');
    expect(within(applyAlert).getByText(/localized: conflict detail/)).toBeTruthy();
  });

  it('shows the empty catalog state and closes from Escape', async () => {
    const onClose = vi.fn();
    render(
      <IndustryCategoryTemplateDialog
        labels={labels()}
        loadCatalog={vi.fn(async () => ({ ...catalog, industries: [], templates: [] }))}
        applyTemplate={vi.fn(async () => applied)}
        onClose={onClose}
        onApplied={vi.fn()}
      />,
    );

    expect(await screen.findByText('No category templates are available yet.')).toBeTruthy();
    expect((screen.getByRole('button', { name: 'Apply template' }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
