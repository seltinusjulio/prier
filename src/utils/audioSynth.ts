import { PlaybackEngineMode, ScoreData, TrackVocalSettings, VocalLanguage } from '../types/music';
import {
  extractTrackPhonemeTimeline,
  getVowelFormants,
  PhonemeAnalysis,
} from './phonemeEngine';
import { getMeasureBeatSpan } from './staffNotationUtils';

export interface LoadedHumanVocalStem {
  trackId: string; // 'mix' or specific SATB trackId
  fileName: string;
  durationSeconds: number;
  buffer: AudioBuffer;
}

class AudioPlaybackEngine {
  private ctx: AudioContext | null = null;
  private isPlaying = false;
  private startTime = 0;
  private startBeat = 0;
  private secondsPerBeat = 60 / 96;
  private beatsPerMeasure = 4;
  private currentBeat = 0;
  private totalBeats = 0;
  private playbackMasterGain: GainNode | null = null;
  private activeSources: Array<{ stop: (when?: number) => void; disconnect: () => void }> = [];
  private metronomeEnabled = false;
  private playbackMode: PlaybackEngineMode = 'instrument';
  private vocalLanguage: VocalLanguage = 'id';
  private noiseBuffer: AudioBuffer | null = null;
  private humanVocalStems = new Map<string, LoadedHumanVocalStem>();
  private onBeatUpdate?: (beat: number, measureIndex: number) => void;
  private onPlayStateChange?: (playing: boolean) => void;
  private animationFrameId: number | null = null;

