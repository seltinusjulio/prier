import React, { useState } from 'react';
import { ScoreData } from '../types/music';
import { transposePitchClass, TransposeOptions } from '../utils/transposition';
import { X, Check } from 'lucide-react';

interface TransposeModalProps {
  isOpen: boolean;
  onClose: () => void;
  score: ScoreData;
  activeTrackId: string;
  selectedMeasureIndex?: number;
  onApplyTranspose: (options: TransposeOptions) => void;
}

export const TransposeModal: React.FC<TransposeModalProps> = ({
  isOpen,
  onClose,
  score,
  activeTrackId,
  selectedMeasureIndex = 0,
  onApplyTranspose,
}) => {
  const currentKey = score.metadata.keyRoot;
  const activeTrack = score.tracks.find(t => t.id === activeTrackId) || score.tracks[0];
  const totalMeasures = activeTrack?.measures.length || 8;

  const [semitones, setSemitones] = useState<number>(2); // default +2 (1 whole tone)
  const [scope, setScope] = useState<'entire-score' | 'selected-measure' | 'active-track-only'>('entire-score');
  const [targetMeasure, setTargetMeasure] = useState<number>(selectedMeasureIndex);
  const [updateKeySignature, setUpdateKeySignature] = useState<boolean>(true);

  if (!isOpen) return null;

  const targetKey = transposePitchClass(currentKey, semitones);

  const presets: Array<{ label: string; val: number }> = [
    { label: '+1 Setengah Nada (+1)', val: 1 },
    { label: '-1 Setengah Nada (-1)', val: -1 },
    { label: '+2 Satu Nada Penuh (+2)', val: 2 },
    { label: '-2 Satu Nada Penuh (-2)', val: -2 },
    { label: '+3 Terts Kecil (+3)', val: 3 },
    { label: '-3 Terts Kecil (-3)', val: -3 },
    { label: '+4 Terts Besar (+4)', val: 4 },
    { label: '+5 Kwart (+5)', val: 5 },
    { label: '+7 Kwint (+7)', val: 7 },
    { label: '+12 Satu Oktaf Naik (+12)', val: 12 },
    { label: '-12 Satu Oktaf Turun (-12)', val: -12 },
  ];

  const handleApply = () => {
    onApplyTranspose({
      semitones,
      scope,
      selectedMeasureIndex: targetMeasure,
      activeTrackId,
      updateKeySignature: scope === 'entire-score' && updateKeySignature,
    });
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 dark:bg-black/65 backdrop-blur-[2px] p-4 select-none">
      <div className="bg-white dark:bg-[#1C1C21] border border-[#D6D3CB] dark:border-[#2E2E36] rounded-lg shadow-2xl max-w-lg w-full flex flex-col overflow-hidden text-xs text-[#18181B] dark:text-[#F4F4F5]">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#E7E4DC] dark:border-[#2C2C32] bg-[#FAF9F6] dark:bg-[#16161A]">
          <div>
            <h2 className="font-serif text-base font-semibold text-[#18181B] dark:text-[#F4F4F5] tracking-tight">
              Transposisi Nada & Partitur
            </h2>
            <p className="text-xs text-[#78716C] dark:text-[#9CA3AF] mt-0.5">
              Ubah tinggi nada secara matematis dengan pembaruan otomatis solmisasi dan MIDI
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup dialog transposisi"
            className="p-1.5 rounded text-[#57534E] dark:text-[#A1A1AA] hover:text-[#18181B] dark:hover:text-[#F4F4F5] hover:bg-[#ECEAE3] dark:hover:bg-[#27272D] transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 space-y-5 max-h-[75vh] overflow-y-auto">
          {/* Scope Selection */}
          <div className="space-y-2">
            <span className="font-semibold text-[#18181B] dark:text-[#F4F4F5] block">Cakupan Transposisi:</span>
            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => setScope('entire-score')}
                className={`p-2.5 rounded-md border text-left transition-colors cursor-pointer ${
                  scope === 'entire-score'
                    ? 'bg-[#FAF9F6] dark:bg-[#24242C] border-[#1E4E79] dark:border-[#60A5FA] ring-1 ring-[#1E4E79]/25 dark:ring-[#60A5FA]/30'
                    : 'bg-white dark:bg-[#222227] border-[#DCD9D0] dark:border-[#34343C] hover:bg-[#FAF9F6] dark:hover:bg-[#282830]'
                }`}
              >
                <strong className="block text-[#18181B] dark:text-[#F4F4F5] font-semibold">Seluruh Partitur</strong>
                <span className="text-[10px] text-[#78716C] dark:text-[#9CA3AF]">Semua Jalur SATB & Akor</span>
              </button>

              <button
                type="button"
                onClick={() => setScope('selected-measure')}
                className={`p-2.5 rounded-md border text-left transition-colors cursor-pointer ${
                  scope === 'selected-measure'
                    ? 'bg-[#FAF9F6] dark:bg-[#24242C] border-[#1E4E79] dark:border-[#60A5FA] ring-1 ring-[#1E4E79]/25 dark:ring-[#60A5FA]/30'
                    : 'bg-white dark:bg-[#222227] border-[#DCD9D0] dark:border-[#34343C] hover:bg-[#FAF9F6] dark:hover:bg-[#282830]'
                }`}
              >
                <strong className="block text-[#18181B] dark:text-[#F4F4F5] font-semibold">Birama Tertentu</strong>
                <span className="text-[10px] text-[#78716C] dark:text-[#9CA3AF]">Birama spesifik</span>
              </button>

              <button
                type="button"
                onClick={() => setScope('active-track-only')}
                className={`p-2.5 rounded-md border text-left transition-colors cursor-pointer ${
                  scope === 'active-track-only'
                    ? 'bg-[#FAF9F6] dark:bg-[#24242C] border-[#1E4E79] dark:border-[#60A5FA] ring-1 ring-[#1E4E79]/25 dark:ring-[#60A5FA]/30'
                    : 'bg-white dark:bg-[#222227] border-[#DCD9D0] dark:border-[#34343C] hover:bg-[#FAF9F6] dark:hover:bg-[#282830]'
                }`}
              >
                <strong className="block text-[#18181B] dark:text-[#F4F4F5] font-semibold">Hanya Jalur Aktif</strong>
                <span className="text-[10px] font-medium" style={{ color: activeTrack.color }}>
                  {activeTrack.name} saja
                </span>
              </button>
            </div>
          </div>

          {/* Measure selection if scope is selected-measure */}
          {scope === 'selected-measure' && (
            <div className="flex items-center gap-2.5 py-2 px-3 rounded-md bg-[#FAF9F6] dark:bg-[#16161A] border border-[#E7E4DC] dark:border-[#2C2C32]">
              <span className="text-[#57534E] dark:text-[#A1A1AA]">Pilih Nomor Birama:</span>
              <select
                aria-label="Pilih Nomor Birama"
                value={targetMeasure}
                onChange={(e) => setTargetMeasure(parseInt(e.target.value))}
                className="bg-white dark:bg-[#222227] border border-[#D6D3C9] dark:border-[#34343C] text-[#18181B] dark:text-[#F4F4F5] rounded px-2.5 py-1 font-mono font-semibold focus:outline-none focus:border-[#1E4E79] dark:focus:border-[#60A5FA]"
              >
                {Array.from({ length: totalMeasures }).map((_, i) => (
                  <option key={`m_opt_${i}`} value={i}>
                    Birama {i + 1}
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Semitone Interval Presets */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-[#18181B] dark:text-[#F4F4F5]">Pilih Interval Transposisi:</span>
              <div className="flex items-center gap-1.5 font-mono tabular-nums text-[11px]">
                <span className="text-[#78716C] dark:text-[#9CA3AF]">Nilai:</span>
                <span className={`font-semibold ${semitones >= 0 ? 'text-[#1E4E79] dark:text-[#60A5FA]' : 'text-[#B91C1C] dark:text-[#F87171]'}`}>
                  {semitones > 0 ? `+${semitones}` : semitones} semiton
                </span>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
              {presets.map((p) => (
                <button
                  key={`preset_${p.val}`}
                  type="button"
                  onClick={() => setSemitones(p.val)}
                  className={`py-1.5 px-2 rounded border text-[11px] font-medium transition-colors cursor-pointer ${
                    semitones === p.val
                      ? 'bg-[#18181B] dark:bg-[#F4F4F5] text-[#FAF9F6] dark:text-[#18181B] border-[#18181B] dark:border-[#F4F4F5]'
                      : 'bg-white dark:bg-[#222227] text-[#44403C] dark:text-[#D4D4D8] border-[#DCD9D0] dark:border-[#34343C] hover:bg-[#F5F3EE] dark:hover:bg-[#2B2B32]'
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>

            {/* Custom slider */}
            <div className="pt-2 flex items-center gap-3">
              <span className="text-[#78716C] dark:text-[#9CA3AF] text-[11px]">Kustom (-24 sd +24):</span>
              <input
                type="range"
                aria-label="Interval Transposisi Semiton"
                min="-24"
                max="24"
                step="1"
                value={semitones}
                onChange={(e) => setSemitones(parseInt(e.target.value))}
                className="flex-1 h-1 bg-[#DCD9D0] dark:bg-[#34343C] rounded-full appearance-none cursor-pointer accent-[#1E4E79] dark:accent-[#60A5FA]"
              />
              <span className="font-mono tabular-nums font-semibold text-[#18181B] dark:text-[#F4F4F5] w-8 text-center">
                {semitones}
              </span>
            </div>
          </div>

          {/* Option: Update key signature (Do = ...) */}
          {scope === 'entire-score' && (
            <label className="flex items-start gap-2.5 p-3 rounded-md bg-[#FAF9F6] dark:bg-[#16161A] border border-[#E7E4DC] dark:border-[#2C2C32] cursor-pointer">
              <input
                type="checkbox"
                checked={updateKeySignature}
                onChange={(e) => setUpdateKeySignature(e.target.checked)}
                className="w-4 h-4 mt-0.5 rounded cursor-pointer accent-[#1E4E79] dark:accent-[#60A5FA]"
              />
              <div>
                <span className="font-semibold text-[#18181B] dark:text-[#F4F4F5] block text-xs">
                  Perbarui Tangga Nada Dasar Kop (Do = ...)
                </span>
                <span className="text-[11px] text-[#57534E] dark:text-[#A1A1AA] block mt-0.5 leading-relaxed">
                  Jika dicentang, kop partitur akan berubah dari <strong className="text-[#18181B] dark:text-[#F4F4F5]">Do = {currentKey}</strong> menjadi <strong className="text-[#18181B] dark:text-[#F4F4F5]">Do = {targetKey}</strong>. Angka 1 (do) akan tetap menjadi nada dasar tangga nada baru.
                </span>
              </div>
            </label>
          )}

          {/* Live Preview Summary — Clean Hairline Strip */}
          <div className="pt-3 border-t border-[#E7E4DC] dark:border-[#2C2C32] space-y-2">
            <span className="font-semibold text-[#18181B] dark:text-[#F4F4F5] block">
              Pratinjau Hasil Transposisi:
            </span>

            <div className="grid grid-cols-2 gap-4 font-mono text-[11px]">
              <div>
                <span className="text-[#78716C] dark:text-[#9CA3AF] block text-[10px] tracking-wide">TANGGA NADA</span>
                <div className="mt-0.5">
                  <span className="text-[#57534E] dark:text-[#A1A1AA]">Do = {currentKey}</span>
                  <span className="text-[#1E4E79] dark:text-[#60A5FA] font-bold ml-2">➜ Do = {targetKey}</span>
                </div>
              </div>

              <div>
                <span className="text-[#78716C] dark:text-[#9CA3AF] block text-[10px] tracking-wide">PERGESERAN PITCH</span>
                <div className="mt-0.5 text-[#18181B] dark:text-[#F4F4F5] font-medium">
                  {semitones > 0 ? `Naik ${semitones}` : `Turun ${Math.abs(semitones)}`} laras
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Footer */}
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
            <span>Terapkan Transposisi</span>
          </button>
        </div>
      </div>
    </div>
  );
};
