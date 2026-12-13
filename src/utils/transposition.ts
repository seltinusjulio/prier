import { ScoreData, VoiceTrack, Measure, NoteItem, ChordItem, PitchClass } from '../types/music';
import { midiToNotAngka, ROOT_MIDI_OFFSETS, PITCH_CLASS_NAMES } from './musicTheory';
import { parseChordSymbol } from './chordEngine';

export interface TransposeOptions {
  semitones: number;
  scope: 'entire-score' | 'selected-measure' | 'active-track-only';
  selectedMeasureIndex?: number;
  activeTrackId?: string;
  updateKeySignature?: boolean;
}

/**
 * Transpose a single PitchClass name by a given number of semitones
 */
export function transposePitchClass(pitch: PitchClass, semitones: number): PitchClass {
  const currentOffset = ROOT_MIDI_OFFSETS[pitch] ?? 0;
  const newOffset = ((currentOffset + semitones) % 12 + 12) % 12;
  return PITCH_CLASS_NAMES[newOffset];
}

/**
 * Transpose a single chord symbol (e.g., "C", "G7", "Am", "Dm/F", "C/E")
 */
export function transposeChordSymbol(symbol: string, semitones: number): string {
  if (semitones === 0) return symbol;

  const [chordPart, bassPart] = symbol.trim().split('/');
  if (!chordPart) return symbol;

  let root = '';
  let quality = '';

  if (chordPart.length >= 2 && (chordPart[1] === '#' || chordPart[1] === 'b')) {
    root = chordPart.slice(0, 2);
    quality = chordPart.slice(2);
  } else {
    root = chordPart.slice(0, 1);
    quality = chordPart.slice(1);
  }

  const rootCap = (root.charAt(0).toUpperCase() + root.slice(1)) as PitchClass;
  if (ROOT_MIDI_OFFSETS[rootCap] === undefined) return symbol;

  const newRoot = transposePitchClass(rootCap, semitones);
  let newSymbol = `${newRoot}${quality}`;

  if (bassPart) {
    const bassCap = (bassPart.charAt(0).toUpperCase() + bassPart.slice(1)) as PitchClass;
    if (ROOT_MIDI_OFFSETS[bassCap] !== undefined) {
      const newBass = transposePitchClass(bassCap, semitones);
      newSymbol += `/${newBass}`;
    } else {
      newSymbol += `/${bassPart}`;
    }
  }

  return newSymbol;
}

/**
 * Transpose a single note item
 */
export function transposeNote(note: NoteItem, semitones: number, keyRoot: PitchClass): NoteItem {
  if (note.numeral === 0 || note.midiPitch <= 0 || note.isExtensionDot) {
    return note;
  }

  const newMidi = Math.max(21, Math.min(108, note.midiPitch + semitones));
  const newNotAngka = midiToNotAngka(newMidi, keyRoot);

  return {
    ...note,
    midiPitch: newMidi,
    numeral: newNotAngka.numeral,
    octave: newNotAngka.octave,
    accidental: newNotAngka.accidental,
  };
}

/**
 * Transposes score based on user-defined options
 */
export function transposeScore(score: ScoreData, options: TransposeOptions): ScoreData {
  const { semitones, scope, selectedMeasureIndex, activeTrackId, updateKeySignature } = options;
  if (semitones === 0) return score;

  // Calculate new keyRoot if whole piece is transposed
  let newKeyRoot = score.metadata.keyRoot;
  if (scope === 'entire-score' && updateKeySignature) {
    newKeyRoot = transposePitchClass(score.metadata.keyRoot, semitones);
  }

  // Transpose Tracks
  const updatedTracks = score.tracks.map((track) => {
    // If active track only, skip others
    if (scope === 'active-track-only' && track.id !== activeTrackId) {
      return track;
    }

    const updatedMeasures = track.measures.map((measure, mIdx) => {
      // If selected measure only, skip other measures
      if (scope === 'selected-measure' && mIdx !== selectedMeasureIndex) {
        return measure;
      }

      const updatedNotes = measure.notes.map((note) => {
        // Use newKeyRoot so numeral stays relative to the new tonic
        return transposeNote(note, semitones, newKeyRoot);
      });

      return {
        ...measure,
        notes: updatedNotes,
      };
    });

    return {
      ...track,
      measures: updatedMeasures,
    };
  });

  // Transpose Chords if whole piece or measure
  let updatedChords = score.chords;
  if (score.chords) {
    updatedChords = score.chords.map((chord) => {
      if (scope === 'selected-measure' && chord.measureIndex !== selectedMeasureIndex) {
        return chord;
      }
      if (scope === 'active-track-only') {
        return chord; // Chords are global to the score
      }

      const newSymbol = transposeChordSymbol(chord.symbol, semitones);
      const parsed = parseChordSymbol(newSymbol, newKeyRoot);

      return {
        ...chord,
        symbol: newSymbol,
        notes: parsed?.midiNotes,
      };
    });
  }

  return {
    ...score,
    metadata: {
      ...score.metadata,
      keyRoot: newKeyRoot,
    },
    tracks: updatedTracks,
    chords: updatedChords,
  };
}
