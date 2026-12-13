import React, { useEffect, useMemo, useRef } from 'react';
import { ScoreData } from '../types/music';
import {
  computeStaffPlayheadPosition,
  getMeasureBeatSpan,
} from '../utils/staffNotationUtils';

interface StaffNotationProps {
  score: ScoreData;
  activeTrackId: string;
  currentPlaybackBeat?: number;
  isPlaying?: boolean;
}

export const StaffNotation: React.FC<StaffNotationProps> = ({
  score,
  activeTrackId,
  currentPlaybackBeat = 0,
  isPlaying = false,
}) => {
  const { metadata, tracks } = score;
  const activeTrack = tracks.find(t => t.id === activeTrackId) || tracks[0];
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);

  const beatsPerMeasure = metadata.timeSignature.beats || 4;
  const totalMeasures = activeTrack?.measures.length || 0;
  const measureWidth = 180;
  const startX = 110;
  const staffWidth = Math.max(800, totalMeasures * measureWidth + 100);
  const staffHeight = 160;

  // Treble clef line positions (E4=line1, G4=line2, B4=line3, D5=line4, F5=line5)
  // Staff lines Y: 50, 60, 70, 80, 90
  const staffLines = [50, 60, 70, 80, 90];

  const playhead = useMemo(
    () =>
      computeStaffPlayheadPosition(
        activeTrack?.measures || [],
        beatsPerMeasure,
        currentPlaybackBeat,
        measureWidth,
        startX
      ),
    [activeTrack?.measures, beatsPerMeasure, currentPlaybackBeat]
  );

  const showPlayhead = Boolean(playhead && (isPlaying || currentPlaybackBeat > 0));

  // Keep synchronized playhead comfortably visible when playing across wide scores
  useEffect(() => {
    if (!isPlaying || !playhead || !scrollContainerRef.current) return;
    const container = scrollContainerRef.current;
    const viewLeft = container.scrollLeft;
    const viewRight = viewLeft + container.clientWidth;
    if (playhead.x < viewLeft + 40 || playhead.x > viewRight - 80) {
      container.scrollLeft = Math.max(0, playhead.x - container.clientWidth * 0.35);
    }
  }, [isPlaying, playhead]);

  const getNoteY = (midi: number, isBassClef = false): number => {
    if (midi <= 0) return 70; // Rest center
    const diatonicMap: Record<number, number> = {
      0: 0, 1: 0, 2: 1, 3: 1, 4: 2, 5: 3, 6: 3, 7: 4, 8: 4, 9: 5, 10: 5, 11: 6,
    };
    const octave = Math.floor(midi / 12) - 1;
    const pitchClass = midi % 12;
    if (!isBassClef) {
      const diatonicStep = (octave - 4) * 7 + diatonicMap[pitchClass];
      return 100 - (diatonicStep * 5);
    }
    const diatonicStep = (octave - 3) * 7 + diatonicMap[pitchClass];
    return 75 - (diatonicStep * 5);
  };

  const isBass = activeTrack.clef === 'bass';
  const playheadColor = '#1E4E79';

  return (
    <div className="bg-white dark:bg-[#1A1A1E] border border-[#DCD9D0] dark:border-[#2C2C32] rounded-md p-4 overflow-x-auto select-none transition-colors">
      <div className="flex items-center justify-between pb-2.5 border-b border-[#E7E4DC] dark:border-[#2C2C32] text-xs mb-3">
        <div className="flex items-center gap-2.5">
          <span className="font-semibold text-[#18181B] dark:text-[#F4F4F5]">
            Partitur Not Balok (Western Staff Notation)
          </span>
          <span className="h-3.5 w-px bg-[#D6D3C9] dark:bg-[#2C2C32]" />
          <span className="text-[#57534E] dark:text-[#A1A1AA]">
            Jalur: <strong style={{ color: activeTrack.color }}>{activeTrack.name}</strong> ({isBass ? 'Kunci F (Bas)' : 'Kunci G (Treble)'})
          </span>
        </div>
        <span className="text-[#57534E] dark:text-[#A1A1AA] font-mono tabular-nums text-[11px]">
          1 = {metadata.keyRoot} · {metadata.timeSignature.beats}/{metadata.timeSignature.beatType}
        </span>
      </div>

      {/* Preserve light print-accurate paper for staff notation readability */}
      <div
        ref={scrollContainerRef}
        className="bg-[#FAF9F6] border border-[#E7E4DC] dark:border-[#2C2C32] rounded p-3 overflow-x-auto min-w-full paper-sheet-shadow"
      >
        <svg viewBox={`0 0 ${staffWidth} ${staffHeight}`} style={{ width: `${staffWidth}px`, height: `${staffHeight}px` }}>
          {/* 5 Staff Lines */}
          {staffLines.map((y) => (
            <line
              key={`staff_${y}`}
              x1="30"
              y1={y}
              x2={staffWidth - 20}
              y2={y}
              stroke="#27272A"
              strokeWidth="1.1"
            />
          ))}

          {/* Start Barline */}
          <line x1="30" y1="50" x2="30" y2="90" stroke="#18181B" strokeWidth="2" />

          {/* Clef symbol representation */}
          {!isBass ? (
            <g transform="translate(38, 42)">
              <text x="0" y="44" fontSize="48" fontFamily="serif" fill="#18181B">
                𝄞
              </text>
            </g>
          ) : (
            <g transform="translate(38, 44)">
              <text x="0" y="38" fontSize="42" fontFamily="serif" fill="#18181B">
                𝄢
              </text>
            </g>
          )}

          {/* Time Signature */}
          <g transform="translate(80, 50)">
            <text x="0" y="18" fontSize="20" fontWeight="bold" fontFamily="serif" textAnchor="middle" fill="#18181B">
              {metadata.timeSignature.beats}
            </text>
            <text x="0" y="38" fontSize="20" fontWeight="bold" fontFamily="serif" textAnchor="middle" fill="#18181B">
              {metadata.timeSignature.beatType}
            </text>
          </g>

          {/* Measures */}
          {activeTrack.measures.map((measure, mIdx) => {
            const mStartX = startX + (mIdx * measureWidth);
            const mEndX = mStartX + measureWidth;
            const measureSpan = getMeasureBeatSpan(measure, beatsPerMeasure);
            const isActiveMeasure = showPlayhead && playhead?.measureIndex === mIdx;

            return (
              <g key={`staff_m_${mIdx}`}>
                {/* Active playback measure subtle tint */}
                {isActiveMeasure && (
                  <rect
                    data-testid="staff-active-measure"
                    x={mStartX + 1}
                    y="30"
                    width={measureWidth - 2}
                    height="92"
                    rx="3"
                    fill={activeTrack.color}
                    fillOpacity="0.08"
                  />
                )}

                {/* Measure Number (An. for pickup measure) */}
                <text
                  x={mStartX + 4}
                  y="40"
                  fontSize="11"
                  fontFamily="sans-serif"
                  fontStyle={measure.isPickup || measure.measureNumber === 0 ? 'italic' : 'normal'}
                  fill={isActiveMeasure ? playheadColor : '#78716C'}
                  fontWeight="600"
                >
                  {measure.isPickup || measure.measureNumber === 0 ? 'An.' : measure.measureNumber}
                </text>

                {/* Notes in measure */}
                {measure.notes.map((note) => {
                  if (note.isExtensionDot) return null;

                  const noteX = mStartX + 20 + ((note.offset / measureSpan) * (measureWidth - 30));
                  const isRest = note.numeral === 0 || note.midiPitch <= 0;
                  const noteY = getNoteY(note.midiPitch, isBass);
                  const isActiveNote = showPlayhead && playhead?.activeNoteId === note.id;
                  const noteFill = isActiveNote ? playheadColor : '#18181B';

                  if (isRest) {
                    return (
                      <g key={`staff_n_${note.id}`} transform={`translate(${noteX}, 70)`}>
                        <text x="0" y="5" fontSize="18" textAnchor="middle" fill={noteFill}>
                          𝄽
                        </text>
                      </g>
                    );
                  }

                  const isUpStem = noteY > 70;
                  const stemX = isUpStem ? noteX + 5.5 : noteX - 5.5;
                  const stemY2 = isUpStem ? noteY - 30 : noteY + 30;

                  const hasLowerLedger = noteY >= 100;
                  const hasUpperLedger = noteY <= 40;

                  return (
                    <g
                      key={`staff_n_${note.id}`}
                      data-active-staff-note={isActiveNote ? 'true' : undefined}
                    >
                      {hasLowerLedger && (
                        <line x1={noteX - 8} y1="100" x2={noteX + 8} y2="100" stroke={noteFill} strokeWidth="1.2" />
                      )}
                      {hasUpperLedger && (
                        <line x1={noteX - 8} y1="40" x2={noteX + 8} y2="40" stroke={noteFill} strokeWidth="1.2" />
                      )}

                      {isActiveNote && (
                        <circle
                          cx={noteX}
                          cy={noteY}
                          r="10"
                          fill={playheadColor}
                          fillOpacity="0.16"
                        />
                      )}

                      <ellipse
                        cx={noteX}
                        cy={noteY}
                        rx="6"
                        ry="4.5"
                        transform={`rotate(-20 ${noteX} ${noteY})`}
                        fill={noteFill}
                      />

                      <line
                        x1={stemX}
                        y1={noteY}
                        x2={stemX}
                        y2={stemY2}
                        stroke={noteFill}
                        strokeWidth="1.4"
                      />

                      {/* Not Angka Solfege digit label above note */}
                      <text
                        x={noteX}
                        y={Math.min(noteY - 12, stemY2 - 4)}
                        textAnchor="middle"
                        fontSize="11"
                        fontWeight="bold"
                        fontFamily="serif"
                        fill={isActiveNote ? '#0F766E' : '#1E4E79'}
                      >
                        {note.numeral}
                        {note.octave > 0 ? '̇' : note.octave < 0 ? '̣' : ''}
                      </text>
                    </g>
                  );
                })}

                {/* Measure barline */}
                <line
                  x1={mEndX}
                  y1="50"
                  x2={mEndX}
                  y2="90"
                  stroke="#27272A"
                  strokeWidth="1.2"
                />
              </g>
            );
          })}

          {/* Synchronized Playback Playhead Cursor */}
          {showPlayhead && playhead && (
            <g data-testid="staff-playhead" pointerEvents="none">
              <polygon
                points={`${playhead.x - 4.5},24 ${playhead.x + 4.5},24 ${playhead.x},31`}
                fill={playheadColor}
              />
              <line
                x1={playhead.x}
                y1="28"
                x2={playhead.x}
                y2="124"
                stroke={playheadColor}
                strokeWidth="2"
                strokeLinecap="round"
              />
            </g>
          )}
        </svg>
      </div>
    </div>
  );
};
