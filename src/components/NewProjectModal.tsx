import React, { useEffect, useState } from 'react';
import { X, FilePlus } from 'lucide-react';
import { PitchClass } from '../types/music';
import { PITCH_CLASS_NAMES } from '../utils/musicTheory';
import {
  ENSEMBLE_TEMPLATES,
  EnsembleTemplateId,
  NewProjectOptions,
} from '../utils/projectHistoryStorage';

interface NewProjectModalProps {
  isOpen: boolean;
  onClose: () => void;
  onCreateProject: (options: NewProjectOptions) => void;
}

const TIME_SIGNATURES: Array<{ label: string; beats: number; beatType: number }> = [
  { label: '4/4', beats: 4, beatType: 4 },
  { label: '3/4', beats: 3, beatType: 4 },
  { label: '2/4', beats: 2, beatType: 4 },
  { label: '6/8', beats: 6, beatType: 8 },
];

const MEASURE_PRESETS = [4, 8, 16];

export const NewProjectModal: React.FC<NewProjectModalProps> = ({
  isOpen,
  onClose,
  onCreateProject,
}) => {
  if (!isOpen) return null;
  return <NewProjectModalContent onClose={onClose} onCreateProject={onCreateProject} />;
};

const NewProjectModalContent: React.FC<Omit<NewProjectModalProps, 'isOpen'>> = ({
  onClose,
  onCreateProject,
}) => {
  const [title, setTitle] = useState('');
  const [composer, setComposer] = useState('');
  const [template, setTemplate] = useState<EnsembleTemplateId>('satb');
  const [keyRoot, setKeyRoot] = useState<PitchClass>('C');
  const [keyMode, setKeyMode] = useState<'major' | 'minor'>('major');
  const [timeSignatureKey, setTimeSignatureKey] = useState('4/4');
  const [bpm, setBpm] = useState(96);
  const [measureCount, setMeasureCount] = useState(8);
  const [pickupBeats, setPickupBeats] = useState(0);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  const selectedTemplate =
    ENSEMBLE_TEMPLATES.find((t) => t.id === template) || ENSEMBLE_TEMPLATES[0];
  const selectedTs =
    TIME_SIGNATURES.find((ts) => ts.label === timeSignatureKey) || TIME_SIGNATURES[0];
  const safeBpm = Number.isFinite(bpm) ? Math.max(40, Math.min(240, Math.round(bpm))) : 96;
  const maxPickupBeats = Math.min(3, Math.max(1, selectedTs.beats - 1));
  const effectivePickupBeats = Math.min(pickupBeats, maxPickupBeats);
  const pickupOptions = Array.from({ length: maxPickupBeats + 1 }, (_, i) => i);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onCreateProject({
      title: title.trim() || 'Komposisi Baru',
      composer: composer.trim(),
      template,
      keyRoot,
      keyMode,
      timeSignature: { beats: selectedTs.beats, beatType: selectedTs.beatType },
      bpm: safeBpm,
      measureCount,
      pickupBeats: effectivePickupBeats,
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-[1px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="new-project-modal-title"
        className="w-full max-w-xl rounded-lg border border-[#DCD9D0] dark:border-[#2E2E36] bg-[#FAF9F6] dark:bg-[#1A1A1E] text-[#18181B] dark:text-[#F4F4F5] shadow-xl overflow-hidden"
      >
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#E7E4DC] dark:border-[#2C2C32]">
          <div>
            <h2
              id="new-project-modal-title"
              className="font-serif text-lg font-bold tracking-tight text-[#18181B] dark:text-[#F4F4F5]"
            >
              Buat Proyek Partitur Baru
            </h2>
            <p className="text-xs text-[#57534E] dark:text-[#A1A1AA] mt-0.5">
              Atur identitas karya, nada dasar, birama, dan susunan suara sebelum masuk ke editor.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup dialog buat proyek baru"
            className="p-1.5 rounded text-[#57534E] dark:text-[#A1A1AA] hover:text-[#18181B] dark:hover:text-[#F4F4F5] hover:bg-[#ECEAE3] dark:hover:bg-[#27272D] transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="px-6 py-5 space-y-5">
          {/* Title & Composer */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="new-project-title"
                className="block text-xs font-semibold text-[#44403C] dark:text-[#D4D4D8] mb-1.5"
              >
                Judul Partitur
              </label>
              <input
                id="new-project-title"
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Contoh: Himne Nusantara"
                maxLength={120}
                className="w-full px-3 py-2 text-sm rounded border border-[#D4D0C5] dark:border-[#32323A] bg-white dark:bg-[#121214] text-[#18181B] dark:text-[#F4F4F5] placeholder:text-[#78716C] dark:placeholder:text-[#71717A] focus:outline-none focus:border-[#1E4E79] dark:focus:border-[#60A5FA]"
              />
            </div>

            <div>
              <label
                htmlFor="new-project-composer"
                className="block text-xs font-semibold text-[#44403C] dark:text-[#D4D4D8] mb-1.5"
              >
                Komposer / Arranger <span className="font-normal text-[#78716C] dark:text-[#A1A1AA]">(opsional)</span>
              </label>
              <input
                id="new-project-composer"
                type="text"
                value={composer}
                onChange={(e) => setComposer(e.target.value)}
                placeholder="Nama pencipta atau penata suara"
                maxLength={100}
                className="w-full px-3 py-2 text-sm rounded border border-[#D4D0C5] dark:border-[#32323A] bg-white dark:bg-[#121214] text-[#18181B] dark:text-[#F4F4F5] placeholder:text-[#78716C] dark:placeholder:text-[#71717A] focus:outline-none focus:border-[#1E4E79] dark:focus:border-[#60A5FA]"
              />
            </div>
          </div>

          {/* Ensemble Template */}
          <div>
            <span
              id="new-project-template-label"
              className="block text-xs font-semibold text-[#44403C] dark:text-[#D4D4D8] mb-2"
            >
              Template Ansambel
            </span>
            <div
              role="radiogroup"
              aria-labelledby="new-project-template-label"
              className="grid grid-cols-2 sm:grid-cols-3 gap-2"
            >
              {ENSEMBLE_TEMPLATES.map((item) => {
                const isSelected = template === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    role="radio"
                    aria-checked={isSelected}
                    onClick={() => setTemplate(item.id)}
                    className={`text-left px-3 py-2 rounded border transition-colors cursor-pointer ${
                      isSelected
                        ? 'border-[#1E4E79] dark:border-[#60A5FA] bg-[#EDF3F8] dark:bg-[#1E293B]'
                        : 'border-[#DCD9D0] dark:border-[#2E2E36] bg-white dark:bg-[#121214] hover:border-[#A8A29E] dark:hover:border-[#52525B]'
                    }`}
                  >
                    <div className="flex items-baseline justify-between gap-1.5">
                      <span className="text-xs font-semibold text-[#18181B] dark:text-[#F4F4F5] truncate">
                        {item.label}
                      </span>
                      <span className="font-mono text-[10px] tabular-nums text-[#57534E] dark:text-[#A1A1AA] shrink-0">
                        {item.voiceCount}v
                      </span>
                    </div>
                    <p className="text-[11px] text-[#57534E] dark:text-[#A1A1AA] mt-0.5 truncate">
                      {item.description}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Key, Mode, Time Signature, Tempo */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div>
              <label
                htmlFor="new-project-key-root"
                className="block text-xs font-semibold text-[#44403C] dark:text-[#D4D4D8] mb-1.5"
              >
                Nada Dasar
              </label>
              <select
                id="new-project-key-root"
                value={keyRoot}
                onChange={(e) => setKeyRoot(e.target.value as PitchClass)}
                className="w-full px-2.5 py-2 text-xs font-mono rounded border border-[#D4D0C5] dark:border-[#32323A] bg-white dark:bg-[#121214] text-[#18181B] dark:text-[#F4F4F5] focus:outline-none focus:border-[#1E4E79] dark:focus:border-[#60A5FA]"
              >
                {PITCH_CLASS_NAMES.map((pc) => (
                  <option key={pc} value={pc}>
                    Do = {pc}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="new-project-key-mode"
                className="block text-xs font-semibold text-[#44403C] dark:text-[#D4D4D8] mb-1.5"
              >
                Mode
              </label>
              <select
                id="new-project-key-mode"
                value={keyMode}
                onChange={(e) => setKeyMode(e.target.value as 'major' | 'minor')}
                className="w-full px-2.5 py-2 text-xs rounded border border-[#D4D0C5] dark:border-[#32323A] bg-white dark:bg-[#121214] text-[#18181B] dark:text-[#F4F4F5] focus:outline-none focus:border-[#1E4E79] dark:focus:border-[#60A5FA]"
              >
                <option value="major">Mayor</option>
                <option value="minor">Minor</option>
              </select>
            </div>

            <div>
              <label
                htmlFor="new-project-time-signature"
                className="block text-xs font-semibold text-[#44403C] dark:text-[#D4D4D8] mb-1.5"
              >
                Birama
              </label>
              <select
                id="new-project-time-signature"
                value={timeSignatureKey}
                onChange={(e) => setTimeSignatureKey(e.target.value)}
                className="w-full px-2.5 py-2 text-xs font-mono tabular-nums rounded border border-[#D4D0C5] dark:border-[#32323A] bg-white dark:bg-[#121214] text-[#18181B] dark:text-[#F4F4F5] focus:outline-none focus:border-[#1E4E79] dark:focus:border-[#60A5FA]"
              >
                {TIME_SIGNATURES.map((ts) => (
                  <option key={ts.label} value={ts.label}>
                    {ts.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="new-project-bpm"
                className="block text-xs font-semibold text-[#44403C] dark:text-[#D4D4D8] mb-1.5"
              >
                Tempo (BPM)
              </label>
              <input
                id="new-project-bpm"
                type="number"
                min={40}
                max={240}
                value={bpm}
                onChange={(e) => setBpm(Number(e.target.value))}
                className="w-full px-2.5 py-2 text-xs font-mono tabular-nums rounded border border-[#D4D0C5] dark:border-[#32323A] bg-white dark:bg-[#121214] text-[#18181B] dark:text-[#F4F4F5] focus:outline-none focus:border-[#1E4E79] dark:focus:border-[#60A5FA]"
              />
            </div>
          </div>

          {/* Measure count & Anacrusis (Birama Gantung) */}
          <div className="space-y-3 pt-1">
            <div className="flex items-center justify-between gap-4">
              <div>
                <span
                  id="new-project-measures-label"
                  className="block text-xs font-semibold text-[#44403C] dark:text-[#D4D4D8]"
                >
                  Jumlah Birama Awal
                </span>
                <span className="text-[11px] text-[#57534E] dark:text-[#A1A1AA]">
                  Birama dapat ditambah atau dihapus kapan saja di editor.
                </span>
              </div>
              <div
                role="radiogroup"
                aria-labelledby="new-project-measures-label"
                className="flex items-center gap-1.5 shrink-0"
              >
                {MEASURE_PRESETS.map((count) => {
                  const isSelected = measureCount === count;
                  return (
                    <button
                      key={count}
                      type="button"
                      role="radio"
                      aria-checked={isSelected}
                      onClick={() => setMeasureCount(count)}
                      className={`px-3 py-1.5 text-xs font-mono tabular-nums rounded border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        isSelected
                          ? 'border-[#1E4E79] dark:border-[#60A5FA] bg-[#1E4E79] dark:bg-[#2563EB] text-white font-semibold'
                          : 'border-[#DCD9D0] dark:border-[#2E2E36] bg-white dark:bg-[#121214] text-[#44403C] dark:text-[#D4D4D8] hover:border-[#A8A29E] dark:hover:border-[#52525B]'
                      }`}
                    >
                      {count} birama
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex items-center justify-between gap-4">
              <div>
                <span
                  id="new-project-pickup-label"
                  className="block text-xs font-semibold text-[#44403C] dark:text-[#D4D4D8]"
                >
                  Birama Gantung (Anacrusis)
                </span>
                <span className="text-[11px] text-[#57534E] dark:text-[#A1A1AA]">
                  Ketukan pembuka tak penuh sebelum Birama 1 (lazim pada himne & koor).
                </span>
              </div>
              <div
                role="radiogroup"
                aria-labelledby="new-project-pickup-label"
                className="flex items-center gap-1.5 shrink-0"
              >
                {pickupOptions.map((beatsOpt) => {
                  const isSelected = effectivePickupBeats === beatsOpt;
                  const label = beatsOpt === 0 ? 'Tidak ada' : `${beatsOpt} ketuk`;
                  return (
                    <button
                      key={`pickup_${beatsOpt}`}
                      type="button"
                      role="radio"
                      aria-checked={isSelected}
                      onClick={() => setPickupBeats(beatsOpt)}
                      className={`px-2.5 py-1.5 text-xs font-mono tabular-nums rounded border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        isSelected
                          ? 'border-[#1E4E79] dark:border-[#60A5FA] bg-[#1E4E79] dark:bg-[#2563EB] text-white font-semibold'
                          : 'border-[#DCD9D0] dark:border-[#2E2E36] bg-white dark:bg-[#121214] text-[#44403C] dark:text-[#D4D4D8] hover:border-[#A8A29E] dark:hover:border-[#52525B]'
                      }`}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Live Summary + Actions */}
          <div className="pt-4 border-t border-[#E7E4DC] dark:border-[#2C2C32] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <p
              aria-live="polite"
              className="font-mono text-[11px] tabular-nums text-[#57534E] dark:text-[#A1A1AA]"
            >
              Do = {keyRoot} {keyMode === 'minor' ? 'Minor' : 'Mayor'} · {selectedTs.label} · {safeBpm} BPM · {selectedTemplate.voiceCount} suara · {measureCount} birama
              {effectivePickupBeats > 0 ? ` + Anacrusis ${effectivePickupBeats} ketuk` : ''}
            </p>

            <div className="flex items-center justify-end gap-2 shrink-0">
              <button
                type="button"
                onClick={onClose}
                className="px-3.5 py-2 text-xs font-medium rounded border border-[#D4D0C5] dark:border-[#32323A] text-[#44403C] dark:text-[#D4D4D8] hover:bg-[#ECEAE3] dark:hover:bg-[#27272D] transition-colors whitespace-nowrap shrink-0"
              >
                Batal
              </button>
              <button
                type="submit"
                className="flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded bg-[#18181B] dark:bg-[#F4F4F5] text-[#FAF9F6] dark:text-[#18181B] hover:bg-[#2E2D2B] dark:hover:bg-[#E4E4E7] transition-colors whitespace-nowrap shrink-0"
              >
                <FilePlus className="w-3.5 h-3.5" />
                <span>Buat & Buka Editor</span>
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
