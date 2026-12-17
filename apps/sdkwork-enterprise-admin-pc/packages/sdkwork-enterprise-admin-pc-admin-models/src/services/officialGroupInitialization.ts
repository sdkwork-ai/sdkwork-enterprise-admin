import type {
  EnterpriseAdminAccountGroupCommand,
  EnterpriseAdminUpstreamAccountGroup,
} from './enterpriseAdminModelGroupsService.ts';
import type {
  EnterpriseAdminModel,
  EnterpriseAdminModelsService,
  EnterpriseAdminModelType,
  EnterpriseAdminModelVendor,
} from './enterpriseAdminModelsService.ts';

type OfficialGroupType = 'llm' | 'image' | 'video' | 'audio' | 'music' | 'other';

interface GroupShape {
  readonly groupType: OfficialGroupType;
  readonly modalities: readonly ('text' | 'audio' | 'image' | 'video' | 'music')[];
  readonly modelTypes: readonly EnterpriseAdminModelType[];
}

const OFFICIAL_GROUP_SHAPES: readonly GroupShape[] = [
  { groupType: 'llm', modalities: ['text'], modelTypes: ['chat'] },
  { groupType: 'image', modalities: ['image'], modelTypes: ['image'] },
  { groupType: 'video', modalities: ['video'], modelTypes: ['video'] },
  { groupType: 'audio', modalities: ['audio'], modelTypes: ['audio', 'sound-effect'] },
  { groupType: 'music', modalities: ['music'], modelTypes: ['music'] },
  { groupType: 'other', modalities: ['text'], modelTypes: ['embedding'] },
];

export interface OfficialGroupInitializationCopy {
  readonly modalityLabels: Readonly<Record<OfficialGroupType, string>>;
  readonly groupNameTemplate: string;
  readonly descriptionTemplate: string;
}

export interface OfficialGroupPlanItem {
  readonly key: string;
  readonly groupCode: string;
  readonly groupName: string;
  readonly vendorCode: string;
  readonly vendorName: string;
  readonly groupType: OfficialGroupType;
  readonly command: EnterpriseAdminAccountGroupCommand;
}

export interface OfficialGroupInitializationPlan {
  readonly planned: readonly OfficialGroupPlanItem[];
  readonly skipped: readonly { readonly groupCode: string; readonly groupName: string; readonly vendorCode: string; readonly groupType: OfficialGroupType }[];
}

function normalizedVendor(value: string): string {
  return value.trim().toLowerCase();
}

function planCode(vendorCode: string, groupType: OfficialGroupType): string {
  return `official.${vendorCode}.${groupType}.1x`;
}

function isOneMultiplier(value: string): boolean {
  const parsed = Number(value);
  return Number.isFinite(parsed) && Math.abs(parsed - 1) < 1e-9;
}

function format(template: string, values: Readonly<Record<string, string>>): string {
  return template.replace(/\{([a-zA-Z0-9_]+)\}/gu, (match, key: string) => values[key] ?? match);
}

export function groupSatisfiesOfficialPlan(
  group: EnterpriseAdminUpstreamAccountGroup,
  vendorCode: string,
  groupType: OfficialGroupType,
): boolean {
  const vendor = normalizedVendor(vendorCode);
  const vendors = new Set([
    ...group.supportedVendors.map(normalizedVendor),
    ...group.supportedModels.map((entry) => normalizedVendor(entry.vendorCode)),
    ...group.modelWhitelist.map((entry) => normalizedVendor(entry.vendorCode)),
  ]);
  return group.groupType === groupType && vendors.has(vendor) && isOneMultiplier(group.saleMultiplier);
}

