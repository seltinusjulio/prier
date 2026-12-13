import React from 'react';
import {
  BarlineType,
  ChordItem,
  DynamicMarking,
  Measure,
  NoteItem,
  ScoreData,
  ScoreMetadata,
  SlurTieArticulation,
} from '../types/music';
import { MeasurePropertyUpdates } from './NotationToolbar';
import { ChordHarmonicPanel } from './ChordHarmonicPanel';
import { SlurTieInspector } from './SlurTieInspector';
import { X, Trash2, SlidersHorizontal, Music, Spline, FileText } from 'lucide-react';

export type InspectorTab = 'properties' | 'chords' | 'slurs' | 'info';

interface RightInspectorPanelProps {
  isOpen: boolean;
  activeTab: InspectorTab;
  onChangeTab: (tab: InspectorTab) => void;
  onClose: () => void;
  score: ScoreData;
  activeTrackName: string;
  selectedNote: NoteItem | null;
  selectedMeasureIndex: number | null;
  selectedMeasure: Measure | null;
  totalMeasures: number;
  onUpdateSelectedNote: (updated: Partial<NoteItem>) => void;
  onDeleteSelectedNote: () => void;
  onUpdateMeasureProperties: (measureIndex: number, updates: MeasurePropertyUpdates) => void;
  onDeleteMeasure: (measureIndex: number) => void;
  onUpdateMetadata: (patch: Partial<ScoreMetadata>) => void;
  // Chords
  selectedChord: ChordItem | null;
  onUpdateChord: (chordId: string, updates: Partial<ChordItem>) => void;
  onDeleteChord: (chordId: string) => void;
  onAddChord: (measureIndex: number, beatOffset: number, symbol: string) => void;
  onApplyProgression: (chords: Array<{ measureIndex: number; beatOffset: number; symbol: string }>) => void;
  // Slurs / Ties
  selectedSlurTie: SlurTieArticulation | null;
  onUpdateSlurTie: (slurTieId: string, updates: Partial<SlurTieArticulation>) => void;
  onDeleteSlurTie: (slurTieId: string) => void;
  onAddSlurTieFromSelectedNote: (type: 'slur' | 'tie') => void;
}

const DYNAMIC_OPTIONS: DynamicMarking[] = ['pp', 'p', 'mp', 'mf', 'f', 'ff', 'sfz'];

const BARLINE_OPTIONS: Array<{ type: BarlineType; label: string; title: string }> = [
  { type: 'single', label: '|', title: 'Garis Birama Tunggal' },
  { type: 'double', label: '||', title: 'Garis Birama Ganda' },
  { type: 'repeat-left', label: '||:', title: 'Tanda Ulang Buka (Mulai Pengulangan)' },
  { type: 'repeat-right', label: ':||', title: 'Tanda Ulang Tutup (Akhir Pengulangan)' },
  { type: 'final', label: '|]', title: 'Garis Akhir Partitur' },
];

const INSPECTOR_TABS: Array<{ id: InspectorTab; label: string; icon: React.FC<{ className?: string }> }> = [
  { id: 'properties', label: 'Properti', icon: SlidersHorizontal },
  { id: 'chords', label: 'Akor', icon: Music },
  { id: 'slurs', label: 'Busur', icon: Spline },
  { id: 'info', label: 'Info', icon: FileText },
];

