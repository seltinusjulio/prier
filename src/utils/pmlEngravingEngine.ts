/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { NoteItem, ScoreMetadata, SlurTieArticulation, VoiceTrack } from '../types/music';
import { estimateLyricWidth } from './smartLayoutEngine';

// ============================================================================
// 1. PML Multi-Level Rhythmic Subdivision & Partial Beaming Engine
// ============================================================================

export type BeamStubDirection = 'single' | 'left' | 'right' | null;

export interface PmlBeamSegment {
  level: 1 | 2 | 3; // 1 = 1/8 note, 2 = 1/16 note, 3 = 1/32 note
  startNoteId: string;
  endNoteId: string;
  startIndex: number;
  endIndex: number;
  stub: BeamStubDirection;
}

export interface PmlBeamGroup {
  beatIndex: number;
  notes: NoteItem[];
  maxBeamLevel: 1 | 2 | 3;
  maxUpperOctave: number; // 0, 1, or 2+
  segments: PmlBeamSegment[];
}

export interface BeamClearanceMetrics {
  beamClearanceWithoutDot: number;
  beamClearanceWithDot: number;
  upperDot2ndOffsetY: number;
}

/**
 * Returns the number of horizontal rhythmic bars required above a note in Not Angka:
 * - 0 for duration >= 1 beat (quarter, half, whole)
 * - 1 for 0.25 < duration < 1 (eighth = 0.5, dotted eighth = 0.75, triplet eighth = 0.333)
 * - 2 for 0.125 < duration <= 0.25 (sixteenth = 0.25)
 * - 3 for duration <= 0.125 (thirty-second = 0.125)
 */
export function getNoteBeamLevel(note: NoteItem): 0 | 1 | 2 | 3 {
  if (note.duration >= 1 - 1e-4) return 0;
  if (note.duration <= 0.125 + 1e-4) return 3;
  if (note.duration <= 0.25 + 1e-4) return 2;
  return 1;
}

function buildSegmentsForGroup(groupNotes: NoteItem[], startMeasureNoteIndex: number): PmlBeamSegment[] {
  const segments: PmlBeamSegment[] = [];
  const levels = groupNotes.map(getNoteBeamLevel);
  const maxLevel = Math.max(...levels) as 1 | 2 | 3;

  for (let level = 1 as 1 | 2 | 3; level <= maxLevel; level = (level + 1) as 1 | 2 | 3) {
    let idx = 0;
    while (idx < groupNotes.length) {
      if (levels[idx] < level) {
        idx++;
        continue;
      }
      const runStart = idx;
      while (idx < groupNotes.length && levels[idx] >= level) {
        idx++;
      }
      const runEnd = idx - 1;

      if (runStart === runEnd) {
        let stub: BeamStubDirection;
        if (groupNotes.length === 1) {
          stub = 'single';
        } else if (runStart === 0) {
          stub = 'right';
        } else if (runStart === groupNotes.length - 1) {
          stub = 'left';
        } else {
          // Middle isolated 1/16 or 1/32 note: point toward the closer neighbor in beat time
          const prevDist = Math.abs(groupNotes[runStart].offset - groupNotes[runStart - 1].offset);
          const nextDist = Math.abs(groupNotes[runStart + 1].offset - groupNotes[runStart].offset);
          stub = nextDist < prevDist ? 'right' : 'left';
        }

        segments.push({
          level,
          startNoteId: groupNotes[runStart].id,
          endNoteId: groupNotes[runStart].id,
          startIndex: startMeasureNoteIndex + runStart,
          endIndex: startMeasureNoteIndex + runStart,
          stub,
        });
      } else {
        segments.push({
          level,
          startNoteId: groupNotes[runStart].id,
          endNoteId: groupNotes[runEnd].id,
          startIndex: startMeasureNoteIndex + runStart,
          endIndex: startMeasureNoteIndex + runEnd,
          stub: null,
        });
      }
    }
  }

  return segments;
}

/**
 * Computes publication-grade PML beam groups and multi-level partial/single segments.
 * Includes:
 * - Single isolated 1/8 or 1/16 notes (get their own clean beam bar)
 * - Extension dots ('.') with duration < 1 inside rhythmic subdivisions (e.g. dotted 1/8 + 1/16)
 * - Mixed-rhythm partial secondary beams and inward-facing stubs (e.g. 0.75 + 0.25, 0.5 + 0.25 + 0.25)
 * - Highest upper octave across the beat group (supports 1 and 2 upper dots)
 */
