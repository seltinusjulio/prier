import { describe, it, expect, afterEach, vi } from 'vitest';
import * as tauriCore from '@tauri-apps/api/core';
import {
  encodeMonoPcmToWavBlob,
  FULL_SONG_SAMPLE_RATE,
  getScoreNotationLines,
  renderFullSongVocalWav,
  renderFullSongVocalWavHybrid,
  renderVocalQualityClip,
  renderVocalQualityClipHybrid,
} from '../vocalQualityTest';
import { INDONESIA_RAYA_SCORE } from '../sampleScores';
import { ScoreData } from '../../types/music';
import { RustDspRenderResponse } from '../rustBackendBridge';

function arrayBufferToBase64(buf: ArrayBuffer): string {
  const bytes = new Uint8Array(buf);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

describe('vocalQualityTest (Offline 1-Line Vocal Clip & Stability Validator)', () => {
  afterEach(() => {
    vi.clearAllMocks();
    delete (window as unknown as Record<string, unknown>).__TAURI_INTERNALS__;
  });

  it('splits a score into notation lines with measure ranges and lyric previews', () => {
    const lines = getScoreNotationLines(INDONESIA_RAYA_SCORE, 4);
    expect(lines.length).toBeGreaterThanOrEqual(2);
    expect(lines[0].startMeasure).toBe(1);
    expect(lines[0].endMeasure).toBe(4);
    expect(lines[0].label).toBe('Baris 1 (Birama 1–4)');
    expect(lines[0].totalNotes).toBeGreaterThan(0);
    expect(lines[0].lyricPreview.length).toBeGreaterThan(0);

    // Empty score returns empty array
    const emptyScore: ScoreData = {
      ...INDONESIA_RAYA_SCORE,
      tracks: [{ ...INDONESIA_RAYA_SCORE.tracks[0], measures: [] }],
    };
    expect(getScoreNotationLines(emptyScore)).toEqual([]);
  });

  it('encodes mono Float32 PCM samples into a valid 16-bit RIFF/WAVE Blob', async () => {
    const samples = new Float32Array([0, 0.5, -0.5, 1.5, -1.5, Number.NaN]);
    const blob = encodeMonoPcmToWavBlob(samples, 22050);

    expect(blob.type).toBe('audio/wav');
    expect(blob.size).toBe(44 + samples.length * 2);

    const bytes = new Uint8Array(await blob.arrayBuffer());
    const riff = String.fromCharCode(bytes[0], bytes[1], bytes[2], bytes[3]);
    const wave = String.fromCharCode(bytes[8], bytes[9], bytes[10], bytes[11]);
    expect(riff).toBe('RIFF');
    expect(wave).toBe('WAVE');
  });

  it('generates a clean, clipping-free, finite SATB vocal quality clip for 1 notation line', () => {
    const generated = renderVocalQualityClip(INDONESIA_RAYA_SCORE, {
      lineIndex: 0,
      trackScope: 'satb',
      language: 'id',
      sampleRate: 11025,
    });

    expect(generated.samples.length).toBeGreaterThan(1000);
    expect(generated.wavBlob.size).toBe(44 + generated.samples.length * 2);

    const { report } = generated;
    expect(report.engineUsed).toBe('web-ts');
    expect(report.line.startMeasure).toBe(1);
    expect(report.line.endMeasure).toBe(4);
    expect(report.nonFiniteSamples).toBe(0);
    expect(report.clippedSamples).toBe(0);
    expect(report.peakAmplitude).toBeGreaterThan(0.01);
    expect(report.peakAmplitude).toBeLessThan(0.995);
    expect(report.rmsDb).toBeGreaterThan(-42);
    expect(report.waveformPeaks).toHaveLength(40);
    expect(report.checks).toHaveLength(4);
    expect(report.checks.find((c) => c.id === 'dsp-finite')?.level).toBe('ok');
    expect(report.checks.find((c) => c.id === 'headroom')?.level).toBe('ok');
    expect(report.status === 'passed' || report.status === 'warning').toBe(true);
  });

  it('renders a full-song 44.1 kHz offline WAV clip in TypeScript', () => {
    const generated = renderFullSongVocalWav(INDONESIA_RAYA_SCORE, {
      trackScope: 'soprano',
      language: 'id',
    });

    expect(generated.sampleRate).toBe(FULL_SONG_SAMPLE_RATE);
    expect(generated.report.engineUsed).toBe('web-ts');
    expect(generated.report.line.label).toContain('Lagu Penuh');
    expect(generated.report.nonFiniteSamples).toBe(0);
    expect(generated.wavBlob.size).toBe(44 + generated.samples.length * 2);
  });

  it('uses Rust native DSP on Tauri desktop and falls back cleanly to TS on web or IPC error', async () => {
    // 1. Web browser uses TS fallback automatically
    const webClip = await renderVocalQualityClipHybrid(INDONESIA_RAYA_SCORE, {
      lineIndex: 0,
      trackScope: 'soprano',
      sampleRate: 11025,
    });
    expect(webClip.report.engineUsed).toBe('web-ts');

    const webFull = await renderFullSongVocalWavHybrid(INDONESIA_RAYA_SCORE, {
      trackScope: 'soprano',
      sampleRate: 11025,
    });
    expect(webFull.report.engineUsed).toBe('web-ts');

    // 2. Tauri desktop routes to native Rust DSP and hydrates WAV response
    (window as unknown as Record<string, unknown>).__TAURI_INTERNALS__ = {};
    const invokeMock = vi.mocked(tauriCore.invoke);
    const wavBlob = encodeMonoPcmToWavBlob(new Float32Array([0.1, -0.2, 0.3, -0.1]), 22050);
    const wavBase64 = arrayBufferToBase64(await wavBlob.arrayBuffer());

    const mockRustRes: RustDspRenderResponse = {
      sampleRate: 22050,
      durationSeconds: 3.2,
      voiceCount: 4,
      eventCount: 16,
      peakAmplitude: 0.45,
      peakDb: -6.9,
      rmsDb: -18.2,
      clippedSamples: 0,
      nonFiniteSamples: 0,
      renderTimeMs: 4,
      wavByteLength: wavBlob.size,
      waveformPeaks: Array(40).fill(0.5),
      wavBase64,
      savedPath: null,
    };

    invokeMock.mockResolvedValueOnce(mockRustRes);
    const rustClip = await renderVocalQualityClipHybrid(INDONESIA_RAYA_SCORE, {
      lineIndex: 0,
      trackScope: 'satb',
    });
    expect(rustClip.report.engineUsed).toBe('rust-native');
    expect(rustClip.report.renderTimeMs).toBe(4);
    expect(rustClip.samples.length).toBe(4);

    // 3. Tauri desktop full-song WAV direct to file (no base64 payload needed)
    invokeMock.mockResolvedValueOnce({
      ...mockRustRes,
      sampleRate: FULL_SONG_SAMPLE_RATE,
      wavBase64: null,
      savedPath: 'C:/Exports/indonesia_raya.wav',
    });
    const rustFileRes = await renderFullSongVocalWavHybrid(INDONESIA_RAYA_SCORE, {
      trackScope: 'satb',
      outputPath: 'C:/Exports/indonesia_raya.wav',
    });
    expect(rustFileRes.report.engineUsed).toBe('rust-native');
    expect(rustFileRes.report.savedPath).toBe('C:/Exports/indonesia_raya.wav');
    expect(rustFileRes.samples.length).toBe(0);

    // 4. Tauri desktop falls back to web-ts if Rust IPC throws
    invokeMock.mockRejectedValueOnce(new Error('Rust backend unavailable'));
    const fallbackClip = await renderVocalQualityClipHybrid(INDONESIA_RAYA_SCORE, {
      lineIndex: 0,
      trackScope: 'soprano',
      sampleRate: 11025,
    });
    expect(fallbackClip.report.engineUsed).toBe('web-ts');

    invokeMock.mockRejectedValueOnce(new Error('Rust backend unavailable'));
    const fallbackFull = await renderFullSongVocalWavHybrid(INDONESIA_RAYA_SCORE, {
      trackScope: 'soprano',
      sampleRate: 11025,
    });
    expect(fallbackFull.report.engineUsed).toBe('web-ts');
  });

  it('supports single-track scope, multilingual diphthongs, and flags low lyric coverage warnings', () => {
    const lyriclessScore: ScoreData = {
      ...INDONESIA_RAYA_SCORE,
      tracks: [
        {
          ...INDONESIA_RAYA_SCORE.tracks[0],
          measures: [
            {
              id: 'm1',
              measureNumber: 1,
              barlineType: 'single',
              notes: [
                {
                  id: 'n1',
                  numeral: 1,
                  octave: 0,
                  accidental: 'natural',
                  duration: 2,
                  offset: 0,
                  midiPitch: 64,
                  syllable: 'sai',
                },
                {
                  id: 'n2',
                  numeral: 3,
                  octave: 0,
                  accidental: 'natural',
                  duration: 1,
                  offset: 2,
                  midiPitch: 67,
                },
                {
                  id: 'n3',
                  numeral: 5,
                  octave: 0,
                  accidental: 'natural',
                  duration: 1,
                  offset: 3,
                  midiPitch: 69,
                },
              ],
            },
          ],
        },
      ],
    };

    const generated = renderVocalQualityClip(lyriclessScore, {
      lineIndex: 0,
      trackScope: 'soprano',
      language: 'id',
      sampleRate: 11025,
    });

    expect(generated.report.voiceCount).toBe(1);
    expect(generated.report.phonemeCoveragePercent).toBe(33);
    expect(generated.report.status).toBe('warning');
    expect(generated.report.checks.find((c) => c.id === 'phonemes')?.level).toBe('warn');
  });

  it('throws clear Indonesian validation errors for empty, muted, or rest-only lines', () => {
    const noMeasures: ScoreData = {
      ...INDONESIA_RAYA_SCORE,
      tracks: [{ ...INDONESIA_RAYA_SCORE.tracks[0], measures: [] }],
    };
    expect(() => renderVocalQualityClip(noMeasures)).toThrow(/tidak memiliki birama/i);

    const allMuted: ScoreData = {
      ...INDONESIA_RAYA_SCORE,
      tracks: INDONESIA_RAYA_SCORE.tracks.map((t) => ({ ...t, muted: true })),
    };
    expect(() => renderVocalQualityClip(allMuted, { trackScope: 'satb' })).toThrow(
      /Tidak ada jalur suara aktif/i
    );

    const restOnly: ScoreData = {
      ...INDONESIA_RAYA_SCORE,
      tracks: [
        {
          ...INDONESIA_RAYA_SCORE.tracks[0],
          measures: [
            {
              id: 'm1',
              measureNumber: 1,
              barlineType: 'final',
              notes: [
                {
                  id: 'r1',
                  numeral: 0,
                  octave: 0,
                  accidental: 'natural',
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
    expect(() => renderVocalQualityClip(restOnly, { trackScope: 'soprano' })).toThrow(
      /belum memiliki not bernada/i
    );
  });
});
