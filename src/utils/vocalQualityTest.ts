import { ScoreData, VocalLanguage } from '../types/music';
import {
  extractTrackPhonemeTimeline,
  getVowelFormants,
  TrackPhonemeEvent,
} from './phonemeEngine';
import { isTauriRuntime } from './fileBridge';
import {
  base64ToUint8Array,
  decodeMonoWav16ToFloat32,
  invokeRustVocalDsp,
  invokeRustVocalWavToFile,
  RustDspRenderRequest,
  RustDspRenderResponse,
} from './rustBackendBridge';

export const MEASURES_PER_NOTATION_LINE = 4;
export const QUALITY_CLIP_SAMPLE_RATE = 22050;
export const FULL_SONG_SAMPLE_RATE = 44100;

export interface NotationLineOption {
  lineIndex: number;
  startMeasure: number; // 1-based inclusive
  endMeasure: number; // 1-based inclusive
  label: string;
  lyricPreview: string;
  totalNotes: number;
}

export interface StabilityCheckItem {
  id: 'dsp-finite' | 'headroom' | 'audibility' | 'phonemes';
  label: string;
  detail: string;
  metric: string;
  level: 'ok' | 'warn' | 'error';
}

export interface VocalQualityReport {
  status: 'passed' | 'warning' | 'failed';
  engineUsed?: 'rust-native' | 'web-ts';
  line: NotationLineOption;
  trackScope: string; // 'satb' or specific trackId
  language: VocalLanguage;
  durationSeconds: number;
  sampleRate: number;
  eventCount: number;
  syllableCount: number;
  voiceCount: number;
  peakAmplitude: number;
  peakDb: number;
  rmsDb: number;
  clippedSamples: number;
  nonFiniteSamples: number;
  phonemeCoveragePercent: number;
  renderTimeMs: number;
  wavByteLength: number;
  waveformPeaks: number[]; // 40 normalized bars (0..1) for compact visual preview
  checks: StabilityCheckItem[];
  savedPath?: string | null;
}

export interface GeneratedVocalQualityClip {
  samples: Float32Array;
  sampleRate: number;
  wavBlob: Blob;
  report: VocalQualityReport;
}

/**
 * Splits a score into visual notation lines (default 4 measures per line)
 * and extracts a readable lyric snippet for each line.
 */
export function getScoreNotationLines(
  score: ScoreData,
  measuresPerLine: number = MEASURES_PER_NOTATION_LINE
): NotationLineOption[] {
  const safePerLine = Math.max(1, Math.floor(measuresPerLine));
  const maxMeasures = score.tracks.reduce(
    (max, trk) => Math.max(max, trk.measures.length),
    0
  );
  if (maxMeasures === 0) return [];

  const leadTrack = score.tracks[0];
  const lineCount = Math.ceil(maxMeasures / safePerLine);
  const lines: NotationLineOption[] = [];

  for (let lineIdx = 0; lineIdx < lineCount; lineIdx++) {
    const startIdx = lineIdx * safePerLine;
    const endIdx = Math.min(maxMeasures - 1, startIdx + safePerLine - 1);
    const startMeasure = startIdx + 1;
    const endMeasure = endIdx + 1;

    let totalNotes = 0;
    const lyricTokens: string[] = [];

    score.tracks.forEach((trk) => {
      for (let m = startIdx; m <= endIdx; m++) {
        const measure = trk.measures[m];
        if (!measure) continue;
        measure.notes.forEach((n) => {
          if (n.numeral !== 0 && !n.isExtensionDot && n.midiPitch > 0) {
            totalNotes++;
          }
        });
      }
    });

    if (leadTrack) {
      for (let m = startIdx; m <= endIdx; m++) {
        const measure = leadTrack.measures[m];
        if (!measure) continue;
        const sorted = [...measure.notes].sort((a, b) => a.offset - b.offset);
        sorted.forEach((n) => {
          if (n.syllable && n.syllable.trim()) {
            lyricTokens.push(n.syllable.trim());
          }
        });
      }
    }

    const joinedLyrics = lyricTokens
      .join(' ')
      .replace(/-\s+/g, '')
      .trim();
    const lyricPreview =
      joinedLyrics.length > 44
        ? `${joinedLyrics.slice(0, 41).trim()}...`
        : joinedLyrics || '(Belum ada lirik pada baris ini)';

    const measureLabel =
      startMeasure === endMeasure
        ? `Birama ${startMeasure}`
        : `Birama ${startMeasure}–${endMeasure}`;

    lines.push({
      lineIndex: lineIdx,
      startMeasure,
      endMeasure,
      label: `Baris ${lineIdx + 1} (${measureLabel})`,
      lyricPreview,
      totalNotes,
    });
  }

  return lines;
}