export function computePmlBeamGroups(notes: NoteItem[]): PmlBeamGroup[] {
  const groups: PmlBeamGroup[] = [];
  let activeNotes: NoteItem[] = [];
  let activeStartIndex = 0;
  let activeBeat = -1;

  const flushActive = () => {
    if (activeNotes.length === 0) return;
    const levels = activeNotes.map(getNoteBeamLevel);
    const maxBeamLevel = Math.max(...levels) as 1 | 2 | 3;
    const maxUpperOctave = activeNotes.reduce((maxOct, n) => {
      if (n.isExtensionDot || n.numeral === 0) return maxOct;
      return Math.max(maxOct, Math.max(0, n.octave));
    }, 0);

    groups.push({
      beatIndex: activeBeat,
      notes: activeNotes,
      maxBeamLevel,
      maxUpperOctave,
      segments: buildSegmentsForGroup(activeNotes, activeStartIndex),
    });

    activeNotes = [];
    activeBeat = -1;
  };

  for (let i = 0; i < notes.length; i++) {
    const note = notes[i];
    const level = getNoteBeamLevel(note);
    const beat = Math.floor(note.offset + 1e-6);

    if (level > 0) {
      if (activeNotes.length > 0 && activeBeat === beat) {
        activeNotes.push(note);
      } else {
        flushActive();
        activeNotes = [note];
        activeStartIndex = i;
        activeBeat = beat;
      }
    } else {
      flushActive();
    }
  }

  flushActive();
  return groups;
}

/**
 * Computes the optical Y position of the primary (level-1) beam above a note row,
 * guaranteeing clean clearance over 0, 1, or 2 upper octave dots.
 */
export function computeBeamPrimaryY(
  noteBaselineY: number,
  maxUpperOctave: number,
  metrics: BeamClearanceMetrics
): number {
  if (maxUpperOctave >= 2) {
    const clearance = Math.max(metrics.beamClearanceWithDot + 6, metrics.upperDot2ndOffsetY + 7.5);
    return noteBaselineY - clearance;
  }
  if (maxUpperOctave >= 1) {
    return noteBaselineY - metrics.beamClearanceWithDot;
  }
  return noteBaselineY - metrics.beamClearanceWithoutDot;
}

/**
 * Computes the Y coordinate for choral dynamic markings (pp, p, mp, mf, f, ff, sfz)
 * placed cleanly above the note, octave dots, and any active beams.
 */
export function computeDynamicY(
  noteBaselineY: number,
  maxUpperOctave: number,
  maxBeamLevel: number,
  metrics: BeamClearanceMetrics
): number {
  if (maxBeamLevel > 0) {
    const primaryBeamY = computeBeamPrimaryY(noteBaselineY, maxUpperOctave, metrics);
    const topBeamY = primaryBeamY - (maxBeamLevel - 1) * 4;
    return topBeamY - 6;
  }
  if (maxUpperOctave >= 2) {
    return noteBaselineY - metrics.upperDot2ndOffsetY - 8;
  }
  if (maxUpperOctave >= 1) {
    return noteBaselineY - metrics.beamClearanceWithDot - 3;
  }
  return noteBaselineY - metrics.beamClearanceWithoutDot - 4;
}

// ============================================================================
// 2. Per-Measure Time Signature Resolution
// ============================================================================

export function getEffectiveMeasureTimeSignature(
  tracks: VoiceTrack[],
  measureIdx: number,
  metadata: ScoreMetadata
): { beats: number; beatType: number } {
  for (const track of tracks) {
    const m = track.measures[measureIdx];
    if (m?.timeSignature) {
      return m.timeSignature;
    }
  }
  return metadata.timeSignature;
}

/**
 * Returns the time signature to engrave at the start of a measure if it changes
 * relative to the preceding measure (or differs from the global score signature on measure 0).
 */
export function getMidScoreTimeSignatureChange(
  tracks: VoiceTrack[],
  measureIdx: number,
  metadata: ScoreMetadata
): { beats: number; beatType: number } | null {
  const current = getEffectiveMeasureTimeSignature(tracks, measureIdx, metadata);
  if (measureIdx === 0) {
    if (
      current.beats !== metadata.timeSignature.beats ||
      current.beatType !== metadata.timeSignature.beatType
    ) {
      return current;
    }
    return null;
  }

  const prev = getEffectiveMeasureTimeSignature(tracks, measureIdx - 1, metadata);
  if (current.beats !== prev.beats || current.beatType !== prev.beatType) {
    return current;
  }
  return null;
}

