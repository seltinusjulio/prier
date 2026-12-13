import {
  AccidentalType,
  ChordItem,
  DynamicMarking,
  Measure,
  NoteItem,
  PitchClass,
  ScoreData,
  SlurTieArticulation,
  TypographyPreset,
  VoiceTrack,
} from '../types/music';
import { PITCH_CLASS_NAMES, notAngkaToMidi } from './musicTheory';

const VALID_KEYS = new Set<string>(PITCH_CLASS_NAMES);
const VALID_ACCIDENTALS = new Set<string>(['natural', 'sharp', 'flat']);
const VALID_PRESETS = new Set<string>([
  'classic-serif',
  'modern-sans',
  'vintage-choral',
  'heritage-typewriter',
  'nusantara-folkloric',
]);
const VALID_BARLINES = new Set<string>(['single', 'double', 'final', 'repeat-left', 'repeat-right']);
const LEGACY_BARLINE_MAP: Record<string, Measure['barlineType']> = {
  'repeat-start': 'repeat-left',
  'repeat-end': 'repeat-right',
};
const VALID_BEAT_TYPES = new Set<number>([2, 4, 8, 16]);
const VALID_DYNAMICS = new Set<string>(['pp', 'p', 'mp', 'mf', 'f', 'ff', 'sfz']);

function clampNumber(val: unknown, min: number, max: number, fallback: number): number {
  if (typeof val !== 'number' || !Number.isFinite(val)) return fallback;
  return Math.max(min, Math.min(max, val));
}

function asString(val: unknown, fallback: string): string {
  return typeof val === 'string' ? val : fallback;
}

function sanitizeNote(raw: unknown, keyRoot: PitchClass, fallbackId: string, fallbackOffset: number): NoteItem | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;

  const rawNum = typeof obj.numeral === 'number' && Number.isInteger(obj.numeral) ? obj.numeral : 0;
  const numeral = (rawNum >= 0 && rawNum <= 7 ? rawNum : 0) as NoteItem['numeral'];
  const octave = Math.round(clampNumber(obj.octave, -3, 3, 0));
  const accidental: AccidentalType =
    typeof obj.accidental === 'string' && VALID_ACCIDENTALS.has(obj.accidental)
      ? (obj.accidental as AccidentalType)
      : 'natural';
  const duration = clampNumber(obj.duration, 0.125, 8, 1);
  const offset = clampNumber(obj.offset, 0, 64, fallbackOffset);
  const isExtensionDot = Boolean(obj.isExtensionDot);

  const computedMidi = numeral === 0 ? 0 : notAngkaToMidi(numeral, octave, accidental, keyRoot);
  const midiPitch =
    numeral === 0
      ? 0
      : typeof obj.midiPitch === 'number' && Number.isFinite(obj.midiPitch) && obj.midiPitch >= 21 && obj.midiPitch <= 108
        ? Math.round(obj.midiPitch)
        : computedMidi;

  return {
    id: asString(obj.id, fallbackId) || fallbackId,
    numeral,
    octave,
    accidental,
    duration,
    offset,
    midiPitch,
    isExtensionDot: isExtensionDot || undefined,
    syllable: typeof obj.syllable === 'string' ? obj.syllable : undefined,
    isMelismaEnd: Boolean(obj.isMelismaEnd) || undefined,
    dynamic:
      typeof obj.dynamic === 'string' && VALID_DYNAMICS.has(obj.dynamic)
        ? (obj.dynamic as DynamicMarking)
        : undefined,
    breathMark: Boolean(obj.breathMark) || undefined,
    tieStart: Boolean(obj.tieStart) || undefined,
    tieEnd: Boolean(obj.tieEnd) || undefined,
    slurStart: Boolean(obj.slurStart) || undefined,
    slurEnd: Boolean(obj.slurEnd) || undefined,
  };
}