/**
 * 2nd-order digital bandpass resonator (Audio EQ Cookbook constant-skirt / peak gain)
 * used for 100% deterministic offline vocal formant synthesis.
 */
function createBandpassCoeffs(freqHz: number, q: number, sampleRate: number) {
  const safeFreq = Math.max(80, Math.min(sampleRate * 0.44, freqHz));
  const safeQ = Math.max(0.7, q);
  const w0 = (2 * Math.PI * safeFreq) / sampleRate;
  const cosW0 = Math.cos(w0);
  const sinW0 = Math.sin(w0);
  const alpha = sinW0 / (2 * safeQ);
  const a0 = 1 + alpha;
  return {
    b0: alpha / a0,
    b1: 0,
    b2: -alpha / a0,
    a1: (-2 * cosW0) / a0,
    a2: (1 - alpha) / a0,
  };
}

/**
 * Synthesizes a single formant vocal event directly into a mono Float32Array PCM buffer.
 */
function synthesizeEventIntoBuffer(
  buffer: Float32Array,
  sampleRate: number,
  ev: TrackPhonemeEvent,
  startSec: number,
  durationSec: number,
  part: string,
  gainScale: number,
  brightness: number,
  genderShift: number,
  vibratoDepth: number
) {
  const startSample = Math.max(0, Math.floor(startSec * sampleRate));
  const lengthSamples = Math.max(1, Math.floor(durationSec * sampleRate));
  const endSample = Math.min(buffer.length, startSample + lengthSamples);
  if (endSample <= startSample) return;

  const baseFreq = 440 * Math.pow(2, (ev.midiPitch - 69) / 12);
  const startFormants = getVowelFormants(ev.analysis.vowel, part, brightness, genderShift);
  const endFormants = ev.analysis.secondaryVowel
    ? getVowelFormants(ev.analysis.secondaryVowel, part, brightness, genderShift)
    : startFormants;

  const f1Start = createBandpassCoeffs(startFormants.f1, startFormants.q1, sampleRate);
  const f2Start = createBandpassCoeffs(startFormants.f2, startFormants.q2, sampleRate);
  const f3Start = createBandpassCoeffs(startFormants.f3, startFormants.q3, sampleRate);

  const hasDiphthong = Boolean(ev.analysis.secondaryVowel);
  const f1End = hasDiphthong
    ? createBandpassCoeffs(endFormants.f1, endFormants.q1, sampleRate)
    : f1Start;
  const f2End = hasDiphthong
    ? createBandpassCoeffs(endFormants.f2, endFormants.q2, sampleRate)
    : f2Start;
  const f3End = hasDiphthong
    ? createBandpassCoeffs(endFormants.f3, endFormants.q3, sampleRate)
    : f3Start;

  // Filter delay lines (x1, x2, y1, y2) for 3 parallel formants
  let x1 = 0;
  let x2 = 0;
  let y1a = 0, y2a = 0;
  let y1b = 0, y2b = 0;
  let y1c = 0, y2c = 0;

  let phase1 = 0;
  let phase2 = 0.17;
  let noiseSeed = (ev.midiPitch * 7919 + startSample) % 2147483647 || 1337;

  const attackSamples = Math.max(
    1,
    Math.floor(
      Math.min(
        ev.analysis.isMelisma ? 0.025 : ev.analysis.onsetConsonant === 'plosive' ? 0.018 : 0.045,
        durationSec * 0.25
      ) * sampleRate
    )
  );
  const releaseSamples = Math.max(
    1,
    Math.floor(Math.min(0.06, durationSec * 0.22) * sampleRate)
  );
  const hasConsonantBurst =
    !ev.analysis.isMelisma &&
    (ev.analysis.onsetConsonant === 'fricative' || ev.analysis.onsetConsonant === 'plosive');
  const burstSamples = hasConsonantBurst
    ? Math.floor((ev.analysis.onsetConsonant === 'fricative' ? 0.045 : 0.024) * sampleRate)
    : 0;

  const totalN = endSample - startSample;
  const vibEnabled = durationSec >= 0.35 && vibratoDepth > 0.02;

  for (let i = 0; i < totalN; i++) {
    const tSec = i / sampleRate;
    const progress = i / totalN;

    // Vibrato modulation on sustained notes
    let instFreq = baseFreq;
    if (vibEnabled) {
      const vibRamp = Math.min(1, tSec / 0.18);
      const vibMod = Math.sin(2 * Math.PI * 5.3 * tSec) * 0.011 * vibratoDepth * vibRamp;
      instFreq = baseFreq * (1 + vibMod);
    }

    phase1 = (phase1 + instFreq / sampleRate) % 1;
    phase2 = (phase2 + (instFreq * 1.003) / sampleRate) % 1;

    // Sawtooth + triangle harmonic glottal excitation
    const saw = phase1 * 2 - 1;
    const tri = 4 * Math.abs(phase2 - 0.5) - 1;
    const glottal = saw * 0.65 + tri * 0.35;

    // Interpolate coefficients smoothly for diphthongs
    const glideAlpha = hasDiphthong
      ? Math.max(0, Math.min(1, (progress - 0.45) / 0.43))
      : 0;

    const c1b0 = f1Start.b0 + (f1End.b0 - f1Start.b0) * glideAlpha;
    const c1b2 = f1Start.b2 + (f1End.b2 - f1Start.b2) * glideAlpha;
    const c1a1 = f1Start.a1 + (f1End.a1 - f1Start.a1) * glideAlpha;
    const c1a2 = f1Start.a2 + (f1End.a2 - f1Start.a2) * glideAlpha;

    const c2b0 = f2Start.b0 + (f2End.b0 - f2Start.b0) * glideAlpha;
    const c2b2 = f2Start.b2 + (f2End.b2 - f2Start.b2) * glideAlpha;
    const c2a1 = f2Start.a1 + (f2End.a1 - f2Start.a1) * glideAlpha;
    const c2a2 = f2Start.a2 + (f2End.a2 - f2Start.a2) * glideAlpha;

    const c3b0 = f3Start.b0 + (f3End.b0 - f3Start.b0) * glideAlpha;
    const c3b2 = f3Start.b2 + (f3End.b2 - f3Start.b2) * glideAlpha;
    const c3a1 = f3Start.a1 + (f3End.a1 - f3Start.a1) * glideAlpha;
    const c3a2 = f3Start.a2 + (f3End.a2 - f3Start.a2) * glideAlpha;

    const out1 = c1b0 * glottal + c1b2 * x2 - c1a1 * y1a - c1a2 * y2a;
    const out2 = c2b0 * glottal + c2b2 * x2 - c2a1 * y1b - c2a2 * y2b;
    const out3 = c3b0 * glottal + c3b2 * x2 - c3a1 * y1c - c3a2 * y2c;

    x2 = x1;
    x1 = glottal;
    y2a = y1a;
    y1a = out1;
    y2b = y1b;
    y1b = out2;
    y2c = y1c;
    y1c = out3;

    // Smooth attack / release envelope
    let env = 1;
    if (i < attackSamples) {
      env = i / attackSamples;
    } else if (i > totalN - releaseSamples) {
      env = Math.max(0, (totalN - i) / releaseSamples);
    }

    let sample = (out1 * 1.15 + out2 * 0.72 + out3 * 0.34) * env;

    // Subtle consonant articulation burst
    if (i < burstSamples) {
      noiseSeed = (noiseSeed * 16807) % 2147483647;
      const white = (noiseSeed / 2147483647) * 2 - 1;
      const burstEnv = 1 - i / burstSamples;
      sample += white * burstEnv * (ev.analysis.onsetConsonant === 'fricative' ? 0.08 : 0.05);
    }

    buffer[startSample + i] += sample * gainScale;
  }
}