// ============================================================================
// 3. Choral Lyric Hyphenation & Melisma Extender Engine
// ============================================================================

export interface FormattedSyllable {
  displayText: string;
  hasTrailingHyphen: boolean;
}

export interface LyricHyphenItem {
  id: string;
  x: number;
  y: number;
}

export interface LyricMelismaItem {
  id: string;
  x1: number;
  x2: number;
  y: number;
}

export interface NoteCoordLookupEntry {
  x: number;
  y: number;
  trackId: string;
  measureIndex: number;
  noteId: string;
  hasUpperDot: boolean;
  hasLowerDot: boolean;
  note: NoteItem;
}

/**
 * Formats a stored lyric syllable for PML engraving:
 * strips trailing hyphen '-' so it can be centered optically between adjacent syllables.
 */
export function formatDisplaySyllable(rawSyllable: string | undefined): FormattedSyllable {
  if (!rawSyllable) return { displayText: '', hasTrailingHyphen: false };
  const trimmed = rawSyllable.trim();
  if (trimmed === '-' || trimmed === '—') {
    return { displayText: trimmed, hasTrailingHyphen: false };
  }
  if (trimmed.endsWith('-') && trimmed.length > 1) {
    return {
      displayText: trimmed.slice(0, -1).trimEnd(),
      hasTrailingHyphen: true,
    };
  }
  return { displayText: trimmed, hasTrailingHyphen: false };
}

/**
 * Computes centered inter-syllable hyphens ('-') and baseline melisma extender lines ('___')
 * for a single voice track across a system of measures.
 */
