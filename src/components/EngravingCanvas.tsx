import React, { useMemo, useRef, useState } from 'react';
import { ScoreData, NoteItem, ChordItem, SlurTieArticulation } from '../types/music';
import { formatHeaderSignature } from '../utils/musicTheory';
import { resolveScoreAesthetics } from '../utils/typographyConfig';
import { computeSmartScoreLayout } from '../utils/smartLayoutEngine';
import {
  computeStaffPlayheadPosition,
  findAdjacentLyricNote,
} from '../utils/staffNotationUtils';
import {
  computePmlBeamGroups,
  computeBeamPrimaryY,
  computeDynamicY,
  getEffectiveMeasureTimeSignature,
  getMidScoreTimeSignatureChange,
  formatDisplaySyllable,
  computeTrackSystemLyricDecorations,
  computeSlurSegmentForSystem,
} from '../utils/pmlEngravingEngine';

interface EngravingCanvasProps {
  score: ScoreData;
  activeTrackId: string;
  selectedNoteId: string | null;
  selectedNoteIds?: string[];
  selectedMeasureIndex?: number | null;
  onSelectMeasure?: (measureIndex: number) => void;
  onSelectNote: (trackId: string, measureIndex: number, noteIndex: number, note: NoteItem, isShiftKey?: boolean) => void;
  onUpdateNoteLyric?: (noteId: string, lyric: string) => void;
  currentPlaybackBeat: number;
  measuresPerSystem?: number;
  zoomLevel?: number;
  svgRef?: React.RefObject<SVGSVGElement | null>;
  // Chord props
  selectedChordId?: string | null;
  onSelectChord?: (chord: ChordItem) => void;
  onAddChordAtMeasure?: (measureIndex: number, beatOffset: number) => void;
  // Slur and Tie props
  selectedSlurTieId?: string | null;
  onSelectSlurTie?: (slurTie: SlurTieArticulation) => void;
  onUpdateSlurTie?: (slurTieId: string, updates: Partial<SlurTieArticulation>) => void;
}

