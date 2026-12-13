import { ScoreData, Measure, NoteItem, BarlineType, DynamicMarking } from '../types/music';
import { notAngkaToMidi } from './musicTheory';

type KeyRoot = ScoreData['metadata']['keyRoot'];

interface NoteExtraOptions {
  accidental?: 'natural' | 'sharp' | 'flat';
  isExtensionDot?: boolean;
  syllable?: string;
  slurStart?: boolean;
  slurEnd?: boolean;
  isMelismaEnd?: boolean;
  dynamic?: DynamicMarking;
  breathMark?: boolean;
}

interface MeasureExtraConfig {
  barlineType?: BarlineType;
  rehearsalMark?: string;
  timeSignature?: { beats: number; beatType: number };
}

/**
 * Helper to construct a NoteItem with automatic MIDI pitch calculation
 */
function makeNote(
  id: string,
  numeral: 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7,
  octave: number,
  duration: number,
  offset: number,
  keyRoot: KeyRoot = 'G',
  options: NoteExtraOptions = {}
): NoteItem {
  const acc = options.accidental || 'natural';
  const midi = numeral === 0 ? 0 : notAngkaToMidi(numeral, octave, acc, keyRoot);
  return {
    id,
    numeral,
    octave,
    accidental: acc,
    duration,
    offset,
    midiPitch: midi,
    isExtensionDot: options.isExtensionDot,
    syllable: options.syllable,
    slurStart: options.slurStart,
    slurEnd: options.slurEnd,
    isMelismaEnd: options.isMelismaEnd,
    dynamic: options.dynamic,
    breathMark: options.breathMark,
  };
}

/**
 * Compact tuple definition for building accurate 4-part SATB choral measures
 * [numeral, octave, duration, offset, syllable?, isExtensionDot?, extra?]
 */
type NoteTuple = [
  0 | 1 | 2 | 3 | 4 | 5 | 6 | 7,
  number,
  number,
  number,
  string?,
  boolean?,
  Pick<NoteExtraOptions, 'accidental' | 'isMelismaEnd' | 'dynamic' | 'breathMark'>?
];

function buildMeasures(
  prefix: string,
  keyRoot: KeyRoot,
  rawMeasures: NoteTuple[][],
  measureConfigs: Record<number, MeasureExtraConfig> = {}
): Measure[] {
  return rawMeasures.map((tuples, mIdx) => {
    const cfg = measureConfigs[mIdx];
    return {
      id: `${prefix}_m${mIdx + 1}`,
      measureNumber: mIdx + 1,
      barlineType: cfg?.barlineType ?? (mIdx === rawMeasures.length - 1 ? 'final' : 'single'),
      rehearsalMark: cfg?.rehearsalMark,
      timeSignature: cfg?.timeSignature,
      notes: tuples.map(([num, oct, dur, off, syl, isDot, extra], nIdx) =>
        makeNote(`${prefix}_m${mIdx + 1}_${nIdx + 1}`, num, oct, dur, off, keyRoot, {
          syllable: syl,
          isExtensionDot: isDot,
          accidental: extra?.accidental,
          isMelismaEnd: extra?.isMelismaEnd,
          dynamic: extra?.dynamic,
          breathMark: extra?.breathMark,
        })
      ),
    };
  });
}

