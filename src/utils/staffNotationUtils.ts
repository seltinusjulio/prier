import { Measure, NoteItem } from '../types/music';

export interface StaffPlayheadPosition {
  x: number;
  measureIndex: number;
  activeNoteId: string | null;
}

export interface SingableNoteRef {
  measureIndex: number;
  noteIndex: number;
  note: NoteItem;
}

/**
 * Returns the effective beat span of a measure (respecting pickup/anacrusis measures
 * and mid-score time signature changes).
 */
export function getMeasureBeatSpan(measure: Measure, defaultBeatsPerMeasure: number): number {
  if (measure.isPickup && measure.notes.length > 0) {
    const total = measure.notes.reduce((sum, n) => sum + (n.duration > 0 ? n.duration : 1), 0);
    return Math.max(0.25, Number(total.toFixed(4)));
  }
  return measure.timeSignature?.beats || defaultBeatsPerMeasure || 4;
}

/**
 * Computes the synchronized SVG X position, active measure index, and active note ID
 * for the Western Staff Notation playhead at a given global playback beat.
 */
export function computeStaffPlayheadPosition(
  measures: Measure[],
  defaultBeatsPerMeasure: number,
  currentPlaybackBeat: number,
  measureWidth = 180,
  startX = 110
): StaffPlayheadPosition | null {
  if (measures.length === 0) return null;

  const safeBeat = Math.max(0, currentPlaybackBeat);
  let cumulativeBeat = 0;

  for (let mIdx = 0; mIdx < measures.length; mIdx++) {
    const measure = measures[mIdx];
    const span = getMeasureBeatSpan(measure, defaultBeatsPerMeasure);
    const isLast = mIdx === measures.length - 1;

    if (safeBeat < cumulativeBeat + span || isLast) {
      const localBeat = Math.max(0, Math.min(span, safeBeat - cumulativeBeat));
      const mStartX = startX + mIdx * measureWidth;
      const ratio = span > 0 ? localBeat / span : 0;
      const x = mStartX + 20 + ratio * (measureWidth - 30);

      let activeNoteId: string | null = null;
      for (const note of measure.notes) {
        if (note.isExtensionDot) continue;
        const noteStart = note.offset;
        const noteEnd = note.offset + (note.duration > 0 ? note.duration : 1);
        if (localBeat >= noteStart - 0.001 && localBeat < noteEnd - 0.001) {
          activeNoteId = note.id;
          break;
        }
      }

      return { x, measureIndex: mIdx, activeNoteId };
    }

    cumulativeBeat += span;
  }

  return null;
}

/**
 * Collects all singable notes (non-rest, non-extension-dot) on a track in chronological order
 * for seamless inline lyric Tab / Space / Shift+Tab navigation.
 */
export function collectSingableNotes(measures: Measure[]): SingableNoteRef[] {
  const result: SingableNoteRef[] = [];
  measures.forEach((measure, measureIndex) => {
    measure.notes.forEach((note, noteIndex) => {
      if (note.numeral !== 0 && !note.isExtensionDot) {
        result.push({ measureIndex, noteIndex, note });
      }
    });
  });
  return result;
}

/**
 * Finds the next or previous singable note relative to a current noteId on a track.
 * Falls back to stepping through all non-extension notes if the current note is a rest.
 */
export function findAdjacentLyricNote(
  measures: Measure[],
  currentNoteId: string,
  direction: 1 | -1
): SingableNoteRef | null {
  const singable = collectSingableNotes(measures);
  const currentSingableIdx = singable.findIndex((item) => item.note.id === currentNoteId);

  if (currentSingableIdx !== -1) {
    const targetIdx = currentSingableIdx + direction;
    if (targetIdx >= 0 && targetIdx < singable.length) {
      return singable[targetIdx];
    }
    return null;
  }

  // Fallback when user double-clicked a rest note: step to the nearest singable note in that direction
  const allNonDots: SingableNoteRef[] = [];
  measures.forEach((measure, measureIndex) => {
    measure.notes.forEach((note, noteIndex) => {
      if (!note.isExtensionDot) {
        allNonDots.push({ measureIndex, noteIndex, note });
      }
    });
  });

  const currentAllIdx = allNonDots.findIndex((item) => item.note.id === currentNoteId);
  if (currentAllIdx === -1) return null;

  for (
    let i = currentAllIdx + direction;
    i >= 0 && i < allNonDots.length;
    i += direction
  ) {
    if (allNonDots[i].note.numeral !== 0) {
      return allNonDots[i];
    }
  }
  // If no pitched notes exist yet (e.g., blank score), still advance to the next beat slot
  const fallbackIdx = currentAllIdx + direction;
  if (fallbackIdx >= 0 && fallbackIdx < allNonDots.length) {
    return allNonDots[fallbackIdx];
  }
  return null;
}
