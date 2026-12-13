import React from 'react';
import { Play, Pause, Square, Bell, BellOff, ZoomIn, ZoomOut, Palette, Mic } from 'lucide-react';
import { PitchClass, PlaybackEngineMode, TypographyPreset, ViewMode } from '../types/music';
import { PITCH_CLASS_NAMES } from '../utils/musicTheory';

interface PlaybackControlsProps {
  isPlaying: boolean;
  onPlay: () => void;
  onPause: () => void;
  onStop: () => void;
  bpm: number;
  onChangeBpm: (bpm: number) => void;
  metronome: boolean;
  onToggleMetronome: () => void;
  keyRoot: PitchClass;
  onChangeKeyRoot: (key: PitchClass) => void;
  currentBeat: number;
  beatsPerMeasure: number;
  typographyPreset: TypographyPreset;
  onChangeTypographyPreset: (preset: TypographyPreset) => void;
  onOpenAestheticsModal?: () => void;
  viewMode: ViewMode;
  onChangeViewMode: (mode: ViewMode) => void;
  zoomLevel: number;
  onChangeZoom: (delta: number) => void;
  playbackEngineMode?: PlaybackEngineMode;
  onChangePlaybackEngineMode?: (mode: PlaybackEngineMode) => void;
  onOpenVocalStudio?: () => void;
  hasHumanVocalAudio?: boolean;
}