export function buildOfficialGroupInitializationPlan({
  models,
  vendors,
  existingGroups,
  copy,
}: {
  readonly models: readonly EnterpriseAdminModel[];
  readonly vendors: readonly EnterpriseAdminModelVendor[];
  readonly existingGroups: readonly EnterpriseAdminUpstreamAccountGroup[];
  readonly copy: OfficialGroupInitializationCopy;
}): OfficialGroupInitializationPlan {
  const vendorNames = new Map<string, string>();
  for (const vendor of vendors) {
    const code = normalizedVendor(vendor.vendorCode);
    if (code !== '' && vendor.name.trim() !== '') vendorNames.set(code, vendor.name.trim());
  }
  for (const model of models) {
    const code = normalizedVendor(model.vendorCode);
    if (code !== '' && !vendorNames.has(code)) vendorNames.set(code, model.vendorCode.trim());
  }
  const usedCodes = new Set(existingGroups.map((group) => group.groupCode.trim().toLowerCase()));
  const planned: OfficialGroupPlanItem[] = [];
  const skipped: OfficialGroupInitializationPlan['skipped'][number][] = [];

  for (const [vendorCode, vendorName] of [...vendorNames.entries()].sort((left, right) => left[0].localeCompare(right[0]))) {
    const vendorModels = models.filter((model) => normalizedVendor(model.vendorCode) === vendorCode);
    for (const shape of OFFICIAL_GROUP_SHAPES) {
      const modelNames: string[] = [];
      const seen = new Set<string>();
      for (const model of vendorModels) {
        if (!shape.modelTypes.includes(model.type)) continue;
        const modelName = model.model.trim();
        const key = modelName.toLowerCase();
        if (modelName === '' || seen.has(key)) continue;
        seen.add(key);
        modelNames.push(modelName);
      }
      if (modelNames.length === 0) continue;
      const modalityLabel = copy.modalityLabels[shape.groupType];
      const groupName = format(copy.groupNameTemplate, { vendor: vendorName, modality: modalityLabel });
      if (existingGroups.some((group) => groupSatisfiesOfficialPlan(group, vendorCode, shape.groupType))) {
        skipped.push({ groupCode: planCode(vendorCode, shape.groupType), groupName, vendorCode, groupType: shape.groupType });
        continue;
      }
      const baseCode = planCode(vendorCode, shape.groupType);
      let groupCode = baseCode;
      let suffix = 2;
      while (usedCodes.has(groupCode.toLowerCase())) {
        groupCode = `${baseCode}-${suffix}`;
        suffix += 1;
      }
      usedCodes.add(groupCode.toLowerCase());
      const modelEntry = [{ vendorCode, models: modelNames }];
      const command: EnterpriseAdminAccountGroupCommand = {
        groupName,
        groupCode,
        groupType: shape.groupType,
        environment: 1,
        modalities: [...shape.modalities],
        supportedVendors: [vendorCode],
        supportedModels: modelEntry,
        modelWhitelist: modelEntry,
        modelBlacklist: [],
        routingStrategy: 'least_cost',
        fallbackMode: 'cross_supplier',
        priority: 100,
        saleMultiplier: '1.0',
        status: 'active',
        tags: ['official'],
        description: format(copy.descriptionTemplate, { modality: modalityLabel }),
      };
      planned.push({ key: groupCode, groupCode, groupName, vendorCode, vendorName, groupType: shape.groupType, command });
    }
  }
  return { planned, skipped };
}

export async function loadOfficialGroupInitializationPlan({
  modelsService,
  existingGroups,
  copy,
  signal,
}: {
  readonly modelsService: EnterpriseAdminModelsService;
  readonly existingGroups: readonly EnterpriseAdminUpstreamAccountGroup[];
  readonly copy: OfficialGroupInitializationCopy;
  readonly signal?: AbortSignal;
}): Promise<OfficialGroupInitializationPlan> {
  const pageSize = 200;
  const [vendors, firstPage] = await Promise.all([
    modelsService.listVendors(signal),
    modelsService.listModels({ page: 1, pageSize, ...(signal === undefined ? {} : { signal }) }),
  ]);
  const models: EnterpriseAdminModel[] = [...firstPage.items];
  for (let page = 2; page <= 100 && models.length < firstPage.total; page += 1) {
    const next = await modelsService.listModels({ page, pageSize, ...(signal === undefined ? {} : { signal }) });
    if (next.items.length === 0) break;
    models.push(...next.items);
  }
  return buildOfficialGroupInitializationPlan({ models, vendors, existingGroups, copy });
}