// ============================================================================
// SAMPLE 1: INDONESIA RAYA (REFREIN) — W.R. Soepratman
// Do = G, 4/4, MM 96, Con bravura (SATB Choir)
// "Indonesia Raya, merdeka, merdeka, tanahku neg'riku yang kucinta..."
// ============================================================================
export const INDONESIA_RAYA_SCORE: ScoreData = {
  metadata: {
    title: 'Indonesia Raya',
    subtitle: 'Bagian Refrein — Lagu Kebangsaan Republik Indonesia (SATB)',
    composer: 'Wage Rudolf Soepratman',
    arranger: 'Arr. Paduan Suara SATB',
    lyricist: 'W.R. Soepratman',
    keyRoot: 'G',
    keyMode: 'major',
    timeSignature: { beats: 4, beatType: 4 },
    bpm: 96,
    tempoMarking: 'Con bravura',
    typographyPreset: 'classic-serif',
    fontSize: 16,
    lineSpacing: 1.25,
  },
  tracks: [
    {
      id: 'soprano',
      name: 'Sopran',
      shortName: 'S',
      clef: 'treble',
      color: '#1E4E79',
      volume: 0.92,
      muted: false,
      solo: false,
      measures: buildMeasures('ir_s', 'G', [
        // M1: In-do-ne-sia Ra-ya, (1 1 4 6 | 6 6)
        [
          [1, 0, 0.5, 0, 'In-'],
          [1, 0, 0.5, 0.5, 'do-'],
          [4, 0, 0.5, 1, 'ne-'],
          [6, 0, 0.5, 1.5, 'sia'],
          [6, 0, 1, 2, 'Ra-'],
          [6, 0, 1, 3, 'ya,'],
        ],
        // M2: mer-de-ka, mer-de-ka, (6 5 3 | 3 3 3)
        [
          [6, 0, 0.5, 0, 'mer-'],
          [5, 0, 0.5, 0.5, 'de-'],
          [3, 0, 1, 1, 'ka,'],
          [3, 0, 0.5, 2, 'mer-'],
          [3, 0, 0.5, 2.5, 'de-'],
          [3, 0, 1, 3, 'ka,'],
        ],
        // M3: ta-nah-ku, ne-g'ri-ku (5 4 2 | 2 2 2)
        [
          [5, 0, 0.5, 0, 'ta-'],
          [4, 0, 0.5, 0.5, 'nah-'],
          [2, 0, 1, 1, 'ku,'],
          [2, 0, 0.5, 2, 'ne-'],
          [2, 0, 0.5, 2.5, "g'ri-"],
          [2, 0, 1, 3, 'ku'],
        ],
        // M4: yang ku-cin-ta! (5 4 3 1 .)
        [
          [5, 0, 0.5, 0, 'yang'],
          [4, 0, 0.5, 0.5, 'ku-'],
          [3, 0, 1, 1, 'cin-'],
          [1, 0, 2, 2, 'ta!'],
          [1, 0, 1, 3, undefined, true],
        ],
        // M5: In-do-ne-sia Ra-ya, (1 1 4 6 | 6 6)
        [
          [1, 0, 0.5, 0, 'In-'],
          [1, 0, 0.5, 0.5, 'do-'],
          [4, 0, 0.5, 1, 'ne-'],
          [6, 0, 0.5, 1.5, 'sia'],
          [6, 0, 1, 2, 'Ra-'],
          [6, 0, 1, 3, 'ya,'],
        ],
        // M6: mer-de-ka, mer-de-ka, (6 5 3 | 3 3 3)
        [
          [6, 0, 0.5, 0, 'mer-'],
          [5, 0, 0.5, 0.5, 'de-'],
          [3, 0, 1, 1, 'ka,'],
          [3, 0, 0.5, 2, 'mer-'],
          [3, 0, 0.5, 2.5, 'de-'],
          [3, 0, 1, 3, 'ka,'],
        ],
        // M7: hi-dup-lah In-do-ne-sia (5 5 5 | 4 3 2 3)
        [
          [5, 0, 0.5, 0, 'hi-'],
          [5, 0, 0.5, 0.5, 'dup-'],
          [5, 0, 1, 1, 'lah'],
          [4, 0, 0.5, 2, 'In-'],
          [3, 0, 0.5, 2.5, 'do-'],
          [2, 0, 0.5, 3, 'ne-'],
          [3, 0, 0.5, 3.5, 'sia'],
        ],
        // M8: Ra-ya! (2 1 . 0)
        [
          [2, 0, 1, 0, 'Ra-'],
          [1, 0, 2, 1, 'ya!'],
          [1, 0, 1, 2, undefined, true],
          [0, 0, 1, 3],
        ],
      ]),
    },
    {
      id: 'alto',
      name: 'Alto',
      shortName: 'A',
      clef: 'treble',
      color: '#6D28D9',
      volume: 0.84,
      muted: false,
      solo: false,
      measures: buildMeasures('ir_a', 'G', [
        [
          [5, -1, 0.5, 0, 'In-'],
          [5, -1, 0.5, 0.5, 'do-'],
          [1, 0, 0.5, 1, 'ne-'],
          [4, 0, 0.5, 1.5, 'sia'],
          [4, 0, 1, 2, 'Ra-'],
          [4, 0, 1, 3, 'ya,'],
        ],
        [
          [4, 0, 0.5, 0, 'mer-'],
          [3, 0, 0.5, 0.5, 'de-'],
          [1, 0, 1, 1, 'ka,'],
          [1, 0, 0.5, 2, 'mer-'],
          [1, 0, 0.5, 2.5, 'de-'],
          [1, 0, 1, 3, 'ka,'],
        ],
        [
          [2, 0, 0.5, 0, 'ta-'],
          [2, 0, 0.5, 0.5, 'nah-'],
          [7, -1, 1, 1, 'ku,'],
          [7, -1, 0.5, 2, 'ne-'],
          [7, -1, 0.5, 2.5, "g'ri-"],
          [7, -1, 1, 3, 'ku'],
        ],
        [
          [2, 0, 0.5, 0, 'yang'],
          [2, 0, 0.5, 0.5, 'ku-'],
          [1, 0, 1, 1, 'cin-'],
          [5, -1, 2, 2, 'ta!'],
          [5, -1, 1, 3, undefined, true],
        ],
        [
          [5, -1, 0.5, 0, 'In-'],
          [5, -1, 0.5, 0.5, 'do-'],
          [1, 0, 0.5, 1, 'ne-'],
          [4, 0, 0.5, 1.5, 'sia'],
          [4, 0, 1, 2, 'Ra-'],
          [4, 0, 1, 3, 'ya,'],
        ],
        [
          [4, 0, 0.5, 0, 'mer-'],
          [3, 0, 0.5, 0.5, 'de-'],
          [1, 0, 1, 1, 'ka,'],
          [1, 0, 0.5, 2, 'mer-'],
          [1, 0, 0.5, 2.5, 'de-'],
          [1, 0, 1, 3, 'ka,'],
        ],
        [
          [2, 0, 0.5, 0, 'hi-'],
          [2, 0, 0.5, 0.5, 'dup-'],
          [2, 0, 1, 1, 'lah'],
          [2, 0, 0.5, 2, 'In-'],
          [1, 0, 0.5, 2.5, 'do-'],
          [7, -1, 0.5, 3, 'ne-'],
          [1, 0, 0.5, 3.5, 'sia'],
        ],
        [
          [7, -1, 1, 0, 'Ra-'],
          [5, -1, 2, 1, 'ya!'],
          [5, -1, 1, 2, undefined, true],
          [0, 0, 1, 3],
        ],
      ]),
    },
    {
      id: 'tenor',
      name: 'Tenor',
      shortName: 'T',
      clef: 'treble',
      color: '#B45309',
      volume: 0.84,
      muted: false,
      solo: false,
      measures: buildMeasures('ir_t', 'G', [
        [
          [3, -1, 0.5, 0, 'In-'],
          [3, -1, 0.5, 0.5, 'do-'],
          [6, -1, 0.5, 1, 'ne-'],
          [1, 0, 0.5, 1.5, 'sia'],
          [1, 0, 1, 2, 'Ra-'],
          [1, 0, 1, 3, 'ya,'],
        ],
        [
          [1, 0, 0.5, 0, 'mer-'],
          [1, 0, 0.5, 0.5, 'de-'],
          [5, -1, 1, 1, 'ka,'],
          [5, -1, 0.5, 2, 'mer-'],
          [5, -1, 0.5, 2.5, 'de-'],
          [5, -1, 1, 3, 'ka,'],
        ],
        [
          [7, -1, 0.5, 0, 'ta-'],
          [7, -1, 0.5, 0.5, 'nah-'],
          [4, -1, 1, 1, 'ku,'],
          [4, -1, 0.5, 2, 'ne-'],
          [4, -1, 0.5, 2.5, "g'ri-"],
          [4, -1, 1, 3, 'ku'],
        ],
        [
          [7, -1, 0.5, 0, 'yang'],
          [7, -1, 0.5, 0.5, 'ku-'],
          [5, -1, 1, 1, 'cin-'],
          [3, -1, 2, 2, 'ta!'],
          [3, -1, 1, 3, undefined, true],
        ],
        [
          [3, -1, 0.5, 0, 'In-'],
          [3, -1, 0.5, 0.5, 'do-'],
          [6, -1, 0.5, 1, 'ne-'],
          [1, 0, 0.5, 1.5, 'sia'],
          [1, 0, 1, 2, 'Ra-'],
          [1, 0, 1, 3, 'ya,'],
        ],
        [
          [1, 0, 0.5, 0, 'mer-'],
          [1, 0, 0.5, 0.5, 'de-'],
          [5, -1, 1, 1, 'ka,'],
          [5, -1, 0.5, 2, 'mer-'],
          [5, -1, 0.5, 2.5, 'de-'],
          [5, -1, 1, 3, 'ka,'],
        ],
        [
          [7, -1, 0.5, 0, 'hi-'],
          [7, -1, 0.5, 0.5, 'dup-'],
          [7, -1, 1, 1, 'lah'],
          [7, -1, 0.5, 2, 'In-'],
          [5, -1, 0.5, 2.5, 'do-'],
          [4, -1, 0.5, 3, 'ne-'],
          [5, -1, 0.5, 3.5, 'sia'],
        ],
        [
          [4, -1, 1, 0, 'Ra-'],
          [3, -1, 2, 1, 'ya!'],
          [3, -1, 1, 2, undefined, true],
          [0, 0, 1, 3],
        ],
      ]),
    },
    {
      id: 'bass',
      name: 'Bas',
      shortName: 'B',
      clef: 'bass',
      color: '#0F766E',
      volume: 0.9,
      muted: false,
      solo: false,
      measures: buildMeasures('ir_b', 'G', [
        [
          [1, -1, 0.5, 0, 'In-'],
          [1, -1, 0.5, 0.5, 'do-'],
          [4, -2, 0.5, 1, 'ne-'],
          [4, -2, 0.5, 1.5, 'sia'],
          [4, -2, 1, 2, 'Ra-'],
          [4, -2, 1, 3, 'ya,'],
        ],
        [
          [4, -2, 0.5, 0, 'mer-'],
          [5, -2, 0.5, 0.5, 'de-'],
          [1, -1, 1, 1, 'ka,'],
          [1, -1, 0.5, 2, 'mer-'],
          [1, -1, 0.5, 2.5, 'de-'],
          [1, -1, 1, 3, 'ka,'],
        ],
        [
          [5, -2, 0.5, 0, 'ta-'],
          [5, -2, 0.5, 0.5, 'nah-'],
          [5, -2, 1, 1, 'ku,'],
          [5, -2, 0.5, 2, 'ne-'],
          [5, -2, 0.5, 2.5, "g'ri-"],
          [5, -2, 1, 3, 'ku'],
        ],
        [
          [5, -2, 0.5, 0, 'yang'],
          [5, -2, 0.5, 0.5, 'ku-'],
          [1, -1, 1, 1, 'cin-'],
          [1, -1, 2, 2, 'ta!'],
          [1, -1, 1, 3, undefined, true],
        ],
        [
          [1, -1, 0.5, 0, 'In-'],
          [1, -1, 0.5, 0.5, 'do-'],
          [4, -2, 0.5, 1, 'ne-'],
          [4, -2, 0.5, 1.5, 'sia'],
          [4, -2, 1, 2, 'Ra-'],
          [4, -2, 1, 3, 'ya,'],
        ],
        [
          [4, -2, 0.5, 0, 'mer-'],
          [5, -2, 0.5, 0.5, 'de-'],
          [1, -1, 1, 1, 'ka,'],
          [1, -1, 0.5, 2, 'mer-'],
          [1, -1, 0.5, 2.5, 'de-'],
          [1, -1, 1, 3, 'ka,'],
        ],
        [
          [5, -2, 0.5, 0, 'hi-'],
          [5, -2, 0.5, 0.5, 'dup-'],
          [5, -2, 1, 1, 'lah'],
          [5, -2, 0.5, 2, 'In-'],
          [5, -2, 0.5, 2.5, 'do-'],
          [5, -2, 0.5, 3, 'ne-'],
          [5, -2, 0.5, 3.5, 'sia'],
        ],
        [
          [5, -2, 1, 0, 'Ra-'],
          [1, -1, 2, 1, 'ya!'],
          [1, -1, 1, 2, undefined, true],
          [0, 0, 1, 3],
        ],
      ]),
    },
  ],
  chords: [
    { id: 'ch_ir_1', measureIndex: 0, beatOffset: 0, symbol: 'G', notes: [55, 59, 62] },
    { id: 'ch_ir_2', measureIndex: 0, beatOffset: 1, symbol: 'C', notes: [48, 55, 60, 64] },
    { id: 'ch_ir_3', measureIndex: 1, beatOffset: 0, symbol: 'C', notes: [48, 55, 60, 64] },
    { id: 'ch_ir_4', measureIndex: 1, beatOffset: 1, symbol: 'G', notes: [55, 59, 62] },
    { id: 'ch_ir_5', measureIndex: 2, beatOffset: 0, symbol: 'D7', notes: [50, 57, 60, 66] },
    { id: 'ch_ir_6', measureIndex: 3, beatOffset: 0, symbol: 'D7', notes: [50, 57, 60, 66] },
    { id: 'ch_ir_7', measureIndex: 3, beatOffset: 1, symbol: 'G', notes: [55, 59, 62] },
    { id: 'ch_ir_8', measureIndex: 4, beatOffset: 0, symbol: 'G', notes: [55, 59, 62] },
    { id: 'ch_ir_9', measureIndex: 4, beatOffset: 1, symbol: 'C', notes: [48, 55, 60, 64] },
    { id: 'ch_ir_10', measureIndex: 5, beatOffset: 0, symbol: 'C', notes: [48, 55, 60, 64] },
    { id: 'ch_ir_11', measureIndex: 5, beatOffset: 1, symbol: 'G', notes: [55, 59, 62] },
    { id: 'ch_ir_12', measureIndex: 6, beatOffset: 0, symbol: 'D7', notes: [50, 57, 60, 66] },
    { id: 'ch_ir_13', measureIndex: 7, beatOffset: 0, symbol: 'D7', notes: [50, 57, 60, 66] },
    { id: 'ch_ir_14', measureIndex: 7, beatOffset: 1, symbol: 'G', notes: [55, 59, 62] },
  ],
  slurTies: [
    {
      id: 'slur_ir_1',
      type: 'slur',
      trackId: 'soprano',
      startMeasureIndex: 3,
      startNoteId: 'ir_s_m4_3',
      endMeasureIndex: 3,
      endNoteId: 'ir_s_m4_4',
      direction: 'above',
      curvature: 13,
      thickness: 1.6,
      startXOffset: 0,
      startYOffset: 0,
      endXOffset: 0,
      endYOffset: 0,
      controlPointOffset: 0,
    },
    {
      id: 'slur_ir_2',
      type: 'slur',
      trackId: 'soprano',
      startMeasureIndex: 7,
      startNoteId: 'ir_s_m8_1',
      endMeasureIndex: 7,
      endNoteId: 'ir_s_m8_2',
      direction: 'above',
      curvature: 13,
      thickness: 1.6,
      startXOffset: 0,
      startYOffset: 0,
      endXOffset: 0,
      endYOffset: 0,
      controlPointOffset: 0,
    },
  ],
};

