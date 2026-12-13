import { describe, it, expect, afterEach, vi } from 'vitest';
import * as tauriCore from '@tauri-apps/api/core';
import * as tauriDialog from '@tauri-apps/plugin-dialog';
import * as tauriFs from '@tauri-apps/plugin-fs';
import {
  VOICEBANK_REGISTRY_KEY,
  CLI_RENDER_CONFIG_KEY,
  MAX_HUMAN_AUDIO_BYTES,
  loadVoicebankRegistry,
  saveVoicebankRegistry,
  loadCliRenderConfig,
  saveCliRenderConfig,
  formatBytesCompact,
  formatShortSha256,
  validateHumanAudioFile,
  inspectVoicebankEntries,
  scanLocalVoicebanksFolder,
} from '../voicebankBridge';

describe('voicebankBridge', () => {
  afterEach(() => {
    vi.clearAllMocks();
    vi.restoreAllMocks();
    window.localStorage.clear();
    delete (window as unknown as Record<string, unknown>).__TAURI_INTERNALS__;
  });

  it('inspects voicebank directory files into ready, missing-vocoder, or incomplete status', () => {
    const ready = inspectVoicebankEntries('Nusantara_Sopran', 'C:/voicebanks/Nusantara_Sopran', [
      'dsconfig.yaml',
      'acoustic.onnx',
      'nsf_hifigan.onnx',
    ]);
    expect(ready.status).toBe('ready');
    expect(ready.hasAcousticModel).toBe(true);
    expect(ready.hasVocoder).toBe(true);

    const noVocoder = inspectVoicebankEntries('Alto_ID', 'C:/voicebanks/Alto_ID', [
      'dsconfig.yaml',
      'acoustic.onnx',
    ]);
    expect(noVocoder.status).toBe('missing-vocoder');

    const empty = inspectVoicebankEntries('EmptyDir', 'C:/voicebanks/EmptyDir', ['readme.txt']);
    expect(empty.status).toBe('incomplete');
    expect(empty.hasAcousticModel).toBe(false);
  });

  it('formats voicebank byte sizes and SHA-256 digests cleanly', () => {
    expect(formatBytesCompact(undefined)).toBe('—');
    expect(formatBytesCompact(0)).toBe('—');
    expect(formatBytesCompact(512)).toBe('512 B');
    expect(formatBytesCompact(2048)).toBe('2.0 KB');
    expect(formatBytesCompact(5 * 1024 * 1024)).toBe('5.0 MB');
    expect(formatBytesCompact(1.5 * 1024 * 1024 * 1024)).toBe('1.50 GB');

    expect(formatShortSha256(undefined)).toBe('');
    expect(formatShortSha256('short')).toBe('');
    expect(
      formatShortSha256('abcdef1234567890abcdef1234567890abcdef1234567890abcdef1234569999')
    ).toBe('abcdef12…9999');
  });

  it('saves and loads CLI render configuration safely', () => {
    expect(loadCliRenderConfig()).toEqual({
      engine: 'openutau',
      executablePath: '',
      selectedVoicebankPath: '',
    });

    expect(
      saveCliRenderConfig({
        engine: 'diffsinger',
        executablePath: 'C:\\DiffSinger\\diffsinger-cli.exe',
        selectedVoicebankPath: 'C:\\voicebanks\\Sopran_ID',
      })
    ).toBe(true);

    expect(loadCliRenderConfig()).toEqual({
      engine: 'diffsinger',
      executablePath: 'C:\\DiffSinger\\diffsinger-cli.exe',
      selectedVoicebankPath: 'C:\\voicebanks\\Sopran_ID',
    });

    window.localStorage.setItem(CLI_RENDER_CONFIG_KEY, '{broken');
    expect(loadCliRenderConfig().engine).toBe('openutau');

    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('QuotaExceeded');
    });
    expect(
      saveCliRenderConfig({ engine: 'openutau', executablePath: '', selectedVoicebankPath: '' })
    ).toBe(false);
  });

  it('validates imported human vocal audio file extensions and size limits', () => {
    expect(validateHumanAudioFile({ name: 'choir_render.wav', size: 1024 * 500 })).toBeNull();
    expect(validateHumanAudioFile({ name: 'soprano.FLAC', size: 2048 })).toBeNull();

    expect(validateHumanAudioFile({ name: 'notes.txt', size: 100 })).toContain(
      'Format audio tidak didukung'
    );
    expect(
      validateHumanAudioFile({ name: 'huge.wav', size: MAX_HUMAN_AUDIO_BYTES + 1 })
    ).toContain('50 MB');
  });

  it('saves and loads voicebank registry safely and tolerates malformed storage', () => {
    const empty = loadVoicebankRegistry();
    expect(empty.voicebanks).toEqual([]);

    const saved = saveVoicebankRegistry({
      rootFolder: 'C:/voicebanks',
      voicebanks: [
        {
          id: 'vb1',
          name: 'Choir_Soprano',
          path: 'C:/voicebanks/Choir_Soprano',
          hasAcousticModel: true,
          hasVocoder: true,
          status: 'ready',
          totalBytes: 42_000_000,
          fileCount: 7,
          sha256: '1234567890abcdef1234567890abcdef1234567890abcdef1234567890abcdef',
        },
      ],
      lastScannedAt: '2026-11-28T00:00:00.000Z',
      scanTimeMs: 12,
      scanEngine: 'rust-native',
    });
    expect(saved).toBe(true);

    const loaded = loadVoicebankRegistry();
    expect(loaded.rootFolder).toBe('C:/voicebanks');
    expect(loaded.voicebanks).toHaveLength(1);
    expect(loaded.scanEngine).toBe('rust-native');
    expect(loaded.scanTimeMs).toBe(12);

    window.localStorage.setItem(VOICEBANK_REGISTRY_KEY, '{broken');
    expect(loadVoicebankRegistry().voicebanks).toEqual([]);

    window.localStorage.setItem(VOICEBANK_REGISTRY_KEY, JSON.stringify({ voicebanks: 'not-array' }));
    expect(loadVoicebankRegistry().voicebanks).toEqual([]);

    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('QuotaExceeded');
    });
    expect(saveVoicebankRegistry(loaded)).toBe(false);
  });

  it('returns null from scanLocalVoicebanksFolder in non-Tauri browser environments', async () => {
    expect(await scanLocalVoicebanksFolder()).toBeNull();
  });

  it('prefers native Rust voicebank scanner with SHA-256 verification when available', async () => {
    (window as unknown as Record<string, unknown>).__TAURI_INTERNALS__ = {};
    const openMock = vi.mocked(tauriDialog.open);
    const invokeMock = vi.mocked(tauriCore.invoke);

    openMock.mockResolvedValueOnce('C:/HarmoniNot/voicebanks');
    invokeMock.mockResolvedValueOnce({
      rootFolder: 'C:/HarmoniNot/voicebanks',
      scanTimeMs: 9,
      voicebanks: [
        {
          id: 'nusantara_sopran_26',
          name: 'Nusantara_Sopran',
          path: 'C:/HarmoniNot/voicebanks/Nusantara_Sopran',
          hasAcousticModel: true,
          hasVocoder: true,
          status: 'ready',
          totalBytes: 85_000_000,
          fileCount: 9,
          sha256: 'deadbeef12345678deadbeef12345678deadbeef12345678deadbeef12345678',
        },
      ],
    });

    const result = await scanLocalVoicebanksFolder();
    expect(result?.scanEngine).toBe('rust-native');
    expect(result?.scanTimeMs).toBe(9);
    expect(result?.voicebanks[0].sha256).toContain('deadbeef');
    expect(result?.voicebanks[0].totalBytes).toBe(85_000_000);
  });

  it('falls back to plugin-fs directory scan when Rust scanner is unavailable', async () => {
    (window as unknown as Record<string, unknown>).__TAURI_INTERNALS__ = {};
    const openMock = vi.mocked(tauriDialog.open);
    const invokeMock = vi.mocked(tauriCore.invoke);
    const readDirMock = vi.mocked(tauriFs.readDir);

    // 1. Cancelled folder picker
    openMock.mockResolvedValueOnce(null);
    expect(await scanLocalVoicebanksFolder()).toBeNull();

    // 2. Rust scanner throws -> falls back gracefully to plugin-fs
    openMock.mockResolvedValueOnce('C:/HarmoniNot/voicebanks');
    invokeMock.mockRejectedValueOnce(new Error('command not registered'));
    readDirMock.mockImplementation(async (dirPath: string | URL) => {
      const p = String(dirPath);
      if (p === 'C:/HarmoniNot/voicebanks') {
        return [
          { name: 'README.txt', isDirectory: false, isFile: true, isSymlink: false },
          { name: 'Nusantara_Sopran', isDirectory: true, isFile: false, isSymlink: false },
          { name: 'Latin_Alto', isDirectory: true, isFile: false, isSymlink: false },
          { name: 'Empty_Folder', isDirectory: true, isFile: false, isSymlink: false },
          { name: 'Locked_Folder', isDirectory: true, isFile: false, isSymlink: false },
        ];
      }
      if (p.endsWith('/Nusantara_Sopran')) {
        return [
          { name: 'dsconfig.yaml', isDirectory: false, isFile: true, isSymlink: false },
          { name: 'acoustic.onnx', isDirectory: false, isFile: true, isSymlink: false },
          { name: 'nsf_hifigan.onnx', isDirectory: false, isFile: true, isSymlink: false },
        ];
      }
      if (p.endsWith('/Latin_Alto')) {
        return [{ name: 'character.yaml', isDirectory: false, isFile: true, isSymlink: false }];
      }
      if (p.endsWith('/Empty_Folder')) {
        return [{ name: 'notes.txt', isDirectory: false, isFile: true, isSymlink: false }];
      }
      throw new Error('EACCES: Permission denied');
    });

    const result = await scanLocalVoicebanksFolder();
    expect(result).not.toBeNull();
    expect(result?.scanEngine).toBe('plugin-fs');
    expect(result?.rootFolder).toBe('C:/HarmoniNot/voicebanks');
    expect(result?.voicebanks).toHaveLength(2);
    expect(result?.voicebanks[0]).toMatchObject({
      name: 'Nusantara_Sopran',
      status: 'ready',
      hasAcousticModel: true,
      hasVocoder: true,
    });
    expect(result?.voicebanks[1]).toMatchObject({
      name: 'Latin_Alto',
      status: 'missing-vocoder',
      hasAcousticModel: true,
      hasVocoder: false,
    });

    // Persisted automatically to localStorage
    const persisted = loadVoicebankRegistry();
    expect(persisted.rootFolder).toBe('C:/HarmoniNot/voicebanks');
    expect(persisted.voicebanks).toHaveLength(2);
  });
});
