/**
 * Seeded catalog division labels (bare code -> default-locale / English),
 * mirroring the owning taxonomy (`sdkwork-specs/specs/expert-catalog`).
 * Used only as a repair fallback by `divisionDisplayName`: the served name
 * always wins when it is properly localized or tenant-customized.
 */
export const SEEDED_EXPERT_DIVISION_LABELS: Readonly<
  Record<string, { readonly zh: string; readonly en: string }>
> = {
  education: { zh: '教育升学', en: 'Education & Admissions' },
  career: { zh: '就业职业', en: 'Career & Employment' },
  academic: { zh: '学术', en: 'Academic' },
  company: { zh: '公司经营', en: 'Company Leadership' },
  design: { zh: '设计', en: 'Design' },
  engineering: { zh: '工程', en: 'Engineering' },
  finance: { zh: '金融', en: 'Finance' },
  'game-development': { zh: '游戏开发', en: 'Game Development' },
  gis: { zh: '地理信息', en: 'GIS' },
  healthcare: { zh: '医疗健康', en: 'Healthcare' },
  hr: { zh: '人力资源', en: 'Human Resources' },
  legal: { zh: '法务', en: 'Legal' },
  marketing: { zh: '市场营销', en: 'Marketing' },
  'paid-media': { zh: '付费媒体', en: 'Paid Media' },
  product: { zh: '产品', en: 'Product' },
  'project-management': { zh: '项目管理', en: 'Project Management' },
  research: { zh: '研究', en: 'Research' },
  sales: { zh: '销售', en: 'Sales' },
  security: { zh: '安全', en: 'Security' },
  'spatial-computing': { zh: '空间计算', en: 'Spatial Computing' },
  specialized: { zh: '专业', en: 'Specialized' },
  'supply-chain': { zh: '供应链', en: 'Supply Chain' },
  support: { zh: '支持', en: 'Support' },
  testing: { zh: '测试', en: 'Testing' },
};
