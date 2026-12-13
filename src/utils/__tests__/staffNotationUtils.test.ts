import { describe, it, expect } from 'vitest';
import {
  getMeasureBeatSpan,
  computeStaffPlayheadPosition,
  collectSingableNotes,
  findAdjacentLyricNote,
} from '../staffNotationUtils';
import { Measure } from '../../types/music';

function makeMeasures(withPickup = false): Measure[] {
  const list: Measure[] = [];
  if (withPickup) {
    list.push({
      id: 'm0',
      measureNumber: 0,
      isPickup: true,
      barlineType: 'single',
      notes: [
        { id: 'n0', numeral: 5, octave: 0, accidental: 'natural', duration: 1, offset: 0, midiPitch: 67 },
      ],
    });
  }
  list.push({
    id: 'm1',
    measureNumber: 1,
    barlineType: 'single',
    notes: [
      { id: 'n1', numeral: 1, octave: 0, accidental: 'natural', duration: 1, offset: 0, midiPitch: 60 },
      { id: 'n2', numeral: 0, octave: 0, accidental: 'natural', duration: 1, offset: 1, midiPitch: 0 },
      { id: 'n3', numeral: 3, octave: 0, accidental: 'natural', duration: 2, offset: 2, midiPitch: 64 },
    ],
  });
  list.push({
    id: 'm2',
    measureNumber: 2,
    barlineType: 'final',
    notes: [
      { id: 'n4', numeral: 5, octave: 0, accidental: 'natural', duration: 2, offset: 0, midiPitch: 67 },
      { id: 'n5', numeral: 1, octave: 1, accidental: 'natural', duration: 2, offset: 2, midiPitch: 72 },
    ],
  });
  return list;
}

describe('staffNotationUtils', () => {
  it('computes beat spans for pickup and regular measures', () => {
    const measures = makeMeasures(true);
    expect(getMeasureBeatSpan(measures[0], 4)).toBe(1);
    expect(getMeasureBeatSpan(measures[1], 4)).toBe(4);
  });

  it('calculates synchronized playhead X and activeNoteId across pickup and full measures', () => {
    const measures = makeMeasures(true);

    // Beat 0.5 falls inside pickup measure (mIdx 0, span 1)
    const p0 = computeStaffPlayheadPosition(measures, 4, 0.5, 180, 110);
    expect(p0).not.toBeNull();
    expect(p0?.measureIndex).toBe(0);
    expect(p0?.activeNoteId).toBe('n0');
    expect(p0?.x).toBeCloseTo(110 + 20 + 0.5 * 150, 2);

    // Beat 3.5 falls in mIdx 1 (localBeat 2.5 -> n3 offset 2 dur 2)
    const p1 = computeStaffPlayheadPosition(measures, 4, 3.5, 180, 110);
    expect(p1?.measureIndex).toBe(1);
    expect(p1?.activeNoteId).toBe('n3');

    // Beat 5.2 falls in mIdx 2 (localBeat 0.2 -> n4)
    const p2 = computeStaffPlayheadPosition(measures, 4, 5.2, 180, 110);
    expect(p2?.measureIndex).toBe(2);
    expect(p2?.activeNoteId).toBe('n4');
  });

  it('navigates inline lyrics across singable notes while skipping rests', () => {
    const measures = makeMeasures(false);
    const singable = collectSingableNotes(measures);
    expect(singable.map((s) => s.note.id)).toEqual(['n1', 'n3', 'n4', 'n5']);

    // Next from n1 skips rest n2 and lands on n3
    expect(findAdjacentLyricNote(measures, 'n1', 1)?.note.id).toBe('n3');
    // Previous from n3 skips rest n2 and lands on n1
    expect(findAdjacentLyricNote(measures, 'n3', -1)?.note.id).toBe('n1');
    // Stepping from rest n2 forwards lands on n3
    expect(findAdjacentLyricNote(measures, 'n2', 1)?.note.id).toBe('n3');
    // Boundaries return null
    expect(findAdjacentLyricNote(measures, 'n1', -1)).toBeNull();
    expect(findAdjacentLyricNote(measures, 'n5', 1)).toBeNull();
  });
});
