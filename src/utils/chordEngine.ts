import { PitchClass, ChordItem } from '../types/music';
import { ROOT_MIDI_OFFSETS, PITCH_CLASS_NAMES } from './musicTheory';

// Intervals for chord qualities
export const CHORD_INTERVALS: Record<string, number[]> = {
  '': [0, 4, 7], // major
  'maj': [0, 4, 7],
  'm': [0, 3, 7], // minor
  'min': [0, 3, 7],
  '7': [0, 4, 7, 10], // dominant 7
  'maj7': [0, 4, 7, 11],
  'm7': [0, 3, 7, 10],
  'min7': [0, 3, 7, 10],
  'dim': [0, 3, 6],
  'dim7': [0, 3, 6, 9],
  'm7b5': [0, 3, 6, 10],
  'aug': [0, 4, 8],
  'sus4': [0, 5, 7],
  'sus2': [0, 2, 7],
  '6': [0, 4, 7, 9],
  'm6': [0, 3, 7, 9],
  '9': [0, 4, 7, 10, 14],
};

export interface ChordParseResult {
  root: PitchClass;
  quality: string;
  bass?: PitchClass;
  midiNotes: number[]; // e.g. [60, 64, 67]
  romanNumeral?: string; // e.g. "I", "IV", "V7"
}

/**
 * Parses chord symbol string like "C", "G7", "Am", "Dm/F", "F#m", "Bb", "C/E"
 */
export function parseChordSymbol(symbol: string, keyRoot: PitchClass = 'C'): ChordParseResult | null {
  const clean = symbol.trim();
  if (!clean) return null;

  // Split slash bass if present (e.g. C/E)
  const [chordPart, bassPart] = clean.split('/');

  // Find root note
  let root = '';
  let quality = '';

  if (chordPart.length >= 2 && (chordPart[1] === '#' || chordPart[1] === 'b')) {
    root = chordPart.slice(0, 2);
    quality = chordPart.slice(2);
  } else {
    root = chordPart.slice(0, 1);
    quality = chordPart.slice(1);
  }

  // Normalize root
  const rootCapitalized = (root.charAt(0).toUpperCase() + root.slice(1)) as PitchClass;
  const rootOffset = ROOT_MIDI_OFFSETS[rootCapitalized];
  if (rootOffset === undefined) return null;

  // Find intervals
  const normalizedQuality = quality.toLowerCase();
  let intervals = CHORD_INTERVALS[normalizedQuality];
  if (!intervals) {
    if (normalizedQuality.startsWith('m') && !normalizedQuality.startsWith('maj')) {
      intervals = CHORD_INTERVALS['m'];
    } else {
      intervals = CHORD_INTERVALS[''];
    }
  }

  // Generate base voicing around C4 (MIDI 60)
  const baseRootMidi = 60 + rootOffset;
  const midiNotes = intervals.map(iv => baseRootMidi + iv);

  // If bass note is specified (slash chord)
  if (bassPart) {
    const bassCap = (bassPart.charAt(0).toUpperCase() + bassPart.slice(1)) as PitchClass;
    const bassOffset = ROOT_MIDI_OFFSETS[bassCap];
    if (bassOffset !== undefined) {
      const bassMidi = 48 + bassOffset; // octave lower C3
      midiNotes.unshift(bassMidi);
    }
  }

  const romanNumeral = getRomanNumeral(rootCapitalized, quality, keyRoot);

  return {
    root: rootCapitalized,
    quality: quality || 'maj',
    bass: bassPart ? (bassPart as PitchClass) : undefined,
    midiNotes,
    romanNumeral,
  };
}

/**
 * Calculate Roman Numeral degree in current key (e.g. Key G: G=I, C=IV, D=V, Em=vi)
 */
