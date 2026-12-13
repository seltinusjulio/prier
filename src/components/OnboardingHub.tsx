import React, { useMemo, useState } from 'react';
import {
  FilePlus,
  FolderOpen,
  Search,
  Pin,
  Copy,
  Trash2,
  ArrowRight,
  Moon,
  Sun,
  RotateCcw,
  X,
  Music2,
} from 'lucide-react';
import type { UiTheme } from '../utils/themeStorage';
import type { RecoveryDraft } from '../utils/recoveryStorage';
import { SAMPLE_SCORES } from '../utils/sampleScores';
import {
  ProjectFilterMode,
  ProjectHistoryItem,
  filterProjectHistory,
  formatRelativeProjectTime,
} from '../utils/projectHistoryStorage';

interface OnboardingHubProps {
  projects: ProjectHistoryItem[];
  activeProjectId: string | null;
  hasActiveSession: boolean;
  activeScoreTitle: string;
  recoveryDraft: RecoveryDraft | null;
  theme: UiTheme;
  onToggleTheme: () => void;
  onOpenNewProjectModal: () => void;
  onImportProjectClick: () => void;
  onDropProjectFile: (file: File) => void;
  onOpenProject: (item: ProjectHistoryItem) => void;
  onTogglePinProject: (id: string) => void;
  onDuplicateProject: (id: string) => void;
  onDeleteProject: (id: string) => void;
  onSelectSampleScore: (sampleKey: string) => void;
  onResumeEditor: () => void;
  onRestoreRecoveryDraft: () => void;
  onDismissRecoveryDraft: () => void;
}

const SAMPLE_ENTRIES = [
  { key: 'malam_kudus', score: SAMPLE_SCORES.malam_kudus },
  { key: 'indonesia_raya', score: SAMPLE_SCORES.indonesia_raya },
  { key: 'bagimu_negeri', score: SAMPLE_SCORES.bagimu_negeri },
  { key: 'ibu_kita_kartini', score: SAMPLE_SCORES.ibu_kita_kartini },
  { key: 'ode_to_joy', score: SAMPLE_SCORES.ode_to_joy },
];

