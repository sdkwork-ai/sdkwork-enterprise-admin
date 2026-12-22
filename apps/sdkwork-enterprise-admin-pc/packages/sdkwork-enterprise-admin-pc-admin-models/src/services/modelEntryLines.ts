import type { EnterpriseAdminSupplierModelEntry } from './enterpriseAdminModelGroupsService.ts';

/** Parse the supported-models textarea: `vendor=model-a,model-b` per line; a bare vendor means all of its models. */
export function parseModelEntryLines(text: string): readonly EnterpriseAdminSupplierModelEntry[] | null {
  const entries: EnterpriseAdminSupplierModelEntry[] = [];
  for (const rawLine of text.split('\n')) {
    const line = rawLine.trim();
    if (line.length === 0) continue;
    const separator = line.indexOf('=');
    const vendorCode = (separator >= 0 ? line.slice(0, separator) : line).trim().toLowerCase();
    if (vendorCode.length === 0) return null;
    const models = separator >= 0
      ? line.slice(separator + 1).split(',').map((model) => model.trim()).filter((model) => model.length > 0)
      : [];
    entries.push({ vendorCode, models });
  }
  return entries;
}

export function formatModelEntryLines(entries: readonly EnterpriseAdminSupplierModelEntry[]): string {
  return entries.map((entry) => entry.models.length > 0 ? `${entry.vendorCode}=${entry.models.join(',')}` : entry.vendorCode).join('\n');
}
