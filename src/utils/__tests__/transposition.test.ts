import { describe, it, expect } from 'vitest';
import {
  transposePitchClass,
  transposeChordSymbol,
  transposeNote,
  transposeScore,
} from '../transposition';
import { INDONESIA_RAYA_SCORE } from '../sampleScores';
import { NoteItem } from '../../types/music';

describe('transposition', () => {
  it('transposes pitch classes up and down across octave boundaries', () => {
    expect(transposePitchClass('C', 2)).toBe('D');
    expect(transposePitchClass('B', 1)).toBe('C');
    expect(transposePitchClass('C', -1)).toBe('B');
    expect(transposePitchClass('F#', 5)).toBe('B');
  });

  it('transposes simple, sharp/flat, and slash chord symbols', () => {
    expect(transposeChordSymbol('C', 0)).toBe('C');
    expect(transposeChordSymbol('C', 2)).toBe('D');
    expect(transposeChordSymbol('G7', 5)).toBe('C7');
    expect(transposeChordSymbol('F#m', 1)).toBe('Gm');
    expect(transposeChordSymbol('Bb/D', 2)).toBe('C/E');
    expect(transposeChordSymbol('C/invalid', 2)).toBe('D/invalid');
    expect(transposeChordSymbol('H7', 2)).toBe('H7');
    expect(transposeChordSymbol('/', 2)).toBe('/');
  });

  it('transposes notes while preserving rests and extension dots and clamping MIDI bounds', () => {
    const rest: NoteItem = { id: 'r', numeral: 0, octave: 0, accidental: 'natural', duration: 1, offset: 0, midiPitch: 0 };
    expect(transposeNote(rest, 3, 'C')).toBe(rest);

    const ext: NoteItem = { id: 'e', numeral: 1, octave: 0, accidental: 'natural', duration: 1, offset: 0, midiPitch: 60, isExtensionDot: true };
    expect(transposeNote(ext, 3, 'C')).toBe(ext);

    const c4: NoteItem = { id: 'c4', numeral: 1, octave: 0, accidental: 'natural', duration: 1, offset: 0, midiPitch: 60 };
    const d4 = transposeNote(c4, 2, 'D');
    expect(d4.midiPitch).toBe(62);
    expect(d4.numeral).toBe(1);

    const clampedHigh = transposeNote({ ...c4, midiPitch: 105 }, 10, 'C');
    expect(clampedHigh.midiPitch).toBe(108);

    const clampedLow = transposeNote({ ...c4, midiPitch: 24 }, -10, 'C');
    expect(clampedLow.midiPitch).toBe(21);
  });

  it('transposes score under all scopes (entire-score, selected-measure, active-track-only, 0 semitones)', () => {
    const noop = transposeScore(INDONESIA_RAYA_SCORE, { semitones: 0, scope: 'entire-score' });
    expect(noop).toBe(INDONESIA_RAYA_SCORE);

    const entire = transposeScore(INDONESIA_RAYA_SCORE, {
      semitones: 2,
      scope: 'entire-score',
      updateKeySignature: true,
    });
    expect(entire.metadata.keyRoot).toBe('A');
    expect(entire.tracks[0].measures[0].notes[0].midiPitch).toBe(
      INDONESIA_RAYA_SCORE.tracks[0].measures[0].notes[0].midiPitch + 2
    );
    if (INDONESIA_RAYA_SCORE.chords && entire.chords) {
      expect(entire.chords[0].symbol).not.toBe(INDONESIA_RAYA_SCORE.chords[0].symbol);
    }

    const measOnly = transposeScore(INDONESIA_RAYA_SCORE, {
      semitones: 3,
      scope: 'selected-measure',
      selectedMeasureIndex: 0,
      updateKeySignature: false,
    });
    expect(measOnly.metadata.keyRoot).toBe('G');
    expect(measOnly.tracks[0].measures[0].notes[0].midiPitch).toBe(
      INDONESIA_RAYA_SCORE.tracks[0].measures[0].notes[0].midiPitch + 3
    );
    expect(measOnly.tracks[0].measures[1].notes[0].midiPitch).toBe(
      INDONESIA_RAYA_SCORE.tracks[0].measures[1].notes[0].midiPitch
    );

    const trackOnly = transposeScore(INDONESIA_RAYA_SCORE, {
      semitones: -2,
      scope: 'active-track-only',
      activeTrackId: 'soprano',
    });
    expect(trackOnly.tracks[0].measures[0].notes[0].midiPitch).toBe(
      INDONESIA_RAYA_SCORE.tracks[0].measures[0].notes[0].midiPitch - 2
    );
    expect(trackOnly.tracks[1].measures[0].notes[0].midiPitch).toBe(
      INDONESIA_RAYA_SCORE.tracks[1].measures[0].notes[0].midiPitch
    );
    expect(trackOnly.chords).toEqual(INDONESIA_RAYA_SCORE.chords);
  });
});
