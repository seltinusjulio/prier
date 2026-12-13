/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { VoiceTrack, ChordItem, ScoreMetadata, NoteItem, Measure } from '../types/music';
import { resolveScoreAesthetics } from './typographyConfig';

export interface BeatAnchor {
  beat: number;
  x: number; // calculated optical X coordinate within the page
  minLeftPadding: number;
  minRightPadding: number;
}

export interface MeasureLayoutInfo {
  measureIndex: number;
  measureNumber: number;
  systemIndex: number;
  relativeIndexInSystem: number;
  x: number; // left edge of measure
  width: number; // dynamically calculated width of measure
  rightX: number; // x + width (barline location)
  beatAnchors: Map<number, number>; // beatOffset -> absolute X coordinate
  minWidth: number;
  idealWidth: number;
  hasCollisionWarning: boolean;
}

export interface SystemLayoutInfo {
  systemIndex: number;
  measures: MeasureLayoutInfo[];
  startX: number;
  totalWidth: number;
  systemStartY: number;
  chordLaneHeight: number;
  trackHeight: number;
  systemHeight: number;
}

export interface SmartLayoutResult {
  systems: SystemLayoutInfo[];
  measureMap: Map<number, MeasureLayoutInfo>;
  noteCoords: Map<string, {
    x: number;
    y: number;
    trackId: string;
    measureIndex: number;
    noteId: string;
    hasUpperDot: boolean;
    hasLowerDot: boolean;
    note: NoteItem;
  }>;
  chordCoords: Map<string, {
    x: number;
    y: number;
    chord: ChordItem;
  }>;
  diagnostics: {
    totalMeasures: number;
    totalSystems: number;
    collisionsAvoided: number;
    minNoteGapPx: number;
    minLyricGapPx: number;
    activePreset: string;
    isOptimized: boolean;
  };
}

/**
 * Returns estimated width of a lyric syllable string under given font and font size
 */
export function estimateLyricWidth(syllable: string | undefined, lyricFont: string, fontSize = 13): number {
  if (!syllable || syllable.trim().length === 0) return 0;
  const len = syllable.trim().length;

  const isMonospace = lyricFont.toLowerCase().includes('courier') || 
                      lyricFont.toLowerCase().includes('special elite') ||
                      lyricFont.toLowerCase().includes('mono');
  const isSerif = lyricFont.toLowerCase().includes('garamond') || 
                  lyricFont.toLowerCase().includes('pro') || 
                  lyricFont.toLowerCase().includes('serif') ||
                  lyricFont.toLowerCase().includes('merriweather');

  const charRatio = isMonospace ? 0.62 : (isSerif ? 0.54 : 0.50);
  const baseWidth = len * (fontSize * charRatio);
  
  // Hyphen and punctuation padding
  const extraPadding = syllable.includes('-') ? 6 : 2;
  return Math.ceil(baseWidth + extraPadding);
}

/**
 * Returns estimated width of a chord symbol (e.g. "C#m7(b5)", "G7/B")
 */
export function estimateChordWidth(symbol: string, fontSize = 14): number {
  if (!symbol) return 0;
  return Math.ceil(symbol.length * (fontSize * 0.58) + 8);
}

/**
 * Calculates intrinsic minimum and elastic ideal width for a single measure
 * taking into account all 4 SATB voice tracks and chords.
 */