/**
 * Encodes mono Float32 PCM samples (-1..1) into a standard 16-bit PCM RIFF/WAV Blob.
 */
export function encodeMonoPcmToWavBlob(samples: Float32Array, sampleRate: number): Blob {
  const numChannels = 1;
  const bitsPerSample = 16;
  const bytesPerSample = bitsPerSample / 8;
  const dataByteLength = samples.length * bytesPerSample;
  const arrayBuffer = new ArrayBuffer(44 + dataByteLength);
  const view = new DataView(arrayBuffer);

  const writeString = (offset: number, text: string) => {
    for (let i = 0; i < text.length; i++) {
      view.setUint8(offset + i, text.charCodeAt(i));
    }
  };

  writeString(0, 'RIFF');
  view.setUint32(4, 36 + dataByteLength, true);
  writeString(8, 'WAVE');
  writeString(12, 'fmt ');
  view.setUint32(16, 16, true); // PCM chunk size
  view.setUint16(20, 1, true); // AudioFormat = 1 (PCM)
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * numChannels * bytesPerSample, true);
  view.setUint16(32, numChannels * bytesPerSample, true);
  view.setUint16(34, bitsPerSample, true);
  writeString(36, 'data');
  view.setUint32(40, dataByteLength, true);

  let offset = 44;
  for (let i = 0; i < samples.length; i++) {
    const clamped = Number.isFinite(samples[i])
      ? Math.max(-1, Math.min(1, samples[i]))
      : 0;
    const int16 = clamped < 0 ? Math.round(clamped * 0x8000) : Math.round(clamped * 0x7fff);
    view.setInt16(offset, int16, true);
    offset += 2;
  }

  return new Blob([arrayBuffer], { type: 'audio/wav' });
}