  private initContext() {
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      try {
        this.ctx = new AudioCtx();
      } catch {
        this.ctx = null;
        return;
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  private getNoiseBuffer(): AudioBuffer | null {
    if (!this.ctx || typeof this.ctx.createBuffer !== 'function') return null;
    if (this.noiseBuffer) return this.noiseBuffer;

    const sampleRate = this.ctx.sampleRate || 44100;
    const length = Math.max(1, Math.floor(sampleRate * 0.15));
    const buffer = this.ctx.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);
    // Deterministic pseudo-white noise for consonant onset bursts
    let seed = 1337;
    for (let i = 0; i < length; i++) {
      seed = (seed * 16807) % 2147483647;
      data[i] = ((seed / 2147483647) * 2 - 1) * 0.6;
    }
    this.noiseBuffer = buffer;
    return buffer;
  }

  /**
   * Immediately silences and disconnects all scheduled score playback sources and master gain
   */
  private silenceActivePlayback() {
    if (this.playbackMasterGain && this.ctx) {
      const now = this.ctx.currentTime;
      try {
        this.playbackMasterGain.gain.cancelScheduledValues(now);
        this.playbackMasterGain.gain.setValueAtTime(0, now);
        this.playbackMasterGain.disconnect();
      } catch {
        // Ignore already-disconnected node errors
      }
      this.playbackMasterGain = null;
    }

    if (this.activeSources.length > 0) {
      const now = this.ctx?.currentTime ?? 0;
      this.activeSources.forEach((src) => {
        try {
          src.stop(now);
        } catch {
          // Ignore sources that have already stopped
        }
        try {
          src.disconnect();
        } catch {
          // Ignore already-disconnected sources
        }
      });
      this.activeSources = [];
    }
  }

  public setMetronome(enabled: boolean) {
    this.metronomeEnabled = enabled;
  }

  public getMetronome(): boolean {
    return this.metronomeEnabled;
  }

  public setPlaybackEngineMode(mode: PlaybackEngineMode) {
    this.playbackMode = mode;
  }

  public getPlaybackEngineMode(): PlaybackEngineMode {
    return this.playbackMode;
  }

  public setVocalLanguage(language: VocalLanguage) {
    this.vocalLanguage = language;
  }

  public getVocalLanguage(): VocalLanguage {
    return this.vocalLanguage;
  }

  public setCallbacks(
    onBeatUpdate?: (beat: number, measureIndex: number) => void,
    onPlayStateChange?: (playing: boolean) => void
  ) {
    this.onBeatUpdate = onBeatUpdate;
    this.onPlayStateChange = onPlayStateChange;
  }

  /**
   * Decodes and stores an offline rendered human vocal audio file (.wav/.mp3/.ogg/.flac)
   * either for the full choir ('mix') or for a specific SATB voice track.
   */
  public async loadHumanVocalAudio(
    arrayBuffer: ArrayBuffer,
    fileName: string,
    trackId: string = 'mix'
  ): Promise<{ trackId: string; fileName: string; durationSeconds: number }> {
    this.initContext();
    if (!this.ctx || typeof this.ctx.decodeAudioData !== 'function') {
      throw new Error('Mesin audio browser tidak mendukung dekode berkas audio.');
    }

    const decoded = await this.ctx.decodeAudioData(arrayBuffer.slice(0));
    const entry: LoadedHumanVocalStem = {
      trackId,
      fileName,
      durationSeconds: decoded.duration,
      buffer: decoded,
    };
    this.humanVocalStems.set(trackId, entry);
    return {
      trackId: entry.trackId,
      fileName: entry.fileName,
      durationSeconds: entry.durationSeconds,
    };
  }

  public clearHumanVocalAudio(trackId?: string) {
    if (trackId) {
      this.humanVocalStems.delete(trackId);
    } else {
      this.humanVocalStems.clear();
    }
  }

  public getLoadedHumanVocalStems(): Array<{
    trackId: string;
    fileName: string;
    durationSeconds: number;
  }> {
    return Array.from(this.humanVocalStems.values()).map((s) => ({
      trackId: s.trackId,
      fileName: s.fileName,
      durationSeconds: s.durationSeconds,
    }));
  }

  public hasHumanVocalAudio(): boolean {
    return this.humanVocalStems.size > 0;
  }

  /**
   * Synthesize a single note with warm choral or formant preview
   */
  public playNotePreview(
    midiPitch: number,
    durationSeconds = 0.5,
    part: 'soprano' | 'alto' | 'tenor' | 'bass' = 'soprano'
  ) {
    if (midiPitch <= 0) return;
    this.initContext();
    if (!this.ctx) return;

    const freq = 440 * Math.pow(2, (midiPitch - 69) / 12);
    const now = this.ctx.currentTime;

    const osc1 = this.ctx.createOscillator();
    const osc2 = this.ctx.createOscillator();
    const gainNode = this.ctx.createGain();
    const filter = this.ctx.createBiquadFilter();

    if (part === 'soprano') {
      osc1.type = 'sine';
      osc2.type = 'triangle';
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(3200, now);
    } else if (part === 'alto') {
      osc1.type = 'triangle';
      osc2.type = 'sine';
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(2400, now);
    } else if (part === 'tenor') {
      osc1.type = 'triangle';
      osc2.type = 'sawtooth';
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(1800, now);
    } else {
      osc1.type = 'triangle';
      osc2.type = 'sine';
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(1200, now);
    }

    osc1.frequency.setValueAtTime(freq, now);
    osc2.frequency.setValueAtTime(freq * 1.002, now);

    const safeDuration = Math.max(0.06, durationSeconds);
    const attackEnd = now + Math.min(0.04, safeDuration * 0.25);
    const decayEnd = now + Math.min(0.15, safeDuration * 0.55);
    const sustainEnd = Math.max(decayEnd, now + safeDuration - Math.min(0.06, safeDuration * 0.2));
    const releaseEnd = now + safeDuration;

    gainNode.gain.setValueAtTime(0.0001, now);
    gainNode.gain.linearRampToValueAtTime(0.35, attackEnd);
    gainNode.gain.exponentialRampToValueAtTime(0.25, decayEnd);
    gainNode.gain.setValueAtTime(0.25, sustainEnd);
    gainNode.gain.exponentialRampToValueAtTime(0.0001, releaseEnd);

    osc1.connect(filter);
    osc2.connect(filter);
    filter.connect(gainNode);
    gainNode.connect(this.ctx.destination);

    osc1.start(now);
    osc2.start(now);
    osc1.stop(releaseEnd);
    osc2.stop(releaseEnd);
  }

  /**
   * Synthesize a polyphonic chord voicing with lush choral warmth
   */
  public playChordPreview(midiPitches: number[], durationSeconds = 1.0) {
    if (!midiPitches || midiPitches.length === 0) return;
    this.initContext();
    if (!this.ctx) return;

    const now = this.ctx.currentTime;
    const parts: Array<'soprano' | 'alto' | 'tenor' | 'bass'> = ['bass', 'tenor', 'alto', 'soprano'];

    midiPitches.forEach((pitch, i) => {
      const part = parts[i % parts.length];
      const freq = 440 * Math.pow(2, (pitch - 69) / 12);

      const osc = this.ctx!.createOscillator();
      const gainNode = this.ctx!.createGain();
      const filter = this.ctx!.createBiquadFilter();

      osc.type = i === 0 ? 'triangle' : 'sine';
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(part === 'bass' ? 1400 : 2200, now);

      osc.frequency.setValueAtTime(freq, now);

      const safeDuration = Math.max(0.08, durationSeconds);
      const voiceVol = Math.max(0.002, 0.22 / Math.sqrt(midiPitches.length));
      const sustainVol = Math.max(0.001, voiceVol * 0.7);
      const attackEnd = now + Math.min(0.05, safeDuration * 0.25);
      const decayEnd = now + Math.min(0.25, safeDuration * 0.55);
      const sustainEnd = Math.max(decayEnd, now + safeDuration - Math.min(0.1, safeDuration * 0.2));
      const releaseEnd = now + safeDuration;

      gainNode.gain.setValueAtTime(0.0001, now);
      gainNode.gain.linearRampToValueAtTime(voiceVol, attackEnd);
      gainNode.gain.exponentialRampToValueAtTime(sustainVol, decayEnd);
      gainNode.gain.setValueAtTime(sustainVol, sustainEnd);
      gainNode.gain.exponentialRampToValueAtTime(0.0001, releaseEnd);

      osc.connect(filter);
      filter.connect(gainNode);
      gainNode.connect(this.ctx!.destination);

      osc.start(now);
      osc.stop(releaseEnd);
    });
  }

  /**
   * Quick audition of a single SATB track using the real-time Formant Vocal Synthesizer
   * (up to the first 12 vocal events so users get instant phonetic feedback in Vocal Studio).
   */
  public auditionTrackVocals(
    score: ScoreData,
    trackId: string,
    languageOverride?: VocalLanguage
  ) {
    this.initContext();
    if (!this.ctx) return;

    const track = score.tracks.find((t) => t.id === trackId);
    if (!track) return;

    const language = languageOverride || score.metadata.vocalConfig?.language || this.vocalLanguage;
    const beatsPerMeasure = score.metadata.timeSignature.beats || 4;
    const bpm = score.metadata.bpm || 96;
    const secondsPerBeat = 60 / bpm;
    const timeline = extractTrackPhonemeTimeline(track, beatsPerMeasure, language).slice(0, 12);
    if (timeline.length === 0) return;

    this.silenceActivePlayback();
    const masterGain = this.ctx.createGain();
    masterGain.gain.setValueAtTime(1, this.ctx.currentTime);
    masterGain.connect(this.ctx.destination);
    this.playbackMasterGain = masterGain;

    const startTimeCtx = this.ctx.currentTime + 0.04;
    const firstBeat = timeline[0].globalBeat;
    const vocalSettings = score.metadata.vocalConfig?.trackSettings?.[track.id];

    timeline.forEach((ev) => {
      const noteStart = startTimeCtx + (ev.globalBeat - firstBeat) * secondsPerBeat;
      const noteDur = Math.max(0.1, ev.durationBeats * secondsPerBeat * 0.96);
      this.scheduleVocalFormantNote(
        ev.midiPitch,
        noteStart,
        noteDur,
        track.id,
        track.volume ?? 0.85,
        ev.analysis,
        vocalSettings,
        masterGain
      );
    });
  }

  /**
   * Plays a synthesized mono Float32Array PCM buffer (used by the Vocal Quality Check clip player).
   */
  public playPcmPreview(
    samples: Float32Array,
    sampleRate: number,
    onEnded?: () => void
  ): boolean {
    if (!samples || samples.length === 0) return false;
    this.initContext();
    if (
      !this.ctx ||
      typeof this.ctx.createBuffer !== 'function' ||
      typeof this.ctx.createBufferSource !== 'function'
    ) {
      return false;
    }

    this.silenceActivePlayback();
    const audioBuffer = this.ctx.createBuffer(1, samples.length, sampleRate);
    const channelData = audioBuffer.getChannelData(0);
    channelData.set(samples.subarray(0, channelData.length));

    const masterGain = this.ctx.createGain();
    masterGain.gain.setValueAtTime(0.95, this.ctx.currentTime);
    masterGain.connect(this.ctx.destination);
    this.playbackMasterGain = masterGain;

    const source = this.ctx.createBufferSource();
    source.buffer = audioBuffer;
    source.connect(masterGain);
    if (onEnded) {
      source.onended = () => {
        onEnded();
      };
    }
    source.start(this.ctx.currentTime + 0.02);
    this.activeSources.push(source);
    return true;
  }

  private playMetronomeClick(time: number, isAccent = false, destination: AudioNode) {
    if (!this.ctx) return;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(isAccent ? 1200 : 800, time);

    gain.gain.setValueAtTime(0.2, time);
    gain.gain.exponentialRampToValueAtTime(0.001, time + 0.04);

    osc.connect(gain);
    gain.connect(destination);

    osc.start(time);
    osc.stop(time + 0.05);
    this.activeSources.push(osc);
  }

  /**
   * Starts playback of the complete score in the active playback engine mode:
   * - 'instrument': classic warm choral oscillator synth
   * - 'vocal-formant': real-time SATB formant vocal synthesizer reading multilingual lyrics
   * - 'vocal-human': synchronized offline rendered WAV AudioBuffer stems (falls back to formant if empty)
   */
  public playScore(score: ScoreData, startFromBeat = 0) {
    this.initContext();
    if (!this.ctx) return;

    if (this.animationFrameId !== null) {
      cancelAnimationFrame(this.animationFrameId);
      this.animationFrameId = null;
    }
    this.silenceActivePlayback();

    const bpm = score.metadata.bpm || 96;
    const secondsPerBeat = 60 / bpm;
    const beatsPerMeasure = score.metadata.timeSignature.beats || 4;
    const effectiveLanguage = score.metadata.vocalConfig?.language || this.vocalLanguage;

    const hasSolo = score.tracks.some((t) => t.solo);

    let maxBeats = 0;
    score.tracks.forEach((track) => {
      let bCount = 0;
      track.measures.forEach((m) => {
        const mBeats = getMeasureBeatSpan(m, beatsPerMeasure);
        bCount += mBeats;
      });
      if (bCount > maxBeats) maxBeats = bCount;
    });
    this.totalBeats = Math.max(maxBeats, 16);

    const safeStartBeat = startFromBeat >= this.totalBeats ? 0 : Math.max(0, startFromBeat);
    this.isPlaying = true;
    this.startBeat = safeStartBeat;
    this.currentBeat = safeStartBeat;
    this.secondsPerBeat = secondsPerBeat;
    this.beatsPerMeasure = beatsPerMeasure;

    const masterGain = this.ctx.createGain();
    masterGain.gain.setValueAtTime(1, this.ctx.currentTime);
    masterGain.connect(this.ctx.destination);
    this.playbackMasterGain = masterGain;

    if (this.onPlayStateChange) {
      this.onPlayStateChange(true);
    }

    const startTimeCtx = this.ctx.currentTime + 0.05;
    this.startTime = startTimeCtx;

    // Mode 3: Synchronized Human Vocal Audio stems (if loaded)
    const useHumanStems = this.playbackMode === 'vocal-human' && this.humanVocalStems.size > 0;
    if (useHumanStems) {
      const startOffsetSec = safeStartBeat * secondsPerBeat;
      const mixStem = this.humanVocalStems.get('mix');

      if (mixStem) {
        this.scheduleHumanAudioBuffer(mixStem.buffer, startTimeCtx, startOffsetSec, 0.95, masterGain);
      } else {
        score.tracks.forEach((track) => {
          if (track.muted) return;
          if (hasSolo && !track.solo) return;
          const stem = this.humanVocalStems.get(track.id);
          if (!stem) return;
          this.scheduleHumanAudioBuffer(
            stem.buffer,
            startTimeCtx,
            startOffsetSec,
            track.volume ?? 0.85,
            masterGain
          );
        });
      }
    } else if (this.playbackMode === 'vocal-formant' || this.playbackMode === 'vocal-human') {
      // Mode 2: Real-Time SATB Formant Choir Synthesizer reading syllables & melismas
      score.tracks.forEach((track) => {
        if (track.muted) return;
        if (hasSolo && !track.solo) return;

        const trackVol = track.volume ?? 0.85;
        const vocalSettings = score.metadata.vocalConfig?.trackSettings?.[track.id];
        const timeline = extractTrackPhonemeTimeline(track, beatsPerMeasure, effectiveLanguage);

        timeline.forEach((ev) => {
          if (ev.globalBeat < safeStartBeat - 0.001) return;
          const relativeBeat = Math.max(0, ev.globalBeat - safeStartBeat);
          const noteStartTime = startTimeCtx + relativeBeat * secondsPerBeat;
          const noteDuration = Math.max(0.08, ev.durationBeats * secondsPerBeat * 0.96);

          this.scheduleVocalFormantNote(
            ev.midiPitch,
            noteStartTime,
            noteDuration,
            track.id,
            trackVol,
            ev.analysis,
            vocalSettings,
            masterGain
          );
        });
      });
    } else {
      // Mode 1: Classic Warm Instrument Synth
      score.tracks.forEach((track) => {
        if (track.muted) return;
        if (hasSolo && !track.solo) return;

        const trackVol = track.volume ?? 0.8;
        let measureOffsetBeat = 0;

        track.measures.forEach((measure) => {
          const mBeats = getMeasureBeatSpan(measure, beatsPerMeasure);

          measure.notes.forEach((note) => {
            if (note.numeral === 0 || note.isExtensionDot || note.midiPitch <= 0) return;

            const noteGlobalBeat = measureOffsetBeat + note.offset;
            if (noteGlobalBeat < safeStartBeat - 0.001) return;

            const relativeBeat = Math.max(0, noteGlobalBeat - safeStartBeat);
            const noteStartTime = startTimeCtx + relativeBeat * secondsPerBeat;
            const noteDuration = Math.max(0.08, note.duration * secondsPerBeat * 0.95);

            this.scheduleNote(
              note.midiPitch,
              noteStartTime,
              noteDuration,
              track.id as 'soprano' | 'alto' | 'tenor' | 'bass',
              trackVol,
              masterGain
            );
          });

          measureOffsetBeat += mBeats;
        });
      });
    }

    // Schedule Metronome clicks aligned to whole beats if enabled
    if (this.metronomeEnabled) {
      const firstBeat = Math.ceil(safeStartBeat - 0.001);
      for (let b = firstBeat; b < this.totalBeats; b++) {
        const clickTime = startTimeCtx + (b - safeStartBeat) * secondsPerBeat;
        const isAccent = b % beatsPerMeasure === 0;
        this.playMetronomeClick(clickTime, isAccent, masterGain);
      }
    }

    const updateLoop = () => {
      if (!this.isPlaying || !this.ctx) return;

      const elapsedSec = this.ctx.currentTime - startTimeCtx;
      const currentBeatFloat = Math.max(
        safeStartBeat,
        safeStartBeat + elapsedSec / secondsPerBeat
      );

      if (currentBeatFloat >= this.totalBeats) {
        this.stop();
        return;
      }

      this.currentBeat = currentBeatFloat;
      const currentMeasureIdx = Math.floor(currentBeatFloat / beatsPerMeasure);

      if (this.onBeatUpdate) {
        this.onBeatUpdate(currentBeatFloat, currentMeasureIdx);
      }

      this.animationFrameId = requestAnimationFrame(updateLoop);
    };

    this.animationFrameId = requestAnimationFrame(updateLoop);
  }

  private scheduleHumanAudioBuffer(
    buffer: AudioBuffer,
    startTime: number,
    offsetSeconds: number,
    volume: number,
    destination: AudioNode
  ) {
    if (!this.ctx || typeof this.ctx.createBufferSource !== 'function') return;
    if (offsetSeconds >= buffer.duration || volume <= 0) return;

    const source = this.ctx.createBufferSource();
    source.buffer = buffer;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(Math.max(0.001, volume), startTime);

    source.connect(gain);
    gain.connect(destination);
    source.start(startTime, Math.max(0, offsetSeconds));
    this.activeSources.push(source);
  }

  /**
   * Real-time SATB Formant Vocal Synthesizer:
   * - Glottal sawtooth + slightly detuned triangle ensemble source
   * - 3 parallel bandpass formant filters (F1/F2/F3) tuned to syllable vowel + voice tract scale
   * - Smooth formant glide for diphthongs (ai, au, oi, ei)
   * - Gentle singing vibrato LFO on sustained notes
   * - Subtle filtered noise onset for fricative/plosive consonant articulation
   */
  private scheduleVocalFormantNote(
    midiPitch: number,
    startTime: number,
    durationSeconds: number,
    part: string,
    volume: number,
    analysis: PhonemeAnalysis,
    settings: TrackVocalSettings | undefined,
    destination: AudioNode
  ) {
    if (!this.ctx || volume <= 0 || durationSeconds <= 0) return;

    const freq = 440 * Math.pow(2, (midiPitch - 69) / 12);
    const brightness = settings?.brightness ?? 0;
    const genderShift = settings?.genderShift ?? 0;
    const vibratoDepth = settings?.vibratoDepth ?? 0.35;

    const startFormants = getVowelFormants(analysis.vowel, part, brightness, genderShift);
    const endFormants = analysis.secondaryVowel
      ? getVowelFormants(analysis.secondaryVowel, part, brightness, genderShift)
      : startFormants;

    // Harmonic glottal source pair
    const glottalPrimary = this.ctx.createOscillator();
    const glottalBlend = this.ctx.createOscillator();
    glottalPrimary.type = 'sawtooth';
    glottalBlend.type = 'triangle';
    glottalPrimary.frequency.setValueAtTime(freq, startTime);
    glottalBlend.frequency.setValueAtTime(freq * 1.003, startTime);

    // Subtle singing vibrato on longer notes
    if (durationSeconds >= 0.4 && vibratoDepth > 0.02) {
      const vibratoLfo = this.ctx.createOscillator();
      const vibratoGain = this.ctx.createGain();
      vibratoLfo.type = 'sine';
      vibratoLfo.frequency.setValueAtTime(5.3, startTime);

      const maxVibHz = Math.max(0.5, freq * 0.012 * vibratoDepth);
      const vibDelay = startTime + Math.min(0.18, durationSeconds * 0.35);
      vibratoGain.gain.setValueAtTime(0.0001, startTime);
      vibratoGain.gain.linearRampToValueAtTime(maxVibHz, vibDelay);

      vibratoLfo.connect(vibratoGain);
      vibratoGain.connect(glottalPrimary.frequency);
      vibratoGain.connect(glottalBlend.frequency);

      vibratoLfo.start(startTime);
      vibratoLfo.stop(startTime + durationSeconds);
      this.activeSources.push(vibratoLfo);
    }

    // 3 parallel bandpass formant resonators (F1, F2, F3)
    const f1 = this.ctx.createBiquadFilter();
    const f2 = this.ctx.createBiquadFilter();
    const f3 = this.ctx.createBiquadFilter();

    const g1 = this.ctx.createGain();
    const g2 = this.ctx.createGain();
    const g3 = this.ctx.createGain();

    const glideStart = startTime + durationSeconds * 0.45;
    const glideEnd = startTime + durationSeconds * 0.88;

    const configureFormant = (
      filter: BiquadFilterNode,
      gain: GainNode,
      freqStart: number,
      freqEnd: number,
      qVal: number,
      weight: number
    ) => {
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(freqStart, startTime);
      if (freqEnd !== freqStart) {
        filter.frequency.setValueAtTime(freqStart, glideStart);
        filter.frequency.linearRampToValueAtTime(freqEnd, glideEnd);
      }
      if (filter.Q) {
        filter.Q.setValueAtTime(qVal, startTime);
      }
      gain.gain.setValueAtTime(weight, startTime);

      glottalPrimary.connect(filter);
      glottalBlend.connect(filter);
      filter.connect(gain);
    };

    configureFormant(f1, g1, startFormants.f1, endFormants.f1, startFormants.q1, 0.58);
    configureFormant(f2, g2, startFormants.f2, endFormants.f2, startFormants.q2, 0.34);
    configureFormant(f3, g3, startFormants.f3, endFormants.f3, startFormants.q3, 0.14);

    // Master vocal envelope per note
    const envGain = this.ctx.createGain();
    const peakGain = Math.max(0.002, 0.34 * volume);
    const sustainGain = Math.max(0.001, peakGain * 0.8);
    const attackDur = analysis.isMelisma ? 0.025 : analysis.onsetConsonant === 'plosive' ? 0.018 : 0.055;
    const attackEnd = startTime + Math.min(attackDur, durationSeconds * 0.25);
    const decayEnd = startTime + Math.min(0.14, durationSeconds * 0.55);
    const sustainEnd = Math.max(
      decayEnd,
      startTime + durationSeconds - Math.min(0.06, durationSeconds * 0.22)
    );
    const releaseEnd = startTime + durationSeconds;

    envGain.gain.setValueAtTime(0.0001, startTime);
    envGain.gain.linearRampToValueAtTime(peakGain, attackEnd);
    envGain.gain.exponentialRampToValueAtTime(sustainGain, decayEnd);
    envGain.gain.setValueAtTime(sustainGain, sustainEnd);
    envGain.gain.exponentialRampToValueAtTime(0.0001, releaseEnd);

    g1.connect(envGain);
    g2.connect(envGain);
    g3.connect(envGain);
    envGain.connect(destination);

    glottalPrimary.start(startTime);
    glottalBlend.start(startTime);
    glottalPrimary.stop(releaseEnd);
    glottalBlend.stop(releaseEnd);
    this.activeSources.push(glottalPrimary, glottalBlend);

    // Subtle consonant articulation burst (fricatives & plosives)
    if (
      !analysis.isMelisma &&
      (analysis.onsetConsonant === 'fricative' || analysis.onsetConsonant === 'plosive') &&
      typeof this.ctx.createBufferSource === 'function'
    ) {
      const noiseBuf = this.getNoiseBuffer();
      if (noiseBuf) {
        const noiseSrc = this.ctx.createBufferSource();
        noiseSrc.buffer = noiseBuf;

        const consFilter = this.ctx.createBiquadFilter();
        consFilter.type = analysis.onsetConsonant === 'fricative' ? 'highpass' : 'bandpass';
        consFilter.frequency.setValueAtTime(
          analysis.onsetConsonant === 'fricative' ? 3800 : 1600,
          startTime
        );

        const consGain = this.ctx.createGain();
        const burstDur = analysis.onsetConsonant === 'fricative' ? 0.055 : 0.028;
        const burstPeak = Math.max(0.001, 0.075 * volume);
        consGain.gain.setValueAtTime(0.0001, startTime);
        consGain.gain.linearRampToValueAtTime(burstPeak, startTime + burstDur * 0.35);
        consGain.gain.exponentialRampToValueAtTime(0.0001, startTime + burstDur);

        noiseSrc.connect(consFilter);
        consFilter.connect(consGain);
        consGain.connect(destination);

        noiseSrc.start(startTime);
        noiseSrc.stop(startTime + burstDur + 0.01);
        this.activeSources.push(noiseSrc);
      }
    }
  }

  private scheduleNote(
    midiPitch: number,
    startTime: number,
    durationSeconds: number,
    part: 'soprano' | 'alto' | 'tenor' | 'bass',
    volume = 0.8,
    destination: AudioNode
  ) {
    if (!this.ctx || volume <= 0 || durationSeconds <= 0) return;

    const freq = 440 * Math.pow(2, (midiPitch - 69) / 12);
    const osc1 = this.ctx.createOscillator();
    const osc2 = this.ctx.createOscillator();
    const gainNode = this.ctx.createGain();
    const filter = this.ctx.createBiquadFilter();

    if (part === 'soprano') {
      osc1.type = 'sine';
      osc2.type = 'triangle';
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(3400, startTime);
    } else if (part === 'alto') {
      osc1.type = 'triangle';
      osc2.type = 'sine';
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(2600, startTime);
    } else if (part === 'tenor') {
      osc1.type = 'triangle';
      osc2.type = 'sawtooth';
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(1900, startTime);
    } else {
      osc1.type = 'triangle';
      osc2.type = 'sine';
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(1300, startTime);
    }

    osc1.frequency.setValueAtTime(freq, startTime);
    osc2.frequency.setValueAtTime(freq * 1.002, startTime);

    const peakGain = Math.max(0.001, 0.3 * volume);
    const sustainGain = Math.max(0.0005, peakGain * 0.75);
    const attackEnd = startTime + Math.min(0.03, durationSeconds * 0.25);
    const decayEnd = startTime + Math.min(0.12, durationSeconds * 0.55);
    const sustainEnd = Math.max(
      decayEnd,
      startTime + durationSeconds - Math.min(0.05, durationSeconds * 0.2)
    );
    const releaseEnd = startTime + durationSeconds;

    gainNode.gain.setValueAtTime(0.0001, startTime);
    gainNode.gain.linearRampToValueAtTime(peakGain, attackEnd);
    gainNode.gain.exponentialRampToValueAtTime(sustainGain, decayEnd);
    gainNode.gain.setValueAtTime(sustainGain, sustainEnd);
    gainNode.gain.exponentialRampToValueAtTime(0.0001, releaseEnd);

    osc1.connect(filter);
    osc2.connect(filter);
    filter.connect(gainNode);
    gainNode.connect(destination);

    osc1.start(startTime);
    osc2.start(startTime);
    osc1.stop(releaseEnd);
    osc2.stop(releaseEnd);

    this.activeSources.push(osc1, osc2);
  }

  public pause() {
    if (this.isPlaying && this.ctx) {
      const elapsedSec = this.ctx.currentTime - this.startTime;
      this.currentBeat = Math.max(
        this.startBeat,
        Math.min(this.totalBeats, this.startBeat + elapsedSec / this.secondsPerBeat)
      );
      if (this.onBeatUpdate) {
        this.onBeatUpdate(this.currentBeat, Math.floor(this.currentBeat / this.beatsPerMeasure));
      }
    }

    this.isPlaying = false;
    if (this.animationFrameId !== null) {
      cancelAnimationFrame(this.animationFrameId);
      this.animationFrameId = null;
    }
    this.silenceActivePlayback();

    if (this.onPlayStateChange) {
      this.onPlayStateChange(false);
    }
  }

  public stop() {
    this.isPlaying = false;
    this.currentBeat = 0;
    this.startBeat = 0;
    if (this.animationFrameId !== null) {
      cancelAnimationFrame(this.animationFrameId);
      this.animationFrameId = null;
    }
    this.silenceActivePlayback();

    if (this.onBeatUpdate) {
      this.onBeatUpdate(0, 0);
    }
    if (this.onPlayStateChange) {
      this.onPlayStateChange(false);
    }
  }

  public getCurrentBeat(): number {
    return this.currentBeat;
  }

  public getIsPlaying(): boolean {
    return this.isPlaying;
  }
}

export const audioEngine = new AudioPlaybackEngine();
