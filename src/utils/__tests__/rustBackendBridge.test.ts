import { describe, it, expect, afterEach, vi } from 'vitest';
import * as tauriCore from '@tauri-apps/api/core';
import * as tauriEvent from '@tauri-apps/api/event';
import * as tauriDialog from '@tauri-apps/plugin-dialog';
import {
  base64ToUint8Array,
  decodeMonoWav16ToFloat32,
  getNativeBackendInfo,
  invokeRustVocalDsp,
  invokeRustVocalWavToFile,
  invokeRustScanVoicebanks,
  invokeRustValidateCliExecutable,
  invokeRustRunCliVocalRender,
  invokeRustCancelCliVocalRender,
  listenCliRenderProgress,
  pickLocalCliExecutable,
  pickOutputWavPath,
  RustDspRenderRequest,
  CliRenderRequest,
  CliRenderProgressEvent,
} from '../rustBackendBridge';
import { encodeMonoPcmToWavBlob } from '../vocalQualityTest';

const SAMPLE_DSP_REQUEST: RustDspRenderRequest = {
  sampleRate: 22050,
  durationSeconds: 0.5,
  includeWavBase64: true,
  tracks: [
    {
      trackId: 'soprano',
      volume: 0.85,
      brightness: 0,
      genderShift: 0,
      vibratoDepth: 0.35,
      events: [
        {
          midiPitch: 64,
          startSec: 0,
          durationSec: 0.4,
          vowel: 'a',
          onsetConsonant: 'none',
          isMelisma: false,
        },
      ],
    },
  ],
};

const SAMPLE_CLI_REQUEST: CliRenderRequest = {
  engine: 'openutau',
  executablePath: 'C:\\OpenUtau\\OpenUtau.Core.exe',
  voicebankPath: 'C:\\voicebanks\\Sopran_ID',
  projectFileName: 'test.ustx',
  projectContent: 'name: test',
  outputFileName: 'out.wav',
};

