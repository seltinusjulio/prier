import { describe, it, expect } from 'vitest';
import {
  midiToNotAngka,
  notAngkaToMidi,
  formatHeaderSignature,
  calculateBeamGroups,
  midiToWesternName,
  PITCH_CLASS_NAMES,
  ROOT_MIDI_OFFSETS,
} from '../musicTheory';
import { NoteItem } from '../../types/music';

describe('musicTheory', () => {
  describe('constants', () => {
    it('defines 12 pitch classes and root offsets', () => {
      expect(PITCH_CLASS_NAMES).toHaveLength(12);
      expect(ROOT_MIDI_OFFSETS['C']).toBe(0);
      expect(ROOT_MIDI_OFFSETS['F#']).toBe(6);
      expect(ROOT_MIDI_OFFSETS['Gb']).toBe(6);
      expect(ROOT_MIDI_OFFSETS['Bb']).toBe(10);
    });
  });

  describe('midiToNotAngka', () => {
    it('returns rest for midi <= 0', () => {
      expect(midiToNotAngka(0, 'C')).toEqual({ numeral: 0, octave: 0, accidental: 'natural' });
      expect(midiToNotAngka(-5, 'G')).toEqual({ numeral: 0, octave: 0, accidental: 'natural' });
    });

    it('converts C major diatonic pitches in middle octave', () => {
      expect(midiToNotAngka(60, 'C')).toEqual({ numeral: 1, octave: 0, accidental: 'natural' });
      expect(midiToNotAngka(62, 'C')).toEqual({ numeral: 2, octave: 0, accidental: 'natural' });
      expect(midiToNotAngka(64, 'C')).toEqual({ numeral: 3, octave: 0, accidental: 'natural' });
      expect(midiToNotAngka(65, 'C')).toEqual({ numeral: 4, octave: 0, accidental: 'natural' });
      expect(midiToNotAngka(67, 'C')).toEqual({ numeral: 5, octave: 0, accidental: 'natural' });
      expect(midiToNotAngka(69, 'C')).toEqual({ numeral: 6, octave: 0, accidental: 'natural' });
      expect(midiToNotAngka(71, 'C')).toEqual({ numeral: 7, octave: 0, accidental: 'natural' });
    });

    it('handles octaves above and below', () => {
      expect(midiToNotAngka(72, 'C')).toEqual({ numeral: 1, octave: 1, accidental: 'natural' });
      expect(midiToNotAngka(48, 'C')).toEqual({ numeral: 1, octave: -1, accidental: 'natural' });
      expect(midiToNotAngka(55, 'C')).toEqual({ numeral: 5, octave: -1, accidental: 'natural' });
    });

    it('handles chromatic accidentals (di, ri, fi, sel, sa)', () => {
      expect(midiToNotAngka(61, 'C')).toEqual({ numeral: 1, octave: 0, accidental: 'sharp' });
      expect(midiToNotAngka(63, 'C')).toEqual({ numeral: 2, octave: 0, accidental: 'sharp' });
      expect(midiToNotAngka(66, 'C')).toEqual({ numeral: 4, octave: 0, accidental: 'sharp' });
      expect(midiToNotAngka(68, 'C')).toEqual({ numeral: 5, octave: 0, accidental: 'sharp' });
      expect(midiToNotAngka(70, 'C')).toEqual({ numeral: 7, octave: 0, accidental: 'flat' });
    });

    it('transposes accurately to Do = G and Do = F', () => {
      expect(midiToNotAngka(67, 'G')).toEqual({ numeral: 1, octave: 0, accidental: 'natural' });
      expect(midiToNotAngka(73, 'G')).toEqual({ numeral: 4, octave: 0, accidental: 'sharp' }); // C# in G = fi
      expect(midiToNotAngka(65, 'F')).toEqual({ numeral: 1, octave: 0, accidental: 'natural' });
      expect(midiToNotAngka(70, 'F')).toEqual({ numeral: 4, octave: 0, accidental: 'natural' }); // Bb in F = fa
    });
  });

  describe('notAngkaToMidi', () => {
    it('returns 0 for rest numeral 0', () => {
      expect(notAngkaToMidi(0, 0, 'natural', 'C')).toBe(0);
    });

    it('converts numerals, octaves, and accidentals to MIDI accurately', () => {
      expect(notAngkaToMidi(1, 0, 'natural', 'C')).toBe(60);
      expect(notAngkaToMidi(1, 1, 'natural', 'C')).toBe(72);
      expect(notAngkaToMidi(5, -1, 'natural', 'C')).toBe(55);
      expect(notAngkaToMidi(4, 0, 'sharp', 'C')).toBe(66);
      expect(notAngkaToMidi(7, 0, 'flat', 'C')).toBe(70);
      expect(notAngkaToMidi(1, 0, 'natural', 'G')).toBe(67);
    });
  });

  describe('formatHeaderSignature', () => {
    it('formats with and without tempoMarking', () => {
      expect(formatHeaderSignature('G', 4, 4, 96, 'Maestoso')).toBe('1 = G   4/4   MM ♩ = 96   Maestoso');
      expect(formatHeaderSignature('C', 3, 4, 120)).toBe('1 = C   3/4   MM ♩ = 120');
      expect(formatHeaderSignature('D', 2, 4, 80, '   ')).toBe('1 = D   2/4   MM ♩ = 80');
    });
  });

  describe('calculateBeamGroups', () => {
    const mkNote = (id: string, offset: number, duration: number, isExt = false): NoteItem => ({
      id,
      numeral: 1,
      octave: 0,
      accidental: 'natural',
      duration,
      offset,
      midiPitch: 60,
      isExtensionDot: isExt,
    });

    it('groups eighth notes in the same beat into single-beam groups', () => {
      const notes = [
        mkNote('n1', 0, 0.5),
        mkNote('n2', 0.5, 0.5),
        mkNote('n3', 1, 1), // quarter breaks group
        mkNote('n4', 2, 0.5),
        mkNote('n5', 2.5, 0.5),
      ];
      const groups = calculateBeamGroups(notes, 4);
      expect(groups).toHaveLength(2);
      expect(groups[0].beamCount).toBe(1);
      expect(groups[0].beatIndex).toBe(0);
      expect(groups[0].notes).toHaveLength(2);
      expect(groups[1].beatIndex).toBe(2);
    });

    it('assigns beamCount 2 for 16th notes and beamCount 3 for 32nd notes', () => {
      const notes = [
        mkNote('a1', 0, 0.25),
        mkNote('a2', 0.25, 0.25),
        mkNote('b1', 1, 0.125),
        mkNote('b2', 1.125, 0.125),
        mkNote('c1', 2, 0.5), // single 8th note inside beat 2 does not form group
        mkNote('d1', 3, 0.25),
        mkNote('d2', 3.25, 0.25),
        mkNote('d3', 3.5, 0.5, true), // extension dot closes group cleanly
      ];
      const groups = calculateBeamGroups(notes, 4);
      expect(groups).toHaveLength(3);
      expect(groups[0].beamCount).toBe(2);
      expect(groups[1].beamCount).toBe(3);
      expect(groups[2].beamCount).toBe(2);
    });

    it('handles trailing 32nd note group at end of array', () => {
      const notes = [
        mkNote('x1', 0, 1),
        mkNote('x2', 1, 0.125),
        mkNote('x3', 1.125, 0.125),
      ];
      const groups = calculateBeamGroups(notes, 4);
      expect(groups).toHaveLength(1);
      expect(groups[0].beamCount).toBe(3);
      expect(groups[0].startIndex).toBe(1);
      expect(groups[0].endIndex).toBe(2);
    });
  });

  describe('midiToWesternName', () => {
    it('returns Rest for <= 0 and note names otherwise', () => {
      expect(midiToWesternName(0)).toBe('Rest');
      expect(midiToWesternName(60)).toBe('C4');
      expect(midiToWesternName(69)).toBe('A4');
      expect(midiToWesternName(61)).toBe('C#4');
    });
  });
});
