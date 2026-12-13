import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import * as tauriCore from '@tauri-apps/api/core';
import * as tauriDialog from '@tauri-apps/plugin-dialog';
import { VocalStudioModal } from '../VocalStudioModal';
import { INDONESIA_RAYA_SCORE } from '../../utils/sampleScores';
import { audioEngine } from '../../utils/audioSynth';
import { encodeMonoPcmToWavBlob } from '../../utils/vocalQualityTest';

function toBase64(bytes: Uint8Array): string {
  let bin = '';
  for (let i = 0; i < bytes.length; i++) {
    bin += String.fromCharCode(bytes[i]);
  }
  return btoa(bin);
}

describe('VocalStudioModal', () => {
  beforeEach(() => {
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
  });

  afterEach(() => {
    audioEngine.clearHumanVocalAudio();
    audioEngine.stop();
    vi.clearAllMocks();
    vi.restoreAllMocks();
    delete (window as unknown as Record<string, unknown>).__TAURI_INTERNALS__;
  });

  it('returns null when closed', () => {
    const { container } = render(
      <VocalStudioModal
        isOpen={false}
        onClose={vi.fn()}
        score={INDONESIA_RAYA_SCORE}
        activeTrackId="soprano"
        playbackMode="instrument"
        onChangePlaybackMode={vi.fn()}
        vocalLanguage="id"
        onChangeVocalLanguage={vi.fn()}
        onUpdateTrackVocalSettings={vi.fn()}
        humanAudioFingerprint={null}
        onHumanAudioChanged={vi.fn()}
        onPlayScore={vi.fn()}
      />
    );
    expect(container.firstChild).toBeNull();
  });

  it('handles language switching, track formant settings, phoneme inspection, and track vocal audition', () => {
    const onChangeVocalLanguage = vi.fn();
    const onUpdateTrackVocalSettings = vi.fn();
    const onPlayScore = vi.fn();
    const onChangePlaybackMode = vi.fn();

    render(
      <VocalStudioModal
        isOpen={true}
        initialTab="phonemes"
        onClose={vi.fn()}
        score={INDONESIA_RAYA_SCORE}
        activeTrackId="soprano"
        playbackMode="vocal-formant"
        onChangePlaybackMode={onChangePlaybackMode}
        vocalLanguage="id"
        onChangeVocalLanguage={onChangeVocalLanguage}
        onUpdateTrackVocalSettings={onUpdateTrackVocalSettings}
        humanAudioFingerprint={null}
        onHumanAudioChanged={vi.fn()}
        onPlayScore={onPlayScore}
      />
    );

    expect(screen.getByText(/Studio Vokal Bernyanyi/i)).toBeInTheDocument();

    // Switch vocal language to Latin and English
    fireEvent.click(screen.getByRole('button', { name: 'Latin' }));
    expect(onChangeVocalLanguage).toHaveBeenCalledWith('la');

    fireEvent.click(screen.getByRole('button', { name: 'Inggris' }));
    expect(onChangeVocalLanguage).toHaveBeenCalledWith('en');

    // Adjust track formant sliders & voicebank name
    fireEvent.change(screen.getByLabelText('Kecerahan Vokal'), { target: { value: '0.4' } });
    expect(onUpdateTrackVocalSettings).toHaveBeenCalledWith('soprano', { brightness: 0.4 });

    fireEvent.change(screen.getByLabelText('Vibrato Halus'), { target: { value: '0.6' } });
    expect(onUpdateTrackVocalSettings).toHaveBeenCalledWith('soprano', { vibratoDepth: 0.6 });

    fireEvent.change(screen.getByLabelText('Nama Paket Suara'), { target: { value: 'Nusantara_Sopran' } });
    expect(onUpdateTrackVocalSettings).toHaveBeenCalledWith('soprano', { voicebankName: 'Nusantara_Sopran' });

    // Switch inspected track & audition track vocals
    fireEvent.change(screen.getByLabelText('Pilih Jalur Suara'), { target: { value: 'alto' } });
    fireEvent.click(screen.getByRole('button', { name: /Uji Vokal/i }));
    expect(screen.getByRole('status')).toHaveTextContent(/Memutar pratinjau vokal formant/i);

    // Click Putar Partitur
    fireEvent.click(screen.getByRole('button', { name: /Putar Partitur/i }));
    expect(onPlayScore).toHaveBeenCalledTimes(1);
  });

  it('handles OpenUTAU/DiffSinger exports, voicebank scan notice, WAV audio upload, stale alert, and deletion', async () => {
    const onHumanAudioChanged = vi.fn();
    const onChangePlaybackMode = vi.fn();

    render(
      <VocalStudioModal
        isOpen={true}
        initialTab="human"
        onClose={vi.fn()}
        score={INDONESIA_RAYA_SCORE}
        activeTrackId="soprano"
        playbackMode="instrument"
        onChangePlaybackMode={onChangePlaybackMode}
        vocalLanguage="id"
        onChangeVocalLanguage={vi.fn()}
        onUpdateTrackVocalSettings={vi.fn()}
        humanAudioFingerprint="stale000"
        onHumanAudioChanged={onHumanAudioChanged}
        onPlayScore={vi.fn()}
      />
    );

    // Export OpenUTAU .ustx and DiffSinger .ds
    fireEvent.click(screen.getByRole('button', { name: /Unduh OpenUTAU/i }));
    expect(screen.getByRole('status')).toHaveTextContent(/OpenUTAU/i);

    fireEvent.click(screen.getByRole('button', { name: /Unduh DiffSinger/i }));
    expect(screen.getByRole('status')).toHaveTextContent(/DiffSinger/i);

    // Web mode voicebank scan guidance
    fireEvent.click(screen.getByRole('button', { name: /Pindai Folder Paket Suara/i }));
    expect(screen.getByRole('status')).toHaveTextContent(/Windows portabel/i);

    // Web mode CLI guidance & config controls
    fireEvent.click(screen.getByRole('button', { name: 'DiffSinger CLI' }));
    fireEvent.change(screen.getByLabelText('Lokasi Berkas Eksekusi CLI'), {
      target: { value: 'C:\\DiffSinger\\diffsinger-cli.exe' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Pilih Berkas/i }));
    expect(screen.getByRole('status')).toHaveTextContent(/aplikasi desktop Tauri/i);
    fireEvent.click(screen.getByRole('button', { name: /Render Suara Manusia \(CLI\)/i }));
    expect(screen.getByRole('status')).toHaveTextContent(/Eksekusi render CLI/i);

    // Reject unsupported audio file format
    const fileInput = screen.getByTestId('human-vocal-file-input') as HTMLInputElement;
    const badFile = new File(['abc'], 'invalid.txt', { type: 'text/plain' });
    fireEvent.change(fileInput, { target: { files: [badFile] } });
    expect(screen.getByRole('alert')).toHaveTextContent(/Format audio tidak didukung/i);

    // Upload valid WAV audio file
    const validFile = new File([new Uint8Array(64)], 'paduan_suara.wav', { type: 'audio/wav' });
    Object.defineProperty(validFile, 'arrayBuffer', {
      value: vi.fn().mockResolvedValue(new ArrayBuffer(64)),
    });
    fireEvent.change(fileInput, { target: { files: [validFile] } });

    await waitFor(() => {
      expect(onHumanAudioChanged).toHaveBeenCalled();
      expect(onChangePlaybackMode).toHaveBeenCalledWith('vocal-human');
      expect(screen.getByText('paduan_suara.wav')).toBeInTheDocument();
    });

    // Stale warning shown because prop humanAudioFingerprint ("stale000") differs from current score hash
    expect(screen.getByText(/Partitur atau lirik berubah sejak audio terakhir dimuat/i)).toBeInTheDocument();

    // Remove uploaded audio stem
    fireEvent.click(screen.getByLabelText(/Hapus audio Campuran Paduan Suara/i));
    expect(onHumanAudioChanged).toHaveBeenLastCalledWith(null);

    // Switch back to phonemes tab
    fireEvent.click(screen.getByRole('button', { name: /Vokal Cepat & Fonem/i }));
    expect(screen.getByText(/Bahasa Pelafalan Syair/i)).toBeInTheDocument();
  });

  it('renders empty track state, voicebank registry statuses with SHA-256 metadata, and handles audio decode failures gracefully', async () => {
    const { saveVoicebankRegistry } = await import('../../utils/voicebankBridge');
    saveVoicebankRegistry({
      rootFolder: 'C:/voicebanks',
      lastScannedAt: '2026-11-28T00:00:00.000Z',
      voicebanks: [
        {
          id: 'vb1',
          name: 'Sopran_ID',
          path: 'C:/voicebanks/Sopran_ID',
          hasAcousticModel: true,
          hasVocoder: true,
          status: 'ready',
          totalBytes: 42 * 1024 * 1024,
          fileCount: 6,
          sha256: '1234567890abcdef1234567890abcdef1234567890abcdef1234567890abcd99',
        },
        { id: 'vb2', name: 'Alto_ID', path: 'C:/voicebanks/Alto_ID', hasAcousticModel: true, hasVocoder: false, status: 'missing-vocoder' },
        { id: 'vb3', name: 'Bass_Draft', path: 'C:/voicebanks/Bass_Draft', hasAcousticModel: false, hasVocoder: false, status: 'incomplete' },
      ],
    });

    const emptyScore = {
      ...INDONESIA_RAYA_SCORE,
      tracks: [
        {
          ...INDONESIA_RAYA_SCORE.tracks[0],
          measures: [
            {
              id: 'm1',
              measureNumber: 1,
              barlineType: 'final' as const,
              notes: [{ id: 'r1', numeral: 0 as const, octave: 0, accidental: 'natural' as const, duration: 4, offset: 0, midiPitch: 0 }],
            },
          ],
        },
      ],
    };

    render(
      <VocalStudioModal
        isOpen={true}
        initialTab="phonemes"
        onClose={vi.fn()}
        score={emptyScore}
        activeTrackId="soprano"
        playbackMode="vocal-human"
        onChangePlaybackMode={vi.fn()}
        vocalLanguage="la"
        onChangeVocalLanguage={vi.fn()}
        onUpdateTrackVocalSettings={vi.fn()}
        humanAudioFingerprint={null}
        onHumanAudioChanged={vi.fn()}
        onPlayScore={vi.fn()}
      />
    );

    expect(screen.getByText(/Belum ada not bernada pada jalur/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Uji Vokal/i }));
    expect(screen.getByRole('alert')).toHaveTextContent(/belum memiliki not bernada/i);

    // Switch to human tab and verify voicebank statuses, size, SHA-256 digest & decode error handling
    fireEvent.click(screen.getByRole('button', { name: /Suara Manusia/i }));
    expect(screen.getAllByText('Sopran_ID').length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText('42.0 MB')).toBeInTheDocument();
    expect(screen.getByText('12345678…cd99')).toBeInTheDocument();
    expect(screen.getByText('Siap pakai')).toBeInTheDocument();
    expect(screen.getByText('Perlu vocoder')).toBeInTheDocument();
    expect(screen.getByText('Belum lengkap')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Pilih Paket Suara CLI'), {
      target: { value: 'C:/voicebanks/Sopran_ID' },
    });
    fireEvent.change(screen.getByLabelText('Target Jalur Audio'), { target: { value: 'soprano' } });

    // Empty ArrayBuffer triggers decodeAudioData rejection
    const fileInput = screen.getByTestId('human-vocal-file-input') as HTMLInputElement;
    const corruptWav = new File([], 'corrupt.wav', { type: 'audio/wav' });
    Object.defineProperty(corruptWav, 'arrayBuffer', {
      value: vi.fn().mockResolvedValue(new ArrayBuffer(0)),
    });
    fireEvent.change(fileInput, { target: { files: [corruptWav] } });

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(/Berkas audio tidak dapat didekode/i);
    });
  });

  it('generates, plays, stops, downloads a 1-line Vocal Quality Check clip and renders full-song 44.1 kHz WAV', () => {
    render(
      <VocalStudioModal
        isOpen={true}
        initialTab="human"
        onClose={vi.fn()}
        score={INDONESIA_RAYA_SCORE}
        activeTrackId="soprano"
        playbackMode="vocal-formant"
        onChangePlaybackMode={vi.fn()}
        vocalLanguage="id"
        onChangeVocalLanguage={vi.fn()}
        onUpdateTrackVocalSettings={vi.fn()}
        humanAudioFingerprint={null}
        onHumanAudioChanged={vi.fn()}
        onPlayScore={vi.fn()}
      />
    );

    // Jump from Suara Manusia pre-render shortcut to Uji Kualitas Vokal tab
    fireEvent.click(screen.getByRole('button', { name: /Uji 1 Baris Dulu/i }));
    expect(screen.getByText(/Validasi Stabilitas Vokal/i)).toBeInTheDocument();
    expect(screen.getByText(/Belum ada klip uji kualitas vokal/i)).toBeInTheDocument();

    // Select line & single voice scope, then generate short audio clip
    fireEvent.change(screen.getByLabelText('Pilih Baris Notasi Uji'), { target: { value: '0' } });
    fireEvent.change(screen.getByLabelText('Pilih Cakupan Suara Uji'), { target: { value: 'soprano' } });
    fireEvent.click(screen.getByRole('button', { name: /Generate Klip Uji/i }));

    // Verify diagnostic checklist & status feedback appear
    expect(screen.getByRole('status')).toHaveTextContent(/Klip uji Baris 1/i);
    expect(screen.getByText('Stabilitas Sinyal DSP')).toBeInTheDocument();
    expect(screen.getByText('Headroom & Anti-Clipping')).toBeInTheDocument();
    expect(screen.getByText('Keterdengaran Sinyal (RMS)')).toBeInTheDocument();
    expect(screen.getByText('Cakupan Lirik & Fonem')).toBeInTheDocument();

    // Play & stop generated clip
    fireEvent.click(screen.getByRole('button', { name: /Putar Klip Uji/i }));
    expect(screen.getByRole('button', { name: /Hentikan Klip/i })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Hentikan Klip/i }));
    expect(screen.getByRole('button', { name: /Putar Klip Uji/i })).toBeInTheDocument();

    // Download generated WAV clip
    fireEvent.click(screen.getByRole('button', { name: /Unduh Klip \(\.wav\)/i }));
    expect(screen.getByRole('status')).toHaveTextContent(/berhasil diunduh \(\.wav\)/i);

    // Render full-song 44.1 kHz WAV in web mode
    fireEvent.click(screen.getByRole('button', { name: /Render Lagu Penuh \(\.wav\)/i }));
    expect(screen.getByRole('status')).toHaveTextContent(/Render lagu penuh 44\.1 kHz/i);

    // Proceed to full render tab
    fireEvent.click(screen.getByRole('button', { name: /Lanjut ke Render Penuh/i }));
    expect(screen.getByText(/Ekspor Proyek Siap-Render/i)).toBeInTheDocument();
  });

  it('shows inline errors in Uji Kualitas Vokal when selected notation line has no pitched notes', () => {
    const restScore = {
      ...INDONESIA_RAYA_SCORE,
      tracks: [
        {
          ...INDONESIA_RAYA_SCORE.tracks[0],
          measures: [
            {
              id: 'm1',
              measureNumber: 1,
              barlineType: 'final' as const,
              notes: [
                {
                  id: 'r1',
                  numeral: 0 as const,
                  octave: 0,
                  accidental: 'natural' as const,
                  duration: 4,
                  offset: 0,
                  midiPitch: 0,
                },
              ],
            },
          ],
        },
      ],
    };

    render(
      <VocalStudioModal
        isOpen={true}
        initialTab="quality"
        onClose={vi.fn()}
        score={restScore}
        activeTrackId="soprano"
        playbackMode="vocal-formant"
        onChangePlaybackMode={vi.fn()}
        vocalLanguage="id"
        onChangeVocalLanguage={vi.fn()}
        onUpdateTrackVocalSettings={vi.fn()}
        humanAudioFingerprint={null}
        onHumanAudioChanged={vi.fn()}
        onPlayScore={vi.fn()}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: /Generate Klip Uji/i }));
    expect(screen.getByRole('alert')).toHaveTextContent(/belum memiliki not bernada/i);

    fireEvent.click(screen.getByRole('button', { name: /Render Lagu Penuh \(\.wav\)/i }));
    expect(screen.getByRole('alert')).toHaveTextContent(/belum memiliki not bernada/i);
  });

  it('executes native Rust DSP, voicebank scanner, and local CLI pipeline in Tauri desktop mode', async () => {
    (window as unknown as Record<string, unknown>).__TAURI_INTERNALS__ = {};
    const invokeMock = vi.mocked(tauriCore.invoke);
    const openMock = vi.mocked(tauriDialog.open);
    const saveMock = vi.mocked(tauriDialog.save);
    const onHumanAudioChanged = vi.fn();
    const onChangePlaybackMode = vi.fn();

    const tinyWavBlob = encodeMonoPcmToWavBlob(new Float32Array([0.1, -0.1, 0.2, -0.2]), 22050);
    const tinyWavBase64 = toBase64(new Uint8Array(await tinyWavBlob.arrayBuffer()));

    render(
      <VocalStudioModal
        isOpen={true}
        initialTab="quality"
        onClose={vi.fn()}
        score={INDONESIA_RAYA_SCORE}
        activeTrackId="soprano"
        playbackMode="vocal-formant"
        onChangePlaybackMode={onChangePlaybackMode}
        vocalLanguage="id"
        onChangeVocalLanguage={vi.fn()}
        onUpdateTrackVocalSettings={vi.fn()}
        humanAudioFingerprint={null}
        onHumanAudioChanged={onHumanAudioChanged}
        onPlayScore={vi.fn()}
      />
    );

    // 1. Native Rust 1-line quality clip
    invokeMock.mockResolvedValueOnce({
      sampleRate: 22050,
      durationSeconds: 2.5,
      voiceCount: 4,
      eventCount: 12,
      peakAmplitude: 0.42,
      peakDb: -7.5,
      rmsDb: -19.0,
      clippedSamples: 0,
      nonFiniteSamples: 0,
      renderTimeMs: 3,
      wavByteLength: tinyWavBlob.size,
      waveformPeaks: Array(40).fill(0.4),
      wavBase64: tinyWavBase64,
      savedPath: null,
    });

    fireEvent.click(screen.getByRole('button', { name: /Generate Klip Uji/i }));
    await waitFor(() => {
      expect(screen.getByRole('status')).toHaveTextContent(/\[Rust\]/i);
      expect(screen.getByText(/Rust Native/i)).toBeInTheDocument();
    });

    // 2. Native Rust 44.1 kHz direct-to-file full-song WAV
    saveMock.mockResolvedValueOnce('C:\\Exports\\indonesia_raya_44khz.wav');
    invokeMock.mockResolvedValueOnce({
      sampleRate: 44100,
      durationSeconds: 16.0,
      voiceCount: 4,
      eventCount: 64,
      peakAmplitude: 0.45,
      peakDb: -6.9,
      rmsDb: -18.5,
      clippedSamples: 0,
      nonFiniteSamples: 0,
      renderTimeMs: 14,
      wavByteLength: 1_400_000,
      waveformPeaks: Array(40).fill(0.5),
      wavBase64: null,
      savedPath: 'C:\\Exports\\indonesia_raya_44khz.wav',
    });

    fireEvent.click(screen.getByRole('button', { name: /Render Lagu Penuh \(\.wav\)/i }));
    await waitFor(() => {
      expect(screen.getByRole('status')).toHaveTextContent(/Render Rust 44\.1 kHz selesai/i);
    });

    // 3. Switch to human tab -> Rust voicebank scanner + CLI executable validation + CLI render
    fireEvent.click(screen.getByRole('button', { name: /Suara Manusia/i }));

    openMock.mockResolvedValueOnce('C:\\voicebanks');
    invokeMock.mockResolvedValueOnce({
      rootFolder: 'C:\\voicebanks',
      scanTimeMs: 7,
      voicebanks: [
        {
          id: 'sopran_id_1',
          name: 'Sopran_Nusantara',
          path: 'C:\\voicebanks\\Sopran_Nusantara',
          hasAcousticModel: true,
          hasVocoder: true,
          status: 'ready',
          totalBytes: 64 * 1024 * 1024,
          fileCount: 8,
          sha256: 'aaaa1111bbbb2222cccc3333dddd4444eeee5555ffff6666aaaa1111bbbb2222',
        },
      ],
    });
    fireEvent.click(screen.getByRole('button', { name: /Pindai Folder Paket Suara/i }));
    await waitFor(() => {
      expect(screen.getByRole('status')).toHaveTextContent(/Rust \+ SHA-256/i);
      expect(screen.getAllByText('Sopran_Nusantara').length).toBeGreaterThanOrEqual(1);
    });

    // Empty executable path shows validation error
    fireEvent.click(screen.getByRole('button', { name: /Render Suara Manusia \(CLI\)/i }));
    expect(screen.getByRole('alert')).toHaveTextContent(/Pilih lokasi berkas eksekusi/i);

    // Rejected shell executable
    openMock.mockResolvedValueOnce('C:\\Windows\\System32\\cmd.exe');
    invokeMock.mockResolvedValueOnce({
      valid: false,
      canonicalPath: null,
      detectedName: 'cmd.exe',
      message: 'Demi keamanan, shell sistem (cmd/powershell/bash) tidak diizinkan sebagai eksekusi CLI.',
    });
    fireEvent.click(screen.getByRole('button', { name: /Pilih Berkas/i }));
    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(/shell sistem/i);
    });

    // Valid OpenUTAU executable
    openMock.mockResolvedValueOnce('C:\\OpenUtau\\OpenUtau.Core.exe');
    invokeMock.mockResolvedValueOnce({
      valid: true,
      canonicalPath: 'C:\\OpenUtau\\OpenUtau.Core.exe',
      detectedName: 'OpenUtau.Core.exe',
      message: 'Berkas eksekusi CLI valid: OpenUtau.Core.exe',
    });
    fireEvent.click(screen.getByRole('button', { name: /Pilih Berkas/i }));
    await waitFor(() => {
      expect(screen.getByRole('status')).toHaveTextContent(/Berkas eksekusi CLI valid/i);
    });

    // Run CLI render and test in-flight progressbar + Batalkan cancellation
    let resolveRender!: (value: unknown) => void;
    invokeMock.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveRender = resolve;
        })
    );
    invokeMock.mockResolvedValueOnce(true); // cancel_cli_vocal_render

    fireEvent.click(screen.getByRole('button', { name: /Render Suara Manusia \(CLI\)/i }));
    expect(screen.getByRole('progressbar', { name: /Progres Render CLI/i })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Batalkan/i }));
    await waitFor(() => {
      expect(screen.getByRole('status')).toHaveTextContent(/Permintaan pembatalan render CLI dikirim/i);
    });

    // Complete render and verify WAV auto-loaded into audioEngine
    resolveRender({
      wavBase64: tinyWavBase64,
      fileName: 'indonesia_raya_human_vocal.wav',
      wavByteLength: tinyWavBlob.size,
      renderTimeMs: 420,
    });
    await waitFor(() => {
      expect(onHumanAudioChanged).toHaveBeenCalled();
      expect(onChangePlaybackMode).toHaveBeenCalledWith('vocal-human');
      expect(screen.getByRole('status')).toHaveTextContent(/Render suara manusia selesai/i);
      expect(screen.getByText('indonesia_raya_human_vocal.wav')).toBeInTheDocument();
    });
  });
});
