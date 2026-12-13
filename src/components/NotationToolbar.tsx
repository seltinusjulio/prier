import React from 'react';
import {
  NoteItem,
  AccidentalType,
  VoiceTrack,
  BarlineType,
  DynamicMarking,
  Measure,
} from '../types/music';
import { audioEngine } from '../utils/audioSynth';
import { notAngkaToMidi } from '../utils/musicTheory';
import { Trash2, Edit3, Sliders, Music, Copy, Clipboard } from 'lucide-react';
import { PanelToggleButton } from './PanelToggleButton';

export interface MeasurePropertyUpdates {
  barlineType?: BarlineType;
  rehearsalMark?: string;
  timeSignature?: { beats: number; beatType: number };
}

interface NotationToolbarProps {
  selectedNote: NoteItem | null;
  onUpdateSelectedNote: (updated: Partial<NoteItem>) => void;
  onInsertNote: (numeral: 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7, octave: number, accidental: AccidentalType, duration: number) => void;
  onAddExtensionDot: () => void;
  onDeleteSelectedNote: () => void;
  onAddMeasure: () => void;
  onOpenLyricModal: () => void;
  onToggleChordPanel: () => void;
  onToggleSlurInspector: () => void;
  isChordPanelOpen: boolean;
  isSlurInspectorOpen: boolean;
  keyRoot: string;
  activeTrack: VoiceTrack;
  isCollapsed?: boolean;
  onToggleCollapse?: () => void;
  onCopy?: () => void;
  onPaste?: () => void;
  canCopy?: boolean;
  canPaste?: boolean;
  clipboardInfo?: string | null;
  selectedMeasureIndex?: number | null;
  selectedMeasure?: Measure | null;
  onUpdateMeasureProperties?: (measureIndex: number, updates: MeasurePropertyUpdates) => void;
  selectedNoteCount?: number;
  showInlineEngravingStrip?: boolean;
}

