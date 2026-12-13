import React, { useState } from 'react';
import { ChordItem, ScoreData } from '../types/music';
import {
  parseChordSymbol,
  generateVoicingSuggestions,
  PROGRESSION_PRESETS,
  degreesToChords,
  VoicingSuggestion,
} from '../utils/chordEngine';
import { audioEngine } from '../utils/audioSynth';
import { Volume2, Trash2, X } from 'lucide-react';

interface ChordHarmonicPanelProps {
  score: ScoreData;
  selectedChord: ChordItem | null;
  onUpdateChord: (chordId: string, updates: Partial<ChordItem>) => void;
  onDeleteChord: (chordId: string) => void;
  onAddChord: (measureIndex: number, beatOffset: number, symbol: string) => void;
  onApplyProgression: (chords: Array<{ measureIndex: number; beatOffset: number; symbol: string }>) => void;
  onClose?: () => void;
  embedded?: boolean;
}

export const ChordHarmonicPanel: React.FC<ChordHarmonicPanelProps> = ({
  score,
  selectedChord,
  onUpdateChord,
  onDeleteChord,
  onAddChord,
  onApplyProgression,
  onClose,
  embedded = false,
}) => {
  const { keyRoot } = score.metadata;
  const [inputSymbol, setInputSymbol] = useState(selectedChord?.symbol || 'C');
  const [selectedPresetId, setSelectedPresetId] = useState(PROGRESSION_PRESETS[0].id);
  const [prevChordKey, setPrevChordKey] = useState(`${selectedChord?.id ?? ''}:${selectedChord?.symbol ?? ''}`);

  // Sync when selected chord changes without cascading useEffect setState
  const currentChordKey = `${selectedChord?.id ?? ''}:${selectedChord?.symbol ?? ''}`;
  if (currentChordKey !== prevChordKey) {
    setPrevChordKey(currentChordKey);
    if (selectedChord) {
      setInputSymbol(selectedChord.symbol);
    }
  }

  const parsed = parseChordSymbol(inputSymbol, keyRoot);
  const voicings = parsed ? generateVoicingSuggestions(inputSymbol, keyRoot) : [];

  // Common chords in current key
  const commonDiatonicDegrees = ['I', 'ii', 'iii', 'IV', 'V', 'V7', 'vi'];
  const commonChordsInKey = degreesToChords(commonDiatonicDegrees, keyRoot);

  const handleApplySymbol = (sym: string) => {
    setInputSymbol(sym);
    if (selectedChord) {
      const p = parseChordSymbol(sym, keyRoot);
      onUpdateChord(selectedChord.id, {
        symbol: sym,
        notes: p?.midiNotes,
      });
      if (p?.midiNotes) {
        audioEngine.playChordPreview(p.midiNotes, 0.8);
      }
    }
  };

  const handleAuditionVoicing = (v: VoicingSuggestion) => {
    audioEngine.playChordPreview(v.midiNotes, 1.2);
  };

  const handleApplyVoicing = (v: VoicingSuggestion) => {
    if (selectedChord) {
      onUpdateChord(selectedChord.id, {
        notes: v.midiNotes,
      });
    }
    audioEngine.playChordPreview(v.midiNotes, 1.0);
  };

  const handleApplySelectedProgression = () => {
    const preset = PROGRESSION_PRESETS.find(p => p.id === selectedPresetId);
    if (!preset) return;

    const chordsList = degreesToChords(preset.degrees, keyRoot);
    const totalMeasures = score.tracks[0]?.measures.length || 8;

    const newChords: Array<{ measureIndex: number; beatOffset: number; symbol: string }> = [];
    for (let m = 0; m < totalMeasures; m++) {
      const sym = chordsList[m % chordsList.length];
      newChords.push({
        measureIndex: m,
        beatOffset: 0,
        symbol: sym,
      });
    }

    onApplyProgression(newChords);
  };

  return (
    <div className="bg-[#FAF9F6] dark:bg-[#1A1A1E] p-4 select-none flex flex-col gap-3.5 text-xs text-[#18181B] dark:text-[#F4F4F5] transition-colors">
      {/* Header */}
      <div className="flex items-center justify-between pb-2.5 border-b border-[#DCD9D0] dark:border-[#2C2C32]">
        <div>
          <h3 className="font-semibold text-[#18181B] dark:text-[#F4F4F5] text-xs tracking-tight">
            Panel Akor & Harmoni Paduan Suara
          </h3>
          <p className="text-[11px] text-[#78716C] dark:text-[#9CA3AF] mt-0.5">
            Tangga Nada:{' '}
            <strong className="text-[#18181B] dark:text-[#F4F4F5] font-mono">1 = {keyRoot}</strong>
          </p>
        </div>

        {onClose && !embedded && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup panel akor"
            className="p-1.5 rounded text-[#57534E] dark:text-[#A1A1AA] hover:text-[#18181B] dark:hover:text-[#F4F4F5] hover:bg-[#ECEAE3] dark:hover:bg-[#27272D] transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      <div
        className={
          embedded
            ? 'flex flex-col gap-4'
            : 'grid grid-cols-1 md:grid-cols-2 gap-5 md:divide-x md:divide-[#E4E1D9] dark:md:divide-[#2C2C32]'
        }
      >
        {/* Left Column: Real-Time Chord Input & Diatonic Pads */}
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <span className="font-semibold text-[#44403C] dark:text-[#D4D4D8]">
              {selectedChord ? (
                <span>
                  Sunting Akor (Birama {selectedChord.measureIndex + 1}, Ketuk {selectedChord.beatOffset + 1})
                </span>
              ) : (
                <span>Ketik Lambang Akor</span>
              )}
            </span>
            {selectedChord && (
              <button
                type="button"
                onClick={() => onDeleteChord(selectedChord.id)}
                className="flex items-center gap-1 text-[11px] text-[#B91C1C] dark:text-[#F87171] hover:text-[#991B1B] dark:hover:text-[#FCA5A5] font-medium cursor-pointer"
              >
                <Trash2 className="w-3 h-3" />
                <span>Hapus Akor</span>
              </button>
            )}
          </div>

          {/* Input text field & Play audition */}
          <div className="flex items-center gap-2">
            <input
              type="text"
              aria-label="Lambang akor"
              value={inputSymbol}
              onChange={(e) => handleApplySymbol(e.target.value)}
              placeholder="Contoh: C, G7, Am, Dm, C/E"
              className="flex-1 bg-white dark:bg-[#222227] border border-[#D6D3C9] dark:border-[#34343C] rounded px-3 py-1.5 font-mono font-bold text-sm text-[#18181B] dark:text-[#F4F4F5] placeholder:text-[#A8A29E] dark:placeholder:text-[#71717A] focus:outline-none focus:border-[#1E4E79] dark:focus:border-[#60A5FA]"
            />
            {parsed && (
              <button
                type="button"
                onClick={() => audioEngine.playChordPreview(parsed.midiNotes, 0.9)}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded bg-[#18181B] dark:bg-[#F4F4F5] hover:bg-[#2E2D2B] dark:hover:bg-[#E4E4E7] text-[#FAF9F6] dark:text-[#18181B] font-medium whitespace-nowrap transition-colors cursor-pointer"
                title="Dengarkan Akor Ini"
              >
                <Volume2 className="w-3.5 h-3.5" />
                <span>Tes</span>
              </button>
            )}
          </div>

          {/* Indonesian Harmonic Degree & Notes info */}
          {parsed && (
            <div className="py-1.5 border-y border-[#E7E4DC] dark:border-[#2C2C32] flex items-center justify-between text-[11px]">
              <div>
                <span className="text-[#78716C] dark:text-[#9CA3AF]">Tingkat Harmoni: </span>
                <span className="font-bold text-[#1E4E79] dark:text-[#60A5FA] font-mono">{parsed.romanNumeral}</span>
              </div>
              <div>
                <span className="text-[#78716C] dark:text-[#9CA3AF]">Nada Akor: </span>
                <span className="text-[#18181B] dark:text-[#F4F4F5] font-mono font-medium">
                  {parsed.root} {parsed.quality}
                  {parsed.bass ? ` / ${parsed.bass}` : ''}
                </span>
              </div>
            </div>
          )}

          {/* Quick Diatonic Chord Pads in Current Key */}
          <div>
            <span className="text-[11px] text-[#78716C] dark:text-[#9CA3AF] block mb-1.5">
              Akor Tangga Nada Dasar 1 = {keyRoot} (Klik untuk pasang):
            </span>
            <div className="grid grid-cols-4 gap-1.5">
              {commonChordsInKey.map((chordSym, i) => {
                const deg = commonDiatonicDegrees[i];
                return (
                  <button
                    key={`dia_${chordSym}_${i}`}
                    type="button"
                    onClick={() => handleApplySymbol(chordSym)}
                    className="py-1.5 px-2 rounded bg-white dark:bg-[#222227] hover:bg-[#F5F3EE] dark:hover:bg-[#2B2B32] border border-[#DCD9D0] dark:border-[#34343C] hover:border-[#B8B4A8] dark:hover:border-[#52525B] transition-colors flex flex-col items-center justify-center cursor-pointer"
                  >
                    <span className="font-bold text-[#18181B] dark:text-[#F4F4F5] text-xs font-mono">{chordSym}</span>
                    <span className="text-[10px] text-[#78716C] dark:text-[#9CA3AF] font-mono">{deg}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Right Column: Voicing Suggestions & Progression Generator */}
        <div className={embedded ? 'space-y-3 pt-3 border-t border-[#E4E1D9] dark:border-[#2C2C32]' : 'space-y-3 md:pl-5'}>
          <div className="text-[#44403C] dark:text-[#D4D4D8] font-semibold">
            Saran Voicing Harmoni (Distribusi Suara SATB)
          </div>

          {/* Voicings list */}
          <div className="max-h-36 overflow-y-auto bg-white dark:bg-[#161619] border border-[#DCD9D0] dark:border-[#2C2C32] rounded divide-y divide-[#ECEAE3] dark:divide-[#26262C]">
            {voicings.length === 0 ? (
              <p className="p-3 text-[11px] text-[#78716C] dark:text-[#9CA3AF] italic">
                Masukkan lambang akor yang valid di sebelah kiri.
              </p>
            ) : (
              voicings.map((v, idx) => (
                <div
                  key={`v_${idx}`}
                  className="px-2.5 py-2 flex items-center justify-between gap-2 hover:bg-[#FAF9F6] dark:hover:bg-[#222228] transition-colors"
                >
                  <div className="flex-1 min-w-0">
                    <span className="font-semibold text-[#18181B] dark:text-[#F4F4F5] block truncate text-[11px]">{v.name}</span>
                    <span className="text-[10px] text-[#78716C] dark:text-[#9CA3AF] block truncate">{v.description}</span>
                  </div>
                  <div className="flex items-center gap-1.5 flex-shrink-0">
                    <button
                      type="button"
                      onClick={() => handleAuditionVoicing(v)}
                      aria-label={`Dengarkan ${v.name}`}
                      className="p-1 rounded border border-[#DCD9D0] dark:border-[#34343C] bg-white dark:bg-[#222227] hover:bg-[#EFECE5] dark:hover:bg-[#2B2B32] text-[#1E4E79] dark:text-[#60A5FA] transition-colors cursor-pointer"
                      title="Dengarkan Suara Voicing Ini"
                    >
                      <Volume2 className="w-3.5 h-3.5" />
                    </button>
                    {selectedChord && (
                      <button
                        type="button"
                        onClick={() => handleApplyVoicing(v)}
                        className="px-2 py-1 rounded bg-[#1E4E79] hover:bg-[#173D60] dark:bg-[#2563EB] dark:hover:bg-[#1D4ED8] text-white text-[10px] font-medium transition-colors cursor-pointer"
                        title="Terapkan Voicing Ini"
                      >
                        Pilih
                      </button>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>

          {/* Harmonic Progression Generator */}
          <div className="pt-2.5 border-t border-[#E4E1D9] dark:border-[#2C2C32] space-y-2">
            <div className="text-[#44403C] dark:text-[#D4D4D8] font-semibold">
              Generator Progresi Akor Nusantara
            </div>

            <div className="flex items-center gap-2">
              <select
                aria-label="Pilih preset progresi akor"
                value={selectedPresetId}
                onChange={(e) => setSelectedPresetId(e.target.value)}
                className="flex-1 bg-white dark:bg-[#222227] text-[#18181B] dark:text-[#F4F4F5] border border-[#D6D3C9] dark:border-[#34343C] rounded px-2.5 py-1.5 text-[11px] focus:outline-none focus:border-[#1E4E79] dark:focus:border-[#60A5FA] cursor-pointer"
              >
                {PROGRESSION_PRESETS.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>

              <button
                type="button"
                onClick={handleApplySelectedProgression}
                className="px-3 py-1.5 rounded bg-[#18181B] dark:bg-[#F4F4F5] hover:bg-[#2E2D2B] dark:hover:bg-[#E4E4E7] text-[#FAF9F6] dark:text-[#18181B] font-medium text-[11px] transition-colors whitespace-nowrap cursor-pointer"
              >
                Terapkan ke Partitur
              </button>
            </div>

            {/* Description of current preset */}
            {(() => {
              const activePreset = PROGRESSION_PRESETS.find(p => p.id === selectedPresetId);
              if (!activePreset) return null;
              const generated = degreesToChords(activePreset.degrees, keyRoot);
              return (
                <div className="pt-1 space-y-1.5 text-[11px]">
                  <span className="text-[#78716C] dark:text-[#9CA3AF] block">{activePreset.description}</span>
                  <div className="flex flex-wrap gap-1.5">
                    {generated.map((c, i) => (
                      <span
                        key={`gen_${i}`}
                        className="bg-white dark:bg-[#222227] px-2 py-0.5 rounded border border-[#DCD9D0] dark:border-[#34343C] font-mono font-semibold text-[#1E4E79] dark:text-[#60A5FA] text-[11px]"
                      >
                        {c}
                      </span>
                    ))}
                  </div>
                </div>
              );
            })()}
          </div>
        </div>
      </div>
    </div>
  );
};
