import React, { useState } from 'react';
import { Home, Upload, Download, FilePlus, Undo2, Redo2, ArrowRightLeft, Keyboard, Palette, Moon, Sun, Pencil, PanelRight } from 'lucide-react';
import { PanelToggleButton } from './PanelToggleButton';
import type { UiTheme } from '../utils/themeStorage';

interface HeaderNavProps {
  scoreTitle: string;
  scoreMetaSummary?: string;
  onRenameTitle?: (nextTitle: string) => void;
  onGoHome?: () => void;
  onNewScore: () => void;
  onImportMusicXmlClick: () => void;
  onOpenExportModal: () => void;
  fileInputRef: React.RefObject<HTMLInputElement | null>;
  onFileUpload: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onUndo: () => void;
  onRedo: () => void;
  canUndo: boolean;
  canRedo: boolean;
  onOpenTransposeModal: () => void;
  onOpenShortcutsModal: () => void;
  onOpenAestheticsModal?: () => void;
  onCollapseTopPanels?: () => void;
  isInspectorOpen?: boolean;
  onToggleInspector?: () => void;
  theme?: UiTheme;
  onToggleTheme?: () => void;
}

export const HeaderNav: React.FC<HeaderNavProps> = ({
  scoreTitle,
  scoreMetaSummary,
  onRenameTitle,
  onGoHome,
  onNewScore,
  onImportMusicXmlClick,
  onOpenExportModal,
  fileInputRef,
  onFileUpload,
  onUndo,
  onRedo,
  canUndo,
  canRedo,
  onOpenTransposeModal,
  onOpenShortcutsModal,
  onOpenAestheticsModal,
  onCollapseTopPanels,
  isInspectorOpen = false,
  onToggleInspector,
  theme = 'light',
  onToggleTheme,
}) => {
  const [isEditingTitle, setIsEditingTitle] = useState(false);
  const [draftTitle, setDraftTitle] = useState(scoreTitle);

  const isDark = theme === 'dark';

  const startEditingTitle = () => {
    if (!onRenameTitle) return;
    setDraftTitle(scoreTitle);
    setIsEditingTitle(true);
  };

  const commitTitle = () => {
    setIsEditingTitle(false);
    if (!onRenameTitle) return;
    const trimmed = draftTitle.trim();
    if (trimmed && trimmed !== scoreTitle) {
      onRenameTitle(trimmed);
    }
  };

  const cancelEditingTitle = () => {
    setIsEditingTitle(false);
    setDraftTitle(scoreTitle);
  };

  return (
    <header className="flex items-center justify-between gap-3 px-4 h-11 bg-[#FAF9F6] dark:bg-[#1A1A1E] border-b border-[#DCD9D0] dark:border-[#2C2C32] select-none shrink-0 transition-colors">
      {/* Zone 1: Editorial Serif Wordmark + Beranda + Undo/Redo */}
      <div className="flex items-center gap-2.5 shrink-0">
        <span className="font-serif text-[17px] font-bold tracking-tight text-[#18181B] dark:text-[#F4F4F5] whitespace-nowrap shrink-0">
          Prier
        </span>

        {onGoHome && (
          <>
            <span className="h-4 w-px bg-[#DCD9D0] dark:bg-[#2C2C32]" aria-hidden="true" />
            <button
              type="button"
              onClick={onGoHome}
              title="Kembali ke Beranda & Riwayat Proyek"
              aria-label="Beranda Proyek"
              className="flex items-center gap-1.5 px-2 py-1 rounded text-xs font-medium text-[#44403C] dark:text-[#D4D4D8] hover:text-[#18181B] dark:hover:text-[#F4F4F5] hover:bg-[#ECEAE3] dark:hover:bg-[#27272D] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Home className="w-3.5 h-3.5 text-[#78716C] dark:text-[#9CA3AF]" />
              <span>Beranda</span>
            </button>
          </>
        )}

        <span className="h-4 w-px bg-[#DCD9D0] dark:bg-[#2C2C32]" aria-hidden="true" />

        <div className="flex items-center gap-0.5">
          <button
            type="button"
            onClick={onUndo}
            disabled={!canUndo}
            title="Urungkan Perubahan / Undo (Ctrl+Z)"
            aria-label="Urungkan Perubahan (Undo)"
            className="p-1.5 rounded text-[#57534E] dark:text-[#A1A1AA] hover:text-[#18181B] dark:hover:text-[#F4F4F5] hover:bg-[#ECEAE3] dark:hover:bg-[#27272D] disabled:opacity-30 disabled:cursor-not-allowed transition-colors cursor-pointer"
          >
            <Undo2 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={onRedo}
            disabled={!canRedo}
            title="Ulangi Perubahan / Redo (Ctrl+Y)"
            aria-label="Ulangi Perubahan (Redo)"
            className="p-1.5 rounded text-[#57534E] dark:text-[#A1A1AA] hover:text-[#18181B] dark:hover:text-[#F4F4F5] hover:bg-[#ECEAE3] dark:hover:bg-[#27272D] disabled:opacity-30 disabled:cursor-not-allowed transition-colors cursor-pointer"
          >
            <Redo2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Hidden File Input for .prier / MusicXML / JSON upload */}
      <input
        type="file"
        ref={fileInputRef}
        onChange={onFileUpload}
        accept=".musicxml,.xml,.mxl,.prier,.json"
        aria-label="Impor berkas partitur"
        className="hidden"
      />

      {/* Zone 2: Active Project Title (Inline Editable) + New Project */}
      <div className="hidden md:flex items-center justify-center gap-2.5 min-w-0 flex-1">
        <div className="flex items-center gap-2 min-w-0">
          {isEditingTitle ? (
            <input
              type="text"
              value={draftTitle}
              onChange={(e) => setDraftTitle(e.target.value)}
              onBlur={commitTitle}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  commitTitle();
                } else if (e.key === 'Escape') {
                  e.preventDefault();
                  cancelEditingTitle();
                }
              }}
              aria-label="Ubah judul partitur"
              maxLength={120}
              autoFocus
              className="w-52 xl:w-64 px-2 py-0.5 text-xs font-semibold rounded border border-[#1E4E79] dark:border-[#60A5FA] bg-white dark:bg-[#121214] text-[#18181B] dark:text-[#F4F4F5] focus:outline-none"
            />
          ) : onRenameTitle ? (
            <button
              type="button"
              onClick={startEditingTitle}
              title="Klik untuk mengubah judul partitur"
              aria-label={`Judul partitur: ${scoreTitle}. Klik untuk mengubah`}
              className="group flex items-center gap-1.5 px-2 py-1 rounded hover:bg-[#ECEAE3] dark:hover:bg-[#27272D] transition-colors min-w-0 max-w-[260px] xl:max-w-[340px] cursor-pointer"
            >
              <span className="text-xs font-semibold text-[#18181B] dark:text-[#F4F4F5] truncate">
                {scoreTitle}
              </span>
              <Pencil className="w-3 h-3 text-[#78716C] dark:text-[#9CA3AF] opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100 transition-opacity shrink-0" />
            </button>
          ) : (
            <span className="text-xs font-semibold text-[#18181B] dark:text-[#F4F4F5] truncate max-w-[260px] xl:max-w-[340px]">
              {scoreTitle}
            </span>
          )}

          {scoreMetaSummary && (
            <span className="hidden 2xl:inline font-mono text-[11px] tabular-nums text-[#57534E] dark:text-[#A1A1AA] whitespace-nowrap shrink-0">
              {scoreMetaSummary}
            </span>
          )}
        </div>

        <span className="h-3.5 w-px bg-[#DCD9D0] dark:bg-[#2C2C32] shrink-0" aria-hidden="true" />

        <button
          type="button"
          onClick={onNewScore}
          className="text-xs font-medium text-[#57534E] dark:text-[#A1A1AA] hover:text-[#18181B] dark:hover:text-[#F4F4F5] hover:bg-[#ECEAE3] dark:hover:bg-[#27272D] px-2 py-1 rounded transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
        >
          <FilePlus className="w-3.5 h-3.5 text-[#78716C] dark:text-[#9CA3AF]" />
          <span>Partitur Baru</span>
        </button>
      </div>

      {/* Zone 3: Quiet Monochrome Utility Actions + 1 Primary Ink CTA */}
      <div className="flex items-center gap-1 shrink-0">
        {onToggleTheme && (
          <button
            type="button"
            onClick={onToggleTheme}
            aria-pressed={isDark}
            aria-label={isDark ? 'Aktifkan Mode Terang' : 'Aktifkan Mode Gelap'}
            title={isDark ? 'Beralih ke Mode Terang (Studio Terang)' : 'Beralih ke Mode Gelap (UI Gelap, Kertas Terang)'}
            className="p-1.5 rounded text-[#57534E] dark:text-[#D4D4D8] hover:text-[#18181B] dark:hover:text-[#F4F4F5] hover:bg-[#ECEAE3] dark:hover:bg-[#27272D] transition-colors cursor-pointer"
          >
            {isDark ? <Sun className="w-3.5 h-3.5 text-amber-400" /> : <Moon className="w-3.5 h-3.5" />}
          </button>
        )}

        <button
          type="button"
          onClick={onOpenShortcutsModal}
          aria-label="Panduan Pintasan Papan Ketik"
          className="p-1.5 rounded text-[#57534E] dark:text-[#A1A1AA] hover:text-[#18181B] dark:hover:text-[#F4F4F5] hover:bg-[#ECEAE3] dark:hover:bg-[#27272D] transition-colors cursor-pointer"
          title="Panduan Pintasan Papan Ketik (?)"
        >
          <Keyboard className="w-3.5 h-3.5" />
        </button>

        {onOpenAestheticsModal && (
          <button
            type="button"
            onClick={onOpenAestheticsModal}
            className="flex items-center gap-1.5 px-2 py-1.5 text-xs font-medium text-[#44403C] dark:text-[#D4D4D8] hover:text-[#18181B] dark:hover:text-[#F4F4F5] hover:bg-[#ECEAE3] dark:hover:bg-[#27272D] rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            title="Kustomisasi Estetika Visual & Tipografi Partitur (A)"
          >
            <Palette className="w-3.5 h-3.5 text-[#78716C] dark:text-[#9CA3AF]" />
            <span>Estetika</span>
          </button>
        )}

        <button
          type="button"
          onClick={onOpenTransposeModal}
          className="flex items-center gap-1.5 px-2 py-1.5 text-xs font-medium text-[#44403C] dark:text-[#D4D4D8] hover:text-[#18181B] dark:hover:text-[#F4F4F5] hover:bg-[#ECEAE3] dark:hover:bg-[#27272D] rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          title="Transposisi Tangga Nada & Nada Partitur"
        >
          <ArrowRightLeft className="w-3.5 h-3.5 text-[#78716C] dark:text-[#9CA3AF]" />
          <span>Transposisi</span>
        </button>

        <button
          type="button"
          onClick={onImportMusicXmlClick}
          className="flex items-center gap-1.5 px-2 py-1.5 text-xs font-medium text-[#44403C] dark:text-[#D4D4D8] hover:text-[#18181B] dark:hover:text-[#F4F4F5] hover:bg-[#ECEAE3] dark:hover:bg-[#27272D] rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          title="Buka berkas proyek .prier atau impor MusicXML (.musicxml / .xml)"
        >
          <Upload className="w-3.5 h-3.5 text-[#78716C] dark:text-[#9CA3AF]" />
          <span>Buka / Impor</span>
        </button>

        <span className="h-4 w-px bg-[#DCD9D0] dark:bg-[#2C2C32] mx-1" aria-hidden="true" />

        <button
          type="button"
          onClick={onOpenExportModal}
          className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#FAF9F6] dark:text-[#18181B] bg-[#18181B] dark:bg-[#F4F4F5] rounded hover:bg-[#2E2D2B] dark:hover:bg-[#E4E4E7] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Download className="w-3.5 h-3.5" />
          <span>Ekspor Partitur</span>
        </button>

        {onToggleInspector && (
          <button
            type="button"
            onClick={onToggleInspector}
            aria-pressed={isInspectorOpen}
            aria-label={isInspectorOpen ? 'Tutup Panel Inspektor' : 'Buka Panel Inspektor'}
            title={isInspectorOpen ? 'Tutup Panel Inspektor Kanan (I)' : 'Buka Panel Inspektor Kanan (I)'}
            className={`p-1.5 rounded transition-colors shrink-0 cursor-pointer ${
              isInspectorOpen
                ? 'bg-[#1E4E79] dark:bg-[#2563EB] text-white'
                : 'text-[#57534E] dark:text-[#A1A1AA] hover:text-[#18181B] dark:hover:text-[#F4F4F5] hover:bg-[#ECEAE3] dark:hover:bg-[#27272D]'
            }`}
          >
            <PanelRight className="w-3.5 h-3.5" />
          </button>
        )}

        {onCollapseTopPanels && (
          <PanelToggleButton
            direction="top"
            mode="collapse"
            onClick={onCollapseTopPanels}
            title="Lipat Semua Panel Atas / Mode Layar Lega (F)"
            ariaLabel="Lipat Panel Atas"
          />
        )}
      </div>
    </header>
  );
};
