import { PitchClass, AccidentalType, NoteItem } from '../types/music';

// MIDI note 60 is C4 (Middle C)
export const PITCH_CLASS_NAMES: PitchClass[] = [
  'C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'
];

export const ROOT_MIDI_OFFSETS: Record<PitchClass, number> = {
  'C': 0,
  'C#': 1,
  'Db': 1,
  'D': 2,
  'D#': 3,
  'Eb': 3,
  'E': 4,
  'F': 5,
  'F#': 6,
  'Gb': 6,
  'G': 7,
  'G#': 8,
  'Ab': 8,
  'A': 9,
  'A#': 10,
  'Bb': 10,
  'B': 11,
};

// Major scale intervals from root: 0, 2, 4, 5, 7, 9, 11
// Map semitone relative to root (0..11) to numeral & accidental
export interface SolfegeInfo {
  numeral: 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7;
  accidental: AccidentalType;
  solfegeName: string;
}

const SEMITONE_TO_SOLFEGE: Record<number, SolfegeInfo> = {
  0: { numeral: 1, accidental: 'natural', solfegeName: 'do' },
  1: { numeral: 1, accidental: 'sharp', solfegeName: 'di' }, // 1̸
  2: { numeral: 2, accidental: 'natural', solfegeName: 're' },
  3: { numeral: 2, accidental: 'sharp', solfegeName: 'ri' }, // 2̸ (or ma)
  4: { numeral: 3, accidental: 'natural', solfegeName: 'mi' },
  5: { numeral: 4, accidental: 'natural', solfegeName: 'fa' },
  6: { numeral: 4, accidental: 'sharp', solfegeName: 'fi' }, // 4̸
  7: { numeral: 5, accidental: 'natural', solfegeName: 'sol' },
  8: { numeral: 5, accidental: 'sharp', solfegeName: 'sel' }, // 5̸
  9: { numeral: 6, accidental: 'natural', solfegeName: 'la' },
  10: { numeral: 7, accidental: 'flat', solfegeName: 'sa' }, // 7\ or 6̸
  11: { numeral: 7, accidental: 'natural', solfegeName: 'si' },
};

/**
 * Converts a MIDI note number (e.g. 60 = C4) into Not Angka representation based on Key Root.
 */
export function midiToNotAngka(
  midiPitch: number,
  keyRoot: PitchClass = 'C'
): { numeral: 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7; octave: number; accidental: AccidentalType } {
  if (midiPitch <= 0) {
    return { numeral: 0, octave: 0, accidental: 'natural' };
  }

  const rootOffset = ROOT_MIDI_OFFSETS[keyRoot];
  // Calculate base octave 4 (MIDI 60 + rootOffset)
  const baseTonicMidi = 60 + rootOffset;
  const diff = midiPitch - baseTonicMidi;

  // Normalized relative semitone in 0..11
  let relativeSemitone = (diff % 12 + 12) % 12;
  const octave = Math.floor(diff / 12);

  const solfege = SEMITONE_TO_SOLFEGE[relativeSemitone] || {
    numeral: 1,
    accidental: 'natural',
    solfegeName: 'do',
  };

  return {
    numeral: solfege.numeral,
    octave: octave,
    accidental: solfege.accidental,
  };
}

/**
 * Converts Not Angka (numeral, octave, accidental) into a MIDI pitch number.
 */
export function notAngkaToMidi(
  numeral: 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7,
  octave: number,
  accidental: AccidentalType = 'natural',
  keyRoot: PitchClass = 'C'
): number {
  if (numeral === 0) return 0;

  const rootOffset = ROOT_MIDI_OFFSETS[keyRoot];
  const baseTonicMidi = 60 + rootOffset;

  // Diatonic semitone offsets for major scale: 1=0, 2=2, 3=4, 4=5, 5=7, 6=9, 7=11
  const scaleOffsets: Record<number, number> = {
    1: 0,
    2: 2,
    3: 4,
    4: 5,
    5: 7,
    6: 9,
    7: 11,
  };

  let semitone = scaleOffsets[numeral] || 0;
  if (accidental === 'sharp') semitone += 1;
  if (accidental === 'flat') semitone -= 1;

  return baseTonicMidi + (octave * 12) + semitone;
}

