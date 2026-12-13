import { ScoreData } from '../types/music';
import { validateAndSanitizeScore } from './scoreValidator';

export const PRIER_FILE_FORMAT = 'prier-score' as const;
export const CURRENT_PRIER_SCHEMA_VERSION = 1;
export const CURRENT_APP_VERSION = '1.0.0';
export const MIN_COMPATIBLE_APP_VERSION = '1.0.0';

export interface PrierIntegrityBlock {
  algorithm: 'sha256';
  digest: string;
}

export interface PrierMigrationRecord {
  fromVersion: number;
  toVersion: number;
  migratedAt: string;
  appVersion: string;
  summary: string;
}

export interface PrierMigrationStep {
  fromVersion: number;
  toVersion: number;
  summary: string;
  migrate: (payload: Record<string, unknown>) => Record<string, unknown>;
}

export interface PrierPreservedFields {
  envelopeUnknown: Record<string, unknown>;
  extensions: Record<string, unknown>;
  scoreUnknown: Record<string, unknown>;
  metadataUnknown: Record<string, unknown>;
  trackUnknownById: Record<string, Record<string, unknown>>;
  measureUnknownById: Record<string, Record<string, unknown>>;
  noteUnknownById: Record<string, Record<string, unknown>>;
}

export interface PrierCompatibilityContext {
  sourceSchemaVersion: number;
  sourceAppVersion: string | null;
  createdAt: string;
  openedFromNewerSchema: boolean;
  openedWithChecksumWarning: boolean;
  migrationHistory: PrierMigrationRecord[];
  preservedFields: PrierPreservedFields;
  unknownFieldPaths: string[];
}

export interface PrierFileEnvelope {
  format: typeof PRIER_FILE_FORMAT;
  schemaVersion: number;
  minCompatibleAppVersion: string;
  appVersion: string;
  createdAt: string;
  updatedAt: string;
  integrity: PrierIntegrityBlock;
  migrationHistory: PrierMigrationRecord[];
  score: ScoreData;
  extensions: Record<string, unknown>;
  [extraKey: string]: unknown;
}

export type PrierFileInspectionStatus =
  | 'current'
  | 'needs-upgrade'
  | 'newer-schema'
  | 'checksum-mismatch'
  | 'invalid';

export interface PrierFileInspectionResult {
  status: PrierFileInspectionStatus;
  fileName: string;
  sourceSchemaVersion: number | null;
  targetSchemaVersion: number;
  sourceAppVersion: string | null;
  minCompatibleAppVersion: string | null;
  plannedMigrations: Array<{
    fromVersion: number;
    toVersion: number;
    summary: string;
  }>;
  unknownFieldPaths: string[];
  checksumStatus: 'valid' | 'mismatch' | 'absent';
  expectedDigest?: string;
  actualDigest?: string;
  scoreTitle?: string;
  errorMessage?: string;
  rawParsed?: Record<string, unknown>;
}

export interface PrierAppliedImportResult {
  score: ScoreData;
  compatibility: PrierCompatibilityContext;
  upgradedFromVersion: number | null;
}

const KNOWN_ENVELOPE_KEYS = new Set<string>([
  'format',
  'schemaVersion',
  'minCompatibleAppVersion',
  'appVersion',
  'createdAt',
  'updatedAt',
  'integrity',
  'migrationHistory',
  'score',
  'extensions',
]);

const KNOWN_SCORE_KEYS = new Set<string>(['metadata', 'tracks', 'chords', 'slurTies']);

const KNOWN_METADATA_KEYS = new Set<string>([
  'title',
  'subtitle',
  'composer',
  'arranger',
  'lyricist',
  'keyRoot',
  'keyMode',
  'timeSignature',
  'bpm',
  'tempoMarking',
  'typographyPreset',
  'fontSize',
  'lineSpacing',
  'showChords',
  'chordNotationStyle',
  'aesthetics',
  'vocalConfig',
]);

const KNOWN_TRACK_KEYS = new Set<string>([
  'id',
  'name',
  'shortName',
  'clef',
  'color',
  'volume',
  'muted',
  'solo',
  'measures',
]);

const KNOWN_MEASURE_KEYS = new Set<string>([
  'id',
  'measureNumber',
  'notes',
  'barlineType',
  'timeSignature',
  'rehearsalMark',
]);