function buildStabilityChecks(params: {
  nonFiniteSamples: number;
  clippedSamples: number;
  peakDb: number;
  rmsDb: number;
  syllableCount: number;
  eventCount: number;
  phonemeCoveragePercent: number;
}): { checks: StabilityCheckItem[]; status: VocalQualityReport['status'] } {
  const {
    nonFiniteSamples,
    clippedSamples,
    peakDb,
    rmsDb,
    syllableCount,
    eventCount,
    phonemeCoveragePercent,
  } = params;

  const checks: StabilityCheckItem[] = [
    {
      id: 'dsp-finite',
      label: 'Stabilitas Sinyal DSP',
      detail:
        nonFiniteSamples === 0
          ? 'Seluruh sampel audio valid tanpa anomali NaN/Inf.'
          : `${nonFiniteSamples} sampel tidak valid terdeteksi dan dibersihkan.`,
      metric: `${nonFiniteSamples} error`,
      level: nonFiniteSamples === 0 ? 'ok' : 'error',
    },
    {
      id: 'headroom',
      label: 'Headroom & Anti-Clipping',
      detail:
        clippedSamples === 0
          ? 'Amplitudo puncak aman tanpa distorsi pecah.'
          : `${clippedSamples} sampel mendekati/melebihi batas 0 dBFS; kurangi volume jalur.`,
      metric: `${peakDb.toFixed(1)} dBFS`,
      level: clippedSamples === 0 ? 'ok' : clippedSamples < 25 ? 'warn' : 'error',
    },
    {
      id: 'audibility',
      label: 'Keterdengaran Sinyal (RMS)',
      detail:
        rmsDb > -42
          ? 'Energi vokal terdengar jelas dan seimbang.'
          : 'Sinyal vokal terlalu lemah; periksa volume jalur SATB.',
      metric: `${rmsDb.toFixed(1)} dBFS`,
      level: rmsDb > -42 ? 'ok' : 'warn',
    },
    {
      id: 'phonemes',
      label: 'Cakupan Lirik & Fonem',
      detail:
        phonemeCoveragePercent >= 60
          ? `${syllableCount} dari ${eventCount} not memiliki suku kata eksplisit.`
          : 'Sebagian besar not belum memiliki lirik (dinyanyikan sebagai melisma/vokal lanjutan).',
      metric: `${phonemeCoveragePercent}%`,
      level: phonemeCoveragePercent >= 60 ? 'ok' : 'warn',
    },
  ];

  const hasError = checks.some((c) => c.level === 'error');
  const hasWarn = checks.some((c) => c.level === 'warn');
  const status: VocalQualityReport['status'] = hasError
    ? 'failed'
    : hasWarn
      ? 'warning'
      : 'passed';

  return { checks, status };
}