export const OnboardingHub: React.FC<OnboardingHubProps> = ({
  projects,
  activeProjectId,
  hasActiveSession,
  activeScoreTitle,
  recoveryDraft,
  theme,
  onToggleTheme,
  onOpenNewProjectModal,
  onImportProjectClick,
  onDropProjectFile,
  onOpenProject,
  onTogglePinProject,
  onDuplicateProject,
  onDeleteProject,
  onSelectSampleScore,
  onResumeEditor,
  onRestoreRecoveryDraft,
  onDismissRecoveryDraft,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [filterMode, setFilterMode] = useState<ProjectFilterMode>('all');
  const [isDragOver, setIsDragOver] = useState(false);
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);

  const isDark = theme === 'dark';

  const pinnedCount = useMemo(
    () => projects.filter((item) => item.pinned).length,
    [projects]
  );

  const filteredProjects = useMemo(
    () => filterProjectHistory(projects, searchQuery, filterMode),
    [projects, searchQuery, filterMode]
  );

  const handleDragOver = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    if (!isDragOver) setIsDragOver(true);
  };

  const handleDragLeave = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragOver(false);
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragOver(false);
    const file = e.dataTransfer?.files?.[0];
    if (file) {
      onDropProjectFile(file);
    }
  };

  const handleConfirmDelete = (id: string) => {
    setPendingDeleteId(null);
    onDeleteProject(id);
  };

  const handleResetFilters = () => {
    setSearchQuery('');
    setFilterMode('all');
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F4F2EC] dark:bg-[#121214] text-[#18181B] dark:text-[#F4F4F5] transition-colors">
      {/* Zone 1 / 2 / 3 Top Bar */}
      <header className="h-14 px-6 bg-[#FAF9F6] dark:bg-[#1A1A1E] border-b border-[#DCD9D0] dark:border-[#2C2C32] flex items-center justify-between gap-4 shrink-0">
        {/* Zone 1: Brand Wordmark */}
        <div className="flex items-center gap-3 shrink-0">
          <span className="font-serif text-[19px] font-bold tracking-tight text-[#18181B] dark:text-[#F4F4F5] whitespace-nowrap">
            Prier
          </span>
        </div>

        {/* Zone 2: Active Session Return or Studio Context */}
        <div className="hidden sm:flex items-center justify-center min-w-0">
          {hasActiveSession ? (
            <button
              type="button"
              onClick={onResumeEditor}
              className="flex items-center gap-2 px-3 py-1.5 text-xs font-medium text-[#1E4E79] dark:text-[#93C5FD] hover:bg-[#ECEAE3] dark:hover:bg-[#27272D] rounded transition-colors whitespace-nowrap shrink-0"
            >
              <span>Kembali ke Editor</span>
              <span className="text-[#57534E] dark:text-[#A1A1AA] max-w-[200px] truncate">
                · {activeScoreTitle}
              </span>
              <ArrowRight className="w-3.5 h-3.5 shrink-0" />
            </button>
          ) : (
            <span className="text-xs text-[#57534E] dark:text-[#A1A1AA] whitespace-nowrap">
              Studio Notasi Angka & Paduan Suara Luring
            </span>
          )}
        </div>

        {/* Zone 3: Theme Toggle + Contextual Primary CTA */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onToggleTheme}
            aria-pressed={isDark}
            aria-label={isDark ? 'Aktifkan Mode Terang' : 'Aktifkan Mode Gelap'}
            title={isDark ? 'Beralih ke Mode Terang' : 'Beralih ke Mode Gelap'}
            className="p-2 rounded text-[#57534E] dark:text-[#D4D4D8] hover:text-[#18181B] dark:hover:text-[#F4F4F5] hover:bg-[#ECEAE3] dark:hover:bg-[#27272D] transition-colors cursor-pointer"
          >
            {isDark ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4" />}
          </button>

          {projects.length > 0 && (
            <button
              type="button"
              onClick={onOpenNewProjectModal}
              className="flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded bg-[#18181B] dark:bg-[#F4F4F5] text-[#FAF9F6] dark:text-[#18181B] hover:bg-[#2E2D2B] dark:hover:bg-[#E4E4E7] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <FilePlus className="w-3.5 h-3.5" />
              <span>Buat Proyek Baru</span>
            </button>
          )}
        </div>
      </header>

      {/* Crash Recovery Banner */}
      {recoveryDraft && (
        <div
          role="region"
          aria-label="Pemulihan Draf Tersimpan"
          className="px-6 py-2.5 bg-[#FEF3C7] dark:bg-[#2E2414] border-b border-[#F59E0B]/40 dark:border-[#D97706]/40 flex flex-wrap items-center justify-between gap-3 text-xs text-[#78350F] dark:text-[#FDE68A]"
        >
          <div className="flex items-center gap-2 min-w-0">
            <RotateCcw className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">
              Draf tersimpan otomatis ditemukan untuk <strong>{recoveryDraft.score.metadata.title}</strong>{' '}
              ({new Date(recoveryDraft.savedAt).toLocaleString('id-ID')}).
            </span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onRestoreRecoveryDraft}
              className="px-3 py-1 rounded bg-[#92400E] dark:bg-[#D97706] text-white font-semibold hover:bg-[#78350F] dark:hover:bg-[#B45309] transition-colors whitespace-nowrap"
            >
              Pulihkan Draf
            </button>
            <button
              type="button"
              onClick={onDismissRecoveryDraft}
              className="px-2.5 py-1 rounded border border-[#92400E]/30 dark:border-[#FDE68A]/30 text-[#78350F] dark:text-[#FDE68A] hover:bg-[#FDE68A]/40 dark:hover:bg-[#78350F]/30 transition-colors whitespace-nowrap"
            >
              Abaikan
            </button>
          </div>
        </div>
      )}

      {/* Main Content */}
      <main className="flex-1 w-full max-w-[1320px] mx-auto px-6 py-8">
        {/* Mobile Active Session Return */}
        {hasActiveSession && (
          <div className="sm:hidden mb-5">
            <button
              type="button"
              onClick={onResumeEditor}
              className="w-full flex items-center justify-between px-4 py-2.5 text-xs font-semibold rounded border border-[#1E4E79]/40 dark:border-[#60A5FA]/40 bg-[#EDF3F8] dark:bg-[#1E293B] text-[#1E4E79] dark:text-[#93C5FD]"
            >
              <span className="truncate">Kembali ke Editor · {activeScoreTitle}</span>
              <ArrowRight className="w-3.5 h-3.5 shrink-0 ml-2" />
            </button>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-[380px_1fr] gap-7 items-start">
          {/* Left Column: Welcome, Create/Open Actions, & Contextual Samples / Quick Guide */}
          <div className="space-y-5">
            {/* Editorial Intro */}
            <section aria-labelledby="onboarding-hero-title">
              <h1
                id="onboarding-hero-title"
                className="font-serif text-[26px] leading-[1.2] font-bold tracking-tight text-[#18181B] dark:text-[#F4F4F5] text-balance"
              >
                Susun Partitur Not Angka & Aransemen Koor
              </h1>
              <p className="mt-2 text-sm leading-relaxed text-[#57534E] dark:text-[#A1A1AA]">
                Mulai partitur baru dari template ansambel, buka berkas lokal, atau lanjutkan proyek dari riwayat perangkat Anda.
              </p>
            </section>

            {/* Primary Actions Card: Buat Proyek Baru + Buka Proyek Dropzone */}
            <section
              aria-label="Aksi Utama Proyek"
              className="rounded-lg border border-[#DCD9D0] dark:border-[#2C2C32] bg-[#FAF9F6] dark:bg-[#1A1A1E] divide-y divide-[#E7E4DC] dark:divide-[#2C2C32] overflow-hidden"
            >
              <div className="p-4">
                <button
                  type="button"
                  onClick={onOpenNewProjectModal}
                  className="w-full flex items-center justify-between gap-3 px-4 py-3 rounded bg-[#18181B] dark:bg-[#F4F4F5] text-[#FAF9F6] dark:text-[#18181B] hover:bg-[#2E2D2B] dark:hover:bg-[#E4E4E7] transition-colors text-left cursor-pointer"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <FilePlus className="w-4 h-4 shrink-0" />
                    <div className="min-w-0">
                      <div className="text-sm font-semibold leading-tight">Buat Proyek Baru</div>
                      <div className="text-[11px] opacity-80 mt-0.5 truncate">
                        SATB, SAB, SSA, TTBB, Duet, atau Solo · Nada dasar & birama
                      </div>
                    </div>
                  </div>
                  <ArrowRight className="w-4 h-4 shrink-0" />
                </button>
              </div>

              {/* Buka Proyek + Drag & Drop Zone */}
              <div className="p-4">
                <div
                  data-testid="project-dropzone"
                  onDragOver={handleDragOver}
                  onDragLeave={handleDragLeave}
                  onDrop={handleDrop}
                  className={`rounded-md border border-dashed p-4 transition-colors ${
                    isDragOver
                      ? 'border-[#1E4E79] dark:border-[#60A5FA] bg-[#EDF3F8] dark:bg-[#1E293B]'
                      : 'border-[#C8C3B8] dark:border-[#3A3A44] bg-white dark:bg-[#121214]'
                  }`}
                >
                  <div className="flex items-start gap-3">
                    <FolderOpen className="w-4 h-4 mt-0.5 text-[#1E4E79] dark:text-[#60A5FA] shrink-0" />
                    <div className="min-w-0 flex-1">
                      <h2 className="text-sm font-semibold text-[#18181B] dark:text-[#F4F4F5]">
                        Buka Proyek dari Komputer
                      </h2>
                      <p className="text-xs text-[#57534E] dark:text-[#A1A1AA] mt-0.5">
                        {isDragOver
                          ? 'Lepaskan berkas di sini untuk langsung membuka partitur.'
                          : 'Tarik & letakkan berkas ke area ini atau pilih berkas dari penyimpanan lokal.'}
                      </p>
                      <p className="font-mono text-[11px] text-[#57534E] dark:text-[#A1A1AA] mt-2">
                        .prier · .musicxml · .xml · .json · Maks. 5 MB
                      </p>
                      <button
                        type="button"
                        onClick={onImportProjectClick}
                        className="mt-3 inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded border border-[#D4D0C5] dark:border-[#32323A] bg-[#FAF9F6] dark:bg-[#1A1A1E] text-[#18181B] dark:text-[#F4F4F5] hover:bg-[#ECEAE3] dark:hover:bg-[#27272D] transition-colors whitespace-nowrap cursor-pointer"
                      >
                        <FolderOpen className="w-3.5 h-3.5" />
                        <span>Pilih Berkas Proyek</span>
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            </section>

            {/* When user has project history, keep Built-in Sample Scores neatly tucked in the Left Column */}
            {projects.length > 0 ? (
              <section
                aria-labelledby="sample-scores-heading"
                className="rounded-lg border border-[#DCD9D0] dark:border-[#2C2C32] bg-[#FAF9F6] dark:bg-[#1A1A1E] overflow-hidden"
              >
                <div className="px-4 py-3 border-b border-[#E7E4DC] dark:border-[#2C2C32] flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Music2 className="w-3.5 h-3.5 text-[#1E4E79] dark:text-[#60A5FA]" />
                    <h2
                      id="sample-scores-heading"
                      className="text-xs font-semibold uppercase tracking-wider text-[#44403C] dark:text-[#D4D4D8]"
                    >
                      Partitur Contoh Bawaan
                    </h2>
                  </div>
                  <span className="font-mono text-[11px] tabular-nums text-[#57534E] dark:text-[#A1A1AA]">
                    {SAMPLE_ENTRIES.length} karya
                  </span>
                </div>

                <ul className="divide-y divide-[#E7E4DC] dark:divide-[#2C2C32]">
                  {SAMPLE_ENTRIES.map(({ key, score }) => (
                    <li
                      key={key}
                      className="px-4 py-3 flex items-center justify-between gap-3 hover:bg-[#F4F2EC]/70 dark:hover:bg-[#202026] transition-colors"
                    >
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-[#18181B] dark:text-[#F4F4F5] truncate">
                          {score.metadata.title}
                        </div>
                        <div className="text-[11px] text-[#57534E] dark:text-[#A1A1AA] truncate">
                          {score.metadata.composer}
                        </div>
                        <div className="font-mono text-[11px] tabular-nums text-[#57534E] dark:text-[#A1A1AA] mt-0.5">
                          Do = {score.metadata.keyRoot} · {score.metadata.timeSignature.beats}/{score.metadata.timeSignature.beatType} · {score.metadata.bpm} BPM · {score.tracks.length} suara
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => onSelectSampleScore(key)}
                        aria-label={`Buka contoh ${score.metadata.title}`}
                        className="px-2.5 py-1.5 text-xs font-medium rounded border border-[#D4D0C5] dark:border-[#32323A] text-[#18181B] dark:text-[#F4F4F5] hover:bg-[#ECEAE3] dark:hover:bg-[#27272D] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        Buka
                      </button>
                    </li>
                  ))}
                </ul>
              </section>
            ) : (
              <section
                aria-label="Ringkasan Alur Kerja Luring"
                className="rounded-lg border border-[#DCD9D0] dark:border-[#2C2C32] bg-[#FAF9F6] dark:bg-[#1A1A1E] px-4 py-3.5 text-xs text-[#57534E] dark:text-[#A1A1AA] space-y-1.5"
              >
                <div className="font-semibold text-[#18181B] dark:text-[#F4F4F5]">
                  Alur Kerja Cepat di Editor
                </div>
                <p>
                  Tekan angka <strong className="font-mono text-[#18181B] dark:text-[#F4F4F5]">1–7</strong> untuk mengisi not, <strong className="font-mono text-[#18181B] dark:text-[#F4F4F5]">I</strong> untuk membuka Panel Inspektor, dan <strong className="font-mono text-[#18181B] dark:text-[#F4F4F5]">Spasi</strong> untuk memutar partitur secara luring.
                </p>
              </section>
            )}
          </div>

          {/* Right Column: Riwayat Proyek (+ Featured Built-in Samples Grid when history is empty) */}
          <div className="space-y-6">
            <section
              aria-labelledby="project-history-heading"
              className="rounded-lg border border-[#DCD9D0] dark:border-[#2C2C32] bg-[#FAF9F6] dark:bg-[#1A1A1E] overflow-hidden flex flex-col"
            >
              {/* Header & Controls */}
              <div className="px-5 py-4 border-b border-[#E7E4DC] dark:border-[#2C2C32] space-y-3">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <div>
                    <h2
                      id="project-history-heading"
                      className="font-serif text-lg font-bold tracking-tight text-[#18181B] dark:text-[#F4F4F5]"
                    >
                      Riwayat Proyek
                    </h2>
                    <p className="text-xs text-[#57534E] dark:text-[#A1A1AA] mt-0.5">
                      Proyek yang Anda buat, buka, atau sunting tersimpan otomatis di perangkat ini.
                    </p>
                  </div>
                  <span className="font-mono text-xs tabular-nums text-[#57534E] dark:text-[#A1A1AA] whitespace-nowrap">
                    {filteredProjects.length === projects.length
                      ? `${projects.length} proyek`
                      : `${filteredProjects.length} dari ${projects.length} proyek`}
                  </span>
                </div>

                {/* Only render Search + Segmented Filter when there are saved projects */}
                {projects.length > 0 && (
                  <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
                    <div className="relative flex-1">
                      <Search className="w-3.5 h-3.5 text-[#57534E] dark:text-[#A1A1AA] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="search"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder="Cari judul, komposer, atau nada dasar..."
                        aria-label="Cari riwayat proyek"
                        className="w-full pl-8 pr-8 py-1.5 text-xs rounded border border-[#D4D0C5] dark:border-[#32323A] bg-white dark:bg-[#121214] text-[#18181B] dark:text-[#F4F4F5] placeholder:text-[#78716C] dark:placeholder:text-[#71717A] focus:outline-none focus:border-[#1E4E79] dark:focus:border-[#60A5FA]"
                      />
                      {searchQuery && (
                        <button
                          type="button"
                          onClick={() => setSearchQuery('')}
                          aria-label="Hapus kata kunci pencarian"
                          className="p-1 absolute right-1.5 top-1/2 -translate-y-1/2 text-[#57534E] dark:text-[#A1A1AA] hover:text-[#18181B] dark:hover:text-[#F4F4F5] cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>

                    <div
                      role="group"
                      aria-label="Filter riwayat proyek"
                      className="inline-flex rounded border border-[#D4D0C5] dark:border-[#32323A] bg-white dark:bg-[#121214] p-0.5 shrink-0"
                    >
                      <button
                        type="button"
                        aria-pressed={filterMode === 'all'}
                        onClick={() => setFilterMode('all')}
                        className={`px-3 py-1 text-xs font-medium rounded-sm transition-colors whitespace-nowrap cursor-pointer ${
                          filterMode === 'all'
                            ? 'bg-[#18181B] dark:bg-[#F4F4F5] text-[#FAF9F6] dark:text-[#18181B]'
                            : 'text-[#57534E] dark:text-[#A1A1AA] hover:text-[#18181B] dark:hover:text-[#F4F4F5]'
                        }`}
                      >
                        Semua
                      </button>
                      <button
                        type="button"
                        aria-pressed={filterMode === 'pinned'}
                        onClick={() => setFilterMode('pinned')}
                        className={`px-3 py-1 text-xs font-medium rounded-sm transition-colors whitespace-nowrap cursor-pointer ${
                          filterMode === 'pinned'
                            ? 'bg-[#18181B] dark:bg-[#F4F4F5] text-[#FAF9F6] dark:text-[#18181B]'
                            : 'text-[#57534E] dark:text-[#A1A1AA] hover:text-[#18181B] dark:hover:text-[#F4F4F5]'
                        }`}
                      >
                        Disematkan{pinnedCount > 0 ? ` (${pinnedCount})` : ''}
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* Project Rows / Empty States */}
              {projects.length === 0 ? (
                <div className="px-5 py-6 text-left flex items-center justify-between gap-4">
                  <div>
                    <p className="text-sm font-semibold text-[#18181B] dark:text-[#F4F4F5]">
                      Belum ada riwayat proyek tersimpan
                    </p>
                    <p className="text-xs text-[#57534E] dark:text-[#A1A1AA] mt-1 leading-relaxed">
                      Setiap partitur yang Anda buat atau impor akan otomatis tercatat di sini untuk dibuka kembali dengan satu klik.
                    </p>
                  </div>
                </div>
            ) : filteredProjects.length === 0 ? (
              <div className="px-6 py-14 text-center">
                <p className="text-sm font-semibold text-[#18181B] dark:text-[#F4F4F5]">
                  Tidak ada proyek yang sesuai
                </p>
                <p className="text-xs text-[#57534E] dark:text-[#A1A1AA] mt-1">
                  {filterMode === 'pinned'
                    ? 'Belum ada proyek yang disematkan atau cocok dengan kata kunci pencarian.'
                    : 'Coba ubah kata kunci pencarian judul, komposer, atau nada dasar.'}
                </p>
                <button
                  type="button"
                  onClick={handleResetFilters}
                  className="mt-4 px-3.5 py-1.5 text-xs font-medium rounded border border-[#D4D0C5] dark:border-[#32323A] text-[#18181B] dark:text-[#F4F4F5] hover:bg-[#ECEAE3] dark:hover:bg-[#27272D] transition-colors"
                >
                  Reset Pencarian & Filter
                </button>
              </div>
            ) : (
              <ul className="divide-y divide-[#E7E4DC] dark:divide-[#2C2C32]">
                {filteredProjects.map((item) => {
                  const { metadata, tracks } = item.score;
                  const measureCount = tracks[0]?.measures.length ?? 0;
                  const isActive = hasActiveSession && activeProjectId === item.id;
                  const isConfirmingDelete = pendingDeleteId === item.id;
                  const relativeUpdated = formatRelativeProjectTime(item.updatedAt);

                  return (
                    <li
                      key={item.id}
                      className="px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-[#F4F2EC]/70 dark:hover:bg-[#202026] transition-colors"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 min-w-0">
                          {item.pinned && (
                            <Pin
                              className="w-3.5 h-3.5 text-[#1E4E79] dark:text-[#60A5FA] shrink-0"
                              aria-hidden="true"
                            />
                          )}
                          <button
                            type="button"
                            onClick={() => onOpenProject(item)}
                            className="text-left text-sm font-semibold text-[#18181B] dark:text-[#F4F4F5] hover:text-[#1E4E79] dark:hover:text-[#93C5FD] truncate transition-colors"
                          >
                            {metadata.title}
                          </button>
                          {item.pinned && <span className="sr-only">Disematkan</span>}
                          {isActive && (
                            <span className="text-[11px] font-medium text-[#1E4E79] dark:text-[#93C5FD] whitespace-nowrap shrink-0">
                              · Sedang dibuka
                            </span>
                          )}
                        </div>

                        {(metadata.composer || metadata.subtitle) && (
                          <p className="text-xs text-[#57534E] dark:text-[#A1A1AA] truncate mt-0.5">
                            {[metadata.composer, metadata.subtitle].filter(Boolean).join(' · ')}
                          </p>
                        )}

                        <p className="font-mono text-[11px] tabular-nums text-[#57534E] dark:text-[#A1A1AA] mt-1">
                          Do = {metadata.keyRoot} · {metadata.timeSignature.beats}/{metadata.timeSignature.beatType} · {metadata.bpm} BPM · {tracks.length} suara · {measureCount} birama · {relativeUpdated}
                        </p>
                      </div>

                      {/* Row Actions */}
                      <div className="flex items-center gap-1 shrink-0">
                        {isConfirmingDelete ? (
                          <div className="flex items-center gap-1.5">
                            <span className="text-[11px] font-medium text-[#B91C1C] dark:text-[#FCA5A5] whitespace-nowrap">
                              Hapus proyek?
                            </span>
                            <button
                              type="button"
                              onClick={() => handleConfirmDelete(item.id)}
                              className="px-2.5 py-1 text-xs font-semibold rounded bg-[#B91C1C] text-white hover:bg-[#991B1B] transition-colors whitespace-nowrap"
                            >
                              Ya, Hapus
                            </button>
                            <button
                              type="button"
                              onClick={() => setPendingDeleteId(null)}
                              className="px-2 py-1 text-xs font-medium rounded border border-[#D4D0C5] dark:border-[#32323A] text-[#44403C] dark:text-[#D4D4D8] hover:bg-[#ECEAE3] dark:hover:bg-[#27272D] transition-colors whitespace-nowrap"
                            >
                              Batal
                            </button>
                          </div>
                        ) : (
                          <>
                            <button
                              type="button"
                              onClick={() => onOpenProject(item)}
                              aria-label={`Buka proyek ${metadata.title}`}
                              className="px-2.5 py-1.5 text-xs font-semibold rounded border border-[#D4D0C5] dark:border-[#32323A] bg-white dark:bg-[#121214] text-[#18181B] dark:text-[#F4F4F5] hover:bg-[#ECEAE3] dark:hover:bg-[#27272D] transition-colors whitespace-nowrap"
                            >
                              Buka
                            </button>
                            <button
                              type="button"
                              onClick={() => onTogglePinProject(item.id)}
                              aria-pressed={item.pinned}
                              aria-label={
                                item.pinned
                                  ? `Lepas sematan ${metadata.title}`
                                  : `Sematkan ${metadata.title}`
                              }
                              title={item.pinned ? 'Lepas Sematan' : 'Sematkan ke Atas'}
                              className={`p-1.5 rounded transition-colors ${
                                item.pinned
                                  ? 'text-[#1E4E79] dark:text-[#60A5FA] bg-[#EDF3F8] dark:bg-[#1E293B]'
                                  : 'text-[#57534E] dark:text-[#A1A1AA] hover:text-[#18181B] dark:hover:text-[#F4F4F5] hover:bg-[#ECEAE3] dark:hover:bg-[#27272D]'
                              }`}
                            >
                              <Pin className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onDuplicateProject(item.id)}
                              aria-label={`Duplikat proyek ${metadata.title}`}
                              title="Duplikat Proyek"
                              className="p-1.5 rounded text-[#57534E] dark:text-[#A1A1AA] hover:text-[#18181B] dark:hover:text-[#F4F4F5] hover:bg-[#ECEAE3] dark:hover:bg-[#27272D] transition-colors"
                            >
                              <Copy className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setPendingDeleteId(item.id)}
                              aria-label={`Hapus proyek ${metadata.title}`}
                              title="Hapus dari Riwayat"
                              className="p-1.5 rounded text-[#57534E] dark:text-[#A1A1AA] hover:text-[#B91C1C] dark:hover:text-[#FCA5A5] hover:bg-[#FEE2E2]/60 dark:hover:bg-[#451A1A] transition-colors"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          {/* When history is empty, showcase Built-in Samples prominently in a crisp 2-column grid above the fold */}
          {projects.length === 0 && (
            <section
              aria-labelledby="sample-scores-heading"
              className="rounded-lg border border-[#DCD9D0] dark:border-[#2C2C32] bg-[#FAF9F6] dark:bg-[#1A1A1E] overflow-hidden"
            >
              <div className="px-5 py-3.5 border-b border-[#E7E4DC] dark:border-[#2C2C32] flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Music2 className="w-4 h-4 text-[#1E4E79] dark:text-[#60A5FA]" />
                  <div>
                    <h2
                      id="sample-scores-heading"
                      className="font-serif text-base font-bold tracking-tight text-[#18181B] dark:text-[#F4F4F5]"
                    >
                      Partitur Contoh Bawaan
                    </h2>
                    <p className="text-[11px] text-[#57534E] dark:text-[#A1A1AA]">
                      Buka langsung untuk mencoba tata letak SATB, lirik otomatis, dan pemutaran vokal.
                    </p>
                  </div>
                </div>
                <span className="font-mono text-xs tabular-nums text-[#57534E] dark:text-[#A1A1AA] shrink-0">
                  {SAMPLE_ENTRIES.length} karya
                </span>
              </div>

              <ul className="p-4 grid grid-cols-1 md:grid-cols-2 gap-2.5">
                {SAMPLE_ENTRIES.map(({ key, score }) => (
                  <li
                    key={key}
                    className="rounded-md border border-[#E7E4DC] dark:border-[#2C2C32] bg-white dark:bg-[#141418] px-4 py-3 flex items-center justify-between gap-3 hover:border-[#C8C3B8] dark:hover:border-[#3F3F48] hover:bg-[#FAF9F6] dark:hover:bg-[#1C1C22] transition-colors"
                  >
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-[#18181B] dark:text-[#F4F4F5] truncate">
                        {score.metadata.title}
                      </div>
                      <div className="text-[11px] text-[#57534E] dark:text-[#A1A1AA] truncate">
                        {score.metadata.composer}
                      </div>
                      <div className="font-mono text-[11px] tabular-nums text-[#57534E] dark:text-[#A1A1AA] mt-0.5">
                        Do = {score.metadata.keyRoot} · {score.metadata.timeSignature.beats}/{score.metadata.timeSignature.beatType} · {score.metadata.bpm} BPM · {score.tracks.length} suara
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onSelectSampleScore(key)}
                      aria-label={`Buka contoh ${score.metadata.title}`}
                      className="px-3 py-1.5 text-xs font-medium rounded border border-[#D4D0C5] dark:border-[#32323A] bg-[#FAF9F6] dark:bg-[#1A1A1E] text-[#18181B] dark:text-[#F4F4F5] hover:bg-[#ECEAE3] dark:hover:bg-[#27272D] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      Buka
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )}
          </div>
        </div>
      </main>
    </div>
  );
};