// ============================================================================
// SAMPLE 2: BAGIMU NEGERI (PADAMU NEGERI) — Kusbini (1942)
// Do = F, 4/4, MM 70, Largo maestoso (Lagu Lengkap 8 Birama, SATB)
// ============================================================================
export const BAGIMU_NEGERI_SCORE: ScoreData = {
  metadata: {
    title: 'Bagimu Negeri',
    subtitle: 'Lagu Wajib Nasional — Lengkap (Koor SATB)',
    composer: 'Kusbini',
    arranger: 'Arr. Paduan Suara SATB',
    lyricist: 'Kusbini',
    keyRoot: 'F',
    keyMode: 'major',
    timeSignature: { beats: 4, beatType: 4 },
    bpm: 70,
    tempoMarking: 'Largo maestoso',
    typographyPreset: 'classic-serif',
    fontSize: 16,
    lineSpacing: 1.25,
  },
  tracks: [
    {
      id: 'soprano',
      name: 'Sopran',
      shortName: 'S',
      clef: 'treble',
      color: '#1E4E79',
      volume: 0.92,
      muted: false,
      solo: false,
      measures: buildMeasures('bn_s', 'F', [
        // M1: Pa-da-mu ne-g'ri (5̣ 1 6̣ 5̣ 3̣)
        [
          [5, -1, 0.5, 0, 'Pa-'],
          [1, 0, 1, 0.5, 'da-'],
          [6, -1, 0.5, 1.5, 'mu'],
          [5, -1, 1, 2, 'ne-'],
          [3, -1, 1, 3, "g'ri"],
        ],
        // M2: ka-mi ber-jan-ji (5̣ 5̣ 1 2 3 .)
        [
          [5, -1, 0.5, 0, 'ka-'],
          [5, -1, 0.5, 0.5, 'mi'],
          [1, 0, 0.5, 1, 'ber-'],
          [2, 0, 0.5, 1.5, 'jan-'],
          [3, 0, 2, 2, 'ji'],
          [3, 0, 1, 3, undefined, true],
        ],
        // M3: Pa-da-mu ne-g'ri (4 5 5 3 1)
        [
          [4, 0, 0.5, 0, 'Pa-'],
          [5, 0, 1, 0.5, 'da-'],
          [5, 0, 0.5, 1.5, 'mu'],
          [3, 0, 1, 2, 'ne-'],
          [1, 0, 1, 3, "g'ri"],
        ],
        // M4: ka-mi ber-bak-ti (1 1 2 3 2 .)
        [
          [1, 0, 0.5, 0, 'ka-'],
          [1, 0, 0.5, 0.5, 'mi'],
          [2, 0, 0.5, 1, 'ber-'],
          [3, 0, 0.5, 1.5, 'bak-'],
          [2, 0, 2, 2, 'ti'],
          [2, 0, 1, 3, undefined, true],
        ],
        // M5: Pa-da-mu ne-g'ri (5̣ 1 6̣ 5̣ 3̣)
        [
          [5, -1, 0.5, 0, 'Pa-'],
          [1, 0, 1, 0.5, 'da-'],
          [6, -1, 0.5, 1.5, 'mu'],
          [5, -1, 1, 2, 'ne-'],
          [3, -1, 1, 3, "g'ri"],
        ],
        // M6: ka-mi meng-ab-di (5̣ 5̣ 1 2 3 .)
        [
          [5, -1, 0.5, 0, 'ka-'],
          [5, -1, 0.5, 0.5, 'mi'],
          [1, 0, 0.5, 1, 'meng-'],
          [2, 0, 0.5, 1.5, 'ab-'],
          [3, 0, 2, 2, 'di'],
          [3, 0, 1, 3, undefined, true],
        ],
        // M7: Ba-gi-mu ne-g'ri (4 5 5 3 1)
        [
          [4, 0, 0.5, 0, 'Ba-'],
          [5, 0, 1, 0.5, 'gi-'],
          [5, 0, 0.5, 1.5, 'mu'],
          [3, 0, 1, 2, 'ne-'],
          [1, 0, 1, 3, "g'ri"],
        ],
        // M8: ji-wa ra-ga ka-mi (2 3 4 3 2 1)
        [
          [2, 0, 0.5, 0, 'ji-'],
          [3, 0, 0.5, 0.5, 'wa'],
          [4, 0, 0.5, 1, 'ra-'],
          [3, 0, 0.5, 1.5, 'ga'],
          [2, 0, 0.5, 2, 'ka-'],
          [1, 0, 1.5, 2.5, 'mi'],
        ],
      ]),
    },
    {
      id: 'alto',
      name: 'Alto',
      shortName: 'A',
      clef: 'treble',
      color: '#6D28D9',
      volume: 0.84,
      muted: false,
      solo: false,
      measures: buildMeasures('bn_a', 'F', [
        [
          [3, -1, 0.5, 0, 'Pa-'],
          [5, -1, 1, 0.5, 'da-'],
          [4, -1, 0.5, 1.5, 'mu'],
          [3, -1, 1, 2, 'ne-'],
          [1, -1, 1, 3, "g'ri"],
        ],
        [
          [3, -1, 0.5, 0, 'ka-'],
          [3, -1, 0.5, 0.5, 'mi'],
          [5, -1, 0.5, 1, 'ber-'],
          [7, -1, 0.5, 1.5, 'jan-'],
          [1, 0, 2, 2, 'ji'],
          [1, 0, 1, 3, undefined, true],
        ],
        [
          [1, 0, 0.5, 0, 'Pa-'],
          [1, 0, 1, 0.5, 'da-'],
          [1, 0, 0.5, 1.5, 'mu'],
          [1, 0, 1, 2, 'ne-'],
          [5, -1, 1, 3, "g'ri"],
        ],
        [
          [5, -1, 0.5, 0, 'ka-'],
          [5, -1, 0.5, 0.5, 'mi'],
          [6, -1, 0.5, 1, 'ber-'],
          [1, 0, 0.5, 1.5, 'bak-'],
          [7, -1, 2, 2, 'ti'],
          [7, -1, 1, 3, undefined, true],
        ],
        [
          [3, -1, 0.5, 0, 'Pa-'],
          [5, -1, 1, 0.5, 'da-'],
          [4, -1, 0.5, 1.5, 'mu'],
          [3, -1, 1, 2, 'ne-'],
          [1, -1, 1, 3, "g'ri"],
        ],
        [
          [3, -1, 0.5, 0, 'ka-'],
          [3, -1, 0.5, 0.5, 'mi'],
          [5, -1, 0.5, 1, 'meng-'],
          [7, -1, 0.5, 1.5, 'ab-'],
          [1, 0, 2, 2, 'di'],
          [1, 0, 1, 3, undefined, true],
        ],
        [
          [1, 0, 0.5, 0, 'Ba-'],
          [1, 0, 1, 0.5, 'gi-'],
          [1, 0, 0.5, 1.5, 'mu'],
          [1, 0, 1, 2, 'ne-'],
          [5, -1, 1, 3, "g'ri"],
        ],
        [
          [6, -1, 0.5, 0, 'ji-'],
          [1, 0, 0.5, 0.5, 'wa'],
          [1, 0, 0.5, 1, 'ra-'],
          [1, 0, 0.5, 1.5, 'ga'],
          [7, -1, 0.5, 2, 'ka-'],
          [5, -1, 1.5, 2.5, 'mi'],
        ],
      ]),
    },
    {
      id: 'tenor',
      name: 'Tenor',
      shortName: 'T',
      clef: 'treble',
      color: '#B45309',
      volume: 0.84,
      muted: false,
      solo: false,
      measures: buildMeasures('bn_t', 'F', [
        [
          [1, -1, 0.5, 0, 'Pa-'],
          [3, -1, 1, 0.5, 'da-'],
          [1, -1, 0.5, 1.5, 'mu'],
          [1, -1, 1, 2, 'ne-'],
          [5, -2, 1, 3, "g'ri"],
        ],
        [
          [1, -1, 0.5, 0, 'ka-'],
          [1, -1, 0.5, 0.5, 'mi'],
          [3, -1, 0.5, 1, 'ber-'],
          [5, -1, 0.5, 1.5, 'jan-'],
          [5, -1, 2, 2, 'ji'],
          [5, -1, 1, 3, undefined, true],
        ],
        [
          [6, -1, 0.5, 0, 'Pa-'],
          [5, -1, 1, 0.5, 'da-'],
          [5, -1, 0.5, 1.5, 'mu'],
          [5, -1, 1, 2, 'ne-'],
          [3, -1, 1, 3, "g'ri"],
        ],
        [
          [3, -1, 0.5, 0, 'ka-'],
          [3, -1, 0.5, 0.5, 'mi'],
          [4, -1, 0.5, 1, 'ber-'],
          [5, -1, 0.5, 1.5, 'bak-'],
          [5, -1, 2, 2, 'ti'],
          [5, -1, 1, 3, undefined, true],
        ],
        [
          [1, -1, 0.5, 0, 'Pa-'],
          [3, -1, 1, 0.5, 'da-'],
          [1, -1, 0.5, 1.5, 'mu'],
          [1, -1, 1, 2, 'ne-'],
          [5, -2, 1, 3, "g'ri"],
        ],
        [
          [1, -1, 0.5, 0, 'ka-'],
          [1, -1, 0.5, 0.5, 'mi'],
          [3, -1, 0.5, 1, 'meng-'],
          [5, -1, 0.5, 1.5, 'ab-'],
          [5, -1, 2, 2, 'di'],
          [5, -1, 1, 3, undefined, true],
        ],
        [
          [6, -1, 0.5, 0, 'Ba-'],
          [5, -1, 1, 0.5, 'gi-'],
          [5, -1, 0.5, 1.5, 'mu'],
          [5, -1, 1, 2, 'ne-'],
          [3, -1, 1, 3, "g'ri"],
        ],
        [
          [4, -1, 0.5, 0, 'ji-'],
          [5, -1, 0.5, 0.5, 'wa'],
          [6, -1, 0.5, 1, 'ra-'],
          [5, -1, 0.5, 1.5, 'ga'],
          [5, -1, 0.5, 2, 'ka-'],
          [3, -1, 1.5, 2.5, 'mi'],
        ],
      ]),
    },
    {
      id: 'bass',
      name: 'Bas',
      shortName: 'B',
      clef: 'bass',
      color: '#0F766E',
      volume: 0.9,
      muted: false,
      solo: false,
      measures: buildMeasures('bn_b', 'F', [
        [
          [1, -1, 0.5, 0, 'Pa-'],
          [1, -1, 1, 0.5, 'da-'],
          [4, -2, 0.5, 1.5, 'mu'],
          [1, -1, 1, 2, 'ne-'],
          [1, -1, 1, 3, "g'ri"],
        ],
        [
          [1, -1, 0.5, 0, 'ka-'],
          [1, -1, 0.5, 0.5, 'mi'],
          [1, -1, 0.5, 1, 'ber-'],
          [5, -2, 0.5, 1.5, 'jan-'],
          [1, -1, 2, 2, 'ji'],
          [1, -1, 1, 3, undefined, true],
        ],
        [
          [4, -2, 0.5, 0, 'Pa-'],
          [5, -2, 1, 0.5, 'da-'],
          [5, -2, 0.5, 1.5, 'mu'],
          [1, -1, 1, 2, 'ne-'],
          [1, -1, 1, 3, "g'ri"],
        ],
        [
          [1, -1, 0.5, 0, 'ka-'],
          [1, -1, 0.5, 0.5, 'mi'],
          [2, -1, 0.5, 1, 'ber-'],
          [1, -1, 0.5, 1.5, 'bak-'],
          [5, -2, 2, 2, 'ti'],
          [5, -2, 1, 3, undefined, true],
        ],
        [
          [1, -1, 0.5, 0, 'Pa-'],
          [1, -1, 1, 0.5, 'da-'],
          [4, -2, 0.5, 1.5, 'mu'],
          [1, -1, 1, 2, 'ne-'],
          [1, -1, 1, 3, "g'ri"],
        ],
        [
          [1, -1, 0.5, 0, 'ka-'],
          [1, -1, 0.5, 0.5, 'mi'],
          [1, -1, 0.5, 1, 'meng-'],
          [5, -2, 0.5, 1.5, 'ab-'],
          [1, -1, 2, 2, 'di'],
          [1, -1, 1, 3, undefined, true],
        ],
        [
          [4, -2, 0.5, 0, 'Ba-'],
          [5, -2, 1, 0.5, 'gi-'],
          [5, -2, 0.5, 1.5, 'mu'],
          [1, -1, 1, 2, 'ne-'],
          [1, -1, 1, 3, "g'ri"],
        ],
        [
          [2, -2, 0.5, 0, 'ji-'],
          [1, -1, 0.5, 0.5, 'wa'],
          [4, -2, 0.5, 1, 'ra-'],
          [5, -2, 0.5, 1.5, 'ga'],
          [5, -2, 0.5, 2, 'ka-'],
          [1, -1, 1.5, 2.5, 'mi'],
        ],
      ]),
    },
  ],
  chords: [
    { id: 'ch_bn_1', measureIndex: 0, beatOffset: 0, symbol: 'F', notes: [53, 57, 60] },
    { id: 'ch_bn_2', measureIndex: 0, beatOffset: 1.5, symbol: 'Bb', notes: [46, 53, 58, 62] },
    { id: 'ch_bn_3', measureIndex: 0, beatOffset: 2, symbol: 'F', notes: [53, 57, 60] },
    { id: 'ch_bn_4', measureIndex: 1, beatOffset: 1.5, symbol: 'C7', notes: [48, 55, 58, 64] },
    { id: 'ch_bn_5', measureIndex: 1, beatOffset: 2, symbol: 'F', notes: [53, 57, 60] },
    { id: 'ch_bn_6', measureIndex: 2, beatOffset: 0, symbol: 'Bb', notes: [46, 53, 58, 62] },
    { id: 'ch_bn_7', measureIndex: 2, beatOffset: 0.5, symbol: 'F/C', notes: [48, 53, 57, 60] },
    { id: 'ch_bn_8', measureIndex: 2, beatOffset: 2, symbol: 'F', notes: [53, 57, 60] },
    { id: 'ch_bn_9', measureIndex: 3, beatOffset: 1, symbol: 'Gm', notes: [43, 50, 55, 58] },
    { id: 'ch_bn_10', measureIndex: 3, beatOffset: 2, symbol: 'C', notes: [48, 55, 60, 64] },
    { id: 'ch_bn_11', measureIndex: 4, beatOffset: 0, symbol: 'F', notes: [53, 57, 60] },
    { id: 'ch_bn_12', measureIndex: 4, beatOffset: 1.5, symbol: 'Bb', notes: [46, 53, 58, 62] },
    { id: 'ch_bn_13', measureIndex: 4, beatOffset: 2, symbol: 'F', notes: [53, 57, 60] },
    { id: 'ch_bn_14', measureIndex: 5, beatOffset: 1.5, symbol: 'C7', notes: [48, 55, 58, 64] },
    { id: 'ch_bn_15', measureIndex: 5, beatOffset: 2, symbol: 'F', notes: [53, 57, 60] },
    { id: 'ch_bn_16', measureIndex: 6, beatOffset: 0, symbol: 'Bb', notes: [46, 53, 58, 62] },
    { id: 'ch_bn_17', measureIndex: 6, beatOffset: 2, symbol: 'F', notes: [53, 57, 60] },
    { id: 'ch_bn_18', measureIndex: 7, beatOffset: 0, symbol: 'Gm', notes: [43, 50, 55, 58] },
    { id: 'ch_bn_19', measureIndex: 7, beatOffset: 2, symbol: 'C7', notes: [48, 55, 58, 64] },
    { id: 'ch_bn_20', measureIndex: 7, beatOffset: 2.5, symbol: 'F', notes: [53, 57, 60] },
  ],
  slurTies: [],
};

