/**
 * Bounded, user-triggered bulk writes over generated SDK operations.
 *
 * The owning CloudRouter contract does not publish bulk status/delete
 * operations yet, so the console loops the existing per-item update/delete
 * operations. These calls only run after an explicit operator action (never
 * during list rendering) and stay bounded so a large selection cannot flood
 * the backend with concurrent mutations.
 */
export interface BulkOperationFailure<T> {
  readonly item: T;
  readonly reason: unknown;
}

export interface BulkOperationResult<T> {
  readonly succeeded: readonly T[];
  readonly failed: readonly BulkOperationFailure<T>[];
}

export async function runBulkOperations<T>(
  items: readonly T[],
  operation: (item: T) => Promise<unknown>,
  concurrency = 4,
): Promise<BulkOperationResult<T>> {
  const succeeded: T[] = [];
  const failed: BulkOperationFailure<T>[] = [];
  const queue = [...items];
  let cursor = 0;
  const workerCount = Math.max(1, Math.min(concurrency, queue.length));
  const workers = Array.from({ length: workerCount }, async () => {
    for (;;) {
      const index = cursor;
      cursor += 1;
      if (index >= queue.length) return;
      const item = queue[index] as T;
      try {
        await operation(item);
        succeeded.push(item);
      } catch (reason) {
        failed.push({ item, reason });
      }
    }
  });
  await Promise.all(workers);
  return { succeeded, failed };
}

export interface BulkStatusChangeResult<T> extends BulkOperationResult<T> {
  /** Items whose status already matched the requested status and were left untouched. */
  readonly skipped: readonly T[];
}

/** Update only items whose current status differs from the requested status. */
export async function runBulkStatusChange<T>(
  items: readonly T[],
  targetStatus: 'active' | 'inactive',
  readStatus: (item: T) => 'active' | 'inactive',
  update: (item: T) => Promise<unknown>,
  concurrency = 4,
): Promise<BulkStatusChangeResult<T>> {
  const pending: T[] = [];
  const skipped: T[] = [];
  for (const item of items) {
    if (readStatus(item) === targetStatus) skipped.push(item);
    else pending.push(item);
  }
  const result = await runBulkOperations(pending, update, concurrency);
  return { ...result, skipped };
}
