export type PitchClass = 'C' | 'C#' | 'Db' | 'D' | 'D#' | 'Eb' | 'E' | 'F' | 'F#' | 'Gb' | 'G' | 'G#' | 'Ab' | 'A' | 'A#' | 'Bb' | 'B';

export type AccidentalType = 'natural' | 'sharp' | 'flat';

export type BarlineType = 'single' | 'double' | 'final' | 'repeat-left' | 'repeat-right';

export type DynamicMarking = 'pp' | 'p' | 'mp' | 'mf' | 'f' | 'ff' | 'sfz';

export type TypographyPreset = 
  | 'vintage-choral' 
  | 'modern-sans' 
  | 'classic-serif'
  | 'heritage-typewriter'
  | 'nusantara-folkloric';

export type PaperTone = 'clean-white' | 'warm-choral' | 'ivory' | 'parchment' | 'stage-dark';

export type BeamStrokeWeight = 'thin' | 'standard' | 'bold';

export type NumeralFontSize = 'compact' | 'standard' | 'large';

export type OctaveDotDistance = 'tight' | 'balanced' | 'spacious';

export type TrackRowDensity = 'compact' | 'comfortable' | 'spacious';

export interface ScoreAesthetics {
  paperTone?: PaperTone;
  beamWeight?: BeamStrokeWeight;
  numeralSize?: NumeralFontSize;
  dotDistance?: OctaveDotDistance;
  trackDensity?: TrackRowDensity;
  smartLayoutEnabled?: boolean;
  smartLayoutMode?: 'automatic' | 'balanced' | 'spacious';
  collisionAvoidance?: boolean;
  customTitleFont?: string;
  customNumeralFont?: string;
  customLyricFont?: string;
}

export type VoicePartId = 'soprano' | 'alto' | 'tenor' | 'bass' | string;

export interface ChordItem {
  id: string;
  measureIndex: number;
  beatOffset: number; // offset in beats within the measure (0, 1, 2, 3...)
  symbol: string; // e.g., "C", "G7", "Am", "Dm/F", "C/E"
  notes?: number[]; // MIDI note numbers for playback / voicing
}

export interface SlurTieArticulation {
  id: string;
  type: 'slur' | 'tie';
  trackId: VoicePartId;
  startMeasureIndex: number;
  startNoteId: string;
  endMeasureIndex: number;
  endNoteId: string;
  direction: 'above' | 'below'; // default 'above'
  curvature: number; // height of bezier arc (default: 16)
  thickness: number; // stroke-width (default: 1.8)
  startXOffset: number; // fine position adjustment in px (default: 0)
  startYOffset: number;
  endXOffset: number;
  endYOffset: number;
  controlPointOffset: number; // horizontal skew of arc peak (-30 to 30, default: 0)
}

export interface NoteItem {
  id: string;
  // Diatonic number in Not Angka: 1 (do), 2 (re), 3 (mi), 4 (fa), 5 (sol), 6 (la), 7 (si), or 0 (rest / diam)
  numeral: 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7;
  // Octave dots: 0 = middle, +1 = 1 dot above, +2 = 2 dots above, -1 = 1 dot below, -2 = 2 dots below
  octave: number;
  // Chromatic alteration (e.g. sharp = stroked 1̸ / di, flat = slashed)
  accidental: AccidentalType;
  // Duration in quarter beats (1 beat = quarter note, 0.5 = 8th note, 0.25 = 16th note, 2 = half note, etc.)
  duration: number;
  // Start offset in beats relative to start of measure
  offset: number;
  // MIDI pitch number (e.g., 60 for Middle C)
  midiPitch: number;
  // Flag indicating if this is an extension dot '.' (holds previous note)
  isExtensionDot?: boolean;
  // Tie and Slur markers
  tieStart?: boolean;
  tieEnd?: boolean;
  slurStart?: boolean;
  slurEnd?: boolean;
  // Associated lyric syllable
  syllable?: string;
  // Melisma continuation (e.g., "___")
  isMelismaEnd?: boolean;
  // Choral dynamic marking above note (e.g., pp, p, mp, mf, f, ff, sfz)
  dynamic?: DynamicMarking;
  // Breath mark (koma napas "'") placed at upper-right of note
  breathMark?: boolean;
}

export interface Measure {
  id: string;
  measureNumber: number;
  notes: NoteItem[];
  barlineType: BarlineType;
  isPickup?: boolean;
  timeSignature?: {
    beats: number;
    beatType: number;
  };
  rehearsalMark?: string; // e.g. "A", "B", "Reff"
}

export interface VoiceTrack {
  id: VoicePartId;
  name: string; // e.g., "Sopran", "Alto", "Tenor", "Bas"
  shortName: string; // "S", "A", "T", "B"
  clef: 'treble' | 'bass';
  color: string;
  volume: number; // 0.0 to 1.0
  muted: boolean;
  solo: boolean;
  measures: Measure[];
}

export type VocalLanguage = 'id' | 'la' | 'en';

export type PlaybackEngineMode = 'instrument' | 'vocal-formant' | 'vocal-human';

export interface TrackVocalSettings {
  voicebankName?: string;
  vibratoDepth?: number; // 0 to 1
  brightness?: number; // -1 to 1
  genderShift?: number; // -1 to 1
}

export interface ScoreVocalConfig {
  language?: VocalLanguage;
  trackSettings?: Record<string, TrackVocalSettings>;
}

export interface ScoreMetadata {
  title: string;
  subtitle: string;
  composer: string;
  arranger: string;
  lyricist: string;
  keyRoot: PitchClass;
  keyMode: 'major' | 'minor'; // 'Do = C' atau 'La = A'
  timeSignature: {
    beats: number;
    beatType: number;
  };
  bpm: number;
  tempoMarking: string; // e.g. "Andante maestoso", "Moderato", "Con brio"
  typographyPreset: TypographyPreset;
  fontSize: number; // base engraving size
  lineSpacing: number;
  showChords?: boolean;
  chordNotationStyle?: 'letter' | 'roman' | 'both';
  aesthetics?: ScoreAesthetics;
  vocalConfig?: ScoreVocalConfig;
}

export interface ScoreData {
  metadata: ScoreMetadata;
  tracks: VoiceTrack[];
  chords?: ChordItem[];
  slurTies?: SlurTieArticulation[];
}

export type ViewMode = 'dual' | 'not-angka-only' | 'piano-roll-only' | 'with-staff';

export interface ScoreClipboard {
  type: 'notes' | 'measure';
  notes: NoteItem[];
  measure?: Measure;
  sourceTrackId?: string;
  sourceMeasureIndex?: number;
  totalDuration?: number;
}
