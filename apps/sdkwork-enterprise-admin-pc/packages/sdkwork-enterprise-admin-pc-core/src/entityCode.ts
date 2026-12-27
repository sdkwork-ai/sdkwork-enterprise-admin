/** Options for minting an operator-invisible entity code from a display name. */
export interface EntityCodeOptions {
  /** Literal prefix kept at the front of the code, for example `skill.` or `team-`. */
  readonly prefix?: string;
  /** Fallback token when the display name carries no Latin slug characters. */
  readonly fallback?: string;
  /** Longest name-derived token kept before the random suffix. */
  readonly maxBaseLength?: number;
  /** Hex characters of random entropy appended after the name token. */
  readonly suffixLength?: number;
  /** Separator between the name token and the random suffix. */
  readonly separator?: string;
}

const DEFAULT_FALLBACK = 'item';
const DEFAULT_MAX_BASE_LENGTH = 32;
const DEFAULT_SUFFIX_LENGTH = 16;
const DEFAULT_SEPARATOR = '-';

function trimSeparators(value: string, separator: string): string {
  let start = 0;
  let end = value.length;
  while (start < end && value[start] === separator) start += 1;
  while (end > start && value[end - 1] === separator) end -= 1;
  return value.slice(start, end);
}

function randomHex(length: number): string {
  const byteLength = Math.ceil(length / 2);
  const bytes = new Uint8Array(byteLength);
  const cryptoApi = globalThis.crypto;
  if (cryptoApi !== undefined && typeof cryptoApi.getRandomValues === 'function') {
    cryptoApi.getRandomValues(bytes);
  } else {
    for (let index = 0; index < byteLength; index += 1) {
      bytes[index] = Math.floor(Math.random() * 256);
    }
  }
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('').slice(0, length);
}

/** Lowercase name token safe for entity keys; never empty and always letter-led. */
export function entityCodeBase(source: string, options: EntityCodeOptions = {}): string {
  const fallback = (options.fallback ?? DEFAULT_FALLBACK).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || DEFAULT_FALLBACK;
  const separator = options.separator ?? DEFAULT_SEPARATOR;
  const maxBaseLength = Math.max(1, options.maxBaseLength ?? DEFAULT_MAX_BASE_LENGTH);
  const slug = trimSeparators(
    source
      .normalize('NFKD')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, separator),
    separator,
  );
  const joined = slug.length === 0
    ? fallback
    : /^[a-z]/u.test(slug)
      ? slug
      : `${fallback}${separator}${slug}`;
  return trimSeparators(joined.slice(0, maxBaseLength), separator) || fallback;
}

/**
 * Generates a stable-looking, opaque entity code from an operator-facing name:
 * `<prefix><name-token><separator><hex suffix>`.
 *
 * The random suffix keeps same-named entities distinct; callers that write
 * through an upsert API additionally check the returned code against the live
 * entity list before dispatch.
 */
export function generateEntityCode(source: string, options: EntityCodeOptions = {}): string {
  const separator = options.separator ?? DEFAULT_SEPARATOR;
  const prefix = options.prefix ?? '';
  const suffixLength = Math.max(4, options.suffixLength ?? DEFAULT_SUFFIX_LENGTH);
  const base = entityCodeBase(source, { ...options, separator });
  return `${prefix}${base}${separator}${randomHex(suffixLength)}`;
}

/** Generates a code that is not present in the supplied live-code collection. */
export function generateUniqueEntityCode(
  source: string,
  existing: ReadonlySet<string> | readonly string[] | undefined,
  options: EntityCodeOptions = {},
): string {
  const taken = existing === undefined
    ? undefined
    : existing instanceof Set
      ? existing
      : new Set(existing);
  for (let attempt = 0; attempt < 16; attempt += 1) {
    const code = generateEntityCode(source, options);
    if (taken === undefined || !taken.has(code)) return code;
  }
  throw new Error('Unable to generate a unique entity code.');
}