function sanitizeMeasure(raw: unknown, keyRoot: PitchClass, trackId: string, mIdx: number): Measure {
  const obj = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const rawNotes = Array.isArray(obj.notes) ? obj.notes : [];

  const notes: NoteItem[] = [];
  rawNotes.forEach((n, nIdx) => {
    const clean = sanitizeNote(n, keyRoot, `${trackId}_m${mIdx + 1}_n${nIdx + 1}`, nIdx);
    if (clean) notes.push(clean);
  });

  if (notes.length === 0) {
    notes.push({
      id: `${trackId}_m${mIdx + 1}_rest`,
      numeral: 0,
      octave: 0,
      accidental: 'natural',
      duration: 4,
      offset: 0,
      midiPitch: 0,
    });
  }

  const rawBarline = typeof obj.barlineType === 'string' ? obj.barlineType : '';
  const mappedBarline = LEGACY_BARLINE_MAP[rawBarline] || rawBarline;
  const barlineType = VALID_BARLINES.has(mappedBarline)
    ? (mappedBarline as Measure['barlineType'])
    : 'single';

  const rawMeasureTs =
    obj.timeSignature && typeof obj.timeSignature === 'object'
      ? (obj.timeSignature as Record<string, unknown>)
      : null;
  const measureTimeSignature = rawMeasureTs
    ? {
        beats: Math.round(clampNumber(rawMeasureTs.beats, 1, 12, 4)),
        beatType:
          typeof rawMeasureTs.beatType === 'number' && VALID_BEAT_TYPES.has(rawMeasureTs.beatType)
            ? rawMeasureTs.beatType
            : 4,
      }
    : undefined;

  const rehearsalMark =
    typeof obj.rehearsalMark === 'string' && obj.rehearsalMark.trim().length > 0
      ? obj.rehearsalMark.trim()
      : undefined;

  const isPickup = Boolean(obj.isPickup);

  return {
    id: asString(obj.id, `${trackId}_m${mIdx + 1}`) || `${trackId}_m${mIdx + 1}`,
    measureNumber: isPickup
      ? 0
      : Math.max(1, Math.round(clampNumber(obj.measureNumber, 1, 999, mIdx + 1))),
    barlineType,
    notes,
    ...(isPickup ? { isPickup: true } : {}),
    ...(measureTimeSignature ? { timeSignature: measureTimeSignature } : {}),
    ...(rehearsalMark ? { rehearsalMark } : {}),
  };
}

function sanitizeTrack(raw: unknown, keyRoot: PitchClass, tIdx: number): VoiceTrack | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const defaultIds = ['soprano', 'alto', 'tenor', 'bass'];
  const defaultNames = ['Sopran', 'Alto', 'Tenor', 'Bas'];
  const defaultShorts = ['S', 'A', 'T', 'B'];
  const defaultColors = ['#1E4E79', '#6D28D9', '#B45309', '#0F766E'];

  const fallbackId = defaultIds[tIdx] || `track_${tIdx + 1}`;
  const fallbackName = defaultNames[tIdx] || `Jalur ${tIdx + 1}`;
  const fallbackShort = defaultShorts[tIdx] || 'V';
  const id = asString(obj.id, '').trim() || fallbackId;
  const rawMeasures = Array.isArray(obj.measures) && obj.measures.length > 0 ? obj.measures : [{}];

  return {
    id,
    name: asString(obj.name, '').trim() || fallbackName,
    shortName: asString(obj.shortName, '').trim() || fallbackShort,
    clef: obj.clef === 'bass' ? 'bass' : 'treble',
    color: asString(obj.color, '').trim() || defaultColors[tIdx % defaultColors.length],
    volume: clampNumber(obj.volume, 0, 1, 0.85),
    muted: Boolean(obj.muted),
    solo: Boolean(obj.solo),
    measures: rawMeasures.map((m, mIdx) => sanitizeMeasure(m, keyRoot, id, mIdx)),
  };
}

/**
 * Validates and sanitizes an untrusted ScoreData object (e.g. from uploaded JSON/.prier files).
 * Returns null if the core structure (metadata & tracks) is missing or fundamentally invalid.
 */
