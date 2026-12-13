import { describe, it, expect } from 'vitest';
import { snapDurationToGrid, quantizeTrackMeasures } from '../pianoRollUtils';
import { Measure } from '../../types/music';

describe('pianoRollUtils', () => {
  describe('snapDurationToGrid', () => {
    it('snaps raw durations to nearest grid step and clamps within [min, max]', () => {
      expect(snapDurationToGrid(1.38, 0.5, 4)).toBe(1.5);
      expect(snapDurationToGrid(1.12, 0.25, 4)).toBe(1);
      expect(snapDurationToGrid(1.18, 0.25, 4)).toBe(1.25);
      expect(snapDurationToGrid(0.05, 0.5, 4)).toBe(0.5);
      expect(snapDurationToGrid(5.5, 0.5, 3)).toBe(3);
      // Invalid step falls back safely to 0.25
      expect(snapDurationToGrid(0.7, 0, 2)).toBe(0.75);
    });
  });

  describe('quantizeTrackMeasures', () => {
    it('snaps off-grid note offsets to 0.25 / 0.5 / 1.0 grid and clamps near barline', () => {
      const measures: Measure[] = [
        {
          id: 'm1',
          measureNumber: 1,
          barlineType: 'single',
          notes: [
            { id: 'n1', numeral: 1, octave: 0, accidental: 'natural', duration: 0.5, offset: 0.14, midiPitch: 60 },
            { id: 'n2', numeral: 2, octave: 0, accidental: 'natural', duration: 0.5, offset: 0.63, midiPitch: 62 },
            { id: 'n3', numeral: 3, octave: 0, accidental: 'natural', duration: 1, offset: 3.92, midiPitch: 64 },
          ],
        },
      ];

      const q25 = quantizeTrackMeasures(measures, 0.25, 4);
      expect(q25.snappedCount).toBe(3);
      expect(q25.measures[0].notes.map(n => n.offset)).toEqual([0.25, 0.75, 3.75]);

      const q50 = quantizeTrackMeasures(measures, 0.5, 4);
      expect(q50.snappedCount).toBe(3);
      expect(q50.measures[0].notes.map(n => n.offset)).toEqual([0, 0.5, 3.5]);
    });

    it('resolves exact offset collisions for pitched notes and preserves rests/extension dots', () => {
      const measures: Measure[] = [
        {
          id: 'm1',
          measureNumber: 1,
          barlineType: 'single',
          notes: [
            { id: 'r1', numeral: 0, octave: 0, accidental: 'natural', duration: 0.5, offset: 0, midiPitch: 0 },
            { id: 'n1', numeral: 1, octave: 0, accidental: 'natural', duration: 0.5, offset: 0.4, midiPitch: 60 },
            { id: 'n2', numeral: 2, octave: 0, accidental: 'natural', duration: 0.5, offset: 0.55, midiPitch: 62 },
          ],
        },
      ];

      const res = quantizeTrackMeasures(measures, 0.5, 4);
      expect(res.measures[0].notes.map(n => n.offset)).toEqual([0, 0.5, 1]);
      expect(res.snappedCount).toBeGreaterThanOrEqual(2);
    });

    it('reports zero snappedCount when all notes are already aligned to the grid', () => {
      const aligned: Measure[] = [
        {
          id: 'm1',
          measureNumber: 1,
          barlineType: 'single',
          notes: [
            { id: 'n1', numeral: 1, octave: 0, accidental: 'natural', duration: 1, offset: 0, midiPitch: 60 },
            { id: 'n2', numeral: 2, octave: 0, accidental: 'natural', duration: 1, offset: 1, midiPitch: 62 },
          ],
        },
      ];
      const res = quantizeTrackMeasures(aligned, 0.5, 4);
      expect(res.snappedCount).toBe(0);
      expect(res.measures[0].notes.map(n => n.offset)).toEqual([0, 1]);
    });
  });
});