const KNOWN_NOTE_KEYS = new Set<string>([
  'id',
  'numeral',
  'octave',
  'accidental',
  'duration',
  'offset',
  'midiPitch',
  'isExtensionDot',
  'tieStart',
  'tieEnd',
  'slurStart',
  'slurEnd',
  'syllable',
  'isMelismaEnd',
  'dynamic',
  'breathMark',
]);

// ============================================================================
// Pure Offline Synchronous SHA-256 (FIPS 180-4) & Canonical JSON Serialization
// ============================================================================

const SHA256_K = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
]);

function encodeUtf8Bytes(input: string): Uint8Array {
  if (typeof TextEncoder !== 'undefined') {
    return new TextEncoder().encode(input);
  }
  const bytes: number[] = [];
  for (let i = 0; i < input.length; i++) {
    const code = input.charCodeAt(i);
    if (code < 0x80) {
      bytes.push(code);
    } else if (code < 0x800) {
      bytes.push(0xc0 | (code >> 6), 0x80 | (code & 0x3f));
    } else {
      bytes.push(0xe0 | (code >> 12), 0x80 | ((code >> 6) & 0x3f), 0x80 | (code & 0x3f));
    }
  }
  return new Uint8Array(bytes);
}

/**
 * Deterministic, synchronous, 100% offline SHA-256 hex digest (FIPS 180-4).
 */
