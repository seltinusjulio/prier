import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, act, within } from '@testing-library/react';
import App from '../App';
import { ErrorBoundary } from '../components/ErrorBoundary';
import { audioEngine } from '../utils/audioSynth';
import { AUTOSAVE_STORAGE_KEY } from '../utils/recoveryStorage';

describe('End-to-End Chained Stability & Resilience Workflows', () => {
  afterEach(() => {
    audioEngine.stop();
    audioEngine.clearHumanVocalAudio();
    vi.restoreAllMocks();
    window.localStorage.clear();
  });

  it('survives a full multi-feature composer workflow from editing to vocal studio, undo/redo, and draft recovery', async () => {
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});

    const { unmount } = render(<App />);

    // 0. Launch into editor from Onboarding Hub via built-in sample
    fireEvent.click(screen.getByRole('button', { name: 'Buka contoh Indonesia Raya' }));

    // 1. Change tempo BPM and add a new measure (triggers dirty state & undo history)
    const bpmInput = screen.getByLabelText('Tempo BPM');
    fireEvent.change(bpmInput, { target: { value: '112' } });
    expect(bpmInput).toHaveValue(112);

    fireEvent.click(screen.getByText('+ Birama'));

    // 2. Apply Indonesian lyrics via LyricModal
    fireEvent.click(screen.getByText('Lirik'));
    const lyricArea = screen.getByLabelText(/Teks Lirik Lagu/i);
    fireEvent.change(lyricArea, { target: { value: 'Mari bernyanyi bersama dengan penuh sukacita' } });
    fireEvent.click(screen.getByText('Terapkan Suku Kata ke Partitur'));

    // 3. Transpose +2 semitones via TransposeModal
    fireEvent.click(screen.getByText('Transposisi'));
    fireEvent.click(screen.getByText('+2 Satu Nada Penuh (+2)'));
    fireEvent.click(screen.getByText('Terapkan Transposisi'));

    // 4. Switch to Piano Roll & execute Quantize
    fireEvent.click(screen.getByText('Piano Roll'));
    fireEvent.click(screen.getByText('Quantize'));

    // 5. Switch playback mode to Vokal Cepat, play & stop cleanly
    fireEvent.click(screen.getByText('Vokal Cepat'));
    fireEvent.click(screen.getByTitle(/Putar Audio Not Angka/i));
    await waitFor(() => {
      expect(screen.getByTitle(/Jeda Pemutaran/i)).toBeInTheDocument();
    });
    fireEvent.click(screen.getByTitle(/Hentikan dan Kembali ke Awal/i));

    // 6. Open Studio Vokal, switch language to Latin, export .ustx & .ds, load human WAV stem
    fireEvent.click(screen.getByText('Studio Vokal'));
    const vocalDialog = screen.getByRole('dialog', { name: 'Studio Vokal Offline' });
    fireEvent.click(within(vocalDialog).getByText('Latin'));
    fireEvent.click(within(vocalDialog).getByText('Suara Manusia (DiffSinger / OpenUTAU)'));
    fireEvent.click(within(vocalDialog).getByText('Unduh OpenUTAU (.ustx)'));
    expect(
      within(vocalDialog).getByText(/Proyek OpenUTAU \(\.ustx\) berhasil diunduh/i)
    ).toBeInTheDocument();
    fireEvent.click(within(vocalDialog).getByText('Unduh DiffSinger (.ds)'));
    expect(
      within(vocalDialog).getByText(/Skor DiffSinger \(\.ds\) berhasil diunduh/i)
    ).toBeInTheDocument();

    // Upload rendered WAV human vocal stem
    const wavInput = within(vocalDialog).getByTestId('human-vocal-file-input');
    const wavFile = new File([new Uint8Array(64)], 'kidung_satb.wav', { type: 'audio/wav' });
    Object.defineProperty(wavFile, 'arrayBuffer', {
      value: () => Promise.resolve(new ArrayBuffer(64)),
    });
    fireEvent.change(wavInput, { target: { files: [wavFile] } });
    await waitFor(() => {
      expect(within(vocalDialog).getByText(/Audio suara manusia dimuat/i)).toBeInTheDocument();
    });

    // Close Studio Vokal, change BPM again -> human vocal should be flagged stale when reopened
    fireEvent.click(screen.getByLabelText('Tutup Studio Vokal'));
    fireEvent.change(screen.getByLabelText('Tempo BPM'), { target: { value: '124' } });

    // Wait for auto-save draft debounce (1200ms) to persist to localStorage
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 1350));
    });
    expect(window.localStorage.getItem(AUTOSAVE_STORAGE_KEY)).toContain('"bpm":124');

    // Reopen Studio Vokal to verify stale audio alert triggers after score mutation
    fireEvent.click(screen.getByText('Studio Vokal'));
    fireEvent.click(screen.getByText('Suara Manusia (DiffSinger / OpenUTAU)'));
    expect(
      screen.getByText(/Partitur atau lirik berubah sejak audio terakhir dimuat/i)
    ).toBeInTheDocument();
    fireEvent.click(screen.getByLabelText('Tutup Studio Vokal'));

    // 7. Stress Undo / Redo cycle without crashing or corrupting state
    const undoBtn = screen.getByTitle(/Urungkan Perubahan/i);
    const redoBtn = screen.getByTitle(/Ulangi Perubahan/i);
    fireEvent.click(undoBtn);
    fireEvent.click(undoBtn);
    fireEvent.click(redoBtn);
    fireEvent.click(redoBtn);
    expect(screen.getByLabelText('Tempo BPM')).toHaveValue(124);

    // 8. Simulate browser reload: unmount & remount -> verify 1-click draft recovery restores state
    unmount();
    render(<App />);
    expect(screen.getByText(/Draf tersimpan otomatis ditemukan/i)).toBeInTheDocument();
    fireEvent.click(screen.getByText('Pulihkan Draf'));
    expect(screen.getByLabelText('Tempo BPM')).toHaveValue(124);
  }, 20000);

  it('isolates a crashing child panel inside ErrorBoundary while sibling workspace controls remain interactive', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const onSiblingAction = vi.fn();

    const BrokenPanel = () => {
      throw new Error('Crash simulasi di panel kanvas');
    };

    render(
      <div>
        <button type="button" onClick={onSiblingAction}>
          Simpan Proyek
        </button>
        <ErrorBoundary variant="panel" panelName="Kanvas Notasi">
          <BrokenPanel />
        </ErrorBoundary>
      </div>
    );

    expect(screen.getByText(/Kanvas Notasi Mengalami Gangguan/i)).toBeInTheDocument();
    fireEvent.click(screen.getByText('Simpan Proyek'));
    expect(onSiblingAction).toHaveBeenCalledTimes(1);
  });
});
