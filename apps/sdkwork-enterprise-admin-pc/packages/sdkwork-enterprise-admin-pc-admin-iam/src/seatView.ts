import type { IamEnterpriseOrder, IamEnterpriseSeat } from './services/enterpriseAdminIamService.ts';
import type { SeatsMessages } from './i18n.ts';
import { orderEventLabel } from './commerceView.ts';
export { seatsErrorMessage as seatFailure } from './iamErrors.ts';

export function formatSeatMessage(template: string, values: Readonly<Record<string, string | number>>): string {
  return Object.entries(values).reduce((text, [key, value]) => text.replaceAll(`{${key}}`, String(value)), template);
}

export function formatSeatDateTime(value: string | null, locale: string): string {
  if (value === null) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat(locale, {
    year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false,
  }).format(date);
}


export function allocationMethodLabel(seat: Pick<IamEnterpriseSeat, 'allocationMethod'>, messages: SeatsMessages): string {
  if (seat.allocationMethod === 'department_auto') return messages.autoAllocation;
  if (seat.allocationMethod === 'department_login') return messages.loginAllocation;
  return messages.manualAllocation;
}

export function canReleaseSeat(seat: Pick<IamEnterpriseSeat, 'seatStatus' | 'allocationMethod' | 'blacklisted'>): boolean {
  return seat.seatStatus === 'active' && seat.allocationMethod !== 'department_auto' && !seat.blacklisted;
}

export function canBulkReleaseSeat(seat: Pick<IamEnterpriseSeat, 'seatStatus' | 'allocationMethod' | 'blacklisted'>): boolean {
  return seat.seatStatus === 'active' && seat.allocationMethod === 'manual' && !seat.blacklisted;
}

/** A transfer releases the current holder first, so it follows the individual-release rule. */
export function canTransferSeat(seat: Pick<IamEnterpriseSeat, 'seatStatus' | 'allocationMethod' | 'blacklisted'>): boolean {
  return canReleaseSeat(seat);
}

export function managementScopeLabel(scope: IamEnterpriseOrder['managementScope'], messages: SeatsMessages): string {
  if (scope === 'tenant') return messages.scopeTenant;
  if (scope === 'organization') return messages.scopeOrganization;
  if (scope === 'department') return messages.scopeDepartment;
  if (scope === 'department_and_children') return messages.scopeDepartmentAndChildren;
  if (scope === 'self') return messages.scopeSelf;
  return '—';
}

export function seatEventLabel(eventType: string, messages: SeatsMessages): string {
  return orderEventLabel(eventType, messages);
}

export function orderStatusLabel(order: { readonly orderStatus: string; readonly expiresAt: string | null }, messages: SeatsMessages): string {
  if (order.expiresAt !== null && Date.parse(order.expiresAt) <= Date.now()) return messages.expired;
  if (order.orderStatus === 'active') return messages.active;
  if (order.orderStatus === 'pending_authorization') return messages.pendingAuthorization;
  if (order.orderStatus === 'pending_termination') return messages.pendingTermination;
  if (order.orderStatus === 'terminated') return messages.terminated;
  return messages.cancelled;
}

export function downloadSeatCsv(fileName: string, csv: string): void {
  const url = URL.createObjectURL(new Blob(['\uFEFF', csv], { type: 'text/csv;charset=utf-8' }));
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = fileName;
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 0);
}
