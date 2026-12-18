/**
 * Stable idempotency keys for idempotent seat commands. Generated locally once per
 * dialog attempt and reused on retry; they identify a command, not a record.
 */
export function createSeatRequestKey(prefix: string): string {
  const uuid = typeof globalThis.crypto !== 'undefined' && typeof globalThis.crypto.randomUUID === 'function'
    ? globalThis.crypto.randomUUID()
    : undefined;
  const suffix = uuid ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
  return `${prefix}-${suffix}`.slice(0, 128);
}
