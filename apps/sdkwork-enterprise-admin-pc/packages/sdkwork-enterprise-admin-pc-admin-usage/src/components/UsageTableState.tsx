import type { ReactNode } from 'react';

export interface UsageTableStateProps {
  readonly title: string;
  readonly description?: string;
  readonly loading?: boolean;
  readonly action?: ReactNode;
}

/** Shared table loading / empty / error state using only global console classes. */
export function UsageTableState({ title, description, loading, action }: UsageTableStateProps) {
  return (
    <div className="ea-table-state">
      {loading === true ? <span className="ea-loading-dot" /> : null}
      <strong>{title}</strong>
      {description !== undefined ? <p>{description}</p> : null}
      {action ?? null}
    </div>
  );
}