interface PreparedScopeData {
  selectedLine: NotationLineOption;
  trackScope: string;
  language: VocalLanguage;
  sampleRate: number;
  clipDurationSec: number;
  secondsPerBeat: number;
  minBeat: number;
  trackEvents: Array<{ track: ScoreData['tracks'][number]; events: TrackPhonemeEvent[] }>;
  allEvents: TrackPhonemeEvent[];
  syllableCount: number;
  phonemeCoveragePercent: number;
  rustRequest: RustDspRenderRequest;
}

function prepareRenderScope(
  score: ScoreData,
  options: {
    lineIndex?: number;
    fullSong?: boolean;
    trackScope?: string;
    language?: VocalLanguage;
    measuresPerLine?: number;
    sampleRate?: number;
    includeWavBase64?: boolean;
  }
): PreparedScopeData {
  const fullSong = Boolean(options.fullSong);
  const measuresPerLine = options.measuresPerLine ?? MEASURES_PER_NOTATION_LINE;
  const sampleRate =
    options.sampleRate ?? (fullSong ? FULL_SONG_SAMPLE_RATE : QUALITY_CLIP_SAMPLE_RATE);
  const language = options.language ?? score.metadata.vocalConfig?.language ?? 'id';
  const trackScope = options.trackScope ?? 'satb';

  const lines = getScoreNotationLines(score, measuresPerLine);
  if (lines.length === 0) {
    throw new Error('Partitur tidak memiliki birama untuk diuji.');
  }

  const maxMeasure = lines[lines.length - 1].endMeasure;
  const selectedLine: NotationLineOption = fullSong
    ? {
        lineIndex: 0,
        startMeasure: 1,
        endMeasure: maxMeasure,
        label: `Lagu Penuh (Birama 1–${maxMeasure})`,
        lyricPreview: lines[0].lyricPreview,
        totalNotes: lines.reduce((sum, l) => sum + l.totalNotes, 0),
      }
    : lines[Math.max(0, Math.min(lines.length - 1, options.lineIndex ?? 0))];

  const beatsPerMeasure = score.metadata.timeSignature?.beats || 4;
  const bpm = Math.max(40, Math.min(240, score.metadata.bpm || 96));
  const secondsPerBeat = 60 / bpm;

  const targetTracks =
    trackScope === 'satb'
      ? score.tracks.filter((t) => !t.muted)
      : score.tracks.filter((t) => t.id === trackScope);

  if (targetTracks.length === 0) {
    throw new Error('Tidak ada jalur suara aktif pada cakupan uji yang dipilih.');
  }

  const trackEvents = targetTracks.map((track) => {
    const timeline = extractTrackPhonemeTimeline(track, beatsPerMeasure, language);
    const filtered = fullSong
      ? timeline
      : timeline.filter(
          (ev) =>
            ev.measureNumber >= selectedLine.startMeasure &&
            ev.measureNumber <= selectedLine.endMeasure
        );
    return { track, events: filtered };
  });

  const allEvents = trackEvents.flatMap((te) => te.events);
  if (allEvents.length === 0) {
    throw new Error(
      `${selectedLine.label} belum memiliki not bernada untuk diuji. Pilih baris lain atau tambahkan not terlebih dahulu.`
    );
  }

  const minBeat = fullSong ? 0 : Math.min(...allEvents.map((e) => e.globalBeat));
  const maxEndBeat = Math.max(...allEvents.map((e) => e.globalBeat + e.durationBeats));
  const maxDurationCap = fullSong ? 600 : 24;
  const clipDurationSec = Math.max(
    0.5,
    Math.min(maxDurationCap, (maxEndBeat - minBeat) * secondsPerBeat + 0.25)
  );

  const syllableCount = allEvents.filter((e) => !e.analysis.isMelisma).length;
  const phonemeCoveragePercent = Math.round((syllableCount / allEvents.length) * 100);

  const rustRequest: RustDspRenderRequest = {
    sampleRate,
    durationSeconds: clipDurationSec,
    includeWavBase64: options.includeWavBase64 !== false,
    tracks: trackEvents
      .filter((te) => te.events.length > 0)
      .map(({ track, events }) => {
        const settings = score.metadata.vocalConfig?.trackSettings?.[track.id];
        return {
          trackId: track.id,
          volume: track.volume ?? 0.85,
          brightness: settings?.brightness ?? 0,
          genderShift: settings?.genderShift ?? 0,
          vibratoDepth: settings?.vibratoDepth ?? 0.35,
          events: events.map((ev) => ({
            midiPitch: ev.midiPitch,
            startSec: Math.max(0, (ev.globalBeat - minBeat) * secondsPerBeat),
            durationSec: Math.max(0.08, ev.durationBeats * secondsPerBeat * 0.96),
            vowel: ev.analysis.vowel,
            secondaryVowel: ev.analysis.secondaryVowel,
            onsetConsonant: ev.analysis.onsetConsonant,
            isMelisma: ev.analysis.isMelisma,
          })),
        };
      }),
  };

  return {
    selectedLine,
    trackScope,
    language,
    sampleRate,
    clipDurationSec,
    secondsPerBeat,
    minBeat,
    trackEvents,
    allEvents,
    syllableCount,
    phonemeCoveragePercent,
    rustRequest,
  };
}