export function computeSha256Hex(input: string): string {
  const data = encodeUtf8Bytes(input);
  const bitLen = data.length * 8;
  const paddedLen = Math.ceil((data.length + 9) / 64) * 64;
  const padded = new Uint8Array(paddedLen);
  padded.set(data);
  padded[data.length] = 0x80;

  const view = new DataView(padded.buffer);
  const highBits = Math.floor(bitLen / 0x100000000);
  const lowBits = bitLen >>> 0;
  view.setUint32(paddedLen - 8, highBits, false);
  view.setUint32(paddedLen - 4, lowBits, false);

  let h0 = 0x6a09e667;
  let h1 = 0xbb67ae85;
  let h2 = 0x3c6ef372;
  let h3 = 0xa54ff53a;
  let h4 = 0x510e527f;
  let h5 = 0x9b05688c;
  let h6 = 0x1f83d9ab;
  let h7 = 0x5be0cd19;

  const w = new Uint32Array(64);

  for (let offset = 0; offset < paddedLen; offset += 64) {
    for (let i = 0; i < 16; i++) {
      w[i] = view.getUint32(offset + i * 4, false);
    }
    for (let i = 16; i < 64; i++) {
      const s0 = ((w[i - 15] >>> 7) | (w[i - 15] << 25)) ^ ((w[i - 15] >>> 18) | (w[i - 15] << 14)) ^ (w[i - 15] >>> 3);
      const s1 = ((w[i - 2] >>> 17) | (w[i - 2] << 15)) ^ ((w[i - 2] >>> 19) | (w[i - 2] << 13)) ^ (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
    }

    let a = h0;
    let b = h1;
    let c = h2;
    let d = h3;
    let e = h4;
    let f = h5;
    let g = h6;
    let h = h7;

    for (let i = 0; i < 64; i++) {
      const S1 = ((e >>> 6) | (e << 26)) ^ ((e >>> 11) | (e << 21)) ^ ((e >>> 25) | (e << 7));
      const ch = (e & f) ^ (~e & g);
      const temp1 = (h + S1 + ch + SHA256_K[i] + w[i]) >>> 0;
      const S0 = ((a >>> 2) | (a << 30)) ^ ((a >>> 13) | (a << 19)) ^ ((a >>> 22) | (a << 10));
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (S0 + maj) >>> 0;

      h = g;
      g = f;
      f = e;
      e = (d + temp1) >>> 0;
      d = c;
      c = b;
      b = a;
      a = (temp1 + temp2) >>> 0;
    }

    h0 = (h0 + a) >>> 0;
    h1 = (h1 + b) >>> 0;
    h2 = (h2 + c) >>> 0;
    h3 = (h3 + d) >>> 0;
    h4 = (h4 + e) >>> 0;
    h5 = (h5 + f) >>> 0;
    h6 = (h6 + g) >>> 0;
    h7 = (h7 + h) >>> 0;
  }

  return [h0, h1, h2, h3, h4, h5, h6, h7]
    .map((n) => n.toString(16).padStart(8, '0'))
    .join('');
}

/**
 * Produces deterministic JSON with lexicographically sorted object keys so checksums
 * remain stable regardless of key insertion order or pretty-print indentation.
 */
export function canonicalStringify(value: unknown): string {
  if (value === null || typeof value !== 'object') {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map((item) => (item === undefined ? 'null' : canonicalStringify(item))).join(',')}]`;
  }
  const obj = value as Record<string, unknown>;
  const keys = Object.keys(obj)
    .filter((k) => obj[k] !== undefined)
    .sort();
  const entries = keys.map((k) => `${JSON.stringify(k)}:${canonicalStringify(obj[k])}`);
  return `{${entries.join(',')}}`;
}

export function computePrierPayloadDigest(
  score: unknown,
  extensions: Record<string, unknown> = {}
): string {
  return computeSha256Hex(canonicalStringify({ score, extensions }));
}

// ============================================================================
// Preserved Unknown Fields Helpers (Forward Compatibility)
// ============================================================================

export function createEmptyPreservedFields(): PrierPreservedFields {
  return {
    envelopeUnknown: {},
    extensions: {},
    scoreUnknown: {},
    metadataUnknown: {},
    trackUnknownById: {},
    measureUnknownById: {},
    noteUnknownById: {},
  };
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === 'object' && !Array.isArray(value));
}

function deepClone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function pickUnknownKeys(
  obj: Record<string, unknown>,
  knownKeys: Set<string>
): Record<string, unknown> {
  const unknown: Record<string, unknown> = {};
  for (const key of Object.keys(obj)) {
    if (!knownKeys.has(key) && obj[key] !== undefined) {
      unknown[key] = deepClone(obj[key]);
    }
  }
  return unknown;
}

export function extractPreservedFields(
  rawEnvelope: Record<string, unknown>,
  rawScore: Record<string, unknown>
): { preserved: PrierPreservedFields; paths: string[] } {
  const preserved = createEmptyPreservedFields();
  const paths: string[] = [];

  if (rawEnvelope.format === PRIER_FILE_FORMAT) {
    preserved.envelopeUnknown = pickUnknownKeys(rawEnvelope, KNOWN_ENVELOPE_KEYS);
    for (const k of Object.keys(preserved.envelopeUnknown)) {
      paths.push(k);
    }

    if (isPlainObject(rawEnvelope.extensions)) {
      preserved.extensions = deepClone(rawEnvelope.extensions);
      for (const k of Object.keys(preserved.extensions)) {
        if (!k.startsWith('__prier')) {
          paths.push(`extensions.${k}`);
        }
      }
    }
  }

  preserved.scoreUnknown = pickUnknownKeys(rawScore, KNOWN_SCORE_KEYS);
  for (const k of Object.keys(preserved.scoreUnknown)) {
    paths.push(`score.${k}`);
  }

  if (isPlainObject(rawScore.metadata)) {
    preserved.metadataUnknown = pickUnknownKeys(rawScore.metadata, KNOWN_METADATA_KEYS);
    for (const k of Object.keys(preserved.metadataUnknown)) {
      paths.push(`metadata.${k}`);
    }
  }

  if (Array.isArray(rawScore.tracks)) {
    rawScore.tracks.forEach((rawTrack, tIdx) => {
      if (!isPlainObject(rawTrack)) return;
      const trackId =
        typeof rawTrack.id === 'string' && rawTrack.id.trim().length > 0
          ? rawTrack.id.trim()
          : `track_${tIdx + 1}`;
      const trackUnknown = pickUnknownKeys(rawTrack, KNOWN_TRACK_KEYS);
      if (Object.keys(trackUnknown).length > 0) {
        preserved.trackUnknownById[trackId] = trackUnknown;
        for (const k of Object.keys(trackUnknown)) {
          paths.push(`tracks[${trackId}].${k}`);
        }
      }

      if (Array.isArray(rawTrack.measures)) {
        rawTrack.measures.forEach((rawMeasure, mIdx) => {
          if (!isPlainObject(rawMeasure)) return;
          const measureId =
            typeof rawMeasure.id === 'string' && rawMeasure.id.trim().length > 0
              ? rawMeasure.id.trim()
              : `${trackId}_m${mIdx + 1}`;
          const measureUnknown = pickUnknownKeys(rawMeasure, KNOWN_MEASURE_KEYS);
          if (Object.keys(measureUnknown).length > 0) {
            preserved.measureUnknownById[measureId] = measureUnknown;
            for (const k of Object.keys(measureUnknown)) {
              paths.push(`measures[${measureId}].${k}`);
            }
          }

          if (Array.isArray(rawMeasure.notes)) {
            rawMeasure.notes.forEach((rawNote, nIdx) => {
              if (!isPlainObject(rawNote)) return;
              const noteId =
                typeof rawNote.id === 'string' && rawNote.id.trim().length > 0
                  ? rawNote.id.trim()
                  : `${trackId}_m${mIdx + 1}_n${nIdx + 1}`;
              const noteUnknown = pickUnknownKeys(rawNote, KNOWN_NOTE_KEYS);
              if (Object.keys(noteUnknown).length > 0) {
                preserved.noteUnknownById[noteId] = noteUnknown;
                for (const k of Object.keys(noteUnknown)) {
                  paths.push(`notes[${noteId}].${k}`);
                }
              }
            });
          }
        });
      }
    });
  }

  return { preserved, paths };
}

function mergeNonDestructive(
  base: Record<string, unknown>,
  unknownFields?: Record<string, unknown>
): Record<string, unknown> {
  if (!unknownFields || Object.keys(unknownFields).length === 0) return base;
  const merged: Record<string, unknown> = { ...base };
  for (const [k, v] of Object.entries(unknownFields)) {
    if (!(k in merged)) {
      merged[k] = deepClone(v);
    }
  }
  return merged;
}

// ============================================================================
// Sequential Schema Migration Pipeline (v0 -> v1 -> vN)
// ============================================================================

const LEGACY_BARLINE_UPGRADE: Record<string, string> = {
  'repeat-start': 'repeat-left',
  'repeat-end': 'repeat-right',
};

function migrateV0RawScoreToV1Envelope(raw: Record<string, unknown>): Record<string, unknown> {
  const scoreCopy = deepClone(raw);

  // Normalize legacy barline names from pre-envelope files
  if (Array.isArray(scoreCopy.tracks)) {
    scoreCopy.tracks.forEach((track) => {
      if (!isPlainObject(track) || !Array.isArray(track.measures)) return;
      track.measures.forEach((measure) => {
        if (!isPlainObject(measure)) return;
        if (typeof measure.barlineType === 'string' && LEGACY_BARLINE_UPGRADE[measure.barlineType]) {
          measure.barlineType = LEGACY_BARLINE_UPGRADE[measure.barlineType];
        }
      });
    });
  }

  return {
    format: PRIER_FILE_FORMAT,
    schemaVersion: 1,
    minCompatibleAppVersion: MIN_COMPATIBLE_APP_VERSION,
    appVersion: CURRENT_APP_VERSION,
    score: scoreCopy,
    extensions: {},
    migrationHistory: [],
  };
}

export const PRIER_MIGRATION_STEPS: PrierMigrationStep[] = [
  {
    fromVersion: 0,
    toVersion: 1,
    summary:
      'Membungkus partitur pra-amplop ke format Prier v1, menormalkan garis ulang (repeat-left/repeat-right), dan menambahkan sidik integritas SHA-256.',
    migrate: migrateV0RawScoreToV1Envelope,
  },
];

export function planMigrationSteps(
  fromVersion: number,
  targetVersion: number = CURRENT_PRIER_SCHEMA_VERSION,
  steps: PrierMigrationStep[] = PRIER_MIGRATION_STEPS
): PrierMigrationStep[] | null {
  if (fromVersion >= targetVersion) return [];
  const planned: PrierMigrationStep[] = [];
  let cursor = fromVersion;

  while (cursor < targetVersion) {
    const nextStep = steps.find((s) => s.fromVersion === cursor && s.toVersion > cursor);
    if (!nextStep) return null;
    planned.push(nextStep);
    cursor = nextStep.toVersion;
  }

  return cursor === targetVersion ? planned : null;
}

export function runMigrationChain(
  rawPayload: Record<string, unknown>,
  fromVersion: number,
  targetVersion: number = CURRENT_PRIER_SCHEMA_VERSION,
  steps: PrierMigrationStep[] = PRIER_MIGRATION_STEPS,
  nowIso: string = new Date().toISOString()
): { payload: Record<string, unknown>; appliedRecords: PrierMigrationRecord[] } {
  const planned = planMigrationSteps(fromVersion, targetVersion, steps);
  if (!planned) {
    throw new Error(
      `Jalur migrasi skema Prier dari v${fromVersion} ke v${targetVersion} tidak tersedia.`
    );
  }

  let current = deepClone(rawPayload);
  const appliedRecords: PrierMigrationRecord[] = [];

  for (const step of planned) {
    current = step.migrate(current);
    current.schemaVersion = step.toVersion;
    appliedRecords.push({
      fromVersion: step.fromVersion,
      toVersion: step.toVersion,
      migratedAt: nowIso,
      appVersion: CURRENT_APP_VERSION,
      summary: step.summary,
    });
  }

  return { payload: current, appliedRecords };
}

function parseMigrationHistory(raw: unknown): PrierMigrationRecord[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((entry): entry is Record<string, unknown> => isPlainObject(entry))
    .filter(
      (entry) =>
        typeof entry.fromVersion === 'number' &&
        typeof entry.toVersion === 'number' &&
        typeof entry.summary === 'string'
    )
    .map((entry) => ({
      fromVersion: entry.fromVersion as number,
      toVersion: entry.toVersion as number,
      migratedAt: typeof entry.migratedAt === 'string' ? entry.migratedAt : new Date().toISOString(),
      appVersion: typeof entry.appVersion === 'string' ? entry.appVersion : CURRENT_APP_VERSION,
      summary: entry.summary as string,
    }));
}

// ============================================================================
// Phase 1: Inspect .prier File (Non-Destructive Classification)
// ============================================================================

export function inspectPrierFile(
  fileName: string,
  content: string,
  options?: {
    targetSchemaVersion?: number;
    migrationSteps?: PrierMigrationStep[];
  }
): PrierFileInspectionResult {
  const targetSchemaVersion = options?.targetSchemaVersion ?? CURRENT_PRIER_SCHEMA_VERSION;
  const migrationSteps = options?.migrationSteps ?? PRIER_MIGRATION_STEPS;

  let parsedUnknown: unknown;
  try {
    parsedUnknown = JSON.parse(content);
  } catch {
    return {
      status: 'invalid',
      fileName,
      sourceSchemaVersion: null,
      targetSchemaVersion,
      sourceAppVersion: null,
      minCompatibleAppVersion: null,
      plannedMigrations: [],
      unknownFieldPaths: [],
      checksumStatus: 'absent',
      errorMessage: 'Format file proyek .prier tidak valid (bukan JSON yang dapat dibaca).',
    };
  }

  if (!isPlainObject(parsedUnknown)) {
    return {
      status: 'invalid',
      fileName,
      sourceSchemaVersion: null,
      targetSchemaVersion,
      sourceAppVersion: null,
      minCompatibleAppVersion: null,
      plannedMigrations: [],
      unknownFieldPaths: [],
      checksumStatus: 'absent',
      errorMessage: 'Format file proyek .prier tidak valid.',
    };
  }

  const parsed = parsedUnknown;

  // Reject unknown envelope format magic strings explicitly
  if ('format' in parsed && parsed.format !== PRIER_FILE_FORMAT) {
    return {
      status: 'invalid',
      fileName,
      sourceSchemaVersion: null,
      targetSchemaVersion,
      sourceAppVersion: null,
      minCompatibleAppVersion: null,
      plannedMigrations: [],
      unknownFieldPaths: [],
      checksumStatus: 'absent',
      errorMessage: `Berkas ini bukan proyek Prier yang dikenali (format: ${String(parsed.format)}).`,
    };
  }

  const isEnvelope = parsed.format === PRIER_FILE_FORMAT;

  // Case A: Legacy v0 raw unwrapped ScoreData
  if (!isEnvelope) {
    const validatedPreview = validateAndSanitizeScore(parsed);
    if (!validatedPreview) {
      return {
        status: 'invalid',
        fileName,
        sourceSchemaVersion: null,
        targetSchemaVersion,
        sourceAppVersion: null,
        minCompatibleAppVersion: null,
        plannedMigrations: [],
        unknownFieldPaths: [],
        checksumStatus: 'absent',
        errorMessage: 'Format file proyek .prier tidak valid.',
      };
    }

    const planned = planMigrationSteps(0, targetSchemaVersion, migrationSteps);
    if (!planned) {
      return {
        status: 'invalid',
        fileName,
        sourceSchemaVersion: 0,
        targetSchemaVersion,
        sourceAppVersion: null,
        minCompatibleAppVersion: null,
        plannedMigrations: [],
        unknownFieldPaths: [],
        checksumStatus: 'absent',
        errorMessage: `Jalur upgrade dari v0 ke v${targetSchemaVersion} tidak tersedia.`,
      };
    }

    const { paths } = extractPreservedFields(parsed, parsed);
    return {
      status: 'needs-upgrade',
      fileName,
      sourceSchemaVersion: 0,
      targetSchemaVersion,
      sourceAppVersion: null,
      minCompatibleAppVersion: null,
      plannedMigrations: planned.map((s) => ({
        fromVersion: s.fromVersion,
        toVersion: s.toVersion,
        summary: s.summary,
      })),
      unknownFieldPaths: paths,
      checksumStatus: 'absent',
      scoreTitle: validatedPreview.metadata.title,
      rawParsed: parsed,
    };
  }

  // Case B: Formal prier-score envelope
  const rawSchemaVersion = parsed.schemaVersion;
  if (typeof rawSchemaVersion !== 'number' || !Number.isInteger(rawSchemaVersion) || rawSchemaVersion < 1) {
    return {
      status: 'invalid',
      fileName,
      sourceSchemaVersion: null,
      targetSchemaVersion,
      sourceAppVersion: typeof parsed.appVersion === 'string' ? parsed.appVersion : null,
      minCompatibleAppVersion:
        typeof parsed.minCompatibleAppVersion === 'string' ? parsed.minCompatibleAppVersion : null,
      plannedMigrations: [],
      unknownFieldPaths: [],
      checksumStatus: 'absent',
      errorMessage: 'Nomor versi skema (schemaVersion) pada berkas .prier tidak valid.',
    };
  }

  if (!isPlainObject(parsed.score)) {
    return {
      status: 'invalid',
      fileName,
      sourceSchemaVersion: rawSchemaVersion,
      targetSchemaVersion,
      sourceAppVersion: typeof parsed.appVersion === 'string' ? parsed.appVersion : null,
      minCompatibleAppVersion:
        typeof parsed.minCompatibleAppVersion === 'string' ? parsed.minCompatibleAppVersion : null,
      plannedMigrations: [],
      unknownFieldPaths: [],
      checksumStatus: 'absent',
      errorMessage: 'Data partitur di dalam berkas .prier hilang atau rusak.',
    };
  }

  const rawScore = parsed.score;
  const rawExtensions = isPlainObject(parsed.extensions) ? parsed.extensions : {};

  // Verify SHA-256 integrity if present
  let checksumStatus: 'valid' | 'mismatch' | 'absent' = 'absent';
  let expectedDigest: string | undefined;
  let actualDigest: string | undefined;

  if (isPlainObject(parsed.integrity) && parsed.integrity.algorithm === 'sha256' && typeof parsed.integrity.digest === 'string') {
    expectedDigest = parsed.integrity.digest.toLowerCase();
    actualDigest = computePrierPayloadDigest(rawScore, rawExtensions);
    checksumStatus = expectedDigest === actualDigest ? 'valid' : 'mismatch';
  }

  const sourceAppVersion = typeof parsed.appVersion === 'string' ? parsed.appVersion : null;
  const minCompatibleAppVersion =
    typeof parsed.minCompatibleAppVersion === 'string' ? parsed.minCompatibleAppVersion : null;

  // Validate score recoverability (for older schemas, dry-run migration before checking)
  let previewScoreObj: Record<string, unknown> = rawScore;
  let plannedMigrations: Array<{ fromVersion: number; toVersion: number; summary: string }> = [];

  if (rawSchemaVersion < targetSchemaVersion) {
    const planned = planMigrationSteps(rawSchemaVersion, targetSchemaVersion, migrationSteps);
    if (!planned) {
      return {
        status: 'invalid',
        fileName,
        sourceSchemaVersion: rawSchemaVersion,
        targetSchemaVersion,
        sourceAppVersion,
        minCompatibleAppVersion,
        plannedMigrations: [],
        unknownFieldPaths: [],
        checksumStatus,
        expectedDigest,
        actualDigest,
        errorMessage: `Jalur migrasi skema Prier dari v${rawSchemaVersion} ke v${targetSchemaVersion} tidak ditemukan.`,
      };
    }
    plannedMigrations = planned.map((s) => ({
      fromVersion: s.fromVersion,
      toVersion: s.toVersion,
      summary: s.summary,
    }));
    const migratedPreview = runMigrationChain(parsed, rawSchemaVersion, targetSchemaVersion, migrationSteps);
    if (isPlainObject(migratedPreview.payload.score)) {
      previewScoreObj = migratedPreview.payload.score;
    }
  }

  const validatedPreview = validateAndSanitizeScore(previewScoreObj);
  if (!validatedPreview) {
    return {
      status: 'invalid',
      fileName,
      sourceSchemaVersion: rawSchemaVersion,
      targetSchemaVersion,
      sourceAppVersion,
      minCompatibleAppVersion,
      plannedMigrations,
      unknownFieldPaths: [],
      checksumStatus,
      expectedDigest,
      actualDigest,
      errorMessage: 'Struktur partitur di dalam berkas .prier tidak dapat dipulihkan.',
    };
  }

  const { paths } = extractPreservedFields(parsed, rawScore);

  let status: PrierFileInspectionStatus = 'current';
  if (rawSchemaVersion > targetSchemaVersion) {
    status = 'newer-schema';
  } else if (rawSchemaVersion < targetSchemaVersion) {
    status = 'needs-upgrade';
  } else if (checksumStatus === 'mismatch') {
    status = 'checksum-mismatch';
  }

  return {
    status,
    fileName,
    sourceSchemaVersion: rawSchemaVersion,
    targetSchemaVersion,
    sourceAppVersion,
    minCompatibleAppVersion,
    plannedMigrations,
    unknownFieldPaths: paths,
    checksumStatus,
    expectedDigest,
    actualDigest,
    scoreTitle: validatedPreview.metadata.title,
    rawParsed: parsed,
  };
}

// ============================================================================
// Phase 2: Apply Approved Migration / Forward-Compat Safe Open
// ============================================================================

export function applyPrierFileImport(
  inspection: PrierFileInspectionResult,
  options?: {
    migrationSteps?: PrierMigrationStep[];
    nowIso?: string;
  }
): PrierAppliedImportResult | null {
  if (inspection.status === 'invalid' || !inspection.rawParsed || inspection.sourceSchemaVersion === null) {
    return null;
  }

  const nowIso = options?.nowIso ?? new Date().toISOString();
  const migrationSteps = options?.migrationSteps ?? PRIER_MIGRATION_STEPS;
  const sourceVersion = inspection.sourceSchemaVersion;
  const targetVersion = inspection.targetSchemaVersion;

  let workingEnvelope = deepClone(inspection.rawParsed);
  let newlyAppliedRecords: PrierMigrationRecord[] = [];
  let upgradedFromVersion: number | null = null;

  if (sourceVersion < targetVersion) {
    const migrated = runMigrationChain(workingEnvelope, sourceVersion, targetVersion, migrationSteps, nowIso);
    workingEnvelope = migrated.payload;
    newlyAppliedRecords = migrated.appliedRecords;
    upgradedFromVersion = sourceVersion;
  }

  const rawScore = isPlainObject(workingEnvelope.score) ? workingEnvelope.score : workingEnvelope;
  const validatedScore = validateAndSanitizeScore(rawScore);
  if (!validatedScore) return null;

  const { preserved, paths } = extractPreservedFields(workingEnvelope, rawScore);
  const existingHistory = parseMigrationHistory(workingEnvelope.migrationHistory);
  const createdAt =
    typeof workingEnvelope.createdAt === 'string' && workingEnvelope.createdAt.trim().length > 0
      ? workingEnvelope.createdAt
      : nowIso;

  const compatibility: PrierCompatibilityContext = {
    sourceSchemaVersion: sourceVersion,
    sourceAppVersion: inspection.sourceAppVersion,
    createdAt,
    openedFromNewerSchema: sourceVersion > targetVersion,
    openedWithChecksumWarning: inspection.checksumStatus === 'mismatch',
    migrationHistory: [...existingHistory, ...newlyAppliedRecords],
    preservedFields: preserved,
    unknownFieldPaths: paths,
  };

  return {
    score: validatedScore,
    compatibility,
    upgradedFromVersion,
  };
}

// ============================================================================
// Phase 3: Serialize .prier Envelope v1 with SHA-256 & Foreign Field Preservation
// ============================================================================

export function serializePrierFile(
  score: ScoreData,
  compatibility?: PrierCompatibilityContext | null,
  options?: {
    nowIso?: string;
    appVersion?: string;
    schemaVersion?: number;
  }
): string {
  const nowIso = options?.nowIso ?? new Date().toISOString();
  const appVersion = options?.appVersion ?? CURRENT_APP_VERSION;
  const schemaVersion = options?.schemaVersion ?? CURRENT_PRIER_SCHEMA_VERSION;
  const preserved = compatibility?.preservedFields ?? createEmptyPreservedFields();

  // Re-attach preserved foreign fields non-destructively at every level
  const serializedTracks = score.tracks.map((track) => {
    const serializedMeasures = track.measures.map((measure) => {
      const serializedNotes = measure.notes.map((note) =>
        mergeNonDestructive(note as unknown as Record<string, unknown>, preserved.noteUnknownById[note.id])
      );
      const baseMeasure = {
        ...(measure as unknown as Record<string, unknown>),
        notes: serializedNotes,
      };
      return mergeNonDestructive(baseMeasure, preserved.measureUnknownById[measure.id]);
    });

    const baseTrack = {
      ...(track as unknown as Record<string, unknown>),
      measures: serializedMeasures,
    };
    return mergeNonDestructive(baseTrack, preserved.trackUnknownById[track.id]);
  });

  const serializedMetadata = mergeNonDestructive(
    score.metadata as unknown as Record<string, unknown>,
    preserved.metadataUnknown
  );

  const baseScore: Record<string, unknown> = {
    ...(score as unknown as Record<string, unknown>),
    metadata: serializedMetadata,
    tracks: serializedTracks,
  };

  const mergedScore = mergeNonDestructive(baseScore, preserved.scoreUnknown) as unknown as ScoreData;

  const extensions: Record<string, unknown> = deepClone(preserved.extensions);
  if (compatibility?.openedFromNewerSchema) {
    extensions.__prierForwardCompatOrigin = {
      sourceSchemaVersion: compatibility.sourceSchemaVersion,
      sourceAppVersion: compatibility.sourceAppVersion,
      preservedAt: nowIso,
    };
  }

  const digest = computePrierPayloadDigest(mergedScore, extensions);

  const envelopeBase: PrierFileEnvelope = {
    format: PRIER_FILE_FORMAT,
    schemaVersion,
    minCompatibleAppVersion: MIN_COMPATIBLE_APP_VERSION,
    appVersion,
    createdAt: compatibility?.createdAt || nowIso,
    updatedAt: nowIso,
    integrity: {
      algorithm: 'sha256',
      digest,
    },
    migrationHistory: compatibility?.migrationHistory ? deepClone(compatibility.migrationHistory) : [],
    score: mergedScore,
    extensions,
  };

  const finalEnvelope = mergeNonDestructive(
    envelopeBase as unknown as Record<string, unknown>,
    preserved.envelopeUnknown
  );

  return JSON.stringify(finalEnvelope, null, 2);
}

export function createDefaultCompatibilityContext(nowIso: string = new Date().toISOString()): PrierCompatibilityContext {
  return {
    sourceSchemaVersion: CURRENT_PRIER_SCHEMA_VERSION,
    sourceAppVersion: CURRENT_APP_VERSION,
    createdAt: nowIso,
    openedFromNewerSchema: false,
    openedWithChecksumWarning: false,
    migrationHistory: [],
    preservedFields: createEmptyPreservedFields(),
    unknownFieldPaths: [],
  };
}
