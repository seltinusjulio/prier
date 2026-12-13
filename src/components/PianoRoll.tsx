import React, { useState, useRef, useEffect } from 'react';
import { Magnet } from 'lucide-react';
import { ScoreData, NoteItem } from '../types/music';
import { midiToNotAngka, midiToWesternName } from '../utils/musicTheory';
import { audioEngine } from '../utils/audioSynth';
import {
  QUANTIZE_GRID_OPTIONS,
  QuantizeGridStep,
  snapDurationToGrid,
} from '../utils/pianoRollUtils';
import { computePianoRollInitialScrollTop } from '../utils/workspaceLayout';
import { PanelToggleButton } from './PanelToggleButton';

interface PianoRollProps {
  score: ScoreData;
  activeTrackId: string;
  selectedNoteId: string | null;
  onSelectNote: (trackId: string, measureIndex: number, noteIndex: number, note: NoteItem) => void;
  onAddNoteAtMidi: (trackId: string, measureIndex: number, offsetBeat: number, midiPitch: number, duration: number) => void;
  onDeleteNote: (trackId: string, noteId: string) => void;
  onUpdateNoteDuration?: (trackId: string, measureIndex: number, noteId: string, newDuration: number) => void;
  onQuantizeTrack?: (trackId: string, gridStep: QuantizeGridStep) => void;
  currentPlaybackBeat: number;
  onCollapse?: () => void;
}

interface ResizeDragState {
  noteId: string;
  measureIndex: number;
  initialClientX: number;
  initialDuration: number;
  noteOffset: number;
  previewDuration: number;
}