// ============================================================================
// SAMPLE 3: IBU KITA KARTINI — W.R. Soepratman
// Do = C, 4/4, MM 88, Andante (Bait 1 Lengkap, SATB)
// ============================================================================
export const IBU_KITA_KARTINI_SCORE: ScoreData = {
  metadata: {
    title: 'Ibu Kita Kartini',
    subtitle: 'Lagu Wajib Nasional — Bait 1 (Koor SATB)',
    composer: 'Wage Rudolf Soepratman',
    arranger: 'Arr. Paduan Suara SATB',
    lyricist: 'W.R. Soepratman',
    keyRoot: 'C',
    keyMode: 'major',
    timeSignature: { beats: 4, beatType: 4 },
    bpm: 88,
    tempoMarking: 'Andante',
    typographyPreset: 'classic-serif',
    fontSize: 16,
    lineSpacing: 1.25,
  },
  tracks: [
    {
      id: 'soprano',
      name: 'Sopran',
      shortName: 'S',
      clef: 'treble',
      color: '#1E4E79',
      volume: 0.92,
      muted: false,
      solo: false,
      measures: buildMeasures('ik_s', 'C', [
        // M1: I-bu ki-ta (1. 2 3 4)
        [
          [1, 0, 1.5, 0, 'I-'],
          [2, 0, 0.5, 1.5, 'bu'],
          [3, 0, 1, 2, 'ki-'],
          [4, 0, 1, 3, 'ta'],
        ],
        // M2: Kar-ti-ni (5. 3 1 .)
        [
          [5, 0, 1.5, 0, 'Kar-'],
          [3, 0, 0.5, 1.5, 'ti-'],
          [1, 0, 2, 2, 'ni'],
          [1, 0, 1, 3, undefined, true],
        ],
        // M3: Pu-tri se-ja- (6. 1̇ 7 6)
        [
          [6, 0, 1.5, 0, 'Pu-'],
          [1, 1, 0.5, 1.5, 'tri'],
          [7, 0, 1, 2, 'se-'],
          [6, 0, 1, 3, 'ja-'],
        ],
        // M4: ti (5 . . 0)
        [
          [5, 0, 3, 0, 'ti'],
          [5, 0, 1, 1, undefined, true],
          [5, 0, 1, 2, undefined, true],
          [0, 0, 1, 3],
        ],
        // M5: Pu-tri In-do- (4. 6 5 4)
        [
          [4, 0, 1.5, 0, 'Pu-'],
          [6, 0, 0.5, 1.5, 'tri'],
          [5, 0, 1, 2, 'In-'],
          [4, 0, 1, 3, 'do-'],
        ],
        // M6: ne-sia (3 . 1 .)
        [
          [3, 0, 2, 0, 'ne-'],
          [3, 0, 1, 1, undefined, true],
          [1, 0, 2, 2, 'sia'],
          [1, 0, 1, 3, undefined, true],
        ],
        // M7: Ha-rum na-ma- (2. 4 3 2)
        [
          [2, 0, 1.5, 0, 'Ha-'],
          [4, 0, 0.5, 1.5, 'rum'],
          [3, 0, 1, 2, 'na-'],
          [2, 0, 1, 3, 'ma-'],
        ],
        // M8: nya (1 . . 0)
        [
          [1, 0, 3, 0, 'nya'],
          [1, 0, 1, 1, undefined, true],
          [1, 0, 1, 2, undefined, true],
          [0, 0, 1, 3],
        ],
      ]),
    },
    {
      id: 'alto',
      name: 'Alto',
      shortName: 'A',
      clef: 'treble',
      color: '#6D28D9',
      volume: 0.84,
      muted: false,
      solo: false,
      measures: buildMeasures('ik_a', 'C', [
        [
          [5, -1, 1.5, 0, 'I-'],
          [7, -1, 0.5, 1.5, 'bu'],
          [1, 0, 1, 2, 'ki-'],
          [1, 0, 1, 3, 'ta'],
        ],
        [
          [3, 0, 1.5, 0, 'Kar-'],
          [1, 0, 0.5, 1.5, 'ti-'],
          [5, -1, 2, 2, 'ni'],
          [5, -1, 1, 3, undefined, true],
        ],
        [
          [4, 0, 1.5, 0, 'Pu-'],
          [4, 0, 0.5, 1.5, 'tri'],
          [5, 0, 1, 2, 'se-'],
          [3, 0, 1, 3, 'ja-'],
        ],
        [
          [3, 0, 3, 0, 'ti'],
          [3, 0, 1, 1, undefined, true],
          [3, 0, 1, 2, undefined, true],
          [0, 0, 1, 3],
        ],
        [
          [1, 0, 1.5, 0, 'Pu-'],
          [4, 0, 0.5, 1.5, 'tri'],
          [3, 0, 1, 2, 'In-'],
          [2, 0, 1, 3, 'do-'],
        ],
        [
          [1, 0, 2, 0, 'ne-'],
          [1, 0, 1, 1, undefined, true],
          [5, -1, 2, 2, 'sia'],
          [5, -1, 1, 3, undefined, true],
        ],
        [
          [7, -1, 1.5, 0, 'Ha-'],
          [2, 0, 0.5, 1.5, 'rum'],
          [1, 0, 1, 2, 'na-'],
          [7, -1, 1, 3, 'ma-'],
        ],
        [
          [5, -1, 3, 0, 'nya'],
          [5, -1, 1, 1, undefined, true],
          [5, -1, 1, 2, undefined, true],
          [0, 0, 1, 3],
        ],
      ]),
    },
    {
      id: 'tenor',
      name: 'Tenor',
      shortName: 'T',
      clef: 'treble',
      color: '#B45309',
      volume: 0.84,
      muted: false,
      solo: false,
      measures: buildMeasures('ik_t', 'C', [
        [
          [3, -1, 1.5, 0, 'I-'],
          [5, -1, 0.5, 1.5, 'bu'],
          [5, -1, 1, 2, 'ki-'],
          [6, -1, 1, 3, 'ta'],
        ],
        [
          [1, 0, 1.5, 0, 'Kar-'],
          [5, -1, 0.5, 1.5, 'ti-'],
          [3, -1, 2, 2, 'ni'],
          [3, -1, 1, 3, undefined, true],
        ],
        [
          [1, 0, 1.5, 0, 'Pu-'],
          [1, 0, 0.5, 1.5, 'tri'],
          [2, 0, 1, 2, 'se-'],
          [1, 0, 1, 3, 'ja-'],
        ],
        [
          [1, 0, 3, 0, 'ti'],
          [1, 0, 1, 1, undefined, true],
          [1, 0, 1, 2, undefined, true],
          [0, 0, 1, 3],
        ],
        [
          [6, -1, 1.5, 0, 'Pu-'],
          [1, 0, 0.5, 1.5, 'tri'],
          [1, 0, 1, 2, 'In-'],
          [7, -1, 1, 3, 'do-'],
        ],
        [
          [5, -1, 2, 0, 'ne-'],
          [5, -1, 1, 1, undefined, true],
          [3, -1, 2, 2, 'sia'],
          [3, -1, 1, 3, undefined, true],
        ],
        [
          [5, -1, 1.5, 0, 'Ha-'],
          [7, -1, 0.5, 1.5, 'rum'],
          [5, -1, 1, 2, 'na-'],
          [4, -1, 1, 3, 'ma-'],
        ],
        [
          [3, -1, 3, 0, 'nya'],
          [3, -1, 1, 1, undefined, true],
          [3, -1, 1, 2, undefined, true],
          [0, 0, 1, 3],
        ],
      ]),
    },
    {
      id: 'bass',
      name: 'Bas',
      shortName: 'B',
      clef: 'bass',
      color: '#0F766E',
      volume: 0.9,
      muted: false,
      solo: false,
      measures: buildMeasures('ik_b', 'C', [
        [
          [1, -1, 1.5, 0, 'I-'],
          [5, -2, 0.5, 1.5, 'bu'],
          [1, -1, 1, 2, 'ki-'],
          [4, -1, 1, 3, 'ta'],
        ],
        [
          [1, -1, 1.5, 0, 'Kar-'],
          [1, -1, 0.5, 1.5, 'ti-'],
          [1, -1, 2, 2, 'ni'],
          [1, -1, 1, 3, undefined, true],
        ],
        [
          [4, -1, 1.5, 0, 'Pu-'],
          [4, -1, 0.5, 1.5, 'tri'],
          [5, -1, 1, 2, 'se-'],
          [6, -1, 1, 3, 'ja-'],
        ],
        [
          [1, -1, 3, 0, 'ti'],
          [1, -1, 1, 1, undefined, true],
          [1, -1, 1, 2, undefined, true],
          [0, 0, 1, 3],
        ],
        [
          [4, -1, 1.5, 0, 'Pu-'],
          [4, -1, 0.5, 1.5, 'tri'],
          [1, -1, 1, 2, 'In-'],
          [5, -2, 1, 3, 'do-'],
        ],
        [
          [1, -1, 2, 0, 'ne-'],
          [1, -1, 1, 1, undefined, true],
          [1, -1, 2, 2, 'sia'],
          [1, -1, 1, 3, undefined, true],
        ],
        [
          [5, -2, 1.5, 0, 'Ha-'],
          [5, -2, 0.5, 1.5, 'rum'],
          [5, -2, 1, 2, 'na-'],
          [5, -2, 1, 3, 'ma-'],
        ],
        [
          [1, -1, 3, 0, 'nya'],
          [1, -1, 1, 1, undefined, true],
          [1, -1, 1, 2, undefined, true],
          [0, 0, 1, 3],
        ],
      ]),
    },
  ],
  chords: [
    { id: 'ch_ik_1', measureIndex: 0, beatOffset: 0, symbol: 'C', notes: [48, 55, 60, 64] },
    { id: 'ch_ik_2', measureIndex: 0, beatOffset: 3, symbol: 'F', notes: [53, 57, 60] },
    { id: 'ch_ik_3', measureIndex: 1, beatOffset: 0, symbol: 'C', notes: [48, 55, 60, 64] },
    { id: 'ch_ik_4', measureIndex: 2, beatOffset: 0, symbol: 'F', notes: [53, 57, 60] },
    { id: 'ch_ik_5', measureIndex: 2, beatOffset: 2, symbol: 'G', notes: [55, 59, 62] },
    { id: 'ch_ik_6', measureIndex: 2, beatOffset: 3, symbol: 'Am', notes: [57, 60, 64] },
    { id: 'ch_ik_7', measureIndex: 3, beatOffset: 0, symbol: 'C', notes: [48, 55, 60, 64] },
    { id: 'ch_ik_8', measureIndex: 4, beatOffset: 0, symbol: 'F', notes: [53, 57, 60] },
    { id: 'ch_ik_9', measureIndex: 4, beatOffset: 2, symbol: 'C', notes: [48, 55, 60, 64] },
    { id: 'ch_ik_10', measureIndex: 4, beatOffset: 3, symbol: 'G7', notes: [43, 50, 55, 59, 65] },
    { id: 'ch_ik_11', measureIndex: 5, beatOffset: 0, symbol: 'C', notes: [48, 55, 60, 64] },
    { id: 'ch_ik_12', measureIndex: 6, beatOffset: 0, symbol: 'G7', notes: [43, 50, 55, 59, 65] },
    { id: 'ch_ik_13', measureIndex: 7, beatOffset: 0, symbol: 'C', notes: [48, 55, 60, 64] },
  ],
  slurTies: [],
};

