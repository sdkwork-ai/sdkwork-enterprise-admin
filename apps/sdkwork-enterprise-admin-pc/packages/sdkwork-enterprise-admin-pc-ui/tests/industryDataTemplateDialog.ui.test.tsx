// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  createIndustryDataTemplateLabels,
  IndustryDataTemplateDialog,
  type IndustryCategoryTemplateApplyResult,
  type IndustryDataTemplateApplyResult,
  type IndustryDataTemplateCatalog,
} from '../src/index.ts';

const catalog: IndustryDataTemplateCatalog = {
  catalogVersion: '2026.12.1',
  updatedAt: '2026-12-25T00:00:00Z',
  industries: [
    { industryCode: 'general', name: '通用行业', nameEn: 'General Enterprise', sortOrder: 10 },
    { industryCode: 'tech', name: '互联网科技', nameEn: 'Internet Technology', sortOrder: 20 },
  ],
  templates: [
    {
      templateCode: 'skills-general',
      industryCode: 'general',
      industryName: '通用行业',
      industryNameEn: 'General Enterprise',
      name: '通用行业技能数据模板',
      nameEn: 'General Enterprise Skill Data',
      description: '通用技能初始数据。',
      descriptionEn: 'General skill starter data.',
      version: '1.0.0',
      sortOrder: 10,
      quickStart: false,
      requiredCategoryCodes: ['skill-general-office', 'skill-general-doc'],
      itemCount: 2,
      items: [
        {
          itemCode: 'skill-general-office-starter',
          categoryCode: 'skill-general-office',
          name: '办公协同助手',
          nameEn: 'Office collaboration starter',
          description: '办公协同初始技能。',
          descriptionEn: 'Office starter skill.',
          tags: ['office'],
          sortOrder: 10,
        },
        {
          itemCode: 'skill-general-doc-starter',
          categoryCode: 'skill-general-doc',
          name: '文档处理助手',
          nameEn: 'Document processing starter',
          description: '文档处理初始技能。',
          descriptionEn: 'Document starter skill.',
          tags: ['docs'],
          sortOrder: 20,
        },
      ],
    },
    {
      templateCode: 'skills-tech',
      industryCode: 'tech',
      industryName: '互联网科技',
      industryNameEn: 'Internet Technology',
      name: '互联网科技技能数据模板',
      nameEn: 'Internet Technology Skill Data',
      description: '互联网研发初始数据。',
      descriptionEn: 'Internet engineering starter data.',
      version: '1.0.0',
      sortOrder: 20,
      quickStart: true,
      requiredCategoryCodes: ['skill-tech-dev'],
      itemCount: 1,
      items: [
        {
          itemCode: 'skill-tech-dev-starter',
          categoryCode: 'skill-tech-dev',
          name: '研发助手',
          nameEn: 'Engineering starter',
          description: '研发初始技能。',
          descriptionEn: 'Engineering starter skill.',
          tags: ['dev'],
          sortOrder: 10,
        },
      ],
    },
  ],
};

const applied: IndustryDataTemplateApplyResult = {
  templateCode: 'skills-tech',
  templateVersion: '1.0.0',
  industryCode: 'tech',
  createdCount: 1,
  reusedCount: 0,
  totalCount: 1,
};

const categoryApplied: IndustryCategoryTemplateApplyResult = {
  templateCode: 'skills-tech',
  templateVersion: '1.0.0',
  industryCode: 'tech',
  createdCount: 1,
  reusedCount: 0,
  totalCount: 1,
};

function labels(locale = 'en-US') {
  return createIndustryDataTemplateLabels(locale, {
    title: 'Data template library',
    subtitle: 'Pick an industry data template.',
  });
}

afterEach(cleanup);

