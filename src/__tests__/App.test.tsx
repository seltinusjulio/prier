import { describe, it, expect } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import App from '../App';

function openEditorFromOnboarding() {
  fireEvent.click(screen.getByRole('button', { name: 'Buka contoh Indonesia Raya' }));
}

describe('App integration & workflows', () => {

  it('renders workspace and handles view mode switching, sidebar collapse, toolbar collapse, sample scores, and new score', () => {
    render(<App />);
    openEditorFromOnboarding();

    expect(screen.getByText('Prier')).toBeInTheDocument();
    expect(screen.getByText('INDONESIA RAYA')).toBeInTheDocument();

    // Rename active project inline from HeaderNav
    fireEvent.click(screen.getByRole('button', { name: /Judul partitur: Indonesia Raya/i }));
    const titleInput = screen.getByLabelText('Ubah judul partitur');
    fireEvent.change(titleInput, { target: { value: 'Indonesia Raya Revisi' } });
    fireEvent.keyDown(titleInput, { key: 'Enter' });
    expect(screen.getByText('INDONESIA RAYA REVISI')).toBeInTheDocument();

    // Switch sample score via Beranda to Bagimu Negeri
    fireEvent.click(screen.getByRole('button', { name: 'Beranda Proyek' }));
    fireEvent.click(screen.getByRole('button', { name: 'Buka contoh Bagimu Negeri' }));
    expect(screen.getByText('BAGIMU NEGERI')).toBeInTheDocument();

    // Create new score via NewProjectModal quick form
    fireEvent.click(screen.getByText('Partitur Baru'));
    fireEvent.click(screen.getByRole('button', { name: /Buat & Buka Editor/i }));
    expect(screen.getByText('KOMPOSISI BARU')).toBeInTheDocument();

    // Switch view modes
    fireEvent.click(screen.getByText('Hanya Not Angka'));
    expect(screen.getByText(/Mode Lembar Penuh Not Angka/i)).toBeInTheDocument();

    fireEvent.click(screen.getByText('Tampilkan Piano Roll MIDI'));
    expect(screen.getByText(/Gulungan Piano/i)).toBeInTheDocument();

    fireEvent.click(screen.getByText('+ Not Balok'));
    expect(screen.getByText(/Partitur Not Balok/i)).toBeInTheDocument();

    fireEvent.click(screen.getByText('Dua Tampilan'));

    // Collapse toolbar & sidebar
    fireEvent.click(screen.getByTitle(/Sembunyikan \/ Lipat Palet Sunting/i));
    expect(screen.getByText('Buka Palet Sunting')).toBeInTheDocument();
    fireEvent.click(screen.getByText('Buka Palet Sunting'));

    fireEvent.click(screen.getByTitle(/Lipat Bilah Jalur/i));
    fireEvent.click(screen.getByTitle(/Buka Bilah Paduan Suara/i));

    // Collapse all top panels via HeaderNav button, use compact playback, and restore
    fireEvent.click(screen.getByLabelText('Lipat Panel Atas'));
    expect(screen.getByText('Tampilkan Panel Atas')).toBeInTheDocument();
    fireEvent.click(screen.getByLabelText('Putar'));
    fireEvent.click(screen.getByLabelText('Jeda'));
    fireEvent.click(screen.getByLabelText('Hentikan'));
    fireEvent.click(screen.getByText('Tampilkan Panel Atas'));
    expect(screen.getByLabelText('Lipat Panel Atas')).toBeInTheDocument();

    // Toggle top panels via 'f' hotkey
    fireEvent.keyDown(window, { key: 'f' });
    expect(screen.getByText('Tampilkan Panel Atas')).toBeInTheDocument();
    fireEvent.keyDown(window, { key: 'f' });
    expect(screen.getByLabelText('Lipat Panel Atas')).toBeInTheDocument();

    // Toggle Right Inspector via 'i' hotkey, edit metadata on Info tab, and resize bottom splitter via keyboard
    fireEvent.keyDown(window, { key: 'i' });
    expect(screen.getByTestId('right-inspector-panel')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('tab', { name: /Info/i }));
    fireEvent.change(screen.getByLabelText(/Komposer/i), { target: { value: 'W. R. Supratman' } });
    fireEvent.keyDown(window, { key: 'i' });
    expect(screen.queryByTestId('right-inspector-panel')).toBeNull();

    const splitter = screen.getByTestId('bottom-panel-splitter');
    fireEvent.keyDown(splitter, { key: 'ArrowUp' });
    fireEvent.keyDown(splitter, { key: 'ArrowDown' });
  });

  it('handles keyboard shortcuts for navigation, note insertion, octave/chromatic edits, durations, copy/paste, and modals', () => {
    const { container } = render(<App />);
    openEditorFromOnboarding();

    // Open & close modals via hotkeys
    fireEvent.keyDown(window, { key: '?' });
    expect(screen.getByText('Panduan Pintasan Papan Ketik (Keyboard Shortcuts)')).toBeInTheDocument();
    fireEvent.keyDown(window, { key: 'Escape' });

    fireEvent.keyDown(window, { key: 'a' });
    expect(screen.getByText(/Estetika Visual & Tipografi Partitur/i)).toBeInTheDocument();
    fireEvent.click(screen.getByText('Terapkan Estetika Partitur'));

    fireEvent.keyDown(window, { key: 't' });
    expect(screen.getByText(/Transposisi Nada & Partitur/i)).toBeInTheDocument();
    fireEvent.click(screen.getByText('Terapkan Transposisi'));

    fireEvent.keyDown(window, { key: 'l' });
    expect(screen.getByText(/Mesin Pemenggal Suku Kata Lirik Indonesia/i)).toBeInTheDocument();
    fireEvent.keyDown(window, { key: 'Escape' });

    fireEvent.keyDown(window, { key: 'k' });
    expect(screen.getByText(/Panel Akor & Harmoni Paduan Suara/i)).toBeInTheDocument();
    fireEvent.keyDown(window, { key: 'Escape' });

    // Cycle track ('v'), collapse sidebar ('b'), add measure ('m'), toggle playback (Space)
    fireEvent.keyDown(window, { key: 'v' });
    fireEvent.keyDown(window, { key: 'b' });
    fireEvent.keyDown(window, { key: 'b' });
    fireEvent.keyDown(window, { key: 'm' });
    fireEvent.keyDown(window, { key: ' ', code: 'Space' });
    fireEvent.keyDown(window, { key: ' ', code: 'Space' });

    // Insert note with digit key & extension dot
    fireEvent.keyDown(window, { key: '5' });
    fireEvent.keyDown(window, { key: '.' });

    // Navigate notes & range select
    fireEvent.keyDown(window, { key: 'ArrowRight' });
    fireEvent.keyDown(window, { key: 'ArrowRight' });
    fireEvent.keyDown(window, { key: 'ArrowLeft' });
    fireEvent.keyDown(window, { key: 'Tab' });
    fireEvent.keyDown(window, { key: 'Tab', shiftKey: true });

    // Edit octave, chromatic, durations on selected note
    fireEvent.keyDown(window, { key: 'ArrowUp' });
    fireEvent.keyDown(window, { key: 'ArrowDown' });
    fireEvent.keyDown(window, { key: 'ArrowUp', altKey: true });
    fireEvent.keyDown(window, { key: 'ArrowDown', altKey: true });
    fireEvent.keyDown(window, { key: '0', altKey: true });
    fireEvent.keyDown(window, { key: '3' });
    fireEvent.keyDown(window, { key: 'e' });
    fireEvent.keyDown(window, { key: 's' });
    fireEvent.keyDown(window, { key: 'h' });
    fireEvent.keyDown(window, { key: 'w' });
    fireEvent.keyDown(window, { key: 'q' });
    fireEvent.keyDown(window, { key: '[' });
    fireEvent.keyDown(window, { key: ']' });

    // Range expand & Copy / Paste
    fireEvent.keyDown(window, { key: 'ArrowRight', shiftKey: true });
    fireEvent.keyDown(window, { key: 'c', ctrlKey: true });
    fireEvent.keyDown(window, { key: 'v', ctrlKey: true });

    // Delete selected range
    fireEvent.keyDown(window, { key: 'Delete' });

    // Deselect with Escape
    fireEvent.keyDown(window, { key: 'Escape' });

    // Measure header click -> copy/paste/delete measure
    const measHeader = container.querySelector('.group\\/meas-hdr');
    if (measHeader) {
      fireEvent.click(measHeader);
      fireEvent.keyDown(window, { key: 'c', ctrlKey: true });
      fireEvent.keyDown(window, { key: 'v', ctrlKey: true });
      fireEvent.keyDown(window, { key: 'Backspace' });
    }
  });

  it('handles chord lane clicks, slur inspector creation/update/delete, track mixer, playback, and BPM/key changes', () => {
    const { container } = render(<App />);
    openEditorFromOnboarding();

    // Click playback controls
    fireEvent.click(screen.getByText('Putar'));
    fireEvent.click(screen.getByText('Jeda'));
    fireEvent.click(screen.getByTitle(/Hentikan/i));
    fireEvent.click(screen.getByText('Metronom'));

    // Change Key root & typography dropdown
    const selects = screen.getAllByRole('combobox');
    fireEvent.change(selects[0], { target: { value: 'C' } });
    fireEvent.change(selects[1], { target: { value: 'modern-sans' } });

    // Track manager mute/solo/volume
    fireEvent.click(screen.getAllByText('M')[0]);
    fireEvent.click(screen.getAllByText('S').filter(el => el.tagName === 'BUTTON')[0]);
    fireEvent.change(screen.getAllByRole('slider')[1], { target: { value: '0.6' } });

    // Select a note and open slur inspector to create & delete slur
    const noteEl = container.querySelector('svg .group');
    if (noteEl) {
      fireEvent.click(noteEl);
      fireEvent.click(screen.getByTitle(/Panel Busur Legato/i));
      fireEvent.click(screen.getByText('+ Buat Busur Legato (Slur)'));
      fireEvent.click(screen.getByText('Hapus Busur'));
    }

    // Add chord on chord lane, delete it via Del key, then re-add & apply progression
    const chordLane = container.querySelector('.group\\/chord-lane rect');
    if (chordLane) {
      fireEvent.click(chordLane, { clientX: 20 });
      fireEvent.click(screen.getByText('Hapus Akor'));
      fireEvent.click(chordLane, { clientX: 20 });
      fireEvent.keyDown(window, { key: 'Delete' });
      fireEvent.click(screen.getByText('Terapkan ke Partitur'));
    }

    // Undo & Redo buttons
    fireEvent.click(screen.getByTitle(/Urungkan Perubahan/i));
    fireEvent.click(screen.getByTitle(/Ulangi Perubahan/i));

    // Zoom in, zoom out, BPM slider, Aesthetics button in PlaybackControls, Export button in Header
    fireEvent.click(screen.getByTitle('Perbesar Tampilan'));
    fireEvent.click(screen.getByTitle('Perkecil Tampilan'));
    const sliders = screen.getAllByRole('slider');
    fireEvent.change(sliders[0], { target: { value: '120' } });

    // Hide Piano Roll directly from unified Piano Roll header & restore
    fireEvent.click(screen.getByRole('button', { name: /Sembunyikan Piano Roll/i }));
    fireEvent.click(screen.getByText('Tampilkan Piano Roll MIDI'));

    // Open all modals & close via their close/Batal/Tutup buttons + test isAnyModalOpen guard
    fireEvent.click(screen.getByTitle(/Kustomisasi Estetika Visual/i));
    fireEvent.keyDown(window, { key: 'x' });
    fireEvent.click(screen.getByText('Batal'));

    fireEvent.click(screen.getByText('Ekspor Partitur'));
    fireEvent.click(screen.getByText('Tutup'));

    fireEvent.keyDown(window, { key: '?' });
    fireEvent.click(screen.getByText('Mengerti, Tutup'));

    fireEvent.keyDown(window, { key: 't' });
    fireEvent.click(screen.getByText('Batal'));

    fireEvent.keyDown(window, { key: 'l' });
    fireEvent.click(screen.getByText('Terapkan Suku Kata ke Partitur'));

    // Open chord panel & close with Escape
    fireEvent.keyDown(window, { key: 'k' });
    fireEvent.keyDown(window, { key: 'Escape' });

    // Open chord panel, edit chord symbol (handleUpdateChord)
    const laneRect = container.querySelector('.group\\/chord-lane rect');
    if (laneRect) {
      fireEvent.click(laneRect, { clientX: 20 });
      fireEvent.change(screen.getByPlaceholderText(/Contoh: C, G7/i), { target: { value: 'Am7' } });
    }
  });

  it('handles file upload (JSON & MusicXML), Shift+click range copy/paste overflow, PianoRoll edits, and edge keyboard paths', () => {
    const OrigFileReader = globalThis.FileReader;
    let mockContent = '';
    globalThis.FileReader = class {
      onload: ((ev: any) => void) | null = null;
      readAsText() {
        this.onload?.({ target: { result: mockContent } });
      }
    } as any;

    try {
      const { container } = render(<App />);
      openEditorFromOnboarding();

      // Input focus should ignore hotkeys
      const fileInput = container.querySelector('input[type="file"]') as HTMLInputElement;
      fireEvent.keyDown(fileInput, { key: '?' });
      expect(screen.queryByText('Panduan Pintasan Papan Ketik (Keyboard Shortcuts)')).toBeNull();

      // Upload invalid JSON syntax
      mockContent = '{broken json';
      fireEvent.change(fileInput, { target: { files: [new File([mockContent], 'bad.prier')] } });
      expect(screen.getByText(/Format file proyek \.prier tidak valid/i)).toBeInTheDocument();

      // Upload syntactically valid JSON with invalid score schema
      mockContent = JSON.stringify({ metadata: { title: '' }, tracks: [] });
      fireEvent.change(fileInput, { target: { files: [new File([mockContent], 'empty-schema.prier')] } });
      expect(screen.getByText(/Format file proyek \.prier tidak valid/i)).toBeInTheDocument();

      // Upload legacy v0 raw JSON -> shows upgrade confirmation dialog before opening
      mockContent = JSON.stringify({
        metadata: {
          title: 'Proyek Impor JSON',
          subtitle: '',
          composer: 'Anonim',
          arranger: '',
          lyricist: '',
          keyRoot: 'C',
          keyMode: 'major',
          timeSignature: { beats: 4, beatType: 4 },
          bpm: 100,
          tempoMarking: 'Moderato',
          typographyPreset: 'classic-serif',
          fontSize: 16,
          lineSpacing: 1.25,
        },
        tracks: [
          {
            id: 'soprano',
            name: 'Sopran',
            shortName: 'S',
            clef: 'treble',
            color: '#38BDF8',
            volume: 0.9,
            muted: false,
            solo: false,
            measures: [
              {
                id: 'm1',
                measureNumber: 1,
                barlineType: 'single',
                notes: [
                  { id: 'n1', numeral: 1, octave: 0, accidental: 'natural', duration: 2, offset: 0, midiPitch: 60 },
                  { id: 'n2', numeral: 2, octave: 0, accidental: 'natural', duration: 2, offset: 2, midiPitch: 62 },
                ],
              },
              {
                id: 'm2',
                measureNumber: 2,
                barlineType: 'final',
                notes: [
                  { id: 'n3', numeral: 3, octave: 0, accidental: 'natural', duration: 4, offset: 0, midiPitch: 64 },
                ],
              },
            ],
          },
        ],
        chords: [],
        slurTies: [],
      });
      fireEvent.change(fileInput, { target: { files: [new File([mockContent], 'proj.json')] } });
      expect(screen.getByText('Upgrade Format Berkas .prier')).toBeInTheDocument();
      fireEvent.click(screen.getByRole('button', { name: /Upgrade & Buka di Editor/i }));
      expect(screen.getByText('PROYEK IMPOR JSON')).toBeInTheDocument();

      // Upload invalid MusicXML
      mockContent = '<invalid/>';
      fireEvent.change(fileInput, { target: { files: [new File([mockContent], 'bad.musicxml')] } });
      expect(screen.getByText(/Gagal mengimpor file MusicXML/i)).toBeInTheDocument();

      // Upload valid MusicXML
      mockContent = `<?xml version="1.0"?>
        <score-partwise version="3.1">
          <work><work-title>Lagu XML</work-title></work>
          <part-list><score-part id="P1"><part-name>Sopran</part-name></score-part></part-list>
          <part id="P1">
            <measure number="1">
              <attributes><divisions>4</divisions><time><beats>4</beats><beat-type>4</beat-type></time></attributes>
              <note><pitch><step>C</step><octave>4</octave></pitch><duration>4</duration></note>
              <note><pitch><step>D</step><octave>4</octave></pitch><duration>4</duration></note>
              <note><pitch><step>E</step><octave>4</octave></pitch><duration>4</duration></note>
              <note><pitch><step>F</step><octave>4</octave></pitch><duration>4</duration></note>
            </measure>
          </part>
        </score-partwise>`;
      fireEvent.change(fileInput, { target: { files: [new File([mockContent], 'ok.musicxml')] } });
      expect(screen.getByText('LAGU XML')).toBeInTheDocument();

      // Paste with empty clipboard shows toast
      fireEvent.keyDown(window, { key: 'v', ctrlKey: true });
      expect(screen.getByText(/Papan klip kosong/i)).toBeInTheDocument();

      // Shift+click range selection, copy, paste without measure selected (overflows into new measure!)
      const notes = container.querySelectorAll('svg g.cursor-pointer.group');
      expect(notes.length).toBeGreaterThanOrEqual(3);
      fireEvent.click(notes[0]);
      fireEvent.click(notes[2], { shiftKey: true });
      fireEvent.keyDown(window, { key: 'c', ctrlKey: true });
      fireEvent.click(notes[2]);
      fireEvent.keyDown(window, { key: 'v', ctrlKey: true });

      // Navigate across measures and use Shift+ArrowLeft, Delete single note via toolbar button
      fireEvent.keyDown(window, { key: 'ArrowLeft' });
      fireEvent.keyDown(window, { key: 'ArrowLeft', shiftKey: true });
      fireEvent.keyDown(window, { key: 'Tab' });
      fireEvent.keyDown(window, { key: 'Tab', shiftKey: true });

      // Open slur inspector and create a slur from selected note, then delete via Delete key
      fireEvent.click(notes[0]);
      fireEvent.click(screen.getByTitle(/Panel Busur Legato/i));
      fireEvent.click(screen.getByText('+ Buat Pengikat Nada (Tie)'));
      fireEvent.keyDown(window, { key: 'Delete' });
      // Escape closes open slur inspector & chord panel
      fireEvent.keyDown(window, { key: 'Escape' });

      // PianoRoll note add, right-edge duration drag, Quantize, & right-click delete
      const prRows = container.querySelectorAll('.cursor-crosshair');
      if (prRows.length > 0) {
        fireEvent.click(prRows[0], { clientX: 60 });
      }
      const resizeHandle = container.querySelector('[data-testid^="note-resize-handle-"]');
      if (resizeHandle) {
        fireEvent.mouseDown(resizeHandle, { clientX: 100 });
        fireEvent.mouseMove(window, { clientX: 152 });
        fireEvent.mouseUp(window);
      }
      const quantizeBtn = screen.queryByRole('button', { name: /Quantize/i });
      if (quantizeBtn) {
        fireEvent.click(screen.getByText('1.0'));
        fireEvent.click(quantizeBtn);
      }
      const prDeleteBtn = container.querySelector('button[title="Hapus"]');
      if (prDeleteBtn) {
        fireEvent.click(prDeleteBtn);
      }

      // New project modal creation & measure delete
      fireEvent.click(screen.getByText('Partitur Baru'));
      fireEvent.click(screen.getByRole('button', { name: /Buat & Buka Editor/i }));
      const measHeader = container.querySelector('.group\\/meas-hdr');
      if (measHeader) {
        fireEvent.click(measHeader);
        fireEvent.keyDown(window, { key: 'Backspace' });
      }
      // Inserting notes and testing slur alert when last note has no next note
      fireEvent.keyDown(window, { key: '1' });
      fireEvent.keyDown(window, { key: 'Escape' });
      fireEvent.keyDown(window, { key: '2' });
      const lastNotes = container.querySelectorAll('svg g.cursor-pointer.group');
      fireEvent.click(lastNotes[lastNotes.length - 1]);
      fireEvent.click(screen.getByTitle(/Panel Busur Legato/i));
      fireEvent.click(screen.getByText('+ Buat Busur Legato (Slur)'));
      expect(screen.getByText(/Pilih not yang memiliki nada berikutnya/i)).toBeInTheDocument();
      // Delete single note via toolbar 'Hapus'
      fireEvent.click(screen.getByText('Hapus'));
    } finally {
      globalThis.FileReader = OrigFileReader;
    }
  });

  it('covers measure-to-measure paste, multi-measure delete, track cycling, duration brackets, and panel close buttons', () => {
    const { container } = render(<App />);
    openEditorFromOnboarding();

    // Empty file change early return
    const fileInput = container.querySelector('input[type="file"]') as HTMLInputElement;
    fireEvent.change(fileInput, { target: { files: [] } });

    // Cycle track across all 4 SATB voices with 'v'
    fireEvent.keyDown(window, { key: 'v' });
    fireEvent.keyDown(window, { key: 'v' });
    fireEvent.keyDown(window, { key: 'v' });
    fireEvent.keyDown(window, { key: 'v' });

    // Navigation & expandSelection with no prior selection
    fireEvent.keyDown(window, { key: 'ArrowLeft' });
    fireEvent.keyDown(window, { key: 'Escape' });
    fireEvent.keyDown(window, { key: 'ArrowRight' });
    fireEvent.keyDown(window, { key: 'Escape' });
    fireEvent.keyDown(window, { key: 'ArrowRight', shiftKey: true });

    // Edit rest numeral '0' when selected, then octave/chromatic guards on rest note
    fireEvent.keyDown(window, { key: '0' });
    fireEvent.keyDown(window, { key: 'ArrowUp' });
    fireEvent.keyDown(window, { key: 'ArrowDown' });
    fireEvent.keyDown(window, { key: 'ArrowUp', altKey: true });
    fireEvent.keyDown(window, { key: 'ArrowDown', altKey: true });
    fireEvent.keyDown(window, { key: '0', altKey: true });

    // Bracket duration changes on >1 and <1
    fireEvent.keyDown(window, { key: '2' });
    fireEvent.keyDown(window, { key: 'h' }); // duration 2.0
    fireEvent.keyDown(window, { key: '[' }); // 2.0 -> 1.0
    fireEvent.keyDown(window, { key: 'e' }); // duration 0.5
    fireEvent.keyDown(window, { key: ']' }); // 0.5 -> 1.0
    fireEvent.keyDown(window, { key: 'Escape' });

    // Insert rest note with '0' when nothing selected
    fireEvent.keyDown(window, { key: '0' });

    // Copy entire measure 1 and paste onto measure 2, then delete measure 2 (multi-measure score)
    const measHeaders = container.querySelectorAll('.group\\/meas-hdr');
    if (measHeaders.length >= 3) {
      fireEvent.click(measHeaders[0]);
      fireEvent.keyDown(window, { key: 'c', ctrlKey: true });
      fireEvent.click(measHeaders[1]);
      fireEvent.keyDown(window, { key: 'v', ctrlKey: true });
      fireEvent.click(measHeaders[2]);
      fireEvent.keyDown(window, { key: 'Delete' });
    }

    // Open chord panel via toolbar, close via X button
    fireEvent.click(screen.getByTitle(/Panel Input Akor Harmoni/i));
    const chordClose = container.querySelector('.lucide-x')?.closest('button');
    if (chordClose) fireEvent.click(chordClose);

    // Select a note, create slur, drag apex handle on EngravingCanvas, Escape closes slur inspector, click slur, close with X
    const firstNote = container.querySelector('svg g.cursor-pointer.group')!;
    fireEvent.click(firstNote);
    fireEvent.click(screen.getByTitle(/Panel Busur Legato/i));
    fireEvent.click(screen.getByText('+ Buat Busur Legato (Slur)'));

    const svg = container.querySelector('svg')!;
    const apex = container.querySelector('.cursor-ns-resize');
    if (apex) {
      fireEvent.mouseDown(apex, { clientY: 120 });
      fireEvent.mouseMove(svg, { clientY: 100 });
      fireEvent.mouseUp(svg);
    }

    fireEvent.keyDown(window, { key: 'Escape' });
    const slurEl = container.querySelector('.group\\/slur');
    if (slurEl) {
      fireEvent.click(slurEl);
      const slurClose = container.querySelector('.lucide-x')?.closest('button');
      if (slurClose) fireEvent.click(slurClose);
    }

    // HeaderNav Aesthetics & Import buttons
    fireEvent.click(screen.getByTitle(/Kustomisasi Estetika Visual/i));
    fireEvent.click(screen.getByText('Batal'));
    fireEvent.click(screen.getByTitle(/impor MusicXML/i));
  });

  it('guards oversized uploads, handles FileReader errors, catches global async errors, and supports crash recovery banner', async () => {
    const { saveRecoveryDraft, AUTOSAVE_STORAGE_KEY } = await import('../utils/recoveryStorage');
    const { BAGIMU_NEGERI_SCORE } = await import('../utils/sampleScores');

    // 1. Seed recovery draft before mounting App and verify 1-click restore
    saveRecoveryDraft(BAGIMU_NEGERI_SCORE);
    const { container, unmount } = render(<App />);

    expect(screen.getByRole('region', { name: /Pemulihan Draf Tersimpan/i })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Pulihkan Draf/i }));
    expect(screen.getByText('BAGIMU NEGERI')).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent(/Draf terakhir dipulihkan: Bagimu Negeri/i);
    expect(screen.queryByRole('region', { name: /Pemulihan Draf Tersimpan/i })).toBeNull();

    // 2. Oversized file (> 5 MB) rejected before reading
    const fileInput = container.querySelector('input[type="file"]') as HTMLInputElement;
    const hugeFile = new File(['x'], 'oversized.prier');
    Object.defineProperty(hugeFile, 'size', { value: 6 * 1024 * 1024 });
    fireEvent.change(fileInput, { target: { files: [hugeFile] } });
    expect(screen.getByRole('alert')).toHaveTextContent(/Ukuran berkas melebihi batas maksimum/i);

    // 3. FileReader.onerror surfaces error toast
    const OrigFileReader = globalThis.FileReader;
    globalThis.FileReader = class {
      onload: ((ev: any) => void) | null = null;
      onerror: (() => void) | null = null;
      readAsText() {
        this.onerror?.();
      }
    } as any;
    try {
      fireEvent.change(fileInput, { target: { files: [new File(['abc'], 'broken-read.prier')] } });
      expect(screen.getByRole('alert')).toHaveTextContent(/Gagal membaca berkas/i);
    } finally {
      globalThis.FileReader = OrigFileReader;
    }

    // 4. Global window error and unhandledrejection events surface error toasts
    act(() => {
      window.dispatchEvent(new ErrorEvent('error', { message: 'Simulasi error global' }));
    });
    expect(screen.getByRole('alert')).toHaveTextContent(/Gangguan tak terduga: Simulasi error global/i);

    act(() => {
      const rejectionWithError = Object.assign(new Event('unhandledrejection'), {
        reason: new Error('Promise gagal'),
      });
      window.dispatchEvent(rejectionWithError);
    });
    expect(screen.getByRole('alert')).toHaveTextContent(/Operasi terhenti: Promise gagal/i);

    act(() => {
      const rejectionWithString = Object.assign(new Event('unhandledrejection'), {
        reason: 'Koneksi terputus',
      });
      window.dispatchEvent(rejectionWithString);
    });
    expect(screen.getByRole('alert')).toHaveTextContent(/Operasi terhenti: Koneksi terputus/i);

    act(() => {
      const rejectionWithUnknown = Object.assign(new Event('unhandledrejection'), {
        reason: { code: 500 },
      });
      window.dispatchEvent(rejectionWithUnknown);
    });
    expect(screen.getByRole('alert')).toHaveTextContent(/Operasi asinkron gagal diselesaikan/i);

    unmount();

    // 5. Dismissing recovery banner clears localStorage and hides banner
    saveRecoveryDraft(BAGIMU_NEGERI_SCORE);
    render(<App />);
    expect(screen.getByRole('region', { name: /Pemulihan Draf Tersimpan/i })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Abaikan/i }));
    expect(screen.queryByRole('region', { name: /Pemulihan Draf Tersimpan/i })).toBeNull();
    expect(window.localStorage.getItem(AUTOSAVE_STORAGE_KEY)).toBeNull();

    // Enter editor to test Vocal Studio controls
    openEditorFromOnboarding();

    // 6. Vocal playback engine switching & Vocal Studio workflow
    fireEvent.click(screen.getByRole('button', { name: 'Vokal Cepat' }));
    expect(screen.getByRole('status')).toHaveTextContent(/Mode Vokal Cepat/i);

    fireEvent.click(screen.getByRole('button', { name: 'Suara Manusia' }));
    expect(screen.getByRole('dialog', { name: /Studio Vokal Offline/i })).toBeInTheDocument();

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('dialog', { name: /Studio Vokal Offline/i })).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: /Studio Vokal/i }));
    expect(screen.getByRole('dialog', { name: /Studio Vokal Offline/i })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Latin' }));
    fireEvent.change(screen.getByLabelText('Kecerahan Vokal'), { target: { value: '0.3' } });
    fireEvent.click(screen.getByRole('button', { name: 'Tutup' }));
    fireEvent.click(screen.getByRole('button', { name: 'Instrumen' }));
  });
});