export function computeTrackSystemLyricDecorations(params: {
  track: VoiceTrack;
  startMeasureIdx: number;
  endMeasureIdx: number;
  noteCoordMap: Map<string, NoteCoordLookupEntry>;
  slurTies: SlurTieArticulation[];
  systemRightX: number;
  lyricFont: string;
  lyricOffsetY: number;
}): { hyphens: LyricHyphenItem[]; melismas: LyricMelismaItem[] } {
  const {
    track,
    startMeasureIdx,
    endMeasureIdx,
    noteCoordMap,
    slurTies,
    systemRightX,
    lyricFont,
    lyricOffsetY,
  } = params;

  const hyphens: LyricHyphenItem[] = [];
  const melismas: LyricMelismaItem[] = [];

  // Flatten notes in this system for this track
  const flatNotes: Array<{
    measureIndex: number;
    note: NoteItem;
    x: number;
    y: number;
  }> = [];

  for (let mIdx = startMeasureIdx; mIdx < endMeasureIdx; mIdx++) {
    const measure = track.measures[mIdx];
    if (!measure) continue;
    for (const note of measure.notes) {
      const coord = noteCoordMap.get(`${track.id}_${mIdx}_${note.id}`);
      if (!coord) continue;
      flatNotes.push({
        measureIndex: mIdx,
        note,
        x: coord.x,
        y: coord.y,
      });
    }
  }

  // Build quick set of note indices covered inside a slur/tie on this track
  const trackSlurs = slurTies.filter((s) => s.trackId === track.id);

  // Check if there is any lyric syllable in subsequent systems (for trailing line-break hyphen)
  const hasNextSystemSyllable = (() => {
    for (let mIdx = endMeasureIdx; mIdx < track.measures.length; mIdx++) {
      const m = track.measures[mIdx];
      if (!m) continue;
      for (const n of m.notes) {
        if (n.syllable && n.syllable.trim().length > 0) return true;
      }
    }
    return false;
  })();

  for (let i = 0; i < flatNotes.length; i++) {
    const curr = flatNotes[i];
    if (!curr.note.syllable || curr.note.syllable.trim().length === 0) continue;

    const { displayText, hasTrailingHyphen } = formatDisplaySyllable(curr.note.syllable);
    if (!displayText) continue;

    const currHalfW = estimateLyricWidth(displayText, lyricFont, 13) / 2;
    const lyricY = curr.y + lyricOffsetY;

    if (hasTrailingHyphen) {
      // Find next note with a syllable in this system
      let nextSylIdx = -1;
      for (let j = i + 1; j < flatNotes.length; j++) {
        if (flatNotes[j].note.syllable && flatNotes[j].note.syllable!.trim().length > 0) {
          nextSylIdx = j;
          break;
        }
      }

      if (nextSylIdx !== -1) {
        const next = flatNotes[nextSylIdx];
        const nextFormatted = formatDisplaySyllable(next.note.syllable);
        const nextHalfW = estimateLyricWidth(nextFormatted.displayText, lyricFont, 13) / 2;
        const leftEdge = curr.x + currHalfW;
        const rightEdge = next.x - nextHalfW;
        const hyphenX = rightEdge > leftEdge + 4 ? (leftEdge + rightEdge) / 2 : (curr.x + next.x) / 2;
        hyphens.push({
          id: `hy_${track.id}_${curr.measureIndex}_${curr.note.id}`,
          x: Math.round(hyphenX * 10) / 10,
          y: lyricY,
        });
      } else if (hasNextSystemSyllable) {
        // Word wraps to next system -> place clean trailing hyphen near system right margin
        const trailingX = Math.min(systemRightX - 8, curr.x + currHalfW + 10);
        hyphens.push({
          id: `hy_eol_${track.id}_${curr.measureIndex}_${curr.note.id}`,
          x: Math.round(trailingX * 10) / 10,
          y: lyricY,
        });
      }
    } else {
      // Check for melisma continuation: extension dots, isMelismaEnd, or notes under an active slur starting at curr
      const slurFromCurr = trackSlurs.find(
        (s) => s.startMeasureIndex === curr.measureIndex && s.startNoteId === curr.note.id
      );

      let lastSustainedX: number | null = null;
      let hitSlurEnd = false;

      for (let j = i + 1; j < flatNotes.length; j++) {
        const candidate = flatNotes[j];
        // Stop at any new syllable or rest
        if (candidate.note.syllable && candidate.note.syllable.trim().length > 0) break;
        if (candidate.note.numeral === 0 && !candidate.note.isExtensionDot) break;

        const isSlurContinuation = Boolean(slurFromCurr && !hitSlurEnd);
        const isExplicitMelisma = Boolean(candidate.note.isExtensionDot || candidate.note.isMelismaEnd);

        if (isExplicitMelisma || isSlurContinuation) {
          lastSustainedX = candidate.x;
          if (
            slurFromCurr &&
            candidate.measureIndex === slurFromCurr.endMeasureIndex &&
            candidate.note.id === slurFromCurr.endNoteId
          ) {
            hitSlurEnd = true;
          }
          if (candidate.note.isMelismaEnd && !isSlurContinuation) {
            break;
          }
        } else {
          break;
        }
      }

      if (lastSustainedX !== null) {
        const x1 = Math.round((curr.x + currHalfW + 3) * 10) / 10;
        const x2 = Math.round((lastSustainedX + 6) * 10) / 10;
        if (x2 - x1 >= 8) {
          melismas.push({
            id: `mel_${track.id}_${curr.measureIndex}_${curr.note.id}`,
            x1,
            x2,
            y: lyricY + 1.5,
          });
        }
      }
    }
  }

  return { hyphens, melismas };
}

// ============================================================================
// 4. Cross-System Slur & Tie Splitting Geometry
// ============================================================================

export interface RenderedSlurSegment {
  kind: 'full' | 'outgoing' | 'incoming' | 'bridge';
  pathD: string;
  xStart: number;
  yStart: number;
  midX: number;
  midY: number;
  xEnd: number;
  yEnd: number;
  showHandles: boolean;
}

/**
 * Computes exact quadratic Bezier geometry for a slur/tie within a single system,
 * cleanly splitting cross-system slurs into outgoing, bridge, and incoming open arcs.
 */