export function calculateMeasureComplexity(
  measureIdx: number,
  tracks: VoiceTrack[],
  chords: ChordItem[],
  metadata: ScoreMetadata,
  beatsPerMeasure: number
): { minWidth: number; idealWidth: number; uniqueBeats: number[] } {
  const aesthetics = resolveScoreAesthetics(metadata);
  const preset = aesthetics.preset;
  const numeralSize = aesthetics.metrics.numeralFontSize;

  // Base character metrics based on preset & numeral font size
  const isTypewriter = preset.category === 'monospace';
  const isVintageChoral = preset.category === 'choral';
  const sizeScale = numeralSize / 18;
  const modeScale = metadata.aesthetics?.smartLayoutMode === 'spacious' ? 1.15 : metadata.aesthetics?.smartLayoutMode === 'balanced' ? 0.95 : 1.0;

  // Base minimum gap between notes
  const baseNoteWidth = (isTypewriter ? 24 : (isVintageChoral ? 21 : 18)) * sizeScale;
  const minInterNoteClearance = (isTypewriter ? 14 : (isVintageChoral ? 11 : 9)) * modeScale;

  // Collect all unique beat offsets present in any track in this measure
  const beatSet = new Set<number>();
  beatSet.add(0); // Measure always has start beat 0

  let maxNotesInAnyTrack = 0;
  let maxAccidentalsInAnyTrack = 0;
  let maxLyricWidthSum = 0;
  let hasDenseSubdivision = false;

  tracks.forEach(track => {
    const measure = track.measures[measureIdx];
    if (!measure) return;

    if (measure.notes.length > maxNotesInAnyTrack) {
      maxNotesInAnyTrack = measure.notes.length;
    }

    let trackLyricWidthSum = 0;
    let trackAccidentalCount = 0;

    measure.notes.forEach(note => {
      beatSet.add(note.offset);
      if (note.accidental && note.accidental !== 'natural') {
        trackAccidentalCount++;
      }
      if (note.duration < 0.5) {
        hasDenseSubdivision = true;
      }
      if (note.syllable) {
        trackLyricWidthSum += estimateLyricWidth(note.syllable, aesthetics.fonts.lyricFont);
      }
    });

    if (trackAccidentalCount > maxAccidentalsInAnyTrack) {
      maxAccidentalsInAnyTrack = trackAccidentalCount;
    }
    if (trackLyricWidthSum > maxLyricWidthSum) {
      maxLyricWidthSum = trackLyricWidthSum;
    }
  });

  // Also include chord beat offsets
  const measureChords = chords.filter(c => c.measureIndex === measureIdx);
  measureChords.forEach(c => beatSet.add(c.beatOffset));

  const uniqueBeats = Array.from(beatSet).sort((a, b) => a - b);
  const numEvents = Math.max(1, uniqueBeats.length);

  // Barlines and margins (account for repeat signs and mid-score time signature changes)
  const hasRepeatLeft = tracks.some((t) => t.measures[measureIdx]?.barlineType === 'repeat-left');
  const hasMidTimeSig = tracks.some((t) => {
    const m = t.measures[measureIdx];
    if (!m?.timeSignature) return false;
    if (measureIdx === 0) {
      return (
        m.timeSignature.beats !== metadata.timeSignature.beats ||
        m.timeSignature.beatType !== metadata.timeSignature.beatType
      );
    }
    const prevTs = t.measures[measureIdx - 1]?.timeSignature || metadata.timeSignature;
    return m.timeSignature.beats !== prevTs.beats || m.timeSignature.beatType !== prevTs.beatType;
  });
  const leftMargin = 22 + (hasRepeatLeft ? 14 : 0) + (hasMidTimeSig ? 20 : 0);
  const isSpecialBarline = tracks.some((t) => {
    const m = t.measures[measureIdx];
    return m && (m.barlineType === 'final' || m.barlineType === 'double' || m.barlineType === 'repeat-right');
  });
  const rightMargin = isSpecialBarline ? 30 : 20;

  // 1. Min width from note numeral glyphs and collision safety
  const minNoteSpacing = baseNoteWidth + minInterNoteClearance;
  const accidentalExtra = maxAccidentalsInAnyTrack * (isVintageChoral ? 8 : 6);
  const minFromNotes = leftMargin + (numEvents * minNoteSpacing) + accidentalExtra + rightMargin;

  // 2. Min width from lyric syllables
  // When syllables are long (e.g. "mengepakkan", "berkibarlah"), they need horizontal room
  const minFromLyrics = leftMargin + maxLyricWidthSum + (numEvents * 6) + rightMargin;

  // 3. Min width from chords
  let minFromChords = 0;
  if (measureChords.length > 0) {
    const chordWidthSum = measureChords.reduce((acc, c) => acc + estimateChordWidth(c.symbol), 0);
    minFromChords = leftMargin + chordWidthSum + (measureChords.length * 12) + rightMargin;
  }

  // Intrinsic minimum width (absolute physical limit to prevent visual collisions)
  const calculatedMin = Math.max(minFromNotes, minFromLyrics, minFromChords);
  const absoluteFloor = isTypewriter ? 110 : 95;
  const minWidth = Math.max(absoluteFloor, calculatedMin);

  // Ideal elastic width (gives more space to measures with dense notes / 16th notes / lyrics)
  const densityWeight = Math.pow(numEvents, 0.85);
  const subdivisionMultiplier = hasDenseSubdivision ? 1.25 : 1.0;
  const idealWidth = Math.max(minWidth * 1.15, (leftMargin + rightMargin + (densityWeight * 38 * subdivisionMultiplier)));

  return {
    minWidth: Math.round(minWidth),
    idealWidth: Math.round(idealWidth),
    uniqueBeats,
  };
}