function renderPreparedScopeInTs(scope: PreparedScopeData): GeneratedVocalQualityClip {
  const startTimePerf = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const totalSamples = Math.max(1, Math.floor(scope.clipDurationSec * scope.sampleRate));
  const mixBuffer = new Float32Array(totalSamples);

  const activeVoicesWithNotes = scope.trackEvents.filter((te) => te.events.length > 0).length;
  const headroomNorm = 0.42 / Math.sqrt(Math.max(1, activeVoicesWithNotes));

  scope.trackEvents.forEach(({ track, events }, idx) => {
    if (events.length === 0) return;
    const rustTrack = scope.rustRequest.tracks.find((rt) => rt.trackId === track.id) ??
      scope.rustRequest.tracks[idx];
    const brightness = rustTrack?.brightness ?? 0;
    const genderShift = rustTrack?.genderShift ?? 0;
    const vibratoDepth = rustTrack?.vibratoDepth ?? 0.35;
    const gainScale = headroomNorm * (track.volume ?? 0.85);

    events.forEach((ev) => {
      const relStartSec = Math.max(0, (ev.globalBeat - scope.minBeat) * scope.secondsPerBeat);
      const durSec = Math.max(0.08, ev.durationBeats * scope.secondsPerBeat * 0.96);
      synthesizeEventIntoBuffer(
        mixBuffer,
        scope.sampleRate,
        ev,
        relStartSec,
        durSec,
        track.id,
        gainScale,
        brightness,
        genderShift,
        vibratoDepth
      );
    });
  });

  // Compute acoustic stability metrics
  let nonFiniteSamples = 0;
  let clippedSamples = 0;
  let peakAmplitude = 0;
  let sumSq = 0;

  for (let i = 0; i < mixBuffer.length; i++) {
    const s = mixBuffer[i];
    if (!Number.isFinite(s)) {
      nonFiniteSamples++;
      mixBuffer[i] = 0;
      continue;
    }
    const abs = Math.abs(s);
    if (abs > peakAmplitude) peakAmplitude = abs;
    if (abs >= 0.995) clippedSamples++;
    sumSq += s * s;
  }

  const rms = Math.sqrt(sumSq / mixBuffer.length);
  const peakDb = peakAmplitude > 1e-6 ? 20 * Math.log10(peakAmplitude) : -96;
  const rmsDb = rms > 1e-6 ? 20 * Math.log10(rms) : -96;

  // Build 40-bar normalized waveform summary for visual inspection
  const barCount = 40;
  const stride = Math.max(1, Math.floor(mixBuffer.length / barCount));
  const waveformPeaks: number[] = [];
  for (let b = 0; b < barCount; b++) {
    let barPeak = 0;
    const start = b * stride;
    const end = Math.min(mixBuffer.length, start + stride);
    for (let j = start; j < end; j++) {
      const a = Math.abs(mixBuffer[j]);
      if (a > barPeak) barPeak = a;
    }
    waveformPeaks.push(peakAmplitude > 1e-5 ? Math.min(1, barPeak / peakAmplitude) : 0);
  }

  const wavBlob = encodeMonoPcmToWavBlob(mixBuffer, scope.sampleRate);
  const endTimePerf = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const renderTimeMs = Math.max(1, Math.round(endTimePerf - startTimePerf));

  const { checks, status } = buildStabilityChecks({
    nonFiniteSamples,
    clippedSamples,
    peakDb,
    rmsDb,
    syllableCount: scope.syllableCount,
    eventCount: scope.allEvents.length,
    phonemeCoveragePercent: scope.phonemeCoveragePercent,
  });

  return {
    samples: mixBuffer,
    sampleRate: scope.sampleRate,
    wavBlob,
    report: {
      status,
      engineUsed: 'web-ts',
      line: scope.selectedLine,
      trackScope: scope.trackScope,
      language: scope.language,
      durationSeconds: scope.clipDurationSec,
      sampleRate: scope.sampleRate,
      eventCount: scope.allEvents.length,
      syllableCount: scope.syllableCount,
      voiceCount: activeVoicesWithNotes,
      peakAmplitude,
      peakDb,
      rmsDb,
      clippedSamples,
      nonFiniteSamples,
      phonemeCoveragePercent: scope.phonemeCoveragePercent,
      renderTimeMs,
      wavByteLength: wavBlob.size,
      waveformPeaks,
      checks,
    },
  };
}