describe('shared IndustryDataTemplateDialog', () => {
  it('loads catalog and configured categories, filters, and previews prerequisites and items', async () => {
    const loadCatalog = vi.fn(async () => catalog);
    const loadConfiguredCategories = vi.fn(async () => ['skill-general-office', 'skill-general-doc']);
    render(
      <IndustryDataTemplateDialog
        labels={labels()}
        loadCatalog={loadCatalog}
        loadConfiguredCategories={loadConfiguredCategories}
        applyTemplate={vi.fn(async () => applied)}
        onClose={vi.fn()}
        onApplied={vi.fn()}
      />,
    );

    expect(screen.getByRole('dialog', { name: 'Data template library' })).toBeTruthy();
    expect(await screen.findAllByRole('option')).toHaveLength(2);
    const preview = screen.getByRole('complementary', { name: 'Data preview' });
    expect(within(preview).getByText('General Enterprise Skill Data')).toBeTruthy();
    expect(within(preview).getByText('2 items · 2 categories')).toBeTruthy();
    expect(within(preview).getByText('All 2 prerequisite categories are configured.')).toBeTruthy();
    expect(within(preview).getByText('Office collaboration starter')).toBeTruthy();
    expect(within(preview).getByText('skill-general-office-starter · skill-general-office')).toBeTruthy();
    expect(screen.getByText('Catalog v2026.12.1 · Updated 2026-12-25')).toBeTruthy();
    expect(loadCatalog).toHaveBeenCalledTimes(1);
    expect(loadConfiguredCategories).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: 'Internet Technology' }));
    expect(screen.getByRole('option', { name: /Internet Technology Skill Data/ })).toBeTruthy();
    expect(screen.getByText('Quick start')).toBeTruthy();
    expect(screen.queryByRole('option', { name: /General Enterprise Skill Data/ })).toBeNull();

    fireEvent.change(screen.getByLabelText('Search data template, item, or industry'), {
      target: { value: 'missing' },
    });
    expect(screen.getByText('No matching templates.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Clear search' }));
    expect(screen.getByRole('option', { name: /Internet Technology Skill Data/ })).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'All industries' }));
    fireEvent.click(screen.getByRole('option', { name: /General Enterprise Skill Data/ }));
    expect(within(screen.getByRole('complementary', { name: 'Data preview' })).getByText('Document processing starter')).toBeTruthy();
  });

  it('blocks data import when prerequisites are missing and no category initializer is provided', async () => {
    const applyTemplate = vi.fn(async () => applied);
    render(
      <IndustryDataTemplateDialog
        labels={labels()}
        loadCatalog={vi.fn(async () => catalog)}
        loadConfiguredCategories={vi.fn(async () => ['skill-general-office'])}
        applyTemplate={applyTemplate}
        onClose={vi.fn()}
        onApplied={vi.fn()}
      />,
    );

    expect(await screen.findAllByRole('option')).toHaveLength(2);
    const preview = screen.getByRole('complementary', { name: 'Data preview' });
    expect(within(preview).getByText('1 of 2 prerequisite categories are missing: skill-general-doc')).toBeTruthy();
    expect(within(preview).getByText('Initialize the matching industry category template first; nothing is written until every category exists.')).toBeTruthy();
    const primary = screen.getByRole('button', { name: 'Import data template' }) as HTMLButtonElement;
    expect(primary.disabled).toBe(true);
    expect(applyTemplate).not.toHaveBeenCalled();
  });

  it('initializes missing categories before importing the data template', async () => {
    const initializeCategories = vi.fn(async () => categoryApplied);
    const applyTemplate = vi.fn(async () => applied);
    const onCategoriesInitialized = vi.fn();
    const onApplied = vi.fn();
    const onClose = vi.fn();
    render(
      <IndustryDataTemplateDialog
        labels={labels()}
        loadCatalog={vi.fn(async () => catalog)}
        loadConfiguredCategories={vi.fn(async () => [])}
        applyTemplate={applyTemplate}
        initializeCategories={initializeCategories}
        onCategoriesInitialized={onCategoriesInitialized}
        onClose={onClose}
        onApplied={onApplied}
      />,
    );

    expect(await screen.findAllByRole('option')).toHaveLength(2);
    expect(screen.getByText('2 of 2 prerequisite categories are missing: skill-general-office, skill-general-doc')).toBeTruthy();
    const primary = screen.getByRole('button', { name: 'Initialize categories & import data' });
    fireEvent.click(primary);

    await waitFor(() => expect(applyTemplate).toHaveBeenCalledWith('skills-general', 'en-US'));
    expect(initializeCategories).toHaveBeenCalledWith('skills-general', 'en-US');
    expect(onCategoriesInitialized).toHaveBeenCalledWith(categoryApplied);
    expect(onApplied).toHaveBeenCalledWith(applied);
    expect(onClose).toHaveBeenCalledTimes(1);
    const categoryOrder = Number(initializeCategories.mock.invocationCallOrder[0]);
    const dataOrder = Number(applyTemplate.mock.invocationCallOrder[0]);
    expect(categoryOrder).toBeLessThan(dataOrder);
  });

  it('applies directly when prerequisites already exist and reports localized failures', async () => {
    const applyTemplate = vi
      .fn<() => Promise<IndustryDataTemplateApplyResult>>()
      .mockRejectedValueOnce(new Error('conflict detail'))
      .mockResolvedValueOnce(applied);
    const initializeCategories = vi.fn(async () => categoryApplied);
    const describeError = vi.fn((reason: unknown) => `localized: ${reason instanceof Error ? reason.message : String(reason)}`);
    const onApplied = vi.fn();
    const onClose = vi.fn();
    render(
      <IndustryDataTemplateDialog
        labels={labels()}
        loadCatalog={vi.fn(async () => catalog)}
        loadConfiguredCategories={vi.fn(async () => ['skill-general-office', 'skill-general-doc'])}
        applyTemplate={applyTemplate}
        initializeCategories={initializeCategories}
        describeError={describeError}
        onClose={onClose}
        onApplied={onApplied}
      />,
    );

    expect(await screen.findAllByRole('option')).toHaveLength(2);
    fireEvent.click(screen.getByRole('button', { name: 'Import data template' }));
    const alert = await screen.findByRole('alert');
    expect(within(alert).getByText(/localized: conflict detail/)).toBeTruthy();
    expect(initializeCategories).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Import data template' }));
    await waitFor(() => expect(onApplied).toHaveBeenCalledWith(applied));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('renders load failure with retry, empty catalog, and closes from Escape', async () => {
    const loadCatalog = vi
      .fn<() => Promise<IndustryDataTemplateCatalog>>()
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValueOnce({ ...catalog, industries: [], templates: [] });
    const describeError = vi.fn((reason: unknown) => `localized: ${reason instanceof Error ? reason.message : String(reason)}`);
    const onClose = vi.fn();
    render(
      <IndustryDataTemplateDialog
        labels={labels()}
        loadCatalog={loadCatalog}
        loadConfiguredCategories={vi.fn(async () => [])}
        applyTemplate={vi.fn(async () => applied)}
        describeError={describeError}
        onClose={onClose}
        onApplied={vi.fn()}
      />,
    );

    const alert = await screen.findByRole('alert');
    expect(within(alert).getByText(/localized: offline/)).toBeTruthy();
    fireEvent.click(within(alert).getByRole('button', { name: 'Retry' }));
    expect(await screen.findByText('No data templates are available yet.')).toBeTruthy();
    expect(loadCatalog).toHaveBeenCalledTimes(2);
    expect((screen.getByRole('button', { name: 'Import data template' }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('renders Chinese chrome for zh-CN and keeps card copy locale-aware', async () => {
    render(
      <IndustryDataTemplateDialog
        labels={labels('zh-CN')}
        loadCatalog={vi.fn(async () => catalog)}
        loadConfiguredCategories={vi.fn(async () => ['skill-tech-dev'])}
        applyTemplate={vi.fn(async () => applied)}
        onClose={vi.fn()}
        onApplied={vi.fn()}
      />,
    );

    expect(await screen.findByRole('option', { name: /互联网科技技能数据模板/ })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: '互联网科技' }));
    const preview = screen.getByRole('complementary', { name: '数据预览' });
    expect(within(preview).getByText('研发助手')).toBeTruthy();
    expect(within(preview).getByText('全部 1 个前置分类已配置。')).toBeTruthy();
    expect(screen.getByRole('button', { name: '导入数据模板' })).toBeTruthy();
  });
});
