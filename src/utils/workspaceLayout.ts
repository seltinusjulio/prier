import { VoiceTrack } from '../types/music';

export const MIN_BOTTOM_PANEL_HEIGHT = 180;
export const MAX_BOTTOM_PANEL_RATIO = 0.62;
export const DEFAULT_BOTTOM_PANEL_HEIGHT = 240;

/**
 * Clamps the bottom dock panel (Piano Roll / Staff Notation) height so the
 * Engraving Canvas above it always retains usable breathing room.
 */
export function clampBottomPanelHeight(
  requestedHeight: number,
  workspaceHeight: number
): number {
  const safeWorkspace = Number.isFinite(workspaceHeight) && workspaceHeight > 0 ? workspaceHeight : 720;
  const maxAllowed = Math.max(
    MIN_BOTTOM_PANEL_HEIGHT,
    Math.round(safeWorkspace * MAX_BOTTOM_PANEL_RATIO)
  );
  // Always reserve at least 220px for the main engraving canvas when workspace allows
  const canvasReservedMax = Math.max(MIN_BOTTOM_PANEL_HEIGHT, Math.round(safeWorkspace - 220));
  const upperBound = Math.min(maxAllowed, canvasReservedMax);

  if (!Number.isFinite(requestedHeight)) {
    return Math.min(DEFAULT_BOTTOM_PANEL_HEIGHT, upperBound);
  }
  return Math.max(MIN_BOTTOM_PANEL_HEIGHT, Math.min(upperBound, Math.round(requestedHeight)));
}

/**
 * Computes the ideal vertical scrollTop offset (in CSS pixels) for the Piano Roll
 * viewport so the active track's median pitch sits near the vertical center.
 */
export function computePianoRollInitialScrollTop(params: {
  track: VoiceTrack | undefined;
  minMidi: number;
  maxMidi: number;
  rowHeight: number;
  viewportHeight: number;
}): number {
  const { track, minMidi, maxMidi, rowHeight, viewportHeight } = params;
  const totalRows = Math.max(1, maxMidi - minMidi + 1);
  const totalGridHeight = totalRows * rowHeight;

  const pitchedMidis: number[] = [];
  if (track) {
    for (const measure of track.measures) {
      for (const note of measure.notes) {
        if (note.numeral !== 0 && !note.isExtensionDot && note.midiPitch >= minMidi && note.midiPitch <= maxMidi) {
          pitchedMidis.push(note.midiPitch);
        }
      }
    }
  }

  let targetMidi: number;
  if (pitchedMidis.length > 0) {
    pitchedMidis.sort((a, b) => a - b);
    targetMidi = pitchedMidis[Math.floor(pitchedMidis.length / 2)];
  } else {
    targetMidi = track?.clef === 'bass' ? 53 : 64; // F3 for bass, E4 for treble
  }

  const clampedMidi = Math.max(minMidi, Math.min(maxMidi, targetMidi));
  const pitchRowIndex = maxMidi - clampedMidi;
  const targetRowCenterY = pitchRowIndex * rowHeight + rowHeight / 2;
  const desiredScrollTop = targetRowCenterY - viewportHeight / 2;
  const maxScrollTop = Math.max(0, totalGridHeight - viewportHeight);

  return Math.max(0, Math.min(maxScrollTop, Math.round(desiredScrollTop)));
}