export const PlaybackControls: React.FC<PlaybackControlsProps> = ({
  isPlaying,
  onPlay,
  onPause,
  onStop,
  bpm,
  onChangeBpm,
  metronome,
  onToggleMetronome,
  keyRoot,
  onChangeKeyRoot,
  currentBeat,
  beatsPerMeasure,
  typographyPreset,
  onChangeTypographyPreset,
  onOpenAestheticsModal,
  viewMode,
  onChangeViewMode,
  zoomLevel,
  onChangeZoom,
  playbackEngineMode = 'instrument',
  onChangePlaybackEngineMode,
  onOpenVocalStudio,
  hasHumanVocalAudio = false,
}) => {
  const currentMeasure = Math.floor(currentBeat / beatsPerMeasure) + 1;
  const currentBeatInMeasure = (Math.floor(currentBeat % beatsPerMeasure)) + 1;

  return (
    <div className="bg-[#F5F3EE] dark:bg-[#161619] border-b border-[#DCD9D0] dark:border-[#2C2C32] px-3 h-10 flex flex-nowrap items-center justify-between gap-1.5 text-xs select-none shrink-0 overflow-x-auto transition-colors">
      {/* Group 1: Transport Controls & Audio Engine Mode */}
      <div className="flex items-center gap-1 shrink-0">
        {isPlaying ? (
          <button
            type="button"
            onClick={onPause}
            className="flex items-center gap-1 px-2 py-1 rounded bg-[#9A5B13] hover:bg-[#824B0E] dark:bg-[#B45309] dark:hover:bg-[#92400E] text-white font-semibold transition-colors whitespace-nowrap cursor-pointer"
            title="Jeda Pemutaran (Pause)"
          >
            <Pause className="w-3.5 h-3.5 fill-current" />
            <span>Jeda</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={onPlay}
            className="flex items-center gap-1 px-2 py-1 rounded bg-[#1E4E79] hover:bg-[#173D60] dark:bg-[#2563EB] dark:hover:bg-[#1D4ED8] text-white font-semibold transition-colors whitespace-nowrap cursor-pointer"
            title="Putar Audio Not Angka (Play)"
          >
            <Play className="w-3.5 h-3.5 fill-current" />
            <span>Putar</span>
          </button>
        )}

        <button
          type="button"
          onClick={onStop}
          aria-label="Hentikan pemutaran"
          className="p-1.5 rounded text-[#44403C] dark:text-[#D4D4D8] hover:text-[#18181B] dark:hover:text-[#F4F4F5] hover:bg-[#E7E4DC] dark:hover:bg-[#27272D] transition-colors cursor-pointer"
          title="Hentikan dan Kembali ke Awal (Stop)"
        >
          <Square className="w-3 h-3 fill-current" />
        </button>

        <button
          type="button"
          onClick={onToggleMetronome}
          aria-pressed={metronome}
          className={`flex items-center gap-1 px-1.5 py-1 rounded transition-colors whitespace-nowrap cursor-pointer ${
            metronome
              ? 'bg-[#E9E1CF] dark:bg-[#3A2B12] text-[#78350F] dark:text-[#FCD34D] font-semibold'
              : 'text-[#57534E] dark:text-[#A1A1AA] hover:text-[#18181B] dark:hover:text-[#F4F4F5] hover:bg-[#E7E4DC] dark:hover:bg-[#27272D]'
          }`}
          title={metronome ? 'Matikan Metronom' : 'Aktifkan Ketukan Metronom'}
        >
          {metronome ? <Bell className="w-3.5 h-3.5" /> : <BellOff className="w-3.5 h-3.5" />}
          <span className="text-[11px] hidden 2xl:inline">Metronom</span>
        </button>

        {onChangePlaybackEngineMode && (
          <>
            <span className="h-4 w-px bg-[#D6D3C9] dark:bg-[#2C2C32]" aria-hidden="true" />
            <div
              className="flex items-center gap-0.5 bg-[#E7E4DC] dark:bg-[#111114] p-0.5 rounded"
              role="group"
              aria-label="Mode Suara Pemutaran"
            >
              {(
                [
                  { id: 'instrument', label: 'Instrumen', title: 'Sintesis Instrumen Paduan Suara' },
                  { id: 'vocal-formant', label: 'Vokal Cepat', title: 'Sintesis Vokal Formant Real-Time (Membaca Lirik)' },
                  {
                    id: 'vocal-human',
                    label: 'Suara Manusia',
                    title: hasHumanVocalAudio
                      ? 'Putar Audio Suara Manusia Tersinkronisasi'
                      : 'Buka Studio Vokal untuk Memuat/Merender Suara Manusia',
                  },
                ] as Array<{ id: PlaybackEngineMode; label: string; title: string }>
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onChangePlaybackEngineMode(item.id)}
                  title={item.title}
                  className={`px-1.5 py-0.5 rounded-sm text-[11px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
                    playbackEngineMode === item.id
                      ? 'bg-white dark:bg-[#2E2E36] text-[#18181B] dark:text-[#F4F4F5] shadow-xs font-semibold'
                      : 'text-[#57534E] dark:text-[#A1A1AA] hover:text-[#18181B] dark:hover:text-[#F4F4F5]'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </>
        )}

        {onOpenVocalStudio && (
          <button
            type="button"
            onClick={onOpenVocalStudio}
            className="flex items-center gap-1 px-1.5 py-1 rounded text-[#44403C] dark:text-[#D4D4D8] hover:text-[#18181B] dark:hover:text-[#F4F4F5] hover:bg-[#E7E4DC] dark:hover:bg-[#27272D] transition-colors whitespace-nowrap cursor-pointer"
            title="Buka Studio Vokal Offline (Fonem, OpenUTAU, DiffSinger)"
          >
            <Mic className="w-3.5 h-3.5 text-[#1E4E79] dark:text-[#60A5FA]" />
            <span className="text-[11px] font-medium">Studio Vokal</span>
          </button>
        )}

        <span className="h-4 w-px bg-[#D6D3C9] dark:bg-[#2C2C32]" aria-hidden="true" />

        {/* Tabular Measure:Beat Counter */}
        <div
          className="font-mono tabular-nums text-[11px] text-[#57534E] dark:text-[#A1A1AA] flex items-center gap-1 whitespace-nowrap"
          title={`Posisi: Birama ${currentMeasure}, Ketukan ${currentBeatInMeasure}`}
        >
          <span className="hidden 2xl:inline">Birama</span>
          <span className="font-semibold text-[#18181B] dark:text-[#F4F4F5]">{currentMeasure}</span>
          <span className="text-[#A8A29E] dark:text-[#52525B]">:</span>
          <span className="font-semibold text-[#18181B] dark:text-[#F4F4F5]">{currentBeatInMeasure}</span>
        </div>
      </div>

      {/* Group 2: Key Signature & Tempo */}
      <div className="flex items-center gap-1.5 shrink-0">
        <div className="flex items-center gap-1">
          <span className="text-[#78716C] dark:text-[#9CA3AF] font-medium text-[11px] whitespace-nowrap">Do =</span>
          <select
            aria-label="Nada Dasar"
            value={keyRoot}
            onChange={(e) => onChangeKeyRoot(e.target.value as PitchClass)}
            className="bg-white dark:bg-[#222227] border border-[#D6D3C9] dark:border-[#34343C] rounded px-1 py-0.5 text-[#18181B] dark:text-[#F4F4F5] font-semibold text-xs focus:outline-none focus:border-[#1E4E79] dark:focus:border-[#60A5FA] cursor-pointer"
          >
            {PITCH_CLASS_NAMES.map((k) => (
              <option key={k} value={k}>
                {k}
              </option>
            ))}
          </select>
        </div>

        <span className="h-4 w-px bg-[#D6D3C9] dark:bg-[#2C2C32]" aria-hidden="true" />

        <div className="flex items-center gap-1">
          <span className="text-[#78716C] dark:text-[#9CA3AF] font-medium text-[11px] whitespace-nowrap">♩ =</span>
          <input
            type="number"
            aria-label="Tempo BPM"
            min="40"
            max="240"
            value={bpm}
            onChange={(e) => onChangeBpm(Math.max(40, Math.min(240, parseInt(e.target.value) || 96)))}
            className="w-10 bg-white dark:bg-[#222227] border border-[#D6D3C9] dark:border-[#34343C] text-center font-mono tabular-nums font-semibold text-[#18181B] dark:text-[#F4F4F5] rounded px-1 py-0.5 focus:outline-none focus:border-[#1E4E79] dark:focus:border-[#60A5FA]"
          />
          <input
            type="range"
            aria-label="Penggeser Tempo BPM"
            min="50"
            max="180"
            value={bpm}
            onChange={(e) => onChangeBpm(parseInt(e.target.value))}
            className="hidden 2xl:block w-16 h-1 bg-[#D6D3C9] dark:bg-[#34343C] rounded-lg appearance-none cursor-pointer"
          />
        </div>
      </div>

      {/* Group 3: Typography Preset, View Mode & Zoom */}
      <div className="flex items-center gap-1.5 shrink-0">
        <div className="flex items-center gap-1">
          <select
            aria-label="Preset Tipografi Partitur"
            title="Preset Tipografi Partitur"
            value={typographyPreset}
            onChange={(e) => onChangeTypographyPreset(e.target.value as TypographyPreset)}
            className="w-[104px] 2xl:w-[144px] bg-white dark:bg-[#222227] border border-[#D6D3C9] dark:border-[#34343C] rounded px-1.5 py-0.5 text-[#18181B] dark:text-[#F4F4F5] text-[11px] font-medium focus:outline-none focus:border-[#1E4E79] dark:focus:border-[#60A5FA] cursor-pointer truncate"
          >
            <option value="classic-serif">Serif Klasik</option>
            <option value="vintage-choral">Cetak Koor (Madah Bakti)</option>
            <option value="modern-sans">Modern Sans</option>
            <option value="heritage-typewriter">Arsip Stensil</option>
            <option value="nusantara-folkloric">Warisan Nusantara</option>
          </select>
          {onOpenAestheticsModal && (
            <button
              type="button"
              onClick={onOpenAestheticsModal}
              aria-label="Kustomisasi Estetika Partitur"
              className="p-1 rounded text-[#57534E] dark:text-[#A1A1AA] hover:text-[#18181B] dark:hover:text-[#F4F4F5] hover:bg-[#E7E4DC] dark:hover:bg-[#27272D] transition-colors cursor-pointer"
              title="Kustomisasi Estetika Visual & Tipografi Partitur (A)"
            >
              <Palette className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        <span className="h-4 w-px bg-[#D6D3C9] dark:bg-[#2C2C32]" aria-hidden="true" />

        {/* View Mode Segmented Control */}
        <div className="flex items-center gap-0.5 bg-[#E7E4DC] dark:bg-[#111114] p-0.5 rounded" role="group" aria-label="Mode Tampilan Kanvas">
          {[
            { id: 'dual', label: 'Dua Tampilan' },
            { id: 'not-angka-only', label: 'Hanya Not Angka' },
            { id: 'with-staff', label: '+ Not Balok' },
            { id: 'piano-roll-only', label: 'Piano Roll' },
          ].map((mode) => (
            <button
              key={mode.id}
              type="button"
              onClick={() => onChangeViewMode(mode.id as ViewMode)}
              className={`px-1.5 py-0.5 rounded-sm text-[11px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
                viewMode === mode.id
                  ? 'bg-white dark:bg-[#2E2E36] text-[#18181B] dark:text-[#F4F4F5] shadow-xs font-semibold'
                  : 'text-[#57534E] dark:text-[#A1A1AA] hover:text-[#18181B] dark:hover:text-[#F4F4F5]'
              }`}
            >
              {mode.label}
            </button>
          ))}
        </div>

        {/* Zoom */}
        <div className="flex items-center gap-0.5">
          <button
            type="button"
            onClick={() => onChangeZoom(-0.1)}
            disabled={zoomLevel <= 0.6}
            aria-label="Perkecil Tampilan"
            className="p-1 rounded text-[#57534E] dark:text-[#A1A1AA] hover:text-[#18181B] dark:hover:text-[#F4F4F5] hover:bg-[#E7E4DC] dark:hover:bg-[#27272D] disabled:opacity-35 transition-colors cursor-pointer"
            title="Perkecil Tampilan"
          >
            <ZoomOut className="w-3.5 h-3.5" />
          </button>
          <span className="text-[11px] font-mono tabular-nums text-[#44403C] dark:text-[#D4D4D8] w-8 text-center">
            {Math.round(zoomLevel * 100)}%
          </span>
          <button
            type="button"
            onClick={() => onChangeZoom(0.1)}
            disabled={zoomLevel >= 1.6}
            aria-label="Perbesar Tampilan"
            className="p-1 rounded text-[#57534E] dark:text-[#A1A1AA] hover:text-[#18181B] dark:hover:text-[#F4F4F5] hover:bg-[#E7E4DC] dark:hover:bg-[#27272D] disabled:opacity-35 transition-colors cursor-pointer"
            title="Perbesar Tampilan"
          >
            <ZoomIn className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
};
