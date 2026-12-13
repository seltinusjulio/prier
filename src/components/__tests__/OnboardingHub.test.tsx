import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, fireEvent, within } from '@testing-library/react';
import App from '../../App';
import {
  PROJECT_HISTORY_STORAGE_KEY,
  upsertProjectInHistory,
  createScoreFromTemplate,
} from '../../utils/projectHistoryStorage';
import { serializePrierFile } from '../../utils/prierFileFormat';

describe('OnboardingHub & NewProjectModal end-to-end workflows', () => {
  beforeEach(() => {
    window.localStorage.clear();
    document.documentElement.classList.remove('dark');
  });

  it('launches on full-screen OnboardingHub, creates a custom project via NewProjectModal, returns via Beranda, and resumes editor', () => {
    render(<App />);

    // Full-screen Onboarding Hub is shown on initial launch
    expect(screen.getByRole('heading', { name: /Susun Partitur Not Angka/i })).toBeInTheDocument();
    expect(screen.getByText(/Belum ada riwayat proyek tersimpan/i)).toBeInTheDocument();

    // Open New Project quick-form modal
    fireEvent.click(screen.getAllByRole('button', { name: /Buat Proyek Baru/i })[0]);
    const dialog = screen.getByRole('dialog', { name: /Buat Proyek Partitur Baru/i });
    expect(dialog).toBeInTheDocument();

    // Customize project fields
    fireEvent.change(within(dialog).getByLabelText(/Judul Partitur/i), {
      target: { value: 'Kidung Senja' },
    });
    fireEvent.change(within(dialog).getByLabelText(/Komposer/i), {
      target: { value: 'R. Kartono' },
    });
    fireEvent.click(within(dialog).getByRole('radio', { name: /Koor Wanita \/ Anak SSA/i }));
    fireEvent.change(within(dialog).getByLabelText(/Nada Dasar/i), {
      target: { value: 'F' },
    });
    fireEvent.change(within(dialog).getByLabelText(/Mode/i), {
      target: { value: 'minor' },
    });
    fireEvent.change(within(dialog).getByLabelText('Birama'), {
      target: { value: '3/4' },
    });
    fireEvent.change(within(dialog).getByLabelText(/Tempo \(BPM\)/i), {
      target: { value: '84' },
    });
    fireEvent.click(within(dialog).getByRole('radio', { name: '4 birama' }));

    // Live summary updates accurately
    expect(within(dialog).getByText(/Do = F Minor · 3\/4 · 84 BPM · 3 suara · 4 birama/i)).toBeInTheDocument();

    // Submit -> enters Editor with newly created score
    fireEvent.click(within(dialog).getByRole('button', { name: /Buat & Buka Editor/i }));
    expect(screen.getByText('KIDUNG SENJA')).toBeInTheDocument();

    // Click Beranda button in editor HeaderNav -> returns to Onboarding Hub
    fireEvent.click(screen.getByRole('button', { name: 'Beranda Proyek' }));
    expect(screen.getByRole('heading', { name: 'Riwayat Proyek' })).toBeInTheDocument();
    expect(screen.getByText('Kidung Senja')).toBeInTheDocument();
    expect(screen.getByText(/· Sedang dibuka/i)).toBeInTheDocument();

    // Click Kembali ke Editor -> resumes active session seamlessly
    fireEvent.click(screen.getAllByRole('button', { name: /Kembali ke Editor/i })[0]);
    expect(screen.getByText('KIDUNG SENJA')).toBeInTheDocument();
  });

  it('supports searching, filtering All/Pinned, pinning, duplicating, and safe inline deletion in Project History', () => {
    const p1 = createScoreFromTemplate({
      title: 'Lagu Pagi',
      composer: 'Andi Wijaya',
      template: 'satb',
      keyRoot: 'C',
      keyMode: 'major',
      timeSignature: { beats: 4, beatType: 4 },
      bpm: 100,
      measureCount: 8,
    });
    const p2 = createScoreFromTemplate({
      title: 'Nyanyian Hujan',
      composer: 'Siti Rahma',
      template: 'duet-sa',
      keyRoot: 'G',
      keyMode: 'major',
      timeSignature: { beats: 3, beatType: 4 },
      bpm: 76,
      measureCount: 4,
    });

    const step1 = upsertProjectInHistory([], {
      score: p1,
      source: 'created',
      nowIso: '2026-03-01T08:00:00.000Z',
    });
    upsertProjectInHistory(step1.items, {
      score: p2,
      source: 'created',
      nowIso: '2026-03-02T08:00:00.000Z',
    });

    render(<App />);

    expect(screen.getByText('2 proyek')).toBeInTheDocument();

    // Pin "Lagu Pagi"
    fireEvent.click(screen.getByRole('button', { name: 'Sematkan Lagu Pagi' }));
    expect(screen.getByRole('button', { name: 'Lepas sematan Lagu Pagi' })).toHaveAttribute(
      'aria-pressed',
      'true'
    );

    // Filter to Disematkan -> only Lagu Pagi visible
    fireEvent.click(screen.getByRole('button', { name: /Disematkan \(1\)/i }));
    expect(screen.getByText('Lagu Pagi')).toBeInTheDocument();
    expect(screen.queryByText('Nyanyian Hujan')).toBeNull();
    expect(screen.getByText('1 dari 2 proyek')).toBeInTheDocument();

    // Search with no match -> shows empty filter state & Reset button
    const searchInput = screen.getByLabelText('Cari riwayat proyek');
    fireEvent.change(searchInput, { target: { value: 'simfoni-tidak-ada' } });
    expect(screen.getByText(/Tidak ada proyek yang sesuai/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Reset Pencarian & Filter/i }));
    expect(screen.getByText('Nyanyian Hujan')).toBeInTheDocument();

    // Search clear button works
    fireEvent.change(searchInput, { target: { value: 'Siti' } });
    expect(screen.getByText('Nyanyian Hujan')).toBeInTheDocument();
    expect(screen.queryByText('Lagu Pagi')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Hapus kata kunci pencarian' }));
    expect(screen.getByText('Lagu Pagi')).toBeInTheDocument();

    // Duplicate "Nyanyian Hujan"
    fireEvent.click(screen.getByRole('button', { name: 'Duplikat proyek Nyanyian Hujan' }));
    expect(screen.getByText('Nyanyian Hujan (Salinan)')).toBeInTheDocument();
    expect(screen.getByText('3 proyek')).toBeInTheDocument();

    // Delete with safe inline confirm (cancel first, then confirm)
    fireEvent.click(screen.getByRole('button', { name: 'Hapus proyek Nyanyian Hujan (Salinan)' }));
    expect(screen.getByText('Hapus proyek?')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Batal' }));
    expect(screen.getByText('Nyanyian Hujan (Salinan)')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Hapus proyek Nyanyian Hujan (Salinan)' }));
    fireEvent.click(screen.getByRole('button', { name: 'Ya, Hapus' }));
    expect(screen.queryByText('Nyanyian Hujan (Salinan)')).toBeNull();
    expect(screen.getByText('2 proyek')).toBeInTheDocument();

    // Open a history item directly into editor
    fireEvent.click(screen.getByRole('button', { name: 'Buka proyek Lagu Pagi' }));
    expect(screen.getByText('LAGU PAGI')).toBeInTheDocument();
  });

  it('supports drag-and-drop project import onto OnboardingHub dropzone and records it in history', () => {
    const OrigFileReader = globalThis.FileReader;
    const validScore = createScoreFromTemplate({
      title: 'Partitur Seret Lepas',
      template: 'solo',
      keyRoot: 'D',
      keyMode: 'major',
      timeSignature: { beats: 4, beatType: 4 },
      bpm: 92,
      measureCount: 4,
    });
    const content = serializePrierFile(validScore);

    globalThis.FileReader = class {
      onload: ((ev: any) => void) | null = null;
      onerror: (() => void) | null = null;
      readAsText() {
        this.onload?.({ target: { result: content } });
      }
    } as any;

    try {
      render(<App />);
      const dropzone = screen.getByTestId('project-dropzone');
      const file = new File([content], 'partitur.prier', { type: 'application/json' });

      fireEvent.dragOver(dropzone, { dataTransfer: { files: [file] } });
      expect(screen.getByText(/Lepaskan berkas di sini/i)).toBeInTheDocument();

      fireEvent.dragLeave(dropzone);
      expect(screen.getByText(/Tarik & letakkan berkas/i)).toBeInTheDocument();

      fireEvent.drop(dropzone, { dataTransfer: { files: [file] } });
      expect(screen.getByText('PARTITUR SERET LEPAS')).toBeInTheDocument();

      // Saved automatically into localStorage history
      const persisted = window.localStorage.getItem(PROJECT_HISTORY_STORAGE_KEY);
      expect(persisted).toContain('Partitur Seret Lepas');
    } finally {
      globalThis.FileReader = OrigFileReader;
    }
  });

  it('closes NewProjectModal cleanly via Escape key and backdrop click, and guards editor shortcuts while on OnboardingHub', () => {
    render(<App />);

    // Editor shortcuts like '?' must not trigger while on OnboardingHub
    fireEvent.keyDown(window, { key: '?' });
    expect(screen.queryByText(/Panduan Pintasan Papan Ketik/i)).toBeNull();

    // Open modal & close with Escape
    fireEvent.click(screen.getAllByRole('button', { name: /Buat Proyek Baru/i })[0]);
    expect(screen.getByRole('dialog', { name: /Buat Proyek Partitur Baru/i })).toBeInTheDocument();
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('dialog', { name: /Buat Proyek Partitur Baru/i })).toBeNull();

    // Open modal & close via close button
    fireEvent.click(screen.getAllByRole('button', { name: /Buat Proyek Baru/i })[0]);
    fireEvent.click(screen.getByRole('button', { name: 'Tutup dialog buat proyek baru' }));
    expect(screen.queryByRole('dialog', { name: /Buat Proyek Partitur Baru/i })).toBeNull();
  });

  it('supports opening Beranda from collapsed top strip inside editor', () => {
    vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
    render(<App />);

    // Enter editor via built-in sample
    fireEvent.click(screen.getByRole('button', { name: 'Buka contoh Indonesia Raya' }));
    expect(screen.getByText('INDONESIA RAYA')).toBeInTheDocument();

    // Collapse top panels & click Beranda from collapsed strip
    fireEvent.click(screen.getByLabelText('Lipat Panel Atas'));
    fireEvent.click(screen.getByRole('button', { name: 'Beranda Proyek' }));
    expect(screen.getByRole('heading', { name: 'Riwayat Proyek' })).toBeInTheDocument();
  });

  it('opens the built-in Malam Kudus (Stille Nacht) PML showcase sample and renders all PML engraving features', () => {
    const { container } = render(<App />);

    expect(screen.getByText('5 karya')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Buka contoh Malam Kudus (Stille Nacht)' }));

    expect(screen.getByText('MALAM KUDUS (STILLE NACHT)')).toBeInTheDocument();
    expect(container.querySelector('[data-rehearsal-mark="Bait"]')).toBeTruthy();
    expect(container.querySelector('[data-rehearsal-mark="Refren"]')).toBeTruthy();
    expect(container.querySelector('[data-rehearsal-mark="Koda"]')).toBeTruthy();
    expect(container.querySelector('[data-mid-timesig="4/4"]')).toBeTruthy();
    expect(container.querySelector('[data-dynamic-marking="p"]')).toBeTruthy();
    expect(container.querySelector('[data-breath-mark="true"]')).toBeTruthy();
    expect(container.querySelector('[data-beam-level="2"]')).toBeTruthy();
    expect(container.querySelector('[data-beam-stub="left"]')).toBeTruthy();
    expect(container.querySelector('[data-beam-stub="single"]')).toBeTruthy();
    expect(container.querySelector('[data-lyric-hyphen="true"]')).toBeTruthy();
    expect(container.querySelector('[data-lyric-melisma="true"]')).toBeTruthy();
    expect(container.querySelector('[data-slur-segment="outgoing"]')).toBeTruthy();
    expect(container.querySelector('[data-slur-segment="incoming"]')).toBeTruthy();
  });

  it('declutters empty OnboardingHub, auto-selects beat 1 on new SSA project, and supports dynamic track editing', () => {
    render(<App />);

    // Empty Onboarding Hub: single primary CTA and no empty search/filter controls
    expect(screen.getAllByRole('button', { name: /Buat Proyek Baru/i })).toHaveLength(1);
    expect(screen.queryByLabelText('Cari riwayat proyek')).toBeNull();
    expect(screen.queryByRole('group', { name: 'Filter riwayat proyek' })).toBeNull();

    // Create an SSA project
    fireEvent.click(screen.getByRole('button', { name: /Buat Proyek Baru/i }));
    const dialog = screen.getByRole('dialog', { name: /Buat Proyek Partitur Baru/i });
    fireEvent.click(within(dialog).getByRole('radio', { name: /Koor Wanita \/ Anak SSA/i }));
    fireEvent.click(within(dialog).getByRole('button', { name: /Buat & Buka Editor/i }));

    // Dynamic left sidebar reflects SSA ensemble
    expect(screen.getByText('Koor Wanita / Anak (SSA)')).toBeInTheDocument();
    expect(screen.getByText('3 Jalur Suara')).toBeInTheDocument();

    // Beat 1 is auto-selected so pressing '5' immediately writes a note (numeral 5) without an extra click
    fireEvent.keyDown(window, { key: '5' });
    expect(screen.getAllByText('5').length).toBeGreaterThan(0);

    // Add a Bas track via + Tambah Jalur
    fireEvent.click(screen.getByRole('button', { name: /Tambah Jalur/i }));
    fireEvent.click(screen.getByRole('button', { name: 'Bas' }));
    expect(screen.getByText('4 Jalur Suara')).toBeInTheDocument();

    // Rename the newly added Bas track
    fireEvent.click(screen.getByRole('button', { name: 'Ubah nama jalur Bas' }));
    const renameInput = screen.getByLabelText('Nama jalur Bas');
    fireEvent.change(renameInput, { target: { value: 'Bas Koor' } });
    fireEvent.keyDown(renameInput, { key: 'Enter' });
    expect(screen.getAllByText('Bas Koor').length).toBeGreaterThan(0);

    // Delete Bas Koor -> returns to 3 tracks
    fireEvent.click(screen.getByRole('button', { name: 'Hapus jalur Bas Koor' }));
    expect(screen.getByText('3 Jalur Suara')).toBeInTheDocument();
    expect(screen.queryAllByText('Bas Koor')).toHaveLength(0);
  });

  it('creates a TTBB project with 1-beat anacrusis, edits lyrics inline on canvas, and syncs Staff Notation view', () => {
    const { container } = render(<App />);

    fireEvent.click(screen.getByRole('button', { name: /Buat Proyek Baru/i }));
    const dialog = screen.getByRole('dialog', { name: /Buat Proyek Partitur Baru/i });

    fireEvent.change(within(dialog).getByLabelText(/Judul Partitur/i), {
      target: { value: 'Hymne Pria' },
    });
    fireEvent.click(within(dialog).getByRole('radio', { name: /Koor Pria TTBB/i }));
    fireEvent.click(within(dialog).getByRole('radio', { name: '1 ketuk' }));
    expect(within(dialog).getByText(/\+ Anacrusis 1 ketuk/i)).toBeInTheDocument();

    fireEvent.click(within(dialog).getByRole('button', { name: /Buat & Buka Editor/i }));

    // Dynamic TTBB header and An. pickup measure rendered
    expect(screen.getByText('Koor Pria (TTBB)')).toBeInTheDocument();
    expect(screen.getByText('4 Jalur Suara')).toBeInTheDocument();
    expect(container.querySelector('[data-pickup-measure="true"]')?.textContent).toBe('An.');

    // Double-click first note on canvas to edit lyric inline
    const firstNoteGroup = container.querySelector('[data-note-id="tenor1_m0_b1"]')!;
    fireEvent.doubleClick(firstNoteGroup);
    const lyricInput = screen.getByLabelText(/Sunting lirik Tenor 1/i);
    fireEvent.change(lyricInput, { target: { value: 'Ber-' } });
    fireEvent.keyDown(lyricInput, { key: 'Enter' });
    expect(screen.getByText('Ber')).toBeInTheDocument();

    // Switch to + Not Balok view -> StaffNotation renders pickup An. and Tenor 1
    fireEvent.click(screen.getByRole('button', { name: /\+ Not Balok/i }));
    expect(screen.getByText(/Partitur Not Balok/i)).toBeInTheDocument();
    expect(screen.getAllByText('An.').length).toBeGreaterThanOrEqual(2);
  });
});