function hydrateRustResponseToClip(
  scope: PreparedScopeData,
  rustRes: RustDspRenderResponse
): GeneratedVocalQualityClip {
  const wavBytes = rustRes.wavBase64
    ? base64ToUint8Array(rustRes.wavBase64)
    : new Uint8Array(0);
  const wavBlob = new Blob([wavBytes.buffer as ArrayBuffer], { type: 'audio/wav' });
  const decoded =
    wavBytes.byteLength >= 44
      ? decodeMonoWav16ToFloat32(wavBytes)
      : { samples: new Float32Array(0), sampleRate: rustRes.sampleRate };

  const { checks, status } = buildStabilityChecks({
    nonFiniteSamples: rustRes.nonFiniteSamples,
    clippedSamples: rustRes.clippedSamples,
    peakDb: rustRes.peakDb,
    rmsDb: rustRes.rmsDb,
    syllableCount: scope.syllableCount,
    eventCount: scope.allEvents.length,
    phonemeCoveragePercent: scope.phonemeCoveragePercent,
  });

  return {
    samples: decoded.samples,
    sampleRate: rustRes.sampleRate,
    wavBlob,
    report: {
      status,
      engineUsed: 'rust-native',
      line: scope.selectedLine,
      trackScope: scope.trackScope,
      language: scope.language,
      durationSeconds: rustRes.durationSeconds,
      sampleRate: rustRes.sampleRate,
      eventCount: rustRes.eventCount,
      syllableCount: scope.syllableCount,
      voiceCount: rustRes.voiceCount,
      peakAmplitude: rustRes.peakAmplitude,
      peakDb: rustRes.peakDb,
      rmsDb: rustRes.rmsDb,
      clippedSamples: rustRes.clippedSamples,
      nonFiniteSamples: rustRes.nonFiniteSamples,
      phonemeCoveragePercent: scope.phonemeCoveragePercent,
      renderTimeMs: rustRes.renderTimeMs,
      wavByteLength: rustRes.wavByteLength,
      waveformPeaks: rustRes.waveformPeaks,
      checks,
      savedPath: rustRes.savedPath,
    },
  };
}