export const EngravingCanvas: React.FC<EngravingCanvasProps> = ({
  score,
  activeTrackId,
  selectedNoteId,
  selectedNoteIds = [],
  selectedMeasureIndex = null,
  onSelectMeasure,
  onSelectNote,
  onUpdateNoteLyric,
  currentPlaybackBeat,
  measuresPerSystem = 4,
  zoomLevel = 1.0,
  svgRef,
  selectedChordId,
  onSelectChord,
  onAddChordAtMeasure,
  selectedSlurTieId,
  onSelectSlurTie,
  onUpdateSlurTie,
}) => {
  const { metadata, tracks, chords = [], slurTies = [] } = score;

  // Dragging state for interactive Slur/Tie control handles
  const [dragHandle, setDragHandle] = useState<{
    slurId: string;
    handleType: 'apex' | 'start' | 'end';
    initialY: number;
    initialCurvature: number;
    initialOffset: number;
    initialStartX: number;
    initialEndX: number;
  } | null>(null);

  // Inline lyric editing state (activated via double-clicking a note on canvas)
  const [editingLyric, setEditingLyric] = useState<{
    trackId: string;
    measureIndex: number;
    noteIndex: number;
    noteId: string;
    value: string;
  } | null>(null);
  const skipLyricBlurRef = useRef(false);

  const startInlineLyricEdit = (
    trackId: string,
    measureIndex: number,
    noteIndex: number,
    note: NoteItem
  ) => {
    if (!onUpdateNoteLyric || note.isExtensionDot) return;
    onSelectNote(trackId, measureIndex, noteIndex, note, false);
    setEditingLyric({
      trackId,
      measureIndex,
      noteIndex,
      noteId: note.id,
      value: note.syllable || '',
    });
  };

  const commitInlineLyric = (advanceDirection?: 1 | -1) => {
    if (!editingLyric) return;
    const { trackId, noteId, value } = editingLyric;
    onUpdateNoteLyric?.(noteId, value.trim());

    if (advanceDirection) {
      const trk = tracks.find((t) => t.id === trackId);
      const nextTarget = trk
        ? findAdjacentLyricNote(trk.measures, noteId, advanceDirection)
        : null;
      if (nextTarget) {
        onSelectNote(
          trackId,
          nextTarget.measureIndex,
          nextTarget.noteIndex,
          nextTarget.note,
          false
        );
        setEditingLyric({
          trackId,
          measureIndex: nextTarget.measureIndex,
          noteIndex: nextTarget.noteIndex,
          noteId: nextTarget.note.id,
          value: nextTarget.note.syllable || '',
        });
        return;
      }
    }

    setEditingLyric(null);
  };

  // Optical metrics, colors, and typography resolved for the active score
  const aesthetics = useMemo(() => resolveScoreAesthetics(metadata), [metadata]);
  const fontConfig = useMemo(() => ({
    titleFont: aesthetics.fonts.titleFont,
    bodyFont: aesthetics.fonts.bodyFont,
    numeralFont: aesthetics.fonts.numeralFont,
    chordFont: aesthetics.fonts.chordFont,
    lyricFont: aesthetics.fonts.lyricFont,
    bgColor: aesthetics.colors.bg,
    textColor: aesthetics.colors.text,
    staffLineColor: aesthetics.colors.staffLine,
  }), [aesthetics]);

  // Total measures
  const totalMeasures = tracks[0]?.measures.length || 0;
  const numSystems = Math.ceil(totalMeasures / measuresPerSystem);

  // Dimensions
  const pageWidth = 1060;
  const pageMarginX = 50;
  const contentWidth = pageWidth - (pageMarginX * 2);

  const headerHeight = 160;
  const chordLaneHeight = 24; // dedicated top lane for chords
  const trackHeight = aesthetics.metrics.trackHeight; // calibrated height for numerals + dots + lyrics
  const systemGap = 42;
  const systemHeight = chordLaneHeight + (tracks.length * trackHeight) + 24;
  const totalHeight = headerHeight + (numSystems * (systemHeight + systemGap)) + 80;

  // Active measure index from current beat (respecting pickup/anacrusis measures)
  const beatsPerMeasure = metadata.timeSignature.beats || 4;
  const activeMeasureIndex =
    computeStaffPlayheadPosition(tracks[0]?.measures || [], beatsPerMeasure, currentPlaybackBeat)
      ?.measureIndex ?? Math.floor(currentPlaybackBeat / beatsPerMeasure);

  // Smart Layout Engine computation for note/chord/measure positioning
  const smartLayout = useMemo(() => computeSmartScoreLayout({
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
  }), [numSystems, measuresPerSystem, totalMeasures, contentWidth, pageMarginX, headerHeight, chordLaneHeight, trackHeight, systemHeight, systemGap, beatsPerMeasure, tracks, chords, metadata]);

  // Map to store note coordinates for slur/tie bezier calculations: `${trackId}_${measureIndex}_${noteId}`
  const noteCoordMap = smartLayout.noteCoords;

  // Handle dragging on SVG
  const handleSvgMouseMove = (e: React.MouseEvent<SVGSVGElement>) => {
    if (!dragHandle || !onUpdateSlurTie) return;

    const { slurId, handleType, initialY, initialCurvature, initialOffset } = dragHandle;
    const currentSlur = slurTies.find(s => s.id === slurId);
    if (!currentSlur) return;

    const deltaY = e.clientY - initialY;

    if (handleType === 'apex') {
      // Adjust curvature based on vertical movement
      // If direction is 'above', dragging up (negative deltaY) increases curvature
      const multiplier = currentSlur.direction === 'above' ? -0.8 : 0.8;
      const newCurvature = Math.max(4, Math.min(60, Math.round(initialCurvature + (deltaY * multiplier))));
      onUpdateSlurTie(slurId, { curvature: newCurvature });
    }
  };

  const handleSvgMouseUp = () => {
    setDragHandle(null);
  };

  return (
    <div className="w-full flex justify-center px-5 py-4 overflow-auto">
      <svg
        ref={svgRef}
        viewBox={`0 0 ${pageWidth} ${totalHeight}`}
        preserveAspectRatio="xMidYMin meet"
        onMouseMove={handleSvgMouseMove}
        onMouseUp={handleSvgMouseUp}
        style={{
          width: `${pageWidth * zoomLevel}px`,
          maxWidth: zoomLevel <= 1 ? '100%' : undefined,
          height: zoomLevel <= 1 ? 'auto' : `${totalHeight * zoomLevel}px`,
          aspectRatio: `${pageWidth} / ${totalHeight}`,
          backgroundColor: fontConfig.bgColor,
          fontFamily: fontConfig.bodyFont,
        }}
        className="paper-sheet-shadow rounded-[2px] shrink-0 transition-all duration-150 print:shadow-none print:w-full print:h-auto select-none"
      >
        {/* Paper tone subtle texture overlay */}
        {aesthetics.paperTone.id === 'warm-choral' && (
          <rect
            x="0"
            y="0"
            width={pageWidth}
            height={totalHeight}
            fill="#FAF6EE"
            opacity="0.5"
          />
        )}
        {aesthetics.paperTone.id === 'parchment' && (
          <rect
            x="0"
            y="0"
            width={pageWidth}
            height={totalHeight}
            fill="#EFE8D8"
            opacity="0.35"
          />
        )}

        {/* ================= HEADER SECTION ================= */}
        <g id="score-header">
          {/* Main Title */}
          <text
            x={pageWidth / 2}
            y={60}
            textAnchor="middle"
            style={{ fontFamily: fontConfig.titleFont }}
            className="text-2xl font-bold tracking-wider"
            fill={fontConfig.textColor}
            fontSize="28"
          >
            {metadata.title.toUpperCase()}
          </text>

          {/* Subtitle */}
          {metadata.subtitle && (
            <text
              x={pageWidth / 2}
              y={88}
              textAnchor="middle"
              style={{ fontFamily: fontConfig.bodyFont }}
              className="text-sm italic"
              fill={fontConfig.textColor}
              opacity="0.8"
              fontSize="14"
            >
              {metadata.subtitle}
            </text>
          )}

          {/* Left Signature: Key, Time, Tempo */}
          <text
            x={pageMarginX}
            y={130}
            textAnchor="start"
            style={{ fontFamily: fontConfig.bodyFont }}
            className="text-xs font-semibold"
            fill={fontConfig.textColor}
            fontSize="13"
          >
            {formatHeaderSignature(
              metadata.keyRoot,
              metadata.timeSignature.beats,
              metadata.timeSignature.beatType,
              metadata.bpm,
              metadata.tempoMarking
            )}
          </text>

          {/* Right Credit: Composer & Arranger */}
          <text
            x={pageWidth - pageMarginX}
            y={124}
            textAnchor="end"
            style={{ fontFamily: fontConfig.bodyFont }}
            className="text-xs font-semibold"
            fill={fontConfig.textColor}
            fontSize="13"
          >
            {metadata.composer}
          </text>
          {metadata.arranger && (
            <text
              x={pageWidth - pageMarginX}
              y={140}
              textAnchor="end"
              style={{ fontFamily: fontConfig.bodyFont }}
              className="text-xs italic"
              fill={fontConfig.textColor}
              opacity="0.8"
              fontSize="12"
            >
              {metadata.arranger}
            </text>
          )}
        </g>

        {/* Divider hairline */}
        <line
          x1={pageMarginX}
          y1={150}
          x2={pageWidth - pageMarginX}
          y2={150}
          stroke={fontConfig.staffLineColor}
          strokeWidth="0.8"
          opacity="0.4"
        />

        {/* ================= SYSTEMS (SYSTEM BY SYSTEM) ================= */}
        {Array.from({ length: numSystems }).map((_, sysIdx) => {
          const systemStartY = headerHeight + 20 + sysIdx * (systemHeight + systemGap);
          const startMeasureIdx = sysIdx * measuresPerSystem;
          const endMeasureIdx = Math.min(startMeasureIdx + measuresPerSystem, totalMeasures);
          const measuresInThisSystem = endMeasureIdx - startMeasureIdx;
          if (measuresInThisSystem <= 0) return null;

          const fallbackMeasureWidth = (contentWidth - 40) / measuresInThisSystem;
          const systemStartX = pageMarginX + 35; // space for SATB bracket
          const lastMeasureLayout = smartLayout.measureMap.get(endMeasureIdx - 1);
          const systemRightX = lastMeasureLayout
            ? lastMeasureLayout.rightX
            : systemStartX + measuresInThisSystem * fallbackMeasureWidth;
          const systemBarTopY = systemStartY + chordLaneHeight - 14;
          const systemBarBottomY =
            systemStartY + chordLaneHeight + Math.max(0, tracks.length - 1) * trackHeight + 28;

          return (
            <g key={`system_${sysIdx}`} id={`system_${sysIdx}`}>
              {/* SATB Left Bracket / Brace */}
              <g id={`brace_${sysIdx}`}>
                <path
                  d={`M ${pageMarginX + 8} ${systemBarTopY}
                      L ${pageMarginX} ${systemBarTopY}
                      L ${pageMarginX} ${systemBarBottomY}
                      L ${pageMarginX + 8} ${systemBarBottomY}`}
                  fill="none"
                  stroke={fontConfig.textColor}
                  strokeWidth="2.4"
                  strokeLinecap="round"
                />
              </g>

              {/* Connected Left System Barline (unless measure 0 of this system draws repeat-left) */}
              {tracks[0]?.measures[startMeasureIdx]?.barlineType !== 'repeat-left' && (
                <line
                  data-system-barline="start"
                  x1={systemStartX}
                  y1={systemBarTopY}
                  x2={systemStartX}
                  y2={systemBarBottomY}
                  stroke={fontConfig.textColor}
                  strokeWidth="1.25"
                />
              )}

              {/* ================= CHORD NOTATION LANE (ABOVE TOP STAFF) ================= */}
              <g id={`chords_sys_${sysIdx}`}>
                {Array.from({ length: measuresInThisSystem }).map((_, mRelIdx) => {
                  const mIdx = startMeasureIdx + mRelIdx;
                  const measureLayout = smartLayout.measureMap.get(mIdx);
                  const measureX = measureLayout ? measureLayout.x : systemStartX + (mRelIdx * fallbackMeasureWidth);
                  const measureWidth = measureLayout ? measureLayout.width : fallbackMeasureWidth;
                  const measureChords = chords.filter(c => c.measureIndex === mIdx);

                  return (
                    <g key={`chord_meas_${mIdx}`} className="group/chord-lane">
                      {/* Interactive hover zone to add chord on click */}
                      <rect
                        x={measureX}
                        y={systemStartY}
                        width={measureWidth}
                        height={chordLaneHeight + 4}
                        fill="transparent"
                        className="cursor-pointer hover:fill-[#1E4E79]/5 transition-colors"
                        onClick={(e) => {
                          e.stopPropagation();
                          const rect = e.currentTarget.getBoundingClientRect();
                          const clickX = e.clientX - rect.left;
                          const beat = Math.min(beatsPerMeasure - 1, Math.floor((clickX / measureWidth) * beatsPerMeasure));
                          if (onAddChordAtMeasure) {
                            onAddChordAtMeasure(mIdx, beat);
                          }
                        }}
                      />

                      {/* Render chords in this measure */}
                      {measureChords.map((chord) => {
                        const chordCoord = smartLayout.chordCoords.get(chord.id);
                        const chordX = chordCoord ? chordCoord.x : measureX + 20 + ((chord.beatOffset / beatsPerMeasure) * (measureWidth - 36));
                        const chordY = chordCoord ? chordCoord.y : systemStartY + 14;
                        const isSelected = chord.id === selectedChordId;

                        return (
                          <g
                            key={chord.id}
                            className="cursor-pointer group/chord"
                            onClick={(e) => {
                              e.stopPropagation();
                              if (onSelectChord) onSelectChord(chord);
                            }}
                          >
                            {/* Selection highlight box */}
                            {isSelected && (
                              <rect
                                x={chordX - 14}
                                y={chordY - 14}
                                width={36}
                                height={20}
                                rx="3"
                                fill="#1E4E79"
                                fillOpacity="0.12"
                                stroke="#1E4E79"
                                strokeWidth="1"
                              />
                            )}

                            {/* Chord Symbol Text (e.g. C, G7, Am, C/E) */}
                            <text
                              x={chordX}
                              y={chordY}
                              textAnchor="middle"
                              style={{
                                fontFamily: fontConfig.chordFont,
                                fontWeight: 700,
                                fill: isSelected ? '#1E4E79' : '#18181B',
                              }}
                              fontSize="14"
                              className="font-bold hover:fill-[#1E4E79] transition-colors"
                            >
                              {chord.symbol}
                            </text>
                          </g>
                        );
                      })}
                    </g>
                  );
                })}
              </g>

              {/* ================= VOICE TRACKS & NOTATION ================= */}
              {tracks.map((track, tIdx) => {
                const trackY = systemStartY + chordLaneHeight + (tIdx * trackHeight);
                const lyricDecorations = computeTrackSystemLyricDecorations({
                  track,
                  startMeasureIdx,
                  endMeasureIdx,
                  noteCoordMap,
                  slurTies,
                  systemRightX,
                  lyricFont: aesthetics.fonts.lyricFont,
                  lyricOffsetY: aesthetics.metrics.lyricOffsetY,
                });

                return (
                  <g key={`track_${track.id}_sys_${sysIdx}`}>
                    {/* Track Part Label (S, A, T, B) */}
                    <text
                      x={pageMarginX + 18}
                      y={trackY + 16}
                      textAnchor="middle"
                      style={{
                        fontFamily: fontConfig.titleFont,
                        fontWeight: 700,
                        fill: track.color,
                      }}
                      fontSize="14"
                    >
                      {track.shortName}
                    </text>

                    {/* Measures in this track row */}
                    {Array.from({ length: measuresInThisSystem }).map((_, mRelIdx) => {
                      const mIdx = startMeasureIdx + mRelIdx;
                      const measure = track.measures[mIdx];
                      if (!measure) return null;

                      const measureLayout = smartLayout.measureMap.get(mIdx);
                      const measureX = measureLayout ? measureLayout.x : systemStartX + (mRelIdx * fallbackMeasureWidth);
                      const measureWidth = measureLayout ? measureLayout.width : fallbackMeasureWidth;
                      const isPlaybackActiveMeasure = activeMeasureIndex === mIdx;
                      const measureTs = getEffectiveMeasureTimeSignature(tracks, mIdx, metadata);
                      const midTimeSigChange = getMidScoreTimeSignatureChange(tracks, mIdx, metadata);
                      const hasRepeatLeft = tracks.some((t) => t.measures[mIdx]?.barlineType === 'repeat-left');

                      // Calculate PML multi-level beam groups (single 1/8, partial 1/16, dotted-in-beam)
                      const beamGroups = computePmlBeamGroups(measure.notes);
                      const noteBeamInfoMap = new Map<string, { maxLevel: number; maxUpperOctave: number }>();
                      beamGroups.forEach((grp) => {
                        grp.notes.forEach((bn) => {
                          noteBeamInfoMap.set(bn.id, {
                            maxLevel: grp.maxBeamLevel,
                            maxUpperOctave: grp.maxUpperOctave,
                          });
                        });
                      });

                      return (
                        <g key={`m_${mIdx}_t_${track.id}`}>
                          {/* Playback Measure Highlight */}
                          {isPlaybackActiveMeasure && (
                            <rect
                              x={measureX + 2}
                              y={trackY - 16}
                              width={measureWidth - 4}
                              height={trackHeight - 6}
                              fill={track.color}
                              fillOpacity="0.12"
                              rx="3"
                            />
                          )}

                          {/* Selected Measure Highlight */}
                          {selectedMeasureIndex === mIdx && (
                            <rect
                              x={measureX + 2}
                              y={trackY - 16}
                              width={measureWidth - 4}
                              height={trackHeight - 6}
                              fill="#1E4E79"
                              fillOpacity="0.06"
                              stroke="#1E4E79"
                              strokeWidth="1.2"
                              strokeDasharray="4 2"
                              rx="2"
                            />
                          )}

                          {/* Measure Number & Rehearsal Mark at top of system */}
                          {tIdx === 0 && (
                            <g>
                              <g
                                className="cursor-pointer group/meas-hdr"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onSelectMeasure?.(mIdx);
                                }}
                              >
                                <rect
                                  x={measureX + 4}
                                  y={systemStartY + chordLaneHeight - 16}
                                  width={measure.isPickup || measure.measureNumber === 0 ? 24 : measure.measureNumber > 9 ? 28 : 22}
                                  height={15}
                                  rx="2"
                                  fill={selectedMeasureIndex === mIdx ? '#1E4E79' : 'transparent'}
                                  className="group-hover/meas-hdr:fill-[#1E4E79]/15 transition-colors"
                                />
                                <text
                                  x={measureX + 8}
                                  y={systemStartY + chordLaneHeight - 5}
                                  textAnchor="start"
                                  data-pickup-measure={measure.isPickup || measure.measureNumber === 0 ? 'true' : undefined}
                                  style={{
                                    fontFamily: fontConfig.numeralFont,
                                    fontVariantNumeric: 'tabular-nums',
                                    fontStyle: measure.isPickup || measure.measureNumber === 0 ? 'italic' : 'normal',
                                  }}
                                  fill={selectedMeasureIndex === mIdx ? '#FFFFFF' : '#78716C'}
                                  className="font-bold text-[11px] group-hover/meas-hdr:fill-[#1E4E79] transition-colors"
                                  fontSize="11"
                                >
                                  {measure.isPickup || measure.measureNumber === 0 ? 'An.' : measure.measureNumber}
                                </text>
                              </g>

                              {/* Framed Editorial Rehearsal Mark (e.g. [A], [Reff]) */}
                              {measure.rehearsalMark && (() => {
                                const markText = measure.rehearsalMark;
                                const boxWidth = Math.max(20, markText.length * 7.5 + 12);
                                const boxX = measureX + (measure.measureNumber > 9 ? 34 : 28);
                                const boxY = systemStartY - 1;
                                return (
                                  <g data-rehearsal-mark={markText}>
                                    <rect
                                      x={boxX}
                                      y={boxY}
                                      width={boxWidth}
                                      height={17}
                                      rx="2"
                                      fill={fontConfig.bgColor}
                                      stroke={fontConfig.textColor}
                                      strokeWidth="1.2"
                                    />
                                    <text
                                      x={boxX + boxWidth / 2}
                                      y={boxY + 12.5}
                                      textAnchor="middle"
                                      style={{ fontFamily: fontConfig.titleFont, fontWeight: 700 }}
                                      fill={fontConfig.textColor}
                                      fontSize="11"
                                    >
                                      {markText}
                                    </text>
                                  </g>
                                );
                              })()}
                            </g>
                          )}

                          {/* Mid-Score Time Signature Change (e.g. 3/4, 6/8) */}
                          {midTimeSigChange && (
                            <g data-mid-timesig={`${midTimeSigChange.beats}/${midTimeSigChange.beatType}`}>
                              {(() => {
                                const tsX = measureX + (hasRepeatLeft ? 20 : 10);
                                const tsCenterY = trackY + 9;
                                return (
                                  <>
                                    <text
                                      x={tsX}
                                      y={tsCenterY - 2}
                                      textAnchor="middle"
                                      style={{ fontFamily: fontConfig.numeralFont, fontVariantNumeric: 'tabular-nums', fontWeight: 700 }}
                                      fill={fontConfig.textColor}
                                      fontSize="11"
                                    >
                                      {midTimeSigChange.beats}
                                    </text>
                                    <line
                                      x1={tsX - 5}
                                      y1={tsCenterY + 0.5}
                                      x2={tsX + 5}
                                      y2={tsCenterY + 0.5}
                                      stroke={fontConfig.textColor}
                                      strokeWidth="1"
                                    />
                                    <text
                                      x={tsX}
                                      y={tsCenterY + 10.5}
                                      textAnchor="middle"
                                      style={{ fontFamily: fontConfig.numeralFont, fontVariantNumeric: 'tabular-nums', fontWeight: 700 }}
                                      fill={fontConfig.textColor}
                                      fontSize="11"
                                    >
                                      {midTimeSigChange.beatType}
                                    </text>
                                  </>
                                );
                              })()}
                            </g>
                          )}

                          {/* Render Notes in this measure */}
                          {measure.notes.map((note, nIdx) => {
                            const noteCoord = noteCoordMap.get(`${track.id}_${mIdx}_${note.id}`);
                            const noteX = noteCoord ? noteCoord.x : measureX + 20 + ((note.offset / measureTs.beats) * (measureWidth - 36));
                            const noteY = noteCoord ? noteCoord.y : trackY + 14; // baseline for numeral
                            const isSelected = (selectedNoteIds && selectedNoteIds.includes(note.id)) || note.id === selectedNoteId;

                            const hasUpperDot = note.octave > 0;
                            const hasLowerDot = note.octave < 0;
                            const beamInfo = noteBeamInfoMap.get(note.id);
                            const formattedSyllable = formatDisplaySyllable(note.syllable);

                            return (
                              <g
                                key={note.id}
                                data-note-id={note.id}
                                className="cursor-pointer group"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onSelectNote(track.id, mIdx, nIdx, note, e.shiftKey);
                                }}
                                onDoubleClick={(e) => {
                                  e.stopPropagation();
                                  startInlineLyricEdit(track.id, mIdx, nIdx, note);
                                }}
                              >
                                {/* Note selection highlight */}
                                {isSelected && (
                                  <circle
                                    cx={noteX}
                                    cy={noteY - 4}
                                    r="15"
                                    fill="#1E4E79"
                                    fillOpacity="0.14"
                                    stroke="#1E4E79"
                                    strokeWidth="1.2"
                                  />
                                )}

                                {/* Hover indicator */}
                                <circle
                                  cx={noteX}
                                  cy={noteY - 4}
                                  r="13"
                                  fill="transparent"
                                  className="group-hover:fill-[#1E4E79]/10"
                                />

                                {/* EXTENSION DOT '.' */}
                                {note.isExtensionDot ? (
                                  <circle
                                    cx={noteX}
                                    cy={noteY - 4}
                                    r="3"
                                    fill={fontConfig.textColor}
                                  />
                                ) : (
                                  <>
                                    {/* NUMERAL GLYPH (1 to 7 or 0) */}
                                    <text
                                      x={noteX}
                                      y={noteY + aesthetics.metrics.numeralBaselineOffset}
                                      textAnchor="middle"
                                      style={{
                                        fontFamily: aesthetics.fonts.numeralFont,
                                        fontWeight: aesthetics.metrics.numeralFontWeight,
                                        fontVariantNumeric: 'tabular-nums',
                                        fill: isSelected ? '#1E4E79' : fontConfig.textColor,
                                      }}
                                      fontSize={aesthetics.metrics.numeralFontSize}
                                    >
                                      {note.numeral}
                                    </text>

                                    {/* CHROMATIC STROKE (1̸, 2̸, 4̸, 5̸, 6̸) */}
                                    {note.accidental === 'sharp' && note.numeral !== 0 && (
                                      <line
                                        x1={noteX + aesthetics.metrics.slashStartXOffset}
                                        y1={noteY + aesthetics.metrics.slashStartYOffset}
                                        x2={noteX + aesthetics.metrics.slashEndXOffset}
                                        y2={noteY + aesthetics.metrics.slashEndYOffset}
                                        stroke={isSelected ? '#1E4E79' : fontConfig.textColor}
                                        strokeWidth={aesthetics.metrics.slashStrokeWidth}
                                        strokeLinecap="round"
                                      />
                                    )}

                                    {/* FLAT STROKE (sa 7\, ma 3\) */}
                                    {note.accidental === 'flat' && note.numeral !== 0 && (
                                      <line
                                        x1={noteX - aesthetics.metrics.slashStartXOffset}
                                        y1={noteY + aesthetics.metrics.slashStartYOffset}
                                        x2={noteX - aesthetics.metrics.slashEndXOffset}
                                        y2={noteY + aesthetics.metrics.slashEndYOffset}
                                        stroke={isSelected ? '#1E4E79' : fontConfig.textColor}
                                        strokeWidth={aesthetics.metrics.slashStrokeWidth}
                                        strokeLinecap="round"
                                      />
                                    )}

                                    {/* UPPER OCTAVE DOTS */}
                                    {hasUpperDot && (
                                      <>
                                        <circle
                                          cx={noteX}
                                          cy={noteY - aesthetics.metrics.upperDotOffsetY}
                                          r={aesthetics.metrics.dotRadius}
                                          fill={fontConfig.textColor}
                                        />
                                        {note.octave >= 2 && (
                                          <circle
                                            cx={noteX}
                                            cy={noteY - aesthetics.metrics.upperDot2ndOffsetY}
                                            r={aesthetics.metrics.dotRadius}
                                            fill={fontConfig.textColor}
                                          />
                                        )}
                                      </>
                                    )}

                                    {/* LOWER OCTAVE DOTS */}
                                    {hasLowerDot && (
                                      <>
                                        <circle
                                          cx={noteX}
                                          cy={noteY + aesthetics.metrics.lowerDotOffsetY}
                                          r={aesthetics.metrics.dotRadius}
                                          fill={fontConfig.textColor}
                                        />
                                        {note.octave <= -2 && (
                                          <circle
                                            cx={noteX}
                                            cy={noteY + aesthetics.metrics.lowerDot2ndOffsetY}
                                            r={aesthetics.metrics.dotRadius}
                                            fill={fontConfig.textColor}
                                          />
                                        )}
                                      </>
                                    )}
                                  </>
                                )}

                                {/* CHORAL DYNAMIC MARKING (pp, p, mp, mf, f, ff, sfz) */}
                                {note.dynamic && (
                                  <text
                                    data-dynamic-marking={note.dynamic}
                                    x={noteX}
                                    y={computeDynamicY(
                                      noteY,
                                      Math.max(hasUpperDot ? note.octave : 0, beamInfo?.maxUpperOctave || 0),
                                      beamInfo?.maxLevel || 0,
                                      aesthetics.metrics
                                    )}
                                    textAnchor="middle"
                                    style={{
                                      fontFamily: aesthetics.fonts.titleFont,
                                      fontStyle: 'italic',
                                      fontWeight: 700,
                                      fill: isSelected ? '#1E4E79' : fontConfig.textColor,
                                    }}
                                    fontSize="12"
                                  >
                                    {note.dynamic}
                                  </text>
                                )}

                                {/* CHORAL BREATH MARK (Koma Napas "'") */}
                                {note.breathMark && (
                                  <path
                                    data-breath-mark="true"
                                    d={`M ${noteX + 9.5} ${noteY - 14.5} C ${noteX + 11.4} ${noteY - 14.5}, ${noteX + 11.2} ${noteY - 10.6}, ${noteX + 8.6} ${noteY - 8.8}`}
                                    fill="none"
                                    stroke={isSelected ? '#1E4E79' : fontConfig.textColor}
                                    strokeWidth="1.5"
                                    strokeLinecap="round"
                                  />
                                )}

                                {/* LYRIC SYLLABLE OR INLINE LYRIC EDITOR */}
                                {editingLyric?.noteId === note.id ? (
                                  <foreignObject
                                    x={noteX - 38}
                                    y={noteY + aesthetics.metrics.lyricOffsetY - 14}
                                    width={76}
                                    height={24}
                                    onClick={(e) => e.stopPropagation()}
                                    onDoubleClick={(e) => e.stopPropagation()}
                                  >
                                    <input
                                      type="text"
                                      aria-label={`Sunting lirik ${track.name}`}
                                      value={editingLyric.value}
                                      autoFocus
                                      maxLength={24}
                                      placeholder="lirik..."
                                      onChange={(e) =>
                                        setEditingLyric((prev) =>
                                          prev ? { ...prev, value: e.target.value } : null
                                        )
                                      }
                                      onBlur={() => {
                                        if (skipLyricBlurRef.current) {
                                          skipLyricBlurRef.current = false;
                                          return;
                                        }
                                        commitInlineLyric();
                                      }}
                                      onKeyDown={(e) => {
                                        e.stopPropagation();
                                        if (e.key === 'Enter') {
                                          e.preventDefault();
                                          skipLyricBlurRef.current = true;
                                          commitInlineLyric();
                                        } else if (e.key === 'Escape') {
                                          e.preventDefault();
                                          skipLyricBlurRef.current = true;
                                          setEditingLyric(null);
                                        } else if (e.key === 'Tab' || e.key === ' ') {
                                          e.preventDefault();
                                          skipLyricBlurRef.current = true;
                                          commitInlineLyric(e.shiftKey ? -1 : 1);
                                        }
                                      }}
                                      className="w-full h-5 px-1 text-center text-[12px] font-medium rounded border border-[#1E4E79] bg-white text-[#18181B] shadow-sm focus:outline-none"
                                      style={{ fontFamily: aesthetics.fonts.lyricFont }}
                                    />
                                  </foreignObject>
                                ) : (
                                  formattedSyllable.displayText && (
                                    <text
                                      x={noteX}
                                      y={noteY + aesthetics.metrics.lyricOffsetY}
                                      textAnchor="middle"
                                      style={{
                                        fontFamily: aesthetics.fonts.lyricFont,
                                        fontWeight: 500,
                                        fill: fontConfig.textColor,
                                      }}
                                      fontSize="13"
                                      className="select-text"
                                    >
                                      {formattedSyllable.displayText}
                                    </text>
                                  )
                                )}
                              </g>
                            );
                          })}

                          {/* PML MULTI-LEVEL RHYTHM BEAMS (SINGLE 1/8, PARTIAL 1/16, STUBS, 2-OCTAVE CLEARANCE) */}
                          {beamGroups.map((group, bgIdx) => {
                            const primaryBeamY = computeBeamPrimaryY(
                              trackY + 14,
                              group.maxUpperOctave,
                              aesthetics.metrics
                            );

                            return (
                              <g key={`beam_${bgIdx}_m_${mIdx}`}>
                                {group.segments.map((seg, segIdx) => {
                                  const startCoord = noteCoordMap.get(`${track.id}_${mIdx}_${seg.startNoteId}`);
                                  const endCoord = noteCoordMap.get(`${track.id}_${mIdx}_${seg.endNoteId}`);
                                  const startNoteObj = measure.notes[seg.startIndex];
                                  const endNoteObj = measure.notes[seg.endIndex];

                                  const startX = startCoord
                                    ? startCoord.x
                                    : measureX + 20 + (((startNoteObj?.offset ?? 0) / measureTs.beats) * (measureWidth - 36));
                                  const endX = endCoord
                                    ? endCoord.x
                                    : measureX + 20 + (((endNoteObj?.offset ?? 0) / measureTs.beats) * (measureWidth - 36));

                                  let x1 = startX - 5.5;
                                  let x2 = endX + 5.5;
                                  if (seg.stub === 'single') {
                                    x1 = startX - 6;
                                    x2 = startX + 6;
                                  } else if (seg.stub === 'right') {
                                    x1 = startX - 5;
                                    x2 = startX + 7;
                                  } else if (seg.stub === 'left') {
                                    x1 = startX - 7;
                                    x2 = startX + 5;
                                  }

                                  const segY = primaryBeamY - (seg.level - 1) * 4;
                                  const strokeWidth =
                                    seg.level === 1
                                      ? aesthetics.metrics.beamStrokeWidth
                                      : Math.max(1.25, aesthetics.metrics.beamStrokeWidth - 0.25);

                                  return (
                                    <line
                                      key={`bseg_${bgIdx}_${segIdx}`}
                                      data-beam-level={seg.level}
                                      data-beam-stub={seg.stub || 'span'}
                                      x1={x1}
                                      y1={segY}
                                      x2={x2}
                                      y2={segY}
                                      stroke={fontConfig.textColor}
                                      strokeWidth={strokeWidth}
                                      strokeLinecap="square"
                                    />
                                  );
                                })}
                              </g>
                            );
                          })}
                        </g>
                      );
                    })}

                    {/* CENTERED INTER-SYLLABLE LYRIC HYPHENS ('-') */}
                    {lyricDecorations.hyphens.map((hy) => (
                      <text
                        key={hy.id}
                        data-lyric-hyphen="true"
                        x={hy.x}
                        y={hy.y}
                        textAnchor="middle"
                        style={{
                          fontFamily: aesthetics.fonts.lyricFont,
                          fontWeight: 500,
                          fill: fontConfig.textColor,
                        }}
                        fontSize="13"
                      >
                        -
                      </text>
                    ))}

                    {/* MELISMA EXTENDER LINES ('___') */}
                    {lyricDecorations.melismas.map((mel) => (
                      <line
                        key={mel.id}
                        data-lyric-melisma="true"
                        x1={mel.x1}
                        y1={mel.y}
                        x2={mel.x2}
                        y2={mel.y}
                        stroke={fontConfig.textColor}
                        strokeWidth="1"
                        opacity="0.85"
                      />
                    ))}
                  </g>
                );
              })}

              {/* ================= CONNECTED SATB SYSTEM BARLINES & REPEAT SIGNS ================= */}
              <g id={`barlines_sys_${sysIdx}`}>
                {Array.from({ length: measuresInThisSystem }).map((_, mRelIdx) => {
                  const mIdx = startMeasureIdx + mRelIdx;
                  const measureLayout = smartLayout.measureMap.get(mIdx);
                  const measureX = measureLayout ? measureLayout.x : systemStartX + (mRelIdx * fallbackMeasureWidth);
                  const measureWidth = measureLayout ? measureLayout.width : fallbackMeasureWidth;
                  const rightX = measureX + measureWidth;

                  const currentBarline = tracks[0]?.measures[mIdx]?.barlineType || 'single';
                  const nextInSysHasRepeatLeft =
                    mRelIdx + 1 < measuresInThisSystem &&
                    tracks[0]?.measures[mIdx + 1]?.barlineType === 'repeat-left';

                  return (
                    <g key={`sys_bar_${mIdx}`}>
                      {/* Opening Repeat Sign (||:) at left edge of measure */}
                      {currentBarline === 'repeat-left' && (
                        <g data-barline-type="repeat-left">
                          <line
                            x1={measureX + 1.5}
                            y1={systemBarTopY}
                            x2={measureX + 1.5}
                            y2={systemBarBottomY}
                            stroke={fontConfig.textColor}
                            strokeWidth="3.2"
                          />
                          <line
                            x1={measureX + 6}
                            y1={systemBarTopY}
                            x2={measureX + 6}
                            y2={systemBarBottomY}
                            stroke={fontConfig.textColor}
                            strokeWidth="1.2"
                          />
                          {tracks.map((tr, trIdx) => {
                            const trY = systemStartY + chordLaneHeight + trIdx * trackHeight;
                            return (
                              <g key={`repl_dots_${mIdx}_${tr.id}`}>
                                <circle cx={measureX + 10.5} cy={trY + 4} r="1.9" fill={fontConfig.textColor} />
                                <circle cx={measureX + 10.5} cy={trY + 12} r="1.9" fill={fontConfig.textColor} />
                              </g>
                            );
                          })}
                        </g>
                      )}

                      {/* Right edge barline of measure */}
                      {currentBarline === 'repeat-right' ? (
                        <g data-barline-type="repeat-right">
                          {tracks.map((tr, trIdx) => {
                            const trY = systemStartY + chordLaneHeight + trIdx * trackHeight;
                            return (
                              <g key={`repr_dots_${mIdx}_${tr.id}`}>
                                <circle cx={rightX - 10.5} cy={trY + 4} r="1.9" fill={fontConfig.textColor} />
                                <circle cx={rightX - 10.5} cy={trY + 12} r="1.9" fill={fontConfig.textColor} />
                              </g>
                            );
                          })}
                          <line
                            x1={rightX - 6}
                            y1={systemBarTopY}
                            x2={rightX - 6}
                            y2={systemBarBottomY}
                            stroke={fontConfig.textColor}
                            strokeWidth="1.2"
                          />
                          <line
                            x1={rightX - 1.5}
                            y1={systemBarTopY}
                            x2={rightX - 1.5}
                            y2={systemBarBottomY}
                            stroke={fontConfig.textColor}
                            strokeWidth="3.2"
                          />
                        </g>
                      ) : currentBarline === 'final' ? (
                        <g data-barline-type="final">
                          <line
                            x1={rightX - 5.5}
                            y1={systemBarTopY}
                            x2={rightX - 5.5}
                            y2={systemBarBottomY}
                            stroke={fontConfig.textColor}
                            strokeWidth="1.2"
                          />
                          <line
                            x1={rightX - 1.5}
                            y1={systemBarTopY}
                            x2={rightX - 1.5}
                            y2={systemBarBottomY}
                            stroke={fontConfig.textColor}
                            strokeWidth="3.4"
                          />
                        </g>
                      ) : currentBarline === 'double' ? (
                        <g data-barline-type="double">
                          <line
                            x1={rightX - 4}
                            y1={systemBarTopY}
                            x2={rightX - 4}
                            y2={systemBarBottomY}
                            stroke={fontConfig.textColor}
                            strokeWidth="1.2"
                          />
                          <line
                            x1={rightX}
                            y1={systemBarTopY}
                            x2={rightX}
                            y2={systemBarBottomY}
                            stroke={fontConfig.textColor}
                            strokeWidth="1.2"
                          />
                        </g>
                      ) : !nextInSysHasRepeatLeft ? (
                        <line
                          data-barline-type="single"
                          x1={rightX}
                          y1={systemBarTopY}
                          x2={rightX}
                          y2={systemBarBottomY}
                          stroke={fontConfig.textColor}
                          strokeWidth="1.2"
                        />
                      ) : null}
                    </g>
                  );
                })}
              </g>

              {/* ================= ADVANCED SLURS & TIES LAYER (WITH CROSS-SYSTEM SPLITTING) ================= */}
              <g id={`slurs_sys_${sysIdx}`}>
                {slurTies.map((slur) => {
                  const trackIdxForSlur = tracks.findIndex((t) => t.id === slur.trackId);
                  const trackBaselineY =
                    trackIdxForSlur >= 0
                      ? systemStartY + chordLaneHeight + trackIdxForSlur * trackHeight + 14
                      : null;

                  const segment = computeSlurSegmentForSystem({
                    slur,
                    startMeasureIdx,
                    endMeasureIdx,
                    noteCoordMap,
                    trackBaselineY,
                    systemStartX,
                    systemRightX,
                  });
                  if (!segment) return null;

                  const isSelected = slur.id === selectedSlurTieId;
                  const { pathD, xStart, yStart, midX, midY, xEnd, yEnd, showHandles, kind } = segment;

                  return (
                    <g
                      key={`slur_${slur.id}_${sysIdx}`}
                      data-slur-segment={kind}
                      className="cursor-pointer group/slur"
                      onClick={(e) => {
                        e.stopPropagation();
                        if (onSelectSlurTie) onSelectSlurTie(slur);
                      }}
                    >
                      {/* Selection Halo Indicator */}
                      {isSelected && (
                        <path
                          d={pathD}
                          fill="none"
                          stroke="#1E4E79"
                          strokeWidth={(slur.thickness || 1.8) + 6}
                          strokeOpacity="0.22"
                          strokeLinecap="round"
                        />
                      )}

                      {/* Main Quadratic Bezier Arc */}
                      <path
                        d={pathD}
                        fill="none"
                        stroke={isSelected ? '#1E4E79' : fontConfig.textColor}
                        strokeWidth={slur.thickness || 1.8}
                        strokeLinecap="round"
                        className="hover:stroke-[#1E4E79] transition-colors"
                      />

                      {/* Interactive Visual Handles when selected on same-system slurs */}
                      {isSelected && showHandles && (
                        <g id={`handles_${slur.id}`}>
                          {/* Start Handle */}
                          <circle
                            cx={xStart}
                            cy={yStart}
                            r="4.5"
                            fill="#FFFFFF"
                            stroke="#1E4E79"
                            strokeWidth="2"
                            className="cursor-move"
                          />

                          {/* Apex / Peak Control Handle with Drag listener */}
                          <circle
                            cx={midX}
                            cy={midY}
                            r="6"
                            fill="#1E4E79"
                            stroke="#FFFFFF"
                            strokeWidth="2"
                            className="cursor-ns-resize"
                            onMouseDown={(e) => {
                              e.stopPropagation();
                              setDragHandle({
                                slurId: slur.id,
                                handleType: 'apex',
                                initialY: e.clientY,
                                initialCurvature: slur.curvature,
                                initialOffset: slur.controlPointOffset,
                                initialStartX: slur.startXOffset,
                                initialEndX: slur.endXOffset,
                              });
                            }}
                          />

                          {/* End Handle */}
                          <circle
                            cx={xEnd}
                            cy={yEnd}
                            r="4.5"
                            fill="#FFFFFF"
                            stroke="#1E4E79"
                            strokeWidth="2"
                            className="cursor-move"
                          />
                        </g>
                      )}
                    </g>
                  );
                })}
              </g>
            </g>
          );
        })}
      </svg>
    </div>
  );
};
