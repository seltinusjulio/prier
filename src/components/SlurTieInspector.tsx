import React from 'react';
import { SlurTieArticulation, NoteItem, ScoreData } from '../types/music';
import { Trash2, ArrowUp, ArrowDown, Plus, X } from 'lucide-react';

interface SlurTieInspectorProps {
  score: ScoreData;
  selectedSlurTie: SlurTieArticulation | null;
  onUpdateSlurTie: (slurTieId: string, updates: Partial<SlurTieArticulation>) => void;
  onDeleteSlurTie: (slurTieId: string) => void;
  onAddSlurTieFromSelectedNote: (type: 'slur' | 'tie') => void;
  selectedNote: NoteItem | null;
  onClose?: () => void;
  embedded?: boolean;
}

export const SlurTieInspector: React.FC<SlurTieInspectorProps> = ({
  score,
  selectedSlurTie,
  onUpdateSlurTie,
  onDeleteSlurTie,
  onAddSlurTieFromSelectedNote,
  selectedNote,
  onClose,
  embedded = false,
}) => {
  return (
    <div className="bg-[#FAF9F6] dark:bg-[#1A1A1E] p-4 select-none flex flex-col gap-3.5 text-xs text-[#18181B] dark:text-[#F4F4F5] transition-colors">
      {/* Header */}
      <div className="flex items-center justify-between pb-2.5 border-b border-[#DCD9D0] dark:border-[#2C2C32]">
        <div>
          <h3 className="font-semibold text-[#18181B] dark:text-[#F4F4F5] text-xs tracking-tight">
            Penyunting Lanjutan Busur & Legato (Slur & Tie)
          </h3>
          <p className="text-[11px] text-[#78716C] dark:text-[#9CA3AF] mt-0.5">
            Atur kelengkungan, ketebalan, arah, dan titik koordinat busur
          </p>
        </div>

        {onClose && !embedded && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup panel busur"
            className="p-1.5 rounded text-[#57534E] dark:text-[#A1A1AA] hover:text-[#18181B] dark:hover:text-[#F4F4F5] hover:bg-[#ECEAE3] dark:hover:bg-[#27272D] transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* If no slur/tie is selected, provide creation controls */}
      {!selectedSlurTie ? (
        <div className="bg-white dark:bg-[#222227] p-4 rounded border border-[#DCD9D0] dark:border-[#34343C] text-center space-y-3">
          <p className="text-[#57534E] dark:text-[#A1A1AA] text-xs">
            {selectedNote ? (
              <span>
                Not <strong className="text-[#18181B] dark:text-[#F4F4F5] font-mono">{selectedNote.numeral}</strong> terpilih. Tambahkan busur legato atau pengikat nada ke nada berikutnya:
              </span>
            ) : (
              <span>Pilih salah satu not atau klik garis busur yang ada pada partitur untuk menyuntingnya secara langsung.</span>
            )}
          </p>

          <div className={`flex items-center justify-center gap-2 ${embedded ? 'flex-col' : 'flex-wrap'}`}>
            <button
              type="button"
              disabled={!selectedNote}
              onClick={() => onAddSlurTieFromSelectedNote('slur')}
              className={`${embedded ? 'w-full justify-center' : ''} flex items-center gap-1.5 px-3 py-1.5 rounded bg-[#18181B] dark:bg-[#F4F4F5] hover:bg-[#2E2D2B] dark:hover:bg-[#E4E4E7] text-[#FAF9F6] dark:text-[#18181B] font-medium disabled:opacity-35 disabled:cursor-not-allowed transition-colors cursor-pointer`}
            >
              <Plus className="w-3.5 h-3.5" />
              <span>+ Buat Busur Legato (Slur)</span>
            </button>

            <button
              type="button"
              disabled={!selectedNote}
              onClick={() => onAddSlurTieFromSelectedNote('tie')}
              className={`${embedded ? 'w-full justify-center' : ''} flex items-center gap-1.5 px-3 py-1.5 rounded bg-white dark:bg-[#1A1A1E] hover:bg-[#EFECE5] dark:hover:bg-[#27272D] text-[#18181B] dark:text-[#F4F4F5] border border-[#CFCBC0] dark:border-[#34343C] font-medium disabled:opacity-35 disabled:cursor-not-allowed transition-colors cursor-pointer`}
            >
              <Plus className="w-3.5 h-3.5" />
              <span>+ Buat Pengikat Nada (Tie)</span>
            </button>
          </div>
        </div>
      ) : (
        /* Detailed Fine-Tuning Controls for the selected slur/tie */
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <span className="font-semibold text-[#18181B] dark:text-[#F4F4F5] text-xs">
                {selectedSlurTie.type === 'tie' ? 'Busur Pengikat (Tie)' : 'Busur Legato (Slur)'}
              </span>
              <span className="h-3 w-px bg-[#D6D3C9] dark:bg-[#2C2C32]" />
              <span className="text-[11px] font-mono text-[#78716C] dark:text-[#9CA3AF]">
                Jalur: {selectedSlurTie.trackId}
              </span>
            </div>

            <button
              type="button"
              onClick={() => onDeleteSlurTie(selectedSlurTie.id)}
              className="flex items-center gap-1 text-[11px] text-[#B91C1C] dark:text-[#F87171] hover:text-[#991B1B] dark:hover:text-[#FCA5A5] font-medium cursor-pointer"
            >
              <Trash2 className="w-3 h-3" />
              <span>Hapus Busur</span>
            </button>
          </div>

          <div className={embedded ? 'grid grid-cols-1 gap-3.5' : 'grid grid-cols-1 md:grid-cols-2 gap-4'}>
            {/* Control 1: Curvature (Kelengkungan) */}
            <div className="space-y-1.5">
              <div className="flex justify-between text-[11px]">
                <span className="text-[#57534E] dark:text-[#A1A1AA]">Ketinggian Lengkungan (Curvature):</span>
                <span className="font-mono tabular-nums text-[#1E4E79] dark:text-[#60A5FA] font-semibold">{selectedSlurTie.curvature}px</span>
              </div>
              <input
                type="range"
                aria-label="Ketinggian Lengkungan"
                min="4"
                max="45"
                step="1"
                value={selectedSlurTie.curvature}
                onChange={(e) => onUpdateSlurTie(selectedSlurTie.id, { curvature: parseInt(e.target.value) })}
                className="w-full h-1 bg-[#DCD9D0] dark:bg-[#34343C] rounded-full appearance-none cursor-pointer accent-[#1E4E79] dark:accent-[#60A5FA]"
              />
            </div>

            {/* Control 2: Thickness (Ketebalan) */}
            <div className="space-y-1.5">
              <div className="flex justify-between text-[11px]">
                <span className="text-[#57534E] dark:text-[#A1A1AA]">Ketebalan Garis (Thickness):</span>
                <span className="font-mono tabular-nums text-[#1E4E79] dark:text-[#60A5FA] font-semibold">{selectedSlurTie.thickness}px</span>
              </div>
              <input
                type="range"
                aria-label="Ketebalan Garis"
                min="1.0"
                max="4.0"
                step="0.2"
                value={selectedSlurTie.thickness}
                onChange={(e) => onUpdateSlurTie(selectedSlurTie.id, { thickness: parseFloat(e.target.value) })}
                className="w-full h-1 bg-[#DCD9D0] dark:bg-[#34343C] rounded-full appearance-none cursor-pointer accent-[#1E4E79] dark:accent-[#60A5FA]"
              />
            </div>

            {/* Control 3: Placement Direction (Arah Lengkungan) */}
            <div className="space-y-1.5">
              <span className="text-[#57534E] dark:text-[#A1A1AA] text-[11px] block">Arah Lengkungan Busur:</span>
              <div className="flex gap-1.5">
                <button
                  type="button"
                  onClick={() => onUpdateSlurTie(selectedSlurTie.id, { direction: 'above' })}
                  className={`flex-1 py-1.5 px-2.5 rounded text-[11px] font-medium flex items-center justify-center gap-1.5 border transition-colors cursor-pointer ${
                    selectedSlurTie.direction === 'above'
                      ? 'bg-[#18181B] dark:bg-[#F4F4F5] text-[#FAF9F6] dark:text-[#18181B] border-[#18181B] dark:border-[#F4F4F5]'
                      : 'bg-white dark:bg-[#222227] text-[#44403C] dark:text-[#D4D4D8] border-[#DCD9D0] dark:border-[#34343C] hover:bg-[#F5F3EE] dark:hover:bg-[#2B2B32]'
                  }`}
                >
                  <ArrowUp className="w-3 h-3" />
                  <span>Di Atas Angka</span>
                </button>
                <button
                  type="button"
                  onClick={() => onUpdateSlurTie(selectedSlurTie.id, { direction: 'below' })}
                  className={`flex-1 py-1.5 px-2.5 rounded text-[11px] font-medium flex items-center justify-center gap-1.5 border transition-colors cursor-pointer ${
                    selectedSlurTie.direction === 'below'
                      ? 'bg-[#18181B] dark:bg-[#F4F4F5] text-[#FAF9F6] dark:text-[#18181B] border-[#18181B] dark:border-[#F4F4F5]'
                      : 'bg-white dark:bg-[#222227] text-[#44403C] dark:text-[#D4D4D8] border-[#DCD9D0] dark:border-[#34343C] hover:bg-[#F5F3EE] dark:hover:bg-[#2B2B32]'
                  }`}
                >
                  <ArrowDown className="w-3 h-3" />
                  <span>Di Bawah Angka</span>
                </button>
              </div>
            </div>

            {/* Control 4: Apex/Peak Skew (Kemiringan Puncak) */}
            <div className="space-y-1.5">
              <div className="flex justify-between text-[11px]">
                <span className="text-[#57534E] dark:text-[#A1A1AA]">Kemiringan Titik Puncak (Skew):</span>
                <span className="font-mono tabular-nums text-[#1E4E79] dark:text-[#60A5FA] font-semibold">{selectedSlurTie.controlPointOffset}px</span>
              </div>
              <input
                type="range"
                aria-label="Kemiringan Titik Puncak"
                min="-30"
                max="30"
                step="1"
                value={selectedSlurTie.controlPointOffset}
                onChange={(e) => onUpdateSlurTie(selectedSlurTie.id, { controlPointOffset: parseInt(e.target.value) })}
                className="w-full h-1 bg-[#DCD9D0] dark:bg-[#34343C] rounded-full appearance-none cursor-pointer accent-[#1E4E79] dark:accent-[#60A5FA]"
              />
            </div>
          </div>

          {/* Coordinate Micro-adjustments */}
          <div className="pt-3 border-t border-[#E4E1D9] dark:border-[#2C2C32] grid grid-cols-2 gap-4 text-[11px]">
            <div>
              <span className="text-[#57534E] dark:text-[#A1A1AA] block mb-1.5">Offset Titik Awal (X / Y):</span>
              <div className="flex gap-2">
                <input
                  type="number"
                  aria-label="Offset X Titik Awal"
                  value={selectedSlurTie.startXOffset}
                  onChange={(e) => onUpdateSlurTie(selectedSlurTie.id, { startXOffset: parseInt(e.target.value) || 0 })}
                  className="w-16 bg-white dark:bg-[#222227] border border-[#D6D3C9] dark:border-[#34343C] rounded px-2 py-1 text-[#18181B] dark:text-[#F4F4F5] text-center font-mono tabular-nums focus:outline-none focus:border-[#1E4E79] dark:focus:border-[#60A5FA]"
                  title="Geser Horizontal Titik Awal"
                />
                <input
                  type="number"
                  aria-label="Offset Y Titik Awal"
                  value={selectedSlurTie.startYOffset}
                  onChange={(e) => onUpdateSlurTie(selectedSlurTie.id, { startYOffset: parseInt(e.target.value) || 0 })}
                  className="w-16 bg-white dark:bg-[#222227] border border-[#D6D3C9] dark:border-[#34343C] rounded px-2 py-1 text-[#18181B] dark:text-[#F4F4F5] text-center font-mono tabular-nums focus:outline-none focus:border-[#1E4E79] dark:focus:border-[#60A5FA]"
                  title="Geser Vertikal Titik Awal"
                />
              </div>
            </div>

            <div>
              <span className="text-[#57534E] dark:text-[#A1A1AA] block mb-1.5">Offset Titik Akhir (X / Y):</span>
              <div className="flex gap-2">
                <input
                  type="number"
                  aria-label="Offset X Titik Akhir"
                  value={selectedSlurTie.endXOffset}
                  onChange={(e) => onUpdateSlurTie(selectedSlurTie.id, { endXOffset: parseInt(e.target.value) || 0 })}
                  className="w-16 bg-white dark:bg-[#222227] border border-[#D6D3C9] dark:border-[#34343C] rounded px-2 py-1 text-[#18181B] dark:text-[#F4F4F5] text-center font-mono tabular-nums focus:outline-none focus:border-[#1E4E79] dark:focus:border-[#60A5FA]"
                  title="Geser Horizontal Titik Akhir"
                />
                <input
                  type="number"
                  aria-label="Offset Y Titik Akhir"
                  value={selectedSlurTie.endYOffset}
                  onChange={(e) => onUpdateSlurTie(selectedSlurTie.id, { endYOffset: parseInt(e.target.value) || 0 })}
                  className="w-16 bg-white dark:bg-[#222227] border border-[#D6D3C9] dark:border-[#34343C] rounded px-2 py-1 text-[#18181B] dark:text-[#F4F4F5] text-center font-mono tabular-nums focus:outline-none focus:border-[#1E4E79] dark:focus:border-[#60A5FA]"
                  title="Geser Vertikal Titik Akhir"
                />
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
