/**
 * Minimal stored-method ZIP writer/reader shared by the archive import
 * flows (skills, plugins). A picked folder is compressed client-side into
 * one `.zip` that then goes through the same upload path as a picked ZIP;
 * stored (uncompressed) entries keep the writer dependency-free, and the
 * reader walks the central directory to list entry names for the pre-upload
 * manifest/entrypoint presence check and can inflate one small declared entry
 * (SKILL.md / plugin manifest) for client-side metadata.
 */

export interface ZipEntryInput {
  readonly name: string;
  readonly data: ArrayBuffer;
  readonly modifiedAt?: number;
}

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let index = 0; index < 256; index += 1) {
    let value = index;
    for (let bit = 0; bit < 8; bit += 1) {
      value = (value & 1) !== 0 ? 0xedb88320 ^ (value >>> 1) : value >>> 1;
    }
    table[index] = value >>> 0;
  }
  return table;
})();

function crc32(data: Uint8Array): number {
  let crc = 0xffffffff;
  for (const byte of data) {
    crc = (CRC_TABLE[(crc ^ byte) & 0xff] ?? 0) ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function dosDateTime(modifiedAt: number): { readonly date: number; readonly time: number } {
  const date = new Date(modifiedAt);
  const year = Math.max(1980, Math.min(2107, date.getFullYear()));
  const dosDate = ((year - 1980) << 9) | ((date.getMonth() + 1) << 5) | date.getDate();
  const dosTime = (date.getHours() << 11) | (date.getMinutes() << 5) | Math.floor(date.getSeconds() / 2);
  return { date: dosDate, time: dosTime };
}

/** Packs entries into a stored-method ZIP archive (UTF-8 names, no compression). */
export function createStoredZipArchive(entries: readonly ZipEntryInput[]): Blob {
  const encoder = new TextEncoder();
  const parts: Uint8Array<ArrayBuffer>[] = [];
  const central: Uint8Array<ArrayBuffer>[] = [];
  let offset = 0;
  for (const entry of entries) {
    const nameBytes = encoder.encode(entry.name);
    const data = new Uint8Array(entry.data);
    const crc = crc32(data);
    const { date, time } = dosDateTime(entry.modifiedAt ?? Date.now());
    const local = new DataView(new ArrayBuffer(30));
    local.setUint32(0, 0x04034b50, true);
    local.setUint16(4, 20, true);
    local.setUint16(6, 0x0800, true);
    local.setUint16(8, 0, true);
    local.setUint16(10, time, true);
    local.setUint16(12, date, true);
    local.setUint32(14, crc, true);
    local.setUint32(18, data.byteLength, true);
    local.setUint32(22, data.byteLength, true);
    local.setUint16(26, nameBytes.byteLength, true);
    parts.push(new Uint8Array(local.buffer), nameBytes, data);

    const header = new DataView(new ArrayBuffer(46));
    header.setUint32(0, 0x02014b50, true);
    header.setUint16(4, 20, true);
    header.setUint16(6, 20, true);
    header.setUint16(8, 0x0800, true);
    header.setUint16(10, 0, true);
    header.setUint16(12, time, true);
    header.setUint16(14, date, true);
    header.setUint32(16, crc, true);
    header.setUint32(20, data.byteLength, true);
    header.setUint32(24, data.byteLength, true);
    header.setUint16(28, nameBytes.byteLength, true);
    header.setUint32(42, offset, true);
    central.push(new Uint8Array(header.buffer), nameBytes);

    offset += 30 + nameBytes.byteLength + data.byteLength;
  }
  const centralSize = central.reduce((sum, part) => sum + part.byteLength, 0);
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true);
  end.setUint16(8, entries.length, true);
  end.setUint16(10, entries.length, true);
  end.setUint32(12, centralSize, true);
  end.setUint32(16, offset, true);
  return new Blob([...parts, ...central, new Uint8Array(end.buffer)], { type: 'application/zip' });
}

/**
 * Lists entry names from the ZIP central directory without decompressing
 * anything. Throws when the bytes are not a readable ZIP archive.
 */
export function listZipEntryNames(data: ArrayBuffer): readonly string[] {
  const view = new DataView(data);
  if (data.byteLength < 22) throw new Error('Archive is too small to be a ZIP file.');
  let endOffset = -1;
  for (let index = data.byteLength - 22; index >= 0; index -= 1) {
    if (view.getUint32(index, true) === 0x06054b50) {
      endOffset = index;
      break;
    }
  }
  if (endOffset < 0) throw new Error('ZIP end-of-central-directory record not found.');
  const count = view.getUint16(endOffset + 10, true);
  const centralOffset = view.getUint32(endOffset + 16, true);
  const decoder = new TextDecoder();
  const names: string[] = [];
  let cursor = centralOffset;
  for (let index = 0; index < count; index += 1) {
    if (cursor + 46 > data.byteLength || view.getUint32(cursor, true) !== 0x02014b50) {
      throw new Error('Corrupt ZIP central directory.');
    }
    const nameLength = view.getUint16(cursor + 28, true);
    const extraLength = view.getUint16(cursor + 30, true);
    const commentLength = view.getUint16(cursor + 32, true);
    names.push(decoder.decode(new Uint8Array(data, cursor + 46, nameLength)));
    cursor += 46 + nameLength + extraLength + commentLength;
  }
  return names;
}

/**
 * Finds the first entry with the given basename at the archive root or
 * inside one top-level folder (the layouts folder/ZIP picks produce).
 */
export function findZipEntryByBasename(names: readonly string[], basename: string): string | null {
  const wanted = basename.toLowerCase();
  for (const name of names) {
    const normalized = name.replaceAll('\\', '/');
    const segments = normalized.split('/').filter((segment) => segment.length > 0);
    const last = segments[segments.length - 1] ?? '';
    if (last.toLowerCase() === wanted && segments.length <= 2) return name;
  }
  return null;
}

/** Upper bound of one entry inflated for metadata, mirroring the owning modules. */
const MAX_METADATA_ENTRY_BYTES = 256 * 1024;

async function inflateRawEntry(bytes: Uint8Array): Promise<Uint8Array> {
  if (typeof DecompressionStream === 'undefined') {
    throw new Error('This browser cannot decompress ZIP entries.');
  }
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const reader = new Blob([copy.buffer]).stream()
    .pipeThrough(new DecompressionStream('deflate-raw'))
    .getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > MAX_METADATA_ENTRY_BYTES) {
      await reader.cancel();
      throw new Error('The ZIP entry exceeds the metadata size limit.');
    }
    chunks.push(value);
  }
  const inflated = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    inflated.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return inflated;
}