export function getRomanNumeral(root: PitchClass, quality: string, keyRoot: PitchClass): string {
  const keyOffset = ROOT_MIDI_OFFSETS[keyRoot] || 0;
  const rootOffset = ROOT_MIDI_OFFSETS[root] || 0;
  const semitonesFromKey = ((rootOffset - keyOffset) % 12 + 12) % 12;

  const isMinor = quality.toLowerCase().startsWith('m') && !quality.toLowerCase().startsWith('maj');
  const isDim = quality.toLowerCase().includes('dim');
  const has7 = quality.includes('7');

  const DEGREE_ROMAN: Record<number, { major: string; minor: string }> = {
    0: { major: 'I', minor: 'i' },
    1: { major: 'bII', minor: 'bii' },
    2: { major: 'II', minor: 'ii' },
    3: { major: 'bIII', minor: 'biii' },
    4: { major: 'III', minor: 'iii' },
    5: { major: 'IV', minor: 'iv' },
    6: { major: '#IV', minor: '#iv' },
    7: { major: 'V', minor: 'v' },
    8: { major: 'bVI', minor: 'bvi' },
    9: { major: 'VI', minor: 'vi' },
    10: { major: 'bVII', minor: 'bvii' },
    11: { major: 'VII', minor: 'vii°' },
  };

  const baseRoman = DEGREE_ROMAN[semitonesFromKey];
  if (!baseRoman) return root;

  let numeral = isMinor ? baseRoman.minor : baseRoman.major;
  if (isDim) numeral += '°';
  if (has7) numeral += '7';

  return numeral;
}

/**
 * Voicing suggestions for Choir SATB or Piano
 */
export interface VoicingSuggestion {
  name: string;
  description: string;
  midiNotes: number[]; // [Bass, Tenor, Alto, Soprano]
}

export function generateVoicingSuggestions(symbol: string, keyRoot: PitchClass): VoicingSuggestion[] {
  const parsed = parseChordSymbol(symbol, keyRoot);
  if (!parsed) return [];

  const rootMidi = 48 + ROOT_MIDI_OFFSETS[parsed.root]; // Bass register (C3)
  const isMinor = parsed.quality.toLowerCase().startsWith('m') && !parsed.quality.toLowerCase().startsWith('maj');
  const thirdOffset = isMinor ? 3 : 4;
  const fifthOffset = 7;
  const has7 = parsed.quality.includes('7');
  const seventhOffset = parsed.quality.toLowerCase().includes('maj7') ? 11 : 10;

  return [
    {
      name: 'Posisi Dasar SATB (Root Position)',
      description: 'Bas: Nada dasar, Tenor: Kwint, Alto: Nada dasar atas, Sopran: Terts',
      midiNotes: [
        rootMidi, // Bas (root)
        rootMidi + 12 + fifthOffset, // Tenor (5th)
        rootMidi + 24, // Alto (octave root)
        rootMidi + 24 + thirdOffset, // Sopran (3rd)
      ],
    },
    {
      name: 'Inversi Pertama (1st Inversion - Terts di Bas)',
      description: 'Bas memainkan nada ke-3, memberikan transisi melodi bas yang halus',
      midiNotes: [
        rootMidi + thirdOffset, // Bas (3rd)
        rootMidi + 12 + fifthOffset, // Tenor (5th)
        rootMidi + 24, // Alto (root)
        rootMidi + 24 + (has7 ? seventhOffset : 12), // Sopran (7th atau root atas)
      ],
    },
    {
      name: 'Koor Harmoni Terbuka (Open Voicing)',
      description: 'Penyebaran jarak lebar yang megah khas paduan suara katedral',
      midiNotes: [
        rootMidi, // Bas
        rootMidi + 12 + fifthOffset, // Tenor
        rootMidi + 24 + thirdOffset, // Alto
        rootMidi + 36, // Sopran
      ],
    },
    {
      name: 'Inversi Kedua (2nd Inversion - Kwint di Bas)',
      description: 'Bas memainkan nada ke-5 (kadens 6/4)',
      midiNotes: [
        rootMidi + fifthOffset - 12, // Bas (5th low)
        rootMidi + 12, // Tenor (root)
        rootMidi + 12 + thirdOffset, // Alto (3rd)
        rootMidi + 24, // Sopran (root high)
      ],
    },
  ];
}