export const RightInspectorPanel: React.FC<RightInspectorPanelProps> = ({
  isOpen,
  activeTab,
  onChangeTab,
  onClose,
  score,
  activeTrackName,
  selectedNote,
  selectedMeasureIndex,
  selectedMeasure,
  totalMeasures,
  onUpdateSelectedNote,
  onDeleteSelectedNote,
  onUpdateMeasureProperties,
  onDeleteMeasure,
  onUpdateMetadata,
  selectedChord,
  onUpdateChord,
  onDeleteChord,
  onAddChord,
  onApplyProgression,
  selectedSlurTie,
  onUpdateSlurTie,
  onDeleteSlurTie,
  onAddSlurTieFromSelectedNote,
}) => {
  if (!isOpen) return null;

  const { metadata } = score;
  const currentMeasureTimeSigValue = selectedMeasure?.timeSignature
    ? `${selectedMeasure.timeSignature.beats}/${selectedMeasure.timeSignature.beatType}`
    : '';

  return (
    <aside
      aria-label="Panel Inspektor Partitur"
      data-testid="right-inspector-panel"
      className="w-80 shrink-0 h-full flex flex-col bg-[#FAF9F6] dark:bg-[#1A1A1E] border-l border-[#DCD9D0] dark:border-[#2C2C32] text-[#18181B] dark:text-[#F4F4F5] select-none transition-colors overflow-hidden"
    >
      {/* Tab Header */}
      <div className="h-10 px-2 border-b border-[#DCD9D0] dark:border-[#2C2C32] bg-[#F5F3EE] dark:bg-[#161619] flex items-center justify-between gap-1 shrink-0">
        <div role="tablist" aria-label="Kategori Inspektor" className="flex items-center gap-0.5 flex-1 min-w-0">
          {INSPECTOR_TABS.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                id={`inspector-tab-${tab.id}`}
                aria-selected={isActive}
                aria-controls={`inspector-tabpanel-${tab.id}`}
                onClick={() => onChangeTab(tab.id)}
                className={`flex-1 flex items-center justify-center gap-1 px-2 py-1.5 rounded text-[11px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  isActive
                    ? 'bg-white dark:bg-[#27272F] text-[#18181B] dark:text-[#F4F4F5] font-semibold shadow-xs border border-[#DCD9D0] dark:border-[#34343C]'
                    : 'text-[#57534E] dark:text-[#A1A1AA] hover:text-[#18181B] dark:hover:text-[#F4F4F5] hover:bg-[#ECEAE3] dark:hover:bg-[#222228] border border-transparent'
                }`}
              >
                <Icon className="w-3 h-3 shrink-0" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="Tutup panel inspektor"
          title="Tutup Panel Inspektor (I / Esc)"
          className="p-1.5 rounded text-[#57534E] dark:text-[#A1A1AA] hover:text-[#18181B] dark:hover:text-[#F4F4F5] hover:bg-[#ECEAE3] dark:hover:bg-[#27272D] transition-colors shrink-0 cursor-pointer"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Scrollable Inspector Body */}
      <div className="flex-1 overflow-y-auto">
        {/* TAB 1: PROPERTI NOT & BIRAMA */}
        {activeTab === 'properties' && (
          <div
            role="tabpanel"
            id="inspector-tabpanel-properties"
            aria-labelledby="inspector-tab-properties"
            data-testid="pml-engraving-strip"
            className="p-4 space-y-5 text-xs"
          >
            {/* Section A: Selected Note Expressions */}
            <section className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-semibold text-[#18181B] dark:text-[#F4F4F5]">
                  Properti Not
                </h3>
                {selectedNote && (
                  <span className="font-mono text-[11px] text-[#1E4E79] dark:text-[#60A5FA] font-semibold">
                    {activeTrackName} · {selectedNote.isExtensionDot ? '.' : selectedNote.numeral}
                  </span>
                )}
              </div>

              {selectedNote ? (
                <div className="space-y-3.5">
                  <div>
                    <span className="block text-[11px] font-medium text-[#57534E] dark:text-[#A1A1AA] mb-1.5">
                      Dinamika
                    </span>
                    <div className="grid grid-cols-7 gap-1">
                      {DYNAMIC_OPTIONS.map((dyn) => {
                        const isActive = selectedNote.dynamic === dyn;
                        return (
                          <button
                            key={`dyn_${dyn}`}
                            type="button"
                            aria-pressed={isActive}
                            onClick={() =>
                              onUpdateSelectedNote({ dynamic: isActive ? undefined : dyn })
                            }
                            title={`Dinamika ${dyn}`}
                            className={`h-7 rounded border font-serif italic font-bold text-[11px] transition-colors cursor-pointer ${
                              isActive
                                ? 'bg-[#18181B] dark:bg-[#F4F4F5] text-white dark:text-[#18181B] border-[#18181B] dark:border-[#F4F4F5]'
                                : 'bg-white dark:bg-[#222227] text-[#44403C] dark:text-[#D4D4D8] border-[#D6D3C9] dark:border-[#34343C] hover:border-[#A8A29E] dark:hover:border-[#52525B]'
                            }`}
                          >
                            {dyn}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-medium text-[#57534E] dark:text-[#A1A1AA]">
                      Koma Napas
                    </span>
                    <button
                      type="button"
                      aria-pressed={Boolean(selectedNote.breathMark)}
                      onClick={() =>
                        onUpdateSelectedNote({ breathMark: selectedNote.breathMark ? undefined : true })
                      }
                      title="Tambah atau hapus koma napas (') di kanan atas nada"
                      className={`px-2.5 h-7 rounded border text-[11px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
                        selectedNote.breathMark
                          ? 'bg-[#18181B] dark:bg-[#F4F4F5] text-white dark:text-[#18181B] border-[#18181B] dark:border-[#F4F4F5]'
                          : 'bg-white dark:bg-[#222227] text-[#44403C] dark:text-[#D4D4D8] border-[#D6D3C9] dark:border-[#34343C] hover:border-[#A8A29E] dark:hover:border-[#52525B]'
                      }`}
                    >
                      &rsquo; Napas
                    </button>
                  </div>

                  <div className="pt-2 border-t border-[#E7E4DC] dark:border-[#2C2C32]">
                    <button
                      type="button"
                      onClick={onDeleteSelectedNote}
                      className="w-full flex items-center justify-center gap-1.5 px-3 py-1.5 rounded border border-[#FECACA] dark:border-[#7F1D1D] text-[#B91C1C] dark:text-[#F87171] hover:bg-[#FEE2E2] dark:hover:bg-[#3B1518] font-medium text-xs transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Hapus Not Terpilih</span>
                    </button>
                  </div>
                </div>
              ) : (
                <p className="text-[11px] text-[#78716C] dark:text-[#9CA3AF] leading-relaxed bg-white dark:bg-[#161619] border border-[#E4E1D9] dark:border-[#2C2C32] rounded p-3">
                  Klik salah satu not di partitur untuk mengatur dinamika (pp–sfz) atau koma napas.
                </p>
              )}
            </section>

            {/* Section B: Selected Measure Properties */}
            <section className="pt-4 border-t border-[#DCD9D0] dark:border-[#2C2C32] space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-semibold text-[#18181B] dark:text-[#F4F4F5]">
                  Properti Birama
                </h3>
                {selectedMeasure && (
                  <span className="font-mono tabular-nums text-[11px] text-[#57534E] dark:text-[#A1A1AA]">
                    Birama {selectedMeasure.measureNumber}
                  </span>
                )}
              </div>

              {selectedMeasure && selectedMeasureIndex !== null ? (
                <div className="space-y-3.5">
                  <div>
                    <span className="block text-[11px] font-medium text-[#57534E] dark:text-[#A1A1AA] mb-1.5">
                      Garis Birama & Pengulangan
                    </span>
                    <div className="grid grid-cols-5 gap-1">
                      {BARLINE_OPTIONS.map((opt) => {
                        const isActive = selectedMeasure.barlineType === opt.type;
                        return (
                          <button
                            key={`bar_${opt.type}`}
                            type="button"
                            aria-pressed={isActive}
                            title={opt.title}
                            onClick={() =>
                              onUpdateMeasureProperties(selectedMeasureIndex, { barlineType: opt.type })
                            }
                            className={`h-7 rounded border font-mono text-[11px] font-semibold transition-colors cursor-pointer ${
                              isActive
                                ? 'bg-[#1E4E79] dark:bg-[#2563EB] text-white border-[#1E4E79] dark:border-[#2563EB]'
                                : 'bg-white dark:bg-[#222227] text-[#44403C] dark:text-[#D4D4D8] border-[#D6D3C9] dark:border-[#34343C] hover:border-[#A8A29E] dark:hover:border-[#52525B]'
                            }`}
                          >
                            {opt.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="inspector-rehearsal-mark"
                      className="block text-[11px] font-medium text-[#57534E] dark:text-[#A1A1AA] mb-1"
                    >
                      Tanda Latihan (Rehearsal Mark)
                    </label>
                    <input
                      id="inspector-rehearsal-mark"
                      type="text"
                      maxLength={12}
                      placeholder="Contoh: A, B, Reff, Coda"
                      value={selectedMeasure.rehearsalMark || ''}
                      onChange={(e) => {
                        const trimmed = e.target.value.trim();
                        onUpdateMeasureProperties(selectedMeasureIndex, {
                          rehearsalMark: trimmed.length > 0 ? trimmed : undefined,
                        });
                      }}
                      className="w-full h-8 px-2.5 rounded border border-[#D6D3C9] dark:border-[#34343C] bg-white dark:bg-[#222227] text-[#18181B] dark:text-[#F4F4F5] text-xs focus:outline-none focus:border-[#1E4E79] dark:focus:border-[#60A5FA]"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="inspector-measure-timesig"
                      className="block text-[11px] font-medium text-[#57534E] dark:text-[#A1A1AA] mb-1"
                    >
                      Perubahan Sukat di Birama Ini
                    </label>
                    <select
                      id="inspector-measure-timesig"
                      value={currentMeasureTimeSigValue}
                      onChange={(e) => {
                        const val = e.target.value;
                        if (!val) {
                          onUpdateMeasureProperties(selectedMeasureIndex, { timeSignature: undefined });
                        } else {
                          const [b, bt] = val.split('/').map(Number);
                          onUpdateMeasureProperties(selectedMeasureIndex, {
                            timeSignature: { beats: b, beatType: bt },
                          });
                        }
                      }}
                      className="w-full h-8 px-2.5 rounded border border-[#D6D3C9] dark:border-[#34343C] bg-white dark:bg-[#222227] text-[#18181B] dark:text-[#F4F4F5] font-mono tabular-nums text-xs focus:outline-none focus:border-[#1E4E79] dark:focus:border-[#60A5FA]"
                    >
                      <option value="">Ikuti Lagu ({metadata.timeSignature.beats}/{metadata.timeSignature.beatType})</option>
                      <option value="2/4">2/4</option>
                      <option value="3/4">3/4</option>
                      <option value="4/4">4/4</option>
                      <option value="6/8">6/8</option>
                    </select>
                  </div>

                  <div className="pt-2 border-t border-[#E7E4DC] dark:border-[#2C2C32]">
                    <button
                      type="button"
                      disabled={totalMeasures <= 1}
                      onClick={() => onDeleteMeasure(selectedMeasureIndex)}
                      className="w-full flex items-center justify-center gap-1.5 px-3 py-1.5 rounded border border-[#FECACA] dark:border-[#7F1D1D] text-[#B91C1C] dark:text-[#F87171] hover:bg-[#FEE2E2] dark:hover:bg-[#3B1518] disabled:opacity-40 disabled:cursor-not-allowed font-medium text-xs transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Hapus Birama {selectedMeasure.measureNumber}</span>
                    </button>
                  </div>
                </div>
              ) : (
                <p className="text-[11px] text-[#78716C] dark:text-[#9CA3AF] leading-relaxed bg-white dark:bg-[#161619] border border-[#E4E1D9] dark:border-[#2C2C32] rounded p-3">
                  Klik nomor birama atau salah satu not untuk mengubah garis birama, tanda ulang, tanda latihan, sukat, atau menghapus birama.
                </p>
              )}
            </section>
          </div>
        )}

        {/* TAB 2: AKOR & HARMONI */}
        {activeTab === 'chords' && (
          <div
            role="tabpanel"
            id="inspector-tabpanel-chords"
            aria-labelledby="inspector-tab-chords"
          >
            <ChordHarmonicPanel
              score={score}
              selectedChord={selectedChord}
              onUpdateChord={onUpdateChord}
              onDeleteChord={onDeleteChord}
              onAddChord={onAddChord}
              onApplyProgression={onApplyProgression}
              embedded={true}
            />
          </div>
        )}

        {/* TAB 3: BUSUR LEGATO & PENGIKAT NADA */}
        {activeTab === 'slurs' && (
          <div
            role="tabpanel"
            id="inspector-tabpanel-slurs"
            aria-labelledby="inspector-tab-slurs"
          >
            <SlurTieInspector
              score={score}
              selectedSlurTie={selectedSlurTie}
              onUpdateSlurTie={onUpdateSlurTie}
              onDeleteSlurTie={onDeleteSlurTie}
              onAddSlurTieFromSelectedNote={onAddSlurTieFromSelectedNote}
              selectedNote={selectedNote}
              embedded={true}
            />
          </div>
        )}

        {/* TAB 4: INFO & METADATA PARTITUR */}
        {activeTab === 'info' && (
          <div
            role="tabpanel"
            id="inspector-tabpanel-info"
            aria-labelledby="inspector-tab-info"
            className="p-4 space-y-3.5 text-xs"
          >
            <div>
              <h3 className="text-xs font-semibold text-[#18181B] dark:text-[#F4F4F5]">
                Identitas & Metadata Partitur
              </h3>
              <p className="text-[11px] text-[#78716C] dark:text-[#9CA3AF] mt-0.5">
                Perubahan langsung tampil di kepala lembar partitur dan ekspor PDF/SVG.
              </p>
            </div>

            <div className="space-y-3">
              <div>
                <label
                  htmlFor="meta-title"
                  className="block text-[11px] font-medium text-[#57534E] dark:text-[#A1A1AA] mb-1"
                >
                  Judul Karya
                </label>
                <input
                  id="meta-title"
                  type="text"
                  maxLength={120}
                  value={metadata.title}
                  onChange={(e) => onUpdateMetadata({ title: e.target.value })}
                  className="w-full h-8 px-2.5 rounded border border-[#D6D3C9] dark:border-[#34343C] bg-white dark:bg-[#222227] text-[#18181B] dark:text-[#F4F4F5] text-xs focus:outline-none focus:border-[#1E4E79] dark:focus:border-[#60A5FA]"
                />
              </div>

              <div>
                <label
                  htmlFor="meta-subtitle"
                  className="block text-[11px] font-medium text-[#57534E] dark:text-[#A1A1AA] mb-1"
                >
                  Subjudul / Keterangan
                </label>
                <input
                  id="meta-subtitle"
                  type="text"
                  maxLength={140}
                  placeholder="Contoh: Lagu Kebangsaan / Madah Bakti No. 231"
                  value={metadata.subtitle || ''}
                  onChange={(e) => onUpdateMetadata({ subtitle: e.target.value })}
                  className="w-full h-8 px-2.5 rounded border border-[#D6D3C9] dark:border-[#34343C] bg-white dark:bg-[#222227] text-[#18181B] dark:text-[#F4F4F5] text-xs focus:outline-none focus:border-[#1E4E79] dark:focus:border-[#60A5FA]"
                />
              </div>

              <div>
                <label
                  htmlFor="meta-composer"
                  className="block text-[11px] font-medium text-[#57534E] dark:text-[#A1A1AA] mb-1"
                >
                  Komposer / Pencipta Lagu
                </label>
                <input
                  id="meta-composer"
                  type="text"
                  maxLength={100}
                  placeholder="Nama pencipta lagu"
                  value={metadata.composer || ''}
                  onChange={(e) => onUpdateMetadata({ composer: e.target.value })}
                  className="w-full h-8 px-2.5 rounded border border-[#D6D3C9] dark:border-[#34343C] bg-white dark:bg-[#222227] text-[#18181B] dark:text-[#F4F4F5] text-xs focus:outline-none focus:border-[#1E4E79] dark:focus:border-[#60A5FA]"
                />
              </div>

              <div>
                <label
                  htmlFor="meta-arranger"
                  className="block text-[11px] font-medium text-[#57534E] dark:text-[#A1A1AA] mb-1"
                >
                  Arranger / Penata Suara
                </label>
                <input
                  id="meta-arranger"
                  type="text"
                  maxLength={100}
                  placeholder="Contoh: Arr. Paduan Suara SATB"
                  value={metadata.arranger || ''}
                  onChange={(e) => onUpdateMetadata({ arranger: e.target.value })}
                  className="w-full h-8 px-2.5 rounded border border-[#D6D3C9] dark:border-[#34343C] bg-white dark:bg-[#222227] text-[#18181B] dark:text-[#F4F4F5] text-xs focus:outline-none focus:border-[#1E4E79] dark:focus:border-[#60A5FA]"
                />
              </div>

              <div>
                <label
                  htmlFor="meta-lyricist"
                  className="block text-[11px] font-medium text-[#57534E] dark:text-[#A1A1AA] mb-1"
                >
                  Penulis Syair / Lirik
                </label>
                <input
                  id="meta-lyricist"
                  type="text"
                  maxLength={100}
                  placeholder="Opsional"
                  value={metadata.lyricist || ''}
                  onChange={(e) => onUpdateMetadata({ lyricist: e.target.value })}
                  className="w-full h-8 px-2.5 rounded border border-[#D6D3C9] dark:border-[#34343C] bg-white dark:bg-[#222227] text-[#18181B] dark:text-[#F4F4F5] text-xs focus:outline-none focus:border-[#1E4E79] dark:focus:border-[#60A5FA]"
                />
              </div>

              <div>
                <label
                  htmlFor="meta-tempo-marking"
                  className="block text-[11px] font-medium text-[#57534E] dark:text-[#A1A1AA] mb-1"
                >
                  Keterangan Tempo & Ekspresi
                </label>
                <input
                  id="meta-tempo-marking"
                  type="text"
                  maxLength={60}
                  placeholder="Contoh: Moderato, Con bravura, Andante"
                  value={metadata.tempoMarking || ''}
                  onChange={(e) => onUpdateMetadata({ tempoMarking: e.target.value })}
                  className="w-full h-8 px-2.5 rounded border border-[#D6D3C9] dark:border-[#34343C] bg-white dark:bg-[#222227] text-[#18181B] dark:text-[#F4F4F5] text-xs focus:outline-none focus:border-[#1E4E79] dark:focus:border-[#60A5FA]"
                />
              </div>
            </div>
          </div>
        )}
      </div>
    </aside>
  );
};
