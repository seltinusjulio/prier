import { isTauriRuntime } from './fileBridge';
import { CliEngineKind, invokeRustScanVoicebanks } from './rustBackendBridge';

export const VOICEBANK_REGISTRY_KEY = 'harmoninot_voicebank_registry_v1';
export const CLI_RENDER_CONFIG_KEY = 'harmoninot_cli_render_config_v1';
export const MAX_HUMAN_AUDIO_BYTES = 50 * 1024 * 1024; // 50 MB max per imported WAV/audio stem

export interface LocalVoicebankInfo {
  id: string;
  name: string;
  path: string;
  hasAcousticModel: boolean;
  hasVocoder: boolean;
  status: 'ready' | 'missing-vocoder' | 'incomplete';
  totalBytes?: number;
  fileCount?: number;
  sha256?: string;
}

export interface VoicebankRegistryState {
  rootFolder: string | null;
  voicebanks: LocalVoicebankInfo[];
  lastScannedAt: string | null;
  scanTimeMs?: number;
  scanEngine?: 'rust-native' | 'plugin-fs';
}

export interface CliRenderConfig {
  engine: CliEngineKind;
  executablePath: string;
  selectedVoicebankPath: string;
}

export function loadVoicebankRegistry(): VoicebankRegistryState {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return { rootFolder: null, voicebanks: [], lastScannedAt: null };
    }
    const raw = window.localStorage.getItem(VOICEBANK_REGISTRY_KEY);
    if (!raw) return { rootFolder: null, voicebanks: [], lastScannedAt: null };
    const parsed = JSON.parse(raw) as Partial<VoicebankRegistryState>;
    if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.voicebanks)) {
      return { rootFolder: null, voicebanks: [], lastScannedAt: null };
    }
    return {
      rootFolder: typeof parsed.rootFolder === 'string' ? parsed.rootFolder : null,
      voicebanks: parsed.voicebanks.filter(
        (vb): vb is LocalVoicebankInfo =>
          Boolean(vb && typeof vb === 'object' && typeof vb.name === 'string' && typeof vb.path === 'string')
      ),
      lastScannedAt: typeof parsed.lastScannedAt === 'string' ? parsed.lastScannedAt : null,
      scanTimeMs: typeof parsed.scanTimeMs === 'number' ? parsed.scanTimeMs : undefined,
      scanEngine:
        parsed.scanEngine === 'rust-native' || parsed.scanEngine === 'plugin-fs'
          ? parsed.scanEngine
          : undefined,
    };
  } catch {
    return { rootFolder: null, voicebanks: [], lastScannedAt: null };
  }
}

