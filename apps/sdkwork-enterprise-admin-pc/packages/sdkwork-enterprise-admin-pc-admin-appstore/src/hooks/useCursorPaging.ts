import { useState } from 'react';

interface CursorPagingState {
  readonly key: string;
  readonly cursors: readonly (string | null)[];
  readonly index: number;
}

/**
 * Cursor pagination scoped to the active filter key. When the filter key
 * changes the effective cursor resets to the first page in the same render,
 * so the list effect issues one request for the new filters instead of a
 * stale request with the previous cursor followed by a reset request.
 */
export function useCursorPaging(filterKey: string) {
  const [state, setState] = useState<CursorPagingState>(() => ({
    key: filterKey,
    cursors: [null],
    index: 0,
  }));
  const current: CursorPagingState = state.key === filterKey
    ? state
    : { key: filterKey, cursors: [null], index: 0 };
  const cursor = current.cursors[current.index] ?? null;

  const goNext = (nextCursor: string | null): void => {
    if (nextCursor === null) return;
    setState((previous) => {
      const base = previous.key === filterKey
        ? previous
        : { key: filterKey, cursors: [null], index: 0 };
      return {
        key: filterKey,
        cursors: [...base.cursors.slice(0, base.index + 1), nextCursor],
        index: base.index + 1,
      };
    });
  };

  const goPrevious = (): void => {
    setState((previous) => {
      const base = previous.key === filterKey
        ? previous
        : { key: filterKey, cursors: [null], index: 0 };
      return { ...base, index: Math.max(0, base.index - 1) };
    });
  };

  return {
    cursor,
    index: current.index,
    page: current.index + 1,
    canGoPrevious: current.index > 0,
    goNext,
    goPrevious,
  };
}