/**
 * Reads one small entry (declared size at most 256 KiB) from a ZIP archive.
 * Stored entries are returned as-is; deflate entries are inflated with the
 * browser's native DecompressionStream. Throws when the entry is missing,
 * the archive is corrupt, the compression method is unsupported, or the
 * declared size exceeds the metadata budget.
 */
export async function readZipEntryBytes(data: ArrayBuffer, entryName: string): Promise<Uint8Array> {
  const view = new DataView(data);
  const bytes = new Uint8Array(data);
  if (data.byteLength < 22) throw new Error('Archive is too small to be a ZIP file.');
  let endOffset = -1;
  for (let index = data.byteLength - 22; index >= 0; index -= 1) {
    if (view.getUint32(index, true) === 0x06054b50) {
      endOffset = index;
      break;
    }
  }
  if (endOffset < 0) throw new Error('ZIP end-of-central-directory record not found.');
  const count = view.getUint16(endOffset + 10, true);
  const centralOffset = view.getUint32(endOffset + 16, true);
  const decoder = new TextDecoder();
  let cursor = centralOffset;
  for (let index = 0; index < count; index += 1) {
    if (cursor + 46 > data.byteLength || view.getUint32(cursor, true) !== 0x02014b50) {
      throw new Error('Corrupt ZIP central directory.');
    }
    const method = view.getUint16(cursor + 10, true);
    const compressedSize = view.getUint32(cursor + 20, true);
    const uncompressedSize = view.getUint32(cursor + 24, true);
    const nameLength = view.getUint16(cursor + 28, true);
    const extraLength = view.getUint16(cursor + 30, true);
    const commentLength = view.getUint16(cursor + 32, true);
    const localOffset = view.getUint32(cursor + 42, true);
    const name = decoder.decode(new Uint8Array(data, cursor + 46, nameLength));
    cursor += 46 + nameLength + extraLength + commentLength;
    if (name.replaceAll('\\', '/') !== entryName.replaceAll('\\', '/')) continue;
    if (uncompressedSize > MAX_METADATA_ENTRY_BYTES) {
      throw new Error('The ZIP entry exceeds the metadata size limit.');
    }
    if (localOffset + 30 > data.byteLength || view.getUint32(localOffset, true) !== 0x04034b50) {
      throw new Error('Corrupt ZIP local file header.');
    }
    const localNameLength = view.getUint16(localOffset + 26, true);
    const localExtraLength = view.getUint16(localOffset + 28, true);
    const dataStart = localOffset + 30 + localNameLength + localExtraLength;
    const dataEnd = dataStart + compressedSize;
    if (dataEnd > data.byteLength) throw new Error('Truncated ZIP entry data.');
    const compressed = bytes.subarray(dataStart, dataEnd);
    if (method === 0) {
      if (compressedSize > MAX_METADATA_ENTRY_BYTES) {
        throw new Error('The ZIP entry exceeds the metadata size limit.');
      }
      return compressed.slice();
    }
    if (method === 8) return inflateRawEntry(compressed);
    throw new Error(`Unsupported ZIP compression method ${method}.`);
  }
  throw new Error(`ZIP entry not found: ${entryName}`);
}
