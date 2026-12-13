import { isTauriRuntime } from './fileBridge';

export interface NativeBackendInfo {
  runtime: 'rust-tauri';
  version: string;
  cpuThreads: number;
  capabilities: string[];
}

export interface RustRenderNoteEvent {
  midiPitch: number;
  startSec: number;
  durationSec: number;
  vowel: string;
  secondaryVowel?: string;
  onsetConsonant: string;
  isMelisma: boolean;
}

export interface RustRenderTrackPayload {
  trackId: string;
  volume: number;
  brightness: number;
  genderShift: number;
  vibratoDepth: number;
  events: RustRenderNoteEvent[];
}

export interface RustDspRenderRequest {
  sampleRate: number;
  durationSeconds: number;
  tracks: RustRenderTrackPayload[];
  includeWavBase64: boolean;
}

export interface RustDspRenderResponse {
  sampleRate: number;
  durationSeconds: number;
  voiceCount: number;
  eventCount: number;
  peakAmplitude: number;
  peakDb: number;
  rmsDb: number;
  clippedSamples: number;
  nonFiniteSamples: number;
  renderTimeMs: number;
  wavByteLength: number;
  waveformPeaks: number[];
  wavBase64: string | null;
  savedPath: string | null;
}

export interface RustVoicebankInfo {
  id: string;
  name: string;
  path: string;
  hasAcousticModel: boolean;
  hasVocoder: boolean;
  status: 'ready' | 'missing-vocoder' | 'incomplete';
  totalBytes: number;
  fileCount: number;
  sha256: string;
}

export interface RustVoicebankScanResponse {
  rootFolder: string;
  voicebanks: RustVoicebankInfo[];
  scanTimeMs: number;
}

export type CliEngineKind = 'openutau' | 'diffsinger';

export interface CliExecutableCheck {
  valid: boolean;
  canonicalPath: string | null;
  detectedName: string | null;
  message: string;
}

export interface CliRenderRequest {
  engine: CliEngineKind;
  executablePath: string;
  voicebankPath: string | null;
  projectFileName: string;
  projectContent: string;
  outputFileName: string;
}

export interface CliRenderProgressEvent {
  stage: 'preparing' | 'rendering' | 'loading-audio' | 'completed' | 'cancelled' | 'error';
  progressPercent: number;
  message: string;
}

export interface CliRenderResult {
  wavBase64: string;
  fileName: string;
  wavByteLength: number;
  renderTimeMs: number;
}

/**
 * Decodes a standard Base64 string into a Uint8Array without external dependencies.
 */
export function base64ToUint8Array(base64: string): Uint8Array {
  const clean = base64.replace(/\s+/g, '');
  if (!clean) return new Uint8Array(0);
  const binary = atob(clean);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

/**
 * Extracts mono Float32 PCM samples from a 16-bit PCM RIFF/WAV byte buffer
 * for immediate in-memory preview playback.
 */
export function decodeMonoWav16ToFloat32(wavBytes: Uint8Array): {
  samples: Float32Array;
  sampleRate: number;
} {
  if (wavBytes.byteLength < 44) {
    return { samples: new Float32Array(0), sampleRate: 22050 };
  }
  const view = new DataView(wavBytes.buffer, wavBytes.byteOffset, wavBytes.byteLength);
  const sampleRate = view.getUint32(24, true) || 22050;
  const dataByteLen = Math.min(view.getUint32(40, true), wavBytes.byteLength - 44);
  const sampleCount = Math.floor(dataByteLen / 2);
  const samples = new Float32Array(sampleCount);

  for (let i = 0; i < sampleCount; i++) {
    const int16 = view.getInt16(44 + i * 2, true);
    samples[i] = int16 < 0 ? int16 / 32768 : int16 / 32767;
  }

  return { samples, sampleRate };
}

async function invokeTauriCommand<T>(
  command: string,
  args?: Record<string, unknown>
): Promise<T | null> {
  if (!isTauriRuntime()) {
    return null;
  }
  const { invoke } = await import('@tauri-apps/api/core');
  return invoke<T>(command, args);
}

export async function getNativeBackendInfo(): Promise<NativeBackendInfo | null> {
  if (!isTauriRuntime()) return null;
  try {
    return await invokeTauriCommand<NativeBackendInfo>('get_native_backend_info');
  } catch {
    return null;
  }
}

export async function invokeRustVocalDsp(
  request: RustDspRenderRequest
): Promise<RustDspRenderResponse | null> {
  return invokeTauriCommand<RustDspRenderResponse>('render_vocal_dsp_native', { request });
}

export async function invokeRustVocalWavToFile(
  request: RustDspRenderRequest,
  outputPath: string
): Promise<RustDspRenderResponse | null> {
  return invokeTauriCommand<RustDspRenderResponse>('render_vocal_wav_to_file', {
    request,
    outputPath,
  });
}

export async function invokeRustScanVoicebanks(
  rootDir: string
): Promise<RustVoicebankScanResponse | null> {
  return invokeTauriCommand<RustVoicebankScanResponse>('scan_voicebanks_native', { rootDir });
}

export async function invokeRustValidateCliExecutable(
  executablePath: string
): Promise<CliExecutableCheck | null> {
  return invokeTauriCommand<CliExecutableCheck>('validate_cli_executable', { executablePath });
}

export async function invokeRustRunCliVocalRender(
  request: CliRenderRequest
): Promise<CliRenderResult | null> {
  return invokeTauriCommand<CliRenderResult>('run_cli_vocal_render', { request });
}

export async function invokeRustCancelCliVocalRender(): Promise<boolean> {
  const result = await invokeTauriCommand<boolean>('cancel_cli_vocal_render');
  return Boolean(result);
}

export async function listenCliRenderProgress(
  handler: (event: CliRenderProgressEvent) => void
): Promise<() => void> {
  if (!isTauriRuntime()) {
    return () => {};
  }
  try {
    const { listen } = await import('@tauri-apps/api/event');
    const unlisten = await listen<CliRenderProgressEvent>('vocal-render-progress', (ev) => {
      handler(ev.payload);
    });
    return unlisten;
  } catch {
    return () => {};
  }
}

export async function pickLocalCliExecutable(): Promise<string | null> {
  if (!isTauriRuntime()) return null;
  const { open } = await import('@tauri-apps/plugin-dialog');
  const selected = await open({
    multiple: false,
    directory: false,
    title: 'Pilih Berkas Eksekusi OpenUTAU / DiffSinger CLI',
  });
  if (!selected || Array.isArray(selected)) {
    return null;
  }
  return selected;
}

export async function pickOutputWavPath(defaultFileName: string): Promise<string | null> {
  if (!isTauriRuntime()) return null;
  const { save } = await import('@tauri-apps/plugin-dialog');
  const selected = await save({
    defaultPath: defaultFileName,
    filters: [{ name: 'WAV Audio (16-bit PCM)', extensions: ['wav'] }],
  });
  return selected || null;
}
