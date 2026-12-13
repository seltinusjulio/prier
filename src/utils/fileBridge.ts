/**
 * Dual-mode file I/O bridge supporting both standard Web browsers and Tauri v2 Desktop (Windows Portable).
 * - In Web browsers: uses Blob downloads and <input type="file">.
 * - In Tauri desktop: uses native OS Save/Open dialogs via @tauri-apps/plugin-dialog & @tauri-apps/plugin-fs.
 */

export interface SaveTextFileOptions {
  defaultFileName: string;
  content: string;
  mimeType: string;
  filterName: string;
  extensions: string[];
}

export interface SaveBinaryFileOptions {
  defaultFileName: string;
  content: Uint8Array;
  mimeType: string;
  filterName: string;
  extensions: string[];
}

export interface OpenTextFileOptions {
  filterName: string;
  extensions: string[];
}

export function isTauriRuntime(): boolean {
  return typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
}

export function triggerBrowserDownload(fileName: string, content: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  a.click();
  URL.revokeObjectURL(url);
}

export function triggerBrowserBinaryDownload(
  fileName: string,
  content: Uint8Array,
  mimeType: string
): void {
  const blob = new Blob([new Uint8Array(content)], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  a.click();
  URL.revokeObjectURL(url);
}

export async function saveTextFile(options: SaveTextFileOptions): Promise<'saved' | 'cancelled'> {
  if (!isTauriRuntime()) {
    triggerBrowserDownload(options.defaultFileName, options.content, options.mimeType);
    return 'saved';
  }

  const [{ save }, { writeTextFile }] = await Promise.all([
    import('@tauri-apps/plugin-dialog'),
    import('@tauri-apps/plugin-fs'),
  ]);

  const targetPath = await save({
    defaultPath: options.defaultFileName,
    filters: [{ name: options.filterName, extensions: options.extensions }],
  });

  if (!targetPath) {
    return 'cancelled';
  }

  await writeTextFile(targetPath, options.content);
  return 'saved';
}

export async function saveBinaryFile(
  options: SaveBinaryFileOptions
): Promise<'saved' | 'cancelled'> {
  if (!isTauriRuntime()) {
    triggerBrowserBinaryDownload(options.defaultFileName, options.content, options.mimeType);
    return 'saved';
  }

  const [{ save }, { writeFile }] = await Promise.all([
    import('@tauri-apps/plugin-dialog'),
    import('@tauri-apps/plugin-fs'),
  ]);

  const targetPath = await save({
    defaultPath: options.defaultFileName,
    filters: [{ name: options.filterName, extensions: options.extensions }],
  });

  if (!targetPath) {
    return 'cancelled';
  }

  await writeFile(targetPath, options.content);
  return 'saved';
}

export async function openTextFile(
  options: OpenTextFileOptions
): Promise<{ name: string; content: string } | null> {
  if (!isTauriRuntime()) {
    return null;
  }

  const [{ open }, { readTextFile }] = await Promise.all([
    import('@tauri-apps/plugin-dialog'),
    import('@tauri-apps/plugin-fs'),
  ]);

  const selected = await open({
    multiple: false,
    directory: false,
    filters: [{ name: options.filterName, extensions: options.extensions }],
  });

  if (!selected || Array.isArray(selected)) {
    return null;
  }

  const content = await readTextFile(selected);
  const segments = selected.split(/[\\/]/);
  const name = segments[segments.length - 1] || 'project.prier';
  return { name, content };
}
