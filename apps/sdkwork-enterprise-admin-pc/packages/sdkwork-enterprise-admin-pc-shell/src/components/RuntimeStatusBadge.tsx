import type { RuntimeAvailability } from '@sdkwork/enterprise-admin-pc-core';

const labels: Record<RuntimeAvailability, string> = {
  ready: 'Ready',
  unconfigured: 'Not configured',
  unavailable: 'Unavailable',
};

export function RuntimeStatusBadge({ availability }: { readonly availability: RuntimeAvailability }) {
  return <span className={`ea-status-badge is-${availability}`}>{labels[availability]}</span>;
}