describe('rustBackendBridge', () => {
  afterEach(() => {
    vi.clearAllMocks();
    vi.restoreAllMocks();
    delete (window as unknown as Record<string, unknown>).__TAURI_INTERNALS__;
  });

  it('decodes Base64 strings and 16-bit mono RIFF/WAV buffers accurately', async () => {
    expect(base64ToUint8Array('   ')).toEqual(new Uint8Array(0));
    expect(Array.from(base64ToUint8Array('UklGRg=='))).toEqual([82, 73, 70, 70]);

    // Too short buffer returns safe empty fallback
    const emptyDecoded = decodeMonoWav16ToFloat32(new Uint8Array(12));
    expect(emptyDecoded.samples.length).toBe(0);
    expect(emptyDecoded.sampleRate).toBe(22050);

    // Round-trip encoded 16-bit PCM WAV
    const input = new Float32Array([0, 0.5, -0.5, 0.9, -0.9]);
    const wavBlob = encodeMonoPcmToWavBlob(input, 44100);
    const wavBytes = new Uint8Array(await wavBlob.arrayBuffer());
    const decoded = decodeMonoWav16ToFloat32(wavBytes);

    expect(decoded.sampleRate).toBe(44100);
    expect(decoded.samples.length).toBe(input.length);
    for (let i = 0; i < input.length; i++) {
      expect(decoded.samples[i]).toBeCloseTo(input[i], 3);
    }
  });

  it('returns safe web fallbacks when Tauri runtime is not present', async () => {
    expect(await getNativeBackendInfo()).toBeNull();
    expect(await invokeRustVocalDsp(SAMPLE_DSP_REQUEST)).toBeNull();
    expect(await invokeRustVocalWavToFile(SAMPLE_DSP_REQUEST, 'C:/out.wav')).toBeNull();
    expect(await invokeRustScanVoicebanks('C:/voicebanks')).toBeNull();
    expect(await invokeRustValidateCliExecutable('C:/cli.exe')).toBeNull();
    expect(await invokeRustRunCliVocalRender(SAMPLE_CLI_REQUEST)).toBeNull();
    expect(await invokeRustCancelCliVocalRender()).toBe(false);
    expect(await pickLocalCliExecutable()).toBeNull();
    expect(await pickOutputWavPath('out.wav')).toBeNull();

    const unlisten = await listenCliRenderProgress(vi.fn());
    expect(typeof unlisten).toBe('function');
    expect(() => unlisten()).not.toThrow();
  });

  it('invokes all Rust Tauri IPC commands and handles desktop dialogs/events', async () => {
    (window as unknown as Record<string, unknown>).__TAURI_INTERNALS__ = {};
    const invokeMock = vi.mocked(tauriCore.invoke);
    const listenMock = vi.mocked(tauriEvent.listen);
    const openMock = vi.mocked(tauriDialog.open);
    const saveMock = vi.mocked(tauriDialog.save);

    // getNativeBackendInfo success & failure
    invokeMock.mockResolvedValueOnce({
      runtime: 'rust-tauri',
      version: '1.0.0',
      cpuThreads: 8,
      capabilities: ['dsp-formant-wav'],
    });
    const info = await getNativeBackendInfo();
    expect(info?.runtime).toBe('rust-tauri');
    expect(invokeMock).toHaveBeenCalledWith('get_native_backend_info', undefined);

    invokeMock.mockRejectedValueOnce(new Error('IPC error'));
    expect(await getNativeBackendInfo()).toBeNull();

    // DSP & file render commands
    invokeMock.mockResolvedValueOnce({ sampleRate: 22050, wavByteLength: 100 });
    await invokeRustVocalDsp(SAMPLE_DSP_REQUEST);
    expect(invokeMock).toHaveBeenCalledWith('render_vocal_dsp_native', {
      request: SAMPLE_DSP_REQUEST,
    });

    invokeMock.mockResolvedValueOnce({ sampleRate: 44100, savedPath: 'C:/out.wav' });
    await invokeRustVocalWavToFile(SAMPLE_DSP_REQUEST, 'C:/out.wav');
    expect(invokeMock).toHaveBeenCalledWith('render_vocal_wav_to_file', {
      request: SAMPLE_DSP_REQUEST,
      outputPath: 'C:/out.wav',
    });

    // Voicebank scanner
    invokeMock.mockResolvedValueOnce({ rootFolder: 'C:/vb', voicebanks: [], scanTimeMs: 4 });
    await invokeRustScanVoicebanks('C:/vb');
    expect(invokeMock).toHaveBeenCalledWith('scan_voicebanks_native', { rootDir: 'C:/vb' });

    // CLI validate, render, cancel
    invokeMock.mockResolvedValueOnce({ valid: true, canonicalPath: 'C:/cli.exe', detectedName: 'cli.exe', message: 'OK' });
    const check = await invokeRustValidateCliExecutable('C:/cli.exe');
    expect(check?.valid).toBe(true);

    invokeMock.mockResolvedValueOnce({ wavBase64: 'UklGRg==', fileName: 'out.wav', wavByteLength: 44, renderTimeMs: 50 });
    const renderRes = await invokeRustRunCliVocalRender(SAMPLE_CLI_REQUEST);
    expect(renderRes?.fileName).toBe('out.wav');

    invokeMock.mockResolvedValueOnce(true);
    expect(await invokeRustCancelCliVocalRender()).toBe(true);

    // Event listener forwarding + error fallback
    const received: CliRenderProgressEvent[] = [];
    const mockUnlisten = vi.fn();
    listenMock.mockImplementationOnce(async (_event, cb) => {
      cb({
        event: 'vocal-render-progress',
        id: 1,
        payload: { stage: 'rendering', progressPercent: 60, message: 'Rendering...' },
      });
      return mockUnlisten;
    });
    const unlisten = await listenCliRenderProgress((ev) => received.push(ev));
    expect(received).toHaveLength(1);
    expect(received[0].progressPercent).toBe(60);
    unlisten();
    expect(mockUnlisten).toHaveBeenCalledTimes(1);

    listenMock.mockRejectedValueOnce(new Error('listener failed'));
    const fallbackUnlisten = await listenCliRenderProgress(vi.fn());
    expect(() => fallbackUnlisten()).not.toThrow();

    // Native file pickers
    openMock.mockResolvedValueOnce('C:\\OpenUtau\\OpenUtau.Core.exe');
    expect(await pickLocalCliExecutable()).toBe('C:\\OpenUtau\\OpenUtau.Core.exe');

    openMock.mockResolvedValueOnce(null);
    expect(await pickLocalCliExecutable()).toBeNull();

    saveMock.mockResolvedValueOnce('C:\\Exports\\lagu.wav');
    expect(await pickOutputWavPath('lagu.wav')).toBe('C:\\Exports\\lagu.wav');

    saveMock.mockResolvedValueOnce(null);
    expect(await pickOutputWavPath('lagu.wav')).toBeNull();
  });
});