/**
 * Progression styles for Indonesian choral and national sheet music
 */
export interface ProgressionPreset {
  id: string;
  name: string;
  description: string;
  degrees: string[]; // Roman numerals
}

export const PROGRESSION_PRESETS: ProgressionPreset[] = [
  {
    id: 'mars-nasional',
    name: 'Mars & Lagu Perjuangan Nasional',
    description: 'Progresi diatonis megah berkharisma (I - IV - I - V - I - IV - V7 - I) khas lagu wajib Indonesia',
    degrees: ['I', 'IV', 'I', 'V', 'I', 'IV', 'V7', 'I'],
  },
  {
    id: 'balada-koor',
    name: 'Balada Koor Melankolis',
    description: 'Harmoni paduan suara syahdu emosional (vi - IV - I - V - vi - ii - V7 - I)',
    degrees: ['vi', 'IV', 'I', 'V', 'vi', 'ii', 'V7', 'I'],
  },
  {
    id: 'paduan-suara-klasik',
    name: 'Paduan Suara Klasik (Siklus Kwint)',
    description: 'Progresi standar koor polifonik SATB (I - vi - ii - V7 - I - IV - V7 - I)',
    degrees: ['I', 'vi', 'ii', 'V7', 'I', 'IV', 'V7', 'I'],
  },
  {
    id: 'pop-indonesia',
    name: 'Pop Indonesia & Akor 4-Birama',
    description: 'Rangkaian akor populer universal (I - V - vi - IV)',
    degrees: ['I', 'V', 'vi', 'IV'],
  },
  {
    id: 'keroncong-langgam',
    name: 'Keroncong & Langgam Nusantara',
    description: 'Akor khas irama keroncong dengan peralihan dominan (I - I7 - IV - iv - I - V7 - I)',
    degrees: ['I', 'I7', 'IV', 'iv', 'I', 'V7', 'I'],
  },
  {
    id: 'plagal-kidung',
    name: 'Kadens Plagal (Kidung & Nyanyian Gereja)',
    description: 'Penutup doa / Amin yang damai (I - IV - I - V - IV - I)',
    degrees: ['I', 'IV', 'I', 'V', 'IV', 'I'],
  },
];

/**
 * Generates concrete chord symbols in a given key based on Roman numeral degrees
 */
export function degreesToChords(degrees: string[], keyRoot: PitchClass): string[] {
  const rootMidiOffset = ROOT_MIDI_OFFSETS[keyRoot] || 0;

  const DEGREE_TO_SEMITONE: Record<string, { semitones: number; quality: string }> = {
    'I': { semitones: 0, quality: '' },
    'I7': { semitones: 0, quality: '7' },
    'i': { semitones: 0, quality: 'm' },
    'ii': { semitones: 2, quality: 'm' },
    'II': { semitones: 2, quality: '' },
    'iii': { semitones: 4, quality: 'm' },
    'III': { semitones: 4, quality: '' },
    'IV': { semitones: 5, quality: '' },
    'iv': { semitones: 5, quality: 'm' },
    'V': { semitones: 7, quality: '' },
    'V7': { semitones: 7, quality: '7' },
    'v': { semitones: 7, quality: 'm' },
    'vi': { semitones: 9, quality: 'm' },
    'VI': { semitones: 9, quality: '' },
    'vii°': { semitones: 11, quality: 'dim' },
    'bVII': { semitones: 10, quality: '' },
  };

  return degrees.map(deg => {
    const info = DEGREE_TO_SEMITONE[deg];
    if (!info) return keyRoot;

    const targetSemitone = (rootMidiOffset + info.semitones) % 12;
    const targetRoot = PITCH_CLASS_NAMES[targetSemitone];
    return `${targetRoot}${info.quality}`;
  });
}
