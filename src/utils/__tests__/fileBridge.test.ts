import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import * as tauriDialog from '@tauri-apps/plugin-dialog';
import * as tauriFs from '@tauri-apps/plugin-fs';
import {
  isTauriRuntime,
  triggerBrowserDownload,
  triggerBrowserBinaryDownload,
  saveTextFile,
  saveBinaryFile,
  openTextFile,
} from '../fileBridge';

const saveMock = vi.mocked(tauriDialog.save);
const openMock = vi.mocked(tauriDialog.open);
const writeTextFileMock = vi.mocked(tauriFs.writeTextFile);
const writeFileMock = vi.mocked(tauriFs.writeFile);
const readTextFileMock = vi.mocked(tauriFs.readTextFile);

describe('fileBridge (Web + Tauri dual-mode)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    delete (window as unknown as Record<string, unknown>).__TAURI_INTERNALS__;
  });

  afterEach(() => {
    delete (window as unknown as Record<string, unknown>).__TAURI_INTERNALS__;
    vi.restoreAllMocks();
  });

  it('detects browser runtime and downloads text and binary files via Blob anchor', async () => {
    expect(isTauriRuntime()).toBe(false);
    const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});

    triggerBrowserDownload('lagu.prier', '{}', 'application/json');
    expect(clickSpy).toHaveBeenCalledTimes(1);

    const status = await saveTextFile({
      defaultFileName: 'lagu.musicxml',
      content: '<score-partwise/>',
      mimeType: 'application/xml',
      filterName: 'MusicXML',
      extensions: ['musicxml'],
    });
    expect(status).toBe('saved');
    expect(clickSpy).toHaveBeenCalledTimes(2);

    const pdfBytes = new Uint8Array([0x25, 0x50, 0x44, 0x46]);
    triggerBrowserBinaryDownload('lagu.pdf', pdfBytes, 'application/pdf');
    expect(clickSpy).toHaveBeenCalledTimes(3);

    const binaryStatus = await saveBinaryFile({
      defaultFileName: 'lagu_a4.pdf',
      content: pdfBytes,
      mimeType: 'application/pdf',
      filterName: 'PDF',
      extensions: ['pdf'],
    });
    expect(binaryStatus).toBe('saved');
    expect(clickSpy).toHaveBeenCalledTimes(4);

    const opened = await openTextFile({
      filterName: 'MusicXML',
      extensions: ['musicxml'],
    });
    expect(opened).toBeNull();
  });

  it('uses Tauri dialog and fs plugins when running inside Tauri desktop', async () => {
    (window as unknown as Record<string, unknown>).__TAURI_INTERNALS__ = {};
    expect(isTauriRuntime()).toBe(true);

    // Save cancelled
    saveMock.mockResolvedValueOnce(null);
    const cancelled = await saveTextFile({
      defaultFileName: 'lagu.prier',
      content: '{"ok":true}',
      mimeType: 'application/json',
      filterName: 'Prier',
      extensions: ['prier'],
    });
    expect(cancelled).toBe('cancelled');
    expect(writeTextFileMock).not.toHaveBeenCalled();

    // Save confirmed
    saveMock.mockResolvedValueOnce('C:\\Users\\Demo\\Documents\\lagu.prier');
    writeTextFileMock.mockResolvedValueOnce(undefined);
    const saved = await saveTextFile({
      defaultFileName: 'lagu.prier',
      content: '{"ok":true}',
      mimeType: 'application/json',
      filterName: 'Prier',
      extensions: ['prier'],
    });
    expect(saved).toBe('saved');
    expect(writeTextFileMock).toHaveBeenCalledWith(
      'C:\\Users\\Demo\\Documents\\lagu.prier',
      '{"ok":true}'
    );

    // Save binary cancelled
    const pdfBytes = new Uint8Array([0x25, 0x50, 0x44, 0x46]);
    saveMock.mockResolvedValueOnce(null);
    const pdfCancelled = await saveBinaryFile({
      defaultFileName: 'lagu.pdf',
      content: pdfBytes,
      mimeType: 'application/pdf',
      filterName: 'PDF',
      extensions: ['pdf'],
    });
    expect(pdfCancelled).toBe('cancelled');
    expect(writeFileMock).not.toHaveBeenCalled();

    // Save binary confirmed
    saveMock.mockResolvedValueOnce('C:\\Users\\Demo\\Documents\\lagu.pdf');
    writeFileMock.mockResolvedValueOnce(undefined);
    const pdfSaved = await saveBinaryFile({
      defaultFileName: 'lagu.pdf',
      content: pdfBytes,
      mimeType: 'application/pdf',
      filterName: 'PDF',
      extensions: ['pdf'],
    });
    expect(pdfSaved).toBe('saved');
    expect(writeFileMock).toHaveBeenCalledWith(
      'C:\\Users\\Demo\\Documents\\lagu.pdf',
      pdfBytes
    );

    // Open cancelled
    openMock.mockResolvedValueOnce(null);
    const openCancelled = await openTextFile({
      filterName: 'Prier',
      extensions: ['prier'],
    });
    expect(openCancelled).toBeNull();

    // Open confirmed (Windows path backslash)
    openMock.mockResolvedValueOnce('C:\\Scores\\indonesia_raya.prier');
    readTextFileMock.mockResolvedValueOnce('{"title":"Indonesia Raya"}');
    const opened = await openTextFile({
      filterName: 'Prier',
      extensions: ['prier'],
    });
    expect(opened).toEqual({
      name: 'indonesia_raya.prier',
      content: '{"title":"Indonesia Raya"}',
    });
  });
});
