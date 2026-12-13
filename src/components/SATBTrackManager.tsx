import React, { useState } from 'react';
import { VoiceTrack } from '../types/music';
import { Volume2, Plus, Pencil, Trash2, Check, X } from 'lucide-react';
import { PanelToggleButton } from './PanelToggleButton';
import {
  getEnsembleHeaderSummary,
  MAX_VOICE_TRACKS,
  VOICE_TRACK_PRESETS,
  VoicePresetOption,
} from '../utils/trackManagerUtils';

interface SATBTrackManagerProps {
  tracks: VoiceTrack[];
  activeTrackId: string;
  onSelectTrack: (trackId: string) => void;
  onToggleMute: (trackId: string) => void;
  onToggleSolo: (trackId: string) => void;
  onChangeVolume: (trackId: string, volume: number) => void;
  onAddTrack?: (preset?: VoicePresetOption) => void;
  onRenameTrack?: (trackId: string, newName: string) => void;
  onToggleTrackClef?: (trackId: string) => void;
  onDeleteTrack?: (trackId: string) => void;
  isCollapsed?: boolean;
  onToggleCollapse?: () => void;
}

export const SATBTrackManager: React.FC<SATBTrackManagerProps> = ({
  tracks,
  activeTrackId,
  onSelectTrack,
  onToggleMute,
  onToggleSolo,
  onChangeVolume,
  onAddTrack,
  onRenameTrack,
  onToggleTrackClef,
  onDeleteTrack,
  isCollapsed = false,
  onToggleCollapse,
}) => {
  const [editingTrackId, setEditingTrackId] = useState<string | null>(null);
  const [draftName, setDraftName] = useState<string>('');
  const [isAddMenuOpen, setIsAddMenuOpen] = useState<boolean>(false);

  const headerSummary = getEnsembleHeaderSummary(tracks);
  const canAddMore = tracks.length < MAX_VOICE_TRACKS;
  const canDelete = tracks.length > 1;

  const startRenaming = (track: VoiceTrack) => {
    setEditingTrackId(track.id);
    setDraftName(track.name);
  };

  const commitRename = () => {
    if (!editingTrackId) return;
    const trimmed = draftName.trim();
    if (trimmed && onRenameTrack) {
      onRenameTrack(editingTrackId, trimmed);
    }
    setEditingTrackId(null);
    setDraftName('');
  };

  const cancelRename = () => {
    setEditingTrackId(null);
    setDraftName('');
  };

  const handlePickPreset = (preset?: VoicePresetOption) => {
    onAddTrack?.(preset);
    setIsAddMenuOpen(false);
  };

  if (isCollapsed) {
    return (
      <div className="bg-[#F7F6F2] dark:bg-[#161619] border-r border-[#DCD9D0] dark:border-[#2C2C32] w-13 flex flex-col items-center py-2.5 h-full select-none shrink-0 transition-all duration-150">
        {/* Expand button */}
        {onToggleCollapse && (
          <PanelToggleButton
            direction="left"
            mode="expand"
            onClick={onToggleCollapse}
            title="Buka Bilah Paduan Suara (B)"
            ariaLabel="Buka Bilah Paduan Suara"
            className="mb-3"
          />
        )}

        {/* Collapsed Track Monograms */}
        <div className="flex-1 flex flex-col items-center gap-1.5 w-full px-1.5 overflow-y-auto">
          {tracks.map((track) => {
            const isActive = track.id === activeTrackId;
            return (
              <button
                key={`collapsed_${track.id}`}
                type="button"
                onClick={() => onSelectTrack(track.id)}
                title={`${track.name} (${track.clef === 'bass' ? 'Kunci F' : 'Kunci G'}) - Klik untuk pilih`}
                className={`w-9 h-9 rounded flex flex-col items-center justify-center relative shrink-0 transition-colors cursor-pointer ${
                  isActive
                    ? 'bg-white dark:bg-[#24242B] border border-[#1E4E79] dark:border-[#60A5FA] shadow-xs'
                    : 'bg-transparent hover:bg-[#ECEAE3] dark:hover:bg-[#222227] border border-transparent'
                }`}
              >
                <span
                  className="text-xs font-bold font-mono"
                  style={{ color: track.color }}
                >
                  {track.shortName}
                </span>

                {/* Status indicator dot if muted or solo */}
                {track.muted && (
                  <span className="absolute top-1 right-1 w-1.5 h-1.5 rounded-full bg-[#B91C1C]" title="Bungkam" />
                )}
                {track.solo && (
                  <span className="absolute top-1 right-1 w-1.5 h-1.5 rounded-full bg-[#9A5B13]" title="Solo" />
                )}
              </button>
            );
          })}
        </div>
      </div>
    );
  }

  return (
    <div className="bg-[#F7F6F2] dark:bg-[#161619] border-r border-[#DCD9D0] dark:border-[#2C2C32] w-56 flex flex-col h-full select-none shrink-0 transition-all duration-150">
      {/* Dynamic Ensemble Header */}
      <div className="px-3 py-2.5 border-b border-[#DCD9D0] dark:border-[#2C2C32] bg-[#FAF9F6] dark:bg-[#1A1A1E] flex items-center justify-between gap-2 shrink-0">
        <div className="min-w-0">
          <h2 className="text-xs font-semibold text-[#18181B] dark:text-[#F4F4F5] tracking-tight truncate">
            {headerSummary.title}
          </h2>
          <p className="text-[11px] text-[#78716C] dark:text-[#9CA3AF] mt-0.5 font-mono tabular-nums">
            {headerSummary.subtitle}
          </p>
        </div>
        {onToggleCollapse && (
          <PanelToggleButton
            direction="left"
            mode="collapse"
            onClick={onToggleCollapse}
            title="Lipat Bilah Jalur (B)"
            ariaLabel="Lipat Bilah Jalur"
          />
        )}
      </div>

      {/* Voice Tracks List — Flat Hairline Rows */}
      <div className="flex-1 overflow-y-auto divide-y divide-[#E4E1D9] dark:divide-[#26262C]">
        {tracks.map((track) => {
          const isActive = track.id === activeTrackId;
          const isEditing = editingTrackId === track.id;

          return (
            <div
              key={track.id}
              onClick={() => onSelectTrack(track.id)}
              style={isActive ? { borderLeftColor: track.color } : undefined}
              className={`group px-3 py-2.5 transition-colors cursor-pointer border-l-[3px] ${
                isActive
                  ? 'bg-white dark:bg-[#222228]'
                  : 'border-l-transparent bg-transparent hover:bg-[#EFECE5]/60 dark:hover:bg-[#1C1C21]'
              }`}
            >
              {/* Voice Name, Inline Rename, Clef & Actions */}
              <div className="flex items-center justify-between gap-1 mb-2 min-h-[22px]">
                {isEditing ? (
                  <div
                    className="flex items-center gap-1 flex-1 min-w-0"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <input
                      type="text"
                      value={draftName}
                      onChange={(e) => setDraftName(e.target.value)}
                      onBlur={commitRename}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          commitRename();
                        } else if (e.key === 'Escape') {
                          e.preventDefault();
                          cancelRename();
                        }
                      }}
                      aria-label={`Nama jalur ${track.name}`}
                      maxLength={32}
                      autoFocus
                      className="flex-1 min-w-0 px-1.5 py-0.5 text-xs font-medium rounded border border-[#1E4E79] dark:border-[#60A5FA] bg-white dark:bg-[#121214] text-[#18181B] dark:text-[#F4F4F5] focus:outline-none"
                    />
                    <button
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={commitRename}
                      aria-label="Simpan nama jalur"
                      className="p-0.5 rounded text-[#15803D] dark:text-[#4ADE80] hover:bg-[#DCFCE7] dark:hover:bg-[#14532D]/40 cursor-pointer"
                    >
                      <Check className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={cancelRename}
                      aria-label="Batal ubah nama jalur"
                      className="p-0.5 rounded text-[#57534E] dark:text-[#A1A1AA] hover:bg-[#ECEAE3] dark:hover:bg-[#27272D] cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ) : (
                  <>
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span
                        className="w-2 h-2 rounded-full shrink-0"
                        style={{ backgroundColor: track.color }}
                      />
                      <span
                        className={`text-xs truncate ${
                          isActive
                            ? 'font-semibold text-[#18181B] dark:text-[#F4F4F5]'
                            : 'font-medium text-[#44403C] dark:text-[#D4D4D8]'
                        }`}
                      >
                        {track.name}
                      </span>
                      {onToggleTrackClef ? (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onToggleTrackClef(track.id);
                          }}
                          aria-label={`Ubah kunci ${track.name}`}
                          title="Klik untuk beralih antara Kunci G (Treble) dan Kunci F (Bas)"
                          className="text-[10px] font-mono text-[#78716C] dark:text-[#9CA3AF] hover:text-[#18181B] dark:hover:text-[#F4F4F5] hover:bg-[#ECEAE3] dark:hover:bg-[#2C2C34] px-1 rounded whitespace-nowrap shrink-0 transition-colors cursor-pointer"
                        >
                          {track.clef === 'bass' ? 'Kunci F' : 'Kunci G'}
                        </button>
                      ) : (
                        <span className="text-[10px] font-mono text-[#78716C] dark:text-[#9CA3AF] whitespace-nowrap shrink-0">
                          {track.clef === 'bass' ? 'Kunci F' : 'Kunci G'}
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-0.5 shrink-0" onClick={(e) => e.stopPropagation()}>
                      {onRenameTrack && (
                        <button
                          type="button"
                          onClick={() => startRenaming(track)}
                          aria-label={`Ubah nama jalur ${track.name}`}
                          title="Ubah nama jalur suara"
                          className={`p-0.5 rounded text-[#78716C] dark:text-[#9CA3AF] hover:text-[#18181B] dark:hover:text-[#F4F4F5] hover:bg-[#ECEAE3] dark:hover:bg-[#2C2C34] transition-opacity cursor-pointer ${
                            isActive
                              ? 'opacity-60 hover:opacity-100 focus:opacity-100'
                              : 'opacity-0 group-hover:opacity-100 group-focus-within:opacity-100'
                          }`}
                        >
                          <Pencil className="w-3 h-3" />
                        </button>
                      )}
                      {onDeleteTrack && canDelete && (
                        <button
                          type="button"
                          onClick={() => onDeleteTrack(track.id)}
                          aria-label={`Hapus jalur ${track.name}`}
                          title={`Hapus jalur ${track.name}`}
                          className={`p-0.5 rounded text-[#78716C] dark:text-[#9CA3AF] hover:text-[#B91C1C] dark:hover:text-[#F87171] hover:bg-[#FEE2E2] dark:hover:bg-[#3B1518] transition-opacity cursor-pointer ${
                            isActive
                              ? 'opacity-60 hover:opacity-100 focus:opacity-100'
                              : 'opacity-0 group-hover:opacity-100 group-focus-within:opacity-100'
                          }`}
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      )}
                      <span
                        className="text-xs font-bold font-mono ml-0.5"
                        style={{ color: track.color }}
                      >
                        {track.shortName}
                      </span>
                    </div>
                  </>
                )}
              </div>

              {/* Volume Slider and Mute / Solo buttons */}
              <div className="flex items-center justify-between gap-2">
                {/* Volume slider */}
                <div className="flex items-center gap-1.5 flex-1 min-w-0" onClick={(e) => e.stopPropagation()}>
                  <Volume2 className="w-3.5 h-3.5 text-[#78716C] dark:text-[#9CA3AF] shrink-0" />
                  <input
                    type="range"
                    aria-label={`Volume ${track.name}`}
                    min="0"
                    max="1"
                    step="0.05"
                    value={track.volume}
                    onChange={(e) => onChangeVolume(track.id, parseFloat(e.target.value))}
                    className="w-full h-1 bg-[#DCD9D0] dark:bg-[#34343C] rounded-full appearance-none cursor-pointer accent-[#1E4E79] dark:accent-[#60A5FA]"
                  />
                </div>

                {/* Mute (M) & Solo (S) */}
                <div className="flex items-center gap-1 shrink-0" onClick={(e) => e.stopPropagation()}>
                  <button
                    type="button"
                    onClick={() => onToggleMute(track.id)}
                    aria-pressed={track.muted}
                    title={track.muted ? 'Buka Senyap (Unmute)' : 'Senyapkan Jalur (Mute)'}
                    className={`w-6 h-6 rounded flex items-center justify-center text-[10px] font-bold border transition-colors cursor-pointer ${
                      track.muted
                        ? 'bg-[#B91C1C] text-white border-[#991B1B]'
                        : 'bg-white dark:bg-[#19191E] text-[#57534E] dark:text-[#A1A1AA] border-[#DCD9D0] dark:border-[#34343C] hover:text-[#18181B] dark:hover:text-[#F4F4F5] hover:border-[#B8B4A8] dark:hover:border-[#52525B]'
                    }`}
                  >
                    M
                  </button>
                  <button
                    type="button"
                    onClick={() => onToggleSolo(track.id)}
                    aria-pressed={track.solo}
                    title={track.solo ? 'Matikan Solo' : 'Solo Jalur Ini Saja'}
                    className={`w-6 h-6 rounded flex items-center justify-center text-[10px] font-bold border transition-colors cursor-pointer ${
                      track.solo
                        ? 'bg-[#9A5B13] text-white border-[#7C470D]'
                        : 'bg-white dark:bg-[#19191E] text-[#57534E] dark:text-[#A1A1AA] border-[#DCD9D0] dark:border-[#34343C] hover:text-[#18181B] dark:hover:text-[#F4F4F5] hover:border-[#B8B4A8] dark:hover:border-[#52525B]'
                    }`}
                  >
                    S
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Inline Add-Track Preset Drawer */}
      {onAddTrack && isAddMenuOpen && (
        <div
          role="region"
          aria-label="Pilih preset jalur suara baru"
          className="p-2.5 bg-[#FAF9F6] dark:bg-[#1A1A1E] border-t border-[#DCD9D0] dark:border-[#2C2C32] space-y-2 shrink-0"
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold text-[#18181B] dark:text-[#F4F4F5]">
              Tambah Jalur Suara
            </span>
            <button
              type="button"
              onClick={() => setIsAddMenuOpen(false)}
              aria-label="Tutup pilihan jalur suara"
              className="p-0.5 rounded text-[#57534E] dark:text-[#A1A1AA] hover:text-[#18181B] dark:hover:text-[#F4F4F5] cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="grid grid-cols-2 gap-1">
            {VOICE_TRACK_PRESETS.map((preset) => (
              <button
                key={preset.idPrefix}
                type="button"
                onClick={() => handlePickPreset(preset)}
                className="px-2 py-1 text-left text-[11px] font-medium rounded border border-[#DCD9D0] dark:border-[#34343C] bg-white dark:bg-[#222227] text-[#18181B] dark:text-[#F4F4F5] hover:border-[#1E4E79] dark:hover:border-[#60A5FA] transition-colors truncate cursor-pointer"
              >
                {preset.name}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => handlePickPreset(undefined)}
            className="w-full px-2 py-1 text-[11px] font-medium rounded border border-dashed border-[#C8C3B8] dark:border-[#3F3F48] text-[#57534E] dark:text-[#A1A1AA] hover:text-[#18181B] dark:hover:text-[#F4F4F5] hover:bg-[#ECEAE3] dark:hover:bg-[#27272D] transition-colors cursor-pointer"
          >
            + Suara Kustom
          </button>
        </div>
      )}

      {/* Footer: Add Track CTA or Quiet Hint */}
      <div className="px-3 py-2 bg-[#FAF9F6] dark:bg-[#1A1A1E] border-t border-[#DCD9D0] dark:border-[#2C2C32] shrink-0">
        {onAddTrack ? (
          <button
            type="button"
            disabled={!canAddMore}
            onClick={() => setIsAddMenuOpen((prev) => !prev)}
            aria-expanded={isAddMenuOpen}
            title={
              canAddMore
                ? 'Tambah jalur suara baru ke partitur'
                : `Maksimum ${MAX_VOICE_TRACKS} jalur suara tercapai`
            }
            className="w-full flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded border border-[#DCD9D0] dark:border-[#34343C] bg-white dark:bg-[#222227] hover:bg-[#ECEAE3] dark:hover:bg-[#2A2A32] disabled:opacity-45 disabled:cursor-not-allowed text-xs font-medium text-[#18181B] dark:text-[#F4F4F5] transition-colors cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Tambah Jalur</span>
          </button>
        ) : (
          <div className="text-[11px] text-[#78716C] dark:text-[#9CA3AF] text-center">
            Klik jalur untuk menyunting not & lirik
          </div>
        )}
      </div>
    </div>
  );
};