// ============================================================================
// SAMPLE 4: ODE TO JOY (SIMFONI NO. 9) — Ludwig van Beethoven
// Do = D, 4/4, MM 108, Allegro assai (SATB Choir)
// "Freude, schöner Götterfunken, Tochter aus Elysium..."
// ============================================================================
export const ODE_TO_JOY_SCORE: ScoreData = {
  metadata: {
    title: 'Ode to Joy',
    subtitle: 'Simfoni No. 9 in D minor, Op. 125 — Finale (Koor SATB)',
    composer: 'Ludwig van Beethoven',
    arranger: 'Arr. Koor Klasik SATB',
    lyricist: 'Friedrich Schiller',
    keyRoot: 'D',
    keyMode: 'major',
    timeSignature: { beats: 4, beatType: 4 },
    bpm: 108,
    tempoMarking: 'Allegro assai',
    typographyPreset: 'classic-serif',
    fontSize: 16,
    lineSpacing: 1.25,
  },
  tracks: [
    {
      id: 'soprano',
      name: 'Sopran',
      shortName: 'S',
      clef: 'treble',
      color: '#1E4E79',
      volume: 0.92,
      muted: false,
      solo: false,
      measures: buildMeasures('oj_s', 'D', [
        // M1: Freu-de, schö-ner (3 3 4 5)
        [
          [3, 0, 1, 0, 'Freu-'],
          [3, 0, 1, 1, 'de,'],
          [4, 0, 1, 2, 'schö-'],
          [5, 0, 1, 3, 'ner'],
        ],
        // M2: Göt-ter-fun-ken, (5 4 3 2)
        [
          [5, 0, 1, 0, 'Göt-'],
          [4, 0, 1, 1, 'ter-'],
          [3, 0, 1, 2, 'fun-'],
          [2, 0, 1, 3, 'ken,'],
        ],
        // M3: Toch-ter aus E- (1 1 2 3)
        [
          [1, 0, 1, 0, 'Toch-'],
          [1, 0, 1, 1, 'ter'],
          [2, 0, 1, 2, 'aus'],
          [3, 0, 1, 3, 'E-'],
        ],
        // M4: ly-si-um! (3. 2 2 .)
        [
          [3, 0, 1.5, 0, 'ly-'],
          [2, 0, 0.5, 1.5, 'si-'],
          [2, 0, 2, 2, 'um!'],
          [2, 0, 1, 3, undefined, true],
        ],
        // M5: Wir be-tre-ten (3 3 4 5)
        [
          [3, 0, 1, 0, 'Wir'],
          [3, 0, 1, 1, 'be-'],
          [4, 0, 1, 2, 'tre-'],
          [5, 0, 1, 3, 'ten'],
        ],
        // M6: feu-er-trun-ken, (5 4 3 2)
        [
          [5, 0, 1, 0, 'feu-'],
          [4, 0, 1, 1, 'er-'],
          [3, 0, 1, 2, 'trun-'],
          [2, 0, 1, 3, 'ken,'],
        ],
        // M7: Himm-li-sche, dein (1 1 2 3)
        [
          [1, 0, 1, 0, 'Himm-'],
          [1, 0, 1, 1, 'li-'],
          [2, 0, 1, 2, 'sche,'],
          [3, 0, 1, 3, 'dein'],
        ],
        // M8: Hei-lig-tum! (2. 1 1 .)
        [
          [2, 0, 1.5, 0, 'Hei-'],
          [1, 0, 0.5, 1.5, 'lig-'],
          [1, 0, 2, 2, 'tum!'],
          [1, 0, 1, 3, undefined, true],
        ],
      ]),
    },
    {
      id: 'alto',
      name: 'Alto',
      shortName: 'A',
      clef: 'treble',
      color: '#6D28D9',
      volume: 0.84,
      muted: false,
      solo: false,
      measures: buildMeasures('oj_a', 'D', [
        [
          [1, 0, 1, 0, 'Freu-'],
          [1, 0, 1, 1, 'de,'],
          [2, 0, 1, 2, 'schö-'],
          [1, 0, 1, 3, 'ner'],
        ],
        [
          [1, 0, 1, 0, 'Göt-'],
          [2, 0, 1, 1, 'ter-'],
          [1, 0, 1, 2, 'fun-'],
          [7, -1, 1, 3, 'ken,'],
        ],
        [
          [5, -1, 1, 0, 'Toch-'],
          [5, -1, 1, 1, 'ter'],
          [7, -1, 1, 2, 'aus'],
          [1, 0, 1, 3, 'E-'],
        ],
        [
          [1, 0, 1.5, 0, 'ly-'],
          [7, -1, 0.5, 1.5, 'si-'],
          [7, -1, 2, 2, 'um!'],
          [7, -1, 1, 3, undefined, true],
        ],
        [
          [1, 0, 1, 0, 'Wir'],
          [1, 0, 1, 1, 'be-'],
          [2, 0, 1, 2, 'tre-'],
          [1, 0, 1, 3, 'ten'],
        ],
        [
          [1, 0, 1, 0, 'feu-'],
          [6, -1, 1, 1, 'er-'],
          [1, 0, 1, 2, 'trun-'],
          [7, -1, 1, 3, 'ken,'],
        ],
        [
          [5, -1, 1, 0, 'Himm-'],
          [5, -1, 1, 1, 'li-'],
          [6, -1, 1, 2, 'sche,'],
          [1, 0, 1, 3, 'dein'],
        ],
        [
          [7, -1, 1.5, 0, 'Hei-'],
          [5, -1, 0.5, 1.5, 'lig-'],
          [5, -1, 2, 2, 'tum!'],
          [5, -1, 1, 3, undefined, true],
        ],
      ]),
    },
    {
      id: 'tenor',
      name: 'Tenor',
      shortName: 'T',
      clef: 'treble',
      color: '#B45309',
      volume: 0.84,
      muted: false,
      solo: false,
      measures: buildMeasures('oj_t', 'D', [
        [
          [5, -1, 1, 0, 'Freu-'],
          [5, -1, 1, 1, 'de,'],
          [7, -1, 1, 2, 'schö-'],
          [5, -1, 1, 3, 'ner'],
        ],
        [
          [5, -1, 1, 0, 'Göt-'],
          [7, -1, 1, 1, 'ter-'],
          [5, -1, 1, 2, 'fun-'],
          [5, -1, 1, 3, 'ken,'],
        ],
        [
          [3, -1, 1, 0, 'Toch-'],
          [3, -1, 1, 1, 'ter'],
          [5, -1, 1, 2, 'aus'],
          [5, -1, 1, 3, 'E-'],
        ],
        [
          [5, -1, 1.5, 0, 'ly-'],
          [5, -1, 0.5, 1.5, 'si-'],
          [5, -1, 2, 2, 'um!'],
          [5, -1, 1, 3, undefined, true],
        ],
        [
          [5, -1, 1, 0, 'Wir'],
          [5, -1, 1, 1, 'be-'],
          [7, -1, 1, 2, 'tre-'],
          [5, -1, 1, 3, 'ten'],
        ],
        [
          [5, -1, 1, 0, 'feu-'],
          [1, 0, 1, 1, 'er-'],
          [5, -1, 1, 2, 'trun-'],
          [5, -1, 1, 3, 'ken,'],
        ],
        [
          [3, -1, 1, 0, 'Himm-'],
          [3, -1, 1, 1, 'li-'],
          [4, -1, 1, 2, 'sche,'],
          [5, -1, 1, 3, 'dein'],
        ],
        [
          [4, -1, 1.5, 0, 'Hei-'],
          [3, -1, 0.5, 1.5, 'lig-'],
          [3, -1, 2, 2, 'tum!'],
          [3, -1, 1, 3, undefined, true],
        ],
      ]),
    },
    {
      id: 'bass',
      name: 'Bas',
      shortName: 'B',
      clef: 'bass',
      color: '#0F766E',
      volume: 0.9,
      muted: false,
      solo: false,
      measures: buildMeasures('oj_b', 'D', [
        [
          [1, -1, 1, 0, 'Freu-'],
          [1, -1, 1, 1, 'de,'],
          [5, -2, 1, 2, 'schö-'],
          [1, -1, 1, 3, 'ner'],
        ],
        [
          [1, -1, 1, 0, 'Göt-'],
          [5, -2, 1, 1, 'ter-'],
          [1, -1, 1, 2, 'fun-'],
          [5, -2, 1, 3, 'ken,'],
        ],
        [
          [1, -1, 1, 0, 'Toch-'],
          [1, -1, 1, 1, 'ter'],
          [5, -2, 1, 2, 'aus'],
          [1, -1, 1, 3, 'E-'],
        ],
        [
          [1, -1, 1.5, 0, 'ly-'],
          [5, -2, 0.5, 1.5, 'si-'],
          [5, -2, 2, 2, 'um!'],
          [5, -2, 1, 3, undefined, true],
        ],
        [
          [1, -1, 1, 0, 'Wir'],
          [1, -1, 1, 1, 'be-'],
          [5, -2, 1, 2, 'tre-'],
          [1, -1, 1, 3, 'ten'],
        ],
        [
          [1, -1, 1, 0, 'feu-'],
          [4, -1, 1, 1, 'er-'],
          [1, -1, 1, 2, 'trun-'],
          [5, -2, 1, 3, 'ken,'],
        ],
        [
          [1, -1, 1, 0, 'Himm-'],
          [1, -1, 1, 1, 'li-'],
          [4, -1, 1, 2, 'sche,'],
          [5, -2, 1, 3, 'dein'],
        ],
        [
          [5, -2, 1.5, 0, 'Hei-'],
          [1, -1, 0.5, 1.5, 'lig-'],
          [1, -1, 2, 2, 'tum!'],
          [1, -1, 1, 3, undefined, true],
        ],
      ]),
    },
  ],
  chords: [
    { id: 'ch_oj_1', measureIndex: 0, beatOffset: 0, symbol: 'D', notes: [50, 57, 62, 66] },
    { id: 'ch_oj_2', measureIndex: 0, beatOffset: 2, symbol: 'A7', notes: [45, 52, 57, 61, 67] },
    { id: 'ch_oj_3', measureIndex: 0, beatOffset: 3, symbol: 'D', notes: [50, 57, 62, 66] },
    { id: 'ch_oj_4', measureIndex: 1, beatOffset: 1, symbol: 'A7', notes: [45, 52, 57, 61, 67] },
    { id: 'ch_oj_5', measureIndex: 1, beatOffset: 2, symbol: 'D', notes: [50, 57, 62, 66] },
    { id: 'ch_oj_6', measureIndex: 1, beatOffset: 3, symbol: 'A', notes: [45, 52, 57, 61] },
    { id: 'ch_oj_7', measureIndex: 2, beatOffset: 0, symbol: 'D', notes: [50, 57, 62, 66] },
    { id: 'ch_oj_8', measureIndex: 2, beatOffset: 2, symbol: 'A', notes: [45, 52, 57, 61] },
    { id: 'ch_oj_9', measureIndex: 2, beatOffset: 3, symbol: 'D', notes: [50, 57, 62, 66] },
    { id: 'ch_oj_10', measureIndex: 3, beatOffset: 1.5, symbol: 'A', notes: [45, 52, 57, 61] },
    { id: 'ch_oj_11', measureIndex: 4, beatOffset: 0, symbol: 'D', notes: [50, 57, 62, 66] },
    { id: 'ch_oj_12', measureIndex: 4, beatOffset: 2, symbol: 'A7', notes: [45, 52, 57, 61, 67] },
    { id: 'ch_oj_13', measureIndex: 4, beatOffset: 3, symbol: 'D', notes: [50, 57, 62, 66] },
    { id: 'ch_oj_14', measureIndex: 5, beatOffset: 1, symbol: 'G', notes: [55, 59, 62] },
    { id: 'ch_oj_15', measureIndex: 5, beatOffset: 2, symbol: 'D', notes: [50, 57, 62, 66] },
    { id: 'ch_oj_16', measureIndex: 5, beatOffset: 3, symbol: 'A', notes: [45, 52, 57, 61] },
    { id: 'ch_oj_17', measureIndex: 6, beatOffset: 0, symbol: 'D', notes: [50, 57, 62, 66] },
    { id: 'ch_oj_18', measureIndex: 6, beatOffset: 2, symbol: 'Em7/G', notes: [55, 59, 62, 64] },
    { id: 'ch_oj_19', measureIndex: 6, beatOffset: 3, symbol: 'D/A', notes: [45, 50, 57, 66] },
    { id: 'ch_oj_20', measureIndex: 7, beatOffset: 0, symbol: 'A7', notes: [45, 52, 57, 61, 67] },
    { id: 'ch_oj_21', measureIndex: 7, beatOffset: 1.5, symbol: 'D', notes: [50, 57, 62, 66] },
  ],
  slurTies: [],
};