/**
 * Generates a short 100% offline vocal quality-test audio clip from a single notation line
 * and runs DSP + phonetic stability diagnostics (synchronous TypeScript engine).
 */
export function renderVocalQualityClip(
  score: ScoreData,
  options: {
    lineIndex?: number;
    trackScope?: string; // 'satb' or specific trackId
    language?: VocalLanguage;
    measuresPerLine?: number;
    sampleRate?: number;
  } = {}
): GeneratedVocalQualityClip {
  const scope = prepareRenderScope(score, { ...options, fullSong: false });
  return renderPreparedScopeInTs(scope);
}

/**
 * Generates a full-song 44.1 kHz offline SATB vocal formant WAV clip (synchronous TypeScript engine).
 */
export function renderFullSongVocalWav(
  score: ScoreData,
  options: {
    trackScope?: string;
    language?: VocalLanguage;
    sampleRate?: number;
  } = {}
): GeneratedVocalQualityClip {
  const scope = prepareRenderScope(score, {
    ...options,
    fullSong: true,
    sampleRate: options.sampleRate ?? FULL_SONG_SAMPLE_RATE,
  });
  return renderPreparedScopeInTs(scope);
}

/**
 * Hybrid 1-line Vocal Quality Test: automatically uses multi-threaded Rust DSP
 * inside Tauri desktop and falls back seamlessly to TypeScript in web browsers.
 */
export async function renderVocalQualityClipHybrid(
  score: ScoreData,
  options: {
    lineIndex?: number;
    trackScope?: string;
    language?: VocalLanguage;
    measuresPerLine?: number;
    sampleRate?: number;
  } = {}
): Promise<GeneratedVocalQualityClip> {
  const scope = prepareRenderScope(score, { ...options, fullSong: false });
  if (isTauriRuntime()) {
    try {
      const rustRes = await invokeRustVocalDsp(scope.rustRequest);
      if (rustRes) {
        return hydrateRustResponseToClip(scope, rustRes);
      }
    } catch {
      // Gracefully fall back to TypeScript DSP if native IPC is unavailable
    }
  }
  return renderPreparedScopeInTs(scope);
}

/**
 * Hybrid Full-Song 44.1 kHz WAV Renderer: runs multi-threaded in Rust on Tauri desktop
 * (optionally writing directly to a chosen outputPath) and falls back to TypeScript in browsers.
 */
export async function renderFullSongVocalWavHybrid(
  score: ScoreData,
  options: {
    trackScope?: string;
    language?: VocalLanguage;
    sampleRate?: number;
    outputPath?: string;
  } = {}
): Promise<GeneratedVocalQualityClip> {
  const scope = prepareRenderScope(score, {
    ...options,
    fullSong: true,
    sampleRate: options.sampleRate ?? FULL_SONG_SAMPLE_RATE,
    includeWavBase64: !options.outputPath,
  });

  if (isTauriRuntime()) {
    try {
      const rustRes = options.outputPath
        ? await invokeRustVocalWavToFile(scope.rustRequest, options.outputPath)
        : await invokeRustVocalDsp(scope.rustRequest);
      if (rustRes) {
        return hydrateRustResponseToClip(scope, rustRes);
      }
    } catch {
      // Fall back to TypeScript offline WAV synthesis
    }
  }

  return renderPreparedScopeInTs(scope);
}
