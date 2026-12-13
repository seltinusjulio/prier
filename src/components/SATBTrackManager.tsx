import React from 'react';
import { VoiceTrack } from '../types/music';
import { Volume2 } from 'lucide-react';
import { PanelToggleButton } from './PanelToggleButton';

interface SATBTrackManagerProps {
  tracks: VoiceTrack[];
  activeTrackId: string;
  onSelectTrack: (trackId: string) => void;
  onToggleMute: (trackId: string) => void;
  onToggleSolo: (trackId: string) => void;
  onChangeVolume: (trackId: string, volume: number) => void;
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
  isCollapsed = false,
  onToggleCollapse,
}) => {
  if (isCollapsed) {
    return (
      <div className="bg-[#F7F6F2] dark:bg-[#161619] border-r border-[#DCD9D0] dark:border-[#2C2C32] w-13 flex flex-col items-center py-2.5 h-full select-none transition-all duration-150">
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
        <div className="flex-1 flex flex-col items-center gap-1.5 w-full px-1.5">
          {tracks.map((track) => {
            const isActive = track.id === activeTrackId;
            return (
              <button
                key={`collapsed_${track.id}`}
                type="button"
                onClick={() => onSelectTrack(track.id)}
                title={`${track.name} (${track.clef === 'bass' ? 'Kunci F' : 'Kunci G'}) - Klik untuk pilih`}
                className={`w-9 h-9 rounded flex flex-col items-center justify-center relative transition-colors cursor-pointer ${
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
    <div className="bg-[#F7F6F2] dark:bg-[#161619] border-r border-[#DCD9D0] dark:border-[#2C2C32] w-64 flex flex-col h-full select-none transition-all duration-150">
      {/* Header */}
      <div className="px-3.5 py-2.5 border-b border-[#DCD9D0] dark:border-[#2C2C32] bg-[#FAF9F6] dark:bg-[#1A1A1E] flex items-center justify-between">
        <div>
          <h2 className="text-xs font-semibold text-[#18181B] dark:text-[#F4F4F5] tracking-tight">Paduan Suara (SATB)</h2>
          <p className="text-[11px] text-[#78716C] dark:text-[#9CA3AF] mt-0.5">Jalur Vokal · 4 Partitur</p>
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

          return (
            <div
              key={track.id}
              onClick={() => onSelectTrack(track.id)}
              className={`px-3.5 py-3 transition-colors cursor-pointer ${
                isActive
                  ? 'bg-white dark:bg-[#222228]'
                  : 'bg-transparent hover:bg-[#EFECE5]/60 dark:hover:bg-[#1C1C21]'
              }`}
            >
              {/* Voice Name & Clef Metadata */}
              <div className="flex items-center justify-between mb-2">
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className="w-2 h-2 rounded-full flex-shrink-0"
                    style={{ backgroundColor: track.color }}
                  />
                  <span className={`text-xs truncate ${isActive ? 'font-semibold text-[#18181B] dark:text-[#F4F4F5]' : 'font-medium text-[#44403C] dark:text-[#D4D4D8]'}`}>
                    {track.name}
                  </span>
                  <span className="text-[10px] font-mono text-[#78716C] dark:text-[#9CA3AF] whitespace-nowrap">
                    {track.clef === 'bass' ? 'Kunci F' : 'Kunci G'}
                  </span>
                </div>

                {/* Short Voice Monogram */}
                <span
                  className="text-xs font-bold font-mono flex-shrink-0"
                  style={{ color: track.color }}
                >
                  {track.shortName}
                </span>
              </div>

              {/* Volume Slider and Mute / Solo buttons */}
              <div className="flex items-center justify-between gap-2.5">
                {/* Volume slider */}
                <div className="flex items-center gap-1.5 flex-1" onClick={(e) => e.stopPropagation()}>
                  <Volume2 className="w-3.5 h-3.5 text-[#78716C] dark:text-[#9CA3AF] flex-shrink-0" />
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
                <div className="flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
                  <button
                    type="button"
                    onClick={() => onToggleMute(track.id)}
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

      {/* Footer Info */}
      <div className="px-3.5 py-2 bg-[#FAF9F6] dark:bg-[#1A1A1E] border-t border-[#DCD9D0] dark:border-[#2C2C32] text-[11px] text-[#78716C] dark:text-[#9CA3AF] text-center">
        Klik jalur untuk menyunting not & lirik
      </div>
    </div>
  );
};