export const PianoRoll: React.FC<PianoRollProps> = ({
  score,
  activeTrackId,
  selectedNoteId,
  onSelectNote,
  onAddNoteAtMidi,
  onDeleteNote,
  onUpdateNoteDuration,
  onQuantizeTrack,
  currentPlaybackBeat,
  onCollapse,
}) => {
  const { metadata, tracks } = score;
  const activeTrack = tracks.find(t => t.id === activeTrackId) || tracks[0];

  // MIDI Pitch Range: C3 (48) to C6 (84) - 37 pitches
  const MIN_MIDI = 48; // C3
  const MAX_MIDI = 84; // C6
  const pitches: number[] = [];
  for (let p = MAX_MIDI; p >= MIN_MIDI; p--) {
    pitches.push(p);
  }

  const [noteDurationToAdd, setNoteDurationToAdd] = useState<number>(1.0);
  const [quantizeGrid, setQuantizeGrid] = useState<QuantizeGridStep>(0.5);
  const [resizeDrag, setResizeDrag] = useState<ResizeDragState | null>(null);

  const beatsPerMeasure = metadata.timeSignature.beats || 4;
  const totalMeasures = activeTrack?.measures.length || 8;
  const totalBeats = totalMeasures * beatsPerMeasure;

  // Grid dimensions
  const keyWidth = 76;
  const rowHeight = 22;
  const beatWidth = 52; // pixels per beat
  const gridWidth = totalBeats * beatWidth;
  const gridHeight = pitches.length * rowHeight;

  const containerRef = useRef<HTMLDivElement>(null);
  const resizeDragRef = useRef<ResizeDragState | null>(null);
  const justResizedRef = useRef<boolean>(false);

  const isActiveResizing = resizeDrag !== null;

  // Auto-scroll vertically to center the active track's median pitch when switching tracks or loading a score
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const viewportHeight = el.clientHeight > 0 ? el.clientHeight : 200;
    const targetScrollTop = computePianoRollInitialScrollTop({
      track: activeTrack,
      minMidi: MIN_MIDI,
      maxMidi: MAX_MIDI,
      rowHeight,
      viewportHeight,
    });
    el.scrollTop = targetScrollTop;
  }, [activeTrack?.id, score.metadata.title]);

  useEffect(() => {
    if (!isActiveResizing) return;

    const handleMouseMove = (ev: MouseEvent) => {
      const current = resizeDragRef.current;
      if (!current) return;

      const deltaBeats = (ev.clientX - current.initialClientX) / beatWidth;
      const maxDuration = Math.max(quantizeGrid, beatsPerMeasure - current.noteOffset);
      const nextDuration = snapDurationToGrid(
        current.initialDuration + deltaBeats,
        quantizeGrid,
        maxDuration
      );

      if (Math.abs(nextDuration - current.previewDuration) > 1e-4) {
        const updated: ResizeDragState = { ...current, previewDuration: nextDuration };
        resizeDragRef.current = updated;
        setResizeDrag(updated);
      }
    };

    const handleMouseUp = () => {
      const current = resizeDragRef.current;
      resizeDragRef.current = null;
      setResizeDrag(null);
      justResizedRef.current = true;
      setTimeout(() => {
        justResizedRef.current = false;
      }, 0);

      if (current && onUpdateNoteDuration && Math.abs(current.previewDuration - current.initialDuration) > 1e-4) {
        onUpdateNoteDuration(
          activeTrack.id,
          current.measureIndex,
          current.noteId,
          current.previewDuration
        );
      }
    };

    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);
    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
    };
  }, [isActiveResizing, activeTrack.id, beatsPerMeasure, beatWidth, onUpdateNoteDuration, quantizeGrid]);

  const isBlackKey = (midi: number) => {
    const pc = midi % 12;
    return [1, 3, 6, 8, 10].includes(pc);
  };

  const handleGridClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (justResizedRef.current) return;

    const rect = e.currentTarget.getBoundingClientRect();
    const clickX = e.clientX - rect.left;
    const clickY = e.clientY - rect.top;

    // Snap click position to current quantize grid
    const beatFloat = clickX / beatWidth;
    const snappedBeat = Math.floor(beatFloat / quantizeGrid) * quantizeGrid;

    const measureIndex = Math.floor(snappedBeat / beatsPerMeasure);
    const offsetInMeasure = Math.round((snappedBeat % beatsPerMeasure) * 1000) / 1000;

    // Calculate pitch from Y
    const pitchIndex = Math.floor(clickY / rowHeight);
    const clickedMidi = pitches[pitchIndex];

    if (clickedMidi !== undefined && measureIndex < totalMeasures) {
      audioEngine.playNotePreview(clickedMidi, 0.35, activeTrack.id as any);
      onAddNoteAtMidi(activeTrack.id, measureIndex, offsetInMeasure, clickedMidi, noteDurationToAdd);
    }
  };

  const startNoteResize = (
    e: React.MouseEvent<HTMLDivElement>,
    measureIndex: number,
    note: NoteItem
  ) => {
    e.stopPropagation();
    e.preventDefault();
    const state: ResizeDragState = {
      noteId: note.id,
      measureIndex,
      initialClientX: e.clientX,
      initialDuration: note.duration,
      noteOffset: note.offset,
      previewDuration: note.duration,
    };
    resizeDragRef.current = state;
    setResizeDrag(state);
  };

  const subDivisionsPerBeat = Math.round(1 / quantizeGrid);

  return (
    <div
      className={`flex flex-col h-full bg-[#FAF9F6] dark:bg-[#16161A] overflow-hidden select-none transition-colors ${
        onCollapse
          ? 'border-0'
          : 'border border-[#DCD9D0] dark:border-[#2C2C32] rounded-md'
      }`}
    >
      {/* Unified Single-Row Piano Roll Header */}
      <div className="h-9 flex items-center justify-between px-2.5 bg-[#F5F3EE] dark:bg-[#1A1A1E] border-b border-[#DCD9D0] dark:border-[#2C2C32] text-xs gap-1.5 flex-nowrap overflow-x-auto shrink-0">
        <div className="flex items-center gap-1.5 shrink-0">
          <span className="font-semibold text-[#18181B] dark:text-[#F4F4F5] whitespace-nowrap">
            Gulungan Piano
            <span className="hidden 2xl:inline font-normal text-[#78716C] dark:text-[#9CA3AF]"> (MIDI Piano Roll)</span>
          </span>
          <span className="h-3.5 w-px bg-[#D6D3C9] dark:bg-[#2C2C32]" aria-hidden="true" />
          <span className="text-[#57534E] dark:text-[#A1A1AA] whitespace-nowrap">
            <span className="hidden 2xl:inline">Jalur: </span>
            <strong style={{ color: activeTrack?.color }}>{activeTrack?.name}</strong>
          </span>
        </div>

        {/* Duration preset + Quantize Grid + Collapse controls */}
        <div className="flex items-center gap-1.5 shrink-0">
          <div className="flex items-center gap-1">
            <span className="hidden 2xl:inline text-[#78716C] dark:text-[#9CA3AF] text-[11px] whitespace-nowrap">
              Nilai Not Baru:
            </span>
            <div className="flex items-center gap-0.5 bg-[#E7E4DC] dark:bg-[#111114] p-0.5 rounded border border-[#DCD9D0] dark:border-[#2C2C32]">
              {[
                { label: '1 Ketuk', title: '1 Ketuk (Not 1/4)', val: 1.0 },
                { label: '1/2 Ketuk', title: '1/2 Ketuk (Not 1/8)', val: 0.5 },
                { label: '2 Ketuk', title: '2 Ketuk (Not 1/2)', val: 2.0 },
                { label: '4 Ketuk', title: '4 Ketuk (Not 1/1)', val: 4.0 },
              ].map((dur) => (
                <button
                  key={dur.val}
                  type="button"
                  title={dur.title}
                  onClick={() => setNoteDurationToAdd(dur.val)}
                  className={`px-1.5 py-0.5 rounded text-[11px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
                    noteDurationToAdd === dur.val
                      ? 'bg-white dark:bg-[#2E2E36] text-[#18181B] dark:text-[#F4F4F5] shadow-xs'
                      : 'text-[#57534E] dark:text-[#A1A1AA] hover:text-[#18181B] dark:hover:text-[#F4F4F5]'
                  }`}
                >
                  {dur.label}
                </button>
              ))}
            </div>
          </div>

          <span className="h-3.5 w-px bg-[#D6D3C9] dark:bg-[#2C2C32]" aria-hidden="true" />

          {/* Quantize Grid & Action */}
          <div className="flex items-center gap-1">
            <span className="hidden 2xl:inline text-[#78716C] dark:text-[#9CA3AF] text-[11px]">Grid:</span>
            <div
              className="flex items-center gap-0.5 bg-[#E7E4DC] dark:bg-[#111114] p-0.5 rounded border border-[#DCD9D0] dark:border-[#2C2C32]"
              role="group"
              aria-label="Pilih Grid Quantize"
            >
              {QUANTIZE_GRID_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setQuantizeGrid(opt.value)}
                  title={`Grid ${opt.label}`}
                  className={`px-1.5 py-0.5 rounded text-[11px] font-mono font-medium transition-colors whitespace-nowrap cursor-pointer ${
                    quantizeGrid === opt.value
                      ? 'bg-white dark:bg-[#2E2E36] text-[#18181B] dark:text-[#F4F4F5] shadow-xs'
                      : 'text-[#57534E] dark:text-[#A1A1AA] hover:text-[#18181B] dark:hover:text-[#F4F4F5]'
                  }`}
                >
                  {opt.shortLabel}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => onQuantizeTrack?.(activeTrack.id, quantizeGrid)}
              title={`Selaraskan posisi awal not pada jalur ${activeTrack?.name} ke grid ${quantizeGrid} ketuk`}
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#1E4E79] hover:bg-[#173D60] dark:bg-[#2563EB] dark:hover:bg-[#1D4ED8] text-white text-[11px] font-semibold transition-colors whitespace-nowrap cursor-pointer"
            >
              <Magnet className="w-3 h-3" />
              <span>Quantize</span>
            </button>
          </div>

          {onCollapse && (
            <>
              <span className="h-3.5 w-px bg-[#D6D3C9] dark:bg-[#2C2C32]" aria-hidden="true" />
              <PanelToggleButton
                direction="bottom"
                mode="collapse"
                onClick={onCollapse}
                label="Sembunyikan"
                ariaLabel="Sembunyikan Piano Roll"
                title="Sembunyikan Piano Roll untuk memperluas lembar not angka"
              />
            </>
          )}
        </div>
      </div>

      {/* Main Grid Viewport */}
      <div ref={containerRef} className="flex-1 overflow-auto flex relative bg-[#FAF9F6] dark:bg-[#16161A]">
        {/* Left Sticky Piano Keys */}
        <div
          className="sticky left-0 z-20 flex-shrink-0 bg-white dark:bg-[#1C1C21] border-r border-[#CBC7BC] dark:border-[#34343C] select-none shadow-[2px_0_6px_rgba(24,24,27,0.06)] dark:shadow-[2px_0_8px_rgba(0,0,0,0.45)]"
          style={{ width: `${keyWidth}px` }}
        >
          {pitches.map((midi) => {
            const black = isBlackKey(midi);
            const wName = midiToWesternName(midi);
            const solfege = midiToNotAngka(midi, metadata.keyRoot);

            return (
              <div
                key={`key_${midi}`}
                onClick={() => audioEngine.playNotePreview(midi, 0.4, activeTrack.id as any)}
                style={{ height: `${rowHeight}px` }}
                className={`flex items-center justify-between px-2 text-[10px] cursor-pointer transition-colors border-b ${
                  black
                    ? 'bg-[#27272A] dark:bg-[#141418] text-[#E4E4E7] border-[#18181B] dark:border-[#09090B] hover:bg-[#3F3F46] dark:hover:bg-[#27272D]'
                    : 'bg-white dark:bg-[#D4D4D8] text-[#18181B] border-[#E4E1D9] dark:border-[#A1A1AA] font-medium hover:bg-[#F5F3EE] dark:hover:bg-[#E4E4E7]'
                }`}
                title={`${wName} (Not Angka: ${solfege.numeral}${solfege.accidental === 'sharp' ? ' di' : ''})`}
              >
                <span className="tabular-nums">{wName}</span>
                {/* Corresponding Not Angka Solfege digit */}
                <span className={`font-mono text-[11px] ${black ? 'text-[#93C5FD]' : 'text-[#1E4E79] font-semibold'}`}>
                  {solfege.numeral}
                  {solfege.octave > 0 ? '̇' : solfege.octave < 0 ? '̣' : ''}
                </span>
              </div>
            );
          })}
        </div>

        {/* Time Grid with Notes */}
        <div
          className={`relative ${isActiveResizing ? 'cursor-ew-resize' : 'cursor-crosshair'}`}
          style={{ width: `${gridWidth}px`, height: `${gridHeight}px` }}
          onClick={handleGridClick}
        >
          {/* Row background stripes */}
          {pitches.map((midi, pIdx) => {
            const black = isBlackKey(midi);
            return (
              <div
                key={`row_${midi}`}
                style={{
                  top: `${pIdx * rowHeight}px`,
                  height: `${rowHeight}px`,
                  width: `${gridWidth}px`,
                }}
                className={`absolute border-b ${
                  black
                    ? 'bg-[#EFECE5]/80 dark:bg-[#141418] border-[#E4E1D9] dark:border-[#222228]'
                    : 'bg-[#FAF9F6] dark:bg-[#1B1B20] border-[#ECEAE3] dark:border-[#26262D]'
                }`}
              />
            );
          })}

          {/* Vertical Bar, Beat, and Sub-Beat Grid Lines */}
          {Array.from({ length: totalBeats + 1 }).map((_, beatIdx) => {
            const isMeasureBoundary = (beatIdx % beatsPerMeasure) === 0;
            return (
              <React.Fragment key={`beat_line_${beatIdx}`}>
                <div
                  style={{
                    left: `${beatIdx * beatWidth}px`,
                    height: `${gridHeight}px`,
                  }}
                  className={`absolute top-0 pointer-events-none ${
                    isMeasureBoundary
                      ? 'border-l border-[#B8B4A8] dark:border-[#3F3F48] z-10'
                      : 'border-l border-[#E6E3DC] dark:border-[#26262E]'
                  }`}
                >
                  {/* Measure number tag on top */}
                  {isMeasureBoundary && beatIdx < totalBeats && (
                    <span className="absolute top-1 left-1.5 text-[9px] font-mono tabular-nums text-[#57534E] dark:text-[#D4D4D8] bg-[#FAF9F6]/90 dark:bg-[#1A1A1E]/95 px-1 rounded border border-[#DCD9D0] dark:border-[#34343C]">
                      B{(beatIdx / beatsPerMeasure) + 1}
                    </span>
                  )}
                </div>

                {/* Sub-beat snap guides when quantizeGrid < 1 */}
                {beatIdx < totalBeats && subDivisionsPerBeat > 1 &&
                  Array.from({ length: subDivisionsPerBeat - 1 }).map((__, subIdx) => (
                    <div
                      key={`sub_${beatIdx}_${subIdx}`}
                      style={{
                        left: `${(beatIdx + (subIdx + 1) * quantizeGrid) * beatWidth}px`,
                        height: `${gridHeight}px`,
                      }}
                      className="absolute top-0 border-l border-dashed border-[#ECEAE3] dark:border-[#212128] pointer-events-none"
                    />
                  ))}
              </React.Fragment>
            );
          })}

          {/* Real-time Playhead Indicator Line */}
          {currentPlaybackBeat >= 0 && (
            <div
              style={{
                left: `${currentPlaybackBeat * beatWidth}px`,
                height: `${gridHeight}px`,
              }}
              className="absolute top-0 w-0.5 bg-[#B91C1C] dark:bg-[#EF4444] z-30 pointer-events-none transition-all duration-75"
            >
              <div className="w-2 h-2 bg-[#B91C1C] dark:bg-[#EF4444] rounded-full -translate-x-[3px]" />
            </div>
          )}

          {/* Existing Notes from active track */}
          {activeTrack && activeTrack.measures.map((measure, mIdx) => {
            const measureStartBeat = mIdx * beatsPerMeasure;

            return measure.notes.map((note, nIdx) => {
              if (note.numeral === 0 || note.midiPitch <= 0 || note.isExtensionDot) return null;

              const isBeingResized = resizeDrag?.noteId === note.id;
              const effectiveDuration = isBeingResized ? resizeDrag.previewDuration : note.duration;

              const globalBeat = measureStartBeat + note.offset;
              const noteLeft = globalBeat * beatWidth;
              const noteWidth = Math.max(14, (effectiveDuration * beatWidth) - 2);

              // Find row index from pitch
              const pitchIdx = pitches.indexOf(note.midiPitch);
              if (pitchIdx === -1) return null;
              const noteTop = pitchIdx * rowHeight;
              const isSelected = note.id === selectedNoteId;

              return (
                <div
                  key={note.id}
                  onClick={(e) => {
                    e.stopPropagation();
                    if (justResizedRef.current) return;
                    audioEngine.playNotePreview(note.midiPitch, 0.35, activeTrack.id as any);
                    onSelectNote(activeTrack.id, mIdx, nIdx, note);
                  }}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    onDeleteNote(activeTrack.id, note.id);
                  }}
                  style={{
                    left: `${noteLeft}px`,
                    top: `${noteTop + 1}px`,
                    width: `${noteWidth}px`,
                    height: `${rowHeight - 2}px`,
                    backgroundColor: activeTrack.color,
                  }}
                  className={`group/note absolute rounded-[3px] border border-black/15 pl-1.5 pr-2.5 flex items-center justify-between gap-1.5 text-[11px] font-bold text-white cursor-pointer select-none transition-opacity hover:opacity-95 ${
                    isBeingResized
                      ? 'ring-2 ring-[#F59E0B] ring-offset-1 ring-offset-[#FAF9F6] dark:ring-offset-[#1B1B20] z-30 shadow-md'
                      : isSelected
                        ? 'ring-2 ring-[#18181B] dark:ring-[#F4F4F5] ring-offset-1 ring-offset-[#FAF9F6] dark:ring-offset-[#1B1B20] z-20'
                        : 'z-10'
                  }`}
                  title={`${midiToWesternName(note.midiPitch)} - Not Angka: ${note.numeral} (${effectiveDuration} ketuk — Klik untuk pilih, Seret tepi kanan untuk ubah durasi, Klik-Kanan untuk hapus)`}
                >
                  <span className="min-w-0 truncate flex items-center gap-1 font-mono drop-shadow-[0_1px_1px_rgba(0,0,0,0.3)]">
                    <span>{note.numeral}</span>
                    {note.syllable && (
                      <span className="text-[9px] font-normal opacity-90 underline decoration-white/50 truncate">
                        {note.syllable}
                      </span>
                    )}
                  </span>
                  {noteWidth > (note.syllable ? 56 : 38) && (
                    <span className="shrink-0 text-[9px] opacity-85 font-mono drop-shadow-[0_1px_1px_rgba(0,0,0,0.3)]">
                      {effectiveDuration}k
                    </span>
                  )}

                  {/* Draggable right-edge duration handle */}
                  <div
                    role="separator"
                    aria-orientation="vertical"
                    aria-label={`Ubah durasi not ${note.numeral}`}
                    data-testid={`note-resize-handle-${note.id}`}
                    onMouseDown={(e) => startNoteResize(e, mIdx, note)}
                    onClick={(e) => e.stopPropagation()}
                    title="Seret tepi kanan untuk mengubah durasi not"
                    className="absolute right-0 top-0 bottom-0 w-2.5 cursor-ew-resize flex items-center justify-center rounded-r-[3px] hover:bg-black/25 transition-colors"
                  >
                    <span
                      className={`w-[2px] h-2.5 rounded-full bg-white/80 transition-opacity ${
                        isBeingResized ? 'opacity-100' : 'opacity-0 group-hover/note:opacity-100'
                      }`}
                    />
                  </div>
                </div>
              );
            });
          })}
        </div>
      </div>
    </div>
  );
};
