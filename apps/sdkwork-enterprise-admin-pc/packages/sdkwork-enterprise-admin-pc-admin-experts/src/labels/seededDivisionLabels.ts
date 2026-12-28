/**
 * Seeded catalog division labels (bare code -> default-locale / English),
 * mirroring the owning taxonomy (`sdkwork-specs/specs/expert-catalog`).
 * Used only as a repair fallback by `divisionDisplayName`: the served name
 * always wins when it is properly localized or tenant-customized.
 */
import { seededDivisionLabelsEnUs } from '../i18n/en-US/enterprise/experts/seeded-divisions.ts';
import { seededDivisionLabelsZhCn } from '../i18n/zh-CN/enterprise/experts/seeded-divisions.ts';

export const SEEDED_EXPERT_DIVISION_LABELS: Readonly<
  Record<string, { readonly zh: string; readonly en: string }>
> = {
  education: { zh: seededDivisionLabelsZhCn.education, en: seededDivisionLabelsEnUs.education },
  career: { zh: seededDivisionLabelsZhCn.career, en: seededDivisionLabelsEnUs.career },
  academic: { zh: seededDivisionLabelsZhCn.academic, en: seededDivisionLabelsEnUs.academic },
  company: { zh: seededDivisionLabelsZhCn.company, en: seededDivisionLabelsEnUs.company },
  design: { zh: seededDivisionLabelsZhCn.design, en: seededDivisionLabelsEnUs.design },
  engineering: { zh: seededDivisionLabelsZhCn.engineering, en: seededDivisionLabelsEnUs.engineering },
  finance: { zh: seededDivisionLabelsZhCn.finance, en: seededDivisionLabelsEnUs.finance },
  "game-development": { zh: seededDivisionLabelsZhCn["game-development"], en: seededDivisionLabelsEnUs["game-development"] },
  gis: { zh: seededDivisionLabelsZhCn.gis, en: seededDivisionLabelsEnUs.gis },
  healthcare: { zh: seededDivisionLabelsZhCn.healthcare, en: seededDivisionLabelsEnUs.healthcare },
  hr: { zh: seededDivisionLabelsZhCn.hr, en: seededDivisionLabelsEnUs.hr },
  legal: { zh: seededDivisionLabelsZhCn.legal, en: seededDivisionLabelsEnUs.legal },
  marketing: { zh: seededDivisionLabelsZhCn.marketing, en: seededDivisionLabelsEnUs.marketing },
  "paid-media": { zh: seededDivisionLabelsZhCn["paid-media"], en: seededDivisionLabelsEnUs["paid-media"] },
  product: { zh: seededDivisionLabelsZhCn.product, en: seededDivisionLabelsEnUs.product },
  "project-management": { zh: seededDivisionLabelsZhCn["project-management"], en: seededDivisionLabelsEnUs["project-management"] },
  research: { zh: seededDivisionLabelsZhCn.research, en: seededDivisionLabelsEnUs.research },
  sales: { zh: seededDivisionLabelsZhCn.sales, en: seededDivisionLabelsEnUs.sales },
  security: { zh: seededDivisionLabelsZhCn.security, en: seededDivisionLabelsEnUs.security },
  "spatial-computing": { zh: seededDivisionLabelsZhCn["spatial-computing"], en: seededDivisionLabelsEnUs["spatial-computing"] },
  specialized: { zh: seededDivisionLabelsZhCn.specialized, en: seededDivisionLabelsEnUs.specialized },
  "supply-chain": { zh: seededDivisionLabelsZhCn["supply-chain"], en: seededDivisionLabelsEnUs["supply-chain"] },
  support: { zh: seededDivisionLabelsZhCn.support, en: seededDivisionLabelsEnUs.support },
  testing: { zh: seededDivisionLabelsZhCn.testing, en: seededDivisionLabelsEnUs.testing },
};