// ============================================================================
// SAMPLE 5: MALAM KUDUS (STILLE NACHT) — Franz Xaver Gruber (1818, Domain Publik)
// Do = C, 3/4 -> 4/4 (Koda), MM 72, Andante cantabile (Edisi Cetak PML SATB)
// Terjemahan bebas domain publik berbahasa Indonesia — memamerkan fitur lengkap:
// tanda ulang (||: :||), tanda latihan (Bait/Refren/Koda), perubahan birama 3/4->4/4,
// beam parsial 1/16 & stub, beam 1/8 tunggal, dinamika, koma napas, melisma, & slur lintas baris.
// ============================================================================
const MALAM_KUDUS_MEASURE_CONFIG: Record<number, MeasureExtraConfig> = {
  0: { barlineType: 'repeat-left', rehearsalMark: 'Bait' },
  3: { barlineType: 'repeat-right' },
  4: { rehearsalMark: 'Refren' },
  9: { barlineType: 'double' },
  10: { rehearsalMark: 'Koda', timeSignature: { beats: 4, beatType: 4 } },
  11: { barlineType: 'final', timeSignature: { beats: 4, beatType: 4 } },
};

export const MALAM_KUDUS_SCORE: ScoreData = {
  metadata: {
    title: 'Malam Kudus (Stille Nacht)',
    subtitle: 'Edisi Cetak PML — Lagu Natal Domain Publik (Koor SATB)',
    composer: 'Franz Xaver Gruber (1818)',
    arranger: 'Arr. Paduan Suara SATB (Domain Publik)',
    lyricist: 'Terjemahan Bebas dari Joseph Mohr (1818)',
    keyRoot: 'C',
    keyMode: 'major',
    timeSignature: { beats: 3, beatType: 4 },
    bpm: 72,
    tempoMarking: 'Andante cantabile',
    typographyPreset: 'vintage-choral',
    fontSize: 16,
    lineSpacing: 1.25,
    aesthetics: {
      paperTone: 'warm-choral',
      smartLayoutEnabled: true,
      smartLayoutMode: 'balanced',
    },
  },
  tracks: [
    {
      id: 'soprano',
      name: 'Sopran',
      shortName: 'S',
      clef: 'treble',
      color: '#1E4E79',
      volume: 0.92,
      muted: false,
      solo: false,
      measures: buildMeasures(
        'mk_s',
        'C',
        [
          // M1 (3/4, Bait, ||:, p): Ma-lam ku-
          [
            [5, 0, 1.5, 0, 'Ma-', false, { dynamic: 'p' }],
            [5, 0, 0.5, 1, undefined, true],
            [6, 0, 0.5, 1.5, 'lam'],
            [5, 0, 1, 2, 'ku-'],
          ],
          // M2 (3/4): dus, (melisma + koma napas)
          [
            [3, 0, 3, 0, 'dus,'],
            [3, 0, 1, 1, undefined, true],
            [3, 0, 1, 2, undefined, true, { breathMark: true }],
          ],
          // M3 (3/4, mp): su-nyi se-
          [
            [5, 0, 1.5, 0, 'su-', false, { dynamic: 'mp' }],
            [5, 0, 0.5, 1, undefined, true],
            [6, 0, 0.5, 1.5, 'nyi'],
            [5, 0, 1, 2, 'se-'],
          ],
          // M4 (3/4, :||): nyap.
          [
            [3, 0, 3, 0, 'nyap.'],
            [3, 0, 1, 1, undefined, true],
            [3, 0, 1, 2, undefined, true, { breathMark: true }],
          ],
          // M5 (3/4, Refren, mf): Bin-tang (oktaf atas)
          [
            [2, 1, 2, 0, 'Bin-', false, { dynamic: 'mf' }],
            [2, 1, 1, 1, undefined, true],
            [2, 1, 1, 2, 'tang'],
          ],
          // M6 (3/4): t'rang,
          [
            [7, 0, 3, 0, "t'rang,"],
            [7, 0, 1, 1, undefined, true],
            [7, 0, 1, 2, undefined, true, { breathMark: true }],
          ],
          // M7 (3/4, f): da-mai___ di (beam parsial 1/8 + dua 1/16 di atas oktaf 1̇ + melisma)
          [
            [1, 1, 1, 0, 'da-', false, { dynamic: 'f' }],
            [1, 1, 0.5, 1, 'mai'],
            [7, 0, 0.25, 1.5],
            [6, 0, 0.25, 1.75, undefined, false, { isMelismaEnd: true }],
            [5, 0, 1, 2, 'di'],
          ],
          // M8 (3/4): bu-mi te- (dotted 1/8 + 1/16 stub + tanda hubung & slur lintas baris)
          [
            [5, 0, 1, 0, 'bu-'],
            [5, 0, 1, 1, 'mi'],
            [5, 0, 0.75, 2, 'te-'],
            [6, 0, 0.25, 2.75],
          ],
          // M9 (3/4, mf): nang, ti-dur-lah (pendaratan slur lintas baris)
          [
            [1, 1, 1, 0, 'nang,', false, { dynamic: 'mf' }],
            [7, 0, 0.5, 1, 'ti-'],
            [6, 0, 0.5, 1.5, 'dur-'],
            [5, 0, 1, 2, 'lah'],
          ],
          // M10 (3/4, ||, mp): se-jah-te- (beam 1/8 tunggal pada ketukan 2)
          [
            [5, 0, 1.5, 0, 'se-', false, { dynamic: 'mp' }],
            [4, 0, 0.5, 1.5, 'jah-'],
            [2, 0, 1, 2, 'te-'],
          ],
          // M11 (4/4, Koda, p): ra. (napas) A-
          [
            [1, 0, 2, 0, 'ra.', false, { dynamic: 'p' }],
            [1, 0, 1, 1, undefined, true, { breathMark: true }],
            [4, 0, 2, 2, 'A-'],
            [4, 0, 1, 3, undefined, true],
          ],
          // M12 (4/4, final, pp): min.
          [
            [3, 0, 3, 0, 'min.', false, { dynamic: 'pp' }],
            [3, 0, 1, 1, undefined, true],
            [3, 0, 1, 2, undefined, true],
            [0, 0, 1, 3],
          ],
        ],
        MALAM_KUDUS_MEASURE_CONFIG
      ),
    },
    {
      id: 'alto',
      name: 'Alto',
      shortName: 'A',
      clef: 'treble',
      color: '#6D28D9',
      volume: 0.84,
      muted: false,
      solo: false,
      measures: buildMeasures(
        'mk_a',
        'C',
        [
          [
            [3, 0, 1.5, 0, 'Ma-', false, { dynamic: 'p' }],
            [3, 0, 0.5, 1, undefined, true],
            [4, 0, 0.5, 1.5, 'lam'],
            [3, 0, 1, 2, 'ku-'],
          ],
          [
            [1, 0, 3, 0, 'dus,'],
            [1, 0, 1, 1, undefined, true],
            [1, 0, 1, 2, undefined, true, { breathMark: true }],
          ],
          [
            [3, 0, 1.5, 0, 'su-', false, { dynamic: 'mp' }],
            [3, 0, 0.5, 1, undefined, true],
            [4, 0, 0.5, 1.5, 'nyi'],
            [3, 0, 1, 2, 'se-'],
          ],
          [
            [1, 0, 3, 0, 'nyap.'],
            [1, 0, 1, 1, undefined, true],
            [1, 0, 1, 2, undefined, true, { breathMark: true }],
          ],
          [
            [5, 0, 2, 0, 'Bin-', false, { dynamic: 'mf' }],
            [5, 0, 1, 1, undefined, true],
            [5, 0, 1, 2, 'tang'],
          ],
          [
            [4, 0, 3, 0, "t'rang,"],
            [4, 0, 1, 1, undefined, true],
            [4, 0, 1, 2, undefined, true, { breathMark: true }],
          ],
          [
            [5, 0, 1, 0, 'da-', false, { dynamic: 'f' }],
            [5, 0, 0.5, 1, 'mai'],
            [4, 0, 0.25, 1.5],
            [4, 0, 0.25, 1.75, undefined, false, { isMelismaEnd: true }],
            [3, 0, 1, 2, 'di'],
          ],
          [
            [3, 0, 1, 0, 'bu-'],
            [3, 0, 1, 1, 'mi'],
            [3, 0, 0.75, 2, 'te-'],
            [4, 0, 0.25, 2.75],
          ],
          [
            [6, 0, 1, 0, 'nang,', false, { dynamic: 'mf' }],
            [5, 0, 0.5, 1, 'ti-'],
            [4, 0, 0.5, 1.5, 'dur-'],
            [3, 0, 1, 2, 'lah'],
          ],
          [
            [2, 0, 1.5, 0, 'se-', false, { dynamic: 'mp' }],
            [2, 0, 0.5, 1.5, 'jah-'],
            [7, -1, 1, 2, 'te-'],
          ],
          [
            [1, 0, 2, 0, 'ra.', false, { dynamic: 'p' }],
            [1, 0, 1, 1, undefined, true, { breathMark: true }],
            [1, 0, 2, 2, 'A-'],
            [1, 0, 1, 3, undefined, true],
          ],
          [
            [1, 0, 3, 0, 'min.', false, { dynamic: 'pp' }],
            [1, 0, 1, 1, undefined, true],
            [1, 0, 1, 2, undefined, true],
            [0, 0, 1, 3],
          ],
        ],
        MALAM_KUDUS_MEASURE_CONFIG
      ),
    },
    {
      id: 'tenor',
      name: 'Tenor',
      shortName: 'T',
      clef: 'treble',
      color: '#B45309',
      volume: 0.84,
      muted: false,
      solo: false,
      measures: buildMeasures(
        'mk_t',
        'C',
        [
          [
            [1, 0, 1.5, 0, 'Ma-', false, { dynamic: 'p' }],
            [1, 0, 0.5, 1, undefined, true],
            [1, 0, 0.5, 1.5, 'lam'],
            [1, 0, 1, 2, 'ku-'],
          ],
          [
            [5, -1, 3, 0, 'dus,'],
            [5, -1, 1, 1, undefined, true],
            [5, -1, 1, 2, undefined, true, { breathMark: true }],
          ],
          [
            [1, 0, 1.5, 0, 'su-', false, { dynamic: 'mp' }],
            [1, 0, 0.5, 1, undefined, true],
            [1, 0, 0.5, 1.5, 'nyi'],
            [1, 0, 1, 2, 'se-'],
          ],
          [
            [5, -1, 3, 0, 'nyap.'],
            [5, -1, 1, 1, undefined, true],
            [5, -1, 1, 2, undefined, true, { breathMark: true }],
          ],
          [
            [7, -1, 2, 0, 'Bin-', false, { dynamic: 'mf' }],
            [7, -1, 1, 1, undefined, true],
            [7, -1, 1, 2, 'tang'],
          ],
          [
            [2, 0, 3, 0, "t'rang,"],
            [2, 0, 1, 1, undefined, true],
            [2, 0, 1, 2, undefined, true, { breathMark: true }],
          ],
          [
            [3, 0, 1, 0, 'da-', false, { dynamic: 'f' }],
            [3, 0, 1, 1, 'mai'],
            [1, 0, 1, 2, 'di'],
          ],
          [
            [1, 0, 1, 0, 'bu-'],
            [1, 0, 1, 1, 'mi'],
            [1, 0, 1, 2, 'te-'],
          ],
          [
            [4, 0, 1, 0, 'nang,', false, { dynamic: 'mf' }],
            [2, 0, 0.5, 1, 'ti-'],
            [1, 0, 0.5, 1.5, 'dur-'],
            [1, 0, 1, 2, 'lah'],
          ],
          [
            [7, -1, 1.5, 0, 'se-', false, { dynamic: 'mp' }],
            [6, -1, 0.5, 1.5, 'jah-'],
            [5, -1, 1, 2, 'te-'],
          ],
          [
            [5, -1, 2, 0, 'ra.', false, { dynamic: 'p' }],
            [5, -1, 1, 1, undefined, true, { breathMark: true }],
            [6, -1, 2, 2, 'A-'],
            [6, -1, 1, 3, undefined, true],
          ],
          [
            [5, -1, 3, 0, 'min.', false, { dynamic: 'pp' }],
            [5, -1, 1, 1, undefined, true],
            [5, -1, 1, 2, undefined, true],
            [0, 0, 1, 3],
          ],
        ],
        MALAM_KUDUS_MEASURE_CONFIG
      ),
    },
    {
      id: 'bass',
      name: 'Bas',
      shortName: 'B',
      clef: 'bass',
      color: '#0F766E',
      volume: 0.9,
      muted: false,
      solo: false,
      measures: buildMeasures(
        'mk_b',
        'C',
        [
          [
            [1, -1, 1.5, 0, 'Ma-', false, { dynamic: 'p' }],
            [1, -1, 0.5, 1, undefined, true],
            [4, -1, 0.5, 1.5, 'lam'],
            [1, -1, 1, 2, 'ku-'],
          ],
          [
            [1, -1, 3, 0, 'dus,'],
            [1, -1, 1, 1, undefined, true],
            [1, -1, 1, 2, undefined, true, { breathMark: true }],
          ],
          [
            [1, -1, 1.5, 0, 'su-', false, { dynamic: 'mp' }],
            [1, -1, 0.5, 1, undefined, true],
            [4, -1, 0.5, 1.5, 'nyi'],
            [1, -1, 1, 2, 'se-'],
          ],
          [
            [1, -1, 3, 0, 'nyap.'],
            [1, -1, 1, 1, undefined, true],
            [1, -1, 1, 2, undefined, true, { breathMark: true }],
          ],
          [
            [5, -2, 2, 0, 'Bin-', false, { dynamic: 'mf' }],
            [5, -2, 1, 1, undefined, true],
            [5, -2, 1, 2, 'tang'],
          ],
          [
            [5, -2, 3, 0, "t'rang,"],
            [5, -2, 1, 1, undefined, true],
            [5, -2, 1, 2, undefined, true, { breathMark: true }],
          ],
          [
            [1, -1, 1, 0, 'da-', false, { dynamic: 'f' }],
            [1, -1, 1, 1, 'mai'],
            [1, -1, 1, 2, 'di'],
          ],
          [
            [1, -1, 1, 0, 'bu-'],
            [1, -1, 1, 1, 'mi'],
            [1, -1, 1, 2, 'te-'],
          ],
          [
            [4, -1, 1, 0, 'nang,', false, { dynamic: 'mf' }],
            [4, -1, 0.5, 1, 'ti-'],
            [4, -1, 0.5, 1.5, 'dur-'],
            [1, -1, 1, 2, 'lah'],
          ],
          [
            [5, -2, 1.5, 0, 'se-', false, { dynamic: 'mp' }],
            [5, -2, 0.5, 1.5, 'jah-'],
            [5, -2, 1, 2, 'te-'],
          ],
          [
            [1, -1, 2, 0, 'ra.', false, { dynamic: 'p' }],
            [1, -1, 1, 1, undefined, true, { breathMark: true }],
            [4, -1, 2, 2, 'A-'],
            [4, -1, 1, 3, undefined, true],
          ],
          [
            [1, -1, 3, 0, 'min.', false, { dynamic: 'pp' }],
            [1, -1, 1, 1, undefined, true],
            [1, -1, 1, 2, undefined, true],
            [0, 0, 1, 3],
          ],
        ],
        MALAM_KUDUS_MEASURE_CONFIG
      ),
    },
  ],
  chords: [
    { id: 'ch_mk_1', measureIndex: 0, beatOffset: 0, symbol: 'C', notes: [48, 55, 60, 64] },
    { id: 'ch_mk_2', measureIndex: 0, beatOffset: 1.5, symbol: 'F/C', notes: [48, 53, 57, 60] },
    { id: 'ch_mk_3', measureIndex: 0, beatOffset: 2, symbol: 'C', notes: [48, 55, 60, 64] },
    { id: 'ch_mk_4', measureIndex: 1, beatOffset: 0, symbol: 'C', notes: [48, 55, 60, 64] },
    { id: 'ch_mk_5', measureIndex: 2, beatOffset: 0, symbol: 'C', notes: [48, 55, 60, 64] },
    { id: 'ch_mk_6', measureIndex: 2, beatOffset: 1.5, symbol: 'F/C', notes: [48, 53, 57, 60] },
    { id: 'ch_mk_7', measureIndex: 2, beatOffset: 2, symbol: 'C', notes: [48, 55, 60, 64] },
    { id: 'ch_mk_8', measureIndex: 3, beatOffset: 0, symbol: 'C', notes: [48, 55, 60, 64] },
    { id: 'ch_mk_9', measureIndex: 4, beatOffset: 0, symbol: 'G7', notes: [43, 50, 55, 59, 65] },
    { id: 'ch_mk_10', measureIndex: 5, beatOffset: 0, symbol: 'G7', notes: [43, 50, 55, 59, 65] },
    { id: 'ch_mk_11', measureIndex: 6, beatOffset: 0, symbol: 'C', notes: [48, 55, 60, 64] },
    { id: 'ch_mk_12', measureIndex: 7, beatOffset: 0, symbol: 'C', notes: [48, 55, 60, 64] },
    { id: 'ch_mk_13', measureIndex: 8, beatOffset: 0, symbol: 'F', notes: [53, 57, 60, 65] },
    { id: 'ch_mk_14', measureIndex: 8, beatOffset: 2, symbol: 'C', notes: [48, 55, 60, 64] },
    { id: 'ch_mk_15', measureIndex: 9, beatOffset: 0, symbol: 'G7', notes: [43, 50, 55, 59, 65] },
    { id: 'ch_mk_16', measureIndex: 10, beatOffset: 0, symbol: 'C', notes: [48, 55, 60, 64] },
    { id: 'ch_mk_17', measureIndex: 10, beatOffset: 2, symbol: 'F', notes: [53, 57, 60, 65] },
    { id: 'ch_mk_18', measureIndex: 11, beatOffset: 0, symbol: 'C', notes: [48, 55, 60, 64] },
  ],
  slurTies: [
    // Melisma flourish slur in M7 Soprano (1̇ 7 6)
    {
      id: 'slur_mk_1',
      type: 'slur',
      trackId: 'soprano',
      startMeasureIndex: 6,
      startNoteId: 'mk_s_m7_2',
      endMeasureIndex: 6,
      endNoteId: 'mk_s_m7_4',
      direction: 'above',
      curvature: 14,
      thickness: 1.6,
      startXOffset: 0,
      startYOffset: -6,
      endXOffset: 0,
      endYOffset: -6,
      controlPointOffset: 0,
    },
    // Cross-system phrasing slur spanning System 1 (M8) -> System 2 (M9)
    {
      id: 'slur_mk_cross',
      type: 'slur',
      trackId: 'soprano',
      startMeasureIndex: 7,
      startNoteId: 'mk_s_m8_3',
      endMeasureIndex: 8,
      endNoteId: 'mk_s_m9_1',
      direction: 'above',
      curvature: 15,
      thickness: 1.6,
      startXOffset: 0,
      startYOffset: 0,
      endXOffset: 0,
      endYOffset: 0,
      controlPointOffset: 0,
    },
    // Legato Plagal Amen cadence slur (M11 -> M12)
    {
      id: 'slur_mk_amen',
      type: 'slur',
      trackId: 'soprano',
      startMeasureIndex: 10,
      startNoteId: 'mk_s_m11_3',
      endMeasureIndex: 11,
      endNoteId: 'mk_s_m12_1',
      direction: 'above',
      curvature: 13,
      thickness: 1.6,
      startXOffset: 0,
      startYOffset: 0,
      endXOffset: 0,
      endYOffset: 0,
      controlPointOffset: 0,
    },
  ],
};

export const SAMPLE_SCORES: Record<string, ScoreData> = {
  malam_kudus: MALAM_KUDUS_SCORE,
  indonesia_raya: INDONESIA_RAYA_SCORE,
  bagimu_negeri: BAGIMU_NEGERI_SCORE,
  ibu_kita_kartini: IBU_KITA_KARTINI_SCORE,
  ode_to_joy: ODE_TO_JOY_SCORE,
};
