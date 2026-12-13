import { Measure } from '../types/music';

export type QuantizeGridStep = 0.25 | 0.5 | 1;

export const QUANTIZE_GRID_OPTIONS: Array<{ value: QuantizeGridStep; label: string; shortLabel: string }> = [
  { value: 0.25, label: '1/16 (0.25 ketuk)', shortLabel: '0.25' },
  { value: 0.5, label: '1/8 (0.5 ketuk)', shortLabel: '0.5' },
  { value: 1, label: '1/4 (1 ketuk)', shortLabel: '1.0' },
];

function roundBeat(value: number): number {
  return Math.round(value * 1000) / 1000;
}

/**
 * Snaps a raw note duration (in beats) to the nearest grid multiple,
 * clamped safely between minimum duration and the remaining beats in the measure.
 */
export function snapDurationToGrid(
  rawDuration: number,
  gridStep: number,
  maxDuration: number
): number {
  const safeStep = gridStep > 0 ? gridStep : 0.25;
  const safeMax = Math.max(0.25, maxDuration);
  const minDur = Math.min(safeStep, safeMax);

  const snapped = Math.round(rawDuration / safeStep) * safeStep;
  const clamped = Math.max(minDur, Math.min(safeMax, snapped));
  return roundBeat(clamped);
}

/**
 * Snaps all note start offsets across a track's measures to the nearest grid step,
 * clamping offsets within measure boundaries and preventing exact-offset collisions.
 */
export function quantizeTrackMeasures(
  measures: Measure[],
  gridStep: number,
  beatsPerMeasure: number
): { measures: Measure[]; snappedCount: number } {
  const safeStep = gridStep > 0 ? gridStep : 0.25;
  const safeBeats = beatsPerMeasure > 0 ? beatsPerMeasure : 4;
  const maxOffset = Math.max(0, roundBeat(safeBeats - safeStep));

  let snappedCount = 0;

  const quantizedMeasures = measures.map((measure) => {
    const snappedNotes = measure.notes.map((note) => {
      const rawSnapped = Math.round(note.offset / safeStep) * safeStep;
      const clampedOffset = roundBeat(Math.max(0, Math.min(maxOffset, rawSnapped)));
      if (Math.abs(clampedOffset - note.offset) > 1e-4) {
        snappedCount += 1;
      }
      return {
        ...note,
        offset: clampedOffset,
      };
    });

    // Preserve chronological ordering by offset
    snappedNotes.sort((a, b) => a.offset - b.offset);

    // Resolve exact-offset collisions for pitched notes if room exists in the measure
    const usedOffsets = new Set<number>();
    const resolvedNotes = snappedNotes.map((note) => {
      if (note.numeral === 0 || note.isExtensionDot) {
        return note;
      }
      let candidate = note.offset;
      while (usedOffsets.has(candidate) && roundBeat(candidate + safeStep) <= maxOffset) {
        candidate = roundBeat(candidate + safeStep);
      }
      usedOffsets.add(candidate);
      if (Math.abs(candidate - note.offset) > 1e-4) {
        snappedCount += 1;
        return { ...note, offset: candidate };
      }
      return note;
    });

    return {
      ...measure,
      notes: resolvedNotes,
    };
  });

  return { measures: quantizedMeasures, snappedCount };
}