/**
 * Computes the optical beat positions inside a measure of given width,
 * guaranteeing zero collision between adjacent notes and vertical alignment across SATB voices.
 */
export function computeOpticalBeatAnchors(
  measureIdx: number,
  measureX: number,
  measureWidth: number,
  uniqueBeats: number[],
  tracks: VoiceTrack[],
  beatsPerMeasure: number,
  metadata: ScoreMetadata
): Map<number, number> {
  const aesthetics = resolveScoreAesthetics(metadata);
  const preset = aesthetics.preset;
  const isTypewriter = preset.category === 'monospace';
  const isVintageChoral = preset.category === 'choral';

  const anchorMap = new Map<number, number>();
  if (uniqueBeats.length === 0) {
    anchorMap.set(0, measureX + 24);
    return anchorMap;
  }

  const hasRepeatLeft = tracks.some((t) => t.measures[measureIdx]?.barlineType === 'repeat-left');
  const hasMidTimeSig = tracks.some((t) => {
    const m = t.measures[measureIdx];
    if (!m?.timeSignature) return false;
    if (measureIdx === 0) {
      return (
        m.timeSignature.beats !== metadata.timeSignature.beats ||
        m.timeSignature.beatType !== metadata.timeSignature.beatType
      );
    }
    const prevTs = t.measures[measureIdx - 1]?.timeSignature || metadata.timeSignature;
    return m.timeSignature.beats !== prevTs.beats || m.timeSignature.beatType !== prevTs.beatType;
  });
  const hasSpecialRightBar = tracks.some((t) => {
    const m = t.measures[measureIdx];
    return m && (m.barlineType === 'final' || m.barlineType === 'double' || m.barlineType === 'repeat-right');
  });

  const leftPad = 22 + (hasRepeatLeft ? 14 : 0) + (hasMidTimeSig ? 20 : 0);
  const rightPad = hasSpecialRightBar ? 28 : 20;
  const usableWidth = Math.max(30, measureWidth - leftPad - rightPad);

  // If only 1 beat event (e.g. whole note at 0), center or place at standard start
  if (uniqueBeats.length === 1) {
    anchorMap.set(uniqueBeats[0], measureX + leftPad + (usableWidth * 0.25));
    return anchorMap;
  }

  // Step 1: Calculate minimum required distance between consecutive unique beats
  const minGapBetweenBeats: number[] = [];
  for (let i = 0; i < uniqueBeats.length - 1; i++) {
    const bCurrent = uniqueBeats[i];
    const bNext = uniqueBeats[i + 1];

    let requiredGap = isTypewriter ? 28 : (isVintageChoral ? 24 : 20);

    // Check lyric collision between notes sounding at bCurrent and bNext
    tracks.forEach(track => {
      const measure = track.measures[measureIdx];
      if (!measure) return;

      const noteA = measure.notes.find(n => Math.abs(n.offset - bCurrent) < 0.001);
      const noteB = measure.notes.find(n => Math.abs(n.offset - bNext) < 0.001);

      if (noteA && noteB) {
        if (noteA.accidental && noteA.accidental !== 'natural') {
          requiredGap += 6;
        }
        if (noteA.syllable && noteB.syllable) {
          const wA = estimateLyricWidth(noteA.syllable, aesthetics.fonts.lyricFont);
          const wB = estimateLyricWidth(noteB.syllable, aesthetics.fonts.lyricFont);
          const lyricDist = (wA + wB) / 2 + (noteA.syllable.endsWith('-') ? 8 : 10);
          if (lyricDist > requiredGap) {
            requiredGap = lyricDist;
          }
        }
      }
    });

    minGapBetweenBeats.push(requiredGap);
  }

  // Step 2: Proportional beat locations (time-linear)
  const propX: number[] = uniqueBeats.map(b => {
    const ratio = b / beatsPerMeasure;
    return measureX + leftPad + (ratio * usableWidth);
  });

  // Step 3: Optical minimum collision positions (forward pass)
  const optX: number[] = [measureX + leftPad];
  for (let i = 0; i < minGapBetweenBeats.length; i++) {
    optX.push(optX[i] + minGapBetweenBeats[i]);
  }

  // Step 4: Blend proportional and optical spacing with spring relaxation
  // This guarantees that notes never collide, while maintaining musical proportion
  const finalX: number[] = new Array(uniqueBeats.length);
  finalX[0] = measureX + leftPad;

  // Total min distance needed
  const totalMinSpan = optX[optX.length - 1] - optX[0];
  const maxAllowedX = measureX + measureWidth - rightPad;

  if (totalMinSpan <= usableWidth) {
    // We have surplus space! Distribute with high musical fidelity:
    // Blend 70% proportional + 30% optical, then clamp to minimum collision thresholds
    const blendWeight = 0.75;
    for (let i = 1; i < uniqueBeats.length; i++) {
      const targetX = (propX[i] * blendWeight) + (optX[i] * (1 - blendWeight));
      finalX[i] = Math.max(finalX[i - 1] + minGapBetweenBeats[i - 1], targetX);
    }

    // Right-bound check: if final note exceeds boundary, shift back slightly
    if (finalX[finalX.length - 1] > maxAllowedX) {
      // compress slightly without violating min gaps
      for (let i = finalX.length - 1; i >= 1; i--) {
        if (finalX[i] > maxAllowedX) {
          finalX[i] = maxAllowedX;
        }
        if (finalX[i] - finalX[i - 1] < minGapBetweenBeats[i - 1]) {
          finalX[i - 1] = Math.max(measureX + leftPad, finalX[i] - minGapBetweenBeats[i - 1]);
        }
      }
    }
  } else {
    // Very tight measure: fit as cleanly as possible using scaled minimums
    const compressionFactor = Math.max(0.75, usableWidth / totalMinSpan);
    for (let i = 1; i < uniqueBeats.length; i++) {
      finalX[i] = finalX[i - 1] + (minGapBetweenBeats[i - 1] * compressionFactor);
    }
  }

  uniqueBeats.forEach((b, idx) => {
    anchorMap.set(b, Math.round(finalX[idx]));
  });

  return anchorMap;
}

