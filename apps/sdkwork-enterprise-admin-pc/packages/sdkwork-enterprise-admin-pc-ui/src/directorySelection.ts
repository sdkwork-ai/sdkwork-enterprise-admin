/**
 * Browser directory picking shared by the archive import dialogs.
 *
 * `showDirectoryPicker()` (File System Access API) returns a directory handle
 * whose entries can be read without a textual path; Chromium / Edge expose it
 * on secure origins. Browsers without the API (or contexts that reject it,
 * such as cross-origin iframes) fall back to the caller's webkitdirectory input.
 */

/** One file read from a browser-picked directory; `path` starts with the selected folder name. */
export interface PickedDirectoryFile {
  readonly file: File;
  readonly path: string;
}

interface DirectoryEntryLike {
  readonly kind: 'file' | 'directory';
  readonly name: string;
}

interface FileHandleLike extends DirectoryEntryLike {
  readonly kind: 'file';
  getFile(): Promise<File>;
}

interface DirectoryHandleLike extends DirectoryEntryLike {
  readonly kind: 'directory';
  values(): AsyncIterable<DirectoryEntryLike | FileHandleLike>;
}

type ShowDirectoryPicker = (options?: {
  readonly mode?: 'read' | 'readwrite';
}) => Promise<DirectoryHandleLike>;

/** Returns the browser `showDirectoryPicker` function bound to `window`, or null when unsupported. */
export function getBrowserDirectoryPicker(): ShowDirectoryPicker | null {
  if (typeof window === 'undefined') return null;
  const picker = (window as Window & { readonly showDirectoryPicker?: unknown }).showDirectoryPicker;
  return typeof picker === 'function' ? (picker as ShowDirectoryPicker).bind(window) : null;
}

async function collectDirectoryHandle(
  handle: DirectoryHandleLike,
  prefix: string,
  out: PickedDirectoryFile[],
): Promise<void> {
  for await (const entry of handle.values()) {
    const path = `${prefix}/${entry.name}`;
    if (entry.kind === 'file') {
      out.push({ file: await (entry as FileHandleLike).getFile(), path });
    } else if (entry.kind === 'directory') {
      await collectDirectoryHandle(entry as DirectoryHandleLike, path, out);
    }
  }
}

/**
 * Opens the browser directory picker and reads every file recursively.
 * Returns null when the browser has no directory picker so callers can use
 * their webkitdirectory input as fallback. Cancellation rejects with the
 * DOMException AbortError from the picker.
 */
export async function pickDirectoryFilesWithBrowser(): Promise<readonly PickedDirectoryFile[] | null> {
  const picker = getBrowserDirectoryPicker();
  if (picker === null) return null;
  const handle = await picker({ mode: 'read' });
  const out: PickedDirectoryFile[] = [];
  await collectDirectoryHandle(handle, handle.name, out);
  return out;
}