export const NotationToolbar: React.FC<NotationToolbarProps> = ({
  selectedNote,
  onUpdateSelectedNote,
  onInsertNote,
  onAddExtensionDot,
  onDeleteSelectedNote,
  onAddMeasure,
  onOpenLyricModal,
  onToggleChordPanel,
  onToggleSlurInspector,
  isChordPanelOpen,
  isSlurInspectorOpen,
  keyRoot,
  activeTrack,
  isCollapsed = false,
  onToggleCollapse,
  onCopy,
  onPaste,
  canCopy = false,
  canPaste = false,
  clipboardInfo = null,
  selectedMeasureIndex = null,
  selectedMeasure = null,
  onUpdateMeasureProperties,
  showInlineEngravingStrip = true,
}) => {
  const [currentOctave, setCurrentOctave] = React.useState<number>(0);
  const [currentAccidental, setCurrentAccidental] = React.useState<AccidentalType>('natural');
  const [currentDuration, setCurrentDuration] = React.useState<number>(1.0);

  const dynamicOptions: DynamicMarking[] = ['pp', 'p', 'mp', 'mf', 'f', 'ff', 'sfz'];
  const barlineOptions: Array<{ type: BarlineType; label: string; title: string }> = [
    { type: 'single', label: '|', title: 'Garis Birama Tunggal' },
    { type: 'double', label: '||', title: 'Garis Birama Ganda' },
    { type: 'repeat-left', label: '||:', title: 'Tanda Ulang Buka (Mulai Pengulangan)' },
    { type: 'repeat-right', label: ':||', title: 'Tanda Ulang Tutup (Akhir Pengulangan)' },
    { type: 'final', label: '|]', title: 'Garis Akhir Partitur' },
  ];

  const numerals: Array<{ num: 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7; solfege: string }> = [
    { num: 1, solfege: 'do' },
    { num: 2, solfege: 're' },
    { num: 3, solfege: 'mi' },
    { num: 4, solfege: 'fa' },
    { num: 5, solfege: 'sol' },
    { num: 6, solfege: 'la' },
    { num: 7, solfege: 'si' },
    { num: 0, solfege: 'diam' },
  ];

  const durations = [
    { dur: 1.0, label: '1 Ketuk (1/4)' },
    { dur: 0.5, label: '1/2 Ketuk (1/8)' },
    { dur: 0.25, label: '1/4 Ketuk (1/16)' },
    { dur: 2.0, label: '2 Ketuk (1/2)' },
    { dur: 3.0, label: '3 Ketuk' },
    { dur: 4.0, label: '4 Ketuk (1/1)' },
  ];

  const handleNumeralClick = (num: 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7) => {
    if (selectedNote) {
      const midi = num === 0 ? 0 : notAngkaToMidi(num, selectedNote.octave, selectedNote.accidental, keyRoot as any);
      onUpdateSelectedNote({
        numeral: num,
        midiPitch: midi,
        isExtensionDot: false,
      });
      if (midi > 0) {
        audioEngine.playNotePreview(midi, 0.35, activeTrack.id as any);
      }
    } else {
      const midi = num === 0 ? 0 : notAngkaToMidi(num, currentOctave, currentAccidental, keyRoot as any);
      onInsertNote(num, currentOctave, currentAccidental, currentDuration);
      if (midi > 0) {
        audioEngine.playNotePreview(midi, 0.35, activeTrack.id as any);
      }
    }
  };

  const handleOctaveChange = (oct: number) => {
    setCurrentOctave(oct);
    if (selectedNote && selectedNote.numeral !== 0) {
      const midi = notAngkaToMidi(selectedNote.numeral, oct, selectedNote.accidental, keyRoot as any);
      onUpdateSelectedNote({ octave: oct, midiPitch: midi });
      audioEngine.playNotePreview(midi, 0.35, activeTrack.id as any);
    }
  };

  const handleAccidentalChange = (acc: AccidentalType) => {
    setCurrentAccidental(acc);
    if (selectedNote && selectedNote.numeral !== 0) {
      const midi = notAngkaToMidi(selectedNote.numeral, selectedNote.octave, acc, keyRoot as any);
      onUpdateSelectedNote({ accidental: acc, midiPitch: midi });
      audioEngine.playNotePreview(midi, 0.35, activeTrack.id as any);
    }
  };

  const handleDurationChange = (dur: number) => {
    setCurrentDuration(dur);
    if (selectedNote) {
      onUpdateSelectedNote({ duration: dur });
    }
  };

  const activeOctave = selectedNote ? selectedNote.octave : currentOctave;
  const activeAccidental = selectedNote ? selectedNote.accidental : currentAccidental;
  const activeDuration = selectedNote ? selectedNote.duration : currentDuration;

  if (isCollapsed) {
    return (
      <div className="bg-[#EFECE5] dark:bg-[#19191D] border-b border-[#DCD9D0] dark:border-[#2C2C32] px-5 py-1.5 flex items-center justify-between text-xs select-none shrink-0 transition-colors">
        <div className="flex items-center gap-3">
          {onToggleCollapse && (
            <PanelToggleButton
              direction="vertical"
              mode="expand"
              onClick={onToggleCollapse}
              label="Buka Palet Sunting"
              title="Buka Palet Sunting Not Angka Penuh"
            />
          )}

          <div className="flex items-center gap-2 text-[#57534E] dark:text-[#A1A1AA] text-xs">
            <span>Jalur:</span>
            <span className="font-semibold text-[#18181B] dark:text-[#F4F4F5]">{activeTrack.name}</span>
            <span className="text-[#A8A29E] dark:text-[#52525B]" aria-hidden="true">·</span>
            {selectedNote ? (
              <span className="text-[#44403C] dark:text-[#D4D4D8] flex items-center gap-1.5">
                <span>Not Terpilih:</span>
                <span className="text-[#1E4E79] dark:text-[#60A5FA] font-bold font-mono">
                  {selectedNote.isExtensionDot ? '.' : selectedNote.numeral}
                  {selectedNote.accidental === 'sharp' ? '̸' : selectedNote.accidental === 'flat' ? '\\' : ''}
                </span>
                <span className="text-[#78716C] dark:text-[#9CA3AF] text-[11px]">
                  ({selectedNote.octave > 0 ? `+${selectedNote.octave} okt` : selectedNote.octave < 0 ? `${selectedNote.octave} okt` : 'okt biasa'}, {selectedNote.duration} ketuk)
                </span>
              </span>
            ) : (
              <span className="text-[#78716C] dark:text-[#9CA3AF] hidden sm:inline">Papan ketik aktif: tekan tombol 1–7 untuk memasukkan nada</span>
            )}
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          {onCopy && (
            <button
              type="button"
              onClick={onCopy}
              disabled={!canCopy}
              className="flex items-center gap-1 px-2 py-1 rounded hover:bg-[#E2DFD7] dark:hover:bg-[#27272D] disabled:opacity-35 disabled:cursor-not-allowed text-[#44403C] dark:text-[#D4D4D8] text-xs transition-colors whitespace-nowrap"
              title="Salin Not atau Birama Terpilih (Ctrl+C)"
            >
              <Copy className="w-3 h-3" />
              <span>Salin</span>
            </button>
          )}
          {onPaste && (
            <button
              type="button"
              onClick={onPaste}
              disabled={!canPaste}
              className="flex items-center gap-1 px-2 py-1 rounded hover:bg-[#E2DFD7] dark:hover:bg-[#27272D] disabled:opacity-35 disabled:cursor-not-allowed text-[#44403C] dark:text-[#D4D4D8] text-xs transition-colors whitespace-nowrap"
              title="Tempelkan Not atau Birama (Ctrl+V)"
            >
              <Clipboard className="w-3 h-3" />
              <span>Tempel</span>
            </button>
          )}
          {clipboardInfo && (
            <span className="text-[11px] text-[#57534E] dark:text-[#A1A1AA] font-mono hidden sm:inline px-1">
              {clipboardInfo}
            </span>
          )}

          <span className="h-3.5 w-px bg-[#D6D3C9] dark:bg-[#2C2C32] mx-0.5" aria-hidden="true" />

          <button
            type="button"
            onClick={onToggleChordPanel}
            className={`flex items-center gap-1 px-2.5 py-1 rounded text-xs transition-colors whitespace-nowrap ${
              isChordPanelOpen
                ? 'bg-[#18181B] dark:bg-[#F4F4F5] text-white dark:text-[#18181B] font-medium'
                : 'text-[#44403C] dark:text-[#D4D4D8] hover:bg-[#E2DFD7] dark:hover:bg-[#27272D]'
            }`}
            title="Panel Akor & Harmoni (K)"
          >
            <Music className="w-3 h-3" />
            <span>Akor</span>
          </button>
          <button
            type="button"
            onClick={onToggleSlurInspector}
            className={`flex items-center gap-1 px-2.5 py-1 rounded text-xs transition-colors whitespace-nowrap ${
              isSlurInspectorOpen
                ? 'bg-[#18181B] dark:bg-[#F4F4F5] text-white dark:text-[#18181B] font-medium'
                : 'text-[#44403C] dark:text-[#D4D4D8] hover:bg-[#E2DFD7] dark:hover:bg-[#27272D]'
            }`}
            title="Panel Busur Legato"
          >
            <Sliders className="w-3 h-3" />
            <span>Busur</span>
          </button>
          <button
            type="button"
            onClick={onOpenLyricModal}
            className="flex items-center gap-1 px-2.5 py-1 rounded bg-white dark:bg-[#222227] border border-[#D6D3C9] dark:border-[#34343C] hover:border-[#A8A29E] dark:hover:border-[#52525B] text-[#18181B] dark:text-[#F4F4F5] font-medium text-xs transition-colors whitespace-nowrap"
            title="Mesin Suku Kata Lirik (L)"
          >
            <Edit3 className="w-3 h-3" />
            <span>Lirik</span>
          </button>
        </div>
      </div>
    );
  }

  const showContextualStrip =
    showInlineEngravingStrip &&
    (Boolean(selectedNote) ||
      Boolean(selectedMeasure && selectedMeasureIndex !== null && onUpdateMeasureProperties));

  const currentMeasureTimeSigValue = selectedMeasure?.timeSignature
    ? `${selectedMeasure.timeSignature.beats}/${selectedMeasure.timeSignature.beatType}`
    : '';

  return (
    <div className="bg-[#EFECE5] dark:bg-[#19191D] border-b border-[#DCD9D0] dark:border-[#2C2C32] select-none shrink-0 transition-colors">
      <div className="px-4 h-10 flex flex-nowrap items-center justify-between gap-2 text-xs overflow-x-auto">
      {/* Group 1: Numerals 1 to 7 and 0 */}
      <div className="flex items-center gap-0.5 shrink-0">
        <span className="text-[11px] font-medium text-[#78716C] dark:text-[#9CA3AF] mr-1 hidden 2xl:inline">Angka</span>
        {numerals.map(({ num, solfege }) => {
          const isSelected = selectedNote?.numeral === num && !selectedNote?.isExtensionDot;
          return (
            <button
              key={`num_${num}`}
              type="button"
              onClick={() => handleNumeralClick(num)}
              title={`${solfege.toUpperCase()} (${num === 0 ? 'Tanda Istirahat [0]' : `Nada ${solfege} [${num}]`})`}
              className={`w-[26px] h-7 flex items-center justify-center rounded border text-xs font-mono font-bold transition-colors cursor-pointer ${
                isSelected
                  ? 'bg-[#1E4E79] dark:bg-[#2563EB] text-white border-[#1E4E79] dark:border-[#2563EB]'
                  : num === 0
                  ? 'bg-white dark:bg-[#222227] text-[#78716C] dark:text-[#9CA3AF] border-[#D6D3C9] dark:border-[#34343C] hover:border-[#A8A29E] dark:hover:border-[#52525B] hover:text-[#18181B] dark:hover:text-[#F4F4F5]'
                  : 'bg-white dark:bg-[#222227] text-[#18181B] dark:text-[#F4F4F5] border-[#D6D3C9] dark:border-[#34343C] hover:border-[#A8A29E] dark:hover:border-[#52525B] hover:bg-[#FAF9F6] dark:hover:bg-[#2B2B32]'
              }`}
            >
              <span>{num}</span>
            </button>
          );
        })}

        {/* Extension Dot '.' button */}
        <button
          type="button"
          onClick={onAddExtensionDot}
          title="Titik Perpanjangan [.] (Tahan nada 1 ketuk lagi)"
          className={`px-2 h-7 flex items-center gap-1 rounded border font-bold transition-colors whitespace-nowrap cursor-pointer ${
            selectedNote?.isExtensionDot
              ? 'bg-[#1E4E79] dark:bg-[#2563EB] text-white border-[#1E4E79] dark:border-[#2563EB]'
              : 'bg-white dark:bg-[#222227] text-[#18181B] dark:text-[#F4F4F5] border-[#D6D3C9] dark:border-[#34343C] hover:border-[#A8A29E] dark:hover:border-[#52525B]'
          }`}
        >
          <span className="text-base leading-none font-mono">.</span>
          <span className={`text-[10px] font-medium hidden 2xl:inline ${selectedNote?.isExtensionDot ? 'text-white/80' : 'text-[#78716C] dark:text-[#9CA3AF]'}`}>Tahan</span>
        </button>
      </div>

      <span className="h-4 w-px bg-[#D6D3C9] dark:bg-[#2C2C32] shrink-0" aria-hidden="true" />

      {/* Group 2: Octave Dots (+2, +1, 0, -1, -2) */}
      <div className="flex items-center gap-0.5 shrink-0">
        <span className="text-[11px] font-medium text-[#78716C] dark:text-[#9CA3AF] mr-1 hidden 2xl:inline">Oktaf</span>
        {[
          { oct: 2, label: '1̈', shortOct: '+2', title: '2 Oktaf Atas [↑↑]' },
          { oct: 1, label: '1̇', shortOct: '+1', title: '1 Oktaf Atas [↑]' },
          { oct: 0, label: '1', shortOct: '0', title: 'Oktaf Tengah (Biasa)' },
          { oct: -1, label: '1̣', shortOct: '-1', title: '1 Oktaf Bawah [↓]' },
          { oct: -2, label: '1̤', shortOct: '-2', title: '2 Oktaf Bawah [↓↓]' },
        ].map((item) => (
          <button
            key={`oct_${item.oct}`}
            type="button"
            onClick={() => handleOctaveChange(item.oct)}
            className={`px-1.5 h-7 rounded border text-[11px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
              activeOctave === item.oct
                ? 'bg-[#18181B] dark:bg-[#F4F4F5] text-white dark:text-[#18181B] border-[#18181B] dark:border-[#F4F4F5] font-semibold'
                : 'bg-white dark:bg-[#222227] text-[#44403C] dark:text-[#D4D4D8] border-[#D6D3C9] dark:border-[#34343C] hover:border-[#A8A29E] dark:hover:border-[#52525B] hover:text-[#18181B] dark:hover:text-[#F4F4F5]'
            }`}
            title={item.title}
          >
            <span>{item.label}</span>
            <span className="text-[10px] opacity-75 ml-0.5 hidden xl:inline">({item.shortOct})</span>
          </button>
        ))}
      </div>

      <span className="h-4 w-px bg-[#D6D3C9] dark:bg-[#2C2C32] shrink-0" aria-hidden="true" />

      {/* Group 3: Chromatic Slashes */}
      <div className="flex items-center gap-0.5 shrink-0">
        <span className="text-[11px] font-medium text-[#78716C] dark:text-[#9CA3AF] mr-1 hidden 2xl:inline">Kromatis</span>
        <button
          type="button"
          onClick={() => handleAccidentalChange('natural')}
          className={`px-1.5 h-7 rounded border text-[11px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
            activeAccidental === 'natural'
              ? 'bg-[#18181B] dark:bg-[#F4F4F5] text-white dark:text-[#18181B] border-[#18181B] dark:border-[#F4F4F5] font-semibold'
              : 'bg-white dark:bg-[#222227] text-[#44403C] dark:text-[#D4D4D8] border-[#D6D3C9] dark:border-[#34343C] hover:border-[#A8A29E] dark:hover:border-[#52525B]'
          }`}
          title="Nada Asli [Alt+0]"
        >
          Asli
        </button>
        <button
          type="button"
          onClick={() => handleAccidentalChange('sharp')}
          className={`px-1.5 h-7 rounded border text-[11px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
            activeAccidental === 'sharp'
              ? 'bg-[#18181B] dark:bg-[#F4F4F5] text-white dark:text-[#18181B] border-[#18181B] dark:border-[#F4F4F5] font-semibold'
              : 'bg-white dark:bg-[#222227] text-[#44403C] dark:text-[#D4D4D8] border-[#D6D3C9] dark:border-[#34343C] hover:border-[#A8A29E] dark:hover:border-[#52525B]'
          }`}
          title="Coret Naik / Kres [Alt+↑]: Di, Ri, Fi, Sel, Le"
        >
          1̸ <span className="hidden 2xl:inline">(Kres)</span>
        </button>
        <button
          type="button"
          onClick={() => handleAccidentalChange('flat')}
          className={`px-1.5 h-7 rounded border text-[11px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
            activeAccidental === 'flat'
              ? 'bg-[#18181B] dark:bg-[#F4F4F5] text-white dark:text-[#18181B] border-[#18181B] dark:border-[#F4F4F5] font-semibold'
              : 'bg-white dark:bg-[#222227] text-[#44403C] dark:text-[#D4D4D8] border-[#D6D3C9] dark:border-[#34343C] hover:border-[#A8A29E] dark:hover:border-[#52525B]'
          }`}
          title="Coret Turun / Mol [Alt+↓]: Sa, Ma, Ra"
        >
          7\ <span className="hidden 2xl:inline">(Mol)</span>
        </button>
      </div>

      <span className="h-4 w-px bg-[#D6D3C9] dark:bg-[#2C2C32] shrink-0" aria-hidden="true" />

      {/* Group 4: Duration / Nilai Ketukan */}
      <div className="flex items-center gap-0.5 shrink-0">
        <span className="text-[11px] font-medium text-[#78716C] dark:text-[#9CA3AF] mr-1 hidden 2xl:inline">Nilai</span>
        {durations.slice(0, 4).map(({ dur, label }) => (
          <button
            key={`dur_${dur}`}
            type="button"
            onClick={() => handleDurationChange(dur)}
            className={`px-1.5 h-7 rounded border text-[11px] font-mono transition-colors whitespace-nowrap cursor-pointer ${
              activeDuration === dur
                ? 'bg-[#18181B] dark:bg-[#F4F4F5] text-white dark:text-[#18181B] border-[#18181B] dark:border-[#F4F4F5] font-semibold'
                : 'bg-white dark:bg-[#222227] text-[#44403C] dark:text-[#D4D4D8] border-[#D6D3C9] dark:border-[#34343C] hover:border-[#A8A29E] dark:hover:border-[#52525B]'
            }`}
            title={`${label} [${dur === 1.0 ? 'Q' : dur === 0.5 ? 'E' : dur === 0.25 ? 'S' : 'H'}]`}
          >
            {label.split(' ')[0]}k
          </button>
        ))}
      </div>

      <span className="h-4 w-px bg-[#D6D3C9] dark:bg-[#2C2C32] shrink-0" aria-hidden="true" />

      {/* Group 5: Action buttons (Unified Monochrome Engraving Tools) */}
      <div className="flex items-center gap-1 shrink-0">
        {onCopy && (
          <button
            type="button"
            onClick={onCopy}
            disabled={!canCopy}
            className="flex items-center gap-1 px-1.5 h-7 rounded hover:bg-[#E2DFD7] dark:hover:bg-[#27272D] disabled:opacity-35 disabled:cursor-not-allowed text-[#44403C] dark:text-[#D4D4D8] font-medium text-xs transition-colors whitespace-nowrap cursor-pointer"
            title="Salin Not Terpilih atau Birama Terpilih (Ctrl+C)"
          >
            <Copy className="w-3 h-3" />
            <span className="hidden 2xl:inline">Salin</span>
          </button>
        )}

        {onPaste && (
          <button
            type="button"
            onClick={onPaste}
            disabled={!canPaste}
            className="flex items-center gap-1 px-1.5 h-7 rounded hover:bg-[#E2DFD7] dark:hover:bg-[#27272D] disabled:opacity-35 disabled:cursor-not-allowed text-[#44403C] dark:text-[#D4D4D8] font-medium text-xs transition-colors whitespace-nowrap cursor-pointer"
            title="Tempelkan Not atau Birama dari Papan Klip (Ctrl+V)"
          >
            <Clipboard className="w-3 h-3" />
            <span className="hidden 2xl:inline">Tempel</span>
          </button>
        )}

        {clipboardInfo && (
          <span className="text-[11px] text-[#57534E] dark:text-[#A1A1AA] font-mono hidden 2xl:inline px-1">
            {clipboardInfo}
          </span>
        )}

        <span className="h-4 w-px bg-[#D6D3C9] dark:bg-[#2C2C32]" aria-hidden="true" />

        <button
          type="button"
          onClick={onToggleChordPanel}
          aria-pressed={isChordPanelOpen}
          className={`flex items-center gap-1 px-2 h-7 rounded font-medium text-xs transition-colors whitespace-nowrap cursor-pointer ${
            isChordPanelOpen
              ? 'bg-[#18181B] dark:bg-[#F4F4F5] text-white dark:text-[#18181B]'
              : 'text-[#44403C] dark:text-[#D4D4D8] hover:text-[#18181B] dark:hover:text-[#F4F4F5] hover:bg-[#E2DFD7] dark:hover:bg-[#27272D]'
          }`}
          title="Panel Input Akor Harmoni [K]"
        >
          <Music className="w-3 h-3" />
          <span>Akor</span>
        </button>

        <button
          type="button"
          onClick={onToggleSlurInspector}
          aria-pressed={isSlurInspectorOpen}
          className={`flex items-center gap-1 px-2 h-7 rounded font-medium text-xs transition-colors whitespace-nowrap cursor-pointer ${
            isSlurInspectorOpen
              ? 'bg-[#18181B] dark:bg-[#F4F4F5] text-white dark:text-[#18181B]'
              : 'text-[#44403C] dark:text-[#D4D4D8] hover:text-[#18181B] dark:hover:text-[#F4F4F5] hover:bg-[#E2DFD7] dark:hover:bg-[#27272D]'
          }`}
          title="Panel Busur Legato & Pengikat Nada"
        >
          <Sliders className="w-3 h-3" />
          <span>Busur</span>
        </button>

        <button
          type="button"
          onClick={onOpenLyricModal}
          className="flex items-center gap-1 px-2 h-7 rounded bg-white dark:bg-[#222227] border border-[#D6D3C9] dark:border-[#34343C] hover:border-[#A8A29E] dark:hover:border-[#52525B] text-[#18181B] dark:text-[#F4F4F5] font-medium text-xs transition-colors whitespace-nowrap cursor-pointer"
          title="Mesin Suku Kata Lirik Otomatis [L]"
        >
          <Edit3 className="w-3 h-3 text-[#57534E] dark:text-[#A1A1AA]" />
          <span>Lirik</span>
        </button>

        <button
          type="button"
          onClick={onAddMeasure}
          className="flex items-center gap-1 px-2 h-7 rounded text-[#44403C] dark:text-[#D4D4D8] hover:text-[#18181B] dark:hover:text-[#F4F4F5] hover:bg-[#E2DFD7] dark:hover:bg-[#27272D] font-medium text-xs transition-colors whitespace-nowrap cursor-pointer"
          title="Tambah 1 Birama Baru ke Semua Jalur [M]"
        >
          <span>+ Birama</span>
        </button>

        {selectedNote && (
          <button
            type="button"
            onClick={onDeleteSelectedNote}
            className="flex items-center gap-1 px-2 h-7 rounded text-[#B91C1C] dark:text-[#F87171] hover:bg-[#FEE2E2] dark:hover:bg-[#3B1518] font-medium text-xs transition-colors whitespace-nowrap cursor-pointer"
            title="Hapus Not Terpilih [Del / Backspace]"
          >
            <Trash2 className="w-3 h-3" />
            <span>Hapus</span>
          </button>
        )}

        {onToggleCollapse && (
          <PanelToggleButton
            direction="vertical"
            mode="collapse"
            onClick={onToggleCollapse}
            title="Sembunyikan / Lipat Palet Sunting"
            ariaLabel="Lipat Palet Sunting"
            className="ml-0.5"
          />
        )}
      </div>
      </div>

      {/* Contextual PML Engraving Strip (Note Expressions + Measure Barlines/Rehearsal/TimeSig) */}
      {showContextualStrip && (
        <div
          data-testid="pml-engraving-strip"
          className="px-5 py-1.5 border-t border-[#DCD9D0]/80 dark:border-[#2C2C32] bg-[#F5F3EE] dark:bg-[#151519] flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs"
        >
          {selectedNote && (
            <div className="flex items-center gap-1.5">
              <span className="text-[11px] font-medium text-[#78716C] dark:text-[#9CA3AF]">
                Dinamika
              </span>
              <div className="flex items-center gap-0.5">
                {dynamicOptions.map((dyn) => {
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
                      className={`px-1.5 h-6 rounded border font-serif italic font-bold text-[11px] transition-colors whitespace-nowrap cursor-pointer ${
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

              <span className="h-3.5 w-px bg-[#D6D3C9] dark:bg-[#2C2C32] mx-1" aria-hidden="true" />

              <button
                type="button"
                aria-pressed={Boolean(selectedNote.breathMark)}
                onClick={() =>
                  onUpdateSelectedNote({ breathMark: selectedNote.breathMark ? undefined : true })
                }
                title="Tambah atau hapus koma napas (') di kanan atas nada"
                className={`px-2 h-6 rounded border text-[11px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  selectedNote.breathMark
                    ? 'bg-[#18181B] dark:bg-[#F4F4F5] text-white dark:text-[#18181B] border-[#18181B] dark:border-[#F4F4F5]'
                    : 'bg-white dark:bg-[#222227] text-[#44403C] dark:text-[#D4D4D8] border-[#D6D3C9] dark:border-[#34343C] hover:border-[#A8A29E] dark:hover:border-[#52525B]'
                }`}
              >
                &rsquo; Napas
              </button>
            </div>
          )}

          {selectedMeasure && selectedMeasureIndex !== null && onUpdateMeasureProperties && (
            <>
              {selectedNote && (
                <span className="h-4 w-px bg-[#D6D3C9] dark:bg-[#2C2C32] hidden md:block" aria-hidden="true" />
              )}
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[11px] font-mono tabular-nums font-semibold text-[#57534E] dark:text-[#A1A1AA]">
                  Birama {selectedMeasure.measureNumber}
                </span>

                <div className="flex items-center gap-0.5">
                  <span className="text-[11px] text-[#78716C] dark:text-[#9CA3AF] mr-1">Garis</span>
                  {barlineOptions.map((opt) => {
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
                        className={`px-1.5 h-6 rounded border font-mono text-[11px] font-semibold transition-colors whitespace-nowrap cursor-pointer ${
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

                <div className="flex items-center gap-1">
                  <label
                    htmlFor="pml-rehearsal-mark-input"
                    className="text-[11px] text-[#78716C] dark:text-[#9CA3AF] whitespace-nowrap"
                  >
                    Tanda Latihan
                  </label>
                  <input
                    id="pml-rehearsal-mark-input"
                    type="text"
                    maxLength={12}
                    placeholder="A / Reff"
                    value={selectedMeasure.rehearsalMark || ''}
                    onChange={(e) => {
                      const trimmed = e.target.value.trim();
                      onUpdateMeasureProperties(selectedMeasureIndex, {
                        rehearsalMark: trimmed.length > 0 ? trimmed : undefined,
                      });
                    }}
                    className="w-20 h-6 px-2 rounded border border-[#D6D3C9] dark:border-[#34343C] bg-white dark:bg-[#222227] text-[#18181B] dark:text-[#F4F4F5] text-[11px] focus:outline-none focus:border-[#1E4E79] dark:focus:border-[#60A5FA]"
                  />
                </div>

                <div className="flex items-center gap-1">
                  <label
                    htmlFor="pml-measure-timesig-select"
                    className="text-[11px] text-[#78716C] dark:text-[#9CA3AF] whitespace-nowrap"
                  >
                    Sukat
                  </label>
                  <select
                    id="pml-measure-timesig-select"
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
                    className="h-6 px-1.5 rounded border border-[#D6D3C9] dark:border-[#34343C] bg-white dark:bg-[#222227] text-[#18181B] dark:text-[#F4F4F5] font-mono tabular-nums text-[11px] focus:outline-none focus:border-[#1E4E79] dark:focus:border-[#60A5FA]"
                  >
                    <option value="">Ikuti Lagu</option>
                    <option value="2/4">2/4</option>
                    <option value="3/4">3/4</option>
                    <option value="4/4">4/4</option>
                    <option value="6/8">6/8</option>
                  </select>
                </div>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
};