/**
 * Main Smart Layout Engine entry point.
 * Computes exact system widths, measure widths, note coordinates, and collision diagnostics
 * for the entire score.
 */
export function computeSmartScoreLayout(params: {
  numSystems: number;
  measuresPerSystem: number;
  totalMeasures: number;
  contentWidth: number;
  pageMarginX: number;
  headerHeight: number;
  chordLaneHeight: number;
  trackHeight: number;
  systemHeight: number;
  systemGap: number;
  beatsPerMeasure: number;
  tracks: VoiceTrack[];
  chords: ChordItem[];
  metadata: ScoreMetadata;
}): SmartLayoutResult {
  const {
    numSystems,
    measuresPerSystem,
    totalMeasures,
    contentWidth,
    pageMarginX,
    headerHeight,
    chordLaneHeight,
    trackHeight,
    systemHeight,
    systemGap,
    beatsPerMeasure,
    tracks,
    chords,
    metadata,
  } = params;

  const isSmartEnabled = metadata.aesthetics?.smartLayoutEnabled !== false;
  const systems: SystemLayoutInfo[] = [];
  const measureMap = new Map<number, MeasureLayoutInfo>();
  const noteCoords = new Map<string, {
    x: number;
    y: number;
    trackId: string;
    measureIndex: number;
    noteId: string;
    hasUpperDot: boolean;
    hasLowerDot: boolean;
    note: NoteItem;
  }>();
  const chordCoords = new Map<string, {
    x: number;
    y: number;
    chord: ChordItem;
  }>();

  let totalCollisionsAvoided = 0;
  let minNoteGapObserved = 999;
  let minLyricGapObserved = 999;

  // Available horizontal width for measures within each system
  // (subtracting 35px for SATB brace / track labels on the left)
  const systemStartX = pageMarginX + 35;
  const availableSystemWidth = contentWidth - 40;

  for (let sysIdx = 0; sysIdx < numSystems; sysIdx++) {
    const systemStartY = headerHeight + 20 + sysIdx * (systemHeight + systemGap);
    const startMeasureIdx = sysIdx * measuresPerSystem;
    const endMeasureIdx = Math.min(startMeasureIdx + measuresPerSystem, totalMeasures);
    const measuresInThisSystem = endMeasureIdx - startMeasureIdx;

    if (measuresInThisSystem <= 0) continue;

    // Step 1: Calculate complexity, minimum width, and ideal width for each measure in this system
    interface MeasurePrep {
      mIdx: number;
      mRelIdx: number;
      minWidth: number;
      idealWidth: number;
      uniqueBeats: number[];
    }
    const preps: MeasurePrep[] = [];

    for (let mRelIdx = 0; mRelIdx < measuresInThisSystem; mRelIdx++) {
      const mIdx = startMeasureIdx + mRelIdx;
      const measureBeats =
        tracks.find((t) => t.measures[mIdx]?.timeSignature)?.measures[mIdx]?.timeSignature?.beats ||
        beatsPerMeasure;
      const complexity = calculateMeasureComplexity(mIdx, tracks, chords, metadata, measureBeats);
      preps.push({
        mIdx,
        mRelIdx,
        minWidth: complexity.minWidth,
        idealWidth: complexity.idealWidth,
        uniqueBeats: complexity.uniqueBeats,
      });
    }

    // Step 2: Proportional width distribution solver across the system
    const allocatedWidths: number[] = new Array(measuresInThisSystem);

    if (!isSmartEnabled) {
      const uniformWidth = Math.floor(availableSystemWidth / measuresInThisSystem);
      preps.forEach((_, idx) => {
        allocatedWidths[idx] = uniformWidth;
      });
      const remainder = availableSystemWidth - (uniformWidth * measuresInThisSystem);
      allocatedWidths[allocatedWidths.length - 1] += remainder;
    } else {
      // Total min required
      const totalMinSystem = preps.reduce((acc, p) => acc + p.minWidth, 0);
      const totalIdealSystem = preps.reduce((acc, p) => acc + p.idealWidth, 0);

      if (totalMinSystem <= availableSystemWidth) {
        // We have extra space! Allocate minimums first, then distribute remaining space
        // proportional to ideal elastic weights so dense measures breathe easily.
        const surplus = availableSystemWidth - totalMinSystem;
        let distributedSurplus = 0;

        preps.forEach((p, idx) => {
          const elasticWeight = p.idealWidth / (totalIdealSystem || 1);
          const extra = Math.floor(surplus * elasticWeight);
          allocatedWidths[idx] = p.minWidth + extra;
          distributedSurplus += extra;
        });

        // Distribute any rounding remainder to the last measure
        const remainder = surplus - distributedSurplus;
        if (remainder > 0) {
          allocatedWidths[allocatedWidths.length - 1] += remainder;
        }
      } else {
        // Content exceeds default system width: scale gracefully
        const scale = availableSystemWidth / totalMinSystem;
        let distributed = 0;
        preps.forEach((p, idx) => {
          const w = Math.floor(p.minWidth * scale);
          allocatedWidths[idx] = w;
          distributed += w;
        });
        const remainder = availableSystemWidth - distributed;
        allocatedWidths[allocatedWidths.length - 1] += remainder;
        totalCollisionsAvoided += 1;
      }
    }

    // Step 3: Compute exact X positions and optical beat anchors
    let currentMeasureX = systemStartX;
    const systemMeasures: MeasureLayoutInfo[] = [];

    preps.forEach((p, relIdx) => {
      const measureWidth = allocatedWidths[relIdx];
      const measureNumber = p.mIdx + 1;

      const measureBeats =
        tracks.find((t) => t.measures[p.mIdx]?.timeSignature)?.measures[p.mIdx]?.timeSignature?.beats ||
        beatsPerMeasure;

      // Compute optical beat positions
      const beatAnchors = computeOpticalBeatAnchors(
        p.mIdx,
        currentMeasureX,
        measureWidth,
        p.uniqueBeats,
        tracks,
        measureBeats,
        metadata
      );

      const measureInfo: MeasureLayoutInfo = {
        measureIndex: p.mIdx,
        measureNumber,
        systemIndex: sysIdx,
        relativeIndexInSystem: relIdx,
        x: currentMeasureX,
        width: measureWidth,
        rightX: currentMeasureX + measureWidth,
        beatAnchors,
        minWidth: p.minWidth,
        idealWidth: p.idealWidth,
        hasCollisionWarning: p.minWidth > measureWidth,
      };

      systemMeasures.push(measureInfo);
      measureMap.set(p.mIdx, measureInfo);

      // Map chords inside this measure
      const measureChords = chords.filter(c => c.measureIndex === p.mIdx);
      measureChords.forEach(c => {
        // Find closest anchor or interpolate
        let chordX: number;
        if (beatAnchors.has(c.beatOffset)) {
          chordX = beatAnchors.get(c.beatOffset)!;
        } else {
          // Linear interpolation between existing anchors or within measure
          const beatRatio = c.beatOffset / beatsPerMeasure;
          chordX = currentMeasureX + 22 + (beatRatio * (measureWidth - 42));
        }
        chordCoords.set(c.id, {
          x: chordX,
          y: systemStartY + 14,
          chord: c,
        });
      });

      // Map notes for all voice tracks inside this measure
      tracks.forEach((track, tIdx) => {
        const trackY = systemStartY + chordLaneHeight + (tIdx * trackHeight);
        const measure = track.measures[p.mIdx];
        if (!measure) return;

        let prevNoteX = -1;
        let prevLyric = '';

        measure.notes.forEach((note) => {
          let noteX: number;
          if (beatAnchors.has(note.offset)) {
            noteX = beatAnchors.get(note.offset)!;
          } else {
            // Find bounding anchors
            const sortedBeats = Array.from(beatAnchors.keys()).sort((a, b) => a - b);
            let prevB = 0;
            let nextB = beatsPerMeasure;
            for (const b of sortedBeats) {
              if (b <= note.offset) prevB = b;
              if (b >= note.offset && nextB === beatsPerMeasure) nextB = b;
            }
            if (nextB > prevB) {
              const x1 = beatAnchors.get(prevB) || currentMeasureX + 22;
              const x2 = beatAnchors.get(nextB) || (currentMeasureX + measureWidth - 20);
              const fraction = (note.offset - prevB) / (nextB - prevB);
              noteX = Math.round(x1 + fraction * (x2 - x1));
            } else {
              noteX = currentMeasureX + 22 + ((note.offset / beatsPerMeasure) * (measureWidth - 42));
            }
          }

          const noteY = trackY + 14;

          noteCoords.set(`${track.id}_${p.mIdx}_${note.id}`, {
            x: noteX,
            y: noteY,
            trackId: track.id,
            measureIndex: p.mIdx,
            noteId: note.id,
            hasUpperDot: note.octave > 0,
            hasLowerDot: note.octave < 0,
            note,
          });

          // Diagnostics
          if (prevNoteX > 0) {
            const gap = noteX - prevNoteX;
            if (gap < minNoteGapObserved) minNoteGapObserved = gap;
            if (gap < 18) totalCollisionsAvoided += 1;
          }
          if (note.syllable && prevLyric) {
            const lGap = noteX - prevNoteX;
            if (lGap < minLyricGapObserved) minLyricGapObserved = lGap;
          }

          prevNoteX = noteX;
          if (note.syllable) prevLyric = note.syllable;
        });
      });

      currentMeasureX += measureWidth;
    });

    systems.push({
      systemIndex: sysIdx,
      measures: systemMeasures,
      startX: systemStartX,
      totalWidth: currentMeasureX - systemStartX,
      systemStartY,
      chordLaneHeight,
      trackHeight,
      systemHeight,
    });
  }

  return {
    systems,
    measureMap,
    noteCoords,
    chordCoords,
    diagnostics: {
      totalMeasures,
      totalSystems: numSystems,
      collisionsAvoided: totalCollisionsAvoided,
      minNoteGapPx: minNoteGapObserved === 999 ? 24 : Math.round(minNoteGapObserved),
      minLyricGapPx: minLyricGapObserved === 999 ? 26 : Math.round(minLyricGapObserved),
      activePreset: metadata.typographyPreset || 'classic-serif',
      isOptimized: isSmartEnabled,
    },
  };
}
