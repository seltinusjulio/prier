import React, { useState, useMemo } from 'react';
import { ScoreData } from '../types/music';
import { parseLyricsToSyllableTokens } from '../utils/lyricEngine';
import { X, Check } from 'lucide-react';

interface LyricModalProps {
  isOpen: boolean;
  onClose: () => void;
  score: ScoreData;
  activeTrackId: string;
  onApplyLyrics: (trackId: string, updatedMeasures: any[]) => void;
}

export const LyricModal: React.FC<LyricModalProps> = ({
  isOpen,
  onClose,
  score,
  activeTrackId,
  onApplyLyrics,
}) => {
  const activeTrack = score.tracks.find(t => t.id === activeTrackId) || score.tracks[0];

  // Extract current existing lyric syllables from the track
  const initialLyricText = useMemo(() => {
    const existingWords: string[] = [];
    activeTrack.measures.forEach(m => {
      m.notes.forEach(n => {
        if (n.syllable) {
          if (n.syllable.endsWith('-')) {
            existingWords.push(n.syllable.slice(0, -1));
          } else {
            existingWords.push(n.syllable + ' ');
          }
        }
      });
    });
    const joined = existingWords.join('').trim();
    return joined || 'Indonesia tanah airku, tanah tumpah darahku, disanalah aku berdiri, jadi pandu ibuku.';
  }, [activeTrack]);

  const [inputText, setInputText] = useState(initialLyricText);
  const [targetScope, setTargetScope] = useState<'active' | 'all'>('active');

  // Parse preview
  const syllables = useMemo(() => {
    return parseLyricsToSyllableTokens(inputText);
  }, [inputText]);

  // Count pitched notes in active track
  const totalNotesInTrack = useMemo(() => {
    let count = 0;
    activeTrack.measures.forEach(m => {
      m.notes.forEach(n => {
        if (n.numeral !== 0 && !n.isExtensionDot) {
          count++;
        }
      });
    });
    return count;
  }, [activeTrack]);

  if (!isOpen) return null;

  const handleApply = () => {
    const tracksToProcess = targetScope === 'all' ? score.tracks : [activeTrack];

    tracksToProcess.forEach(trk => {
      let tokenIndex = 0;
      const updatedMeasures = trk.measures.map(measure => {
        const updatedNotes = measure.notes.map(note => {
          if (note.numeral === 0 || note.isExtensionDot) {
            return { ...note, syllable: undefined };
          }
          if (tokenIndex < syllables.length) {
            const syl = syllables[tokenIndex];
            tokenIndex++;
            return { ...note, syllable: syl };
          }
          return { ...note, syllable: undefined };
        });
        return { ...measure, notes: updatedNotes };
      });

      onApplyLyrics(trk.id, updatedMeasures);
    });

    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 dark:bg-black/65 backdrop-blur-[2px] p-4">
      <div className="bg-white dark:bg-[#1C1C21] border border-[#D6D3CB] dark:border-[#2E2E36] rounded-lg shadow-2xl max-w-2xl w-full flex flex-col overflow-hidden text-[#18181B] dark:text-[#F4F4F5]">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#E7E4DC] dark:border-[#2C2C32] bg-[#FAF9F6] dark:bg-[#16161A]">
          <div>
            <h2 className="font-serif text-base font-semibold text-[#18181B] dark:text-[#F4F4F5] tracking-tight">
              Mesin Pemenggal Suku Kata Lirik Indonesia
            </h2>
            <p className="text-xs text-[#78716C] dark:text-[#9CA3AF] mt-0.5">
              Otomatis memotong kata bahasa Indonesia sesuai kaidah vokal-konsonan PUEBI dan menyejajarkannya di bawah not angka
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup editor lirik"
            className="p-1.5 rounded text-[#57534E] dark:text-[#A1A1AA] hover:text-[#18181B] dark:hover:text-[#F4F4F5] hover:bg-[#ECEAE3] dark:hover:bg-[#27272D] transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 space-y-5 max-h-[75vh] overflow-y-auto">
          {/* Target Track */}
          <div className="flex items-center justify-between gap-3 flex-wrap text-xs">
            <span className="text-[#44403C] dark:text-[#D4D4D8] font-semibold">Terapkan Lirik Ke:</span>
            <div className="flex items-center gap-0.5 bg-[#E7E4DC] dark:bg-[#111114] p-0.5 rounded border border-[#DCD9D0] dark:border-[#2C2C32]">
              <button
                type="button"
                onClick={() => setTargetScope('active')}
                className={`px-3 py-1 rounded text-xs font-medium transition-colors cursor-pointer ${
                  targetScope === 'active'
                    ? 'bg-white dark:bg-[#2E2E36] text-[#18181B] dark:text-[#F4F4F5] shadow-xs'
                    : 'text-[#57534E] dark:text-[#A1A1AA] hover:text-[#18181B] dark:hover:text-[#F4F4F5]'
                }`}
              >
                Hanya Jalur {activeTrack.name}
              </button>
              <button
                type="button"
                onClick={() => setTargetScope('all')}
                className={`px-3 py-1 rounded text-xs font-medium transition-colors cursor-pointer ${
                  targetScope === 'all'
                    ? 'bg-white dark:bg-[#2E2E36] text-[#18181B] dark:text-[#F4F4F5] shadow-xs'
                    : 'text-[#57534E] dark:text-[#A1A1AA] hover:text-[#18181B] dark:hover:text-[#F4F4F5]'
                }`}
              >
                Semua Jalur (S-A-T-B Serempak)
              </button>
            </div>
          </div>

          {/* Input text */}
          <div>
            <label htmlFor="lyric-modal-textarea" className="block text-xs font-semibold text-[#18181B] dark:text-[#F4F4F5] mb-1.5">
              Teks Lirik Lagu (Ketik atau Tempel teks bahasa Indonesia):
            </label>
            <textarea
              id="lyric-modal-textarea"
              rows={4}
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              placeholder="Contoh: Indonesia tanah airku, tanah tumpah darahku..."
              className="w-full bg-white dark:bg-[#222227] border border-[#D6D3C9] dark:border-[#34343C] rounded-md p-3 text-sm text-[#18181B] dark:text-[#F4F4F5] placeholder-[#A8A29E] dark:placeholder-[#71717A] focus:outline-none focus:border-[#1E4E79] dark:focus:border-[#60A5FA] font-sans leading-relaxed"
            />
          </div>

          {/* Syllables Analysis Preview */}
          <div className="bg-[#FAF9F6] dark:bg-[#16161A] border border-[#E7E4DC] dark:border-[#2C2C32] rounded-md p-3.5 space-y-2.5">
            <div className="flex items-center justify-between text-xs pb-2 border-b border-[#E7E4DC] dark:border-[#2C2C32] gap-2 flex-wrap">
              <span className="font-semibold text-[#18181B] dark:text-[#F4F4F5]">
                Hasil Pemenggalan Suku Kata (Real-Time Syllabification):
              </span>
              <span className="text-[#57534E] dark:text-[#A1A1AA] font-mono tabular-nums text-[11px]">
                {syllables.length} suku kata · {totalNotesInTrack} nada vokal tersedia
              </span>
            </div>

            {/* Syllables sequence */}
            <div className="flex flex-wrap gap-1.5 max-h-36 overflow-y-auto pt-0.5">
              {syllables.length === 0 ? (
                <span className="text-xs text-[#78716C] dark:text-[#9CA3AF] italic">Belum ada lirik yang dimasukkan</span>
              ) : (
                syllables.map((syl, i) => (
                  <span
                    key={`syl_${i}`}
                    className={`px-2 py-0.5 rounded text-xs font-mono font-medium border ${
                      i < totalNotesInTrack
                        ? 'bg-white dark:bg-[#222227] text-[#18181B] dark:text-[#F4F4F5] border-[#D6D3C9] dark:border-[#34343C]'
                        : 'bg-[#EFECE5] dark:bg-[#1A1A1F] text-[#78716C] dark:text-[#71717A] border-[#E4E1D9] dark:border-[#26262C]'
                    }`}
                  >
                    {syl}
                  </span>
                ))
              )}
            </div>

            {syllables.length > totalNotesInTrack && (
              <p className="text-[11px] text-[#9A5B13] dark:text-[#FBBF24] pt-1">
                Catatan: Jumlah suku kata ({syllables.length}) melebihi jumlah nada pada jalur ({totalNotesInTrack}). Suku kata berlebih tidak akan dimasukkan.
              </p>
            )}
          </div>
        </div>

        {/* Footer Actions */}
        <div className="flex items-center justify-between px-6 py-3.5 border-t border-[#E7E4DC] dark:border-[#2C2C32] bg-[#FAF9F6] dark:bg-[#16161A]">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 rounded bg-white dark:bg-[#222227] border border-[#D6D3C9] dark:border-[#34343C] hover:bg-[#EFECE5] dark:hover:bg-[#2B2B32] text-[#44403C] dark:text-[#D4D4D8] hover:text-[#18181B] dark:hover:text-[#F4F4F5] text-xs font-medium transition-colors cursor-pointer"
          >
            Batal
          </button>
          <button
            type="button"
            onClick={handleApply}
            className="flex items-center gap-1.5 px-4 py-1.5 rounded bg-[#18181B] dark:bg-[#F4F4F5] hover:bg-[#2E2D2B] dark:hover:bg-[#E4E4E7] text-[#FAF9F6] dark:text-[#18181B] text-xs font-medium transition-colors cursor-pointer"
          >
            <Check className="w-3.5 h-3.5" />
            <span>Terapkan Suku Kata ke Partitur</span>
          </button>
        </div>
      </div>
    </div>
  );
};