export function computeSlurSegmentForSystem(params: {
  slur: SlurTieArticulation;
  startMeasureIdx: number;
  endMeasureIdx: number;
  noteCoordMap: Map<string, NoteCoordLookupEntry>;
  trackBaselineY: number | null;
  systemStartX: number;
  systemRightX: number;
}): RenderedSlurSegment | null {
  const {
    slur,
    startMeasureIdx,
    endMeasureIdx,
    noteCoordMap,
    trackBaselineY,
    systemStartX,
    systemRightX,
  } = params;

  const startM = slur.startMeasureIndex;
  const endM = slur.endMeasureIndex;
  const minM = Math.min(startM, endM);
  const maxM = Math.max(startM, endM);

  // Completely outside this system
  if (maxM < startMeasureIdx || minM >= endMeasureIdx) {
    return null;
  }

  const startCoord = noteCoordMap.get(`${slur.trackId}_${slur.startMeasureIndex}_${slur.startNoteId}`);
  const endCoord = noteCoordMap.get(`${slur.trackId}_${slur.endMeasureIndex}_${slur.endNoteId}`);
  if (!startCoord || !endCoord) return null;

  const startInThisSys = startM >= startMeasureIdx && startM < endMeasureIdx;
  const endInThisSys = endM >= startMeasureIdx && endM < endMeasureIdx;
  const isAbove = slur.direction === 'above';

  const calcAnchorY = (coord: NoteCoordLookupEntry, offset: number): number =>
    isAbove
      ? coord.y - (coord.hasUpperDot ? 24 : 16) + offset
      : coord.y + (coord.hasLowerDot ? 26 : 18) + (coord.note.syllable ? 20 : 0) + offset;

  // Case 1: Same system (preserve full interactive drag handles)
  if (startInThisSys && endInThisSys) {
    const xStart = startCoord.x + slur.startXOffset;
    const xEnd = endCoord.x + slur.endXOffset;
    const yStart = calcAnchorY(startCoord, slur.startYOffset);
    const yEnd = calcAnchorY(endCoord, slur.endYOffset);
    const midX = (xStart + xEnd) / 2 + slur.controlPointOffset;
    const midY = isAbove
      ? Math.min(yStart, yEnd) - slur.curvature
      : Math.max(yStart, yEnd) + slur.curvature;

    return {
      kind: 'full',
      pathD: `M ${xStart} ${yStart} Q ${midX} ${midY} ${xEnd} ${yEnd}`,
      xStart,
      yStart,
      midX,
      midY,
      xEnd,
      yEnd,
      showHandles: true,
    };
  }

  // Case 2: Outgoing arc (starts in this system, ends in a later system)
  if (startInThisSys && !endInThisSys) {
    const xStart = startCoord.x + slur.startXOffset;
    const xEnd = Math.max(xStart + 18, systemRightX - 4);
    const yStart = calcAnchorY(startCoord, slur.startYOffset);
    const yEnd = yStart + (isAbove ? -4 : 4);
    const midX = (xStart + xEnd) / 2;
    const midY = isAbove
      ? Math.min(yStart, yEnd) - Math.max(8, slur.curvature * 0.7)
      : Math.max(yStart, yEnd) + Math.max(8, slur.curvature * 0.7);

    return {
      kind: 'outgoing',
      pathD: `M ${xStart} ${yStart} Q ${midX} ${midY} ${xEnd} ${yEnd}`,
      xStart,
      yStart,
      midX,
      midY,
      xEnd,
      yEnd,
      showHandles: false,
    };
  }

  // Case 3: Incoming arc (started in an earlier system, ends in this system)
  if (!startInThisSys && endInThisSys) {
    const xEnd = endCoord.x + slur.endXOffset;
    const xStart = Math.min(xEnd - 18, systemStartX + 6);
    const yEnd = calcAnchorY(endCoord, slur.endYOffset);
    const yStart = yEnd + (isAbove ? -4 : 4);
    const midX = (xStart + xEnd) / 2;
    const midY = isAbove
      ? Math.min(yStart, yEnd) - Math.max(8, slur.curvature * 0.7)
      : Math.max(yStart, yEnd) + Math.max(8, slur.curvature * 0.7);

    return {
      kind: 'incoming',
      pathD: `M ${xStart} ${yStart} Q ${midX} ${midY} ${xEnd} ${yEnd}`,
      xStart,
      yStart,
      midX,
      midY,
      xEnd,
      yEnd,
      showHandles: false,
    };
  }

  // Case 4: Intermediate system bridge (slur starts before and ends after this entire system)
  if (trackBaselineY === null) return null;
  const xStart = systemStartX + 6;
  const xEnd = systemRightX - 4;
  const yBase = isAbove ? trackBaselineY - 20 : trackBaselineY + 26;
  const midX = (xStart + xEnd) / 2;
  const midY = isAbove
    ? yBase - Math.max(8, slur.curvature * 0.65)
    : yBase + Math.max(8, slur.curvature * 0.65);

  return {
    kind: 'bridge',
    pathD: `M ${xStart} ${yBase} Q ${midX} ${midY} ${xEnd} ${yBase}`,
    xStart,
    yStart: yBase,
    midX,
    midY,
    xEnd,
    yEnd: yBase,
    showHandles: false,
  };
}