export function validateAndSanitizeScore(input: unknown): ScoreData | null {
  if (!input || typeof input !== 'object') return null;
  const root = input as Record<string, unknown>;

  if (!root.metadata || typeof root.metadata !== 'object') return null;
  if (!Array.isArray(root.tracks) || root.tracks.length === 0) return null;

  const meta = root.metadata as Record<string, unknown>;
  const title = asString(meta.title, '').trim();
  if (!title) return null;

  const keyRoot: PitchClass =
    typeof meta.keyRoot === 'string' && VALID_KEYS.has(meta.keyRoot)
      ? (meta.keyRoot as PitchClass)
      : 'C';

  const rawTs = meta.timeSignature && typeof meta.timeSignature === 'object'
    ? (meta.timeSignature as Record<string, unknown>)
    : {};
  const beats = Math.round(clampNumber(rawTs.beats, 1, 12, 4));
  const rawBeatType = typeof rawTs.beatType === 'number' ? rawTs.beatType : 4;
  const beatType = VALID_BEAT_TYPES.has(rawBeatType) ? rawBeatType : 4;

  const typographyPreset: TypographyPreset =
    typeof meta.typographyPreset === 'string' && VALID_PRESETS.has(meta.typographyPreset)
      ? (meta.typographyPreset as TypographyPreset)
      : 'classic-serif';

  const tracks = root.tracks
    .map((t, idx) => sanitizeTrack(t, keyRoot, idx))
    .filter((t): t is VoiceTrack => t !== null);

  if (tracks.length === 0) return null;

  const chords: ChordItem[] = Array.isArray(root.chords)
    ? root.chords
        .filter((c): c is Record<string, unknown> => Boolean(c && typeof c === 'object'))
        .map((c, idx) => ({
          id: asString(c.id, `ch_${idx + 1}`) || `ch_${idx + 1}`,
          measureIndex: Math.max(0, Math.round(clampNumber(c.measureIndex, 0, 999, 0))),
          beatOffset: clampNumber(c.beatOffset, 0, beats, 0),
          symbol: asString(c.symbol, 'C') || 'C',
          notes: Array.isArray(c.notes)
            ? c.notes.filter((n): n is number => typeof n === 'number' && Number.isFinite(n) && n >= 21 && n <= 108)
            : undefined,
        }))
    : [];

  const slurTies: SlurTieArticulation[] = Array.isArray(root.slurTies)
    ? root.slurTies
        .filter((s): s is Record<string, unknown> => Boolean(s && typeof s === 'object'))
        .filter((s) => typeof s.startNoteId === 'string' && typeof s.endNoteId === 'string')
        .map((s, idx) => ({
          id: asString(s.id, `slur_${idx + 1}`) || `slur_${idx + 1}`,
          type: s.type === 'tie' ? 'tie' : 'slur',
          trackId: asString(s.trackId, tracks[0].id),
          startMeasureIndex: Math.max(0, Math.round(clampNumber(s.startMeasureIndex, 0, 999, 0))),
          startNoteId: s.startNoteId as string,
          endMeasureIndex: Math.max(0, Math.round(clampNumber(s.endMeasureIndex, 0, 999, 0))),
          endNoteId: s.endNoteId as string,
          direction: s.direction === 'below' ? 'below' : 'above',
          curvature: clampNumber(s.curvature, 4, 48, 16),
          thickness: clampNumber(s.thickness, 0.8, 4, 1.8),
          startXOffset: clampNumber(s.startXOffset, -50, 50, 0),
          startYOffset: clampNumber(s.startYOffset, -50, 50, 0),
          endXOffset: clampNumber(s.endXOffset, -50, 50, 0),
          endYOffset: clampNumber(s.endYOffset, -50, 50, 0),
          controlPointOffset: clampNumber(s.controlPointOffset, -60, 60, 0),
        }))
    : [];

  const rawVocal = meta.vocalConfig && typeof meta.vocalConfig === 'object'
    ? (meta.vocalConfig as Record<string, unknown>)
    : null;
  const vocalLanguage =
    rawVocal && (rawVocal.language === 'id' || rawVocal.language === 'la' || rawVocal.language === 'en')
      ? rawVocal.language
      : undefined;

  return {
    metadata: {
      title,
      subtitle: asString(meta.subtitle, ''),
      composer: asString(meta.composer, ''),
      arranger: asString(meta.arranger, ''),
      lyricist: asString(meta.lyricist, ''),
      keyRoot,
      keyMode: meta.keyMode === 'minor' ? 'minor' : 'major',
      timeSignature: { beats, beatType },
      bpm: Math.round(clampNumber(meta.bpm, 30, 240, 96)),
      tempoMarking: asString(meta.tempoMarking, ''),
      typographyPreset,
      fontSize: Math.round(clampNumber(meta.fontSize, 10, 28, 16)),
      lineSpacing: clampNumber(meta.lineSpacing, 0.8, 2.2, 1.25),
      ...(typeof meta.showChords === 'boolean' ? { showChords: meta.showChords } : {}),
      ...(meta.chordNotationStyle === 'letter' ||
      meta.chordNotationStyle === 'roman' ||
      meta.chordNotationStyle === 'both'
        ? { chordNotationStyle: meta.chordNotationStyle }
        : {}),
      aesthetics: meta.aesthetics && typeof meta.aesthetics === 'object' ? (meta.aesthetics as ScoreData['metadata']['aesthetics']) : undefined,
      vocalConfig: rawVocal
        ? {
            language: vocalLanguage,
            trackSettings:
              rawVocal.trackSettings && typeof rawVocal.trackSettings === 'object'
                ? (rawVocal.trackSettings as NonNullable<ScoreData['metadata']['vocalConfig']>['trackSettings'])
                : undefined,
          }
        : undefined,
    },
    tracks,
    chords,
    slurTies,
  };
}