export function saveVoicebankRegistry(state: VoicebankRegistryState): boolean {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return false;
    window.localStorage.setItem(VOICEBANK_REGISTRY_KEY, JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}

export function loadCliRenderConfig(): CliRenderConfig {
  const defaults: CliRenderConfig = {
    engine: 'openutau',
    executablePath: '',
    selectedVoicebankPath: '',
  };
  try {
    if (typeof window === 'undefined' || !window.localStorage) return defaults;
    const raw = window.localStorage.getItem(CLI_RENDER_CONFIG_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<CliRenderConfig>;
    return {
      engine: parsed.engine === 'diffsinger' ? 'diffsinger' : 'openutau',
      executablePath: typeof parsed.executablePath === 'string' ? parsed.executablePath : '',
      selectedVoicebankPath:
        typeof parsed.selectedVoicebankPath === 'string' ? parsed.selectedVoicebankPath : '',
    };
  } catch {
    return defaults;
  }
}

export function saveCliRenderConfig(config: CliRenderConfig): boolean {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return false;
    window.localStorage.setItem(CLI_RENDER_CONFIG_KEY, JSON.stringify(config));
    return true;
  } catch {
    return false;
  }
}

export function formatBytesCompact(bytes?: number): string {
  if (typeof bytes !== 'number' || !Number.isFinite(bytes) || bytes <= 0) return '—';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

export function formatShortSha256(sha256?: string): string {
  if (!sha256 || sha256.length < 12) return '';
  return `${sha256.slice(0, 8)}…${sha256.slice(-4)}`;
}

export function validateHumanAudioFile(file: { name: string; size: number }): string | null {
  if (file.size > MAX_HUMAN_AUDIO_BYTES) {
    return 'Ukuran berkas audio melebihi batas maksimum 50 MB.';
  }
  const lower = file.name.toLowerCase();
  if (!/\.(wav|mp3|ogg|flac|m4a)$/.test(lower)) {
    return 'Format audio tidak didukung. Gunakan berkas .wav, .mp3, .ogg, atau .flac.';
  }
  return null;
}

/**
 * Classifies a voicebank folder's file list into readiness status for DiffSinger ONNX inference.
 */
export function inspectVoicebankEntries(
  folderName: string,
  folderPath: string,
  fileNames: string[]
): LocalVoicebankInfo {
  const lowered = fileNames.map((f) => f.toLowerCase());
  const hasOnnx = lowered.some((f) => f.endsWith('.onnx'));
  const hasDsConfig = lowered.some(
    (f) => f === 'dsconfig.yaml' || f === 'dsmain.yaml' || f === 'character.yaml' || f === 'character.txt'
  );
  const hasAcousticModel = hasOnnx || hasDsConfig;
  const hasVocoder = lowered.some(
    (f) => f.includes('hifigan') || f.includes('vocoder') || f === 'dsvocoder' || f.endsWith('vocoder.onnx')
  );

  let status: LocalVoicebankInfo['status'] = 'incomplete';
  if (hasAcousticModel && hasVocoder) {
    status = 'ready';
  } else if (hasAcousticModel) {
    status = 'missing-vocoder';
  }

  return {
    id: `${folderName.toLowerCase().replace(/[^a-z0-9]+/g, '_')}_${folderPath.length}`,
    name: folderName,
    path: folderPath,
    hasAcousticModel,
    hasVocoder,
    status,
  };
}

/**
 * Opens a native folder picker in Tauri Desktop mode and scans subdirectories
 * for offline DiffSinger voicebanks via native Rust scanner (with SHA-256 verification),
 * falling back to plugin-fs if the Rust command is unavailable.
 */
export async function scanLocalVoicebanksFolder(): Promise<VoicebankRegistryState | null> {
  if (!isTauriRuntime()) {
    return null;
  }

  const { open } = await import('@tauri-apps/plugin-dialog');

  const selectedDir = await open({
    directory: true,
    multiple: false,
    title: 'Pilih Folder Paket Suara DiffSinger (voicebanks)',
  });

  if (!selectedDir || Array.isArray(selectedDir)) {
    return null;
  }

  // Prefer native Rust scanner for speed, deep inspection, total size, and SHA-256 integrity
  try {
    const rustScan = await invokeRustScanVoicebanks(selectedDir);
    if (rustScan) {
      const nextState: VoicebankRegistryState = {
        rootFolder: rustScan.rootFolder,
        voicebanks: rustScan.voicebanks,
        lastScannedAt: new Date().toISOString(),
        scanTimeMs: rustScan.scanTimeMs,
        scanEngine: 'rust-native',
      };
      saveVoicebankRegistry(nextState);
      return nextState;
    }
  } catch {
    // Fall back gracefully to plugin-fs directory scan
  }

  const { readDir } = await import('@tauri-apps/plugin-fs');
  const topEntries = await readDir(selectedDir);
  const voicebanks: LocalVoicebankInfo[] = [];

  for (const entry of topEntries) {
    if (!entry.isDirectory || !entry.name) continue;
    const subPath = `${selectedDir}/${entry.name}`;
    try {
      const subEntries = await readDir(subPath);
      const childNames = subEntries.map((e) => e.name || '').filter(Boolean);
      const info = inspectVoicebankEntries(entry.name, subPath, childNames);
      if (info.hasAcousticModel) {
        voicebanks.push(info);
      }
    } catch {
      // Skip unreadable subdirectories gracefully
    }
  }

  const nextState: VoicebankRegistryState = {
    rootFolder: selectedDir,
    voicebanks,
    lastScannedAt: new Date().toISOString(),
    scanEngine: 'plugin-fs',
  };
  saveVoicebankRegistry(nextState);
  return nextState;
}