/**
 * Format key signature and tempo text for Indonesian choral engraving.
 * e.g., "1 = C, 4/4  |  MM ♩ = 96  |  Andante Maestoso"
 */
export function formatHeaderSignature(
  keyRoot: PitchClass,
  beats: number,
  beatType: number,
  bpm: number,
  tempoMarking?: string
): string {
  const parts = [`1 = ${keyRoot}`, `${beats}/${beatType}`, `MM ♩ = ${bpm}`];
  if (tempoMarking && tempoMarking.trim().length > 0) {
    parts.push(tempoMarking.trim());
  }
  return parts.join('   ');
}

/**
 * Groups notes into beat clusters for Indonesian rhythm beams.
 * In Indonesian not angka, notes within the same beat that are eighth notes or sixteenth notes
 * have horizontal beam lines drawn over them:
 * - 1 line for 1/8 note (duration <= 0.5)
 * - 2 lines for 1/16 note (duration <= 0.25)
 * - 3 lines for 1/32 note (duration <= 0.125)
 */
export interface BeamGroup {
  beatIndex: number; // e.g. beat 0, beat 1, beat 2, beat 3
  notes: NoteItem[];
  beamCount: number; // 1, 2, or 3
  startIndex: number;
  endIndex: number;
}

interface TempBeamGroup {
  notes: NoteItem[];
  startIndex: number;
  beat: number;
}

export function calculateBeamGroups(notes: NoteItem[], beatsPerMeasure = 4): BeamGroup[] {
  const groups: BeamGroup[] = [];

  // Group notes that fall within the same beat and are subdivision notes (duration < 1 beat)
  let currentGroup: TempBeamGroup | null = null;

  for (let idx = 0; idx < notes.length; idx++) {
    const note = notes[idx];
    const isSubdivision = note.duration < 1 && !note.isExtensionDot;
    const currentBeat = Math.floor(note.offset);

    if (isSubdivision) {
      if (currentGroup && currentGroup.beat === currentBeat) {
        currentGroup.notes.push(note);
      } else {
        if (currentGroup && currentGroup.notes.length > 1) {
          const minDur = Math.min(...currentGroup.notes.map((n: NoteItem) => n.duration));
          const beamCount = minDur <= 0.125 ? 3 : minDur <= 0.25 ? 2 : 1;
          groups.push({
            beatIndex: currentGroup.beat,
            notes: currentGroup.notes,
            beamCount,
            startIndex: currentGroup.startIndex,
            endIndex: idx - 1,
          });
        }
        currentGroup = { notes: [note], startIndex: idx, beat: currentBeat };
      }
    } else {
      if (currentGroup && currentGroup.notes.length > 1) {
        const minDur = Math.min(...currentGroup.notes.map((n: NoteItem) => n.duration));
        const beamCount = minDur <= 0.125 ? 3 : minDur <= 0.25 ? 2 : 1;
        groups.push({
          beatIndex: currentGroup.beat,
          notes: currentGroup.notes,
          beamCount,
          startIndex: currentGroup.startIndex,
          endIndex: idx - 1,
        });
      }
      currentGroup = null;
    }
  }

  const finalGroup: TempBeamGroup | null = currentGroup;
  if (finalGroup && finalGroup.notes.length > 1) {
    const minDur = Math.min(...finalGroup.notes.map((n: NoteItem) => n.duration));
    const beamCount = minDur <= 0.125 ? 3 : minDur <= 0.25 ? 2 : 1;
    groups.push({
      beatIndex: finalGroup.beat,
      notes: finalGroup.notes,
      beamCount,
      startIndex: finalGroup.startIndex,
      endIndex: notes.length - 1,
    });
  }

  return groups;
}

/**
 * Returns note name in Western notation, e.g. "C4", "G#3", etc.
 */
export function midiToWesternName(midi: number): string {
  if (midi <= 0) return 'Rest';
  const pc = PITCH_CLASS_NAMES[midi % 12];
  const octave = Math.floor(midi / 12) - 1;
  return `${pc}${octave}`;
}
